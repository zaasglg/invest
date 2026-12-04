import { Link, usePage } from '@inertiajs/react';

import CompanySelect from '@/components/companies/company-select';
import type { CompanyOption } from '@/components/companies/company-select';
import InputError from '@/components/input-error';
import InvestorCountrySelect from '@/components/investment-projects/investor-country-select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { isTurkistanInvestSubRole } from '@/lib/invest-sub-role';
import * as companiesRoutes from '@/routes/companies';
import type { SharedData } from '@/types';

interface Props {
    planned: boolean;
    companies: CompanyOption[];
    companyId: string;
    companyName: string;
    countryCode: string;
    onCompanyChange: (value: string) => void;
    onNameChange: (value: string) => void;
    onCountryChange: (value: string) => void;
    companyError?: string;
    nameError?: string;
    countryError?: string;
}

export default function ProjectCompanyFields({
    planned,
    companies,
    companyId,
    companyName,
    countryCode,
    onCompanyChange,
    onNameChange,
    onCountryChange,
    companyError,
    nameError,
    countryError,
}: Props) {
    const { auth } = usePage<SharedData>().props;
    const selectedCompany = companies.find(
        (company) => company.id.toString() === companyId,
    );
    const role = auth.user.role_model?.name;
    const canCompleteCompany =
        role === 'superadmin' ||
        role === 'moderator' ||
        (role === 'invest' &&
            isTurkistanInvestSubRole(auth.user.invest_sub_role));

    return (
        <div className="flex min-w-0 flex-col gap-4">
            {planned ? (
                <div
                    className="flex flex-col gap-2"
                    data-form-field="company_name"
                >
                    <Label
                        htmlFor="company_name"
                        className="text-xs font-medium tracking-wide text-gray-500 uppercase"
                    >
                        Компания атауы{' '}
                        <span className="font-normal text-gray-400 normal-case">
                            (міндетті емес)
                        </span>
                    </Label>
                    <Input
                        id="company_name"
                        value={companyName}
                        onChange={(event) => onNameChange(event.target.value)}
                        maxLength={255}
                        aria-invalid={Boolean(nameError || companyError)}
                        aria-describedby="planning-company-hint"
                        placeholder="Белгілі болса, компания атауын жазыңыз"
                    />
                    <p
                        id="planning-company-hint"
                        className="text-xs text-gray-500"
                    >
                        Атауы енгізілсе, компанияның бастапқы карточкасы
                        ашылады. Басқа мәртебеге өту үшін оның деректерін
                        толықтыру қажет.
                    </p>
                    <InputError message={nameError || companyError} />
                    {selectedCompany &&
                        !selectedCompany.is_profile_complete &&
                        canCompleteCompany && (
                            <Link
                                href={companiesRoutes.edit.url(
                                    selectedCompany.id,
                                )}
                                className="text-xs font-medium text-[#a9842f] hover:underline"
                            >
                                Компания деректерін толықтыру →
                            </Link>
                        )}
                </div>
            ) : (
                <CompanySelect
                    companies={companies}
                    value={companyId}
                    onValueChange={onCompanyChange}
                    error={companyError}
                />
            )}
            <InvestorCountrySelect
                value={countryCode}
                onChange={onCountryChange}
                disabled={!planned}
                error={countryError}
                description={
                    planned
                        ? 'Инвестор елін белгілі болса таңдаңыз (міндетті емес). Компания атауы белгілі болғанда ел оның карточкасына сақталады.'
                        : selectedCompany &&
                            !selectedCompany.investor_country_code &&
                            countryCode
                          ? 'Компанияның елі көрсетілмеген. Жобадағы инвестор елі сақталып, компания карточкасына қосылады.'
                          : 'Ел таңдалған компанияның деректерінен алынады. Оны компания карточкасында өзгертуге болады.'
                }
            />
        </div>
    );
}
