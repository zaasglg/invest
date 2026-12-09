import { Head, useForm, Link, usePage } from '@inertiajs/react';
import {
    ArrowLeft,
    ArrowRight,
    AlertTriangle,
    Check,
    FileText,
    ExternalLink,
    ImageIcon,
    Info,
    MapPin,
} from 'lucide-react';
import type { FormEventHandler } from 'react';
import { useState, useMemo, useEffect, useRef } from 'react';
import type { CompanyOption } from '@/components/companies/company-select';
import AttractionStageDetailsForm from '@/components/investment-projects/attraction-stage-details-form';
import AttractionStageSelect from '@/components/investment-projects/attraction-stage-select';
import InvestmentAmountInput from '@/components/investment-projects/investment-amount-input';
import OptionalProjectSection from '@/components/investment-projects/optional-project-section';
import PlannedProductionForm from '@/components/investment-projects/planned-production-form';
import ProjectCompanyFields from '@/components/investment-projects/project-company-fields';
import ProjectStatusSelect from '@/components/investment-projects/project-status-select';
import ProjectTypeMultiSelect from '@/components/investment-projects/project-type-multi-select';
import LocationPicker from '@/components/location-picker';
import ProjectInfrastructureForm from '@/components/project-infrastructure-form';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PageContainer, PageHeader } from '@/components/ui/page';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import AppLayout from '@/layouts/app-layout';
import {
    getProjectInfrastructureErrors,
    normalizeProjectInfrastructure,
    PROJECT_INFRASTRUCTURE_FIELDS,
    withDefaultProjectUsedCapacity,
} from '@/lib/infrastructure';
import {
    investmentProjectCollectionLabel,
    isTurkistanInvestAttractionSubRole,
    TURKISTAN_INVEST_SUPPORT_SUB_ROLE,
} from '@/lib/invest-sub-role';
import { investorCountryLabel } from '@/lib/investor-countries';
import type { ProductionPlanInput } from '@/lib/production';
import { normalizeProductionPlans } from '@/lib/production';
import {
    ATTRACTION_STAGES,
    attractionStageDetailErrors,
    attractionStageLabel,
} from '@/lib/project-attraction';
import { formatMoneyCompact } from '@/lib/utils';
import * as investmentProjects from '@/routes/investment-projects';
import * as documentsRoutes from '@/routes/investment-projects/documents';

interface Region {
    id: number;
    name: string;
    type: string;
    parent_id: number | null;
    geometry?: { lat: number; lng: number }[] | null;
}

interface ProjectType {
    id: number;
    name: string;
}

interface User {
    id: number;
    full_name: string;
    region_id: number | null;
    baskarma_type: string | null;
    position: string | null;
    role_model?: { id: number; name: string; display_name: string } | null;
}

interface Sez {
    id: number;
    name: string;
    region_id: number;
    location?: { lat: number; lng: number }[] | null;
}

interface IndustrialZone {
    id: number;
    name: string;
    region_id: number;
    location?: { lat: number; lng: number }[] | null;
}

interface PromZone {
    id: number;
    name: string;
    region_id: number;
    location?: { lat: number; lng: number }[] | null;
}

interface InvestmentProject {
    id: number;
    name: string;
    company_id: number | null;
    company_name: string | null;
    company?: CompanyOption | null;
    current_status: string | null;
    region_id: number;
    project_type_id: number;
    project_type_ids?: number[];
    sector: string[];
    jobs_count?: number | null;
    production_not_applicable?: boolean;
    production_plans?: ProductionPlanInput[];
    total_investment: string | null;
    status: string;
    investor_country_code?: string | null;
    attraction_stage?: string | null;
    attraction_handover_to_id?: number | null;
    attraction_decline_reason?: string | null;
    attraction_resume_on?: string | null;
    attraction_handover_rejection_reason?: string | null;
    attraction_handover_rejected_at?: string | null;
    attraction_handover_rejector?: { full_name: string } | null;
    attractionHandoverRejector?: { full_name: string } | null;
    start_date: string | null;
    end_date: string | null;
    executors?: User[];
    geometry?: { lat: number; lng: number }[];
    infrastructure?: Record<string, Record<string, unknown>> | null;
    documents?: Array<{
        id: number;
        name: string;
        file_path: string;
        type: string;
    }>;
    photos_count?: number;
    created_by?: number | null;
    curator_ids?: number[];
}

interface InvestUser {
    id: number;
    full_name: string;
    region_id: number | null;
    invest_sub_role?: string | null;
}

interface Props {
    project: InvestmentProject;
    companies: CompanyOption[];
    regions: Region[];
    projectTypes: ProjectType[];
    users: User[];
    sezList: Sez[];
    industrialZones: IndustrialZone[];
    promZones: PromZone[];
    isSuperAdmin?: boolean;
    investUsers?: InvestUser[];
    attractionHandoverUsers?: { id: number; full_name: string }[];
    investSubRole?: string | null;
    restrictedSectorType?: 'sez' | 'industrial_zone' | 'prom_zone' | null;
    isReserveProject?: boolean;
}

const PROJECT_FORM_ERROR_FIELDS = [
    { field: 'status', step: 1 },
    { field: 'name', step: 1 },
    { field: 'company_id', step: 1 },
    { field: 'company_name', step: 1 },
    { field: 'curator_ids', step: 1 },
    { field: 'region_id', step: 1 },
    { field: 'project_type_ids', step: 1 },
    { field: 'project_type_id', focusField: 'project_type_ids', step: 1 },
    { field: 'sector', step: 1 },
    { field: 'jobs_count', step: 1 },
    { field: 'total_investment', step: 1 },
    {
        field: 'production_not_applicable',
        focusField: 'planned_production',
        step: 1,
    },
    { field: 'planned_production', step: 1 },
    { field: 'investor_country_code', step: 1 },
    { field: 'attraction_stage', step: 2 },
    { field: 'attraction_handover_to_id', step: 2 },
    { field: 'attraction_decline_reason', step: 2 },
    { field: 'attraction_resume_on', step: 2 },
    { field: 'current_status', step: 2 },
    { field: 'infrastructure', step: 2 },
    { field: 'geometry', step: 2 },
    { field: 'executor_ids', step: 3 },
    { field: 'start_date', step: 3 },
    { field: 'end_date', step: 3 },
    { field: 'return_to', step: 3 },
] as const;

const matchesErrorField = (errorKey: string, field: string) =>
    errorKey === field || errorKey.startsWith(`${field}.`);

