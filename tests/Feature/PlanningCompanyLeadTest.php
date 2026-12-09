<?php

use App\Models\Company;
use App\Models\InvestmentProject;
use App\Models\ProjectType;
use App\Models\Region;
use App\Models\Role;
use App\Models\User;
use App\Services\ProjectCompanyService;
use Illuminate\Support\Facades\Http;
use Illuminate\Validation\ValidationException;
use Inertia\Testing\AssertableInertia as Assert;

function companyLeadUser(string $role = 'superadmin', ?string $direction = null): User
{
    return User::factory()->create([
        'role' => 'district_user',
        'role_id' => Role::firstOrCreate(['name' => $role], ['display_name' => $role])->id,
        'invest_sub_role' => $direction,
    ]);
}

function companyLeadRegion(): Region
{
    return Region::create([
        'name' => 'Компанияның бастапқы кезеңі ауданы',
        'type' => 'district',
        'color' => '#123456',
        'icon' => 'factory',
    ]);
}

function companyLeadPayload(Region $region, array $overrides = []): array
{
    return [
        'name' => 'Компаниясы анықталатын жоба',
        'region_id' => $region->id,
        'status' => 'plan',
        'investor_country_code' => 'CN',
        ...$overrides,
    ];
}

function companyLeadUpdate(InvestmentProject $project, array $overrides = []): array
{
    return companyLeadPayload($project->region, [
        'name' => $project->name,
        'company_id' => $project->company_id,
        'company_name' => $project->company?->name ?? $project->company_name,
        'investor_country_code' => $project->investor_country_code,
        'total_investment' => $project->total_investment,
        'project_type_ids' => $project->projectTypes()->pluck('project_types.id')->all(),
        'status' => $project->status,
        ...$overrides,
    ]);
}

beforeEach(function () {
    Http::preventStrayRequests();
    Http::fake();
});

test('a named planned lead creates an incomplete company and keeps an unknown investment amount', function () {
    $admin = companyLeadUser();
    $region = companyLeadRegion();

    $this->actingAs($admin)->post(route('investment-projects.store'), companyLeadPayload($region, [
        'company_name' => 'Жаңа инвестор компаниясы',
    ]))->assertRedirect()->assertSessionHasNoErrors();

    $project = InvestmentProject::sole();
    $company = Company::sole();
    expect($project->company_id)->toBe($company->id)
        ->and($project->company_name)->toBe('Жаңа инвестор компаниясы')
        ->and($project->total_investment)->toBeNull()
        ->and($company->name)->toBe('Жаңа инвестор компаниясы')
        ->and($company->investor_country_code)->toBe('CN')
        ->and($company->is_profile_complete)->toBeFalse();

    $this->get(route('investment-projects.edit', $project))->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->where('project.company.name', $company->name)
            ->where('project.company.investor_country_code', 'CN'));
    $this->get(route('companies.show', $company))->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->where('company.is_profile_complete', false)
            ->where('company.investor_country_code', 'CN'));
});

test('an unnamed planned lead retains its country until a company name is supplied', function () {
    $admin = companyLeadUser();
    $region = companyLeadRegion();
    $this->actingAs($admin)->post(route('investment-projects.store'), companyLeadPayload($region))
        ->assertRedirect()->assertSessionHasNoErrors();

    $project = InvestmentProject::sole();
    expect($project->company_id)->toBeNull()
        ->and($project->investor_country_code)->toBe('CN')
        ->and(Company::count())->toBe(0);

    $this->put(route('investment-projects.update', $project), companyLeadUpdate($project, [
        'company_name' => 'Кейін анықталған компания',
    ]))->assertRedirect()->assertSessionHasNoErrors();

    $project->refresh();
    expect(Company::count())->toBe(1)
        ->and($project->company->name)->toBe('Кейін анықталған компания')
        ->and($project->company->investor_country_code)->toBe('CN');
});

