<?php

use App\Models\Company;
use App\Models\InvestmentProject;
use App\Models\Region;
use App\Models\Role;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Inertia\Testing\AssertableInertia as Assert;

function companyCountryCoreUser(): User
{
    return User::factory()->create([
        'role' => 'admin',
        'role_id' => Role::firstOrCreate(['name' => 'superadmin'], ['display_name' => 'Әкімші'])->id,
    ]);
}

function companyCountryCoreRegion(): Region
{
    return Region::create(['name' => 'Компания елі ауданы', 'type' => 'district', 'color' => '#123456', 'icon' => 'factory']);
}

beforeEach(function () {
    Http::preventStrayRequests();
    Http::fake();
});

test('company country and name changes update every project snapshot including archived and deleted records', function () {
    $admin = companyCountryCoreUser();
    $region = companyCountryCoreRegion();
    $company = Company::factory()->create(['region_id' => $region->id, 'investor_country_code' => ' cn ']);
    $projects = collect([[], ['is_archived' => true], ['is_deleted' => true]])
        ->map(fn (array $attributes) => InvestmentProject::create([
            'name' => 'Компанияның жобасы', 'status' => 'plan', 'company_id' => $company->id,
            'region_id' => $region->id, 'created_by' => $admin->id,
            'investor_country_code' => 'DE', ...$attributes,
        ]));
    $active = $projects->first();
    $active->issues()->create(['title' => 'Ел бойынша мәселе', 'description' => 'Жоба мәселесі', 'severity' => 'medium', 'status' => 'open']);

    expect($company->investor_country_code)->toBe('CN')
        ->and($active->investor_country_code)->toBe('CN');

    DB::transaction(fn () => $company->update(['name' => 'Жаңа компания атауы', 'investor_country_code' => ' tr ']));

    foreach ($projects as $project) {
        $snapshot = DB::table('investment_projects')->find($project->id);
        expect($snapshot->company_name)->toBe($company->display_name)
            ->and($snapshot->investor_country_code)->toBe('TR');
    }

    $this->actingAs($admin)->get(route('dashboard', ['dashboard_mode' => 'attraction']))->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->has('attractionCountries', 1)
            ->where('attractionCountries.0.country_code', 'TR')
            ->where('attractionCountries.0.project_count', 1));

    $this->get(route('issues.index', ['investor_country_code' => 'TR']))->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->has('issues.data', 1)
            ->where('issues.data.0.entity_id', $active->id));
});

test('editing an unrelated company field preserves unresolved legacy country while an explicit country clear is mirrored', function () {
    $creator = companyCountryCoreUser();
    $region = companyCountryCoreRegion();
    $company = Company::factory()->create(['region_id' => $region->id]);
    $project = InvestmentProject::create([
        'name' => 'Бұрынғы ел дерегі', 'status' => 'plan', 'company_id' => $company->id,
        'region_id' => $region->id, 'investor_country_code' => 'CN', 'created_by' => $creator->id,
    ]);

    $company->update(['name' => 'Толықтырылған компания']);
    expect($project->fresh()->investor_country_code)->toBe('CN');

    $company->update(['investor_country_code' => 'TR']);
    expect($project->fresh()->investor_country_code)->toBe('TR');
    $company->update(['investor_country_code' => null]);
    expect($project->fresh()->investor_country_code)->toBeNull();
});

test('selecting a different company derives the project country from that company', function () {
    $creator = companyCountryCoreUser();
    $region = companyCountryCoreRegion();
    $first = Company::factory()->create(['region_id' => $region->id, 'investor_country_code' => 'CN']);
    $second = Company::factory()->create(['region_id' => $region->id, 'investor_country_code' => 'TR']);
    $project = InvestmentProject::create([
        'name' => 'Компаниясы өзгеретін жоба', 'status' => 'implementation',
        'company_id' => $first->id, 'region_id' => $region->id, 'created_by' => $creator->id,
    ]);

    $project->update(['company_id' => $second->id, 'investor_country_code' => 'DE']);

    expect($project->fresh()->investor_country_code)->toBe('TR')
        ->and($project->fresh()->company_name)->toBe($second->display_name);
});

