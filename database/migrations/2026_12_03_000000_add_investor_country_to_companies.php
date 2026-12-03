<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('companies', function (Blueprint $table): void {
            $table->string('investor_country_code', 2)->nullable()->index();
        });

        // Keep each unlinked lead independent: a matching name alone is not
        // enough evidence that two historical leads are the same legal entity.
        $unlinked = DB::table('investment_projects')
            ->whereNull('company_id')
            ->whereNotNull('company_name')
            ->whereRaw("TRIM(company_name) <> ''")
            ->select(['id', 'company_name', 'investor_country_code', 'created_by'])
            ->orderBy('id')
            ->get();

        foreach ($unlinked as $project) {
            $country = strtoupper(trim((string) $project->investor_country_code));
            $companyId = DB::table('companies')->insertGetId([
                'legal_form' => 'other',
                'name' => trim($project->company_name),
                'investor_country_code' => $country !== '' ? $country : null,
                'status' => 'active',
                'created_by' => $project->created_by,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
            DB::table('investment_projects')
                ->where('id', $project->id)
                ->whereNull('company_id')
                ->update(['company_id' => $companyId]);
        }

        // A company's country can be inferred only when its historical project
        // records agree. Conflicts remain untouched for explicit correction.
        $countries = DB::table('investment_projects')
            ->whereNotNull('company_id')
            ->whereNotNull('investor_country_code')
            ->whereRaw("TRIM(investor_country_code) <> ''")
            ->select('company_id')
            ->selectRaw('MIN(UPPER(TRIM(investor_country_code))) AS country_code')
            ->groupBy('company_id')
            ->havingRaw('COUNT(DISTINCT UPPER(TRIM(investor_country_code))) = 1')
            ->get();

        foreach ($countries as $country) {
            DB::table('companies')
                ->where('id', $country->company_id)
                ->whereNull('investor_country_code')
                ->update(['investor_country_code' => $country->country_code]);

            if (DB::table('companies')->where('id', $country->company_id)
                ->value('investor_country_code') === $country->country_code) {
                DB::table('investment_projects')
                    ->where('company_id', $country->company_id)
                    ->update(['investor_country_code' => $country->country_code]);
            }
        }
    }

    public function down(): void
    {
        Schema::table('companies', function (Blueprint $table): void {
            $table->dropColumn('investor_country_code');
        });
    }
};