test('renaming a private company draft updates its card without creating duplicates', function () {
    $admin = companyLeadUser();
    $region = companyLeadRegion();
    $this->actingAs($admin)->post(route('investment-projects.store'), companyLeadPayload($region, ['company_name' => 'Бірінші атау']))
        ->assertRedirect()->assertSessionHasNoErrors();
    $project = InvestmentProject::sole();
    $companyId = $project->company_id;

    foreach (['Түзетілген атау', 'Түзетілген атау'] as $name) {
        $this->put(route('investment-projects.update', $project), companyLeadUpdate($project->refresh(), [
            'company_name' => $name, 'investor_country_code' => 'TR',
        ]))->assertRedirect()->assertSessionHasNoErrors();
    }

    expect(Company::count())->toBe(1)
        ->and($project->fresh()->company_id)->toBe($companyId)
        ->and(Company::findOrFail($companyId)->name)->toBe('Түзетілген атау')
        ->and($project->fresh()->investor_country_code)->toBe('TR');
});

test('clearing a planned company name unlinks it without deleting the company or country', function () {
    $admin = companyLeadUser();
    $region = companyLeadRegion();
    $this->actingAs($admin)->post(route('investment-projects.store'), companyLeadPayload($region, ['company_name' => 'Уақытша атау']))
        ->assertRedirect()->assertSessionHasNoErrors();
    $project = InvestmentProject::sole();
    $companyId = $project->company_id;

    $this->put(route('investment-projects.update', $project), companyLeadUpdate($project, ['company_name' => '']))
        ->assertRedirect()->assertSessionHasNoErrors();

    expect($project->fresh()->company_id)->toBeNull()
        ->and($project->fresh()->company_name)->toBeNull()
        ->and($project->fresh()->investor_country_code)->toBe('CN')
        ->and(Company::find($companyId))->not->toBeNull();
});

test('planned companies must be completed before reserve acceptance and later operational status changes', function (string $status) {
    $admin = companyLeadUser();
    $support = companyLeadUser('invest', User::INVEST_SUB_ROLE_TURKISTAN_ACCOMPANIMENT);
    $region = companyLeadRegion();
    $this->actingAs($admin)->post(route('investment-projects.store'), companyLeadPayload($region, ['company_name' => 'Толықтырылатын компания']))
        ->assertRedirect()->assertSessionHasNoErrors();
    $project = InvestmentProject::sole();
    $type = ProjectType::create(['name' => 'Өндіріс']);
    $payload = companyLeadUpdate($project, [
        'attraction_stage' => 'handover',
        'total_investment' => 1000,
        'project_type_ids' => [$type->id],
    ]);

    $this->put(route('investment-projects.update', $project), $payload)
        ->assertRedirect()->assertSessionHasNoErrors();
    $this->actingAs($support)->post(route('project-reserves.accept', $project))
        ->assertSessionHasErrors('company_id');
    expect($project->fresh()->status)->toBe('plan')
        ->and($project->fresh()->attraction_handover_accepted_at)->toBeNull();

    $this->actingAs($admin)->put(route('companies.update', $project->company_id), [
        'legal_form' => 'too', 'name' => 'Толықтырылатын компания',
        'investor_country_code' => 'CN', 'bin' => '123456789012',
        'registration_date' => '2020-01-01', 'region_id' => $region->id,
        'activity_type' => 'Өндіріс', 'director_full_name' => 'Тест басшысы',
        'phone' => '+7 700 123 45 67', 'legal_address' => 'Тест мекенжайы',
        'status' => 'active',
    ])->assertRedirect()->assertSessionHasNoErrors();

    $this->actingAs($support)->post(route('project-reserves.accept', $project))
        ->assertRedirect()->assertSessionHasNoErrors();
    expect($project->fresh()->status)->toBe('implementation')
        ->and($project->fresh()->attraction_handover_accepted_by)->toBe($support->id);

    $this->actingAs($admin)->put(route('investment-projects.update', $project), companyLeadUpdate($project->refresh(), [
        'status' => $status,
    ]))
        ->assertRedirect()->assertSessionHasNoErrors();
    expect($project->fresh()->status)->toBe($status)
        ->and($project->fresh()->investor_country_code)->toBe('CN')
        ->and($project->fresh()->company->is_profile_complete)->toBeTrue();
})->with(['implementation', 'launched', 'suspended']);

