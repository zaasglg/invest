<?php

namespace App\Http\Controllers;

use App\Models\InvestmentProject;
use App\Services\ProjectAttractionHandoverService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class ProjectAttractionHandoverResubmissionController extends Controller
{
    public function __invoke(
        Request $request,
        InvestmentProject $investmentProject,
        ProjectAttractionHandoverService $handover
    ): RedirectResponse {
        $handover->resubmitReturned($request->user(), $investmentProject);

        if ($request->user()->roleModel?->name === 'superadmin') {
            return to_route('investment-projects.show', $investmentProject)
                ->with('success', 'Жоба сүйемелдеу резервіне қайта жіберілді.');
        }

        return to_route('attraction-handovers.index')
            ->with('success', 'Жоба сүйемелдеу резервіне қайта жіберілді.');
    }
}
