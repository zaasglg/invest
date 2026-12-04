import { Link, router, useForm } from '@inertiajs/react';
import {
    Building2,
    Download,
    FileText,
    KeyRound,
    Save,
    Upload,
    UserRound,
    X,
} from 'lucide-react';
import type { ChangeEvent, FormEvent } from 'react';
import InvestorCountrySelect from '@/components/investment-projects/investor-country-select';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

interface CompanyDocument {
    id: number;
    name: string;
    type: string | null;
    size: number | null;
    created_at: string;
}

function formatFileSize(bytes: number): string {
    if (bytes < 1024) {
        return `${bytes} Б`;
    }

    if (bytes < 1024 * 1024) {
        return `${(bytes / 1024).toFixed(1)} КБ`;
    }

    return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
}

export interface CompanyFormValue {
    id?: number;
    legal_form?: string;
    name?: string;
    investor_country_code?: string | null;
    bin?: string | null;
    registration_date?: string | null;
    registration_location?: string | null;
    region?: { id: number; name: string } | null;
    activity_type?: string | null;
    director_full_name?: string | null;
    contact_person?: string | null;
    phone?: string | null;
    email?: string | null;
    website?: string | null;
    legal_address?: string | null;
    actual_address?: string | null;
    licenses_and_regulatory_documents?: string | null;
    documents?: CompanyDocument[];
    status?: string;
    notes?: string | null;
    investor?: {
        id: number;
        full_name: string;
        email: string;
        phone?: string | null;
    } | null;
}

interface Props {
    company?: CompanyFormValue;
    legalForms: Record<string, string>;
    statuses: Record<string, string>;
    submitUrl: string;
    method: 'post' | 'put';
    submitLabel: string;
}

