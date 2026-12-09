<?php

namespace App\Services;

use App\Models\InvestmentProject;
use App\Models\ProjectProductionPlan;
use App\Models\User;
use App\Support\InvestorCountries;
use Illuminate\Database\Eloquent\Builder;
use RuntimeException;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Throwable;
use XMLWriter;
use ZipArchive;

class ProjectExcelExport
{
    private const COLUMNS = [
        '№' => 7,
        'Жобаның атауы' => 36,
        'Жоба бастамашысы' => 32,
        'Құны (млн теңге)' => 19,
        'Жұмыс орындары' => 16,
        'Жобаның қуаттылығы' => 38,
        'Саласы' => 30,
        'Орналасқан жері' => 26,
        'Басталу мерзімі' => 18,
        'Аяқталу мерзімі' => 18,
        'Шетелдік қатысу' => 22,
        'Ағымдағы жағдай' => 60,
    ];

    private const SHEET_NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';

    public function download(Builder $projects, User $user): BinaryFileResponse
    {
        $path = tempnam(sys_get_temp_dir(), 'projects-');
        if ($path === false) {
            throw new RuntimeException('Could not create the Excel export file.');
        }

        try {
            $sheet = $this->worksheet(
                $projects->withOnly(['company', 'region', 'projectType', 'projectTypes', 'productionPlans']),
                $user,
            );
            $zip = new ZipArchive;
            if ($zip->open($path, ZipArchive::OVERWRITE) !== true) {
                throw new RuntimeException('Could not open the Excel export file.');
            }

            $added = true;
            foreach ($this->packageParts($sheet) as $name => $contents) {
                $added = $zip->addFromString($name, $contents) && $added;
            }
            if (! $zip->close() || ! $added) {
                throw new RuntimeException('Could not write the Excel export file.');
            }

            clearstatcache(true, $path);

            return response()->download($path, 'investment-projects-'.now()->toDateString().'.xlsx', [
                'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                'Cache-Control' => 'private, no-store',
            ])->deleteFileAfterSend();
        } catch (Throwable $exception) {
            unlink($path);

            throw $exception;
        }
    }

    private function worksheet(Builder $projects, User $user): string
    {
        $xml = new XMLWriter;
        $xml->openMemory();
        $xml->startDocument('1.0', 'UTF-8');
        $xml->startElementNS(null, 'worksheet', self::SHEET_NS);
        $xml->writeRaw('<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>');
        $xml->startElement('cols');
        foreach (array_values(self::COLUMNS) as $index => $width) {
            $column = $index + 1;
            $xml->writeRaw("<col min=\"{$column}\" max=\"{$column}\" width=\"{$width}\" customWidth=\"1\"/>");
        }
        $xml->endElement();

        $xml->startElement('sheetData');
        $this->writeRow($xml, 1, array_keys(self::COLUMNS));
        $row = 1;
        $investmentTotal = 0.0;
        $jobsTotal = 0;
        foreach ($projects->lazy(200) as $project) {
            $values = $this->projectValues($project, $user, $row);
            $investmentTotal += $values[3] ?? 0;
            $jobsTotal += $values[4] ?? 0;
            $this->writeRow($xml, $row + 1, $values);
            $row++;
        }
        $this->writeRow($xml, $row + 1, [null, null, null, round($investmentTotal, 8), $jobsTotal], totals: true);
        $xml->endElement();
        $xml->writeRaw("<autoFilter ref=\"A1:L{$row}\"/>");
        $xml->endDocument();

        return $xml->outputMemory();
    }

    /** @return list<float|int|string|null> */
    private function projectValues(InvestmentProject $project, User $user, int $number): array
    {
        $country = strtoupper($project->company?->investor_country_code ?? $project->investor_country_code ?? '');
        $industries = $project->projectTypes->pluck('name')->push($project->projectType?->name)
            ->filter()->unique()->implode("\n");
        $canSeeStatus = $user->roleModel?->name !== 'ispolnitel' || $user->isInvolvedInProject($project);

        return [
            $number,
            $project->name,
            $project->company?->display_name ?? $project->company_name,
            $project->total_investment === null ? null : (float) $project->total_investment / 1_000_000,
            $project->jobs_count === null ? null : (int) $project->jobs_count,
            $this->capacity($project),
            $industries,
            $project->region?->name,
            $project->start_date?->year,
            $project->end_date?->year,
            $country !== '' && $country !== 'KZ' ? InvestorCountries::name($country) : null,
            $canSeeStatus ? $project->current_status : null,
        ];
    }