test('a reserve cannot bypass company completion when accepting into implementation', function () {
    $admin = companyLeadUser();
    $region = companyLeadRegion();
    $draft = Company::create(['name' => 'Резервтің бастапқы компаниясы', 'legal_form' => 'other', 'status' => 'active', 'investor_country_code' => 'CN']);
    $submitter = companyLeadUser('invest', User::INVEST_SUB_ROLE_TURKISTAN_ATTRACTION);
    $support = companyLeadUser('invest', User::INVEST_SUB_ROLE_TURKISTAN_ACCOMPANIMENT);
    $project = InvestmentProject::create(companyLeadPayload($region, [
        'company_id' => $draft->id, 'company_name' => $draft->name,
        'attraction_stage' => 'handover', 'created_by' => $admin->id,
        'attraction_handover_requested_at' => now(),
        'attraction_handover_requested_by' => $submitter->id,
    ]));
    $project->curators()->attach($submitter);

    $this->actingAs($support)->post(route('project-reserves.accept', $project))
        ->assertSessionHasErrors('company_id');
    expect($project->fresh()->status)->toBe('plan')
        ->and($project->fresh()->attraction_handover_accepted_at)->toBeNull();
});

test('selecting another company for an operational project derives country from that company', function () {
    $admin = companyLeadUser();
    $region = companyLeadRegion();
    $first = Company::factory()->create(['region_id' => $region->id, 'investor_country_code' => 'CN']);
    $second = Company::factory()->create(['region_id' => $region->id, 'investor_country_code' => 'TR']);
    $type = ProjectType::create(['name' => 'Өндіріс']);
    $project = InvestmentProject::create(companyLeadPayload($region, [
        'status' => 'implementation', 'company_id' => $first->id,
        'company_name' => $first->display_name, 'total_investment' => 1000,
        'project_type_id' => $type->id, 'created_by' => $admin->id,
    ]));

    $this->actingAs($admin)->put(route('investment-projects.update', $project), companyLeadUpdate($project, [
        'company_id' => $second->id, 'project_type_ids' => [$type->id],
    ]))->assertRedirect()->assertSessionHasNoErrors();

    expect($project->fresh()->company_id)->toBe($second->id)
        ->and($project->fresh()->investor_country_code)->toBe('TR');
});

test('renaming a planned lead creates a separate draft instead of renaming shared or complete companies', function (bool $complete, bool $shared) {
    $admin = companyLeadUser();
    $region = companyLeadRegion();
    $company = $complete
        ? Company::factory()->create(['region_id' => $region->id, 'name' => 'Өзгермейтін компания', 'investor_country_code' => 'CN'])
        : Company::create(['legal_form' => 'other', 'name' => 'Өзгермейтін компания', 'status' => 'active', 'investor_country_code' => 'CN']);
    $project = InvestmentProject::create(companyLeadPayload($region, ['company_id' => $company->id, 'company_name' => $company->display_name, 'created_by' => $admin->id]));
    $other = $shared ? InvestmentProject::create(companyLeadPayload($region, ['name' => 'Басқа жоба', 'company_id' => $company->id, 'created_by' => $admin->id])) : null;

    $this->actingAs($admin)->put(route('investment-projects.update', $project), companyLeadUpdate($project, ['company_name' => 'Бөлек компания']))
        ->assertRedirect()->assertSessionHasNoErrors();

    expect($project->fresh()->company_id)->not->toBe($company->id)
        ->and($project->fresh()->company->name)->toBe('Бөлек компания')
        ->and($company->fresh()->name)->toBe('Өзгермейтін компания')
        ->and(Company::count())->toBe(2);
    if ($other) {
        expect($other->fresh()->company_id)->toBe($company->id);
    }
})->with([[true, false], [true, true], [false, true]]);

