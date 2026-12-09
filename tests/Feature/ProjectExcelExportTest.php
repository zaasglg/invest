<?php

use App\Models\Company;
use App\Models\InvestmentProject;
use App\Models\ProjectType;
use App\Models\Region;
use App\Models\Role;
use App\Models\User;
use Inertia\Testing\AssertableInertia as Assert;

test('Excel export includes all filtered pages in list order with typed values and blank cells', function () {
    $admin = User::factory()->create([
        'role' => 'admin',
        'role_id' => Role::firstOrCreate(['name' => 'superadmin'], ['display_name' => 'Admin'])->id,
    ]);
    $region = Region::create(['name' => 'Келес ауданы', 'type' => 'district']);
    $company = Company::factory()->create(['name' => 'Экспорт компаниясы', 'investor_country_code' => 'CN']);
    $firstIndustry = ProjectType::create(['name' => 'Ауыл шаруашылығы']);
    $secondIndustry = ProjectType::create(['name' => 'Өңдеу өнеркәсібі']);
    $payload = [
        'region_id' => $region->id,
        'status' => 'plan',
        'created_by' => $admin->id,
    ];
    $first = InvestmentProject::create($payload + [
        'name' => 'Сүзілген & алғашқы',
        'company_id' => $company->id,
        'project_type_id' => $firstIndustry->id,
        'total_investment' => '1234567.50',
        'jobs_count' => 0,
        'sort_order' => 1,
        'start_date' => '2026-01-01',
        'end_date' => '2028-11-15',
        'current_status' => "=Жоспар\nКеліссөз жүріп жатыр",
    ]);
    $first->projectTypes()->attach([$firstIndustry->id, $secondIndustry->id]);
    foreach (['Астық', 'Ұн'] as $product) {
        $first->productionPlans()->create(['product_name' => $product, 'planned_quantity' => 125.5, 'unit' => 'ton', 'period' => 'year']);
    }
    foreach (range(2, 17) as $number) {
        InvestmentProject::create($payload + [
            'name' => "Сүзілген {$number}", 'sort_order' => $number, 'investor_country_code' => 'KZ',
            'total_investment' => $number === 17 ? '12000000.00' : null,
            'jobs_count' => $number === 17 ? 36 : null,
        ]);
    }
    InvestmentProject::create($payload + ['name' => 'Сүзілген архив', 'is_archived' => true]);
    InvestmentProject::create($payload + ['name' => 'Сүзілген өшірілген', 'is_deleted' => true]);
    InvestmentProject::create($payload + ['name' => 'Басқа жоба', 'total_investment' => 9000000, 'jobs_count' => 300]);

    $filters = ['search' => 'Сүзілген', 'region_id' => $region->id, 'status' => 'plan', 'page' => 2];
    $this->actingAs($admin)->get(route('investment-projects.index', $filters))
        ->assertInertia(fn (Assert $page) => $page->has('projects.data', 2)->where('projects.total', 17));

    $response = $this->get(route('investment-projects.index', $filters + ['export' => 'xlsx']))
        ->assertOk()->assertDownload('investment-projects-'.now()->toDateString().'.xlsx')
        ->assertHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    $sheet = readProjectExcelSheet($response->baseResponse->getFile()->getPathname());
    $rows = $sheet->sheetData->row;
    expect($rows)->toHaveCount(19);
    expect((string) $sheet->autoFilter['ref'])->toBe('A1:L18');
    $cells = collect(iterator_to_array($rows[1]->c, false))->keyBy(fn ($cell) => (string) $cell['r']);
    expect((string) $cells['A2']->v)->toBe('1')
        ->and((string) $cells['B2']->is->t)->toBe($first->name)
        ->and((string) $cells['C2']->is->t)->toBe($company->display_name)
        ->and((float) (string) $cells['D2']->v)->toBe(1.2345675)
        ->and((string) $cells['D2']['s'])->toBe('4')
        ->and((string) $cells['E2']->v)->toBe('0')
        ->and((string) $cells['F2']->is->t)->toContain('Астық: 125.5 тонна жылына', 'Ұн: 125.5 тонна жылына')
        ->and((string) $cells['G2']->is->t)->toContain($firstIndustry->name, $secondIndustry->name)
        ->and((string) $cells['H2']->is->t)->toBe($region->name)
        ->and((string) $cells['I2']->v)->toBe('2026')
        ->and((string) $cells['J2']->v)->toBe('2028')
        ->and((string) $cells['K2']->is->t)->toBe('Қытай')
        ->and((string) $cells['L2']['t'])->toBe('inlineStr')
        ->and((string) $cells['L2']->is->t)->toBe($first->current_status)
        ->and((string) $rows[17]->c[1]->is->t)->toBe('Сүзілген 17');
    $blankRow = collect(iterator_to_array($rows[2]->c, false))->keyBy(fn ($cell) => (string) $cell['r']);
    expect($blankRow->keys()->all())->toBe(['A3', 'B3', 'H3']);
    $lastRow = collect(iterator_to_array($rows[17]->c, false))->keyBy(fn ($cell) => (string) $cell['r']);
    expect((string) $lastRow['D18']->v)->toBe('12')
        ->and((string) $lastRow['D18']['s'])->toBe('3');
    $totals = collect(iterator_to_array($rows[18]->c, false))->keyBy(fn ($cell) => (string) $cell['r']);
    expect($totals->keys()->all())->toBe(['D19', 'E19'])
        ->and((string) $totals['D19']->f)->toBe('SUBTOTAL(109,D2:D18)')
        ->and((float) (string) $totals['D19']->v)->toBe(13.2345675)
        ->and((string) $totals['E19']->f)->toBe('SUBTOTAL(109,E2:E18)')
        ->and((int) (string) $totals['E19']->v)->toBe(36);

    $response = $this->get(route('investment-projects.index', ['search' => 'Ешбір жоба табылмайды', 'export' => 'xlsx']))->assertOk();
    $empty = readProjectExcelSheet($response->baseResponse->getFile()->getPathname());
    expect($empty->sheetData->row)->toHaveCount(2)
        ->and((string) $empty->sheetData->row[1]->c[0]->v)->toBe('0')
        ->and((string) $empty->sheetData->row[1]->c[1]->v)->toBe('0');
});

