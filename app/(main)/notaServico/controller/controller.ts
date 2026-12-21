import axios from 'axios';
import api from '@/app/services/api';
import { getToken } from '@/app/services/token';
import { Messages } from 'primereact/messages';
import { NfsEntity, PrepararNfs } from '@/app/entity/NfsEntity';
import { EnderecoEntity } from '@/app/entity/enderecoEntity';
import { DetalPrestadorEntity } from '@/app/entity/CompanyEntity';
import { ContatoEntity, DetalTomadorEntity } from '@/app/entity/PessoaEntity';
import { mapDateRangeToParams } from '@/app/components/calendarComponent/controller';
import { DetalPrestadorValoresEntity, DetalServiceEntity } from '@/app/entity/ServiceEntity';
import { createEmptyNfse, CreatedNotaServicoResult, ExportarPdfNfsePayload, ListNotaServicoParams, NotaFiscalParams, NotaFiscalQueryParams, NotaServicoFeedback } from '../types/notaServico';
import { AppRouterInstance } from 'next/dist/shared/lib/app-router-context.shared-runtime';

const NOTA_SERVICO_FEEDBACK_KEY = 'notaServicoFeedback';
const inflightNotaServicoRequests = new Map<string, Promise<any>>();
const MOBILE_DOWNLOAD_USER_AGENT_REGEX = /Android|webOS|iPhone|iPad|iPod|IEMobile|Opera Mini/i;
const MOBILE_DOWNLOAD_ROUTE = '/api/nfse-download';
const MOBILE_PDF_VIEW_ROUTE = '/api/nfse-view';

type MobileNotaDownloadKind = 'pdf' | 'xml' | 'arquivos';
type PendingDownloadTarget = {
    targetName: string;
    cleanup: () => void;
};

const logNfseEmissionBackendError = (error: unknown) => {
    if (axios.isAxiosError(error)) {
        console.groupCollapsed('[notaServico] Erro ao emitir NFS-e (backend)');
        console.error('Detalhes da requisição:', {
            status: error.response?.status,
            statusText: error.response?.statusText,
            method: error.config?.method?.toUpperCase(),
            url: error.config?.url,
            message: error.message,
            code: error.code
        });
        console.error('Resposta recebida do backend:', error.response?.data);
        console.error('Erro original:', error);
        console.groupEnd();
        return;
    }

    console.error('[notaServico] Erro inesperado ao emitir NFS-e:', error);
};


