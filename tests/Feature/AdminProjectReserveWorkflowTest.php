<?php

use App\Models\Company;
use App\Models\InvestmentProject;
use App\Models\KpiLog;
use App\Models\ProjectType;
use App\Models\Region;
use App\Models\Role;
use App\Models\Sez;
use App\Models\TaskNotification;
use App\Models\User;
use Illuminate\Http\Client\Request as ClientRequest;
use Illuminate\Support\Facades\Http;
use Inertia\Testing\AssertableInertia as Assert;

function adminReserveUser(string $role = 'superadmin', ?string $direction = null, ?Region $region = null): User
{
    return User::factory()->create([
        'role' => $role === 'superadmin' ? 'admin' : 'district_user',
        'role_id' => Role::firstOrCreate(['name' => $role], ['display_name' => $role])->id,
        'invest_sub_role' => $direction,
        'region_id' => $region?->id,
    ]);
}

function adminReserveRegion(string $name = 'Әкімші резервінің ауданы'): Region
{
    return Region::create(['name' => $name, 'type' => 'district', 'color' => '#0891B2', 'icon' => 'factory']);
}

function adminReservePayload(Region $region, array $extra = []): array
{
    return [
        'name' => 'Әкімші сүйемелдеуге жіберген жоба',
        'region_id' => $region->id,
        'status' => 'plan',
        'attraction_stage' => 'handover',
        ...$extra,
    ];
}

function adminReservePending(User $admin, Region $region, array $extra = []): InvestmentProject
{
    return InvestmentProject::create(adminReservePayload($region, [
        'created_by' => $admin->id,
        'attraction_handover_origin' => 'admin',
        'attraction_handover_requested_at' => now(),
        'attraction_handover_requested_by' => $admin->id,
        ...$extra,
    ]));
}

beforeEach(function () {
    config()->set('services.telegram.bot_token', 'admin-reserve-test-token');
    Http::preventStrayRequests();
    Http::fake(['api.telegram.org/*' => Http::response(['ok' => true])]);
});

test('administrator sends a new planned project directly into the shared regional support reserve', function (bool $legacyReceiver) {
    $admin = adminReserveUser();
    $region = adminReserveRegion();
    $otherRegion = adminReserveRegion('Басқа резерв ауданы');
    $support = adminReserveUser('invest', 'turkistan_invest', $region);
    $globalSupport = adminReserveUser('invest', 'turkistan_invest');
    $foreignSupport = adminReserveUser('invest', 'turkistan_invest', $otherRegion);
    $support->update(['telegram_chat_id' => 'admin-reserve-support-chat']);
    $globalSupport->update(['telegram_chat_id' => 'admin-reserve-global-chat']);

    $this->actingAs($admin)->post(route('investment-projects.store'), adminReservePayload($region, [
        ...($legacyReceiver ? ['attraction_handover_to_id' => $support->id] : []),
    ]))->assertSessionHasNoErrors()->assertRedirect();

    $project = InvestmentProject::sole();
    expect($project->status)->toBe('plan')
        ->and($project->attraction_handover_origin)->toBe('admin')
        ->and($project->attraction_handover_to_id)->toBeNull()
        ->and($project->attraction_handover_requested_by)->toBe($admin->id)
        ->and($project->attraction_handover_requested_at)->not->toBeNull()
        ->and($project->attraction_handover_accepted_at)->toBeNull();

    $notifications = TaskNotification::where('dedupe_key', 'like', "reserve-request:{$project->id}:%")->get();
    expect($notifications->pluck('user_id')->sort()->values()->all())
        ->toBe(collect([$support->id, $globalSupport->id])->sort()->values()->all())
        ->and($notifications->where('user_id', $foreignSupport->id))->toHaveCount(0);
    foreach ([$support, $globalSupport] as $viewer) {
        $notification = $notifications->firstWhere('user_id', $viewer->id);
        expect(TaskNotification::visibleTo($viewer)->whereKey($notification->id)->exists())->toBeTrue()
            ->and($notification->destination_url)->toBe(route('investment-projects.show', $project, false));
    }
    Http::assertSent(fn (ClientRequest $request) => $request['chat_id'] === 'admin-reserve-support-chat'
        && str_contains($request['text'], route('investment-projects.show', $project)));
    Http::assertSent(fn (ClientRequest $request) => $request['chat_id'] === 'admin-reserve-global-chat'
        && str_contains($request['text'], route('investment-projects.show', $project)));

    $this->actingAs($support)->get(route('project-reserves.index'))->assertOk()
        ->assertInertia(fn (Assert $page) => $page->has('projects.data', 1)->where('projects.data.0.id', $project->id));
    $this->get(route('investment-projects.show', $project))->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->where('handoverDecisionMode', 'support-reserve')
            ->where('canManageProject', true)
            ->where('canDeleteProject', false)
            ->where('canArchiveProject', false));
    $this->get(route('investment-projects.index'))->assertOk()
        ->assertInertia(fn (Assert $page) => $page->has('projects.data', 0));
    expect(KpiLog::where('project_id', $project->id)->where('event', 'attraction.reserve_submitted')->exists())->toBeTrue();
})->with([false, true]);

