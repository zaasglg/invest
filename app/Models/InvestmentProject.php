<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class InvestmentProject extends Model
{
    use HasFactory;

    protected $fillable = [
        'name',
        'company_name',
        'company_id',
        'current_status',
        'region_id',
        'project_type_id',
        'jobs_count',
        'production_not_applicable',
        'total_investment',
        'investment_amount_type',
        'investor_country_code',
        'attraction_handover_to_id',
        'attraction_handover_origin',
        'attraction_handover_requested_at',
        'attraction_handover_requested_by',
        'attraction_handover_accepted_at',
        'attraction_handover_accepted_by',
        'attraction_handover_rejection_reason',
        'attraction_handover_rejected_at',
        'attraction_handover_rejected_by',
        'attraction_decline_reason',
        'attraction_resume_on',
        'planning_started_at',
        'status',
        'attraction_stage',
        'start_date',
        'end_date',
        'created_by',
        'geometry',
        'infrastructure',
        'sort_order',
        'is_archived',
        'is_deleted',
        'deleted_by',
        'deleted_at',
    ];

    protected $hidden = ['description'];

    protected function casts(): array
    {
        return [
            'total_investment' => 'decimal:2',
            'attraction_handover_requested_at' => 'datetime',
            'attraction_handover_accepted_at' => 'datetime',
            'attraction_handover_rejected_at' => 'datetime',
            'attraction_resume_on' => 'date:Y-m-d',
            'planning_started_at' => 'datetime',
            'start_date' => 'date',
            'end_date' => 'date',
            'geometry' => 'array',
            'infrastructure' => 'array',
            'is_archived' => 'boolean',
            'is_deleted' => 'boolean',
            'deleted_at' => 'datetime',
            'production_not_applicable' => 'boolean',
        ];
    }

    protected static function booted(): void
    {
        static::saving(function (InvestmentProject $project) {
            if ($project->isDirty('company_id') && $project->company_id !== null) {
                $company = Company::query()->find($project->company_id);

                if ($company) {
                    $project->company_name = $company->display_name;

                    if ($company->investor_country_code !== null) {
                        $project->investor_country_code = $company->investor_country_code;
                    }
                }
            }

            if ($project->status === 'plan' && $project->planning_started_at === null) {
                $project->planning_started_at = now();
            }

            $project->attraction_stage = $project->status === 'plan'
                ? ($project->attraction_stage ?? 'potential')
                : null;
        });

        static::addGlobalScope(
            'not_deleted',
            fn (Builder $query) => $query->where(
                $query->getModel()->qualifyColumn('is_deleted'),
                false
            )
        );
    }

    public function scopeActive($query)
    {
        return $query->where('is_archived', false);
    }

    public function scopeArchived($query)
    {
        return $query->where('is_archived', true);
    }

    /**
     * Hide projects while the accompaniment direction is deciding whether to
     * accept them. A rejected project becomes visible to attraction again
     * because its request timestamp is cleared by the reserve workflow.
     */
    public function scopeWithoutPendingAttractionReserve(
        Builder $query
    ): Builder {
        $model = $query->getModel();

        return $query->where(function (Builder $visible) use ($model): void {
            $visible
                ->where($model->qualifyColumn('status'), '!=', 'plan')
                ->orWhere(
                    $model->qualifyColumn('attraction_stage'),
                    '!=',
                    'handover'
                )
                ->orWhereNull(
                    $model->qualifyColumn('attraction_handover_requested_at')
                )
                ->orWhereNotNull(
                    $model->qualifyColumn('attraction_handover_accepted_at')
                )
                ->orWhereNotNull(
                    $model->qualifyColumn('attraction_handover_rejected_at')
                );
        });
    }

    public function isPendingAttractionReserve(): bool
    {
        return $this->status === 'plan'
            && $this->attraction_stage === 'handover'
            && $this->attraction_handover_requested_at !== null
            && $this->attraction_handover_accepted_at === null
            && $this->attraction_handover_rejected_at === null
            && ! $this->is_archived
            && ! $this->is_deleted;
    }

    /** Projects sent by the attraction direction or directly by an admin. */
    public function scopeReserveOrigin(Builder $query): Builder
    {
        return $query->where(function (Builder $origin): void {
            $origin->where($origin->getModel()->qualifyColumn('attraction_handover_origin'), 'admin')
                ->orWhereHas('curators', fn (Builder $users) => $users
                    ->where('users.invest_sub_role', User::INVEST_SUB_ROLE_TURKISTAN_ATTRACTION)
                    ->whereHas('roleModel', fn (Builder $roles) => $roles->where('name', 'invest')))
                ->orWhereHas('creator', fn (Builder $users) => $users
                    ->where('users.invest_sub_role', User::INVEST_SUB_ROLE_TURKISTAN_ATTRACTION)
                    ->whereHas('roleModel', fn (Builder $roles) => $roles->where('name', 'invest')))
                ->orWhere(fn (Builder $legacyAdmin) => $legacyAdmin
                    ->whereNull($legacyAdmin->getModel()->qualifyColumn('attraction_handover_to_id'))
                    ->whereHas('attractionHandoverRequester', fn (Builder $users) => $users
                        ->whereHas('roleModel', fn (Builder $roles) => $roles->where('name', 'superadmin'))));
        });
    }

    public function scopeOnlyDeleted(Builder $query): Builder
    {
        return $query
            ->withoutGlobalScope('not_deleted')
            ->where(
                $query->getModel()->qualifyColumn('is_deleted'),
                true
            );
    }

    public function resolveRouteBindingQuery($query, $value, $field = null)
    {
        $user = auth()->user();
        $user?->loadMissing('roleModel');

        if ($user?->roleModel?->name === 'superadmin') {
            $query = $query instanceof Model
                ? $query->newQueryWithoutScope('not_deleted')
                : $query->withoutGlobalScope('not_deleted');
        }

        return parent::resolveRouteBindingQuery($query, $value, $field);
    }

    public function scopeCuratedByTurkistanInvest(Builder $query): Builder
    {
        return $query->whereHas('curators', function (Builder $curator) {
            $curator->where(function (Builder $turkistanInvest) {
                $turkistanInvest
                    ->where(function (Builder $invest) {
                        $invest
                            ->whereIn(
                                'users.invest_sub_role',
                                User::TURKISTAN_INVEST_SUB_ROLES
                            )
                            ->whereHas(
                                'roleModel',
                                fn (Builder $role) => $role->where('name', 'invest')
                            );
                    })
                    ->orWhereHas(
                        'roleModel',
                        fn (Builder $role) => $role->where('name', 'moderator')
                    );
            });
        });
    }

    public function scopeWhereChatParticipant(
        Builder $query,
        User $user
    ): Builder {
        $user->loadMissing('roleModel');

        $query->active();

        if ($user->roleModel?->name === 'moderator') {
            return $query->curatedByTurkistanInvest();
        }

        if ($user->isTurkistanInvestDirection()) {
            if ($user->isTurkistanInvestAttraction()) {
                $query
                    ->where('status', 'plan')
                    ->where(fn (Builder $visible) => $visible
                        ->withoutPendingAttractionReserve()
                        ->orWhere('attraction_handover_to_id', $user->id)
                        ->orWhere(
                            'attraction_handover_requested_by',
                            $user->id
                        ));
            } else {
                $query->where('status', '!=', 'plan');
            }
        }

        return $query->where(function (Builder $participantQuery) use ($user) {
            $participantQuery
                ->whereHas(
                    'curators',
                    fn (Builder $query) => $query->whereKey($user->id)
                )
                ->orWhereHas(
                    'investors',
                    fn (Builder $query) => $query->whereKey($user->id)
                )
                ->orWhereHas(
                    'executors',
                    fn (Builder $query) => $query->whereKey($user->id)
                )
                ->orWhere(function (Builder $creatorQuery) use ($user) {
                    $creatorQuery
                        ->where('created_by', $user->id)
                        ->whereDoesntHave('curators');
                });
        });
    }

    public function region()
    {
        return $this->belongsTo(Region::class);
    }

    public function projectType()
    {
        return $this->belongsTo(ProjectType::class);
    }

    public function projectTypes()
    {
        return $this->belongsToMany(
            ProjectType::class,
            'investment_project_project_type'
        )->withTimestamps();
    }

    public function company()
    {
        return $this->belongsTo(Company::class);
    }

    public function sourceApplication()
    {
        return $this->hasOne(InvestmentApplication::class);
    }

    public function expansionApplications()
    {
        return $this->hasMany(
            InvestmentApplication::class,
            'source_investment_project_id'
        );
    }

    public function sezs()
    {
        return $this->belongsToMany(Sez::class, 'investment_project_sez');
    }

    public function industrialZones()
    {
        return $this->belongsToMany(IndustrialZone::class, 'investment_project_industrial_zone');
    }

    public function subsoilUsers()
    {
        return $this->belongsToMany(SubsoilUser::class, 'investment_project_subsoil_user');
    }

    public function promZones()
    {
        return $this->belongsToMany(PromZone::class, 'investment_project_prom_zone');
    }

    public function creator()
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function deleter()
    {
        return $this->belongsTo(User::class, 'deleted_by');
    }

    /**
     * Curators assigned to this project (admin-managed).
     * A project can have multiple curators.
     */
    public function curators()
    {
        return $this->belongsToMany(User::class, 'investment_project_curator')
            ->withTimestamps();
    }

    /**
     * The investor account of the company selected for this project.
     */
    public function investors()
    {
        return $this->hasMany(User::class, 'company_id', 'company_id')
            ->whereNotNull('users.company_id')
            ->whereHas(
                'roleModel',
                fn (Builder $query) => $query->where('name', 'investor')
            );
    }

    // Исполнитель (Executor)
    public function executor()
    {
        return $this->belongsTo(User::class, 'executor_id');
    }

    // Исполнители (Many to Many)
    public function executors()
    {
        return $this->belongsToMany(User::class, 'investment_project_user')
            ->withPivot('assignment_source');
    }

    public function tasks()
    {
        return $this->hasMany(ProjectTask::class, 'project_id');
    }

    public function attractionActivities()
    {
        return $this->hasMany(ProjectAttractionActivity::class, 'project_id')
            ->orderBy('id');
    }

    public function attractionHandoverTo()
    {
        return $this->belongsTo(User::class, 'attraction_handover_to_id');
    }

    public function attractionHandoverAcceptor()
    {
        return $this->belongsTo(User::class, 'attraction_handover_accepted_by');
    }

    public function attractionHandoverRequester()
    {
        return $this->belongsTo(User::class, 'attraction_handover_requested_by');
    }

    public function attractionHandoverRejector()
    {
        return $this->belongsTo(User::class, 'attraction_handover_rejected_by');
    }

    public function issues()
    {
        return $this->hasMany(ProjectIssue::class, 'project_id');
    }

    public function kpiLogs()
    {
        return $this->hasMany(KpiLog::class, 'project_id');
    }

    public function documents()
    {
        return $this->hasMany(ProjectDocument::class, 'project_id')->active();
    }

    public function productionPlans()
    {
        return $this->hasMany(
            ProjectProductionPlan::class,
            'project_id'
        )->orderBy('sort_order');
    }

    public function allDocuments()
    {
        return $this->hasMany(ProjectDocument::class, 'project_id');
    }

    public function photos()
    {
        return $this->hasMany(ProjectPhoto::class, 'project_id');
    }

    public function allPhotos()
    {
        return $this->hasMany(ProjectPhoto::class, 'project_id')
            ->withoutGlobalScope('not_deleted');
    }

    public function chatMessages()
    {
        return $this->hasMany(
            ProjectChatMessage::class,
            'investment_project_id'
        );
    }

    public function latestChatMessage()
    {
        return $this->hasOne(
            ProjectChatMessage::class,
            'investment_project_id'
        )->latestOfMany();
    }

    public function chatReadStates()
    {
        return $this->hasMany(
            ProjectChatRead::class,
            'investment_project_id'
        );
    }

    public function isChatParticipant(User $user): bool
    {
        $user->loadMissing('roleModel');

        if ($this->is_archived) {
            return false;
        }

        if ($user->isTurkistanInvestDirection()
            && ! $user->canAccessTurkistanProjectStatus($this->status)) {
            return false;
        }

        if ($user->isTurkistanInvestAttraction()
            && $this->isPendingAttractionReserve()) {
            return false;
        }

        if ($user->roleModel?->name === 'moderator') {
            return self::query()
                ->whereKey($this->id)
                ->curatedByTurkistanInvest()
                ->exists();
        }

        if ($this->curators()->whereKey($user->id)->exists()
            || $this->investors()->whereKey($user->id)->exists()
            || $this->executors()->whereKey($user->id)->exists()) {
            return true;
        }

        return (int) $this->created_by === (int) $user->id
            && ! $this->curators()->exists();
    }

    /**
     * Признак того, что срок проекта истек.
     */
    public function getIsExpiredAttribute(): bool
    {
        return $this->end_date !== null
            && $this->end_date->lt(now()->startOfDay())
            && $this->status !== 'suspended';
    }
}
