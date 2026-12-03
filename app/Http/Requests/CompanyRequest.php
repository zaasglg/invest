<?php

namespace App\Http\Requests;

use App\Models\Company;
use App\Services\CompanyAccessService;
use App\Services\PrivateFileService;
use App\Support\InvestorCountries;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class CompanyRequest extends FormRequest
{
    public function authorize(): bool
    {
        return app(CompanyAccessService::class)->canManage($this->user());
    }

    protected function prepareForValidation(): void
    {
        $stringFields = [
            'name',
            'activity_type',
            'director_full_name',
            'contact_person',
            'phone',
            'email',
            'website',
            'legal_address',
            'actual_address',
            'licenses_and_regulatory_documents',
            'notes',
            'investor_full_name',
            'investor_email',
        ];
        $normalized = [];

        foreach ($stringFields as $field) {
            if (! $this->exists($field)) {
                continue;
            }

            $value = trim((string) $this->input($field));
            $normalized[$field] = $value !== '' ? $value : null;
        }

        if ($this->exists('bin')) {
            $normalized['bin'] = preg_replace(
                '/\D+/',
                '',
                (string) $this->input('bin')
            );
        }

        if (is_string($this->input('investor_country_code'))) {
            $country = strtoupper(trim($this->input('investor_country_code')));
            $normalized['investor_country_code'] = $country !== '' ? $country : null;
        }

        if (is_string($this->input('registration_location'))) {
            $location = trim($this->input('registration_location'));
            $normalized['registration_location'] = $location !== '' ? $location : null;
        }

        $this->merge($normalized);
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $company = $this->route('company');
        $investorId = $company?->investor()->value('users.id');
        $requiresInvestor = $investorId !== null
            || $this->boolean('create_investor')
            || $this->anyFilled([
                'investor_full_name',
                'investor_email',
                'investor_password',
                'investor_password_confirmation',
            ]);

        return [
            'legal_form' => [
                'required',
                Rule::in(array_keys(Company::LEGAL_FORMS)),
            ],
            'name' => 'required|string|max:255',
            'investor_country_code' => ['nullable', 'string', 'size:2', Rule::in(InvestorCountries::codes())],
            'bin' => [
                'required',
                'digits:12',
                Rule::unique('companies', 'bin')->ignore($company?->id),
            ],
            'registration_date' => 'required|date|before_or_equal:today',
            'registration_location' => 'nullable|string|max:255',
            'region_id' => 'nullable|integer|exists:regions,id',
            'activity_type' => 'required|string|max:255',
            'director_full_name' => 'required|string|max:255',
            'contact_person' => 'nullable|string|max:255',
            'phone' => 'required|string|max:30',
            'email' => 'nullable|email:rfc|max:255',
            'website' => 'nullable|url:http,https|max:255',
            'legal_address' => 'required|string|max:1000',
            'actual_address' => 'nullable|string|max:1000',
            'licenses_and_regulatory_documents' => 'nullable|string|max:10000',
            'documents' => 'nullable|array|max:10',
            'documents.*' => [
                'required',
                'file',
                'max:10240',
                'mimes:'.PrivateFileService::DOCUMENT_MIMES,
            ],
            'status' => [
                'required',
                Rule::in(array_keys(Company::STATUSES)),
            ],
            'notes' => 'nullable|string|max:5000',
            'create_investor' => 'sometimes|boolean',
            'investor_full_name' => [
                Rule::requiredIf($requiresInvestor),
                'nullable',
                'string',
                'max:255',
            ],
            'investor_email' => [
                Rule::requiredIf($requiresInvestor),
                'nullable',
                'email:rfc',
                'max:255',
                Rule::unique('users', 'email')->ignore($investorId),
            ],
            'investor_password' => [
                Rule::requiredIf($requiresInvestor && $investorId === null),
                'nullable',
                'string',
                'min:8',
                'confirmed',
            ],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'legal_form.required' => 'Ұйымдық-құқықтық нысанды таңдаңыз.',
            'name.required' => 'Компанияның ресми атауын енгізіңіз.',
            'investor_country_code.in' => 'Таңдалған инвестор елі жарамсыз.',
            'bin.required' => 'БСН/БИН енгізіңіз.',
            'bin.digits' => 'БСН/БИН дәл 12 саннан тұруы керек.',
            'bin.unique' => 'Бұл БСН/БИН басқа компанияға тіркелген.',
            'registration_date.required' => 'Тіркелген күнін енгізіңіз.',
            'registration_location.string' => 'Тіркелген қала/өңірді мәтінмен енгізіңіз.',
            'registration_location.max' => 'Тіркелген қала/өңір 255 таңбадан аспауы керек.',
            'activity_type.required' => 'Негізгі қызмет саласын енгізіңіз.',
            'director_full_name.required' => 'Басшының аты-жөнін енгізіңіз.',
            'phone.required' => 'Байланыс телефонын енгізіңіз.',
            'email.email' => 'Email форматы дұрыс емес.',
            'website.url' => 'Сайт адресі http:// немесе https:// арқылы басталуы керек.',
            'legal_address.required' => 'Заңды мекенжайды енгізіңіз.',
            'licenses_and_regulatory_documents.max' => 'Лицензиялар мен нормативтік құжаттар туралы мәлімет 10 000 таңбадан аспауы керек.',
            'documents.max' => 'Бір ретте 10 файлдан артық жүктеуге болмайды.',
            'documents.*.max' => 'Әр файлдың көлемі 10 МБ-тан аспауы керек.',
            'documents.*.mimes' => 'Құжат форматы қолдау көрсетілетін форматтардың біріне сәйкес болуы керек.',
            'status.required' => 'Компания статусын таңдаңыз.',
            'investor_full_name.required' => 'Инвестор аккаунтының аты-жөнін енгізіңіз.',
            'investor_email.required' => 'Инвестор аккаунтының email адресін енгізіңіз.',
            'investor_email.email' => 'Инвестор аккаунтының email форматы дұрыс емес.',
            'investor_email.unique' => 'Бұл email басқа аккаунтқа тіркелген.',
            'investor_password.required' => 'Инвестор аккаунтына құпия сөз енгізіңіз.',
            'investor_password.min' => 'Құпия сөз кемінде 8 таңбадан тұруы керек.',
            'investor_password.confirmed' => 'Құпия сөзді растау сәйкес келмейді.',
        ];
    }
}