test('administrator can reserve an existing project with no Turkistan origin while preserving its author', function () {
    $admin = adminReserveUser();
    $creator = adminReserveUser('invest', 'aea');
    $region = adminReserveRegion();
    $support = adminReserveUser('invest', 'turkistan_invest', $region);
    $project = InvestmentProject::create(adminReservePayload($region, [
        'attraction_stage' => 'potential', 'created_by' => $creator->id,
    ]));
    $project->curators()->attach($creator);

    $this->actingAs($admin)->put(route('investment-projects.update', $project), adminReservePayload($region, [
        'curator_ids' => [$support->id],
    ]))->assertSessionHasNoErrors()->assertRedirect();

    expect($project->fresh()->created_by)->toBe($creator->id)
        ->and($project->fresh()->attraction_handover_origin)->toBe('admin')
        ->and($project->fresh()->attraction_handover_requested_by)->toBe($admin->id)
        ->and($project->fresh()->attraction_handover_to_id)->toBeNull();
    $this->actingAs($support)->get(route('investment-projects.show', $project))->assertOk();
});

test('only reserve acceptance moves an administrator planned project into operational projects', function (string $status) {
    $admin = adminReserveUser();
    $region = adminReserveRegion();
    $company = Company::factory()->create(['region_id' => null, 'registration_location' => 'Шанхай', 'investor_country_code' => 'CN']);
    $type = ProjectType::create(['name' => 'Резерв өндірісі']);
    $project = InvestmentProject::create(adminReservePayload($region, [
        'created_by' => $admin->id, 'company_id' => $company->id, 'attraction_stage' => 'potential',
    ]));

    $this->actingAs($admin)->put(route('investment-projects.update', $project), adminReservePayload($region, [
        'status' => $status, 'company_id' => $company->id,
        'project_type_ids' => [$type->id], 'total_investment' => 1000000,
    ]))->assertSessionHasErrors('status');
    expect($project->fresh()->status)->toBe('plan');
})->with(['implementation', 'launched', 'suspended']);

test('another direction curator cannot bypass an administrator pending reserve', function () {
    $admin = adminReserveUser();
    $region = adminReserveRegion();
    $sectorCurator = adminReserveUser('invest', 'aea');
    $zone = Sez::create(['name' => 'Резервтің АЭА аймағы', 'region_id' => $region->id, 'total_area' => 100, 'status' => 'active']);
    $company = Company::factory()->create(['region_id' => null]);
    $type = ProjectType::create(['name' => 'Резервтің қорғалған түрі']);
    $project = adminReservePending($admin, $region, ['company_id' => $company->id]);
    $project->curators()->attach($sectorCurator);
    $originalRequest = $project->attraction_handover_requested_at->toDateTimeString();

    $this->actingAs($sectorCurator)->put(route('investment-projects.update', $project), adminReservePayload($region, [
        'status' => 'implementation', 'company_id' => $company->id,
        'project_type_ids' => [$type->id], 'total_investment' => 1000,
        'sector' => ['sez-'.$zone->id],
    ]))->assertSessionHasErrors('status');

    $this->put(route('investment-projects.update', $project), adminReservePayload($region, [
        'attraction_stage' => 'potential', 'company_id' => $company->id,
    ]))->assertRedirect()->assertSessionHasNoErrors();
    expect($project->fresh()->status)->toBe('plan')
        ->and($project->fresh()->attraction_stage)->toBe('handover')
        ->and($project->fresh()->attraction_handover_origin)->toBe('admin')
        ->and($project->fresh()->attraction_handover_requested_at->toDateTimeString())->toBe($originalRequest)
        ->and($project->fresh()->attraction_handover_requested_by)->toBe($admin->id);
});