test('Excel export respects district visibility and hides unrelated executor project updates', function () {
    $region = Region::create(['name' => 'Өз ауданы', 'type' => 'district']);
    $otherRegion = Region::create(['name' => 'Басқа аудан', 'type' => 'district']);
    $executor = User::factory()->create([
        'role' => 'district_user',
        'role_id' => Role::firstOrCreate(['name' => 'ispolnitel'], ['display_name' => 'Executor'])->id,
        'region_id' => $region->id,
        'baskarma_type' => 'district',
    ]);
    $creator = User::factory()->create();
    foreach ([$region, $otherRegion] as $district) {
        $project = InvestmentProject::create([
            'name' => $district->name,
            'region_id' => $district->id,
            'status' => 'plan',
            'created_by' => $creator->id,
            'current_status' => 'Ішкі жағдай мәтіні',
        ]);
        // Keep this executor uninvolved, even if district defaults attach them.
        $project->executors()->detach($executor);
    }

    $response = $this->actingAs($executor)->get(route('investment-projects.index', ['export' => 'xlsx']))->assertOk();
    $sheet = readProjectExcelSheet($response->baseResponse->getFile()->getPathname());
    expect($sheet->sheetData->row)->toHaveCount(4)
        ->and($sheet->asXML())->not->toContain('Ішкі жағдай мәтіні');

    $akim = User::factory()->create([
        'role' => 'akim',
        'role_id' => Role::firstOrCreate(['name' => 'akim'], ['display_name' => 'Akim'])->id,
        'region_id' => $region->id,
    ]);
    $response = $this->actingAs($akim)->get(route('investment-projects.index', ['export' => 'xlsx']))->assertOk();
    $sheet = readProjectExcelSheet($response->baseResponse->getFile()->getPathname());
    expect($sheet->sheetData->row)->toHaveCount(3)
        ->and((string) $sheet->sheetData->row[1]->c[1]->is->t)->toBe($region->name)
        ->and($sheet->asXML())->not->toContain($otherRegion->name);
});

function readProjectExcelSheet(string $path): SimpleXMLElement
{
    $zip = new ZipArchive;
    expect($zip->open($path))->toBeTrue();
    try {
        return new SimpleXMLElement($zip->getFromName('xl/worksheets/sheet1.xml'));
    } finally {
        $zip->close();
        unlink($path);
    }
}
