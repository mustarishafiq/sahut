<?php

namespace App\Http\Controllers;

use App\Models\Device;
use App\Models\Ticket;
use App\Services\Reports;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/** How the helpdesk is doing: replies, tickets, people and lines, for a period. */
class ReportController extends Controller
{
    public function __invoke(Request $request): Response
    {
        $period = array_key_exists((string) $request->query('period'), Reports::PERIODS) ? $request->query('period') : '7d';
        $line = $request->integer('line') ?: null;
        $report = Reports::for($period, $line);

        return Inertia::render('reports', [
            'filters' => ['period' => $period, 'line' => $line],
            'periods' => Reports::PERIODS,
            'range' => ['from' => $report->from->toIso8601String(), 'to' => $report->to->toIso8601String()],
            'target' => config('reports.reply_target_minutes'),
            'summary' => $report->summary(),
            'before' => $report->previous()->summary(),
            'tickets' => $report->ticketReport(),
            'team' => $report->team(),
            'lines' => $report->lines(),
            'busiest' => $report->busiestHour(),
            'timeline' => $report->timeline(),
            'hours' => $report->hours(),
            'devices' => Device::orderBy('name')->get(['id', 'name', 'color']),
            'ticketTypes' => Ticket::types(),
        ]);
    }
}
