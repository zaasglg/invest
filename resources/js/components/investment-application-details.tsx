import type { LucideIcon } from 'lucide-react';
import {
    BriefcaseBusiness,
    Building2,
    Download,
    Factory,
    FileText,
    Files,
    History,
    MessageSquareText,
    Network,
    UserRound,
} from 'lucide-react';

import { ApplicantSectionCard } from '@/components/applicant/applicant-ui';
import ApplicationStatusBadge from '@/components/application-status-badge';
import { Button } from '@/components/ui/button';
import { FormCard } from '@/components/ui/page';
import { normalizeApplicationRequirement } from '@/lib/application-infrastructure';
import { formatInfrastructureValue } from '@/lib/infrastructure';
import type { ZoneInfrastructureKey } from '@/lib/infrastructure';
import { productionPeriodLabel, productionUnitLabel } from '@/lib/production';
import * as documentRoutes from '@/routes/investment-applications/documents';
import type { InvestmentApplication } from '@/types';

const infrastructureLabels: Record<string, { label: string; unit: string }> = {
    electricity: { label: 'Электр', unit: 'кВт' },
    water: { label: 'Су', unit: 'м³/тәу' },
    gas: { label: 'Газ', unit: 'м³/сағ' },
    roads: { label: 'Автожол', unit: 'км' },
    railway: { label: 'Теміржол', unit: 'км' },
    internet: { label: 'Интернет', unit: 'Мбит/с' },
};

const legalFormLabels: Record<string, string> = {
    too: 'ЖШС (ТОО)',
    ao: 'АҚ (АО)',
    ip: 'ЖК (ИП)',
    cooperative: 'ӨК',
    public_foundation: 'Қоғамдық қор',
    state_enterprise: 'Мемлекеттік кәсіпорын',
    branch: 'Филиал',
    other: 'Басқа',
};

const statusLabels: Record<string, string> = {
    draft: 'Жоба нұсқасы',
    submitted: 'Жіберілді',
    under_review: 'Қаралуда',
    needs_clarification: 'Толықтыру қажет',
    approved: 'Қабылданды, резервте',
    converted_to_project: 'Инвестициялық жоба ашылды',
    rejected: 'Қабылданбады',
    withdrawn: 'Кері қайтарылды',
    expired: 'Резерв мерзімі аяқталды',
};

const money = (value: string | number) =>
    new Intl.NumberFormat('kk-KZ', { maximumFractionDigits: 2 }).format(
        Number(value),
    );

function Detail({ label, value }: { label: string; value?: React.ReactNode }) {
    return (
        <div>
            <dt className="text-xs font-semibold tracking-wide text-slate-400 uppercase">
                {label}
            </dt>
            <dd className="mt-1 text-sm font-medium break-words text-navy">
                {value || '—'}
            </dd>
        </div>
    );
}

function ApplicationSection({
    applicantStyle,
    title,
    icon,
    tone,
    children,
}: {
    applicantStyle: boolean;
    title: string;
    icon: LucideIcon;
    tone: 'navy' | 'sky' | 'amber' | 'emerald' | 'violet';
    children: React.ReactNode;
}) {
    if (applicantStyle) {
        return (
            <ApplicantSectionCard title={title} icon={icon} tone={tone}>
                {children}
            </ApplicantSectionCard>
        );
    }

    return <FormCard title={title}>{children}</FormCard>;
}

