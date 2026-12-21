'use client';
import './styled.css';
import dayjs from 'dayjs';
import api from '@/app/services/api';
import '@/app/styles/styledGlobal.css';
import { InputText } from 'primereact/inputtext';
import LoadingScreen from '@/app/loading';
import { Dialog } from 'primereact/dialog';
import { Button } from 'primereact/button';
import { Checkbox } from 'primereact/checkbox';
import { ConfirmDialog } from 'primereact/confirmdialog';
import { ProgressBar } from 'primereact/progressbar';
import { useRouter } from 'next/navigation';
import { usePermissions } from '@/app/routes/permissoes';
import Input from '@/app/shared/include/input/input-all';
import ListarNotaServico from './tabela/notaServicoListagem';
import { VendedorEntity } from '@/app/entity/VendedorEntity';
import { EnderecoEntity } from '@/app/entity/enderecoEntity';
import Dropdown from '@/app/shared/include/dropdown/dropdown';
import { PaginatorPageChangeEvent } from 'primereact/paginator';
import { NfsEntity, PrepararNfs } from '@/app/entity/NfsEntity';
import { usePageSize } from '@/app/components/pageSize/pageSize';
import type { ExportarPdfNfsePayload } from './types/notaServico';
import { Messages } from '@/app/components/messages/GlobalMessages';
import { validateFieldsPrepararNfs } from './controller/validation';
import PessoaDropdownField from '../cadastro/pessoas/dropDown/pessoa';
import { FormCreatedPessoa } from '../cadastro/pessoas/form/controller';
import MobileSearchPicker from '@/app/shared/mobile/MobileSearchPicker';
import CustomPaginator from '@/app/components/paginator/customPaginator';
import ServicoDropdownField from '../cadastro/servicos/dropdown/servico';
import { FormCreatedServico } from '../cadastro/servicos/form/controller';
import FormEmpresaCreated from '../configuracoes/empresas/form/controller';
import { useGenericSearch } from '@/app/services/debounceSearch/controller';
import EmpresaDropdownField from '../configuracoes/empresas/dropDown/empresa';
import { ChangeEvent, useCallback, useEffect, useRef, useState } from 'react';
import type { PreloadedServicoData } from '../cadastro/servicos/types/servico';
import { DateRangeValue } from '@/app/components/calendarComponent/types/types';
import { DropDownFilterNotaServico } from '@/app/shared/optionsDropDown/options';
import { CompanyEntity, DetalPrestadorEntity } from '@/app/entity/CompanyEntity';
import { DropdownSearch } from '@/app/shared/include/dropdown/searchDropdownAll';
import { buildMobilePickerPageResult } from '@/app/shared/PageMobile/pageMobile';
import type { PreloadedEmpresaData } from '../configuracoes/empresas/types/empresa';
import { mapDateRangeToParams } from '@/app/components/calendarComponent/controller';
import { DateRangePicker } from '@/app/components/calendarComponent/dataRangerPicker';
import DialogFilter from '@/app/components/dialogs/dialogFilterComponents/dialogFilter';
import { useIsDesktop, useIsMobile } from '@/app/components/responsiveCelular/responsive';
import type { PreloadedPessoaData } from '../cadastro/pessoas/types/pessoa';
import { ContatoEntity, DetalTomadorEntity, PessoaEntity } from '@/app/entity/PessoaEntity';
import { createEmptyEmpresa, createEmptyServico } from '../ordemServicos/types/ordemServico';
import { FilterOverlay } from '@/app/components/buttonsComponent/btn-FilterComponent/Btn-Filter';
import { AppliedFiltersSummary } from '@/app/components/appliedFiltersSummary/AppliedFiltersSummary';
import { DetalPrestadorValoresEntity, DetalServiceEntity, ServiceEntity } from '@/app/entity/ServiceEntity';
import { NOTA_SERVICO_DOWNLOAD_CONFIRM_GROUP, downloadArquivosButton, downloadPdfButton, downloadXmlButton } from '@/app/components/dataTableComponent/dataTableSelectAll';
import { fetchFilteredVendedor, listTheVendedor } from '@/app/(main)/cadastro/vendedores/controller/controller';
import { consumeNotaServicoFeedback, emitirNotaServicoPreparada, exportarPdfNotasServico, exportarXmlNotasServico, listNotaServico } from './controller/controller';
import { isEmissaoRapidaNfseAtivaHoje, setEmissaoRapidaNfseAtivaHoje } from './controller/emissaoRapida';
import {
    advanceExportPdfProgress,
    finishExportPdfProgress,
    getExportPdfProgressState,
    resetExportPdfProgress,
    startExportPdfProgress,
    subscribeToExportPdfProgress,
    updateExportPdfProgress
} from './controller/exportPdfProgress';
import { MOBILE_LOAD_MORE_PAGE_SIZE, hasMoreMobileContent, mergePaginatedContent } from '@/app/components/paginator/mobileLoadMore';
import { buildEmptyNotaServicoPagination, createEmptyPessoa, formatAuthorizedNotaDateTime, formatAuthorizedNotaValue } from './types/notaServico';
import { fetchFilteredPessoa, fetchPessoasById, listThePessoas } from '@/app/(main)/cadastro/pessoas/controller/controller';
import { fetchServiceFormDataByID, fetchServicesByID } from '@/app/(main)/cadastro/servicos/controller/controller';
import { fetchCompanyDropdownByID, fetchCompanyFormDataByID, fetchFilteredEmpresa, listTheEmpresa } from '@/app/(main)/configuracoes/empresas/controller/controller';
import { mapDateRangeToResumoParams } from '../dashboard/types/types';
import { fetchRelatorioNotaFiscalResumo } from '../dashboard/controller/controller';
import { remocaoCaractereFiltro } from '@/app/shared/removeCaracter/controller';

const NOTA_SERVICO_EMPRESA_STORAGE_KEY = 'notaServico.selectedEmpresaId';
const NOTA_SERVICO_REDIRECT_FEEDBACK_MASK_HIDE_DELAY_MS = 120;
const NOTA_SERVICO_HIDE_AUTHORIZED_FEEDBACK_DATE_KEY = 'notaServico.hideAuthorizedFeedbackDate';

const getCurrentLocalDateKey = () => {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
};

const shouldHideAuthorizedFeedbackToday = () => {
    if (typeof window === 'undefined') {
        return false;
    }

    const today = getCurrentLocalDateKey();
    const savedDate = window.localStorage.getItem(NOTA_SERVICO_HIDE_AUTHORIZED_FEEDBACK_DATE_KEY);

    if (savedDate && savedDate !== today) {
        window.localStorage.removeItem(NOTA_SERVICO_HIDE_AUTHORIZED_FEEDBACK_DATE_KEY);
    }

    return savedDate === today;
};

const NOTA_SERVICO_TOTAL_VALUE_PATHS = [
    'valorTotalNotas',
    'total_valor_notas',
    'totalValorNotas',
    'valor_total_notas',
    'valorTotalNotas',
    'total_valor_nfse',
    'totalValorNfse',
    'resumo.valor_total',
    'resumo.total_valor_notas',
    'resumo.totalValorNotas',
    'resumo.valor_total_notas',
    'resumo.valorTotalNotas'
];
const NOTA_SERVICO_ISSUED_COUNT_PATHS = [
    'quantidade_notas_emitidas',
    'quantidadeNotasEmitidas',
    'total_notas_emitidas',
    'totalNotasEmitidas',
    'qtd_notas_emitidas',
    'qtdNotasEmitidas',
    'quantidade_emitidas',
    'quantidadeEmitidas',
    'resumo.quantidade_notas_emitidas',
    'resumo.quantidadeNotasEmitidas',
    'resumo.total_notas_emitidas',
    'resumo.totalNotasEmitidas'
];
const NOTA_SERVICO_MOBILE_CARD_FALLBACK_HEIGHT = 224;
const NOTA_SERVICO_MOBILE_CARD_GAP = 12;

type NotaServicoFiltersState = {
    dateRange: DateRangeValue;
    selectedEmpresa: CompanyEntity | null;
    selectedPessoa: PessoaEntity | null;
    selectedVendedor: VendedorEntity | null;
    selectedStatusNotaServico: string;
};

type NotaServicoSummaryState = {
    totalValueDisplay: string;
    issuedCountDisplay: string;
};

const getApiCollection = <T,>(data: unknown): T[] => {
    if (Array.isArray(data)) return data as T[];

    const payload = data as { content?: unknown; data?: { content?: unknown } } | null;
    if (Array.isArray(payload?.content)) return payload.content as T[];
    if (Array.isArray(payload?.data?.content)) return payload.data.content as T[];

    return [];
};

const normalizePrepararNfsSearchTerm = (term: string) => remocaoCaractereFiltro(term.trim());

const getNestedValue = (source: Record<string, any> | null | undefined, path: string) =>
    path.split('.').reduce<any>((currentValue, key) => currentValue?.[key], source);

const normalizeSummaryNumber = (value: unknown): number | null => {
    if (typeof value === 'number') {
        return Number.isFinite(value) ? value : null;
    }

    if (typeof value === 'string') {
        const normalizedValue = value.trim();

        if (!normalizedValue) {
            return null;
        }

        const parsedValue = Number(normalizedValue.includes(',') ? normalizedValue.replace(/\./g, '').replace(',', '.') : normalizedValue);
        return Number.isFinite(parsedValue) ? parsedValue : null;
    }

    return null;
};
const getSummaryNumberFromPaths = (source: Record<string, any> | null | undefined, paths: string[]) => {
    for (const path of paths) {
        const parsedValue = normalizeSummaryNumber(getNestedValue(source, path));

        if (parsedValue !== null) {
            return parsedValue;
        }
    }

    return null;
};
const buildNotaServicoSummary = (pagination: Record<string, any> | null | undefined) => {
    const totalElements = normalizeSummaryNumber(pagination?.totalElements) ?? 0;
    const totalValue = getSummaryNumberFromPaths(pagination, NOTA_SERVICO_TOTAL_VALUE_PATHS);
    const issuedCount = getSummaryNumberFromPaths(pagination, NOTA_SERVICO_ISSUED_COUNT_PATHS) ?? totalElements;

    return {
        totalValueDisplay: totalValue !== null ? formatAuthorizedNotaValue(totalValue) : '-',
        issuedCountDisplay: new Intl.NumberFormat('pt-BR').format(issuedCount)
    };
};
const buildCurrentPageNotaServicoSummary = (pagination: Record<string, any> | null | undefined) => {
    const totalValue = getSummaryNumberFromPaths(pagination, NOTA_SERVICO_TOTAL_VALUE_PATHS);
    const currentPageCount = Array.isArray(pagination?.content) ? pagination.content.length : 0;

    return {
        totalValueDisplay: totalValue !== null ? formatAuthorizedNotaValue(totalValue) : '-',
        issuedCountDisplay: new Intl.NumberFormat('pt-BR').format(currentPageCount)
    };
};
const buildNotaServicoSummaryFromTotals = (
    totalNotas: number,
    valorTotal: number | null
): NotaServicoSummaryState => ({
    totalValueDisplay: valorTotal !== null ? formatAuthorizedNotaValue(valorTotal) : '-',
    issuedCountDisplay: new Intl.NumberFormat('pt-BR').format(Math.max(0, totalNotas))
});
const extractNotaServicoTotalValue = (nota: Record<string, any> | null | undefined) =>
    normalizeSummaryNumber(
        nota?.total_valor_servico ??
        nota?.valor_total ??
        nota?.servico?.valores?.valor_servico ??
        nota?.servico?.valor_total
    ) ?? 0;
const sumNotaServicoContentValues = (content: unknown) =>
    Array.isArray(content)
        ? content.reduce((accumulator, nota) => accumulator + extractNotaServicoTotalValue(nota), 0)
        : 0;
const hasActiveNotaServicoSummaryFilters = (
    termo: string,
    filters: NotaServicoFiltersState
) => {
    const [startDate, endDate] = filters.dateRange || [];

    return Boolean(
        termo.trim() ||
        startDate ||
        endDate ||
        filters.selectedEmpresa?.id ||
        filters.selectedPessoa?.id ||
        filters.selectedVendedor?.id ||
        filters.selectedStatusNotaServico
    );
};
const canUseResumoEndpointForNotaServicoSummary = (
    termo: string,
    filters: NotaServicoFiltersState
) => {
    if (termo.trim() || filters.selectedVendedor?.id || filters.selectedStatusNotaServico) {
        return false;
    }

    const [startDate, endDate] = filters.dateRange || [];

    return Boolean(
        startDate ||
        endDate ||
        filters.selectedEmpresa?.id ||
        filters.selectedPessoa?.id
    );
};
const buildNotaServicoSummarySignature = (
    termo: string,
    filters: NotaServicoFiltersState
) => JSON.stringify({
    termo: termo.trim(),
    data_hora_inicio: filters.dateRange?.[0]?.toISOString?.() ?? null,
    data_hora_fim: filters.dateRange?.[1]?.toISOString?.() ?? null,
    id_empresa: filters.selectedEmpresa?.id ?? null,
    id_cliente: filters.selectedPessoa?.id ?? null,
    id_vendedor: filters.selectedVendedor?.id ?? null,
    status: filters.selectedStatusNotaServico ?? ''
});