test('selecting a company without a country preserves the existing project country', function () {
    $admin = companyLeadUser();
    $region = companyLeadRegion();
    $first = Company::factory()->create(['region_id' => $region->id, 'investor_country_code' => 'CN']);
    $second = Company::factory()->create(['region_id' => $region->id, 'investor_country_code' => null]);
    $type = ProjectType::create(['name' => 'Өндіріс']);
    $project = InvestmentProject::create(companyLeadPayload($region, [
        'status' => 'implementation', 'company_id' => $first->id,
        'company_name' => $first->display_name, 'total_investment' => 1000,
        'project_type_id' => $type->id, 'created_by' => $admin->id,
    ]));

    $this->actingAs($admin)->put(route('investment-projects.update', $project), companyLeadUpdate($project, [
        'company_id' => $second->id, 'project_type_ids' => [$type->id],
    ]))->assertRedirect()->assertSessionHasNoErrors();

    expect($project->fresh()->company_id)->toBe($second->id)
        ->and($project->fresh()->investor_country_code)->toBe('CN')
        ->and($second->fresh()->investor_country_code)->toBe('CN');
});

test('updating the company country updates its linked project country after planning', function () {
    $admin = companyLeadUser();
    $region = companyLeadRegion();
    $company = Company::factory()->create(['region_id' => $region->id, 'investor_country_code' => 'CN']);
    $project = InvestmentProject::create(companyLeadPayload($region, [
        'status' => 'implementation', 'company_id' => $company->id,
        'company_name' => $company->display_name, 'created_by' => $admin->id,
    ]));

    $this->actingAs($admin)->put(route('companies.update', $company), [
        ...$company->only(['legal_form', 'name', 'bin', 'region_id', 'activity_type', 'director_full_name', 'phone', 'legal_address', 'status']),
        'registration_date' => $company->registration_date->toDateString(),
        'investor_country_code' => 'TR',
    ])->assertRedirect()->assertSessionHasNoErrors();

    expect($company->fresh()->investor_country_code)->toBe('TR')
        ->and($project->fresh()->investor_country_code)->toBe('TR');
});

test('changing a planned company name cannot silently retain the old company on a status transition', function (?string $name) {
    $admin = companyLeadUser();
    $region = companyLeadRegion();
    $company = Company::factory()->create(['region_id' => $region->id, 'investor_country_code' => 'CN']);
    $type = ProjectType::create(['name' => 'Өндіріс']);
    $project = InvestmentProject::create(companyLeadPayload($region, [
        'company_id' => $company->id, 'company_name' => $company->display_name, 'created_by' => $admin->id,
    ]));

    // The administrator's reserve guard runs before company preparation on an
    // HTTP status change. Exercise the company invariant itself so the higher
    // level guard cannot hide a stale company ID/name mismatch regression.
    try {
        app(ProjectCompanyService::class)->prepare(companyLeadUpdate($project, [
            'status' => 'implementation', 'company_name' => $name,
            'total_investment' => 1000, 'project_type_ids' => [$type->id],
        ]), $admin, $project);
        $this->fail('A changed planned company name must not silently retain the old company.');
    } catch (ValidationException $exception) {
        expect($exception->errors())->toHaveKey('company_id');
    }

    expect($project->fresh()->status)->toBe('plan')
        ->and($project->fresh()->company_id)->toBe($company->id)
        ->and($company->fresh()->name)->toBe($company->name)
        ->and(Company::count())->toBe(1);
})->with(['Басқа компания', null]);

test('an invalid country fails atomically without creating an orphan company', function () {
    $this->actingAs(companyLeadUser())->post(route('investment-projects.store'), companyLeadPayload(companyLeadRegion(), [
        'company_name' => 'Сақталмайтын компания', 'investor_country_code' => 'ZZ',
    ]))->assertSessionHasErrors('investor_country_code');

    expect(Company::count())->toBe(0)->and(InvestmentProject::count())->toBe(0);
});

test('read only accounts cannot create project company drafts', function (string $role) {
    $user = companyLeadUser($role);
    $region = companyLeadRegion();
    $user->update(['region_id' => $region->id]);
    $this->actingAs($user)->post(route('investment-projects.store'), companyLeadPayload($region, ['company_name' => 'Рұқсатсыз компания']))
        ->assertForbidden();

    expect(Company::count())->toBe(0)->and(InvestmentProject::count())->toBe(0);
})->with(['akim', 'zamakim', 'prokuror', 'investor']);