export default function InvestmentApplicationDetails({
    application,
    showApplicant = false,
    applicantStyle = false,
}: {
    application: InvestmentApplication;
    showApplicant?: boolean;
    applicantStyle?: boolean;
}) {
    const requirements = Object.entries(
        application.infrastructure_requirements ?? {},
    ).filter(
        ([key, value]) =>
            key in infrastructureLabels &&
            Number(
                normalizeApplicationRequirement(
                    value,
                    key as ZoneInfrastructureKey,
                ).value,
            ) > 0,
    );
    const statusHistories = [...(application.status_histories ?? [])].sort(
        (first, second) =>
            new Date(first.created_at).getTime() -
                new Date(second.created_at).getTime() || first.id - second.id,
    );

    return (
        <div className="space-y-5">
            {showApplicant && (
                <ApplicationSection
                    applicantStyle={applicantStyle}
                    title="Өтінім беруші"
                    icon={UserRound}
                    tone="sky"
                >
                    <dl className="grid gap-5 sm:grid-cols-3">
                        <Detail
                            label="Аты-жөні"
                            value={application.applicant?.full_name}
                        />
                        <Detail
                            label="Email"
                            value={application.applicant?.email}
                        />
                        <Detail
                            label="Телефон"
                            value={application.applicant?.phone}
                        />
                    </dl>
                </ApplicationSection>
            )}

            <ApplicationSection
                applicantStyle={applicantStyle}
                title="Жоба және сұралған жер"
                icon={BriefcaseBusiness}
                tone="navy"
            >
                <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                    <Detail
                        label="Өтінім түрі"
                        value={application.application_kind_label}
                    />
                    {application.application_kind === 'expansion' && (
                        <Detail
                            label="Кеңейтілетін жоба"
                            value={application.source_investment_project?.name}
                        />
                    )}
                    <Detail
                        label="Жоба атауы"
                        value={application.project_name}
                    />
                    <Detail
                        label="Жоба түрлері"
                        value={
                            application.project_types?.length
                                ? application.project_types
                                      .map(({ name }) => name)
                                      .join(', ')
                                : application.activity_sector
                        }
                    />
                    <Detail
                        label={
                            application.application_kind === 'expansion'
                                ? 'Қосымша сұралған аумақ'
                                : 'Сұралған аумақ'
                        }
                        value={
                            application.requested_area !== null
                                ? `${application.requested_area} га`
                                : '—'
                        }
                    />
                    <Detail
                        label="Қабылданған аумақ"
                        value={
                            application.approved_area
                                ? `${application.approved_area} га`
                                : '—'
                        }
                    />
                    <Detail
                        label={
                            application.application_kind === 'expansion'
                                ? 'Қосымша инвестиция'
                                : 'Инвестиция'
                        }
                        value={
                            application.investment_amount !== null
                                ? `${money(application.investment_amount)} ₸`
                                : '—'
                        }
                    />
                    <Detail
                        label={
                            application.application_kind === 'expansion'
                                ? 'Қосымша жұмыс орны'
                                : 'Жұмыс орны'
                        }
                        value={application.jobs_count}
                    />
                    <Detail
                        label="Жоспарлы басталу жылы"
                        value={application.planned_start_year}
                    />
                    <Detail
                        label="Жоспарлы аяқталу жылы"
                        value={application.planned_end_year}
                    />
                    <Detail
                        label="Аймақ"
                        value={`${application.zone_type_label} · ${application.zoneable?.name ?? '—'}`}
                    />
                    <Detail
                        label="Орналасуы"
                        value={application.zoneable?.region?.name}
                    />
                </dl>
                <div className="mt-5 border-t border-slate-100 pt-5">
                    <Detail
                        label="Жоба сипаттамасы"
                        value={application.project_description}
                    />
                </div>
            </ApplicationSection>

            <ApplicationSection
                applicantStyle={applicantStyle}
                title="Компания мәліметтері"
                icon={Building2}
                tone="sky"
            >
                <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                    <Detail
                        label="Заңды нысаны"
                        value={
                            application.company_legal_form
                                ? (legalFormLabels[
                                      application.company_legal_form
                                  ] ?? application.company_legal_form)
                                : '—'
                        }
                    />
                    <Detail
                        label="Компания атауы"
                        value={application.company_name}
                    />
                    <Detail
                        label="Негізгі қызмет саласы"
                        value={application.company_activity_type}
                    />
                    <Detail label="БСН" value={application.company_bin} />
                    <Detail
                        label="Тіркелген күні"
                        value={application.company_registration_date?.slice(
                            0,
                            10,
                        )}
                    />
                    <Detail
                        label="Тіркелген қала/өңір"
                        value={
                            application.company_registration_location !==
                            undefined
                                ? application.company_registration_location
                                : application.company_region?.name
                        }
                    />
                    <Detail
                        label="Басшы"
                        value={application.director_full_name}
                    />
                    <Detail
                        label="Байланыс тұлғасы"
                        value={application.contact_person}
                    />
                    <Detail label="Телефон" value={application.contact_phone} />
                    <Detail label="Email" value={application.contact_email} />
                    <Detail
                        label="Заңды мекенжай"
                        value={application.legal_address}
                    />
                </dl>
            </ApplicationSection>

            <ApplicationSection
                applicantStyle={applicantStyle}
                title="Қажетті инфрақұрылым"
                icon={Network}
                tone="emerald"
            >
                {requirements.length === 0 ? (
                    <p className="text-sm text-slate-500">
                        Қажетті қуат көрсетілмеген.
                    </p>
                ) : (
                    <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {requirements.map(([key, value]) => (
                            <Detail
                                key={key}
                                label={infrastructureLabels[key]?.label ?? key}
                                value={formatInfrastructureValue(
                                    normalizeApplicationRequirement(
                                        value,
                                        key as ZoneInfrastructureKey,
                                    ).value,
                                    key as ZoneInfrastructureKey,
                                    normalizeApplicationRequirement(
                                        value,
                                        key as ZoneInfrastructureKey,
                                    ).unit,
                                )}
                            />
                        ))}
                    </dl>
                )}
            </ApplicationSection>

            <ApplicationSection
                applicantStyle={applicantStyle}
                title="Жоспарлы өндіріс"
                icon={Factory}
                tone="amber"
            >
                {application.production_not_applicable ? (
                    <p className="text-sm text-slate-500">
                        Бұл жобаға жоспарлы өндіріс қолданылмайды.
                    </p>
                ) : application.planned_production?.length ? (
                    <div className="divide-y divide-slate-100">
                        {application.planned_production.map((plan, index) => (
                            <div
                                className="grid gap-3 py-3 first:pt-0 last:pb-0 sm:grid-cols-3"
                                key={plan.client_key ?? index}
                            >
                                <Detail
                                    label="Өнім немесе нәтиже"
                                    value={plan.product_name}
                                />
                                <Detail
                                    label="Жоспарлы көлем"
                                    value={
                                        plan.planned_quantity
                                            ? `${plan.planned_quantity} ${productionUnitLabel(plan)}`
                                            : '—'
                                    }
                                />
                                <Detail
                                    label="Есептеу кезеңі"
                                    value={productionPeriodLabel(plan.period)}
                                />
                            </div>
                        ))}
                    </div>
                ) : (
                    <p className="text-sm text-slate-500">
                        Жоспарлы өндіріс көрсетілмеген.
                    </p>
                )}
            </ApplicationSection>

            <ApplicationSection
                applicantStyle={applicantStyle}
                title="Құжаттар"
                icon={Files}
                tone="violet"
            >
                {application.documents?.length ? (
                    <div className="divide-y divide-slate-100">
                        {application.documents.map((document) => (
                            <div
                                key={document.id}
                                className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
                            >
                                <div className="flex min-w-0 items-center gap-3">
                                    <FileText className="size-5 shrink-0 text-slate-400" />
                                    <span className="truncate text-sm font-medium text-navy">
                                        {document.name}
                                    </span>
                                </div>
                                <a
                                    href={documentRoutes.download.url({
                                        investmentApplication: application.id,
                                        document: document.id,
                                    })}
                                >
                                    <Button size="sm" variant="outline">
                                        <Download /> Жүктеу
                                    </Button>
                                </a>
                            </div>
                        ))}
                    </div>
                ) : (
                    <p className="text-sm text-slate-500">
                        Құжаттар тіркелмеген.
                    </p>
                )}
            </ApplicationSection>

            {application.reviewer_comment && (
                <ApplicationSection
                    applicantStyle={applicantStyle}
                    title="Соңғы сарапшы пікірі"
                    icon={MessageSquareText}
                    tone="amber"
                >
                    <p className="text-sm leading-6 whitespace-pre-line text-slate-700">
                        {application.reviewer_comment}
                    </p>
                </ApplicationSection>
            )}

            <ApplicationSection
                applicantStyle={applicantStyle}
                title="Өтінім тарихы"
                icon={History}
                tone="navy"
            >
                <ol className="space-y-4">
                    {statusHistories.map((history) => (
                        <li key={history.id} className="flex gap-3">
                            <span className="mt-1.5 size-2 shrink-0 rounded-full bg-gold" />
                            <div>
                                <ApplicationStatusBadge
                                    status={history.to_status}
                                    label={
                                        statusLabels[history.to_status] ??
                                        history.to_status
                                    }
                                />
                                <p className="mt-1 text-xs text-slate-500">
                                    {new Date(
                                        history.created_at,
                                    ).toLocaleString('kk-KZ')}
                                    {history.actor
                                        ? ` · ${history.actor.full_name}`
                                        : ''}
                                </p>
                                {history.comment && (
                                    <p className="mt-1 text-sm whitespace-pre-line text-slate-700">
                                        {history.comment}
                                    </p>
                                )}
                            </div>
                        </li>
                    ))}
                </ol>
            </ApplicationSection>
        </div>
    );
}
