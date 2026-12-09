<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('investment_projects', function (Blueprint $table): void {
            $table->string('attraction_handover_origin', 16)->nullable();
        });

        DB::table('investment_projects')->whereNotNull('attraction_handover_requested_at')
            ->whereNull('attraction_handover_to_id')
            ->whereIn('attraction_handover_requested_by', DB::table('users')
                ->join('roles', 'roles.id', '=', 'users.role_id')
                ->where('roles.name', 'superadmin')->select('users.id'))
            ->update(['attraction_handover_origin' => 'admin']);
    }

    public function down(): void
    {
        Schema::table('investment_projects', function (Blueprint $table): void {
            $table->dropColumn('attraction_handover_origin');
        });
    }
};