export default function CompanyForm({
    company,
    legalForms,
    statuses,
    submitUrl,
    method,
    submitLabel,
}: Props) {
    const { data, setData, post, processing, errors, clearErrors, transform } =
        useForm({
            legal_form: company?.legal_form || 'too',
            name: company?.name || '',
            investor_country_code: company?.investor_country_code || '',
            bin: company?.bin || '',
            registration_date: company?.registration_date
                ? company.registration_date.slice(0, 10)
                : '',
            registration_location:
                company?.registration_location === undefined
                    ? company?.region?.name || ''
                    : company.registration_location || '',
            activity_type: company?.activity_type || '',
            director_full_name: company?.director_full_name || '',
            contact_person: company?.contact_person || '',
            phone: company?.phone || '',
            email: company?.email || '',
            website: company?.website || '',
            legal_address: company?.legal_address || '',
            actual_address: company?.actual_address || '',
            licenses_and_regulatory_documents:
                company?.licenses_and_regulatory_documents || '',
            documents: [] as File[],
            status: company?.status || 'active',
            notes: company?.notes || '',
            create_investor: Boolean(company?.investor),
            investor_full_name: company?.investor?.full_name || '',
            investor_email: company?.investor?.email || '',
            investor_password: '',
            investor_password_confirmation: '',
        });

    const toggleInvestorAccount = (enabled: boolean) => {
        if (company?.investor) {
            return;
        }

        setData((values) => ({
            ...values,
            create_investor: enabled,
            ...(enabled
                ? {}
                : {
                      investor_full_name: '',
                      investor_email: '',
                      investor_password: '',
                      investor_password_confirmation: '',
                  }),
        }));
        clearErrors(
            'create_investor',
            'investor_full_name',
            'investor_email',
            'investor_password',
            'investor_password_confirmation',
        );
    };

    const submit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();

        if (method === 'put') {
            transform((values) => ({ ...values, _method: 'put' }));
        }

        post(submitUrl, { forceFormData: true });
    };

    const addDocuments = (event: ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(event.target.files || []);

        if (files.length > 0) {
            setData('documents', [...data.documents, ...files].slice(0, 10));
        }

        event.target.value = '';
    };

    const removeDocument = (index: number) => {
        setData(
            'documents',
            data.documents.filter(
                (_, documentIndex) => documentIndex !== index,
            ),
        );
    };

    const deleteExistingDocument = (documentId: number) => {
        if (
            !company?.id ||
            !window.confirm('Бұл құжатты жоюды растайсыз ба?')
        ) {
            return;
        }

        router.delete(`/companies/${company.id}/documents/${documentId}`, {
            preserveScroll: true,
        });
    };

    const fieldError = (field: keyof typeof errors) =>
        errors[field] ? (
            <p className="text-sm text-red-600">{errors[field]}</p>
        ) : null;

    const documentsError =
        errors.documents ||
        Object.entries(errors).find(([field]) =>
            field.startsWith('documents.'),
        )?.[1];

    return (
        <form onSubmit={submit} className="space-y-6">
            <section className="rounded-xl border border-gray-200 bg-white p-6">
                <div className="mb-5 flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#0f1b3d]/5">
                        <Building2 className="h-5 w-5 text-[#0f1b3d]" />
                    </div>
                    <div>
                        <h2 className="font-semibold text-[#0f1b3d]">
                            Заңды реквизиттер
                        </h2>
                        <p className="text-sm text-gray-500">
                            Жұлдызшамен белгіленген мәліметтер міндетті.
                        </p>
                    </div>
                </div>

                <div className="grid gap-5 md:grid-cols-2">
                    <div className="space-y-2">
                        <Label htmlFor="legal_form">
                            Ұйымдық-құқықтық нысаны *
                        </Label>
                        <select
                            id="legal_form"
                            value={data.legal_form}
                            onChange={(event) =>
                                setData('legal_form', event.target.value)
                            }
                            className="h-10 w-full rounded-md border border-gray-200 bg-white px-3 text-sm"
                        >
                            {Object.entries(legalForms).map(
                                ([value, label]) => (
                                    <option key={value} value={value}>
                                        {label}
                                    </option>
                                ),
                            )}
                        </select>
                        {fieldError('legal_form')}
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="name">Ресми атауы *</Label>
                        <Input
                            id="name"
                            value={data.name}
                            onChange={(event) =>
                                setData('name', event.target.value)
                            }
                            placeholder="Мысалы: Turkistan Green Energy"
                            autoFocus
                        />
                        <p className="text-xs text-gray-400">
                            ЖШС/ТОО сөзін атауға қайталап жазбаңыз.
                        </p>
                        {fieldError('name')}
                    </div>

                    <InvestorCountrySelect
                        value={data.investor_country_code}
                        onChange={(value) => {
                            setData('investor_country_code', value);
                            clearErrors('investor_country_code');
                        }}
                        error={errors.investor_country_code}
                        description="Компанияның инвестор елін таңдаңыз. Өзгеріс осы компанияға байланысты жобаларда да көрсетіледі."
                    />

                    <div className="space-y-2">
                        <Label htmlFor="bin">БСН / БИН *</Label>
                        <Input
                            id="bin"
                            value={data.bin}
                            onChange={(event) =>
                                setData(
                                    'bin',
                                    event.target.value
                                        .replace(/\D/g, '')
                                        .slice(0, 12),
                                )
                            }
                            inputMode="numeric"
                            maxLength={12}
                            placeholder="123456789012"
                        />
                        <p className="text-xs text-gray-400">
                            Дәл 12 сан және жүйеде қайталанбауы керек.
                        </p>
                        {fieldError('bin')}
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="registration_date">
                            Мемлекеттік тіркелген күні *
                        </Label>
                        <Input
                            id="registration_date"
                            type="date"
                            value={data.registration_date}
                            onChange={(event) =>
                                setData('registration_date', event.target.value)
                            }
                        />
                        {fieldError('registration_date')}
                    </div>

                    <div className="flex flex-col gap-2">
                        <Label htmlFor="registration_location">
                            Тіркелген қала/өңір{' '}
                            <span className="font-normal text-muted-foreground">
                                (міндетті емес)
                            </span>
                        </Label>
                        <Input
                            id="registration_location"
                            value={data.registration_location}
                            onChange={(event) =>
                                setData(
                                    'registration_location',
                                    event.target.value,
                                )
                            }
                            maxLength={255}
                            aria-invalid={Boolean(errors.registration_location)}
                            placeholder="Мысалы, Шанхай қаласы"
                        />
                        {fieldError('registration_location')}
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="status">Компания статусы *</Label>
                        <select
                            id="status"
                            value={data.status}
                            onChange={(event) =>
                                setData('status', event.target.value)
                            }
                            className="h-10 w-full rounded-md border border-gray-200 bg-white px-3 text-sm"
                        >
                            {Object.entries(statuses).map(([value, label]) => (
                                <option key={value} value={value}>
                                    {label}
                                </option>
                            ))}
                        </select>
                        {fieldError('status')}
                    </div>

                    <div className="space-y-2 md:col-span-2">
                        <Label htmlFor="activity_type">
                            Негізгі қызмет саласы *
                        </Label>
                        <Input
                            id="activity_type"
                            value={data.activity_type}
                            onChange={(event) =>
                                setData('activity_type', event.target.value)
                            }
                            placeholder="Мысалы: Электр энергиясын өндіру"
                        />
                        {fieldError('activity_type')}
                    </div>
                </div>
            </section>

            <section className="rounded-xl border border-amber-200 bg-amber-50/40 p-6">
                <div className="mb-5 flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-100">
                        <UserRound className="h-5 w-5 text-amber-800" />
                    </div>
                    <div>
                        <h2 className="font-semibold text-[#0f1b3d]">
                            Инвестор аккаунты
                        </h2>
                        <p className="text-sm text-gray-500">
                            {company?.investor
                                ? 'Осы аккаунт компанияның барлық жобасын автоматты көреді. Аккаунт мәліметтерін төменде өзгерте аласыз.'
                                : 'Аккаунт ашу міндетті емес. Оны қазір немесе кейін компанияны өңдеу кезінде қосуға болады. Аккаунт компанияның барлық жобасын автоматты көреді.'}
                        </p>
                    </div>
                </div>

                {!company?.investor && (
                    <div className="mb-5 space-y-2">
                        <div className="flex items-center gap-3">
                            <Checkbox
                                id="create_investor"
                                checked={data.create_investor}
                                onCheckedChange={(checked) =>
                                    toggleInvestorAccount(checked === true)
                                }
                            />
                            <Label htmlFor="create_investor">
                                Инвестор аккаунтын қазір қосу
                            </Label>
                        </div>
                        {fieldError('create_investor')}
                    </div>
                )}

                {(company?.investor || data.create_investor) && (
                    <div className="grid gap-5 md:grid-cols-2">
                        <div className="space-y-2">
                            <Label htmlFor="investor_full_name">
                                Инвестор өкілінің аты-жөні *
                            </Label>
                            <Input
                                id="investor_full_name"
                                value={data.investor_full_name}
                                onChange={(event) =>
                                    setData(
                                        'investor_full_name',
                                        event.target.value,
                                    )
                                }
                                autoComplete="name"
                            />
                            {fieldError('investor_full_name')}
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="investor_email">
                                Жүйеге кіру email-ы *
                            </Label>
                            <Input
                                id="investor_email"
                                type="email"
                                value={data.investor_email}
                                onChange={(event) =>
                                    setData(
                                        'investor_email',
                                        event.target.value,
                                    )
                                }
                                autoComplete="username"
                                placeholder="investor@company.kz"
                            />
                            {fieldError('investor_email')}
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="investor_password">
                                <KeyRound className="mr-1 inline h-4 w-4" />
                                Құпия сөз {company?.investor ? '' : '*'}
                            </Label>
                            <Input
                                id="investor_password"
                                type="password"
                                value={data.investor_password}
                                onChange={(event) =>
                                    setData(
                                        'investor_password',
                                        event.target.value,
                                    )
                                }
                                autoComplete="new-password"
                            />
                            {company?.investor && (
                                <p className="text-xs text-gray-500">
                                    Өзгертпесеңіз бос қалдырыңыз.
                                </p>
                            )}
                            {fieldError('investor_password')}
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="investor_password_confirmation">
                                Құпия сөзді растау{' '}
                                {company?.investor ? '' : '*'}
                            </Label>
                            <Input
                                id="investor_password_confirmation"
                                type="password"
                                value={data.investor_password_confirmation}
                                onChange={(event) =>
                                    setData(
                                        'investor_password_confirmation',
                                        event.target.value,
                                    )
                                }
                                autoComplete="new-password"
                            />
                        </div>
                    </div>
                )}
            </section>

            <section className="rounded-xl border border-gray-200 bg-white p-6">
                <div className="mb-5 flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#0f1b3d]/5">
                        <FileText className="h-5 w-5 text-[#0f1b3d]" />
                    </div>
                    <div>
                        <h2 className="font-semibold text-[#0f1b3d]">
                            Лицензии и нормативные документы
                        </h2>
                        <p className="text-sm text-gray-500">
                            Лицензиялар мен нормативтік құжаттардың деректерін
                            енгізіңіз.
                        </p>
                    </div>
                </div>
                <div className="space-y-2">
                    <Label htmlFor="licenses_and_regulatory_documents">
                        Құжаттар туралы мәлімет
                    </Label>
                    <Textarea
                        id="licenses_and_regulatory_documents"
                        value={data.licenses_and_regulatory_documents}
                        onChange={(event) =>
                            setData(
                                'licenses_and_regulatory_documents',
                                event.target.value,
                            )
                        }
                        placeholder="Лицензиялардың нөмірі, берілген күні және нормативтік құжаттар туралы мәлімет"
                        rows={5}
                    />
                    {fieldError('licenses_and_regulatory_documents')}
                </div>

                <div className="mt-5 space-y-3 border-t border-gray-100 pt-5">
                    <div>
                        <Label>Құжаттарды жүктеу</Label>
                        <p className="mt-1 text-xs text-gray-500">
                            Бір ретте 10 файлға дейін, әр файл 10 МБ-тан аспауы
                            керек.
                        </p>
                    </div>

                    {(company?.documents?.length || 0) > 0 && (
                        <div className="space-y-2">
                            <p className="text-sm font-medium text-gray-700">
                                Бұрын жүктелген құжаттар
                            </p>
                            {company?.documents?.map((document) => (
                                <div
                                    key={document.id}
                                    className="flex items-center gap-3 rounded-lg border border-gray-200 bg-gray-50 p-3"
                                >
                                    <FileText className="h-5 w-5 shrink-0 text-[#b18b35]" />
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-sm font-medium text-[#0f1b3d]">
                                            {document.name}
                                        </p>
                                        <p className="text-xs text-gray-500">
                                            {(
                                                document.type || 'file'
                                            ).toUpperCase()}
                                            {document.size
                                                ? ` · ${formatFileSize(document.size)}`
                                                : ''}
                                        </p>
                                    </div>
                                    <a
                                        href={`/companies/${company?.id}/documents/${document.id}/download`}
                                        className="rounded-md p-2 text-gray-500 hover:bg-white hover:text-blue-600"
                                        title="Жүктеп алу"
                                    >
                                        <Download className="h-4 w-4" />
                                    </a>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            deleteExistingDocument(document.id)
                                        }
                                        className="rounded-md p-2 text-gray-500 hover:bg-white hover:text-red-600"
                                        title="Жою"
                                    >
                                        <X className="h-4 w-4" />
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}

                    {data.documents.length > 0 && (
                        <div className="space-y-2">
                            <p className="text-sm font-medium text-gray-700">
                                Жаңа құжаттар
                            </p>
                            {data.documents.map((document, index) => (
                                <div
                                    key={`${document.name}-${document.lastModified}-${index}`}
                                    className="flex items-center gap-3 rounded-lg border border-amber-200 bg-amber-50/50 p-3"
                                >
                                    <FileText className="h-5 w-5 shrink-0 text-amber-700" />
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-sm font-medium text-[#0f1b3d]">
                                            {document.name}
                                        </p>
                                        <p className="text-xs text-gray-500">
                                            {formatFileSize(document.size)}
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => removeDocument(index)}
                                        className="rounded-md p-2 text-gray-500 hover:bg-white hover:text-red-600"
                                        title="Тізімнен алып тастау"
                                    >
                                        <X className="h-4 w-4" />
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}

                    <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-gray-300 px-4 py-5 text-sm font-medium text-gray-600 transition hover:border-[#c8a44e] hover:bg-amber-50/40 hover:text-[#8a6a25]">
                        <Upload className="h-5 w-5" />
                        Файлдарды таңдау
                        <input
                            type="file"
                            multiple
                            accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip,.rar,.jpg,.jpeg,.png,.gif"
                            onChange={addDocuments}
                            className="hidden"
                        />
                    </label>
                    <p className="text-xs text-gray-400">
                        PDF, Word, Excel, PowerPoint, TXT, CSV, ZIP, RAR және
                        суреттер.
                    </p>
                    {documentsError && (
                        <p className="text-sm text-red-600">{documentsError}</p>
                    )}
                </div>
            </section>

            <section className="rounded-xl border border-gray-200 bg-white p-6">
                <div className="mb-5">
                    <h2 className="font-semibold text-[#0f1b3d]">
                        Басшылық және байланыс
                    </h2>
                    <p className="text-sm text-gray-500">
                        Компаниямен жұмыс істеуге арналған жауапты байланыстар.
                    </p>
                </div>
                <div className="grid gap-5 md:grid-cols-2">
                    <div className="space-y-2">
                        <Label htmlFor="director_full_name">
                            Бірінші басшының аты-жөні *
                        </Label>
                        <Input
                            id="director_full_name"
                            value={data.director_full_name}
                            onChange={(event) =>
                                setData(
                                    'director_full_name',
                                    event.target.value,
                                )
                            }
                        />
                        {fieldError('director_full_name')}
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="contact_person">Байланыс тұлғасы</Label>
                        <Input
                            id="contact_person"
                            value={data.contact_person}
                            onChange={(event) =>
                                setData('contact_person', event.target.value)
                            }
                        />
                        {fieldError('contact_person')}
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="phone">Телефон *</Label>
                        <Input
                            id="phone"
                            value={data.phone}
                            onChange={(event) =>
                                setData('phone', event.target.value)
                            }
                            placeholder="+7 700 000 00 00"
                        />
                        {fieldError('phone')}
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="email">Email</Label>
                        <Input
                            id="email"
                            type="email"
                            value={data.email}
                            onChange={(event) =>
                                setData('email', event.target.value)
                            }
                            placeholder="info@company.kz"
                        />
                        {fieldError('email')}
                    </div>
                    <div className="space-y-2 md:col-span-2">
                        <Label htmlFor="website">Веб-сайт</Label>
                        <Input
                            id="website"
                            type="url"
                            value={data.website}
                            onChange={(event) =>
                                setData('website', event.target.value)
                            }
                            placeholder="https://company.kz"
                        />
                        {fieldError('website')}
                    </div>
                </div>
            </section>

            <section className="rounded-xl border border-gray-200 bg-white p-6">
                <div className="mb-5">
                    <h2 className="font-semibold text-[#0f1b3d]">
                        Мекенжай және қосымша ақпарат
                    </h2>
                </div>
                <div className="grid gap-5 md:grid-cols-2">
                    <div className="space-y-2">
                        <Label htmlFor="legal_address">Заңды мекенжайы *</Label>
                        <Textarea
                            id="legal_address"
                            value={data.legal_address}
                            onChange={(event) =>
                                setData('legal_address', event.target.value)
                            }
                            rows={3}
                        />
                        {fieldError('legal_address')}
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="actual_address">Нақты мекенжайы</Label>
                        <Textarea
                            id="actual_address"
                            value={data.actual_address}
                            onChange={(event) =>
                                setData('actual_address', event.target.value)
                            }
                            placeholder="Заңды мекенжайдан өзгеше болса"
                            rows={3}
                        />
                        {fieldError('actual_address')}
                    </div>
                    <div className="space-y-2 md:col-span-2">
                        <Label htmlFor="notes">Ескертпе</Label>
                        <Textarea
                            id="notes"
                            value={data.notes}
                            onChange={(event) =>
                                setData('notes', event.target.value)
                            }
                            rows={4}
                        />
                        {fieldError('notes')}
                    </div>
                </div>
            </section>

            <div className="flex flex-wrap items-center gap-3">
                <Button
                    type="submit"
                    disabled={processing}
                    className="bg-[#c8a44e] text-white hover:bg-[#b8943e]"
                >
                    <Save className="mr-2 h-4 w-4" />
                    {processing ? 'Сақталуда...' : submitLabel}
                </Button>
                <Button asChild type="button" variant="outline">
                    <Link href="/companies">Болдырмау</Link>
                </Button>
            </div>
        </form>
    );
}
