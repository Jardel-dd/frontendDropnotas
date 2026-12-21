'use client';
import 'primeicons/primeicons.css';
import { useCallback } from 'react';
import api from '@/app/services/api';
import '@/app/styles/styledGlobal.css';
import { IconReal } from '@/app/utils/icons/icons';
import Input from '@/app/shared/include/input/input-all';
import { CompanyEntity } from '@/app/entity/CompanyEntity';
import { PessoaEntity } from '@/app/entity/PessoaEntity';
import { ServiceEntity } from '@/app/entity/ServiceEntity';
import Dropdown from '@/app/shared/include/dropdown/dropdown';
import type { ContratoFieldsProps } from '../types/contratos';
import { FormaPagamentoEntity } from '@/app/entity/FormaPagamento';
import CustomMultiSelect from '@/app/shared/include/multSelect/Input';
import MobileSearchPicker from '@/app/shared/mobile/MobileSearchPicker';
import CustomInputNumber from '@/app/shared/include/inputReal/inputReal';
import { OptionsPeriodicidade } from '@/app/shared/optionsDropDown/options';
import { CategoryContratosEntity } from '@/app/entity/CategoryContratEntity';
import ServicoDropdownField from '@/app/(main)/cadastro/servicos/dropdown/servico';
import EmpresaDropdownField from '@/app/(main)/configuracoes/empresas/dropDown/empresa';
import { useIsDesktop, useIsMobile } from '@/app/components/responsiveCelular/responsive';
import FormaPagamentoDropdownField from '@/app/(main)/cadastro/formaPagamento/dropDown/formaPagamento';
import { fetchFilteredEmpresa, listTheEmpresa } from '../../configuracoes/empresas/controller/controller';
import CategoriaContratoDropdownField from '@/app/(main)/cadastro/categoriaContratos/dropDown/categoriaContratos';
export type { ContratoFieldsProps, ContratoFormProps, ContratoFormRef, FormContratoCreatedProps } from '../types/contratos';
import { fetchFilteredCategoriaContrato, listTheCategoriaContrato } from '../../cadastro/categoriaContratos/controller/controller';
import { fetchFilteredFormaPagamento, fetchFormaPagamentoMobilePage, listTheFormaPagamento } from '../../cadastro/formaPagamento/controller/controller';

const buildMobilePickerPageResult = <T,>(data: any) => {
    const items = Array.isArray(data?.content) ? (data.content as T[]) : Array.isArray(data) ? (data as T[]) : [];
    const currentPage = Number(data?.number ?? data?.pageable?.pageNumber ?? 0);
    const totalPages = Number(data?.totalPages ?? 0);
    const hasMoreFromLastFlag = typeof data?.last === 'boolean' ? !data.last : null;
    const hasMoreFromTotalPages = totalPages > currentPage + 1;

    return {
        items,
        hasMore: hasMoreFromLastFlag ?? hasMoreFromTotalPages
    };
};

export function ContratoInformacoesFields({
    contrato,
    errors,
    onChange,
    onDropdownChange,
    onNumberChange,
    onValidateDescricao
}: Pick<
    ContratoFieldsProps,
    'contrato' | 'errors' | 'onChange' | 'onDropdownChange' | 'onNumberChange' | 'onValidateDescricao'
>) {
    return (
        <div className="grid formgrid">
            <div className="col-12 lg:col-9">
                <Input
                    id="descricao"
                    value={contrato.descricao || ''}
                    onChange={onChange}
                    hasError={!!errors.descricao}
                    errorMessage={errors.descricao}
                    label="Contrato"
                    onBlur={onValidateDescricao}
                    autoFocus
                    topLabel="Descrição:"
                    showTopLabel
                    required
                />
            </div>
            <div className="col-12 lg:col-3">
                <CustomInputNumber
                    id="valor_servico"
                    value={contrato.valor_servico || 0}
                    onChange={onNumberChange}
                    label="Valor Serviço"
                    useRightButton
                    outlined
                    hasError={!!errors.valor_servico}
                    errorMessage={errors.valor_servico}
                    iconLeft={<IconReal isDarkMode={false} />}
                    topLabel="Valor Serviço:"
                    showTopLabel
                    required
                />
            </div>
            <div className="col-12 lg:col-4">
                <Dropdown
                    id="periodicidade"
                    value={contrato.periodicidade ?? ''}
                    options={OptionsPeriodicidade}
                    onChange={onDropdownChange}
                    label="Selecione a Periodicidade"
                    hasError={!!errors.periodicidade}
                    errorMessage={errors.periodicidade}
                    topLabel="Periodicidade:"
                    showTopLabel
                    required
                />
            </div>
        </div>
    );
}

