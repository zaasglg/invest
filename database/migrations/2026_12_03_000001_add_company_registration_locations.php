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
            $table->string('registration_location')->nullable();
        });
        Schema::table('investment_applications', function (Blueprint $table): void {
            $table->string('company_registration_location')->nullable();
        });

        // Preserve the historical registration names without changing any
        // company, applicant or project's existing geographic relationships.
        $regionNames = DB::table('regions')->pluck('name', 'id');
        DB::table('companies')->whereNotNull('region_id')->orderBy('id')
            ->select(['id', 'region_id'])
            ->chunkById(500, function ($companies) use ($regionNames): void {
                foreach ($companies as $company) {
                    DB::table('companies')->where('id', $company->id)->update([
                        'registration_location' => $regionNames->get($company->region_id),
                    ]);
                }
            });

        DB::table('investment_applications')->whereNotNull('company_region_id')->orderBy('id')
            ->select(['id', 'company_region_id'])
            ->chunkById(500, function ($applications) use ($regionNames): void {
                foreach ($applications as $application) {
                    DB::table('investment_applications')->where('id', $application->id)->update([
                        'company_registration_location' => $regionNames->get($application->company_region_id),
                    ]);
                }
            });
    }

    public function down(): void
    {
        Schema::table('investment_applications', function (Blueprint $table): void {
            $table->dropColumn('company_registration_location');
        });
        Schema::table('companies', function (Blueprint $table): void {
            $table->dropColumn('registration_location');
        });
    }
};