test('company country validation normalizes supported values and rejects unsupported codes', function () {
    $admin = companyCountryCoreUser();
    $region = companyCountryCoreRegion();
    $company = Company::factory()->create(['region_id' => $region->id]);
    $payload = [
        ...$company->only([
            'name', 'legal_form', 'bin', 'region_id', 'activity_type',
            'director_full_name', 'phone', 'legal_address', 'status',
        ]),
        'registration_date' => $company->registration_date->toDateString(),
        'investor_country_code' => ' tr ',
    ];

    $this->actingAs($admin)->put(route('companies.update', $company), $payload)
        ->assertRedirect()->assertSessionHasNoErrors();
    expect($company->fresh()->investor_country_code)->toBe('TR');

    $this->put(route('companies.update', $company), [...$payload, 'investor_country_code' => 'ZZ'])
        ->assertSessionHasErrors('investor_country_code');
    $this->put(route('companies.update', $company), [...$payload, 'investor_country_code' => ['TR']])
        ->assertSessionHasErrors('investor_country_code');
    expect($company->fresh()->investor_country_code)->toBe('TR');
});

test('country backfill mirrors only unambiguous company countries while preserving conflicts and unnamed leads', function () {
    $creator = companyCountryCoreUser();
    $region = companyCountryCoreRegion();
    $agreed = Company::factory()->create(['region_id' => $region->id]);
    $conflicted = Company::factory()->create(['region_id' => $region->id]);
    $unlinked = InvestmentProject::create(['name' => 'Компаниясыз жоба', 'region_id' => $region->id, 'status' => 'plan', 'investor_country_code' => 'DE', 'created_by' => $creator->id]);
    $namedLead = InvestmentProject::create(['name' => 'Компания атауы бар жоба', 'company_name' => 'Бұрын енгізілген компания', 'region_id' => $region->id, 'status' => 'plan', 'investor_country_code' => 'TR', 'created_by' => $creator->id]);

    foreach ([[$agreed, 'CN'], [$agreed, 'cn'], [$agreed, null], [$conflicted, 'CN'], [$conflicted, 'TR']] as [$company, $country]) {
        InvestmentProject::create(['name' => 'Бұрынғы жоба', 'region_id' => $region->id, 'status' => 'plan', 'company_id' => $company->id, 'investor_country_code' => $country, 'created_by' => $creator->id]);
    }
    $conflictingCountries = DB::table('investment_projects')->where('company_id', $conflicted->id)
        ->orderBy('id')->pluck('investor_country_code', 'id')->all();
    $migration = require database_path('migrations/2026_12_03_000000_add_investor_country_to_companies.php');

    // RefreshDatabase isolates this schema round-trip from the live database.
    $migration->down();
    $migration->up();

    expect($agreed->fresh()->investor_country_code)->toBe('CN')
        ->and($conflicted->fresh()->investor_country_code)->toBeNull()
        ->and(DB::table('investment_projects')->where('company_id', $agreed->id)->pluck('investor_country_code')->all())->toBe(['CN', 'CN', 'CN'])
        ->and(DB::table('investment_projects')->where('company_id', $conflicted->id)->orderBy('id')->pluck('investor_country_code', 'id')->all())->toBe($conflictingCountries)
        ->and($unlinked->fresh()->company_id)->toBeNull()
        ->and($unlinked->fresh()->investor_country_code)->toBe('DE')
        ->and($namedLead->fresh()->company->name)->toBe('Бұрын енгізілген компания')
        ->and($namedLead->fresh()->company->investor_country_code)->toBe('TR')
        ->and($namedLead->fresh()->company->is_profile_complete)->toBeFalse();
});