export function ContratoRelacionamentosFields({
    contrato,
    errors,
    selectedPessoa,
    pessoaOptions,
    selectedCompany,
    selectedService,
    selectedCategoriaContrato,
    selectedFormaPagamento,
    reloadKeyPessoa,
    reloadKeyEmpresa,
    reloadKeyServico,
    reloadKeyCategoriaContrato,
    reloadKeyFormaPagamento,
    onCompanyChange,
    onServiceChange,
    onCategoriaContratoChange,
    onFormaPagamentoChange,
    onPessoaChange,
    onAddEmpresa,
    onEditEmpresa,
    onAddServico,
    onEditServico,
    onAddCategoriaContrato,
    onEditCategoriaContrato,
    onAddFormaPagamento,
    onEditFormaPagamento,
    onAddPessoa,
    onEditPessoa
}: Pick<
    ContratoFieldsProps,
    | 'contrato'
    | 'errors'
    | 'selectedPessoa'
    | 'pessoaOptions'
    | 'selectedCompany'
    | 'selectedService'
    | 'selectedCategoriaContrato'
    | 'selectedFormaPagamento'
    | 'reloadKeyPessoa'
    | 'reloadKeyEmpresa'
    | 'reloadKeyServico'
    | 'reloadKeyCategoriaContrato'
    | 'reloadKeyFormaPagamento'
    | 'onCompanyChange'
    | 'onServiceChange'
    | 'onCategoriaContratoChange'
    | 'onFormaPagamentoChange'
    | 'onPessoaChange'
    | 'onAddEmpresa'
    | 'onEditEmpresa'
    | 'onAddServico'
    | 'onEditServico'
    | 'onAddCategoriaContrato'
    | 'onEditCategoriaContrato'
    | 'onAddFormaPagamento'
    | 'onEditFormaPagamento'
    | 'onAddPessoa'
    | 'onEditPessoa'
>) {
    const isMobile = useIsMobile();
    const isDesktop = useIsDesktop();
    const empresaId = selectedCompany?.id ?? contrato.id_empresa ?? null;
    const getApiCollection = <T,>(data: any): T[] =>
        Array.isArray(data?.content) ? data.content as T[] : Array.isArray(data) ? data as T[] : [];
    const fetchPessoasDaEmpresa = useCallback(async () => {
        if (!empresaId) return [];

        const response = await api.get('/pessoa', { params: { id_empresa: empresaId } });
        return getApiCollection<PessoaEntity>(response.data);
    }, [empresaId]);
    const fetchPessoasDaEmpresaFiltradas = useCallback(async (termo: string) => {
        if (!empresaId) return [];

        const response = await api.get('/pessoa', {
            params: { id_empresa: empresaId, termo: termo || undefined }
        });
        return getApiCollection<PessoaEntity>(response.data);
    }, [empresaId]);
    const fetchServicosDaEmpresa = useCallback(async () => {
        if (!empresaId) return [];

        const response = await api.get('/servico', { params: { id_empresa: empresaId } });
        return getApiCollection<ServiceEntity>(response.data);
    }, [empresaId]);
    const fetchServicosDaEmpresaFiltrados = useCallback(async (termo: string) => {
        if (!empresaId) return [];

        const response = await api.get('/servico', {
            params: { id_empresa: empresaId, termo: termo || undefined }
        });
        return getApiCollection<ServiceEntity>(response.data);
    }, [empresaId]);
    const fetchCompanyMobilePage = useCallback(async ({ searchTerm: termo, page, size }: { searchTerm: string; page: number; size: number }) => {
        const response = await api.get('/empresa', {
            params: {
                page,
                size,
                termo: termo || undefined
            }
        });

        return buildMobilePickerPageResult<CompanyEntity>(response.data);
    }, []);
    const fetchCategoriaContratoMobilePage = useCallback(async ({ searchTerm: termo, page, size }: { searchTerm: string; page: number; size: number }) => {
        const response = await api.get('/categoria-contrato', {
            params: {
                page,
                size,
                termo: termo || undefined
            }
        });

        return buildMobilePickerPageResult<CategoryContratosEntity>(response.data);
    }, []);
    const fetchServicoDaEmpresaMobilePage = useCallback(async ({ searchTerm: termo, page, size }: { searchTerm: string; page: number; size: number }) => {
        if (!empresaId) {
            return { items: [], hasMore: false };
        }

        const response = await api.get('/servico', {
            params: {
                id_empresa: empresaId,
                page,
                size,
                termo: termo || undefined
            }
        });

        return buildMobilePickerPageResult<ServiceEntity>(response.data);
    }, [empresaId]);

    return (
        <div className="grid formgrid">
            {isDesktop && (
                <>
                    <div className="col-12 lg:col-4">
                        <EmpresaDropdownField
                            selectedEmpresa={selectedCompany}
                            selectedEmpresaId={contrato.id_empresa ?? null}
                            onEmpresaChange={onCompanyChange}
                            reloadKey={reloadKeyEmpresa}
                            hasError={!!errors.selectedCompany}
                            errorMessage={errors.selectedCompany}
                            showAddButton
                            onAddClick={onAddEmpresa}
                            onEditClick={onEditEmpresa}
                            autoSelectSingle
                            required
                        />
                    </div>
                    <div className="col-12 lg:col-4">
                        <ServicoDropdownField
                            selectedService={selectedService}
                            selectedServiceId={contrato.id_servico ?? null}
                            onServiceChange={onServiceChange}
                            reloadKey={reloadKeyServico}
                            hasError={!!errors.selectedService}
                            errorMessage={errors.selectedService}
                            showAddButton
                            onAddClick={onAddServico}
                            onEditClick={onEditServico}
                            autoSelectSingle
                            fetchAllItems={fetchServicosDaEmpresa}
                            fetchFilteredItems={fetchServicosDaEmpresaFiltrados}
                            disabled={!empresaId}
                            required
                        />
                    </div>
                    <div className="col-12 lg:col-4">
                        <CategoriaContratoDropdownField
                            selectedCategoriaContrato={selectedCategoriaContrato}
                            selectedCategoriaContratoId={contrato.id_categoria_contrato ?? null}
                            onCategoriaContratoChange={onCategoriaContratoChange}
                            reloadKey={reloadKeyCategoriaContrato}
                            hasError={!!errors.selectedCategoriaContrato}
                            errorMessage={errors.selectedCategoriaContrato}
                            showAddButton
                            onAddClick={onAddCategoriaContrato}
                            onEditClick={onEditCategoriaContrato}
                            autoSelectSingle
                            useCachedAllItems
                            required
                        />
                    </div>
                    <div className="col-12 lg:col-4">
                        <FormaPagamentoDropdownField
                            selectedFormaPagamento={selectedFormaPagamento}
                            selectedFormaPagamentoId={contrato.id_forma_pagamento ?? null}
                            onFormaPagamentoChange={onFormaPagamentoChange}
                            reloadKey={reloadKeyFormaPagamento}
                            hasError={!!errors.selectedFormadePagamento}
                            errorMessage={errors.selectedFormadePagamento}
                            showAddButton
                            onAddClick={onAddFormaPagamento}
                            onEditClick={onEditFormaPagamento}
                            autoSelectSingle={false}
                            useCachedAllItems
                            required
                        />
                    </div>
                </>
            )}
            {isMobile && (
                <>
                    <div className="col-12 lg:col-4">
                        <MobileSearchPicker<CompanyEntity>
                            selectedItem={selectedCompany}
                            onItemChange={onCompanyChange}
                            fetchAllItems={listTheEmpresa}
                            fetchFilteredItems={fetchFilteredEmpresa}
                            fetchItemsPage={fetchCompanyMobilePage}
                            optionLabel="razao_social"
                            optionValue="id"
                            topLabel="Empresa:"
                            loadMoreRows={20}
                            placeholder="Selecione a Empresa"
                            dialogTitle="Selecionar a Empresa"
                            hasError={!!errors.selectedCompany}
                            errorMessage={errors.selectedCompany}
                            onAddClick={onAddEmpresa}
                            onEditClick={onEditEmpresa}
                            autoLoadAndSelectSingle
                             required
                        />
                    </div>
                    <div className="col-12 lg:col-4">
                        <MobileSearchPicker<ServiceEntity>
                            selectedItem={selectedService}
                            onItemChange={onServiceChange}
                            fetchAllItems={fetchServicosDaEmpresa}
                            fetchFilteredItems={fetchServicosDaEmpresaFiltrados}
                            fetchItemsPage={fetchServicoDaEmpresaMobilePage}
                            optionLabel="descricao"
                            optionValue="id"
                            topLabel="Serviço:"
                            loadMoreRows={20}
                            placeholder="Selecione o Serviço"
                            dialogTitle="Selecionar o Serviço"
                            hasError={!!errors.selectedService}
                            errorMessage={errors.selectedService}
                            emptyMessage={empresaId ? 'Nenhum serviço encontrado para esta empresa.' : 'Selecione uma empresa primeiro.'}
                            onAddClick={onAddServico}
                            onEditClick={onEditServico}
                            autoLoadAndSelectSingle
                             required
                        />
                    </div>
                    <div className="col-12 lg:col-4">
                        <MobileSearchPicker<CategoryContratosEntity>
                            selectedItem={selectedCategoriaContrato}
                            onItemChange={onCategoriaContratoChange}
                            fetchAllItems={listTheCategoriaContrato}
                            fetchFilteredItems={fetchFilteredCategoriaContrato}
                            fetchItemsPage={fetchCategoriaContratoMobilePage}
                            optionLabel="descricao"
                            optionValue="id"
                            topLabel="Categoria de Contrato:"
                            loadMoreRows={20}
                            placeholder="Selecione a Categoria de Contrato"
                            dialogTitle="Selecionar a Categoria de Contrato"
                            hasError={!!errors.selectedCategoriaContrato}
                            errorMessage={errors.selectedCategoriaContrato}
                            onAddClick={onAddCategoriaContrato}
                            onEditClick={onEditCategoriaContrato}
                            autoLoadAndSelectSingle
                             required
                        />
                    </div>
                    <div className="col-12 lg:col-4">
                        <MobileSearchPicker<FormaPagamentoEntity>
                            selectedItem={selectedFormaPagamento}
                            onItemChange={onFormaPagamentoChange}
                            fetchAllItems={listTheFormaPagamento}
                            fetchFilteredItems={fetchFilteredFormaPagamento}
                            fetchItemsPage={fetchFormaPagamentoMobilePage}
                            optionLabel="descricao"
                            optionValue="id"
                            topLabel="Forma de Pagamento:"
                            loadMoreRows={20}
                            placeholder="Selecione a Forma de Pagamento"
                            dialogTitle="Selecionar a Forma de Pagamento"
                            hasError={!!errors.selectedFormadePagamento}
                            errorMessage={errors.selectedFormadePagamento}
                            onAddClick={onAddFormaPagamento}
                            onEditClick={onEditFormaPagamento}
                            autoLoadAndSelectSingle
                             required
                        />
                    </div>
                </>
            )}
            <div className="col-12 lg:col-4">
                <CustomMultiSelect
                    key={`contrato-pessoa-${empresaId ?? 'sem-empresa'}-${reloadKeyPessoa}`}
                    hasError={!!errors.selectedPessoa}
                    errorMessage={errors.selectedPessoa}
                    selectedItems={selectedPessoa}
                    onChange={(event) => onPessoaChange(event.value ?? [])}
                    id="selectedPessoa"
                    options={pessoaOptions}
                    optionLabel="razao_social"
                    dataKey="id"
                    fetchAllItems={fetchPessoasDaEmpresa}
                    fetchFilteredItems={fetchPessoasDaEmpresaFiltradas}
                    reloadAllOnShow
                    initialSelectedValues={contrato.id_clientes_contrato ?? []}
                    showAddButton
                    onAddClick={onAddPessoa}
                    onEditClick={onEditPessoa}
                    placeholder="Selecione Cliente ou Fornecedor"
                    topLabel="Cliente ou Fornecedor:"
                    showTopLabel
                    required
                    showChips={false}
                />
            </div>
        </div>
    );
}

export function ContratoFields(props: ContratoFieldsProps) {
    return (
        <div className="scrollable-container">
            <div className="custom-flex-row">
                <div className="w-full">
                    <ContratoInformacoesFields {...props} />
                    <ContratoRelacionamentosFields {...props} />
                </div>
            </div>
        </div>
    );
}