test('administrator can still import an already operational project without a reserve request', function (string $status) {
    $admin = adminReserveUser();
    $region = adminReserveRegion();
    $company = Company::factory()->create(['region_id' => null, 'registration_location' => 'Шанхай', 'investor_country_code' => 'CN']);
    $type = ProjectType::create(['name' => 'Бұрыннан жұмыс істейтін өндіріс']);

    $this->actingAs($admin)->post(route('investment-projects.store'), adminReservePayload($region, [
        'status' => $status, 'company_id' => $company->id,
        'project_type_ids' => [$type->id], 'total_investment' => 1000000,
    ]))->assertSessionHasNoErrors()->assertRedirect();

    $project = InvestmentProject::sole();
    expect($project->status)->toBe($status)
        ->and($project->attraction_handover_requested_at)->toBeNull()
        ->and($project->attraction_handover_origin)->toBeNull();
})->with(['implementation', 'launched', 'suspended']);

test('administrator cannot assign an ordinary planned project to support outside the reserve stage', function () {
    $admin = adminReserveUser();
    $region = adminReserveRegion();
    $support = adminReserveUser('invest', 'turkistan_invest', $region);

    $this->actingAs($admin)->post(route('investment-projects.store'), adminReservePayload($region, [
        'attraction_stage' => 'potential', 'curator_ids' => [$support->id],
    ]))->assertSessionHasErrors('curator_ids');
    expect(InvestmentProject::count())->toBe(0);
});

test('accepting an administrator reserve promotes it and notifies the administrator through a usable link', function () {
    $admin = adminReserveUser();
    $admin->update(['telegram_chat_id' => 'admin-reserve-result-chat']);
    $region = adminReserveRegion();
    $support = adminReserveUser('invest', 'turkistan_invest', $region);
    $project = adminReservePending($admin, $region, [
        'company_id' => Company::factory()->create(['region_id' => null, 'registration_location' => 'Шанхай', 'investor_country_code' => 'CN'])->id,
        'total_investment' => 1000000,
    ]);

    $this->actingAs($support)->post(route('project-reserves.accept', $project))
        ->assertSessionHasNoErrors()->assertRedirect();
    expect($project->fresh()->status)->toBe('implementation')
        ->and($project->fresh()->attraction_handover_accepted_by)->toBe($support->id)
        ->and($project->fresh()->attraction_handover_accepted_at)->not->toBeNull()
        ->and($project->fresh()->investor_country_code)->toBe('CN')
        ->and($project->curators()->whereKey($support->id)->exists())->toBeTrue();
    $this->get(route('investment-projects.index'))->assertOk()
        ->assertInertia(fn (Assert $page) => $page->where('projects.data.0.id', $project->id));
    $this->get(route('project-reserves.index'))->assertOk()
        ->assertInertia(fn (Assert $page) => $page->has('projects.data', 0));
    $notification = TaskNotification::where('user_id', $admin->id)->where('type', 'attraction_handover_accepted')->sole();
    expect($notification->destination_url)->toBe(route('investment-projects.show', $project, false));
    $this->actingAs($admin)->get($notification->destination_url)->assertOk();
    Http::assertSent(fn (ClientRequest $request) => $request['chat_id'] === 'admin-reserve-result-chat'
        && str_contains($request['text'], url($notification->destination_url)));
    expect(KpiLog::where('project_id', $project->id)->where('event', 'attraction.reserve_accepted')->exists())->toBeTrue();

    $this->actingAs($support)->post(route('project-reserves.accept', $project))->assertStatus(409);
    $this->post(route('project-reserves.reject', $project), ['rejection_reason' => 'Кеш шешім'])->assertStatus(409);
});

