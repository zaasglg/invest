<?php

use App\Models\Company;
use App\Models\InvestmentProject;
use App\Models\Region;
use App\Models\Role;
use App\Models\User;
use Inertia\Testing\AssertableInertia as Assert;

function registrationLocationAdministrator(): User
{
    return User::factory()->create([
        'role' => 'admin',
        'role_id' => Role::firstOrCreate(['name' => 'superadmin'], ['display_name' => 'Әкімші'])->id,
    ]);
}

function registrationLocationDistrict(string $name): Region
{
    return Region::create([
        'name' => $name, 'type' => 'district', 'color' => '#0891B2', 'icon' => 'factory',
    ]);
}

function registrationLocationCompanyPayload(array $overrides = []): array
{
    return [
        'legal_form' => 'other',
        'name' => 'Shanghai investment company',
        'bin' => '123456789012',
        'registration_date' => '2020-01-15',
        'investor_country_code' => 'CN',
        'activity_type' => 'Өндіріс',
        'director_full_name' => 'Компания басшысы',
        'phone' => '+86 21 1234 5678',
        'legal_address' => 'Қытай, Шанхай қаласы',
        'status' => 'active',
        ...$overrides,
    ];
}

test('company registration location is optional free text and does not require a local district', function (array $location, ?string $expected) {
    $admin = registrationLocationAdministrator();

    $this->actingAs($admin)->post(route('companies.store'), registrationLocationCompanyPayload($location))
        ->assertRedirect()->assertSessionHasNoErrors();

    $company = Company::sole();
    expect($company->registration_location)->toBe($expected)
        ->and($company->region_id)->toBeNull()
        ->and($company->investor_country_code)->toBe('CN')
        ->and($company->is_profile_complete)->toBeTrue();

    $this->get(route('companies.edit', $company))->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->where('company.registration_location', $expected)
            ->where('company.region_id', null));
})->with([
    'foreign city' => [['registration_location' => '  Шанхай қаласы  '], 'Шанхай қаласы'],
    'omitted' => [[], null],
    'explicit null' => [['registration_location' => null], null],
    'blank' => [['registration_location' => '   '], null],
]);

test('a complete company without a registration district remains available to projects and profile filters', function () {
    $admin = registrationLocationAdministrator();
    $company = Company::factory()->create([
        'region_id' => null, 'registration_location' => null,
    ]);

    expect($company->is_profile_complete)->toBeTrue()
        ->and(Company::profileComplete()->whereKey($company->id)->exists())->toBeTrue();

    $this->actingAs($admin)->get(route('companies.index', ['profile' => 'complete']))->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->has('companies.data', 1)
            ->where('companies.data.0.id', $company->id));
    $this->get(route('companies.index', ['profile' => 'incomplete']))->assertOk()
        ->assertInertia(fn (Assert $page) => $page->has('companies.data', 0));
    $this->get(route('investment-projects.create'))->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->has('companies', 1)
            ->where('companies.0.id', $company->id));
});

test('editing and clearing a company registration location leaves its project district unchanged', function (?string $cleared) {
    $admin = registrationLocationAdministrator();
    $legacyRegion = registrationLocationDistrict('Компанияның бұрынғы ауданы');
    $projectRegion = registrationLocationDistrict('Жоба орналасқан аудан');
    $company = Company::factory()->create([
        'region_id' => $legacyRegion->id, 'registration_location' => $legacyRegion->name,
    ]);
    $project = InvestmentProject::create([
        'name' => 'Қытай компаниясының Түркістандағы жобасы',
        'status' => 'plan', 'created_by' => $admin->id,
        'company_id' => $company->id, 'region_id' => $projectRegion->id,
    ]);
    $payload = registrationLocationCompanyPayload([
        'bin' => $company->bin, 'registration_location' => 'Шанхай қаласы',
    ]);

    $this->actingAs($admin)->put(route('companies.update', $company), $payload)
        ->assertRedirect()->assertSessionHasNoErrors();
    expect($company->fresh()->registration_location)->toBe('Шанхай қаласы')
        ->and($project->fresh()->region_id)->toBe($projectRegion->id);

    $this->put(route('companies.update', $company), [...$payload, 'registration_location' => $cleared])
        ->assertRedirect()->assertSessionHasNoErrors();

    expect($company->fresh()->registration_location)->toBeNull()
        ->and($company->fresh()->region_id)->toBe($legacyRegion->id)
        ->and($project->fresh()->region_id)->toBe($projectRegion->id);
    $this->get(route('companies.show', $company))->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->where('company.registration_location', null)
            ->where('projects.data.0.region_id', $projectRegion->id));
})->with(['empty string' => [''], 'explicit null' => [null]]);

test('invalid registration locations cannot overwrite company data', function (mixed $invalid) {
    $admin = registrationLocationAdministrator();
    $company = Company::factory()->create(['registration_location' => 'Шанхай қаласы']);

    $this->actingAs($admin)->put(route('companies.update', $company), registrationLocationCompanyPayload([
        'bin' => $company->bin, 'registration_location' => $invalid,
    ]))->assertSessionHasErrors('registration_location');

    expect($company->fresh()->registration_location)->toBe('Шанхай қаласы');
})->with([
    'array' => [['Шанхай']],
    'too long' => [str_repeat('a', 256)],
]);

test('registration location backfill preserves company links and project district data', function () {
    $admin = registrationLocationAdministrator();
    $legacyRegion = registrationLocationDistrict('Бұрын тіркелген аудан');
    $projectRegion = registrationLocationDistrict('Жоба орналасқан аудан');
    $company = Company::factory()->create(['region_id' => $legacyRegion->id]);
    $unregistered = Company::factory()->create(['region_id' => null]);
    $project = InvestmentProject::create([
        'name' => 'Бұрынғы компанияға байланысты жоба', 'status' => 'plan',
        'created_by' => $admin->id, 'company_id' => $company->id, 'region_id' => $projectRegion->id,
    ]);
    $companyCount = Company::count();
    $projectCount = InvestmentProject::count();
    $migration = require database_path('migrations/2026_12_03_000001_add_company_registration_locations.php');

    // The suite's RefreshDatabase transaction and TestCase guard isolate this
    // schema round-trip from the normal application database.
    $migration->down();
    $migration->up();

    expect($company->fresh()->registration_location)->toBe($legacyRegion->name)
        ->and($company->fresh()->region_id)->toBe($legacyRegion->id)
        ->and($unregistered->fresh()->registration_location)->toBeNull()
        ->and($project->fresh()->company_id)->toBe($company->id)
        ->and($project->fresh()->region_id)->toBe($projectRegion->id)
        ->and(Company::count())->toBe($companyCount)
        ->and(InvestmentProject::count())->toBe($projectCount);
});