    private function capacity(InvestmentProject $project): ?string
    {
        if ($project->production_not_applicable) {
            return null;
        }

        return $project->productionPlans->map(function (ProjectProductionPlan $plan): ?string {
            if (! $plan->is_complete) {
                return $plan->legacy_value;
            }

            $quantity = rtrim(rtrim($plan->planned_quantity, '0'), '.');

            return "{$plan->product_name}: {$quantity} {$plan->unit_label} {$plan->period_label}";
        })->filter()->implode("\n");
    }

    /** @param list<float|int|string|null> $values */
    private function writeRow(XMLWriter $xml, int $row, array $values, bool $totals = false): void
    {
        $xml->startElement('row');
        $xml->writeAttribute('r', (string) $row);
        if ($row === 1) {
            $xml->writeAttribute('ht', '34');
            $xml->writeAttribute('customHeight', '1');
        }

        foreach ($values as $index => $value) {
            if ($value === null || $value === '') {
                continue;
            }
            $xml->startElement('c');
            $column = chr(65 + $index);
            $xml->writeAttribute('r', $column.$row);

            if (is_int($value) || is_float($value)) {
                $style = $index === 3 ? (floor($value) === (float) $value ? '3' : '4') : '2';
                if ($totals) {
                    $style = $style === '4' ? '6' : '5';
                }
                $xml->writeAttribute('s', $style);
                if ($totals && $row > 2) {
                    $lastProjectRow = $row - 1;
                    $xml->writeElement('f', "SUBTOTAL(109,{$column}2:{$column}{$lastProjectRow})");
                }
                $xml->writeElement('v', (string) $value);
            } else {
                $xml->writeAttribute('s', $row === 1 ? '1' : '2');
                // Inline strings keep user-entered text literal, including leading "=".
                $xml->writeAttribute('t', 'inlineStr');
                $xml->startElement('is');
                $xml->startElement('t');
                $xml->writeAttribute('xml:space', 'preserve');
                $xml->text(mb_substr(preg_replace('/[^\x{9}\x{A}\x{D}\x{20}-\x{D7FF}\x{E000}-\x{FFFD}\x{10000}-\x{10FFFF}]/u', '', $value) ?? '', 0, 32767));
                $xml->endElement();
                $xml->endElement();
            }
            $xml->endElement();
        }
        $xml->endElement();
    }

    private function packageParts(string $sheet): array
    {
        return [
            '[Content_Types].xml' => <<<'XML'
                <Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
                    <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
                    <Default Extension="xml" ContentType="application/xml"/>
                    <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
                    <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
                    <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
                </Types>
                XML,
            '_rels/.rels' => <<<'XML'
                <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
                    <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
                </Relationships>
                XML,
            'xl/workbook.xml' => <<<'XML'
                <workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
                    <bookViews><workbookView/></bookViews>
                    <sheets><sheet name="Инвестициялық жобалар" sheetId="1" r:id="rId1"/></sheets>
                </workbook>
                XML,
            'xl/_rels/workbook.xml.rels' => <<<'XML'
                <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
                    <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
                    <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
                </Relationships>
                XML,
            'xl/styles.xml' => <<<'XML'
                <styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
                    <numFmts count="1">
                        <numFmt numFmtId="164" formatCode="#,##0.0#######"/>
                    </numFmts>
                    <fonts count="3">
                        <font><sz val="11"/><name val="Calibri"/></font>
                        <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
                        <font><b/><sz val="11"/><name val="Calibri"/></font>
                    </fonts>
                    <fills count="4">
                        <fill><patternFill patternType="none"/></fill>
                        <fill><patternFill patternType="gray125"/></fill>
                        <fill><patternFill patternType="solid"><fgColor rgb="FF1F497D"/><bgColor indexed="64"/></patternFill></fill>
                        <fill><patternFill patternType="solid"><fgColor rgb="FFD9EAF7"/><bgColor indexed="64"/></patternFill></fill>
                    </fills>
                    <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
                    <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
                    <cellXfs count="7">
                        <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
                        <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
                        <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
                        <xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
                        <xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
                        <xf numFmtId="3" fontId="2" fillId="3" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"/>
                        <xf numFmtId="164" fontId="2" fillId="3" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"/>
                    </cellXfs>
                    <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
                </styleSheet>
                XML,
            'xl/worksheets/sheet1.xml' => $sheet,
        ];
    }
}