test('a reserve cannot be accepted until the administrator company profile is complete', function () {
    $admin = adminReserveUser();
    $region = adminReserveRegion();
    $support = adminReserveUser('invest', 'turkistan_invest', $region);
    $draft = Company::create(['legal_form' => 'other', 'name' => 'Толықтырылатын компания', 'status' => 'active']);
    $project = adminReservePending($admin, $region, ['company_id' => $draft->id]);

    $this->actingAs($support)->post(route('project-reserves.accept', $project))->assertSessionHasErrors('company_id');
    expect($project->fresh()->status)->toBe('plan')
        ->and($project->fresh()->attraction_handover_accepted_at)->toBeNull()
        ->and(TaskNotification::where('user_id', $admin->id)->where('type', 'attraction_handover_accepted')->exists())->toBeFalse();
});

test('rejecting an administrator reserve requires a reason and lets its sender correct and resubmit it', function () {
    $admin = adminReserveUser();
    $admin->update(['telegram_chat_id' => 'admin-reserve-rejection-chat']);
    $region = adminReserveRegion();
    $support = adminReserveUser('invest', 'turkistan_invest', $region);
    $project = adminReservePending($admin, $region);

    $this->actingAs($support)->post(route('project-reserves.reject', $project))->assertSessionHasErrors('rejection_reason');
    $reason = 'Компанияның құжаттарын толықтырыңыз.';
    $this->post(route('project-reserves.reject', $project), ['rejection_reason' => $reason])
        ->assertSessionHasNoErrors()->assertRedirect();
    expect($project->fresh()->status)->toBe('plan')
        ->and($project->fresh()->attraction_handover_origin)->toBe('admin')
        ->and($project->fresh()->attraction_handover_requested_at)->toBeNull()
        ->and($project->fresh()->attraction_handover_to_id)->toBe($admin->id)
        ->and($project->fresh()->attraction_handover_rejection_reason)->toBe($reason);
    $notification = TaskNotification::where('user_id', $admin->id)->where('type', 'attraction_handover_rejected')->sole();
    expect($notification->message)->toContain($reason)
        ->and($notification->destination_url)->toBe(route('investment-projects.show', $project, false));
    $this->actingAs($admin)->get($notification->destination_url)->assertOk()
        ->assertInertia(fn (Assert $page) => $page->where('canResubmitAttractionHandover', true));
    Http::assertSent(fn (ClientRequest $request) => $request['chat_id'] === 'admin-reserve-rejection-chat'
        && str_contains($request['text'], $reason)
        && str_contains($request['text'], url($notification->destination_url)));

    $resubmitted = $this->post(route('investment-projects.attraction-handover.resubmit', $project));
    $resubmitted->assertSessionHasNoErrors()->assertRedirect();
    expect($project->fresh()->attraction_handover_requested_at)->not->toBeNull()
        ->and($project->fresh()->attraction_handover_requested_by)->toBe($admin->id)
        ->and($project->fresh()->attraction_handover_to_id)->toBeNull()
        ->and($project->fresh()->attraction_handover_rejection_reason)->toBeNull();
    $this->get($resubmitted->headers->get('Location'))->assertOk();
    expect(KpiLog::where('project_id', $project->id)->where('event', 'attraction.reserve_resubmitted')->exists())->toBeTrue();
    $this->actingAs($support)->get(route('project-reserves.index'))->assertOk()
        ->assertInertia(fn (Assert $page) => $page->where('projects.data.0.id', $project->id));
});