const NotaServico: React.FC = () => {
    const router = useRouter();
    const pageSize = usePageSize();
    const isMobile = useIsMobile();
    const isDesktop = useIsDesktop();
    const { permissaoNfse } = usePermissions();
    const canSearchNotaServico = permissaoNfse.search;
    const canCreateNotaServico = permissaoNfse.create;
    const canUpdateNotaServico = permissaoNfse.update;
    const msgs = useRef<Messages | null>(null);
    const mobileListWrapperRef = useRef<HTMLDivElement | null>(null);
    const hasLoadedNotaServicoRef = useRef(false);
    const hasRestoredEmpresaFilterRef = useRef(false);
    const searchTermRef = useRef('');
    const exportPdfProgressIntervalRef = useRef<number | null>(null);
    const exportPdfResetTimeoutRef = useRef<number | null>(null);
    const redirectFeedbackMaskTimeoutRef = useRef<number | null>(null);
    const activeSummarySignatureRef = useRef('');
    const notaServicoSummaryRequestIdRef = useRef(0);
    const pessoasPorEmpresaRef = useRef(new Map<number, PessoaEntity[]>());
    const servicosPorEmpresaRef = useRef(new Map<number, ServiceEntity[]>());
    const prepararOptionsRequestCountRef = useRef(0);
    const activeFiltersRef = useRef<NotaServicoFiltersState>({
        dateRange: [null, null],
        selectedEmpresa: null,
        selectedPessoa: null,
        selectedVendedor: null,
        selectedStatusNotaServico: ''
    });
    const [loading, setLoading] = useState(true);
    const [mobilePageSize, setMobilePageSize] = useState(() => Math.max(pageSize, 1));
    const [mobilePageSizeReady, setMobilePageSizeReady] = useState(() => !isMobile);
    const [searchTerm, setSearchTerm] = useState('');
    const [visible, setVisible] = useState<boolean>(false);
    const [reloadKeyPessoa, setReloadKeyPessoa] = useState(0);
    const [reloadKeyEmpresa, setReloadKeyEmpresa] = useState(0);
    const [reloadKeyServico, setReloadKeyServico] = useState(0);
    const [empresaDialogKey, setEmpresaDialogKey] = useState(0);
    const [pessoaDialogKey, setPessoaDialogKey] = useState(0);
    const [servicoDialogKey, setServicoDialogKey] = useState(0);
    const [showModalPessoa, setShowModalPessoa] = useState(false);
    const [showModalEmpresa, setShowModalEmpresa] = useState(false);
    const [showModalServico, setShowModalServico] = useState(false);
    const [isPessoaDialogLoading, setIsPessoaDialogLoading] = useState(false);
    const [isEmpresaDialogLoading, setIsEmpresaDialogLoading] = useState(false);
    const [isServicoDialogLoading, setIsServicoDialogLoading] = useState(false);
    const [loadingExportPdf, setLoadingExportPdf] = useState(getExportPdfProgressState().loading);
    const [exportPdfProgressValue, setExportPdfProgressValue] = useState(getExportPdfProgressState().progressValue);
    const [exportPdfProgressIndeterminate, setExportPdfProgressIndeterminate] = useState(getExportPdfProgressState().indeterminate);
    const [loadingMore, setLoadingMore] = useState(false);
    const [isEmittingNotas, setIsEmittingNotas] = useState(false);
    const [selectedNotas, setSelectedNotas] = useState<NfsEntity[]>([]);
    const [errors, setErrors] = useState<{ [key: string]: string }>({});
    const [showExportPdfDialog, setShowExportPdfDialog] = useState(false);
    const [showExportOptionsDialog, setShowExportOptionsDialog] = useState(false);
    const [exportFormat, setExportFormat] = useState<'PDF' | 'XML'>(getExportPdfProgressState().formato);
    const [showAuthorizedNotaDialog, setShowAuthorizedNotaDialog] = useState(false);
    const [hideAuthorizedFeedbackToday, setHideAuthorizedFeedbackToday] = useState(false);
    const [isEmissaoRapidaAtiva, setIsEmissaoRapidaAtiva] = useState(() => isEmissaoRapidaNfseAtivaHoje());
    const [showEmissaoRapidaConfirmation, setShowEmissaoRapidaConfirmation] = useState(false);
    const [pendingNotaServicoFeedback, setPendingNotaServicoFeedback] = useState<{
        displayMode?: 'toast' | 'inline';
        severity: 'success' | 'warn' | 'error';
        summary: string;
        detail: string;
        notaAutorizada?: Partial<NfsEntity> | null;
    } | null>(null);
    const [showRedirectFeedbackMask, setShowRedirectFeedbackMask] = useState(false);
    const [notaServicoSummary, setNotaServicoSummary] = useState<NotaServicoSummaryState>(
        () => buildNotaServicoSummary(buildEmptyNotaServicoPagination(isMobile ? MOBILE_LOAD_MORE_PAGE_SIZE : Math.max(pageSize, 1)))
    );
    const [authorizedNota, setAuthorizedNota] = useState<Partial<NfsEntity> | null>(null);
    const [pessoa, setPessoa] = useState<PessoaEntity>(createEmptyPessoa());
    const [showDialogPreparaNfs, setShowDialogPreparaNfs] = useState(false);
    const [isMobileKeyboardOpen, setIsMobileKeyboardOpen] = useState(false);
    const [empresaFilterReady, setEmpresaFilterReady] = useState(false);
    const [dateRange, setDateRange] = useState<DateRangeValue>([null, null]);
    const [empresa, setEmpresa] = useState<CompanyEntity>(createEmptyEmpresa());
    const [servico, setServico] = useState<ServiceEntity>(createEmptyServico());
    const [selectedPessoa, setSelectedPessoa] = useState<PessoaEntity | null>(null);
    const [selectedEmpresa, setSelectedEmpresa] = useState<CompanyEntity | null>(null);
    const [draftDateRange, setDraftDateRange] = useState<DateRangeValue>([null, null]);
    const [selectedVendedor, setSelectedVendedor] = useState<VendedorEntity | null>(null);
    const [selectedStatusNotaServico, setSelectedStatusNotaServico] = useState<string>('');
    const [draftSelectedPessoa, setDraftSelectedPessoa] = useState<PessoaEntity | null>(null);
    const [selectedPessoaDialog, setSelectedPessoaDialog] = useState<PessoaEntity | null>(null);
    const [preloadedPessoa, setPreloadedPessoa] = useState<PreloadedPessoaData | null>(null);
    const [editingPessoaId, setEditingPessoaId] = useState<string | null>(null);
    const [draftSelectedEmpresa, setDraftSelectedEmpresa] = useState<CompanyEntity | null>(null);
    const [selectedEmpresaDialog, setSelectedEmpresaDialog] = useState<CompanyEntity | null>(null);
    const [preloadedEmpresa, setPreloadedEmpresa] = useState<PreloadedEmpresaData | null>(null);
    const [editingEmpresaId, setEditingEmpresaId] = useState<string | null>(null);
    const [selectedServicoDialog, setSelectedServicoDialog] = useState<ServiceEntity | null>(null);
    const [isLoadingPrepararOptions, setIsLoadingPrepararOptions] = useState(false);
    const [prepararOptionsError, setPrepararOptionsError] = useState<string | null>(null);
    const [preloadedServico, setPreloadedServico] = useState<PreloadedServicoData | null>(null);
    const [editingServicoId, setEditingServicoId] = useState<string | null>(null);
    const [draftSelectedVendedor, setDraftSelectedVendedor] = useState<VendedorEntity | null>(null);
    const [draftSelectedStatusNotaServico, setDraftSelectedStatusNotaServico] = useState<string>('');
    const [listPaginationNotaServico, setListPaginationNotaServico] = useState<Record<string, any>>(() =>
        buildEmptyNotaServicoPagination(isMobile ? MOBILE_LOAD_MORE_PAGE_SIZE : Math.max(pageSize, 1))
    );
    const [loadingPrepararNfs, setLoadingPrepararNfs] = useState(false);
    const [prepararNfs, setPrepararNfs] = useState<PrepararNfs>(
        new PrepararNfs({
            id_cliente: 0,
            id_servico: 0,
            id_empresa: 0
        })
    );
    const [gerarNfse, setGerarNfse] = useState<NfsEntity>(
        new NfsEntity({
            referencia: '',
            competencia: '',
            razao_social_empresa: '',
            razao_social_cliente: '',
            total_valor_servico: '',
            regime_especial_tributacao: '',
            prestador: new DetalPrestadorEntity({
                cpf_cnpj: 0,
                inscricao_municipal: '',
                razao_social: '',
                nome_fantasia: '',
                telefone: 0,
                email: '',
                regime_especial_tributacao:'',
                prestacao_sus: false,
                optante_simples_nacional: false,
                incentivo_fiscal: false,
                endereco: new EnderecoEntity({
                    cep: '',
                    logradouro: '',
                    complemento: '',
                    numero: '',
                    bairro: '',
                    municipio: '',
                    codigo_municipio: '',
                    codigo_pais: '',
                    nome_pais: '',
                    uf: '',
                    telefone: ''
                })
            }),
            servico: new DetalServiceEntity({
                id_servico: 0,
                descricao: '',
                codigo: '',
                codigo_municipio: '',
                valor_total: 0,
                valores: new DetalPrestadorValoresEntity({
                    base_calculo: 0,
                    valor_servico: 0,
                    aliquota_iss: 0,
                    aliquota_deducoes: 0,
                    aliquota_pis: 0,
                    aliquota_cofins: 0,
                    aliquota_inss: 0,
                    aliquota_ir: 0,
                    aliquota_csll: 0,
                    aliquota_outras_retencoes: 0,
                    percentual_desconto_incondicionado: 0,
                    percentual_desconto_condicionado: 0
                })
            }),
            tomador: new DetalTomadorEntity({
                cpf_cnpj: 0,
                razao_social: '',
                contato: new ContatoEntity({
                    email: ''
                }),
                endereco: new EnderecoEntity({
                    cep: '',
                    logradouro: '',
                    complemento: '',
                    numero: '',
                    bairro: '',
                    municipio: '',
                    codigo_municipio: '',
                    codigo_pais: '',
                    nome_pais: '',
                    uf: '',
                    telefone: ''
                })
            })
        })
    );
    const resolvedPageSize = isMobile ? MOBILE_LOAD_MORE_PAGE_SIZE : pageSize;
    const safeNotaPagination = listPaginationNotaServico ?? buildEmptyNotaServicoPagination(resolvedPageSize);
    const safeNotaPageable = safeNotaPagination.pageable ?? buildEmptyNotaServicoPagination(resolvedPageSize).pageable;
    const clearNotaServicoResults = useCallback((pageNumber = 0) => {
        setSelectedNotas([]);
        setListPaginationNotaServico(buildEmptyNotaServicoPagination(resolvedPageSize, pageNumber));
    }, [resolvedPageSize]);
    const { debouncedSearch, searchNow } = useGenericSearch({
        setter: setGerarNfse,
        field: ['razao_social_cliente'],
        onSearch: (value) => handleListNotaServico(0, value, ),
    });
    const getActiveFilters = useCallback(() => ({
        dateRange,
        selectedEmpresa,
        selectedPessoa,
        selectedVendedor,
        selectedStatusNotaServico
    }), [dateRange, selectedEmpresa, selectedPessoa, selectedVendedor, selectedStatusNotaServico]);
    const fetchAggregatedNotaServicoSummary = useCallback(async (
        termo: string,
        filters: NotaServicoFiltersState,
        firstPageData: Record<string, any> | null | undefined
    ) => {
        const totalElements = normalizeSummaryNumber(firstPageData?.totalElements) ?? 0;
        const totalPages = Math.max(1, normalizeSummaryNumber(firstPageData?.totalPages) ?? 1);
        let totalValue = sumNotaServicoContentValues(firstPageData?.content);

        for (let currentPage = 1; currentPage < totalPages; currentPage += 1) {
            const pageData = await listNotaServico({
                page: currentPage,
                size: resolvedPageSize,
                termo,
                status: filters.selectedStatusNotaServico,
                dateRange: filters.dateRange,
                id_empresa: filters.selectedEmpresa?.id,
                id_cliente: filters.selectedPessoa?.id,
                id_vendedor: filters.selectedVendedor?.id
            });

            totalValue += sumNotaServicoContentValues(pageData?.content);
        }

        return buildNotaServicoSummaryFromTotals(totalElements, totalValue);
    }, [resolvedPageSize]);
    const loadNotaServicoSummary = useCallback(async (
        termo: string,
        filters: NotaServicoFiltersState,
        firstPageData: Record<string, any> | null | undefined
    ) => {
        const requestId = ++notaServicoSummaryRequestIdRef.current;

        // A busca textual ja filtra a listagem no backend. Nao percorremos todas
        // as paginas apenas para recompor o resumo, pois isso multiplicaria as
        // requisicoes a cada termo digitado.
        if (!hasActiveNotaServicoSummaryFilters(termo, filters) || termo.trim()) {
            setNotaServicoSummary(buildCurrentPageNotaServicoSummary(firstPageData));
            return;
        }

        const totalElements = normalizeSummaryNumber(firstPageData?.totalElements) ?? 0;

        setNotaServicoSummary(buildNotaServicoSummaryFromTotals(totalElements, null));

        if (canUseResumoEndpointForNotaServicoSummary(termo, filters)) {
            try {
                const dateParams = mapDateRangeToResumoParams(filters.dateRange);
                const resumo = await fetchRelatorioNotaFiscalResumo({
                    idEmpresa: filters.selectedEmpresa?.id,
                    idCliente: filters.selectedPessoa?.id,
                    dataInicio: dateParams.dataInicio,
                    dataFim: dateParams.dataFim
                });

                if (requestId !== notaServicoSummaryRequestIdRef.current) {
                    return;
                }

                setNotaServicoSummary(
                    buildNotaServicoSummaryFromTotals(
                        resumo.totalNotas,
                        resumo.valores.valorTotal
                    )
                );
                return;
            } catch (error) {
                console.warn('[notaServico] Falha ao buscar resumo agregado, usando consolidacao paginada.', error);
            }
        }

        try {
            const aggregatedSummary = await fetchAggregatedNotaServicoSummary(
                termo,
                filters,
                firstPageData
            );

            if (requestId !== notaServicoSummaryRequestIdRef.current) {
                return;
            }

            setNotaServicoSummary(aggregatedSummary);
        } catch (error) {
            if (requestId !== notaServicoSummaryRequestIdRef.current) {
                return;
            }

            console.error(' Não foi possivel calcular o resumo total filtrado.', error);
            setNotaServicoSummary(buildNotaServicoSummary(firstPageData));
        }
    }, [fetchAggregatedNotaServicoSummary]);
    const fetchNotaServicoPage = useCallback(async (
        pageNumber = 0,
        termo = searchTermRef.current,
        filters = activeFiltersRef.current
    ) => {
        if (!canSearchNotaServico) {
            return buildEmptyNotaServicoPagination(resolvedPageSize, pageNumber);
        }

        return await listNotaServico(
            {
                page: pageNumber,
                size: resolvedPageSize,
                termo,
                status: filters.selectedStatusNotaServico,
                dateRange: filters.dateRange,
                id_empresa: filters.selectedEmpresa?.id,
                id_cliente: filters.selectedPessoa?.id,
                id_vendedor: filters.selectedVendedor?.id
            },
            msgs
        );
    }, [canSearchNotaServico, resolvedPageSize]);
    const handleListNotaServico = useCallback(async (
        pageNumber = 0,
        termo = searchTermRef.current,
        filters = activeFiltersRef.current,
        append = false
    ) => {
        if (!canSearchNotaServico) {
            clearNotaServicoResults(pageNumber);
            setLoading(false);
            return;
        }

        if (!append) {
            setLoading(true);
        }

        try {
            const data = await fetchNotaServicoPage(pageNumber, termo, filters);
            const summarySignature = buildNotaServicoSummarySignature(termo, filters);
            const shouldUseAggregatedSummary = hasActiveNotaServicoSummaryFilters(termo, filters) && !termo.trim();
            const shouldRefreshSummary =
                !append &&
                (
                    !shouldUseAggregatedSummary ||
                    pageNumber === 0 ||
                    activeSummarySignatureRef.current !== summarySignature
                );

            setListPaginationNotaServico((current) => {
                if (isMobile && append) {
                    return mergePaginatedContent(current, data, pageNumber) ?? buildEmptyNotaServicoPagination(resolvedPageSize, pageNumber);
                }

                return data ?? buildEmptyNotaServicoPagination(resolvedPageSize, pageNumber);
            });

            if (shouldRefreshSummary) {
                activeSummarySignatureRef.current = summarySignature;
                void loadNotaServicoSummary(termo, filters, data);
            }
        } finally {
            if (!append) {
                setLoading(false);
            }
        }
    }, [canSearchNotaServico, clearNotaServicoResults, fetchNotaServicoPage, isMobile, loadNotaServicoSummary, resolvedPageSize]);
    const handleSearchChange = (event: ChangeEvent<HTMLInputElement>) => {
        if (!canSearchNotaServico) {
            return;
        }
        const value = event.target.value;
        setSearchTerm(value);
        debouncedSearch(value);
    };
    const onPageChange = (event: PaginatorPageChangeEvent) => {
        if (!canSearchNotaServico) {
            return;
        }

        handleListNotaServico(event.page);
    };
    const handleLoadMoreNotaServico = async () => {
        if (loading || loadingMore || !hasMoreMobileContent(listPaginationNotaServico)) {
            return;
        }

        setLoadingMore(true);
        try {
            await handleListNotaServico(
                (safeNotaPageable.pageNumber ?? 0) + 1,
                searchTerm,
                getActiveFilters(),
                true
            );
        } finally {
            setLoadingMore(false);
        }
    };
    const handleVendedorChange = (vendedor: VendedorEntity | null) => {
        setDraftSelectedVendedor(vendedor);
    };
    const validatePrepararNfsDialog = (empresa = selectedEmpresaDialog, servico = selectedServicoDialog, cliente = selectedPessoaDialog) => validateFieldsPrepararNfs(prepararNfs, empresa, servico, cliente, setErrors, msgs);
    const handlePrepararNfsChange = (field: 'id_empresa' | 'id_cliente' | 'id_servico', value: number) => {
        setPrepararNfs((prev) =>
            prev.copyWith({
                [field]: value
            })
        );
    };
    const fetchEmpresaMobilePage = useCallback(async ({ searchTerm: termo, page, size }: { searchTerm: string; page: number; size: number }) => {
        const termoNormalizado = normalizePrepararNfsSearchTerm(termo);
        const response = await api.get('/empresa', {
            params: {
                page,
                size,
                termo: termoNormalizado || undefined
            }
        });

        return buildMobilePickerPageResult<CompanyEntity>(response.data);
    }, []);
    const fetchPessoasDaEmpresaSelecionada = useCallback(async () => {
        const empresaId = selectedEmpresaDialog?.id;
        if (!empresaId) return [];

        const cached = pessoasPorEmpresaRef.current.get(empresaId);
        if (cached) return cached;

        prepararOptionsRequestCountRef.current += 1;
        setIsLoadingPrepararOptions(true);
        setPrepararOptionsError(null);
        try {
            console.log('[notaServico] Requisição de clientes e fornecedores:', {
                endpoint: '/pessoa',
                params: { id_empresa: empresaId }
            });
            const response = await api.get('/pessoa', { params: { id_empresa: empresaId } });
            const pessoas = getApiCollection<PessoaEntity>(response.data);
            pessoasPorEmpresaRef.current.set(empresaId, pessoas);
            console.log('[notaServico] Clientes e fornecedores carregados para a empresa:', { empresaId, pessoas });
            return pessoas;
        } catch (error: any) {
            const detail = error?.response?.data?.message ?? 'Não foi possível carregar os clientes e fornecedores da empresa selecionada.';
            console.error('[notaServico] Erro ao carregar clientes e fornecedores por empresa:', { empresaId, response: error?.response?.data, error });
            setPrepararOptionsError(detail);
            return [];
        } finally {
            prepararOptionsRequestCountRef.current = Math.max(0, prepararOptionsRequestCountRef.current - 1);
            setIsLoadingPrepararOptions(prepararOptionsRequestCountRef.current > 0);
        }
    }, [selectedEmpresaDialog?.id]);
    const fetchServicosDaEmpresaSelecionada = useCallback(async () => {
        const empresaId = selectedEmpresaDialog?.id;
        if (!empresaId) return [];

        const cached = servicosPorEmpresaRef.current.get(empresaId);
        if (cached) return cached;

        prepararOptionsRequestCountRef.current += 1;
        setIsLoadingPrepararOptions(true);
        setPrepararOptionsError(null);
        try {
            console.log('[notaServico] Requisição de serviços:', {
                endpoint: '/servico',
                params: { id_empresa: empresaId }
            });
            const response = await api.get('/servico', { params: { id_empresa: empresaId } });
            const servicos = getApiCollection<ServiceEntity>(response.data);
            servicosPorEmpresaRef.current.set(empresaId, servicos);
            console.log('[notaServico] Serviços carregados para a empresa:', { empresaId, servicos });
            return servicos;
        } catch (error: any) {
            const detail = error?.response?.data?.message ?? 'Não foi possível carregar os serviços da empresa selecionada.';
            console.error('[notaServico] Erro ao carregar serviços por empresa:', { empresaId, response: error?.response?.data, error });
            setPrepararOptionsError(detail);
            return [];
        } finally {
            prepararOptionsRequestCountRef.current = Math.max(0, prepararOptionsRequestCountRef.current - 1);
            setIsLoadingPrepararOptions(prepararOptionsRequestCountRef.current > 0);
        }
    }, [selectedEmpresaDialog?.id]);
    const fetchPessoasDaEmpresaFiltradas = useCallback(async (term: string) => {
        const empresaId = selectedEmpresaDialog?.id;
        const termo = normalizePrepararNfsSearchTerm(term);
        if (!empresaId || !termo) return [];

        prepararOptionsRequestCountRef.current += 1;
        setIsLoadingPrepararOptions(true);
        setPrepararOptionsError(null);
        try {
            const params = { id_empresa: empresaId, termo };
            console.log('[notaServico] Busca de clientes e fornecedores no endpoint:', {
                endpoint: '/pessoa',
                params
            });
            const response = await api.get('/pessoa', { params });
            const pessoas = getApiCollection<PessoaEntity>(response.data);
            console.log('[notaServico] Resultado da busca de clientes e fornecedores:', {
                termoDigitado: term,
                termoEnviado: termo,
                idEmpresa: empresaId,
                totalEncontrado: pessoas.length,
                resultados: pessoas.map(({ id, razao_social, nome_fantasia, cpf, cnpj }) => ({ id, razao_social, nome_fantasia, cpf, cnpj }))
            });
            return pessoas;
        } catch (error: any) {
            const detail = error?.response?.data?.message ?? 'Nao foi possivel pesquisar os clientes e fornecedores da empresa selecionada.';
            console.error('[notaServico] Erro ao pesquisar clientes e fornecedores por empresa:', { empresaId, termo, response: error?.response?.data, error });
            setPrepararOptionsError(detail);
            return [];
        } finally {
            prepararOptionsRequestCountRef.current = Math.max(0, prepararOptionsRequestCountRef.current - 1);
            setIsLoadingPrepararOptions(prepararOptionsRequestCountRef.current > 0);
        }
    }, [selectedEmpresaDialog?.id]);
    const fetchServicosDaEmpresaFiltrados = useCallback(async (term: string) => {
        const empresaId = selectedEmpresaDialog?.id;
        const termo = normalizePrepararNfsSearchTerm(term);
        if (!empresaId || !termo) return [];

        prepararOptionsRequestCountRef.current += 1;
        setIsLoadingPrepararOptions(true);
        setPrepararOptionsError(null);
        try {
            const params = { id_empresa: empresaId, termo };
            console.log('[notaServico] Busca de servicos no endpoint:', {
                endpoint: '/servico',
                params
            });
            const response = await api.get('/servico', { params });
            const servicos = getApiCollection<ServiceEntity>(response.data);
            console.log('[notaServico] Resultado da busca de servicos:', {
                termoDigitado: term,
                termoEnviado: termo,
                idEmpresa: empresaId,
                totalEncontrado: servicos.length,
                resultados: servicos.map(({ id, descricao, codigo, item_lista_servico }) => ({ id, descricao, codigo, item_lista_servico }))
            });
            return servicos;
        } catch (error: any) {
            const detail = error?.response?.data?.message ?? 'Nao foi possivel pesquisar os servicos da empresa selecionada.';
            console.error('[notaServico] Erro ao pesquisar servicos por empresa:', { empresaId, termo, response: error?.response?.data, error });
            setPrepararOptionsError(detail);
            return [];
        } finally {
            prepararOptionsRequestCountRef.current = Math.max(0, prepararOptionsRequestCountRef.current - 1);
            setIsLoadingPrepararOptions(prepararOptionsRequestCountRef.current > 0);
        }
    }, [selectedEmpresaDialog?.id]);
    const clearPreparaNfsDialog = () => {
        setSelectedEmpresaDialog(null);
        setSelectedPessoaDialog(null);
        setSelectedServicoDialog(null);
        setPrepararNfs(
            new PrepararNfs({
                id_cliente: 0,
                id_servico: 0,
                id_empresa: 0
            })
        );
        setErrors({});
        setPrepararOptionsError(null);
    };
    const handleClosePreparaNfsDialog = () => {
        setShowDialogPreparaNfs(false);
        setIsMobileKeyboardOpen(false);
    };
    const handleNavigate = () => {
        if (!canCreateNotaServico) {
            return;
        }

        clearPreparaNfsDialog();
        setShowDialogPreparaNfs(true);
    };
    const navigateToNotaServicoListAfterFeedback = async () => {
        await new Promise<void>((resolve) => window.setTimeout(resolve, 2500));
        router.replace('/notaServico');
        router.refresh();
    };
    const handleEmitirNotas = async () => {
        if (!canUpdateNotaServico || selectedNotas.length === 0 || isEmittingNotas) return;
        const notaReferencias = selectedNotas
            .filter((nota) => nota.status_nota?.trim().toUpperCase() === 'PENDENTE')
            .map((nota) => nota.referencia?.trim())
            .filter((referencia): referencia is string => Boolean(referencia));
        if (notaReferencias.length === 0) return;

        setIsEmittingNotas(true);
        try {
            await api.post('/nfse/emitir-lote', { referencias: notaReferencias });
            msgs.current?.show({
                severity: 'success',
                summary: 'Sucesso:',
                detail: `Foram enviadas ${notaReferencias.length} nota${notaReferencias.length > 1 ? 's' : ''} para emissão.`,
                life: 2500
            });
            setSelectedNotas([]);
            await navigateToNotaServicoListAfterFeedback();
        } catch (error) {
            msgs.current?.show({
                severity: 'error',
                summary: 'Atenção:',
                detail: 'Falha ao emitir notas pendentes.'
            });
        } finally {
            setIsEmittingNotas(false);
        }
    };
    const handleSelectedNotasChange = (notas: NfsEntity[]) => {
        if (!canUpdateNotaServico) {
            setSelectedNotas([]);
            return;
        }

        setSelectedNotas(notas.filter((nota) => nota.status_nota?.trim().toUpperCase() === 'PENDENTE'));
    };
    const formatExportDate = (value: unknown) => {
        if (!value) {
            return '-';
        }
        const parsedDate = dayjs(value as dayjs.ConfigType);
        return parsedDate.isValid() ? parsedDate.format('DD/MM/YYYY') : '-';
    };
    const handleOpenExportPdfDialog = (formato: 'PDF' | 'XML') => {
        if (!canSearchNotaServico || loadingExportPdf) return;
        setExportFormat(formato);
        setShowExportPdfDialog(true);
    };
    const handleSelectExportFormat = (formato: 'PDF' | 'XML') => {
        setShowExportOptionsDialog(false);
        handleOpenExportPdfDialog(formato);
    };
    const handleCloseExportPdfDialog = () => {
        if (loadingExportPdf) return;
        setShowExportPdfDialog(false);
    };
    const clearExportPdfResetTimeout = useCallback(() => {
        if (exportPdfResetTimeoutRef.current !== null) {
            window.clearTimeout(exportPdfResetTimeoutRef.current);
            exportPdfResetTimeoutRef.current = null;
        }
    }, []);
    const stopExportPdfProgressSimulation = useCallback(() => {
        if (exportPdfProgressIntervalRef.current !== null) {
            window.clearInterval(exportPdfProgressIntervalRef.current);
            exportPdfProgressIntervalRef.current = null;
        }
    }, []);
    const resetExportPdfProgressState = useCallback(() => {
        clearExportPdfResetTimeout();
        stopExportPdfProgressSimulation();
        resetExportPdfProgress();
    }, [clearExportPdfResetTimeout, stopExportPdfProgressSimulation]);
    const startExportPdfProgressSimulation = useCallback((initializeProgress = true, formato: 'PDF' | 'XML' = 'PDF') => {
        clearExportPdfResetTimeout();
        stopExportPdfProgressSimulation();
        if (initializeProgress) {
            startExportPdfProgress(formato);
        }
        exportPdfProgressIntervalRef.current = window.setInterval(() => {
            advanceExportPdfProgress();
        }, 450);
    }, [clearExportPdfResetTimeout, stopExportPdfProgressSimulation]);
    const handleExportPdfProgress = useCallback((progress: number | null) => {
        updateExportPdfProgress(progress);
    }, []);
    const handleConfirmExportPdf = async () => {
        if (!canSearchNotaServico || loadingExportPdf) return;
        const activeFilters = getActiveFilters();
        const dateParams = mapDateRangeToParams(activeFilters.dateRange);
        const exportPayload: ExportarPdfNfsePayload = {
            ...dateParams
        };

        if (activeFilters.selectedStatusNotaServico) {
            exportPayload.status = [activeFilters.selectedStatusNotaServico];
        }

        if (activeFilters.selectedEmpresa?.id) {
            exportPayload.id_empresa = activeFilters.selectedEmpresa.id;
        }

        if (activeFilters.selectedPessoa?.id) {
            exportPayload.id_cliente = activeFilters.selectedPessoa.id;
        }

        if (!exportPayload.data_hora_inicio || !exportPayload.data_hora_fim) {
            msgs.current?.show({
                severity: 'warn',
                summary: 'Periodo obrigatorio',
                detail: `Selecione uma data inicial e uma data final para exportar o ${exportFormat}.`,
                life: 5000
            });
            return;
        }

        setShowExportPdfDialog(false);
        setLoadingExportPdf(true);
        startExportPdfProgressSimulation(true, exportFormat);

        try {
            const exportar = exportFormat === 'XML' ? exportarXmlNotasServico : exportarPdfNotasServico;
            await exportar(
                exportPayload,
                msgs,
                handleExportPdfProgress
            );
            stopExportPdfProgressSimulation();
            finishExportPdfProgress();
        } finally {
            exportPdfResetTimeoutRef.current = window.setTimeout(() => {
                resetExportPdfProgressState();
                exportPdfResetTimeoutRef.current = null;
            }, 350);
        }
    };
    useEffect(() => {
        const unsubscribe = subscribeToExportPdfProgress((state) => {
            if (state.loading) setExportFormat(state.formato);
            setLoadingExportPdf(state.loading);
            setExportPdfProgressValue(state.progressValue);
            setExportPdfProgressIndeterminate(state.indeterminate);
        });

        if (getExportPdfProgressState().loading) {
            startExportPdfProgressSimulation(false);
        }

        return () => {
            unsubscribe();
            stopExportPdfProgressSimulation();
        };
    }, [startExportPdfProgressSimulation, stopExportPdfProgressSimulation]);
    const handleClearFilters = () => {
        if (!canSearchNotaServico) {
            return;
        }

        const clearedDateRange: DateRangeValue = [null, null];
        setSelectedNotas([]);
        setSelectedEmpresa(null);
        setDraftSelectedEmpresa(null);
        setSelectedPessoa(null);
        setDraftSelectedPessoa(null);
        setSelectedVendedor(null);
        setDraftSelectedVendedor(null);
        setSelectedStatusNotaServico('');
        setDraftSelectedStatusNotaServico('');
        setDateRange(clearedDateRange);
        setDraftDateRange(clearedDateRange);
        handleListNotaServico(0, '', {
            dateRange: clearedDateRange,
            selectedEmpresa: null,
            selectedPessoa: null,
            selectedVendedor: null,
            selectedStatusNotaServico: ''
        });
        setVisible(false);
    };
    const handleRemoveDateRangeFilter = () => {
        if (!canSearchNotaServico) {
            return;
        }

        const nextFilters = {
            dateRange: [null, null] as DateRangeValue,
            selectedEmpresa,
            selectedPessoa,
            selectedVendedor,
            selectedStatusNotaServico
        };

        setDateRange(nextFilters.dateRange);
        setDraftDateRange(nextFilters.dateRange);
        search(nextFilters);
    };
    const handleRemoveEmpresaFilter = () => {
        if (!canSearchNotaServico) {
            return;
        }

        const nextFilters = {
            dateRange,
            selectedEmpresa: null,
            selectedPessoa,
            selectedVendedor,
            selectedStatusNotaServico
        };

        setSelectedEmpresa(null);
        setDraftSelectedEmpresa(null);
        search(nextFilters);
    };
    const handleRemovePessoaFilter = () => {
        if (!canSearchNotaServico) {
            return;
        }

        const nextFilters = {
            dateRange,
            selectedEmpresa,
            selectedPessoa: null,
            selectedVendedor,
            selectedStatusNotaServico
        };

        setSelectedPessoa(null);
        setDraftSelectedPessoa(null);
        search(nextFilters);
    };
    const handleRemoveVendedorFilter = () => {
        if (!canSearchNotaServico) {
            return;
        }

        const nextFilters = {
            dateRange,
            selectedEmpresa,
            selectedPessoa,
            selectedVendedor: null,
            selectedStatusNotaServico
        };

        setSelectedVendedor(null);
        setDraftSelectedVendedor(null);
        search(nextFilters);
    };
    const handleRemoveStatusFilter = () => {
        if (!canSearchNotaServico) {
            return;
        }

        const nextFilters = {
            dateRange,
            selectedEmpresa,
            selectedPessoa,
            selectedVendedor,
            selectedStatusNotaServico: ''
        };

        setSelectedStatusNotaServico('');
        setDraftSelectedStatusNotaServico('');
        search(nextFilters);
    };
    const syncDraftFilters = () => {
        setDraftDateRange(dateRange);
        setDraftSelectedEmpresa(selectedEmpresa);
        setDraftSelectedPessoa(selectedPessoa);
        setDraftSelectedVendedor(selectedVendedor);
        setDraftSelectedStatusNotaServico(selectedStatusNotaServico);
    };
    const handleEmpresaChange = (empresa: CompanyEntity | null) => {
        setDraftSelectedEmpresa(empresa);
    };
    const handlePessoaChange = (pessoa: PessoaEntity | null) => {
        setDraftSelectedPessoa(pessoa);
    };
    const handleEmpresaChangeDialog = (empresa: CompanyEntity | null) => {
        if (empresa?.id === selectedEmpresaDialog?.id) return;

        setSelectedEmpresaDialog(empresa);
        setSelectedPessoaDialog(null);
        setSelectedServicoDialog(null);
        setReloadKeyPessoa((current) => current + 1);
        setReloadKeyServico((current) => current + 1);
        setPrepararOptionsError(null);
        setPrepararNfs(new PrepararNfs({
            id_empresa: empresa?.id ?? 0,
            id_cliente: 0,
            id_servico: 0
        }));
        setErrors((current) => {
            const { selectedCliente, selectedServico, ...remainingErrors } = current;
            return remainingErrors;
        });
    };
    const handleServicoChangeDialog = (servico: ServiceEntity | null) => {
        setSelectedServicoDialog(servico);
        handlePrepararNfsChange('id_servico', servico?.id ?? 0);
    };
    const handlePessoaChangeDialog = (pessoa: PessoaEntity | null) => {
        setSelectedPessoaDialog(pessoa);
        handlePrepararNfsChange('id_cliente', pessoa?.id ?? 0);
    };
    const handlePessoaContrato = (updatedPessoa: PessoaEntity) => {
        setPessoa(updatedPessoa);
    };
    const openCreatePessoaDialog = () => {
        setIsPessoaDialogLoading(true);
        setEditingPessoaId(null);
        setPreloadedPessoa(null);
        setPessoaDialogKey((current) => current + 1);
        setShowModalPessoa(true);
    };
    const openEditPessoaDialog = async (pessoaSelecionada: PessoaEntity) => {
        if (!pessoaSelecionada?.id) {
            return;
        }
        setIsPessoaDialogLoading(true);
        try {
            const pessoaId = String(pessoaSelecionada.id);
            const pessoaPrecarregada = await fetchPessoasById(pessoaId);
            setPreloadedPessoa({
                dataPessoa: pessoaPrecarregada.dataPessoa,
                selectedVendedor: pessoaPrecarregada.selectedVendedor ?? null,
                selectedContrato: pessoaPrecarregada.selectedContrato ?? null,
                selectedEmpresas: pessoaPrecarregada.selectedEmpresas ?? []
            });
            setEditingPessoaId(pessoaId);
            setPessoaDialogKey((current) => current + 1);
            setShowModalPessoa(true);
        } catch (error) {
            console.error('Erro ao pré-carregar cliente/fornecedor para edição:', error);
            setIsPessoaDialogLoading(false);
        }
    };
    const closePessoaDialog = () => {
        setShowModalPessoa(false);
        setEditingPessoaId(null);
        setIsPessoaDialogLoading(true);
        setPreloadedPessoa(null);
    };
    const handlePessoaSaved = async (created: PessoaEntity) => {
        setIsPessoaDialogLoading(true);
        let pessoaAtualizada = created;

        try {
            if (created?.id) {
                const response = await fetchPessoasById(String(created.id));
                pessoaAtualizada = response.dataPessoa;
            }

            setSelectedPessoaDialog(pessoaAtualizada);
            handlePrepararNfsChange('id_cliente', pessoaAtualizada.id);
            setReloadKeyPessoa((current) => current + 1);
        } finally {
            closePessoaDialog();
        }
    };
    const search = async (filters?: { dateRange: DateRangeValue; selectedEmpresa: CompanyEntity | null; selectedPessoa: PessoaEntity | null; selectedVendedor: VendedorEntity | null; selectedStatusNotaServico: string }) => {
        if (!canSearchNotaServico) {
            clearNotaServicoResults();
            return;
        }

        await handleListNotaServico(0, searchTerm, filters);
    };
    const handleApplyFilters = () => {
        if (!canSearchNotaServico) {
            return;
        }

        const nextFilters = {
            dateRange: draftDateRange,
            selectedEmpresa: draftSelectedEmpresa,
            selectedPessoa: draftSelectedPessoa,
            selectedVendedor: draftSelectedVendedor,
            selectedStatusNotaServico: draftSelectedStatusNotaServico
        };
        setDateRange(draftDateRange);
        setSelectedEmpresa(draftSelectedEmpresa);
        setSelectedPessoa(draftSelectedPessoa);
        setSelectedVendedor(draftSelectedVendedor);
        setSelectedStatusNotaServico(draftSelectedStatusNotaServico);
        search(nextFilters);
        setVisible(false);
    };
    const handleDesktopDateRangeSearch = (inicio: Date, fim: Date) => {
        if (!canSearchNotaServico) {
            return;
        }

        const nextDateRange: DateRangeValue = [dayjs(inicio), dayjs(fim)];
        const nextFilters = {
            dateRange: nextDateRange,
            selectedEmpresa,
            selectedPessoa,
            selectedVendedor,
            selectedStatusNotaServico
        };
        setDateRange(nextDateRange);
        setDraftDateRange(nextDateRange);
        search(nextFilters);
    };
    const handleDesktopDateRangeClear = () => {
        if (!canSearchNotaServico) {
            return;
        }
        const clearedDateRange: DateRangeValue = [null, null];
        const nextFilters = {
            dateRange: clearedDateRange,
            selectedEmpresa,
            selectedPessoa,
            selectedVendedor,
            selectedStatusNotaServico
        };
        setDateRange(clearedDateRange);
        setDraftDateRange(clearedDateRange);
        search(nextFilters);
    };
    const handleConfirmPreparaNfs = async () => {
        if (!canCreateNotaServico) {
            return;
        }

        const isValid = validatePrepararNfsDialog();
        if (!isValid) return;
        setLoadingPrepararNfs(true);
        const prepararPayload = new PrepararNfs({
            id_empresa: selectedEmpresaDialog!.id,
            id_cliente: selectedPessoaDialog!.id,
            id_servico: selectedServicoDialog!.id
        });
        const shouldEmitWithoutReview = isEmissaoRapidaNfseAtivaHoje();

        try {
            if (shouldEmitWithoutReview) {
                setShowDialogPreparaNfs(false);
                const emissionResult = await emitirNotaServicoPreparada(prepararPayload, msgs, router);

                // A emissao rapida acontece na propria tela de listagem. Como a rota
                // nao muda, atualizamos a tabela explicitamente para exibir a nova NFS-e.
                if (emissionResult.wasCreated) {
                    await handleListNotaServico(0, searchTermRef.current, activeFiltersRef.current);
                }
                return;
            }

            const query = new URLSearchParams({
                id_empresa: String(selectedEmpresaDialog!.id),
                id_cliente: String(selectedPessoaDialog!.id),
                id_servico: String(selectedServicoDialog!.id)
            });

            setShowDialogPreparaNfs(false);
            router.push(`/notaServico/created?${query.toString()}`);
        } catch (error) {
            msgs.current?.show({
                severity: 'error',
                summary: 'Atenção:',
                detail: 'Não foi possível emitir a NFS-e automaticamente.',
                life: 5000
            });
        } finally {
            setLoadingPrepararNfs(false);
        }
    };
    const handleEmissaoRapidaChange = (checked: boolean) => {
        if (checked) {
            setShowEmissaoRapidaConfirmation(true);
            return;
        }

        setEmissaoRapidaNfseAtivaHoje(false);
        setIsEmissaoRapidaAtiva(false);
    };
    const confirmEmissaoRapida = () => {
        setEmissaoRapidaNfseAtivaHoje(true);
        setIsEmissaoRapidaAtiva(true);
        setShowEmissaoRapidaConfirmation(false);
    };
    const handleServico = (updatedServico: ServiceEntity) => {
        setServico(updatedServico);
    };
    const handleEmpresa = (updatedEmpresa: CompanyEntity) => {
        setEmpresa(updatedEmpresa);
    };
    const openCreateEmpresaDialog = () => {
        setIsEmpresaDialogLoading(true);
        setEditingEmpresaId(null);
        setPreloadedEmpresa(null);
        setEmpresaDialogKey((current) => current + 1);
        setShowModalEmpresa(true);
    };
    const openEditEmpresaDialog = async (empresaSelecionada: CompanyEntity) => {
        if (!empresaSelecionada?.id) {
            return;
        }

        setIsEmpresaDialogLoading(true);
        try {
            const empresaId = String(empresaSelecionada.id);
            const companyFormData = await fetchCompanyFormDataByID(empresaId);
            setPreloadedEmpresa(companyFormData);
            setEditingEmpresaId(empresaId);
            setEmpresaDialogKey((current) => current + 1);
            setShowModalEmpresa(true);
        } catch (error) {
            console.error('Erro ao pré-carregar empresa para edição:', error);
            setIsEmpresaDialogLoading(false);
        } finally {
        }
    };
    const closeEmpresaDialog = () => {
        setShowModalEmpresa(false);
        setEditingEmpresaId(null);
        setIsEmpresaDialogLoading(true);
        setPreloadedEmpresa(null);
    };
    const handleEmpresaSaved = async (created: CompanyEntity) => {
        setIsEmpresaDialogLoading(true);
        let empresaAtualizada = created;

        try {
            if (created?.id) {
                const response = await fetchCompanyDropdownByID(String(created.id));
                if (response) {
                    empresaAtualizada = response;
                }
            }

            setSelectedEmpresaDialog(empresaAtualizada);
            handlePrepararNfsChange('id_empresa', empresaAtualizada.id);
            setReloadKeyEmpresa((current) => current + 1);
        } finally {
            closeEmpresaDialog();
        }
    };
    const openCreateServicoDialog = () => {
        setIsServicoDialogLoading(true);
        setEditingServicoId(null);
        setPreloadedServico(null);
        setServicoDialogKey((current) => current + 1);
        setShowModalServico(true);
    };
    const openEditServicoDialog = async (servicoSelecionado: ServiceEntity) => {
        if (!servicoSelecionado?.id) {
            return;
        }
        setIsServicoDialogLoading(true);
        try {
            const servicoId = String(servicoSelecionado.id);
            const serviceFormData = await fetchServiceFormDataByID(servicoId);
            setPreloadedServico(serviceFormData);
            setEditingServicoId(servicoId);
            setServicoDialogKey((current) => current + 1);
            setShowModalServico(true);
        } catch (error) {
            console.error('Erro ao pré-carregar serviço para edição:', error);
            setIsServicoDialogLoading(false);
        }
    };
    const closeServicoDialog = () => {
        setShowModalServico(false);
        setEditingServicoId(null);
        setIsServicoDialogLoading(true);
        setPreloadedServico(null);
    };
    const handleErrorsChange = (updatedErrors: Record<string, string>) => {
        setErrors(updatedErrors);
    };
    const handleServiceSaved = async (created: ServiceEntity) => {
        setIsServicoDialogLoading(true);
        let servicoAtualizado = created;

        try {
            if (created?.id) {
                const response = await fetchServicesByID(String(created.id));
                servicoAtualizado = response.servico;
            }

            setSelectedServicoDialog(servicoAtualizado);
            handlePrepararNfsChange('id_servico', servicoAtualizado.id);
            setReloadKeyServico((current) => current + 1);
        } finally {
            closeServicoDialog();
        }
    };
    useEffect(() => {
        if (hasRestoredEmpresaFilterRef.current) {
            return;
        }

        hasRestoredEmpresaFilterRef.current = true;

        const restoreSelectedEmpresa = async () => {
            const storedEmpresaId = window.localStorage.getItem(NOTA_SERVICO_EMPRESA_STORAGE_KEY);

            if (!storedEmpresaId) {
                setEmpresaFilterReady(true);
                return;
            }

            const restoredEmpresa = await fetchCompanyDropdownByID(storedEmpresaId);

            if (restoredEmpresa) {
                setSelectedEmpresa(restoredEmpresa);
                setDraftSelectedEmpresa(restoredEmpresa);
            } else {
                window.localStorage.removeItem(NOTA_SERVICO_EMPRESA_STORAGE_KEY);
            }

            setEmpresaFilterReady(true);
        };

        void restoreSelectedEmpresa();
    }, []);
    useEffect(() => {
        if (!empresaFilterReady) {
            return;
        }

        if (selectedEmpresa?.id) {
            window.localStorage.setItem(
                NOTA_SERVICO_EMPRESA_STORAGE_KEY,
                String(selectedEmpresa.id)
            );
            return;
        }

        window.localStorage.removeItem(NOTA_SERVICO_EMPRESA_STORAGE_KEY);
    }, [empresaFilterReady, selectedEmpresa]);
    useEffect(() => {
        searchTermRef.current = searchTerm;
    }, [searchTerm]);
    useEffect(() => {
        activeFiltersRef.current = {
            dateRange,
            selectedEmpresa,
            selectedPessoa,
            selectedVendedor,
            selectedStatusNotaServico
        };
    }, [dateRange, selectedEmpresa, selectedPessoa, selectedStatusNotaServico, selectedVendedor]);
    useEffect(() => {
        if (!showDialogPreparaNfs) return;

        validateFieldsPrepararNfs(prepararNfs, selectedEmpresaDialog, selectedServicoDialog, selectedPessoaDialog, setErrors, msgs);
    }, [prepararNfs, selectedEmpresaDialog, selectedPessoaDialog, selectedServicoDialog, showDialogPreparaNfs]);
    useEffect(() => {
        if (!showDialogPreparaNfs || !isMobile) {
            setIsMobileKeyboardOpen(false);
            return;
        }

        const updateKeyboardState = () => {
            const viewportHeight = window.visualViewport?.height;

            if (!viewportHeight) {
                setIsMobileKeyboardOpen(false);
                return;
            }

            setIsMobileKeyboardOpen(window.innerHeight - viewportHeight > 120);
        };

        updateKeyboardState();
        window.visualViewport?.addEventListener('resize', updateKeyboardState);
        window.visualViewport?.addEventListener('scroll', updateKeyboardState);

        return () => {
            window.visualViewport?.removeEventListener('resize', updateKeyboardState);
            window.visualViewport?.removeEventListener('scroll', updateKeyboardState);
        };
    }, [isMobile, showDialogPreparaNfs]);
    useEffect(() => {
        if (!isMobile) {
            setMobilePageSizeReady(true);
            return;
        }

        const calculateMobilePageSize = () => {
            const wrapper = mobileListWrapperRef.current;

            if (!wrapper) {
                setMobilePageSize((current) => (current === Math.max(pageSize, 1) ? current : Math.max(pageSize, 1)));
                setMobilePageSizeReady(true);
                return;
            }

            const wrapperHeight = wrapper.getBoundingClientRect().height;
            const selectAll = wrapper.querySelector('.nota-servico-mobile-select-all') as HTMLElement | null;
            const cards = Array.from(wrapper.querySelectorAll('.nota-servico-mobile-card')) as HTMLElement[];
            const reservedHeight =
                (selectAll?.getBoundingClientRect().height ?? 0) +
                (selectAll ? NOTA_SERVICO_MOBILE_CARD_GAP : 0);
            const measuredCardHeight =
                cards.length > 0
                    ? Math.max(...cards.map((card) => card.getBoundingClientRect().height))
                    : NOTA_SERVICO_MOBILE_CARD_FALLBACK_HEIGHT;
            const measuredStride =
                cards.length > 1
                    ? cards[1].getBoundingClientRect().top - cards[0].getBoundingClientRect().top
                    : measuredCardHeight + NOTA_SERVICO_MOBILE_CARD_GAP;

            if (wrapperHeight <= 0) {
                setMobilePageSize((current) => (current === Math.max(pageSize, 1) ? current : Math.max(pageSize, 1)));
                setMobilePageSizeReady(true);
                return;
            }

            const availableHeight = Math.max(wrapperHeight - reservedHeight, measuredCardHeight);
            const nextPageSize =
                availableHeight <= measuredCardHeight
                    ? 1
                    : Math.max(
                        1,
                        1 + Math.floor((availableHeight - measuredCardHeight) / measuredStride)
                    );

            setMobilePageSize((current) => (current === nextPageSize ? current : nextPageSize));
            setMobilePageSizeReady(true);
        };

        calculateMobilePageSize();

        const wrapper = mobileListWrapperRef.current;
        const resizeObserver =
            wrapper && typeof ResizeObserver !== 'undefined'
                ? new ResizeObserver(() => {
                    calculateMobilePageSize();
                })
                : null;

        if (wrapper && resizeObserver) {
            resizeObserver.observe(wrapper);
        }

        const handleWindowResize = () => {
            calculateMobilePageSize();
        };

        window.addEventListener('resize', handleWindowResize);

        return () => {
            window.removeEventListener('resize', handleWindowResize);
            resizeObserver?.disconnect();
        };
    }, [isMobile, pageSize, listPaginationNotaServico?.content?.length]);
    useEffect(() => {
        if (!empresaFilterReady) {
            return;
        }

        if (isMobile && !mobilePageSizeReady) {
            return;
        }

        if (!canSearchNotaServico) {
            setSelectedNotas([]);
            setListPaginationNotaServico(buildEmptyNotaServicoPagination(resolvedPageSize));
            setLoading(false);
            return;
        }

        const activeFilters = hasLoadedNotaServicoRef.current
            ? activeFiltersRef.current
            : {
                dateRange: [null, null] as DateRangeValue,
                selectedEmpresa: null,
                selectedPessoa: null,
                selectedVendedor: null,
                selectedStatusNotaServico: ''
            };
        const termo = hasLoadedNotaServicoRef.current ? searchTermRef.current : '';

        handleListNotaServico(0, termo, activeFilters).finally(() => {
            hasLoadedNotaServicoRef.current = true;
        });
    }, [canSearchNotaServico, empresaFilterReady, handleListNotaServico, isMobile, mobilePageSizeReady, resolvedPageSize]);
    useEffect(() => {
        const feedback = consumeNotaServicoFeedback();
        if (!feedback) {
            return;
        }

        // A preferencia se aplica somente ao resumo de uma nota autorizada.
        // Rejeicoes e outros retornos continuam sendo exibidos ao usuario.
        if (feedback.notaAutorizada && shouldHideAuthorizedFeedbackToday()) {
            return;
        }

        setShowRedirectFeedbackMask(true);
        setPendingNotaServicoFeedback(feedback);
    }, []);
    const handleHideAuthorizedFeedbackTodayChange = (checked: boolean) => {
        setHideAuthorizedFeedbackToday(checked);

        if (checked) {
            window.localStorage.setItem(NOTA_SERVICO_HIDE_AUTHORIZED_FEEDBACK_DATE_KEY, getCurrentLocalDateKey());
            return;
        }

        window.localStorage.removeItem(NOTA_SERVICO_HIDE_AUTHORIZED_FEEDBACK_DATE_KEY);
    };
    useEffect(() => {
        if (loading || !pendingNotaServicoFeedback) {
            return;
        }

        if (redirectFeedbackMaskTimeoutRef.current !== null) {
            window.clearTimeout(redirectFeedbackMaskTimeoutRef.current);
        }

        const { notaAutorizada, displayMode: _displayMode, ...messageFeedback } = pendingNotaServicoFeedback;

        msgs.current?.show({
            ...messageFeedback,
            life: 7000
        });

        redirectFeedbackMaskTimeoutRef.current = window.setTimeout(() => {
            setShowRedirectFeedbackMask(false);
            redirectFeedbackMaskTimeoutRef.current = null;
        }, NOTA_SERVICO_REDIRECT_FEEDBACK_MASK_HIDE_DELAY_MS);


        if (notaAutorizada) {
            setAuthorizedNota(notaAutorizada);
            setShowAuthorizedNotaDialog(true);
        }
        setPendingNotaServicoFeedback(null);
    }, [loading, pendingNotaServicoFeedback]);
    useEffect(() => {
        return () => {
            if (redirectFeedbackMaskTimeoutRef.current !== null) {
                window.clearTimeout(redirectFeedbackMaskTimeoutRef.current);
            }
        };
    }, []);
    const hasSelectedDateRange = Boolean(dateRange?.[0] && dateRange?.[1]);
    const appliedFilterItems = [
        {
            label: 'Periodo',
            value: hasSelectedDateRange ? `${formatExportDate(dateRange[0])} ate ${formatExportDate(dateRange[1])}` : null,
            onRemove: handleRemoveDateRangeFilter
        },
        {
            label: 'Empresa',
            value: selectedEmpresa?.razao_social ?? null,
            onRemove: handleRemoveEmpresaFilter
        },
        {
            label: 'Cliente/Fornecedor',
            value: selectedPessoa?.razao_social ?? null,
            onRemove: handleRemovePessoaFilter
        },
        {
            label: 'Vendedor',
            value: selectedVendedor?.razao_social ?? null,
            onRemove: handleRemoveVendedorFilter
        },
        {
            label: 'Status',
            value: selectedStatusNotaServico
                ? DropDownFilterNotaServico.find((option) => option.value === selectedStatusNotaServico)?.label ?? selectedStatusNotaServico
                : null,
            onRemove: handleRemoveStatusFilter
        }
    ];
    const activeFilterCount = appliedFilterItems.filter((item) => item.value).length;
    if (loadingPrepararNfs) {
        return <LoadingScreen loadingText={'Preparando NFS-E...'} />;
    }
    const disableConfirmarPrepararNfs = Object.keys(errors).length > 0 || !selectedEmpresaDialog || !selectedPessoaDialog || !selectedServicoDialog;
    const authorizedNotaEmpresa =
        authorizedNota?.razao_social_empresa ||
        (authorizedNota as any)?.empresa?.razao_social ||
        (authorizedNota as any)?.empresa?.nome_fantasia ||
        authorizedNota?.prestador?.razao_social ||
        '-';
    const authorizedNotaCliente =
        authorizedNota?.razao_social_cliente ||
        (authorizedNota as any)?.cliente?.razao_social ||
        (authorizedNota as any)?.cliente?.nome_fantasia ||
        authorizedNota?.tomador?.razao_social ||
        '-';
    const canDownloadAuthorizedNota = Boolean(authorizedNota?.id);
    const renderNotaServicoSummaryFields = () => {
        if (!canSearchNotaServico) {
            return null;
        }
        return (
            <div className="nota-servico-summary-footer">
                <div className="nota-servico-summary-mini-field">
                    <Input
                        topLabel="Quantidade Notas:"
                        showTopLabel
                        value={notaServicoSummary.issuedCountDisplay}
                        disabled
                        onChange={() => undefined}
                        label=""
                    />
                </div>
                <div className="nota-servico-summary-mini-field">
                    <Input
                        topLabel="Valor Total:"
                        showTopLabel
                        value={notaServicoSummary.totalValueDisplay}
                        disabled
                        onChange={() => undefined}
                        label=""
                    />
                </div>
            </div>
        );
    };
    return (
        <div className="w-full nota-servico-page-shell">
            <ConfirmDialog group={NOTA_SERVICO_DOWNLOAD_CONFIRM_GROUP} draggable={false} />
            <Messages ref={msgs} className="custom-messages" />
            {showRedirectFeedbackMask && (
                <LoadingScreen
                    loadingText="Carregando NFS-e..."
                    overlayOpacity={1}
                />
            )}
            <div className="p-0">
                {isMobile && (
                    <>
                        <div className="card styled-container-main-all-routes p-2">
                            <div className="grid formgrid p-2 w-full nota-servico-mobile-toolbar">
                                    {canSearchNotaServico && (
                                        <div className="col mb-0 nota-servico-mobile-search">
                                            <Input
                                                label="Nome do cliente / N° da NFS-e"
                                                outlined={true}
                                                id="razao_social_cliente"
                                                useRightButton={true}
                                                iconRight="pi pi-search"
                                                onChange={handleSearchChange}
                                                value={searchTerm}
                                                loading={loading}
                                                onClickSearch={() => searchNow(searchTerm)}
                                                topLabel="Pesquisar:"
                                                showTopLabel
                                                noValidationSpace={true}

                                            />
                                        </div>
                                    )}
                                    <div className="col-fixed mb-0 nota-servico-mobile-toolbar-actions">
                                        <div className="container-BTN-Filter-Created nota-servico-mobile-actions">
                                            {canSearchNotaServico && (
                                                <FilterOverlay onOpen={syncDraftFilters} onApply={handleApplyFilters} onClear={handleClearFilters}  showMobileButtonLabel  activeFilterCount={activeFilterCount}>
                                                    <div className="col-12 lg:col-12 ">
                                                        <DateRangePicker
                                                            showTopLabel
                                                            topLabel="Filtar por Data:"
                                                            onClear={() => setDraftDateRange([null, null])}
                                                            onBuscar={(inicio: Date, fim: Date) => {
                                                                setDraftDateRange([dayjs(inicio), dayjs(fim)]);
                                                            }}
                                                        />
                                                    </div>
                                                    <div className="col-12 lg:col-12 ">
                                                        <DropdownSearch<CompanyEntity>
                                                            id="selectedEmpresa"
                                                            selectedItem={draftSelectedEmpresa}
                                                            onItemChange={handleEmpresaChange}
                                                            fetchAllItems={listTheEmpresa}
                                                            fetchFilteredItems={fetchFilteredEmpresa}
                                                            optionLabel="razao_social"
                                                            placeholder="Selecione a Empresa"
                                                            topLabel="Empresa:"
                                                            showTopLabel
                                                            autoLoadAndSelectSingle={false}
                                                        />
                                                    </div>
                                                    <div className="col-12 lg:col-12 ">
                                                        <PessoaDropdownField
                                                            selectedPessoa={draftSelectedPessoa}
                                                            onPessoaChange={handlePessoaChange}
                                                            reloadKey={reloadKeyPessoa}
                                                            hasError={!!errors.selectedPessoa}
                                                            errorMessage={errors.selectedPessoa}
                                                        />
                                                    </div>
                                                    <div className="col-12 lg:col-12">
                                                        <DropdownSearch<VendedorEntity>
                                                            id="selectedVendedor"
                                                            selectedItem={draftSelectedVendedor}
                                                            onItemChange={handleVendedorChange}
                                                            fetchAllItems={listTheVendedor}
                                                            fetchFilteredItems={fetchFilteredVendedor}
                                                            optionLabel="razao_social"
                                                            placeholder="Selecione o Serviço"
                                                            hasError={!!errors.selectedVendedor}
                                                            errorMessage={errors.selectedVendedor}
                                                            topLabel="Vendedor:"
                                                            showTopLabel
                                                        />
                                                    </div>
                                                    <div className="col-12 lg:col-12 ">
                                                        <Dropdown
                                                            id="selectedStatusNotaServico"
                                                            value={draftSelectedStatusNotaServico}
                                                            options={DropDownFilterNotaServico}
                                                            optionLabel="label"
                                                            optionValue="value"
                                                            placeholder="Selecione"
                                                            onChange={(e) => setDraftSelectedStatusNotaServico(e.value)}
                                                            className="custom-multiselect w-full"
                                                            label={''}
                                                            topLabel="Status:"
                                                            showTopLabel
                                                        />
                                                    </div>
                                                </FilterOverlay>
                                            )}
                                            <div className="nota-servico-mobile-buttons">
                                                {canSearchNotaServico && (
                                                    <div className="nota-servico-export-action gap-2">
                                                        {loadingExportPdf && (
                                                            <div className="nota-servico-export-progress" aria-live="polite">
                                                                <span className="nota-servico-export-progress-label">
                                                                    Gerando {exportFormat} para download...
                                                                </span>
                                                                <ProgressBar
                                                                    value={exportPdfProgressIndeterminate ? undefined : exportPdfProgressValue}
                                                                    mode={exportPdfProgressIndeterminate ? 'indeterminate' : 'determinate'}
                                                                    showValue={false}
                                                                />
                                                            </div>
                                                        )}
                                                        <Button
                                                            icon="pi pi-download"
                                                            severity="secondary"
                                                            outlined
                                                            tooltip="Exportar"
                                                            aria-label="Exportar"
                                                            loading={loadingExportPdf}
                                                            disabled={loadingExportPdf}
                                                            onClick={() => setShowExportOptionsDialog(true)}
                                                        />
                                                    </div>
                                                )}
                                                {canCreateNotaServico && <Button icon="pi pi-plus"  onClick={handleNavigate} />}
                                            </div>
                                        </div>
                                        {canUpdateNotaServico && selectedNotas.length > 0 && (
                                            <div className="nota-servico-mobile-batch-action">
                                                <Button
                                                    icon="pi pi-send"
                                                    label={`Emitir selecionadas (${selectedNotas.length})`}
                                                    onClick={handleEmitirNotas}
                                                    loading={isEmittingNotas}
                                                    disabled={isEmittingNotas}
                                                    outlined
                                                    severity="success"
                                                    style={{boxShadow:"none"}}
                                                />
                                            </div>
                                        )}
                                    </div>
                            </div>
                            <AppliedFiltersSummary items={appliedFilterItems} onClear={handleClearFilters} />
                            <div ref={mobileListWrapperRef} className="nota-servico-mobile-list-wrapper mt-2">
                                {canSearchNotaServico ? (
                                    <ListarNotaServico
                                        loading={loading}
                                        listPaginationNotaServico={listPaginationNotaServico}
                                        searchTerm={searchTerm}
                                        selectedNotas={selectedNotas}
                                        setSelectedNotas={handleSelectedNotasChange}
                                        mobileLoadMoreVisible={hasMoreMobileContent(listPaginationNotaServico)}
                                        mobileLoadMoreLoading={loadingMore}
                                        onMobileLoadMore={handleLoadMoreNotaServico}
                                    />
                                ) : (
                                    <div className="p-3">Sem permissao para pesquisar notas fiscais.</div>
                                )}
                            </div>
                            {renderNotaServicoSummaryFields()}
                        </div>
                    </>
                )}
                {isDesktop && (
                    <>
                        <div className="card styled-container-main-all-routes p-2">
                            <div className="scrollable-container">
                                <div className="p-0">
                                <div className="grid formgrid">
                                    {canSearchNotaServico && (
                                        <div className="col-12 lg:col-3 container-input-search-all">
                                            <Input
                                                label="Digite nome do Cliente N° da NFS-e"
                                                outlined={true}
                                                id="razao_social_cliente"
                                                useRightButton={true}
                                                iconRight="pi pi-search"
                                                onChange={handleSearchChange}
                                                value={searchTerm}
                                                loading={loading}
                                                onClickSearch={() => searchNow(searchTerm)}
                                                topLabel="Pesquisar:"
                                                showTopLabel
                                            />
                                        </div>
                                    )}
                                    {canSearchNotaServico && (
                                        <div>
                                            <DateRangePicker
                                                showTopLabel
                                                topLabel="Filtar por Data:"
                                                onClear={handleDesktopDateRangeClear}
                                                onBuscar={(inicio: Date, fim: Date) => {
                                                    handleDesktopDateRangeSearch(inicio, fim);
                                                }}
                                            />
                                        </div>
                                    )}
                                    {canSearchNotaServico && (
                                        <div className="Container-Btn-Filter-Desktop">
                                            <FilterOverlay onOpen={syncDraftFilters} onApply={handleApplyFilters} onClear={handleClearFilters} buttonClassName="Btn-Filter-Desktop" activeFilterCount={activeFilterCount}>
                                                <div className="grid formgrid">
                                                    <div className="col-12 lg:col-12 ">
                                                        <DropdownSearch<CompanyEntity>
                                                            id="selectedEmpresa"
                                                            selectedItem={draftSelectedEmpresa}
                                                            onItemChange={handleEmpresaChange}
                                                            fetchAllItems={listTheEmpresa}
                                                            fetchFilteredItems={fetchFilteredEmpresa}
                                                            optionLabel="razao_social"
                                                            placeholder="Selecione a Empresa"
                                                            topLabel="Empresa:"
                                                            showTopLabel
                                                            autoLoadAndSelectSingle={false}
                                                        />
                                                    </div>
                                                    <div className="col-12 lg:col-12 ">
                                                        <DropdownSearch<PessoaEntity>
                                                            id="selectedPessoa"
                                                            selectedItem={draftSelectedPessoa}
                                                            onItemChange={handlePessoaChange}
                                                            fetchAllItems={listThePessoas}
                                                            fetchFilteredItems={fetchFilteredPessoa}
                                                            optionLabel="razao_social"
                                                            placeholder="Selecione um cliente ou Fornecedor"
                                                            topLabel="Cliente ou fornecedor:"
                                                            showTopLabel
                                                            autoLoadAndSelectSingle={false}
                                                        />
                                                    </div>
                                                    <div className="col-12 lg:col-12">
                                                        <DropdownSearch<VendedorEntity>
                                                            id="selectedVendedor"
                                                            selectedItem={draftSelectedVendedor}
                                                            onItemChange={handleVendedorChange}
                                                            fetchAllItems={listTheVendedor}
                                                            fetchFilteredItems={fetchFilteredVendedor}
                                                            optionLabel="razao_social"
                                                            placeholder="Selecione o Serviço"
                                                            hasError={!!errors.selectedVendedor}
                                                            errorMessage={errors.selectedVendedor}
                                                            topLabel="Vendedor:"
                                                            showTopLabel
                                                            autoLoadAndSelectSingle={false}
                                                        />
                                                    </div>
                                                    <div className="col-12 lg:col-12 ">
                                                        <Dropdown
                                                            id="selectedStatusNotaServico"
                                                            value={draftSelectedStatusNotaServico}
                                                            options={DropDownFilterNotaServico}
                                                            optionLabel="label"
                                                            optionValue="value"
                                                            placeholder="Selecione"
                                                            onChange={(e) => setDraftSelectedStatusNotaServico(e.value)}
                                                            className="custom-multiselect w-full"
                                                            label={''}
                                                            topLabel="Status:"
                                                            showTopLabel
                                                        />
                                                    </div>
                                                </div>
                                            </FilterOverlay>
                                        </div>
                                    )}
                                    <div className="container-button-primary-novo">
                                        <div className="p-2">
                                            {canUpdateNotaServico && selectedNotas.length > 0 && (
                                                <Button
                                                    label={`Emitir ${selectedNotas.length} Nota${selectedNotas.length > 1 ? 's' : ''}`}
                                                    icon="pi pi-send"
                                                    onClick={handleEmitirNotas}
                                                    loading={isEmittingNotas}
                                                    disabled={isEmittingNotas}
                                                    outlined
                                                />
                                            )}
                                        </div>
                                        {canSearchNotaServico && (
                                            <div className="p-2 nota-servico-export-action gap-2">
                                                {loadingExportPdf && (
                                                    <div className="nota-servico-export-progress" aria-live="polite">
                                                        <span className="nota-servico-export-progress-label">
                                                            Gerando {exportFormat} para download...
                                                        </span>
                                                        <ProgressBar
                                                            value={exportPdfProgressIndeterminate ? undefined : exportPdfProgressValue}
                                                            mode={exportPdfProgressIndeterminate ? 'indeterminate' : 'determinate'}
                                                            showValue={false}
                                                        />
                                                    </div>
                                                )}
                                                <Button
                                                    icon="pi pi-file-pdf"
                                                    severity="secondary"
                                                    outlined
                                                    tooltip="Exportar PDF"
                                                    aria-label="Exportar PDF"
                                                    loading={loadingExportPdf && exportFormat === 'PDF'}
                                                    disabled={loadingExportPdf}
                                                    style={{ width: '2.8rem', height: '38px', boxShadow: 'none' }}
                                                    onClick={() => handleOpenExportPdfDialog('PDF')}
                                                />
                                                <Button
                                                    icon="pi pi-code"
                                                    severity="secondary"
                                                    outlined
                                                    tooltip="Exportar XML"
                                                    aria-label="Exportar XML"
                                                    loading={loadingExportPdf && exportFormat === 'XML'}
                                                    disabled={loadingExportPdf}
                                                    style={{ width: '2.8rem', height: '38px', boxShadow: 'none' }}
                                                    onClick={() => handleOpenExportPdfDialog('XML')}
                                                />
                                            </div>
                                        )}
                                        {canCreateNotaServico && (
                                            <div>
                                                <Button label="Emitir" icon="pi pi-plus" onClick={handleNavigate} className="p-button-primary-novo" />
                                            </div>
                                        )}
                                    </div>
                                </div>
                                <AppliedFiltersSummary items={appliedFilterItems} onClear={handleClearFilters} />
                                <div className="mt-3 w-full" >
                                {canSearchNotaServico ? (
                                    <ListarNotaServico
                                        loading={loading}
                                        listPaginationNotaServico={listPaginationNotaServico}
                                        searchTerm={searchTerm}
                                        selectedNotas={selectedNotas}
                                        setSelectedNotas={handleSelectedNotasChange}
                                    />
                                ) : (
                                    <div className="p-3">Sem permissao para pesquisar notas fiscais.</div>
                                    )}
                                </div>
                            </div>
                        </div>
                        {canSearchNotaServico && (
                            <div className="nota-servico-list-footer">
                                <div className="nota-servico-list-footer-paginator">
                                    <CustomPaginator
                                        first={safeNotaPageable.pageNumber * safeNotaPageable.pageSize}
                                        rows={safeNotaPageable.pageSize}
                                        totalRecords={safeNotaPagination.totalElements}
                                        onPageChange={onPageChange}
                                    />
                                </div>
                                <div className="nota-servico-list-footer-summary">
                                    {renderNotaServicoSummaryFields()}
                                </div>
                            </div>
                        )}
                        </div>
                    </>
                )}
                <Dialog
                    header="Nota fiscal emitida"
                    visible={showAuthorizedNotaDialog}
                    className="nota-servico-authorized-dialog"
                    onHide={() => {
                        setShowAuthorizedNotaDialog(false);
                        setAuthorizedNota(null);
                    }}
                    draggable={false}
                    dismissableMask
                    breakpoints={{ '960px': '92vw' }}
                    style={{ width: isMobile ? '95vw' : '40rem' }}
                    footer={
                        <div className="nota-servico-authorized-dialog-footer">
                            <div className="nota-servico-authorized-dialog-actions">
                                {canDownloadAuthorizedNota ? (
                                    <>
                                        {downloadXmlButton(authorizedNota as NfsEntity, msgs, {
                                            label: 'XML',
                                            className: 'p-button-outlined p-button-info nota-servico-authorized-dialog-button nota-servico-authorized-dialog-download-button',
                                            style: {
                                                width: 'auto',
                                                height: 'auto',
                                                boxShadow: 'none'
                                            }
                                        })}
                                        {downloadPdfButton(authorizedNota as NfsEntity, msgs, {
                                            label: 'PDF',
                                            className: 'p-button-outlined nota-servico-authorized-dialog-button nota-servico-authorized-dialog-download-button',
                                            style: {
                                                width: 'auto',
                                                height: 'auto',
                                                boxShadow: 'none'
                                            }
                                        })}
                                        {downloadArquivosButton(authorizedNota as NfsEntity, msgs, {
                                            label: isMobile ? 'XML e PDF' : 'PDF e XML',
                                            className: 'p-button-outlined p-button-success nota-servico-authorized-dialog-button nota-servico-authorized-dialog-download-button',
                                            style: {
                                                width: 'auto',
                                                height: 'auto',
                                                boxShadow: 'none'
                                            }
                                        })}
                                    </>
                                ) : (
                                    <span className="text-sm text-600">Arquivos ainda indisponíveis para download.</span>
                                )}
                            </div>
                            <Button
                                label="Fechar"
                                outlined
                                severity="secondary"
                                className="nota-servico-authorized-dialog-button nota-servico-authorized-dialog-close-button"
                                style={{ boxShadow: 'none' }}
                                onClick={() => {
                                    setShowAuthorizedNotaDialog(false);
                                    setAuthorizedNota(null);
                                }}
                            />

                        </div>
                    }
                >
                    <div className="nota-servico-authorized-dialog-content flex flex-column gap-4 p-2">
                        <div className="flex align-items-center gap-3">
                            <i className="pi pi-check-circle text-green-500" style={{ fontSize: '2rem' }} />
                            <div className="flex flex-column gap-1">
                                <span className="text-xl font-semibold">NFS-e autorizada com sucesso</span>
                                <span className="text-600 text-sm">Confira abaixo os principais dados da nota emitida.</span>
                            </div>
                        </div>
                        <div className="grid">
                            <div className="col-12 md:col-6">
                                <div className="nota-servico-authorized-dialog-card border-1 border-200 border-round-xl p-3 surface-50 h-full">
                                    <span className="text-600 text-sm block mb-2">Nome da empresa</span>
                                    <strong className="nota-servico-authorized-dialog-value block">{authorizedNotaEmpresa}</strong>
                                </div>
                            </div>
                            <div className="col-12 md:col-6">
                                <div className="nota-servico-authorized-dialog-card border-1 border-200 border-round-xl p-3 surface-50 h-full">
                                    <span className="text-600 text-sm block mb-2">Nome do cliente</span>
                                    <strong className="nota-servico-authorized-dialog-value block">{authorizedNotaCliente}</strong>
                                </div>
                            </div>
                            <div className="col-12 md:col-6">
                                <div className="nota-servico-authorized-dialog-card border-1 border-200 border-round-xl p-3 surface-50 h-full">
                                    <span className="text-600 text-sm block mb-2">Data e hora de emissão</span>
                                    <strong className="nota-servico-authorized-dialog-value block">{formatAuthorizedNotaDateTime(authorizedNota?.data_emissao)}</strong>
                                </div>
                            </div>
                            <div className="col-12 md:col-6">
                                <div className="nota-servico-authorized-dialog-card border-1 border-200 border-round-xl p-3 surface-50 h-full">
                                    <span className="text-600 text-sm block mb-2">E-mail do tomador</span>
                                    <strong className="nota-servico-authorized-dialog-value block">{(authorizedNota?.tomador?.contato.email)}</strong>
                                </div>
                            </div>
                            <div className="col-12">
                                <div className="nota-servico-authorized-dialog-card border-1 border-200 border-round-xl p-3 surface-50">
                                    <span className="text-600 text-sm block mb-2">Valor</span>
                                    <strong className="nota-servico-authorized-dialog-value block text-xl">{formatAuthorizedNotaValue(authorizedNota?.total_valor_servico)}</strong>
                                </div>
                            </div>
                        </div>
                        <div className="flex align-items-center gap-2">
    <Checkbox
        inputId="hide-authorized-nota-feedback-today"
        checked={hideAuthorizedFeedbackToday}
        onChange={(event) => handleHideAuthorizedFeedbackTodayChange(Boolean(event.checked))}
    />

    <label
        htmlFor="hide-authorized-nota-feedback-today"
        className="cursor-pointer text-sm line-height-3"
    >
        Não exibir este resumo novamente hoje.
    </label>
</div>
                    </div>
                </Dialog>
                <Dialog
                    header="Preparar NFS-e"
                    visible={showDialogPreparaNfs}
                    className={`nota-servico-preparar-dialog${isMobileKeyboardOpen ? ' nota-servico-preparar-dialog--keyboard-open' : ''}`}
                    contentClassName="nota-servico-preparar-dialog-content"
                    breakpoints={{ '960px': '95vw' }}
                    style={{ width: isMobile ? '95vw' : '500px', maxWidth: '95vw' }}
                    position={isMobileKeyboardOpen ? 'top' : undefined}
                    draggable={false}
                    onHide={handleClosePreparaNfsDialog}
                    footer={
                        <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', padding: '0.5rem' }}>
                            <Button
                                label={isEmissaoRapidaAtiva ? 'Preparar e emitir' : 'Preparar'}
                                style={{ boxShadow: 'none' }}
                                disabled={disableConfirmarPrepararNfs}
                                onClick={handleConfirmPreparaNfs}
                            />
                            <Button
                                label="Cancelar"
                                onClick={handleClosePreparaNfsDialog}
                                outlined
                                severity="secondary"
                                style={{ boxShadow: 'none' }}
                            />
                        </div>
                    }
                >
                    <div className="nota-servico-preparar-dialog-body">
                        {isDesktop &&
                            <>
                                <div className="col-12 lg:col-12">
                                    <EmpresaDropdownField
                                        id="selectedEmpresa"
                                        reloadKey={reloadKeyEmpresa}
                                        reloadAllOnShow={false}
                                        selectedEmpresa={selectedEmpresaDialog}
                                        onEmpresaChange={handleEmpresaChangeDialog}
                                        showAddButton
                                        onAddClick={openCreateEmpresaDialog}
                                        onEditClick={openEditEmpresaDialog}
                                        hasError={!!errors.selectedEmpresa}
                                        errorMessage={errors.selectedEmpresa}
                                        autoLoadAndSelectSingle={showDialogPreparaNfs}
                                    />
                                </div>
                                <div className="col-12 lg:col-12">
                                    <PessoaDropdownField
                                        id="selectedCliente"
                                        reloadKey={reloadKeyPessoa}
                                        selectedPessoa={selectedPessoaDialog}
                                        onPessoaChange={handlePessoaChangeDialog}
                                        showAddButton
                                        onAddClick={openCreatePessoaDialog}
                                        onEditClick={openEditPessoaDialog}
                                        hasError={!!errors.selectedCliente}
                                        errorMessage={errors.selectedCliente}
                                        autoLoadAndSelectSingle={showDialogPreparaNfs && Boolean(selectedEmpresaDialog)}
                                        fetchAllItems={fetchPessoasDaEmpresaSelecionada}
                                        fetchFilteredItems={fetchPessoasDaEmpresaFiltradas}
                                        fetchItemByValue={async (id) => (await fetchPessoasDaEmpresaSelecionada()).find((pessoa) => String(pessoa.id) === String(id)) ?? null}
                                        disabled={!selectedEmpresaDialog || isLoadingPrepararOptions}
                                    />
                                </div>
                                <div className="col-12 lg:col-12">
                                    <ServicoDropdownField
                                        id="selectedServico"
                                        reloadKey={reloadKeyServico}
                                        selectedService={selectedServicoDialog}
                                        onServiceChange={handleServicoChangeDialog}
                                        showAddButton
                                        onAddClick={openCreateServicoDialog}
                                        onEditClick={openEditServicoDialog}
                                        hasError={!!errors.selectedServico}
                                        errorMessage={errors.selectedServico}
                                        autoLoadAndSelectSingle={showDialogPreparaNfs && Boolean(selectedEmpresaDialog)}
                                        fetchAllItems={fetchServicosDaEmpresaSelecionada}
                                        fetchFilteredItems={fetchServicosDaEmpresaFiltrados}
                                        fetchItemByValue={async (id) => (await fetchServicosDaEmpresaSelecionada()).find((servico) => String(servico.id) === String(id)) ?? null}
                                        disabled={!selectedEmpresaDialog || isLoadingPrepararOptions}
                                    />
                                </div>
                                <div className="nota-servico-preparar-dialog-status" aria-live="polite">
                                    {isLoadingPrepararOptions && <small className="text-color-secondary">Carregando opções da empresa...</small>}
                                    {prepararOptionsError && <small className="p-error block">{prepararOptionsError}</small>}
                                </div>
                            </>
                        }
                        {isMobile &&
                            <>
                                <div>
                                    <MobileSearchPicker<CompanyEntity>
                                        selectedItem={selectedEmpresaDialog}
                                        onItemChange={handleEmpresaChangeDialog}
                                        fetchAllItems={listTheEmpresa}
                                        fetchFilteredItems={fetchFilteredEmpresa}
                                        fetchItemsPage={fetchEmpresaMobilePage}
                                        optionValue="id"
                                        topLabel="Empresa:"
                                        loadMoreRows={20}
                                        placeholder="Selecione a Empresa"
                                        dialogTitle="Selecionar a Empresa"
                                        hasError={!!errors.selectedEmpresa}
                                        errorMessage={errors.selectedEmpresa}
                                        onAddClick={openCreateEmpresaDialog}
                                        onEditClick={openEditEmpresaDialog}
                                        dialogPosition={isMobileKeyboardOpen ? 'top' : undefined}
                                        autoLoadAndSelectSingle
                                        optionLabel={'razao_social'}
                                    />
                                </div>
                                <div>
                                    <MobileSearchPicker<PessoaEntity>
                                        key={`preparar-pessoa-${selectedEmpresaDialog?.id ?? 'sem-empresa'}`}
                                        selectedItem={selectedPessoaDialog}
                                        onItemChange={handlePessoaChangeDialog}
                                        fetchAllItems={fetchPessoasDaEmpresaSelecionada}
                                        fetchFilteredItems={fetchPessoasDaEmpresaFiltradas}
                                        loadMoreRows={20}
                                        optionLabel="razao_social"
                                        optionValue="id"
                                        topLabel="Cliente ou Fornecedor:"
                                        placeholder="Selecione o Cliente ou Fornecedor"
                                        dialogTitle="Selecionar Cliente ou Fornecedor"
                                        hasError={!!errors.selectedCliente}
                                        errorMessage={errors.selectedCliente}
                                        onAddClick={openCreatePessoaDialog}
                                        onEditClick={openEditPessoaDialog}
                                        dialogPosition={isMobileKeyboardOpen ? 'top' : undefined}
                                        autoLoadAndSelectSingle={Boolean(selectedEmpresaDialog)}
                                        loadingMessage={isLoadingPrepararOptions ? 'Carregando clientes e fornecedores...' : undefined}
                                        emptyMessage={selectedEmpresaDialog ? 'Nenhum cliente ou fornecedor encontrado para esta empresa.' : 'Selecione uma empresa primeiro.'}
                                    />
                                </div>
                                <div>
                                    <MobileSearchPicker<ServiceEntity>
                                        key={`preparar-servico-${selectedEmpresaDialog?.id ?? 'sem-empresa'}`}
                                        selectedItem={selectedServicoDialog}
                                        onItemChange={handleServicoChangeDialog}
                                        fetchAllItems={fetchServicosDaEmpresaSelecionada}
                                        fetchFilteredItems={fetchServicosDaEmpresaFiltrados}
                                        optionValue="id"
                                        loadMoreRows={20}
                                        topLabel="Serviço:"
                                        placeholder="Selecione o Serviço"
                                        dialogTitle="Selecionar o Serviço"
                                        hasError={!!errors.selectedServico}
                                        errorMessage={errors.selectedServico}
                                        onAddClick={openCreateServicoDialog}
                                        onEditClick={openEditServicoDialog}
                                        dialogPosition={isMobileKeyboardOpen ? 'top' : undefined}
                                        autoLoadAndSelectSingle={Boolean(selectedEmpresaDialog)}
                                        loadingMessage={isLoadingPrepararOptions ? 'Carregando serviços...' : undefined}
                                        emptyMessage={selectedEmpresaDialog ? 'Nenhum serviço encontrado para esta empresa.' : 'Selecione uma empresa primeiro.'}
                                        optionLabel={'descricao'}
                                    />
                                </div>
                                <div className="nota-servico-preparar-dialog-status" aria-live="polite">
                                    {isLoadingPrepararOptions && <small className="text-color-secondary">Carregando opções da empresa...</small>}
                                    {prepararOptionsError && <small className="p-error block">{prepararOptionsError}</small>}
                                </div>
                            </>
                        }
                        <section className="nota-servico-emissao-rapida-card nota-servico-preparar-emissao-rapida" aria-labelledby="emissao-rapida-title">
                            <div className="nota-servico-emissao-rapida-icon" aria-hidden="true">
                                <i className="pi pi-bolt" />
                            </div>
                            <div className="nota-servico-emissao-rapida-content">
                                <strong id="emissao-rapida-title">Agilize suas próximas emissões</strong>
                                <div className="flex align-items-center gap-2 mt-1">
                                    <Checkbox
                                        inputId="emissao-rapida-nfse"
                                        checked={isEmissaoRapidaAtiva}
                                        onChange={(event) => handleEmissaoRapidaChange(Boolean(event.checked))}
                                    />
                                    <label htmlFor="emissao-rapida-nfse" className="cursor-pointer font-medium">
                                        Emitir próximas notas sem revisão
                                    </label>
                                </div>
                                <p>Válido somente hoje. As próximas notas serão preparadas e emitidas diretamente.</p>
                            </div>
                        </section>
                    </div>
                </Dialog>
                <Dialog
                    header={
                        <div className="nota-servico-emissao-rapida-confirmation-header">
                            <span className="nota-servico-emissao-rapida-confirmation-header-icon" aria-hidden="true">
                                <i className="pi pi-bolt" />
                            </span>
                            <span>
                                <strong>Ativar emissão sem revisão?</strong>
                                <small>Válido somente até o fim do dia</small>
                            </span>
                        </div>
                    }
                    visible={showEmissaoRapidaConfirmation}
                    className="nota-servico-emissao-rapida-confirmation-dialog"
                    onHide={() => setShowEmissaoRapidaConfirmation(false)}
                    draggable={false}
                    dismissableMask
                    breakpoints={{ '960px': '92vw' }}
                    style={{ width: '34rem', maxWidth: '95vw' }}
                    footer={
                        <div className="nota-servico-emissao-rapida-confirmation-actions">
                            <Button label="Ativar hoje" icon="pi pi-bolt" onClick={confirmEmissaoRapida} style={{ boxShadow: 'none' }} />
                            <Button
                                label="Cancelar"
                                outlined
                                severity="secondary"
                                onClick={() => setShowEmissaoRapidaConfirmation(false)}
                                style={{ boxShadow: 'none' }}
                            />
                        </div>
                    }
                >
                    <div className="nota-servico-emissao-rapida-confirmation-content">
                        <div className="emissao-rapida-alert">
                            <span className="emissao-rapida-alert-icon" aria-hidden="true">
                                <i className="pi pi-exclamation-triangle" />
                            </span>
                            <div>
                                <strong>ATENÇÃO: emissão direta de NFS-e</strong>
                                <p>Ao ativar esta função, você não poderá revisar ou alterar os dados da nota antes da emissão.</p>
                            </div>
                        </div>
                        <div className="emissao-rapida-orientacoes">
                            <span className="emissao-rapida-orientacoes-title">Nas próximas emissões</span>
                            <ul>
                                <li><i className="pi pi-building" aria-hidden="true" />A empresa selecionada será usada na emissão.</li>
                                <li><i className="pi pi-user" aria-hidden="true" />O cliente ou fornecedor será usado sem conferência intermediária.</li>
                                <li><i className="pi pi-briefcase" aria-hidden="true" />O serviço selecionado será preparado e emitido automaticamente.</li>
                            </ul>
                            <p className="emissao-rapida-orientacoes-note"><i className="pi pi-info-circle" aria-hidden="true" />Confira atentamente todas as seleções antes de continuar.</p>
                        </div>
                    </div>
                </Dialog>
                <Dialog
                    header="Exportar NFS-e"
                    visible={showExportOptionsDialog}
                    onHide={() => setShowExportOptionsDialog(false)}
                    draggable={false}
                    modal
                    style={{ width: 'min(28rem, calc(100vw - 2rem))' }}
                >
                    <div className="flex flex-column gap-3 pt-2">
                        <span className="text-600">Escolha o formato do arquivo para exportação.</span>
                        <Button
                            label="Exportar PDF"
                            icon="pi pi-file-pdf"
                            severity="secondary"
                            outlined
                            className="w-full justify-content-start"
                            onClick={() => handleSelectExportFormat('PDF')}
                        />
                        <Button
                            label="Exportar XML"
                            icon="pi pi-code"
                            severity="secondary"
                            outlined
                            className="w-full justify-content-start"
                            onClick={() => handleSelectExportFormat('XML')}
                        />
                    </div>
                </Dialog>
                <DialogFilter
                    header={`Confirmar exportação ${exportFormat}`}
                    visible={showExportPdfDialog}
                    onHide={handleCloseExportPdfDialog}
                    onSave={handleConfirmExportPdf}
                    onCancel={handleCloseExportPdfDialog}
                    saveLabel="Confirmar"
                    cancelLabel="Cancelar"
                    showSaveButton
                    showCancelButton
                    saveDisabled={loadingExportPdf || !dateRange?.[0] || !dateRange?.[1]}
                    cancelDisabled={loadingExportPdf}
                    width="32rem"
                >
                    <div className="flex flex-column gap-4 p-4">
                        <div className="flex align-items-center gap-2">
                            <i className={exportFormat === 'PDF' ? 'pi pi-file-pdf text-red-500' : 'pi pi-code text-blue-500'} style={{ fontSize: '2rem' }} />
                            <div className="flex flex-column">
                                <span className="text-xl font-semibold">Exportação de {exportFormat}</span>
                                <span className="text-600 text-sm">Confirme o período que será utilizado na exportação.</span>
                            </div>
                        </div>
                        <div className="border-1 border-200 border-round-xl p-4 surface-50">
                            <div className="flex flex-column gap-3">
                                <div className="flex justify-content-between align-items-center">
                                    <span className="font-medium text-700">Data inicial</span>
                                    <span className="font-semibold">{formatExportDate(dateRange?.[0])}</span>
                                </div>
                                <div className="flex justify-content-between align-items-center">
                                    <span className="font-medium text-700">Data final</span>
                                    <span className="font-semibold">{formatExportDate(dateRange?.[1])}</span>
                                </div>
                            </div>
                        </div>
                       <span className="text-600 text-sm">É necessário selecionar uma Data inicial e Data final para exportação.</span>

                    </div>
                </DialogFilter>
                <DialogFilter
                    header={editingEmpresaId ? 'Editar Empresa' : 'Adicionar Empresa'}
                    visible={showModalEmpresa}
                    onHide={closeEmpresaDialog}
                    loading={isEmpresaDialogLoading}
                    loadingText={editingEmpresaId ? 'Carregando informações da Empresa...' : 'Abrindo cadastro de Empresa...'}
                >
                    <FormEmpresaCreated
                        key={`${editingEmpresaId ?? 'novo'}-${empresaDialogKey}`}
                        msgs={msgs}
                        empresa={empresa}
                        initialId={editingEmpresaId}
                        preloadedEmpresa={preloadedEmpresa}
                        setEmpresa={setEmpresa}
                        onEmpresaChange={handleEmpresa}
                        onErrorsChange={handleErrorsChange}
                        redirectAfterSave={false}
                        onSaved={handleEmpresaSaved}
                        onLoadingChange={setIsEmpresaDialogLoading}
                        onClose={closeEmpresaDialog}
                        showBTNPGCreatedDialog
                        onBackClick={closeEmpresaDialog}
                    />
                </DialogFilter>
                <DialogFilter
                    header={editingPessoaId ? 'Editar Cliente ou Fornecedor' : 'Adicionar Cliente ou Fornecedor'}
                    visible={showModalPessoa}
                    onHide={closePessoaDialog}
                    className="nota-servico-pessoa-dialog"
                    loading={isPessoaDialogLoading}
                    loadingText={editingPessoaId ? 'Carregando informações do Cliente ou Fornecedor...' : 'Abrindo cadastro de Cliente ou Fornecedor...'}
                >
                    <FormCreatedPessoa
                        key={`${editingPessoaId ?? 'novo'}-${pessoaDialogKey}`}
                        msgs={msgs}
                        pessoa={pessoa}
                        initialId={editingPessoaId}
                        preloadedPessoa={preloadedPessoa}
                        setPessoa={setPessoa}
                        onPessoaChange={handlePessoaContrato}
                        onErrorsChange={() => { }}
                        redirectAfterSave={false}
                        onSaved={handlePessoaSaved}
                        onLoadingChange={setIsPessoaDialogLoading}
                        onClose={closePessoaDialog}
                        showBTNPGCreatedDialog
                        onBackClick={closePessoaDialog}
                    />
                </DialogFilter>
                <DialogFilter
                    header={editingServicoId ? 'Editar Serviço' : 'Adicionar Serviço'}
                    visible={showModalServico}
                    onHide={closeServicoDialog}
                    loading={isServicoDialogLoading}
                    loadingText={editingServicoId ? 'Carregando informações do Serviço...' : 'Abrindo cadastro de Serviço...'}
                >
                    <FormCreatedServico
                        key={`${editingServicoId ?? 'novo'}-${servicoDialogKey}`}
                        msgs={msgs}
                        servico={servico}
                        initialId={editingServicoId}
                        preloadedServico={preloadedServico}
                        setServico={setServico}
                        onServicoChange={handleServico}
                        onErrorsChange={handleErrorsChange}
                        redirectAfterSave={false}
                        onSaved={handleServiceSaved}
                        onLoadingChange={setIsServicoDialogLoading}
                        onClose={closeServicoDialog}
                        showBTNPGCreatedDialog
                        onBackClick={closeServicoDialog}
                    />
                </DialogFilter>
            </div>
        </div>
    );
};
export default NotaServico;