const extractBackendErrorMessage = (data: any, fallback: string): string => {
    if (!data) {
        return fallback;
    }

    if (typeof data === 'string') {
        return data.trim() || fallback;
    }

    if (typeof data?.message === 'string' && data.message.trim()) {
        return data.message.trim();
    }

    if (typeof data?.mensagem === 'string' && data.mensagem.trim()) {
        return data.mensagem.trim();
    }

    if (Array.isArray(data?.errors)) {
        const firstError = data.errors.find((item: unknown) => typeof item === 'string' && item.trim());
        if (firstError) {
            return firstError.trim();
        }
    }

    return fallback;
};
const extractAxiosBlobErrorMessage = async (error: unknown, fallback: string): Promise<string> => {
    if (!axios.isAxiosError(error)) {
        return fallback;
    }
    const responseData = error.response?.data;
    if (responseData instanceof Blob) {
        try {
            const rawText = await responseData.text();

            if (!rawText.trim()) {
                return fallback;
            }

            try {
                return extractBackendErrorMessage(JSON.parse(rawText), fallback);
            } catch {
                return extractBackendErrorMessage(rawText, fallback);
            }
        } catch {
            return fallback;
        }
    }

    return extractBackendErrorMessage(responseData, fallback);
};
const normalizeOptionalNumberToZero = (value: unknown): number => {
    if (value === null || value === undefined || value === '') {
        return 0;
    }
    if (typeof value === 'string') {
        const normalized = Number(value.replace(',', '.'));
        return Number.isFinite(normalized) ? normalized : 0;
    }
    const normalized = Number(value);
    return Number.isFinite(normalized) ? normalized : 0;
};
const normalizeNotaServicoListPayload = (data: any) => {
    if (!data || typeof data !== 'object' || !data.notas || typeof data.notas !== 'object') {
        return data;
    }

    return {
        ...data,
        ...data.notas,
        notas: data.notas
    };
};
const sanitizeDownloadFileNamePart = (value?: string | null): string => {
    const normalizedValue = (value ?? '')
        .trim()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[\\/:*?"<>|]/g, '')
        .replace(/\s+/g, ' ')
        .trim();

    return normalizedValue;
};
const isMobileDownloadBrowser = (): boolean => {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') {
        return false;
    }

    const matchesMobileViewport = typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 868px)').matches;
    const matchesCoarsePointer = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    const hasTouchPoints = typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 0;
    const matchesMobileUserAgent = MOBILE_DOWNLOAD_USER_AGENT_REGEX.test(navigator.userAgent);

    return matchesMobileViewport || matchesMobileUserAgent || (matchesCoarsePointer && hasTouchPoints);
};
const openPendingDownloadTarget = (): PendingDownloadTarget | null => {
    if (!isMobileDownloadBrowser()) {
        return null;
    }

    const targetName = `nfse-download-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    try {
        const iframe = document.createElement('iframe');
        iframe.name = targetName;
        iframe.setAttribute('aria-hidden', 'true');
        iframe.style.display = 'none';

        const cleanup = () => {
            if (iframe.parentNode) {
                iframe.parentNode.removeChild(iframe);
            }
        };

        document.body.appendChild(iframe);

        window.setTimeout(() => {
            cleanup();
        }, 120_000);

        iframe.addEventListener('load', () => {
            try {
                const responseText = iframe.contentDocument?.body?.textContent?.trim();

                if (responseText) {
                    console.warn('Retorno do download mobile:', responseText);
                }
            } catch {
            }
        });

        return {
            targetName,
            cleanup
        }
    } catch (error) {
        console.warn('Nao foi possivel preparar o alvo oculto de download no mobile.', error);
        return null;
    }
};
const submitMobileDownloadForm = ({
    notaId,
    kind,
    fileName,
    token,
    targetName
}: {
    notaId: string | number;
    kind: MobileNotaDownloadKind;
    fileName: string;
    token: string;
    targetName: string;
}) => {
    const form = document.createElement('form');
    form.method = 'POST';
    form.action = MOBILE_DOWNLOAD_ROUTE;
    form.target = targetName;
    form.style.display = 'none';

    const fields: Record<string, string> = {
        notaId: String(notaId),
        kind,
        fileName,
        token
    };

    Object.entries(fields).forEach(([name, value]) => {
        const input = document.createElement('input');
        input.type = 'hidden';
        input.name = name;
        input.value = value;
        form.appendChild(input);
    });

    document.body.appendChild(form);
    form.submit();
    form.remove();
};
const openMobilePdfViewTarget = () => {
    const targetName = `nfse-view-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    try {
        const windowRef = window.open('', targetName);

        if (windowRef?.document?.body) {
            windowRef.document.title = 'Abrindo nota...';
            windowRef.document.body.innerHTML = '<p style="font-family: Arial, sans-serif; padding: 16px;">Abrindo nota para visualizacao...</p>';
        }

        return {
            targetName,
            windowRef
        };
    } catch (error) {
        console.warn('Nao foi possivel abrir a nova aba de visualizacao da nota.', error);
        return null;
    }
};
const submitMobilePdfViewForm = ({
    notaId,
    fileName,
    token,
    targetName
}: {
    notaId: string | number;
    fileName: string;
    token: string;
    targetName: string;
}) => {
    const form = document.createElement('form');
    form.method = 'POST';
    form.action = MOBILE_PDF_VIEW_ROUTE;
    form.target = targetName;
    form.style.display = 'none';

    const fields: Record<string, string> = {
        notaId: String(notaId),
        fileName,
        token
    };

    Object.entries(fields).forEach(([name, value]) => {
        const input = document.createElement('input');
        input.type = 'hidden';
        input.name = name;
        input.value = value;
        form.appendChild(input);
    });

    document.body.appendChild(form);
    form.submit();
    form.remove();
};
const handleMobilePdfView = async (
    nota: NfsEntity,
    msgs: React.RefObject<Messages | null>
): Promise<boolean> => {
    if (!isMobileDownloadBrowser()) {
        return false;
    }

    const fileName = `${sanitizeDownloadFileNamePart(nota.razao_social_cliente) || `nfse-${nota.id}`}.pdf`;
    const viewTarget = openMobilePdfViewTarget();
    const targetName = viewTarget?.targetName ?? '_blank';

    if (!viewTarget?.windowRef) {
        msgs.current?.show({
            severity: 'warn',
            summary: 'Aviso',
            detail: 'O navegador bloqueou a abertura automatica da nota. Permita pop-ups para visualizar o PDF.',
            life: 6000
        });
        return true;
    }

    try {
        const token = await getToken();

        if (!token) {
            throw new Error('Sessao expirada');
        }

        submitMobilePdfViewForm({
            notaId: nota.id,
            fileName,
            token,
            targetName
        });

        return true;
    } catch (error) {
        viewTarget.windowRef.close();
        console.error('Erro ao abrir visualizacao mobile da nota:', error);
        msgs.current?.show({
            severity: 'error',
            summary: 'AtenÃ§Ã£o:',
            detail: 'NÃ£o foi possÃ­vel abrir o PDF da nota.',
            life: 5000
        });
        return true;
    }
};
const startMobileNotaDownload = async ({
    notaId,
    kind,
    fileName,
    msgs
}: {
    notaId: string | number;
    kind: MobileNotaDownloadKind;
    fileName: string;
    msgs: React.RefObject<Messages | null>;
}): Promise<boolean> => {
    if (!isMobileDownloadBrowser()) {
        return false;
    }

    const pendingTarget = openPendingDownloadTarget();
    const targetName = pendingTarget?.targetName ?? '_self';

    try {
        const token = await getToken();
        if (!token) {
            throw new Error('Sessao expirada');
        }
        submitMobileDownloadForm({
            notaId,
            kind,
            fileName,
            token,
            targetName
        });
      
    } catch (error) {
        pendingTarget?.cleanup();
        console.error('Erro ao iniciar download mobile da nota:', error);
        msgs.current?.show({
            severity: 'error',
            summary: 'Atencao:',
            detail: 'Nao foi possivel iniciar o download da nota no celular. Tente novamente em instantes.',
            life: 6000
        });
    }

    return true;
};
const releaseObjectUrl = (objectUrl: string, delay = 60_000) => {
    window.setTimeout(() => {
        window.URL.revokeObjectURL(objectUrl);
    }, delay);
};
const triggerBlobDownload = (
    blob: Blob,
    fileName: string
): void => {
    const fileUrl = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = fileUrl;
    link.setAttribute('download', fileName);
    link.rel = 'noopener noreferrer';

    document.body.appendChild(link);
    link.click();
    link.remove();
    releaseObjectUrl(fileUrl);
};
const extractNotaServicoStatus = (data: any): string => {
    const status = data?.status_nota ?? data?.nfse?.status_nota ?? data?.dados_emissao?.status_nota ?? data?.dados_emissao?.nfse?.status_nota;

    return typeof status === 'string' ? status.trim().toUpperCase() : '';
};
const extractNotaServicoPayload = (data: any): Partial<NfsEntity> | null => {
    if (!data || typeof data !== 'object') {
        return null;
    }

    const payload = data?.dados_emissao?.nfse ?? data?.nfse ?? data;

    if (!payload || typeof payload !== 'object') {
        return null;
    }

    const empresaResumo = payload.empresa ?? data?.empresa ?? {};
    const clienteResumo = payload.cliente ?? data?.cliente ?? {};
    const prestador = payload.prestador ?? data?.prestador ?? {};
    const tomador = payload.tomador ?? data?.tomador ?? {};
    const contato = tomador?.contato ?? {};

    return {
        ...payload,
        id: payload.id ?? payload.id_nfse ?? data?.id ?? data?.id_nfse,
        status_nota: payload.status_nota ?? data?.status_nota ?? data?.dados_emissao?.status_nota,
        data_emissao: payload.data_emissao ?? data?.data_emissao ?? data?.dados_emissao?.data_emissao,
        razao_social_empresa:
            payload.razao_social_empresa ??
            empresaResumo?.razao_social ??
            empresaResumo?.nome_fantasia ??
            prestador?.razao_social ??
            data?.razao_social_empresa,
        razao_social_cliente:
            payload.razao_social_cliente ??
            clienteResumo?.razao_social ??
            clienteResumo?.nome_fantasia ??
            tomador?.razao_social ??
            data?.razao_social_cliente,
        total_valor_servico: payload.total_valor_servico ?? payload.servico?.valores?.valor_servico ?? data?.total_valor_servico,
        prestador: {
            ...prestador,
            razao_social:
                prestador?.razao_social ??
                empresaResumo?.razao_social ??
                empresaResumo?.nome_fantasia ??
                '',
            nome_fantasia:
                prestador?.nome_fantasia ??
                empresaResumo?.nome_fantasia ??
                empresaResumo?.razao_social ??
                ''
        },
        tomador: {
            ...tomador,
            razao_social:
                tomador?.razao_social ??
                clienteResumo?.razao_social ??
                clienteResumo?.nome_fantasia ??
                '',
            contato: {
                ...contato,
                email:
                    contato?.email ??
                    tomador?.email ??
                    clienteResumo?.email ??
                    data?.tomador?.contato?.email ??
                    data?.tomador?.email ??
                    ''
            }
        }
    };
};
const persistNotaServicoFeedback = (feedback: NotaServicoFeedback) => {
    if (typeof window === 'undefined') {
        return;
    }

    window.sessionStorage.setItem(NOTA_SERVICO_FEEDBACK_KEY, JSON.stringify(feedback));
};
export const consumeNotaServicoFeedback = (): NotaServicoFeedback | null => {
    if (typeof window === 'undefined') {
        return null;
    }
    const rawFeedback = window.sessionStorage.getItem(NOTA_SERVICO_FEEDBACK_KEY);
    if (!rawFeedback) {
        return null;
    }
    window.sessionStorage.removeItem(NOTA_SERVICO_FEEDBACK_KEY);
    try {
        return JSON.parse(rawFeedback) as NotaServicoFeedback;
    } catch (error) {
        return null;
    }
};
export const normalizeNfseServiceValores = (valores?: Partial<DetalPrestadorValoresEntity> | null): DetalPrestadorValoresEntity =>
    new DetalPrestadorValoresEntity({
        base_calculo: normalizeOptionalNumberToZero(valores?.base_calculo),
        valor_servico: normalizeOptionalNumberToZero(valores?.valor_servico),
        aliquota_iss: normalizeOptionalNumberToZero(valores?.aliquota_iss),
        aliquota_deducoes: normalizeOptionalNumberToZero(valores?.aliquota_deducoes),
        aliquota_pis: normalizeOptionalNumberToZero(valores?.aliquota_pis),
        aliquota_cofins: normalizeOptionalNumberToZero(valores?.aliquota_cofins),
        aliquota_inss: normalizeOptionalNumberToZero(valores?.aliquota_inss),
        aliquota_ir: normalizeOptionalNumberToZero(valores?.aliquota_ir),
        aliquota_csll: normalizeOptionalNumberToZero(valores?.aliquota_csll),
        aliquota_outras_retencoes: normalizeOptionalNumberToZero(valores?.aliquota_outras_retencoes),
        percentual_desconto_incondicionado: normalizeOptionalNumberToZero(valores?.percentual_desconto_incondicionado),
        percentual_desconto_condicionado: normalizeOptionalNumberToZero(valores?.percentual_desconto_condicionado)
});
export const fetchNotaServico = async (params: NotaFiscalParams, msgs?: any) => {
    try {
        const searchParams = new URLSearchParams();

        Object.entries(params).forEach(([key, value]) => {
            if (value != null && value !== '') {
                searchParams.append(key, String(value));
            }
        });

        const requestKey = searchParams.toString();
        const existingRequest = inflightNotaServicoRequests.get(requestKey);
        if (existingRequest) {
            return await existingRequest;
        }

        const requestPromise = api
            .get(`/nfse?${requestKey}`)
            .then((response) => {
                const normalizedResponse = normalizeNotaServicoListPayload(response.data);
                console.log('Response :', response.data);
                return normalizedResponse;
            })
            .finally(() => {
                inflightNotaServicoRequests.delete(requestKey);
            });

        inflightNotaServicoRequests.set(requestKey, requestPromise);
        return await requestPromise;
    } catch (error: any) {
        console.error('Erro ao buscar notas fiscais:', error);
        if (error.response?.status === 403) {
            msgs?.current?.show({
                severity: 'warn',
                summary: 'Acesso negado',
                detail: 'Você não possui permissão para visualizar notas fiscais.',
                life: 6000
            });
            return {
                content: [],
                pageable: {
                    pageNumber: 0,
                    pageSize: 10
                },
                totalElements: 0,
                totalPages: 0,
                last: true,
                first: true,
                empty: true
            };
        }
        if (error.response) {
            msgs?.current?.show({
                severity: 'error',
                summary: 'Atenção:',
                detail: error.response?.data?.mensagem || 'Não foi possível carregar as notas fiscais.',
                life: 5000
            });
        } else {
            msgs?.current?.show({
                severity: 'error',
                summary: 'Atenção:',
                detail: error.message || 'Ocorreu um erro inesperado ao carregar as notas fiscais.',
                life: 5000
            });
        }
        return {
            content: [],
            pageable: {
                pageNumber: 0,
                pageSize: 10
            },
            totalElements: 0,
            totalPages: 0,
            last: true,
            first: true,
            empty: true
        };
    }
};
export const listNotaServico = async (params: ListNotaServicoParams, msgs?: any) => {
    const dateParams = mapDateRangeToParams(params.dateRange);
    const query: NotaFiscalQueryParams = {
        page: params.page,
        size: params.size,
        termo: params.termo ?? '',
        status: params.status,
        id_empresa: params.id_empresa ?? undefined,
        id_cliente: params.id_cliente ?? undefined,
        id_vendedor: params.id_vendedor ?? undefined,
        sort: 'dataEmissao,desc',
        ...dateParams
    };

    return await fetchNotaServico(query, msgs);
};
export const fetchNotaServicoByID = async (id: string | number) => {
    try {
        const response = await api.get(`/nfse/${id}`);
        return response.data;
    } catch (error) {
        console.error('Erro ao buscar NFS-e por ID:', error);
        throw error;
    }
};
export const prepararCorrecaoNotaServico = async (params: { referencia?: string | null; id?: string | number | null }, msgs?: any) => {
    try {
        const payload = params.referencia ? { referencia: params.referencia } : { id: params.id };
        const response = await api.post('/nfse/preparar-emissao', payload);
        return response.data;
    } catch (error: any) {
        console.error('Erro ao preparar correcao da NFS-e:', error);

        msgs?.current?.show({
            severity: 'error',
            summary: 'Atenção:',
            detail: error.response?.data?.message || error.response?.data?.mensagem || 'Nao foi possivel carregar os dados da NFS-e para correcao.',
            life: 5000
        });

        throw error;
    }
};
export const prepararNotaServico = async (prepararNfs: PrepararNfs, msgs: any) => {
    try {
        const response = await api.post('/nfse/preparar-emissao', prepararNfs);
        console.log('[notaServico] Resposta do backend apos preparar nota:', response.data);
        return response.data;
    } catch (error) {
        console.error('Erro ao preparar NFS-e:', error);
        if (axios.isAxiosError(error)) {
            const msg = error.response?.data?.message || 'Erro ao preparar NFS-e.';
            msgs.current?.show({
                severity: 'error',
                summary: 'Atenção:',
                detail: msg,
                life: 5000
            });
            return;
        }

        msgs.current?.show({
                severity: 'error',
                summary: 'Atenção:',
                detail: 'Erro inesperado ao preparar NFS-e.',
                life: 5000
            });
    }
};

