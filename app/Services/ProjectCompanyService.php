<?php

namespace App\Services;

use App\Models\Company;
use App\Models\InvestmentProject;
use App\Models\User;
use Illuminate\Validation\ValidationException;

class ProjectCompanyService
{
    public function __construct(private readonly CompanyAccessService $access) {}

    /**
     * Call inside the save transaction. Company edits also update project
     * snapshots, so every flow touching both must lock companies first.
     */
    public function lockProjectWithCompanies(InvestmentProject $project, ?int $selectedCompanyId = null): InvestmentProject
    {
        $currentCompanyId = InvestmentProject::query()->whereKey($project->id)->value('company_id');
        $companyIds = array_values(array_unique(array_filter([$currentCompanyId, $selectedCompanyId])));
        sort($companyIds);

        Company::query()->whereIn('id', $companyIds)->orderBy('id')->lockForUpdate()->get();
        $locked = InvestmentProject::query()->lockForUpdate()->findOrFail($project->id);

        if ((int) $locked->company_id !== (int) $currentCompanyId) {
            throw ValidationException::withMessages([
                'company_id' => 'Жобаның компаниясы басқа пайдаланушы тарапынан өзгертілді. Бетті жаңартып, қайта сақтаңыз.',
            ]);
        }

        return $locked;
    }

    /**
     * Resolve the company inside the transaction that saves the project.
     *
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public function prepare(array $data, User $actor, ?InvestmentProject $project = null): array
    {
        $companyId = $data['company_id'] ?? null;
        $company = $companyId ? Company::query()->lockForUpdate()->find($companyId) : null;

        if ($data['status'] !== 'plan') {
            if ($project?->status === 'plan' && $company
                && (int) $project->company_id === (int) $company->id
                && array_key_exists('company_name', $data)
                && ! in_array(trim((string) $data['company_name']), [$company->name, $company->display_name], true)) {
                throw ValidationException::withMessages([
                    'company_id' => 'Компания атауы өзгертілді. Алдымен жоспарланған жобаны сақтап, компания деректерін толықтырыңыз немесе қажетті толық компанияны таңдаңыз.',
                ]);
            }

            $keepsLegacyCompany = $project && $project->status !== 'plan'
                && (int) $project->company_id === (int) $company?->id;

            if (! $keepsLegacyCompany) {
                $this->assertReadyForOperations($company);
            }

            $country = $company?->investor_country_code ?? $project?->investor_country_code;

            if ($company && $company->investor_country_code === null && $country !== null) {
                $conflictingCountry = $company->allProjects()
                    ->when($project, fn ($projects) => $projects->whereKeyNot($project->id))
                    ->whereNotNull('investor_country_code')
                    ->where('investor_country_code', '!=', $country)
                    ->exists();

                if ($conflictingCountry || ! $this->access->canManage($actor)) {
                    throw ValidationException::withMessages([
                        'company_id' => 'Компанияның инвестор елін «Компаниялар» бөлімінде нақтылап толтырыңыз. Жобадағы ел сақталады.',
                    ]);
                }

                $company->update(['investor_country_code' => $country]);
            }

            if ($project && (int) $project->company_id === (int) $company?->id
                && array_key_exists('investor_country_code', $data)
                && $data['investor_country_code'] !== $country) {
                throw ValidationException::withMessages([
                    'investor_country_code' => 'Инвестор елі компания деректерінен алынады. Елді «Компаниялар» бөлімінде өзгертіңіз.',
                ]);
            }

            return [...$data, 'company_id' => $company?->id, 'company_name' => $company?->display_name, 'investor_country_code' => $country];
        }

        $name = trim((string) (array_key_exists('company_name', $data)
            ? $data['company_name']
            : ($company?->name ?? $project?->company_name ?? '')));
        $country = array_key_exists('investor_country_code', $data)
            ? $data['investor_country_code']
            : ($company?->investor_country_code ?? $project?->investor_country_code);

        if ($company && (int) $project?->company_id !== (int) $company->id
            && ($company->status !== 'active' || ! $company->is_profile_complete)) {
            throw ValidationException::withMessages(['company_id' => 'Тек белсенді және ақпараты толық компанияны таңдаңыз.']);
        }

        if ($name === '') {
            return [...$data, 'company_id' => null, 'company_name' => null, 'investor_country_code' => $country];
        }

        $sameName = $company && in_array($name, [$company->name, $company->display_name], true);
        $isPrivateDraft = $company && ! $company->is_profile_complete
            && (int) $project?->company_id === (int) $company->id
            && ! $company->allProjects()->whereKeyNot($project->id)->exists();

        if (! $sameName && ! $isPrivateDraft) {
            $company = Company::create([
                'name' => $name,
                'legal_form' => 'other',
                'status' => 'active',
                'investor_country_code' => $country,
                'created_by' => $actor->id,
            ]);
        } else {
            $changes = $isPrivateDraft ? ['name' => $name] : [];

            if ($country !== $company->investor_country_code) {
                if (! $this->access->canManage($actor)) {
                    throw ValidationException::withMessages(['investor_country_code' => 'Компанияның инвестор елін өзгертуге рұқсатыңыз жоқ.']);
                }
                $changes['investor_country_code'] = $country;
            }

            if ($changes !== []) {
                $company->update($changes);
            }
        }

        return [...$data, 'company_id' => $company->id, 'company_name' => $company->display_name, 'investor_country_code' => $company->investor_country_code];
    }

    public function assertReadyForOperations(?Company $company): void
    {
        if (! $company || $company->status !== 'active' || ! $company->is_profile_complete) {
            throw ValidationException::withMessages([
                'company_id' => 'Компания деректері толық емес. «Компаниялар» бөлімінде міндетті деректерін толықтырыңыз немесе толық компанияны таңдаңыз.',
            ]);
        }
    }
}