test('editing a pending administrator reserve preserves its request metadata', function () {
    $admin = adminReserveUser();
    $region = adminReserveRegion();
    $project = adminReservePending($admin, $region);
    $requestedAt = $project->attraction_handover_requested_at->toDateTimeString();

    $this->actingAs($admin)->put(route('investment-projects.update', $project), adminReservePayload($region, [
        'name' => 'Резервтің нақтыланған атауы', 'attraction_stage' => 'potential',
    ]))->assertSessionHasNoErrors()->assertRedirect();
    expect($project->fresh()->name)->toBe('Резервтің нақтыланған атауы')
        ->and($project->fresh()->attraction_stage)->toBe('handover')
        ->and($project->fresh()->attraction_handover_to_id)->toBeNull()
        ->and($project->fresh()->attraction_handover_requested_at->toDateTimeString())->toBe($requestedAt)
        ->and($project->fresh()->attraction_handover_requested_by)->toBe($admin->id)
        ->and($project->fresh()->attraction_handover_origin)->toBe('admin');
});

test('other districts cannot decide and only the sender resubmits a returned administrator reserve', function () {
    $admin = adminReserveUser();
    $region = adminReserveRegion();
    $foreignSupport = adminReserveUser('invest', 'turkistan_invest', adminReserveRegion('Бөтен аудан'));
    $support = adminReserveUser('invest', 'turkistan_invest', $region);
    $otherAdmin = adminReserveUser();
    $project = adminReservePending($admin, $region);

    $this->actingAs($foreignSupport)->get(route('investment-projects.show', $project))->assertForbidden();
    $this->post(route('project-reserves.accept', $project))->assertForbidden();
    $this->post(route('project-reserves.reject', $project), ['rejection_reason' => 'Басқа аудан'])->assertForbidden();
    $this->actingAs($support)->post(route('project-reserves.reject', $project), ['rejection_reason' => 'Деректер қажет'])
        ->assertSessionHasNoErrors()->assertRedirect();
    $this->actingAs($otherAdmin)->post(route('investment-projects.attraction-handover.resubmit', $project))->assertForbidden();
});

test('administrator closes outstanding attraction work before sending a project to reserve', function (string $status) {
    $admin = adminReserveUser();
    $region = adminReserveRegion();
    $project = InvestmentProject::create(adminReservePayload($region, [
        'created_by' => $admin->id, 'attraction_stage' => 'potential',
    ]));
    $project->attractionActivities()->create([
        'attraction_stage' => 'potential', 'next_action' => 'Жобаны пысықтау',
        'next_action_due_date' => today()->addWeek(), 'responsible_id' => $admin->id,
        'created_by' => $admin->id, 'status' => $status,
    ]);

    $this->actingAs($admin)->put(route('investment-projects.update', $project), adminReservePayload($region))
        ->assertSessionHasErrors('attraction_stage');
    expect($project->fresh()->attraction_handover_requested_at)->toBeNull();
})->with(['planned', 'in_progress', 'pending_review']);

test('posted reserve origin cannot forge administrator authority for an ordinary plan', function () {
    $creator = adminReserveUser('invest', 'aea');
    $region = adminReserveRegion();
    $support = adminReserveUser('invest', 'turkistan_invest', $region);
    $this->actingAs($creator)->post(route('investment-projects.store'), adminReservePayload($region, [
        'attraction_stage' => 'potential', 'attraction_handover_origin' => 'admin',
    ]))->assertSessionHasNoErrors()->assertRedirect();
    $project = InvestmentProject::sole();
    expect($project->attraction_handover_origin)->toBeNull()
        ->and($project->attraction_handover_requested_at)->toBeNull();
    $this->actingAs($support)->get(route('investment-projects.show', $project))->assertForbidden();
});

test('pending administrator reserve remains visible if the requesting administrator role changes', function () {
    $admin = adminReserveUser();
    $region = adminReserveRegion();
    $support = adminReserveUser('invest', 'turkistan_invest', $region);
    $project = adminReservePending($admin, $region);
    $admin->update(['role_id' => Role::firstOrCreate(['name' => 'applicant'], ['display_name' => 'Applicant'])->id]);

    $this->actingAs($support)->get(route('project-reserves.index'))->assertOk()
        ->assertInertia(fn (Assert $page) => $page->where('projects.data.0.id', $project->id));
    $this->get(route('investment-projects.show', $project))->assertOk();
});