const buildEnderecoParaEmissao = (endereco?: Partial<EnderecoEntity> | null) =>
    new EnderecoEntity({
        cep: endereco?.cep ?? '',
        logradouro: endereco?.logradouro ?? '',
        complemento: endereco?.complemento ?? '',
        numero: endereco?.numero ?? '',
        bairro: endereco?.bairro ?? '',
        municipio: endereco?.municipio ?? '',
        codigo_municipio: endereco?.codigo_municipio ?? '',
        codigo_pais: endereco?.codigo_pais ?? '',
        nome_pais: endereco?.nome_pais ?? '',
        uf: endereco?.uf ?? '',
        telefone: endereco?.telefone ?? ''
    });

const buildNotaServicoPreparadaParaEmissao = (notaData: Partial<NfsEntity>) => {
    const emptyNfse = createEmptyNfse();
    const tomador = (notaData.tomador ?? {}) as Partial<DetalTomadorEntity>;
    const contato = (tomador as any).contato ?? (tomador as any).email;

    return new NfsEntity({
        ...emptyNfse,
        ...notaData,
        prestador: new DetalPrestadorEntity({
            ...emptyNfse.prestador,
            ...(notaData.prestador ?? {}),
            endereco: buildEnderecoParaEmissao(notaData.prestador?.endereco)
        }),
        tomador: new DetalTomadorEntity({
            ...emptyNfse.tomador,
            ...tomador,
            contato: new ContatoEntity({
                email: typeof contato === 'string' ? contato : contato?.email ?? ''
            }),
            endereco: buildEnderecoParaEmissao(tomador.endereco)
        }),
        servico: new DetalServiceEntity({
            ...emptyNfse.servico,
            ...(notaData.servico ?? {}),
            valores: normalizeNfseServiceValores(notaData.servico?.valores)
        })
    });
};