export default function Edit({
    project,
    companies,
    regions,
    projectTypes,
    users,
    sezList,
    industrialZones,
    promZones,
    isSuperAdmin,
    investUsers = [],
    attractionHandoverUsers = [],
    investSubRole = null,
    restrictedSectorType = null,
    isReserveProject = false,
}: Props) {
    const isAttractionDirection =
        isTurkistanInvestAttractionSubRole(investSubRole);
    const isAccompanimentDirection =
        investSubRole === TURKISTAN_INVEST_SUPPORT_SUB_ROLE;
    const projectCollectionTitle =
        investmentProjectCollectionLabel(investSubRole);
    const editPageTitle = isAttractionDirection
        ? 'Тартылатын жобаны өңдеу'
        : 'Жобаны өңдеу';
    const { url } = usePage();
    const queryParams = new URLSearchParams(url.split('?')[1]);
    const returnUrl = queryParams.get('return_to');

    const { data, setData, put, transform, processing, errors, clearErrors } =
        useForm({
            name: project.name || '',
            company_id: project.company_id?.toString() || '',
            company_name: project.company?.name ?? project.company_name ?? '',
            current_status: project.current_status || '',
            region_id: project.region_id?.toString() || '',
            project_type_ids:
                project.project_type_ids?.map((id) => id.toString()) ||
                (project.project_type_id
                    ? [project.project_type_id.toString()]
                    : []),
            sector: project.sector
                ? Array.isArray(project.sector)
                    ? project.sector
                    : [project.sector]
                : [],
            jobs_count: project.jobs_count?.toString() ?? '',
            production_not_applicable:
                project.production_not_applicable ?? false,
            planned_production: normalizeProductionPlans(
                project.production_plans,
            ),
            total_investment: project.total_investment ?? '',
            status: project.status || 'plan',
            investor_country_code: project.investor_country_code ?? '',
            attraction_stage: project.attraction_stage || 'potential',
            attraction_handover_to_id:
                project.attraction_handover_to_id?.toString() ?? '',
            attraction_decline_reason: project.attraction_decline_reason ?? '',
            attraction_resume_on:
                project.attraction_resume_on?.slice(0, 10) ?? '',
            start_date: project.start_date || '',
            end_date: project.end_date || '',
            executor_ids: project.executors?.map((u) => u.id.toString()) || [],
            geometry: project.geometry || [],
            infrastructure: normalizeProjectInfrastructure(
                project.infrastructure,
            ),
            created_by: project.created_by?.toString() || '',
            curator_ids: (project.curator_ids || []).map((id) => id.toString()),
            return_to: returnUrl || '',
        });

    const isPlanned = data.status === 'plan';
    const requiresReserveAcceptance = Boolean(
        isSuperAdmin && project.status === 'plan',
    );
    const hasSupportCurator = investUsers.some(
        (user) =>
            user.invest_sub_role === TURKISTAN_INVEST_SUPPORT_SUB_ROLE &&
            data.curator_ids.includes(user.id.toString()),
    );
    const curatorHandoverError =
        isSuperAdmin &&
        isPlanned &&
        hasSupportCurator &&
        data.attraction_stage !== 'handover'
            ? 'Сүйемелдеу маманы таңдалған. «Сүйемелдеуге беру» кезеңін таңдаңыз немесе кураторлардан сүйемелдеу маманын алып тастаңыз.'
            : undefined;

    const selectedCompany = useMemo(
        () =>
            companies.find(
                (company) => company.id.toString() === data.company_id,
            ) ??
            (project.company?.id.toString() === data.company_id
                ? project.company
                : undefined),
        [companies, data.company_id, project.company],
    );
    const investorCountryCode = isPlanned
        ? data.investor_country_code
        : (selectedCompany?.investor_country_code ??
          project.investor_country_code ??
          '');

    const initialRegion = regions.find((r) => r.id === project.region_id);
    const initialOblastId = initialRegion
        ? initialRegion.type === 'oblast'
            ? initialRegion.id.toString()
            : initialRegion.parent_id?.toString() || ''
        : '';

    const [selectedOblastId, setSelectedOblastId] =
        useState<string>(initialOblastId);
    const [currentStep, setCurrentStep] = useState(1);

    const oblasts = useMemo(
        () => regions.filter((r) => r.type === 'oblast'),
        [regions],
    );

    const districts = useMemo(() => {
        if (!selectedOblastId) return [];
        return regions.filter(
            (r) => r.parent_id === parseInt(selectedOblastId),
        );
    }, [regions, selectedOblastId]);

    const availableSez = useMemo(() => {
        if (!data.region_id) return [];
        if (restrictedSectorType && restrictedSectorType !== 'sez') return [];
        return sezList.filter((s) => s.region_id === parseInt(data.region_id));
    }, [sezList, data.region_id, restrictedSectorType]);

    const availableIndustrialZones = useMemo(() => {
        if (!data.region_id) return [];
        if (restrictedSectorType && restrictedSectorType !== 'industrial_zone')
            return [];
        return industrialZones.filter(
            (iz) => iz.region_id === parseInt(data.region_id),
        );
    }, [industrialZones, data.region_id, restrictedSectorType]);

    const availablePromZones = useMemo(() => {
        if (!data.region_id) return [];
        if (restrictedSectorType && restrictedSectorType !== 'prom_zone')
            return [];
        return promZones.filter(
            (prom) => prom.region_id === parseInt(data.region_id),
        );
    }, [promZones, data.region_id, restrictedSectorType]);

    const selectedRegion = useMemo(() => {
        if (!data.region_id) return null;
        return regions.find((r) => r.id === parseInt(data.region_id)) || null;
    }, [regions, data.region_id]);

    const regionBoundary = useMemo(() => {
        return selectedRegion?.geometry || undefined;
    }, [selectedRegion]);

    const overlayEntities = useMemo(() => {
        const entities: {
            id: number;
            name: string;
            type: 'sez' | 'iz' | 'prom';
            location?: { lat: number; lng: number }[] | null;
        }[] = [];
        const currentSectors = Array.isArray(data.sector) ? data.sector : [];
        currentSectors.forEach((s) => {
            const [type, idStr] = s.split('-');
            const id = parseInt(idStr);
            if (type === 'sez') {
                const sez = sezList.find((x) => x.id === id);
                if (sez)
                    entities.push({
                        id: sez.id,
                        name: sez.name,
                        type: 'sez',
                        location: sez.location,
                    });
            } else if (type === 'industrial_zone') {
                const iz = industrialZones.find((x) => x.id === id);
                if (iz)
                    entities.push({
                        id: iz.id,
                        name: iz.name,
                        type: 'iz',
                        location: iz.location,
                    });
            } else if (type === 'prom_zone') {
                const promZone = promZones.find((x) => x.id === id);
                if (promZone)
                    entities.push({
                        id: promZone.id,
                        name: promZone.name,
                        type: 'prom',
                        location: promZone.location,
                    });
            }
        });
        return entities;
    }, [data.sector, sezList, industrialZones, promZones]);

    const districtUsers = useMemo(() => {
        return users.filter(
            (u) =>
                u.region_id &&
                u.baskarma_type === 'district' &&
                u.role_model?.name === 'ispolnitel',
        );
    }, [users]);

    const oblastUsers = useMemo(() => {
        return users.filter(
            (u) =>
                u.baskarma_type === 'oblast' &&
                u.role_model?.name === 'ispolnitel',
        );
    }, [users]);

    const additionalUsers = useMemo(() => {
        return users.filter(
            (u) =>
                u.baskarma_type === 'additional' &&
                u.role_model?.name === 'ispolnitel',
        );
    }, [users]);

    // District ispolnitel users that must be auto-assigned and cannot be removed
    const lockedIspolnitelIds = useMemo(() => {
        if (!data.region_id) return [] as string[];
        const regionId = parseInt(data.region_id);
        return users
            .filter(
                (u) =>
                    u.role_model?.name === 'ispolnitel' &&
                    u.baskarma_type === 'district' &&
                    u.region_id === regionId,
            )
            .map((u) => u.id.toString());
    }, [users, data.region_id]);

    // Auto-add district ispolnitel users when region changes, remove old district's ispolnitel users
    const prevLockedIspolnitelIds = useRef<string[]>([]);
    useEffect(() => {
        const prev = prevLockedIspolnitelIds.current;
        prevLockedIspolnitelIds.current = lockedIspolnitelIds;
        const withoutPrev = data.executor_ids.filter(
            (id) => !prev.includes(id),
        );
        const next = Array.from(
            new Set([...withoutPrev, ...lockedIspolnitelIds]),
        );
        const changed =
            next.length !== data.executor_ids.length ||
            next.some((id) => !data.executor_ids.includes(id));
        if (changed) {
            setData('executor_ids', next);
        }
    }, [data.executor_ids, lockedIspolnitelIds, setData]);

    const handleExecutorChange = (userId: string, checked: boolean) => {
        // Prevent unchecking locked ispolnitel users
        if (!checked && lockedIspolnitelIds.includes(userId)) return;
        const currentIds = data.executor_ids;
        if (checked) {
            setData('executor_ids', [...currentIds, userId]);
        } else {
            setData(
                'executor_ids',
                currentIds.filter((id) => id !== userId),
            );
        }
    };

    const handleSectorChange = (sectorValue: string, checked: boolean) => {
        const currentSectors = Array.isArray(data.sector) ? data.sector : [];
        if (checked) {
            setData('sector', [...currentSectors, sectorValue]);
        } else {
            setData(
                'sector',
                currentSectors.filter((s) => s !== sectorValue),
            );
        }
    };

    const [validationErrors, setValidationErrors] = useState<
        Record<string, string>
    >({});
    const formRef = useRef<HTMLFormElement>(null);

    const handleServerErrors = (serverErrors: Record<string, string>) => {
        const errorKeys = Object.keys(serverErrors);
        if (errorKeys.length === 0) return;

        const matchedField = PROJECT_FORM_ERROR_FIELDS.find(({ field }) =>
            errorKeys.some((errorKey) => matchesErrorField(errorKey, field)),
        );
        const targetStep = matchedField?.step ?? 3;
        const focusField =
            matchedField && 'focusField' in matchedField
                ? matchedField.focusField
                : (matchedField?.field ?? errorKeys[0].split('.')[0]);

        setCurrentStep(targetStep);

        window.requestAnimationFrame(() => {
            window.requestAnimationFrame(() => {
                const form = formRef.current;
                if (!form) return;

                const label = form.querySelector<HTMLLabelElement>(
                    `label[for="${focusField}"]`,
                );
                const target =
                    form.querySelector<HTMLElement>(`#${focusField}`) ??
                    form.querySelector<HTMLElement>(
                        `[data-form-field="${focusField}"]`,
                    ) ??
                    label?.parentElement ??
                    form.querySelector<HTMLElement>(
                        `[data-form-step="${targetStep}"]`,
                    );

                if (!target) return;
                let ancestor = target.parentElement;
                while (ancestor) {
                    if (ancestor instanceof HTMLDetailsElement)
                        ancestor.open = true;
                    ancestor = ancestor.parentElement;
                }

                target.scrollIntoView({
                    behavior: 'smooth',
                    block: 'center',
                });

                const focusableSelector =
                    'input:not([type="hidden"]):not([disabled]), textarea:not([disabled]), select:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex="-1"])';
                const focusable = target.matches(focusableSelector)
                    ? target
                    : target.querySelector<HTMLElement>(focusableSelector);

                if (focusable) {
                    focusable.focus({ preventScroll: true });
                } else {
                    target.tabIndex = -1;
                    target.focus({ preventScroll: true });
                }
            });
        });
    };

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        if (!validateStep1()) {
            setCurrentStep(1);
            return;
        }
        if (!validateStep2()) return;

        transform((form) => ({
            ...form,
            investor_country_code: isPlanned
                ? form.investor_country_code || null
                : investorCountryCode || null,
            attraction_stage:
                form.status === 'plan' ? form.attraction_stage : null,
            attraction_handover_to_id:
                isSuperAdmin &&
                form.status === 'plan' &&
                form.attraction_stage === 'handover'
                    ? null
                    : form.attraction_handover_to_id,
            infrastructure: withDefaultProjectUsedCapacity(form.infrastructure),
        }));
        put(investmentProjects.update.url(project.id), {
            onError: handleServerErrors,
        });
    };

    const validateStep1 = (): boolean => {
        const errors: Record<string, string> = {};

        if (!data.name.trim()) {
            errors.name = 'Жобаның атауын енгізіңіз';
        }
        if (!data.region_id) {
            errors.region_id = 'Ауданды таңдаңыз';
        }
        if (curatorHandoverError) {
            errors.curator_ids = curatorHandoverError;
        }
        if (!isPlanned && data.project_type_ids.length === 0) {
            errors.project_type_ids = 'Кемінде бір жоба түрін таңдаңыз';
        }
        if (!isPlanned && !data.total_investment.trim()) {
            errors.total_investment = 'Жалпы инвестицияны енгізіңіз';
        } else if (
            data.total_investment.trim() &&
            (!Number.isFinite(Number(data.total_investment)) ||
                Number(data.total_investment) < 0)
        ) {
            errors.total_investment = 'Нөл немесе одан үлкен сан енгізіңіз';
        }
        if (!isPlanned && !data.company_id) {
            errors.company_id = 'Компанияны таңдаңыз';
        } else if (
            !isPlanned &&
            project.status === 'plan' &&
            selectedCompany &&
            (selectedCompany.status !== 'active' ||
                !selectedCompany.is_profile_complete)
        ) {
            errors.company_id =
                'Компания деректерін толықтырып, белсенді компанияны таңдаңыз';
        }

        setValidationErrors(errors);
        return Object.keys(errors).length === 0;
    };

    const validateStep2 = (): boolean => {
        const infrastructure = withDefaultProjectUsedCapacity(
            data.infrastructure,
        );
        const errors = getProjectInfrastructureErrors(infrastructure);
        if (curatorHandoverError) {
            errors.curator_ids = curatorHandoverError;
        }
        if (data.status === 'plan' && !isReserveProject)
            Object.assign(
                errors,
                attractionStageDetailErrors(data.attraction_stage, data),
            );
        if (isSuperAdmin && data.attraction_stage === 'handover') {
            delete errors.attraction_handover_to_id;
        }

        if (
            data.status === 'plan' &&
            !isReserveProject &&
            !ATTRACTION_STAGES.some(
                (stage) => stage.value === data.attraction_stage,
            )
        ) {
            errors.attraction_stage = 'Инвестор тарту кезеңін таңдаңыз';
        }

        setData('infrastructure', infrastructure);
        setValidationErrors(errors);

        if (Object.keys(errors).length > 0) {
            handleServerErrors(errors);
            return false;
        }

        return true;
    };

    const nextStep = (e: React.MouseEvent<HTMLButtonElement>) => {
        e.preventDefault();

        if (currentStep === 1 && !validateStep1()) {
            return;
        }

        if (currentStep === 2 && !validateStep2()) {
            return;
        }

        if (currentStep < 3) setCurrentStep(currentStep + 1);
    };

    const prevStep = (e: React.MouseEvent<HTMLButtonElement>) => {
        e.preventDefault();
        setValidationErrors({});
        if (currentStep > 1) setCurrentStep(currentStep - 1);
    };

    const steps = [
        { id: 1, name: 'Негізгі ақпарат' },
        { id: 2, name: 'Мәліметтер' },
        { id: 3, name: 'Қарап шығу' },
    ];

    return (
        <AppLayout
            breadcrumbs={[
                {
                    title: projectCollectionTitle,
                    href: investmentProjects.index.url(),
                },
                { title: 'Өңдеу', href: '#' },
            ]}
        >
            <Head title={editPageTitle} />

            <PageContainer width="wide">
                <PageHeader
                    eyebrow={projectCollectionTitle}
                    title={editPageTitle}
                    subtitle={
                        isAttractionDirection
                            ? 'Инвестормен жұмыс кезеңдерін және тартылатын жобаның деректерін жаңартыңыз.'
                            : 'Жоба деректерін, компанияны, инвестицияны немесе іске асыру көрсеткіштерін жаңартыңыз.'
                    }
                />

                {project.attraction_handover_rejection_reason && (
                    <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-950">
                        <AlertTriangle className="mt-0.5 size-5 shrink-0 text-rose-600" />
                        <div className="min-w-0 space-y-1">
                            <h2 className="font-semibold">
                                Жоба сүйемелдеуден кері қайтарылды
                            </h2>
                            <p className="text-sm leading-relaxed break-words whitespace-pre-wrap text-rose-900">
                                {project.attraction_handover_rejection_reason}
                            </p>
                            <p className="text-xs text-rose-700">
                                Қайтарған:{' '}
                                {project.attraction_handover_rejector
                                    ?.full_name ??
                                    project.attractionHandoverRejector
                                        ?.full_name ??
                                    'Көрсетілмеген'}
                                {project.attraction_handover_rejected_at
                                    ? ` · ${new Intl.DateTimeFormat('kk-KZ', {
                                          day: '2-digit',
                                          month: '2-digit',
                                          year: 'numeric',
                                          hour: '2-digit',
                                          minute: '2-digit',
                                      }).format(
                                          new Date(
                                              project.attraction_handover_rejected_at,
                                          ),
                                      )}`
                                    : ''}
                            </p>
                        </div>
                    </div>
                )}

                {/* Step Indicator */}
                <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
                    <div className="flex items-center justify-between">
                        {steps.map((step, index) => (
                            <div
                                key={step.id}
                                className="flex flex-1 items-center"
                            >
                                <div className="flex items-center">
                                    <div
                                        className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-medium ${
                                            currentStep > step.id
                                                ? 'bg-[#0f1b3d] text-white'
                                                : currentStep === step.id
                                                  ? 'bg-[#0f1b3d] text-white'
                                                  : 'bg-gray-200 text-gray-500'
                                        }`}
                                    >
                                        {currentStep > step.id ? (
                                            <Check className="h-4 w-4" />
                                        ) : (
                                            step.id
                                        )}
                                    </div>
                                    <span
                                        className={`ml-3 hidden text-sm font-medium sm:inline ${
                                            currentStep >= step.id
                                                ? 'text-[#0f1b3d]'
                                                : 'text-gray-500'
                                        }`}
                                    >
                                        {step.name}
                                    </span>
                                </div>
                                {index < steps.length - 1 && (
                                    <div
                                        className={`mx-4 h-0.5 flex-1 ${
                                            currentStep > step.id
                                                ? 'bg-[#0f1b3d]'
                                                : 'bg-gray-200'
                                        }`}
                                    />
                                )}
                            </div>
                        ))}
                    </div>
                </div>

                <form
                    ref={formRef}
                    onSubmit={submit}
                    className="flex flex-1 flex-col"
                >
                    {/* Step 1: Негізгі ақпарат */}
                    {currentStep === 1 && (
                        <div
                            data-form-step="1"
                            className="rounded-lg border border-gray-200 bg-white p-6"
                        >
                            <div className="mb-6">
                                <h2 className="text-lg font-semibold text-[#0f1b3d]">
                                    Негізгі ақпарат
                                </h2>
                                <p className="text-sm text-gray-500">
                                    Инвестициялық жоба туралы негізгі
                                    мәліметтерді толтырыңыз.
                                </p>
                            </div>

                            <div className="space-y-6">
                                <ProjectStatusSelect
                                    value={data.status}
                                    disabled={
                                        isAttractionDirection ||
                                        isReserveProject ||
                                        requiresReserveAcceptance
                                    }
                                    plannedOnly={
                                        isAttractionDirection ||
                                        isReserveProject ||
                                        requiresReserveAcceptance
                                    }
                                    operationalOnly={
                                        isAccompanimentDirection &&
                                        !isReserveProject
                                    }
                                    onChange={(value) => {
                                        setData((previous) => ({
                                            ...previous,
                                            status: value,
                                            company_id:
                                                previous.status === 'plan' &&
                                                value !== 'plan' &&
                                                ![
                                                    selectedCompany?.name,
                                                    selectedCompany?.display_name,
                                                ].includes(
                                                    previous.company_name.trim(),
                                                )
                                                    ? ''
                                                    : previous.company_id,
                                        }));
                                        clearErrors();
                                        setValidationErrors({});
                                    }}
                                    error={
                                        errors.status || validationErrors.status
                                    }
                                />
                                {requiresReserveAcceptance && (
                                    <p className="text-sm text-gray-500">
                                        «Сүйемелдеуге беру» кезеңін таңдаңыз.
                                        Жоба алдымен «Резервтерге» түседі;
                                        қабылданғаннан кейін ғана «Іске асыру»
                                        мәртебесіне өтеді.
                                    </p>
                                )}
                                {/* Жоба атауы және Компания - 2 column */}
                                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                    <div className="flex flex-col gap-2">
                                        <Label
                                            htmlFor="name"
                                            className="text-xs font-medium tracking-wide text-gray-500 uppercase"
                                        >
                                            Жобаның атауы{' '}
                                            <span className="text-red-500">
                                                *
                                            </span>
                                        </Label>
                                        <Input
                                            id="name"
                                            value={data.name}
                                            onChange={(e) => {
                                                setData('name', e.target.value);
                                                if (validationErrors.name) {
                                                    setValidationErrors(
                                                        (prev) => ({
                                                            ...prev,
                                                            name: '',
                                                        }),
                                                    );
                                                }
                                            }}
                                            className={`h-10 border-gray-200 bg-transparent shadow-none focus:border-[#0f1b3d] focus-visible:ring-0 ${validationErrors.name ? 'border-red-500' : ''}`}
                                            placeholder="Мысалы: Күн электр станциясы"
                                        />
                                        {(errors.name ||
                                            validationErrors.name) && (
                                            <span className="text-sm text-red-500">
                                                {errors.name ||
                                                    validationErrors.name}
                                            </span>
                                        )}
                                    </div>

                                    <ProjectCompanyFields
                                        planned={isPlanned}
                                        companies={companies}
                                        companyId={data.company_id}
                                        companyName={data.company_name}
                                        countryCode={investorCountryCode}
                                        onCompanyChange={(value) => {
                                            const company = companies.find(
                                                (item) =>
                                                    item.id.toString() ===
                                                    value,
                                            );
                                            setData((previous) => ({
                                                ...previous,
                                                company_id: value,
                                                company_name:
                                                    company?.name ?? '',
                                                investor_country_code:
                                                    company?.investor_country_code ??
                                                    previous.investor_country_code,
                                            }));
                                            if (validationErrors.company_id) {
                                                setValidationErrors((prev) => ({
                                                    ...prev,
                                                    company_id: '',
                                                }));
                                            }
                                        }}
                                        onNameChange={(value) =>
                                            setData('company_name', value)
                                        }
                                        onCountryChange={(value) => {
                                            setData(
                                                'investor_country_code',
                                                value,
                                            );
                                            clearErrors(
                                                'investor_country_code',
                                            );
                                            setValidationErrors((previous) => ({
                                                ...previous,
                                                investor_country_code: '',
                                            }));
                                        }}
                                        companyError={
                                            errors.company_id ||
                                            validationErrors.company_id
                                        }
                                        nameError={
                                            errors.company_name ||
                                            validationErrors.company_name
                                        }
                                        countryError={
                                            errors.investor_country_code ||
                                            validationErrors.investor_country_code
                                        }
                                    />
                                </div>

                                {isSuperAdmin && investUsers.length > 0 && (
                                    <div
                                        data-form-field="curator_ids"
                                        className="flex flex-col gap-2"
                                    >
                                        <Label className="text-xs font-medium tracking-wide text-gray-500 uppercase">
                                            Кураторлар{' '}
                                            <span className="text-xs font-normal text-gray-400 normal-case">
                                                (бір немесе бірнеше)
                                            </span>
                                        </Label>
                                        <div className="max-h-40 space-y-2 overflow-y-auto rounded-md border border-gray-200 p-4">
                                            {investUsers.map((u) => {
                                                const value = u.id.toString();
                                                const checked =
                                                    data.curator_ids.includes(
                                                        value,
                                                    );
                                                return (
                                                    <div
                                                        key={u.id}
                                                        className="flex items-center space-x-2"
                                                    >
                                                        <Checkbox
                                                            id={`curator-${u.id}`}
                                                            checked={checked}
                                                            onCheckedChange={(
                                                                isChecked,
                                                            ) => {
                                                                if (isChecked) {
                                                                    setData(
                                                                        (
                                                                            previous,
                                                                        ) => ({
                                                                            ...previous,
                                                                            curator_ids:
                                                                                [
                                                                                    ...previous.curator_ids,
                                                                                    value,
                                                                                ],
                                                                            ...((previous.status ===
                                                                                'plan' ||
                                                                                project.status ===
                                                                                    'plan') &&
                                                                            u.invest_sub_role ===
                                                                                TURKISTAN_INVEST_SUPPORT_SUB_ROLE
                                                                                ? {
                                                                                      status: 'plan',
                                                                                      attraction_stage:
                                                                                          'handover',
                                                                                      attraction_handover_to_id:
                                                                                          '',
                                                                                  }
                                                                                : {}),
                                                                        }),
                                                                    );
                                                                } else {
                                                                    setData(
                                                                        'curator_ids',
                                                                        data.curator_ids.filter(
                                                                            (
                                                                                id,
                                                                            ) =>
                                                                                id !==
                                                                                value,
                                                                        ),
                                                                    );
                                                                }
                                                            }}
                                                            className="border-gray-200 data-[state=checked]:border-[#c8a44e] data-[state=checked]:bg-[#c8a44e]"
                                                        />
                                                        <Label
                                                            htmlFor={`curator-${u.id}`}
                                                            className="cursor-pointer font-normal"
                                                        >
                                                            {u.full_name}
                                                            {u.invest_sub_role && (
                                                                <span className="ml-1 text-xs text-gray-400">
                                                                    (
                                                                    {
                                                                        u.invest_sub_role
                                                                    }
                                                                    )
                                                                </span>
                                                            )}
                                                        </Label>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                        <p className="text-xs leading-relaxed text-gray-500">
                                            Жоспарланған жобаға сүйемелдеу
                                            маманын таңдасаңыз, «Сүйемелдеуге
                                            беру» кезеңі таңдалып, жоба резервке
                                            жіберіледі.
                                        </p>
                                        {errors.curator_ids && (
                                            <span className="text-sm text-red-500">
                                                {errors.curator_ids}
                                            </span>
                                        )}
                                    </div>
                                )}

                                {/* Облыс және Аудан - 2 column */}
                                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                    <div className="flex flex-col gap-2">
                                        <Label
                                            htmlFor="oblast"
                                            className="text-xs font-medium tracking-wide text-gray-500 uppercase"
                                        >
                                            Облыс
                                        </Label>
                                        <Select
                                            value={selectedOblastId}
                                            onValueChange={(value) => {
                                                setSelectedOblastId(value);
                                                setData('region_id', '');
                                            }}
                                        >
                                            <SelectTrigger className="h-10 w-full border-gray-200 shadow-none focus:border-[#0f1b3d] focus:ring-0">
                                                <SelectValue placeholder="Облысты таңдаңыз" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {oblasts.map((oblast) => (
                                                    <SelectItem
                                                        key={oblast.id}
                                                        value={oblast.id.toString()}
                                                    >
                                                        {oblast.name}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>

                                    <div className="flex flex-col gap-2">
                                        <Label
                                            htmlFor="region_id"
                                            className="text-xs font-medium tracking-wide text-gray-500 uppercase"
                                        >
                                            Аудан / Қала{' '}
                                            <span className="text-red-500">
                                                *
                                            </span>
                                        </Label>
                                        <Select
                                            value={data.region_id}
                                            onValueChange={(value) => {
                                                setData('region_id', value);
                                                setData('sector', []);
                                                if (
                                                    validationErrors.region_id
                                                ) {
                                                    setValidationErrors(
                                                        (prev) => ({
                                                            ...prev,
                                                            region_id: '',
                                                        }),
                                                    );
                                                }
                                            }}
                                            disabled={!selectedOblastId}
                                        >
                                            <SelectTrigger
                                                className={`h-10 w-full border-gray-200 shadow-none focus:border-[#0f1b3d] focus:ring-0 ${validationErrors.region_id ? 'border-red-500' : ''}`}
                                            >
                                                <SelectValue placeholder="Ауданды таңдаңыз" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {districts.map((district) => (
                                                    <SelectItem
                                                        key={district.id}
                                                        value={district.id.toString()}
                                                    >
                                                        {district.name}
                                                    </SelectItem>
                                                ))}
                                                {selectedOblastId &&
                                                    districts.length === 0 && (
                                                        <SelectItem
                                                            value="none"
                                                            disabled
                                                        >
                                                            Қол жетімді аудандар
                                                            жоқ
                                                        </SelectItem>
                                                    )}
                                            </SelectContent>
                                        </Select>
                                        {(errors.region_id ||
                                            validationErrors.region_id) && (
                                            <span className="text-sm text-red-500">
                                                {errors.region_id ||
                                                    validationErrors.region_id}
                                            </span>
                                        )}
                                    </div>
                                </div>

                                {/* Жоба түрі және Сектор - 2 column */}
                                <OptionalProjectSection
                                    planned={isPlanned}
                                    title="Жоба түрі және орналасатын нысан"
                                    hasError={Boolean(
                                        errors.project_type_ids ||
                                        errors.sector ||
                                        validationErrors.project_type_ids,
                                    )}
                                >
                                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                        <div className="flex flex-col gap-2">
                                            <Label
                                                htmlFor="project_type_ids"
                                                className="text-xs font-medium tracking-wide text-gray-500 uppercase"
                                            >
                                                Жобаның түрі{' '}
                                                {!isPlanned && (
                                                    <span className="text-red-500">
                                                        *
                                                    </span>
                                                )}
                                            </Label>
                                            <ProjectTypeMultiSelect
                                                id="project_type_ids"
                                                options={projectTypes}
                                                value={data.project_type_ids}
                                                onChange={(value) => {
                                                    setData(
                                                        'project_type_ids',
                                                        value,
                                                    );
                                                    if (
                                                        validationErrors.project_type_ids
                                                    ) {
                                                        setValidationErrors(
                                                            (prev) => ({
                                                                ...prev,
                                                                project_type_ids:
                                                                    '',
                                                            }),
                                                        );
                                                    }
                                                }}
                                                hasError={Boolean(
                                                    errors.project_type_ids ||
                                                    validationErrors.project_type_ids,
                                                )}
                                            />
                                            {(errors.project_type_ids ||
                                                validationErrors.project_type_ids) && (
                                                <span className="text-sm text-red-500">
                                                    {errors.project_type_ids ||
                                                        validationErrors.project_type_ids}
                                                </span>
                                            )}
                                        </div>

                                        <div className="flex flex-col gap-2">
                                            <Label
                                                htmlFor="sector"
                                                className="text-xs font-medium tracking-wide text-gray-500 uppercase"
                                            >
                                                Сектор{' '}
                                                <span className="text-xs font-normal text-gray-400 normal-case">
                                                    {restrictedSectorType &&
                                                    !isPlanned ? (
                                                        <span className="text-red-500">
                                                            (міндетті)
                                                        </span>
                                                    ) : (
                                                        '(міндетті емес)'
                                                    )}
                                                </span>
                                                {Array.isArray(data.sector) &&
                                                    data.sector.length > 0 && (
                                                        <span className="ml-1 text-xs font-normal text-gray-500 normal-case">
                                                            (
                                                            {data.sector.length}{' '}
                                                            таңдалды)
                                                        </span>
                                                    )}
                                            </Label>
                                            <div className="max-h-40 space-y-3 overflow-y-auto rounded-md border border-gray-200 p-4">
                                                {!data.region_id ? (
                                                    <p className="py-2 text-center text-sm text-gray-400">
                                                        Алдымен ауданды таңдаңыз
                                                    </p>
                                                ) : (
                                                    <>
                                                        {availableSez.length ===
                                                            0 &&
                                                        availableIndustrialZones.length ===
                                                            0 &&
                                                        availablePromZones.length ===
                                                            0 ? (
                                                            <p className="py-2 text-center text-sm text-gray-400">
                                                                Бұл ауданда қол
                                                                жетімді
                                                                секторлар жоқ
                                                            </p>
                                                        ) : (
                                                            <>
                                                                {availableSez.length >
                                                                    0 && (
                                                                    <div className="space-y-2">
                                                                        <p className="text-xs font-medium text-gray-500 uppercase">
                                                                            АЭА
                                                                        </p>
                                                                        {availableSez.map(
                                                                            (
                                                                                sez,
                                                                            ) => {
                                                                                const value = `sez-${sez.id}`;
                                                                                const isChecked =
                                                                                    Array.isArray(
                                                                                        data.sector,
                                                                                    ) &&
                                                                                    data.sector.includes(
                                                                                        value,
                                                                                    );
                                                                                return (
                                                                                    <div
                                                                                        key={
                                                                                            value
                                                                                        }
                                                                                        className="flex items-center space-x-2"
                                                                                    >
                                                                                        <Checkbox
                                                                                            id={
                                                                                                value
                                                                                            }
                                                                                            checked={
                                                                                                isChecked
                                                                                            }
                                                                                            onCheckedChange={(
                                                                                                checked,
                                                                                            ) =>
                                                                                                handleSectorChange(
                                                                                                    value,
                                                                                                    checked as boolean,
                                                                                                )
                                                                                            }
                                                                                            className="border-gray-200 data-[state=checked]:border-[#c8a44e] data-[state=checked]:bg-[#c8a44e]"
                                                                                        />
                                                                                        <Label
                                                                                            htmlFor={
                                                                                                value
                                                                                            }
                                                                                            className="cursor-pointer font-normal"
                                                                                        >
                                                                                            {
                                                                                                sez.name
                                                                                            }
                                                                                        </Label>
                                                                                    </div>
                                                                                );
                                                                            },
                                                                        )}
                                                                    </div>
                                                                )}
                                                                {availableIndustrialZones.length >
                                                                    0 && (
                                                                    <div className="space-y-2">
                                                                        <p className="text-xs font-medium text-gray-500 uppercase">
                                                                            Индустриялық
                                                                            аймақтар
                                                                        </p>
                                                                        {availableIndustrialZones.map(
                                                                            (
                                                                                iz,
                                                                            ) => {
                                                                                const value = `industrial_zone-${iz.id}`;
                                                                                const isChecked =
                                                                                    Array.isArray(
                                                                                        data.sector,
                                                                                    ) &&
                                                                                    data.sector.includes(
                                                                                        value,
                                                                                    );
                                                                                return (
                                                                                    <div
                                                                                        key={
                                                                                            value
                                                                                        }
                                                                                        className="flex items-center space-x-2"
                                                                                    >
                                                                                        <Checkbox
                                                                                            id={
                                                                                                value
                                                                                            }
                                                                                            checked={
                                                                                                isChecked
                                                                                            }
                                                                                            onCheckedChange={(
                                                                                                checked,
                                                                                            ) =>
                                                                                                handleSectorChange(
                                                                                                    value,
                                                                                                    checked as boolean,
                                                                                                )
                                                                                            }
                                                                                            className="border-gray-200 data-[state=checked]:border-[#c8a44e] data-[state=checked]:bg-[#c8a44e]"
                                                                                        />
                                                                                        <Label
                                                                                            htmlFor={
                                                                                                value
                                                                                            }
                                                                                            className="cursor-pointer font-normal"
                                                                                        >
                                                                                            {
                                                                                                iz.name
                                                                                            }
                                                                                        </Label>
                                                                                    </div>
                                                                                );
                                                                            },
                                                                        )}
                                                                    </div>
                                                                )}
                                                                {availablePromZones.length >
                                                                    0 && (
                                                                    <div className="space-y-2">
                                                                        <p className="text-xs font-medium text-gray-500 uppercase">
                                                                            Пром
                                                                            зоналар
                                                                        </p>
                                                                        {availablePromZones.map(
                                                                            (
                                                                                promZone,
                                                                            ) => {
                                                                                const value = `prom_zone-${promZone.id}`;
                                                                                const isChecked =
                                                                                    Array.isArray(
                                                                                        data.sector,
                                                                                    ) &&
                                                                                    data.sector.includes(
                                                                                        value,
                                                                                    );
                                                                                return (
                                                                                    <div
                                                                                        key={
                                                                                            value
                                                                                        }
                                                                                        className="flex items-center space-x-2"
                                                                                    >
                                                                                        <Checkbox
                                                                                            id={
                                                                                                value
                                                                                            }
                                                                                            checked={
                                                                                                isChecked
                                                                                            }
                                                                                            onCheckedChange={(
                                                                                                checked,
                                                                                            ) =>
                                                                                                handleSectorChange(
                                                                                                    value,
                                                                                                    checked as boolean,
                                                                                                )
                                                                                            }
                                                                                            className="border-gray-200 data-[state=checked]:border-[#c8a44e] data-[state=checked]:bg-[#c8a44e]"
                                                                                        />
                                                                                        <Label
                                                                                            htmlFor={
                                                                                                value
                                                                                            }
                                                                                            className="cursor-pointer font-normal"
                                                                                        >
                                                                                            {
                                                                                                promZone.name
                                                                                            }
                                                                                        </Label>
                                                                                    </div>
                                                                                );
                                                                            },
                                                                        )}
                                                                    </div>
                                                                )}
                                                            </>
                                                        )}
                                                    </>
                                                )}
                                            </div>
                                            {errors.sector && (
                                                <span className="text-sm text-red-500">
                                                    {errors.sector}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </OptionalProjectSection>

                                {/* Жұмыс орындары және инвестиция */}
                                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                    <InvestmentAmountInput
                                        value={data.total_investment}
                                        required={!isPlanned}
                                        onValueChange={(value) =>
                                            setData('total_investment', value)
                                        }
                                        error={
                                            errors.total_investment ||
                                            validationErrors.total_investment
                                        }
                                    />
                                    <OptionalProjectSection
                                        planned={isPlanned}
                                        title="Жұмыс орындары"
                                        hasError={Boolean(errors.jobs_count)}
                                    >
                                        <div className="flex flex-col gap-2">
                                            <Label
                                                htmlFor="jobs_count"
                                                className="text-xs font-medium tracking-wide text-gray-500 uppercase"
                                            >
                                                Жұмыс орындары
                                            </Label>
                                            <Input
                                                id="jobs_count"
                                                type="number"
                                                min="0"
                                                value={data.jobs_count}
                                                onChange={(e) =>
                                                    setData(
                                                        'jobs_count',
                                                        e.target.value,
                                                    )
                                                }
                                                className="h-10 border-gray-200 bg-transparent shadow-none focus:border-[#0f1b3d] focus-visible:ring-0"
                                                placeholder="0"
                                            />
                                            {errors.jobs_count && (
                                                <span className="text-sm text-red-500">
                                                    {errors.jobs_count}
                                                </span>
                                            )}
                                        </div>
                                    </OptionalProjectSection>
                                </div>

                                <OptionalProjectSection
                                    planned={isPlanned}
                                    title="Жоспарлы өндіріс"
                                    hasError={Object.keys(errors).some(
                                        (field) =>
                                            field.startsWith(
                                                'planned_production',
                                            ) ||
                                            field ===
                                                'production_not_applicable',
                                    )}
                                >
                                    <div data-form-field="planned_production">
                                        <PlannedProductionForm
                                            errors={errors}
                                            notApplicable={
                                                data.production_not_applicable
                                            }
                                            onChange={(plans) =>
                                                setData(
                                                    'planned_production',
                                                    plans,
                                                )
                                            }
                                            onNotApplicableChange={(value) =>
                                                setData(
                                                    'production_not_applicable',
                                                    value,
                                                )
                                            }
                                            value={data.planned_production}
                                        />
                                    </div>
                                </OptionalProjectSection>
                            </div>
                        </div>
                    )}

                    {/* Step 2: Мәліметтер */}
                    {currentStep === 2 && (
                        <div
                            data-form-step="2"
                            className="grid grid-cols-1 gap-6 lg:grid-cols-2"
                        >
                            {data.status === 'plan' && !isReserveProject && (
                                <AttractionStageSelect
                                    value={data.attraction_stage}
                                    onChange={(value) => {
                                        setData('attraction_stage', value);
                                        clearErrors('attraction_stage');
                                        setValidationErrors((previous) => ({
                                            ...previous,
                                            attraction_stage: '',
                                        }));
                                    }}
                                    error={
                                        validationErrors.attraction_stage ||
                                        errors.attraction_stage
                                    }
                                />
                            )}
                            {/* Сол жақ: Ағымдағы жағдайы және Инфрақұрылым */}
                            {data.status === 'plan' && !isReserveProject && (
                                <AttractionStageDetailsForm
                                    stage={data.attraction_stage}
                                    value={data}
                                    users={attractionHandoverUsers}
                                    directReserve={isSuperAdmin}
                                    onChange={(field, value) => {
                                        setData(field, value);
                                        clearErrors(field);
                                        setValidationErrors((previous) => ({
                                            ...previous,
                                            [field]: '',
                                        }));
                                    }}
                                    errors={{ ...errors, ...validationErrors }}
                                />
                            )}
                            <div className="space-y-6">
                                {/* Ағымдағы жағдайы */}
                                <div className="rounded-lg border border-gray-200 bg-white p-6">
                                    <div className="mb-4 flex items-center gap-2">
                                        <FileText className="h-5 w-5 text-[#0f1b3d]" />
                                        <h3 className="font-semibold text-[#0f1b3d]">
                                            Ағымдағы жағдайы
                                        </h3>
                                    </div>

                                    <div className="space-y-4">
                                        <div className="flex flex-col gap-2">
                                            <Label
                                                htmlFor="current_status"
                                                className="text-xs font-medium tracking-wide text-gray-500 uppercase"
                                            >
                                                Ағымдағы жағдайы
                                            </Label>
                                            <Textarea
                                                id="current_status"
                                                value={data.current_status}
                                                onChange={(
                                                    e: React.ChangeEvent<HTMLTextAreaElement>,
                                                ) =>
                                                    setData(
                                                        'current_status',
                                                        e.target.value,
                                                    )
                                                }
                                                className="min-h-[80px] border-gray-200 bg-transparent shadow-none focus:border-[#0f1b3d] focus-visible:ring-0"
                                                placeholder="Жобаның қазіргі орындалу кезеңі қандай?"
                                            />
                                            {errors.current_status && (
                                                <span className="text-sm text-red-500">
                                                    {errors.current_status}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {/* Инфрақұрылым */}
                                <OptionalProjectSection
                                    planned={isPlanned}
                                    title="Инфрақұрылым"
                                    hasError={Object.keys({
                                        ...errors,
                                        ...validationErrors,
                                    }).some((field) =>
                                        field.startsWith('infrastructure'),
                                    )}
                                >
                                    <div
                                        data-form-field="infrastructure"
                                        className="rounded-lg border border-gray-200 bg-white p-6"
                                    >
                                        <div className="mb-4 flex items-center gap-2">
                                            <Info className="h-5 w-5 text-[#0f1b3d]" />
                                            <h3 className="font-semibold text-[#0f1b3d]">
                                                Инфрақұрылымға қажеттілік
                                            </h3>
                                        </div>

                                        <ProjectInfrastructureForm
                                            errors={{
                                                ...errors,
                                                ...validationErrors,
                                            }}
                                            onChange={(infrastructure) =>
                                                setData(
                                                    'infrastructure',
                                                    infrastructure,
                                                )
                                            }
                                            value={data.infrastructure}
                                        />
                                    </div>
                                </OptionalProjectSection>

                                {/* Құжаттар */}
                                <div className="rounded-lg border border-gray-200 bg-white p-6">
                                    <div className="mb-4 flex items-center justify-between">
                                        <div className="flex items-center gap-2">
                                            <FileText className="h-5 w-5 text-[#0f1b3d]" />
                                            <h3 className="font-semibold text-[#0f1b3d]">
                                                Құжаттар
                                            </h3>
                                        </div>
                                        <Link
                                            href={documentsRoutes.index.url(
                                                project.id,
                                            )}
                                            className="flex items-center gap-1 text-sm text-[#0f1b3d] hover:text-[#c8a44e]"
                                        >
                                            Басқару
                                            <ExternalLink className="h-3 w-3" />
                                        </Link>
                                    </div>
                                    {project.documents &&
                                    project.documents.length > 0 ? (
                                        <div className="space-y-2">
                                            {project.documents
                                                .slice(0, 3)
                                                .map((doc) => (
                                                    <div
                                                        key={doc.id}
                                                        className="flex items-center gap-3 rounded bg-gray-50 p-2"
                                                    >
                                                        <FileText className="h-4 w-4 flex-shrink-0 text-gray-400" />
                                                        <span className="flex-1 truncate text-sm">
                                                            {doc.name}
                                                        </span>
                                                    </div>
                                                ))}
                                            {project.documents.length > 3 && (
                                                <p className="text-xs text-gray-500">
                                                    +
                                                    {project.documents.length -
                                                        3}{' '}
                                                    құжат
                                                </p>
                                            )}
                                        </div>
                                    ) : (
                                        <p className="py-2 text-center text-sm text-gray-400">
                                            Құжаттар жоқ
                                        </p>
                                    )}
                                </div>
                            </div>

                            {/* Оң жақ: Карта */}
                            <OptionalProjectSection
                                planned={isPlanned}
                                title="Географиялық орналасу"
                                hasError={Boolean(errors.geometry)}
                            >
                                <div
                                    data-form-field="geometry"
                                    className="rounded-lg border border-gray-200 bg-white p-6"
                                >
                                    <div className="mb-4 flex items-center justify-between">
                                        <div className="flex items-center gap-2">
                                            <MapPin className="h-5 w-5 text-[#0f1b3d]" />
                                            <div>
                                                <h3 className="font-semibold text-[#0f1b3d]">
                                                    Географиялық орналасу
                                                </h3>
                                                <p className="text-xs text-gray-500">
                                                    Интерактивті полигон таңдау
                                                </p>
                                            </div>
                                        </div>
                                    </div>

                                    <LocationPicker
                                        value={data.geometry}
                                        onChange={(val) =>
                                            setData('geometry', val)
                                        }
                                        className="w-full"
                                        regionBoundary={regionBoundary}
                                        overlayEntities={overlayEntities}
                                    />
                                    {errors.geometry && (
                                        <span className="text-sm text-red-500">
                                            {errors.geometry}
                                        </span>
                                    )}
                                </div>
                            </OptionalProjectSection>
                        </div>
                    )}

                    {/* Step 3: Қарап шығу */}
                    {currentStep === 3 && (
                        <div
                            data-form-step="3"
                            className="rounded-lg border border-gray-200 bg-white p-6"
                        >
                            <div className="mb-6">
                                <h2 className="text-lg font-semibold text-[#0f1b3d]">
                                    Қарап шығу
                                </h2>
                                <p className="text-sm text-gray-500">
                                    Жоба мәліметтерін тексеріп, растаңыз.
                                </p>
                            </div>

                            <div className="space-y-6">
                                {/* Негізгі ақпарат */}
                                {data.status === 'plan' && (
                                    <div className="rounded-lg border border-gray-100 bg-gray-50 p-4">
                                        <h4 className="mb-2 font-medium text-[#0f1b3d]">
                                            Инвестор тарту кезеңі
                                        </h4>
                                        <p className="text-sm text-gray-700">
                                            {attractionStageLabel(
                                                data.attraction_stage,
                                            )}
                                        </p>
                                    </div>
                                )}

                                <div className="rounded-lg border border-gray-100 bg-gray-50 p-4">
                                    <h4 className="mb-3 font-medium text-[#0f1b3d]">
                                        Негізгі ақпарат
                                    </h4>
                                    <div className="grid grid-cols-2 gap-4 text-sm">
                                        {(isPlanned || investorCountryCode) && (
                                            <div>
                                                <span className="text-gray-500">
                                                    Инвестор елі:
                                                </span>
                                                <p className="font-medium">
                                                    {investorCountryLabel(
                                                        investorCountryCode,
                                                    )}
                                                </p>
                                            </div>
                                        )}
                                        <div>
                                            <span className="text-gray-500">
                                                Жоба атауы:
                                            </span>
                                            <p className="font-medium">
                                                {data.name || '—'}
                                            </p>
                                        </div>
                                        <div>
                                            <span className="text-gray-500">
                                                Компания:
                                            </span>
                                            <p className="font-medium">
                                                {(isPlanned
                                                    ? data.company_name
                                                    : selectedCompany?.display_name ||
                                                      project.company_name) ||
                                                    '—'}
                                            </p>
                                        </div>
                                        <div>
                                            <span className="text-gray-500">
                                                Облыс:
                                            </span>
                                            <p className="font-medium">
                                                {oblasts.find(
                                                    (o) =>
                                                        o.id.toString() ===
                                                        selectedOblastId,
                                                )?.name || '—'}
                                            </p>
                                        </div>
                                        <div>
                                            <span className="text-gray-500">
                                                Аудан:
                                            </span>
                                            <p className="font-medium">
                                                {districts.find(
                                                    (d) =>
                                                        d.id.toString() ===
                                                        data.region_id,
                                                )?.name || '—'}
                                            </p>
                                        </div>
                                        <div>
                                            <span className="text-gray-500">
                                                Жоба түрі:
                                            </span>
                                            <p className="font-medium">
                                                {projectTypes
                                                    .filter((type) =>
                                                        data.project_type_ids.includes(
                                                            type.id.toString(),
                                                        ),
                                                    )
                                                    .map((type) => type.name)
                                                    .join(', ') || '—'}
                                            </p>
                                        </div>
                                        <div>
                                            <span className="text-gray-500">
                                                Жұмыс орындары:
                                            </span>
                                            <p className="font-medium">
                                                {data.jobs_count || '—'}
                                            </p>
                                        </div>
                                        <div>
                                            <span className="text-gray-500">
                                                Инвестиция:
                                            </span>
                                            <p className="font-medium">
                                                {data.total_investment
                                                    ? formatMoneyCompact(
                                                          parseFloat(
                                                              data.total_investment,
                                                          ),
                                                      )
                                                    : '—'}
                                            </p>
                                        </div>
                                    </div>
                                </div>

                                <OptionalProjectSection
                                    planned={isPlanned}
                                    title="Өндіріс мәліметтері"
                                >
                                    <div className="rounded-lg border border-gray-100 bg-gray-50 p-4">
                                        <h4 className="mb-3 font-medium text-[#0f1b3d]">
                                            Жоспарлы өндіріс
                                        </h4>
                                        {data.production_not_applicable ? (
                                            <p className="text-sm text-gray-500">
                                                Бұл жобаға қолданылмайды
                                            </p>
                                        ) : data.planned_production.length >
                                          0 ? (
                                            <div className="space-y-2">
                                                {data.planned_production.map(
                                                    (plan, index) => (
                                                        <div
                                                            className="text-sm text-gray-700"
                                                            key={
                                                                plan.id ??
                                                                plan.client_key ??
                                                                index
                                                            }
                                                        >
                                                            <span className="font-medium">
                                                                {plan.product_name ||
                                                                    `${index + 1}-нәтиже`}
                                                            </span>
                                                            :{' '}
                                                            {plan.planned_quantity ||
                                                                '—'}
                                                        </div>
                                                    ),
                                                )}
                                            </div>
                                        ) : (
                                            <p className="text-sm text-gray-500">
                                                Енгізілмеген
                                            </p>
                                        )}
                                    </div>
                                </OptionalProjectSection>

                                {/* Инфрақұрылым */}
                                <OptionalProjectSection
                                    planned={isPlanned}
                                    title="Инфрақұрылым мәліметтері"
                                >
                                    <div className="rounded-lg border border-gray-100 bg-gray-50 p-4">
                                        <h4 className="mb-3 font-medium text-[#0f1b3d]">
                                            Инфрақұрылым
                                        </h4>
                                        <div className="flex flex-wrap gap-2">
                                            {PROJECT_INFRASTRUCTURE_FIELDS.filter(
                                                ({ key }) =>
                                                    data.infrastructure[key]
                                                        .needed,
                                            ).map((field) => (
                                                <span
                                                    key={field.key}
                                                    className="rounded-full bg-[#0f1b3d]/10 px-3 py-1 text-sm text-[#0f1b3d]"
                                                >
                                                    {field.label}
                                                </span>
                                            ))}
                                            {Object.values(
                                                data.infrastructure,
                                            ).every((v) => !v.needed) && (
                                                <span className="text-sm text-gray-400">
                                                    Инфрақұрылым таңдалмаған
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </OptionalProjectSection>

                                {/* Орындаушылар */}
                                <OptionalProjectSection
                                    planned={isPlanned}
                                    title="Орындаушылар"
                                    hasError={Boolean(errors.executor_ids)}
                                >
                                    <div
                                        data-form-field="executor_ids"
                                        className="flex flex-col gap-2"
                                    >
                                        <Label className="font-normal text-gray-500">
                                            Орындаушылар
                                        </Label>
                                        <div className="max-h-64 overflow-y-auto rounded-md border border-gray-200 p-4">
                                            <>
                                                {districtUsers.length > 0 && (
                                                    <div className="mb-3">
                                                        <p className="mb-2 text-xs font-medium tracking-wide text-gray-500 uppercase">
                                                            Аудан орындаушысы
                                                        </p>
                                                        <div className="space-y-2">
                                                            {districtUsers.map(
                                                                (user) => (
                                                                    <div
                                                                        key={
                                                                            user.id
                                                                        }
                                                                        className="flex items-center space-x-2"
                                                                    >
                                                                        <Checkbox
                                                                            id={`user-${user.id}`}
                                                                            checked={data.executor_ids.includes(
                                                                                user.id.toString(),
                                                                            )}
                                                                            onCheckedChange={(
                                                                                checked,
                                                                            ) =>
                                                                                handleExecutorChange(
                                                                                    user.id.toString(),
                                                                                    checked as boolean,
                                                                                )
                                                                            }
                                                                            disabled={lockedIspolnitelIds.includes(
                                                                                user.id.toString(),
                                                                            )}
                                                                            className="border-gray-200 data-[state=checked]:border-[#c8a44e] data-[state=checked]:bg-[#c8a44e]"
                                                                        />
                                                                        <Label
                                                                            htmlFor={`user-${user.id}`}
                                                                            className={`font-normal ${lockedIspolnitelIds.includes(user.id.toString()) ? 'cursor-not-allowed' : 'cursor-pointer'}`}
                                                                        >
                                                                            <span>
                                                                                {
                                                                                    user.full_name
                                                                                }
                                                                            </span>
                                                                            {lockedIspolnitelIds.includes(
                                                                                user.id.toString(),
                                                                            ) && (
                                                                                <span className="ml-1 text-xs text-amber-600">
                                                                                    (авто)
                                                                                </span>
                                                                            )}
                                                                            {user.position && (
                                                                                <span className="text-gray-400">
                                                                                    {' '}
                                                                                    —{' '}
                                                                                    {
                                                                                        user.position
                                                                                    }
                                                                                </span>
                                                                            )}
                                                                        </Label>
                                                                    </div>
                                                                ),
                                                            )}
                                                        </div>
                                                    </div>
                                                )}
                                                {oblastUsers.length > 0 && (
                                                    <div
                                                        className={
                                                            districtUsers.length >
                                                            0
                                                                ? 'border-t border-gray-200 pt-3'
                                                                : ''
                                                        }
                                                    >
                                                        <p className="mb-2 text-xs font-medium tracking-wide text-gray-500 uppercase">
                                                            Басқармалар
                                                        </p>
                                                        <div className="space-y-2">
                                                            {oblastUsers.map(
                                                                (user) => (
                                                                    <div
                                                                        key={
                                                                            user.id
                                                                        }
                                                                        className="flex items-center space-x-2"
                                                                    >
                                                                        <Checkbox
                                                                            id={`user-${user.id}`}
                                                                            checked={data.executor_ids.includes(
                                                                                user.id.toString(),
                                                                            )}
                                                                            onCheckedChange={(
                                                                                checked,
                                                                            ) =>
                                                                                handleExecutorChange(
                                                                                    user.id.toString(),
                                                                                    checked as boolean,
                                                                                )
                                                                            }
                                                                            className="border-gray-200 data-[state=checked]:border-[#c8a44e] data-[state=checked]:bg-[#c8a44e]"
                                                                        />
                                                                        <Label
                                                                            htmlFor={`user-${user.id}`}
                                                                            className="cursor-pointer font-normal"
                                                                        >
                                                                            <span>
                                                                                {
                                                                                    user.full_name
                                                                                }
                                                                            </span>
                                                                            {user.position && (
                                                                                <span className="text-gray-400">
                                                                                    {' '}
                                                                                    —{' '}
                                                                                    {
                                                                                        user.position
                                                                                    }
                                                                                </span>
                                                                            )}
                                                                        </Label>
                                                                    </div>
                                                                ),
                                                            )}
                                                        </div>
                                                    </div>
                                                )}
                                                {additionalUsers.length > 0 && (
                                                    <div
                                                        className={
                                                            districtUsers.length >
                                                                0 ||
                                                            oblastUsers.length >
                                                                0
                                                                ? 'border-t border-gray-200 pt-3'
                                                                : ''
                                                        }
                                                    >
                                                        <p className="mb-2 text-xs font-medium tracking-wide text-gray-500 uppercase">
                                                            Қосымша инстанциялар
                                                        </p>
                                                        <div className="space-y-2">
                                                            {additionalUsers.map(
                                                                (user) => (
                                                                    <div
                                                                        key={
                                                                            user.id
                                                                        }
                                                                        className="flex items-center space-x-2"
                                                                    >
                                                                        <Checkbox
                                                                            id={`user-${user.id}`}
                                                                            checked={data.executor_ids.includes(
                                                                                user.id.toString(),
                                                                            )}
                                                                            onCheckedChange={(
                                                                                checked,
                                                                            ) =>
                                                                                handleExecutorChange(
                                                                                    user.id.toString(),
                                                                                    checked as boolean,
                                                                                )
                                                                            }
                                                                            className="border-gray-200 data-[state=checked]:border-[#c8a44e] data-[state=checked]:bg-[#c8a44e]"
                                                                        />
                                                                        <Label
                                                                            htmlFor={`user-${user.id}`}
                                                                            className="cursor-pointer font-normal"
                                                                        >
                                                                            <span>
                                                                                {
                                                                                    user.full_name
                                                                                }
                                                                            </span>
                                                                            {user.position && (
                                                                                <span className="text-gray-400">
                                                                                    {' '}
                                                                                    —{' '}
                                                                                    {
                                                                                        user.position
                                                                                    }
                                                                                </span>
                                                                            )}
                                                                        </Label>
                                                                    </div>
                                                                ),
                                                            )}
                                                        </div>
                                                    </div>
                                                )}
                                            </>
                                        </div>
                                        {errors.executor_ids && (
                                            <span className="text-sm text-red-500">
                                                {errors.executor_ids}
                                            </span>
                                        )}
                                    </div>
                                </OptionalProjectSection>

                                {/* Мерзімдер */}
                                <OptionalProjectSection
                                    planned={isPlanned}
                                    title="Іске асыру мерзімі"
                                    hasError={Boolean(
                                        errors.start_date || errors.end_date,
                                    )}
                                >
                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="flex flex-col gap-2">
                                            <Label
                                                htmlFor="start_date"
                                                className="font-normal text-gray-500"
                                            >
                                                Басталу жылы
                                            </Label>
                                            <Input
                                                id="start_date"
                                                type="number"
                                                min="1990"
                                                max="2100"
                                                value={
                                                    data.start_date
                                                        ? data.start_date.split(
                                                              '-',
                                                          )[0]
                                                        : ''
                                                }
                                                onChange={(e) =>
                                                    setData(
                                                        'start_date',
                                                        e.target.value
                                                            ? `${e.target.value}-01-01`
                                                            : '',
                                                    )
                                                }
                                                placeholder="Мысалы: 2024"
                                                className="h-10 border-gray-200 bg-transparent shadow-none focus:border-[#0f1b3d] focus-visible:ring-0"
                                            />
                                            {errors.start_date && (
                                                <span className="text-sm text-red-500">
                                                    {errors.start_date}
                                                </span>
                                            )}
                                        </div>

                                        <div className="flex flex-col gap-2">
                                            <Label
                                                htmlFor="end_date"
                                                className="font-normal text-gray-500"
                                            >
                                                Аяқталу жылы
                                            </Label>
                                            <Input
                                                id="end_date"
                                                type="number"
                                                min="1990"
                                                max="2100"
                                                value={
                                                    data.end_date
                                                        ? data.end_date.split(
                                                              '-',
                                                          )[0]
                                                        : ''
                                                }
                                                onChange={(e) =>
                                                    setData(
                                                        'end_date',
                                                        e.target.value
                                                            ? `${e.target.value}-12-31`
                                                            : '',
                                                    )
                                                }
                                                placeholder="Мысалы: 2025"
                                                className="h-10 border-gray-200 bg-transparent shadow-none focus:border-[#0f1b3d] focus-visible:ring-0"
                                            />
                                            {errors.end_date && (
                                                <span className="text-sm text-red-500">
                                                    {errors.end_date}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </OptionalProjectSection>

                                {/* Галерея */}
                                <div className="rounded-lg border border-gray-100 bg-gray-50 p-4">
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-2">
                                            <ImageIcon className="h-5 w-5 text-gray-400" />
                                            <h4 className="font-medium text-[#0f1b3d]">
                                                Галерея
                                            </h4>
                                        </div>
                                        <Link
                                            href={`/investment-projects/${project.id}/gallery`}
                                            className="flex items-center gap-1 text-sm text-[#0f1b3d] hover:text-[#c8a44e]"
                                        >
                                            Басқару
                                            <ExternalLink className="h-3 w-3" />
                                        </Link>
                                    </div>
                                    {project.photos_count &&
                                    project.photos_count > 0 ? (
                                        <p className="mt-2 text-sm text-gray-600">
                                            Жүктелген фотосуреттер:{' '}
                                            {project.photos_count}
                                        </p>
                                    ) : (
                                        <p className="mt-2 text-sm text-gray-400">
                                            Фотосуреттер жоқ
                                        </p>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Navigation Buttons */}
                    <div className="mt-6 flex items-center justify-between">
                        <div>
                            {currentStep > 1 ? (
                                <button
                                    type="button"
                                    onClick={prevStep}
                                    className="flex items-center gap-2 text-sm text-[#0f1b3d] hover:text-[#c8a44e]"
                                >
                                    <ArrowLeft className="h-4 w-4" />
                                    Артқа
                                </button>
                            ) : (
                                <Link
                                    href={
                                        returnUrl ||
                                        investmentProjects.index.url()
                                    }
                                    className="flex items-center gap-2 text-sm text-[#0f1b3d] hover:text-[#c8a44e]"
                                >
                                    <ArrowLeft className="h-4 w-4" />
                                    Болдырмау
                                </Link>
                            )}
                        </div>

                        <div>
                            {currentStep < 3 ? (
                                <Button
                                    type="button"
                                    onClick={nextStep}
                                    className="bg-[#0f1b3d] text-white shadow-none hover:bg-[#1a2a4d]"
                                >
                                    Келесі қадам
                                    <ArrowRight className="ml-2 h-4 w-4" />
                                </Button>
                            ) : (
                                <Button
                                    type="submit"
                                    disabled={processing}
                                    className="bg-[#c8a44e] text-white shadow-none hover:bg-[#b8943e]"
                                >
                                    Сақтау
                                </Button>
                            )}
                        </div>
                    </div>
                </form>
            </PageContainer>
        </AppLayout>
    );
}