export const emitirNotaServicoPreparada = async (
    prepararNfs: PrepararNfs,
    msgs: any,
    router: AppRouterInstance
): Promise<CreatedNotaServicoResult> => {
    const preparedResponse = await prepararNotaServico(prepararNfs, msgs);
    const nfse = preparedResponse?.dados_emissao?.nfse ?? preparedResponse?.nfse ?? preparedResponse;

    if (!nfse || typeof nfse !== 'object') {
        return {
            wasCreated: false,
            redirected: false
        };
    }

    // O fluxo convencional converte a resposta do preparo em entidades antes de
    // emitir. A emissao rapida precisa da mesma normalizacao para preservar os
    // campos aninhados e valores que o endpoint /nfse espera.
    const notaServicoPreparada = buildNotaServicoPreparadaParaEmissao(nfse as Partial<NfsEntity>);

    return createdNotaServico(notaServicoPreparada, msgs, router, true);
};
export const createdNotaServico = async (nfs: NfsEntity, msgs: any, router: AppRouterInstance, redirectAfterSave = true): Promise<CreatedNotaServicoResult> => {
    try {
        const valoresNormalizados = normalizeNfseServiceValores(nfs.servico?.valores);
        const valorServicoNormalizado = (() => {
            const raw = nfs.servico.valores?.valor_servico as string | number | undefined;
            if (typeof raw === 'string') {
                const normalized = raw.replace(',', '.');
                return parseFloat(normalized) || 0;
            }
            return parseFloat(Number(raw ?? 0).toFixed(2));
        })();
        const dataNfse = {
            ...nfs,
            servico: {
                ...nfs.servico,
                codigo_nbs: nfs.servico?.codigo_nbs?.replace(/\D/g, ''),
                valores: valoresNormalizados.copyWith({
                    valor_servico: valorServicoNormalizado
                })
            }
        };
        const requestPayload = { nfse: dataNfse };
        console.log('[notaServico] Payload enviado para emissão de NFS-e (/nfse):\n' + JSON.stringify(requestPayload, null, 2));
        const response = await api.post('/nfse', requestPayload);
        console.log('[notaServico] Resposta ao emitir NFS-e:', response.data);
        const statusNota = extractNotaServicoStatus(response.data);
        const notaAutorizada = statusNota === 'AUTORIZADA' ? extractNotaServicoPayload(response.data) : null;
        if (statusNota === 'REJEITADA') {
            console.error('[notaServico] NFS-e rejeitada pelo backend. Resposta:', response.data);
        }
        if (statusNota === 'REJEITADA' && redirectAfterSave) {
            persistNotaServicoFeedback({
                severity: 'error',
                summary: 'Nota Rejeitada',
                detail: 'Será necessario verificar dos dados e realizar a correção da NFS-e.',
            });
            router.push('/notaServico');
            return {
                wasCreated: false,
                redirected: true
            };
        }
        if (redirectAfterSave) {
            persistNotaServicoFeedback({
                severity: 'success',
                summary: 'Sucesso:',
                detail: 'NFS-e Emitida com sucesso!',
                notaAutorizada
            });
            router.push('/notaServico');
            return {
                wasCreated: true,
                redirected: true
            };
        }
        if (statusNota === 'REJEITADA') {
            msgs.current?.show({
                severity: 'warn',
                summary: 'Emissao nao concluida',
                detail: 'Não foi possivel emitir a Nota fiscal no momento, efetue a correcão ou a emissao de uma nova Nota Fiscal.',
                life: 7000
            });
            return {
                wasCreated: false,
                redirected: false
            };
        }
        msgs.current?.show({
            severity: 'success',
            summary: 'Sucesso:',
            detail: 'NFS-e Emitida com sucesso!'
        });
        return {
            wasCreated: true,
            redirected: false
        };
    } catch (error: any) {
        logNfseEmissionBackendError(error);
        let detailMessage = 'Ocorreu um erro ao cadastrar a NFS-e.';
        if (error.response) {
            detailMessage = extractBackendErrorMessage(error.response.data, 'Ocorreu um erro ao cadastrar a NFS-e.');
            if (error.response?.status === 409) {
                msgs.current?.show({
                    severity: 'warn',
                    summary: 'Nota já emitida',
                    detail: detailMessage || 'Já existe uma emissão recente de Nota Fiscal para esta empresa, cliente e serviço.',
                    life: 7000
                });
                return {
                    wasCreated: false,
                    redirected: false
                };
            }
        } else {
            detailMessage = error.message || 'Ocorreu um erro inesperado.';
            console.error('Erro interno:', error);
        }
        msgs.current?.show({
            severity: 'error',
            summary: 'Atenção:',
            detail: detailMessage,
            life: 6000
        });
        return {
            wasCreated: false,
            redirected: false
        };
    }
};
export const downloadPdfNota = async (
    nota: NfsEntity,
    msgs: React.RefObject<Messages | null>
) => {
    const fileName = `${nota.razao_social_cliente} Valor Serviço- ${nota.total_valor_servico}.pdf`;
    if (await startMobileNotaDownload({ notaId: nota.id, kind: 'pdf', fileName, msgs })) {
        return;
    }
    try {
        const response = await api.get(`/nfse/${nota.id}/pdf`, {
            responseType: 'blob'
        });
        const blob = new Blob([response.data], { type: 'application/pdf' });
        triggerBlobDownload(blob, fileName);
    } catch (error) {
        console.error('Erro ao baixar PDF:', error);
        msgs.current?.show({
            severity: 'error',
            summary: 'Atenção:',
            detail: 'Erro ao baixar PDF da Nota Fiscal. Tente novamente em instantes. Caso persista, entre em contato com o suporte.',
            life: 5000
        });
    }
};
export const downloadXmlNota = async (
    nota: NfsEntity,
    msgs: React.RefObject<Messages | null>
) => {
    const fileName = `${nota.razao_social_cliente} Valor Serviço- ${nota.total_valor_servico}.xml`;
    if (await startMobileNotaDownload({ notaId: nota.id, kind: 'xml', fileName, msgs })) {
        return;
    }
    try {
        const response = await api.get(`/nfse/${nota.id}/xml`, {
            responseType: 'blob'
        });
        const blob = new Blob([response.data], { type: 'application/xml' });
        triggerBlobDownload(blob, fileName);

    } catch (error) {
        console.error(' Erro ao baixar XML:', error);
        msgs.current?.show({
            severity: 'error',
            summary: 'Atenção:',
            detail: 'Erro ao baixar XML da Nota Fiscal. Tente novamente em instantes. Caso o problema persista, entre em contato com o suporte.',
            life: 5000
        });
    }
};
export const downloadArquivosNota = async (
    nota: NfsEntity,
    msgs: React.RefObject<Messages | null>
) => {
    const clientName = sanitizeDownloadFileNamePart(
        nota.razao_social_cliente ?? (nota.tomador as any)?.razao_social ?? null
    );
    const fileName = `PDF / XML-${clientName || `nfse-${nota.id}`}.zip`;

    if (await startMobileNotaDownload({ notaId: nota.id, kind: 'arquivos', fileName, msgs })) {
        return;
    }
    try {
        const response = await api.get(`/nfse/${nota.id}/arquivos`, {
            responseType: 'blob'
        });
        const blob = new Blob([response.data], { type: 'application/zip' });
        triggerBlobDownload(blob, fileName);
    } catch (error) {
        msgs.current?.show({
            severity: 'error',
            summary: '',
            detail: 'Erro ao baixar os arquivos PDF ou XML da Nota Fiscal. Tente novamente em instantes.',
            life: 5000
        });
    }
};
export const visualizarPdfNota = async (nota: NfsEntity, msgs: React.RefObject<Messages | null>) => {
    if (await handleMobilePdfView(nota, msgs)) {
        return;
    }

    try {
        const response = await api.get(`/nfse/${nota.id}/pdf`, {
            responseType: 'blob'
        });
        const fileURL = window.URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
        const newWindow = window.open(fileURL, '_blank');
        if (!newWindow || newWindow.closed || typeof newWindow.closed === 'undefined') {
            msgs.current?.show({
                severity: 'warn',
                summary: 'Aviso',
                detail: 'O navegador bloqueou a abertura automática do PDF. Clique para permitir pop-ups.',
                life: 5000
            });
        }
        setTimeout(() => window.URL.revokeObjectURL(fileURL), 5000);
    } catch (error) {
        msgs.current?.show({
            severity: 'error',
            summary: 'Atenção:',
            detail: 'Não foi possível abrir o PDF da nota.',
            life: 5000
        });
    }
};
const exportarNotasServico = async (
    formato: 'pdf' | 'xml',
    payload: ExportarPdfNfsePayload,
    msgs: React.RefObject<Messages | null>,
    onProgress?: (progress: number | null) => void
) => {
    try {
        const requestPayload = {
            data_hora_inicio: payload.data_hora_inicio ?? '',
            data_hora_fim: payload.data_hora_fim ?? '',
            referencias: payload.referencias ?? [],
            status: payload.status ?? [],
            id_empresa: payload.id_empresa ?? null,
            id_cliente: payload.id_cliente ?? null
        };
        const endpoint = `/nfse/exportar-${formato}`;
        console.log(`[notaServico] Exportar ${formato.toUpperCase()} - payload enviado`, {
            endpoint,
            originalPayload: payload,
            requestPayload
        });
        onProgress?.(0);
        const response = await api.post(endpoint, requestPayload, {
            responseType: 'blob',
            onDownloadProgress: (progressEvent) => {
                if (!progressEvent.total || progressEvent.total <= 0) {
                    onProgress?.(null);
                    return;
                }

                const progress = Math.min(
                    100,
                    Math.max(0, Math.round((progressEvent.loaded / progressEvent.total) * 100))
                );

                onProgress?.(progress);
            }
        });
        const contentType = response.headers['content-type'];
        const blob = new Blob([response.data], {
            type: formato === 'pdf'
                ? 'application/pdf'
                : typeof contentType === 'string'
                    ? contentType
                    : 'application/xml'
        });
        const extensao = formato === 'xml' && blob.type.includes('zip') ? 'zip' : formato;
        triggerBlobDownload(blob, `notas-servico.${extensao}`);
        onProgress?.(100);
    } catch (error) {
        console.error(`Erro ao exportar ${formato.toUpperCase()} das notas:`, error);
        if (axios.isAxiosError(error) && error.response?.status === 404) {
            msgs.current?.show({
                severity: 'warn',
                detail: 'Nenhuma nota fiscal autorizada foi encontrada para o período e filtros selecionados.',
                life: 5000
            });
            return;
        }
        if (axios.isAxiosError(error) && error.response?.status === 400) {
            const detailMessage = await extractAxiosBlobErrorMessage(
                error,
                `Nao foi possivel exportar o ${formato.toUpperCase()} com os filtros informados.`
            );
            msgs.current?.show({
                severity: 'warn',
                summary: 'Exportacao invalida',
                detail: detailMessage,
                life: 5000
            });

            return;
        }
        msgs.current?.show({
            severity: 'error',
            summary: 'Atenção:',
            detail: `Ocorreu um erro inesperado ao gerar o ${formato.toUpperCase()}. Tente novamente.`,
            life: 5000
        });
    }
};
export const exportarPdfNotasServico = (
    payload: ExportarPdfNfsePayload,
    msgs: React.RefObject<Messages | null>,
    onProgress?: (progress: number | null) => void
) => exportarNotasServico('pdf', payload, msgs, onProgress);

export const exportarXmlNotasServico = (
    payload: ExportarPdfNfsePayload,
    msgs: React.RefObject<Messages | null>,
    onProgress?: (progress: number | null) => void
) => exportarNotasServico('xml', payload, msgs, onProgress);
