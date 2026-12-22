import axios from 'axios';
import api from '@/app/services/api';
import { Messages } from 'primereact/messages';
import { RefObject } from 'react';
import { PessoaEntity } from '@/app/entity/PessoaEntity';
import { DetalServiceOSEntity, ServiceEntity } from '@/app/entity/ServiceEntity';
import { CompanyEntity } from '@/app/entity/CompanyEntity';
import { VendedorEntity } from '@/app/entity/VendedorEntity';
import { FormaPagamentoEntity, Formas_recebimento } from '@/app/entity/FormaPagamento';
import { ServiceOrderEntity } from '@/app/entity/ServiceOrderEntity';
import { OrdemServicoParams } from '../types/ordemServico';
import { DateRangeValue } from '@/app/components/calendarComponent/types/types';
import { mapDateRangeToParams } from '@/app/components/calendarComponent/controller';
import { AppRouterInstance } from 'next/dist/shared/lib/app-router-context.shared-runtime';

const getEmptyOrdemServicoList = (pageNumber = 0, pageSize = 10) => ({
    content: [],
    pageable: {
        pageNumber,
        pageSize
    },
    totalElements: 0,
    totalPages: 0,
    last: true,
    first: true,
    empty: true
});
export const fetchOrdemServico = async (
    params: OrdemServicoParams,
    msgs?: RefObject<Messages | null>
) => {
    try {
        const searchParams = new URLSearchParams();
        if (params.termo != null) {
            searchParams.append('termo', String(params.termo));
        }
        if (params.idEmpresa != null) {
            searchParams.append('id_empresa', String(params.idEmpresa));
        }
        if (params.idCliente != null) {
            searchParams.append('id_cliente', String(params.idCliente));
        }
        if (params.status) {
            searchParams.append('status', params.status);
        }
        if (params.data_hora_inicio) {
            searchParams.append('data_hora_inicio', params.data_hora_inicio);
        }
        if (params.data_hora_fim) {
            searchParams.append('data_hora_final', params.data_hora_fim);
        }
        if (params.tipo_data) {
            searchParams.append('tipo_data', params.tipo_data);
        }
        const queryString = searchParams.toString();
        const url = `/ordem-servico${queryString ? `?${queryString}` : ''}`;

        const response = await api.get(url);
        return response.data;
    } catch (error: any) {
        console.error('Erro ao buscar Ordens de Serviço:', error);
        if (error.response?.status === 403) {
            msgs?.current?.clear();
            msgs?.current?.show({
                severity: 'warn',
                summary: 'Acesso negado',
                detail: 'Você não possui permissão para visualizar Ordem Serviços.',
                life: 6000
            });
            return getEmptyOrdemServicoList();
        }
        throw error;
    }
};
export const listOrdemServico = async (
    pagination: any,
    listarInativos: boolean,
    setLoading: (v: boolean) => void,
    termo?: string,
    status?: string,
    periodo?: DateRangeValue,
    msgs?: RefObject<Messages | null>
) => {
    try {
        const params: any = {
            page: pagination.pageable.pageNumber,
            size: pagination.pageable.pageSize,
            sort: 'numero,desc',
            ...mapDateRangeToParams(periodo)
        };
        if (termo) params.termo = termo;
        if (status !== undefined && status !== null && status !== '') {
            params.status = status;
        }
        const response = await api.get('/ordem-servico', { params });
        return response.data;
    } catch (error: any) {
        console.error('Erro ao buscar Ordens de Serviço:', error);
        if (error.response?.status === 403) {
            msgs?.current?.clear();
            msgs?.current?.show({
                severity: 'warn',
                summary: 'Acesso negado',
                detail: 'Você não possui permissão para visualizar Ordem Serviços.',
                life: 6000
            });
            return getEmptyOrdemServicoList(
                pagination?.pageable?.pageNumber ?? 0,
                pagination?.pageable?.pageSize ?? 10
            );
        }
        throw error;
    }
};
export const deletarOrdemServico = async (
    OrdemServicoid: number, 
    msgs: any, 
    listPaginationOrdemServicos: Record<string, any>,
    setLoading: (state: boolean) => void,
    searchTerm: string)=> {
    try {
        await api.delete(`/ordem-servico/${String(OrdemServicoid)}`);
        msgs.current?.clear();
        msgs.current?.show([
            {
                life: 3000,
                severity: 'success',
                summary: 'Sucesso:',
                detail: 'Ordem de Serviço Excluida com sucesso.'
            }
        ]);
    } catch (error) {
        msgs.current?.clear();
        msgs.current?.show([
            {
                life: 3000,
                severity: 'error',
                summary: 'Atenção:',
                detail: 'Houve um erro ao tentar Excluida Ordem de Serviço, tente novamente.'
            }
        ]);
    }
};
export const preparar = async (msgs: any) => {
    try {
        const response = await api.post('/ordem-servico/preparar');
        console.log(' Resposta do backend:', response.data);
        return response.data;
    } catch (error) {
        console.error('Erro ao preparar OS:', error);
        if (axios.isAxiosError(error)) {
            const msg = error.response?.data?.message || 'Erro ao preparar Ordem de Serviço.';
            msgs.current?.show({
                severity: 'error',
                summary: 'Atenção:',
                detail: msg,
            });
        } else {
            msgs.current?.show({
                severity: 'error',
                summary: 'Atenção:',
                detail: 'Erro inesperado ao preparar Ordem de Serviço.',
            });
        }
    }
};
export const createdOrdemServico = async (
    ordemServico: ServiceOrderEntity,
    selectedEmpresa: CompanyEntity | null,
    selectedCliente: PessoaEntity | null,
    selectedServico: ServiceEntity | null,
    selectedVendedor: VendedorEntity | null,
    selectedFormaPagamento: FormaPagamentoEntity | null,
    setErrors: React.Dispatch<React.SetStateAction<{ [key: string]: string }>>,
    setEmitirOS: React.Dispatch<React.SetStateAction<ServiceOrderEntity>>,
    redirectAfterSave: boolean,
    router: AppRouterInstance,
    msgs: any,
    ordemServicoId?: string | null
) => {
    type OrdemServicoPayload = {
        numero: number;
        descricao: string;
        consideracoes_finais: string;
        data_hora_inicio: string;
        data_hora_prevista: string;
        data_hora_conclusao: string;
        orcar: boolean;
        observacao_servico: string;
        observacao_interna: string;
        id_vendedor: number;
        id_cliente: number;
        id_empresa: number;
        servicos: Array<{
            id_servico: number;
            descricao: string;
            descricao_completa: string;
            codigo: string;
            quantidade: number;
            valor_servico: number;
            valor_desconto: number;
        }>;
        formas_recebimento: Array<{
            id_forma_recebimento: number;
            valor_recebido: number;
            valor_taxa: number;
            percentual_taxa: number;
        }>;
    };
    const toISO = (d?: Date | string | null): string => {
        if (!d) return new Date().toISOString();
        const dt = d instanceof Date ? d : new Date(d);
        return isNaN(dt.getTime()) ? new Date().toISOString() : dt.toISOString();
    };

    const num = (v: unknown, fallback = 0): number => {
        const normalized =
            typeof v === 'string'
                ? v
                      .trim()
                      .replace(/[^\d,.-]/g, '')
                      .replace(/\.(?=\d{3}(?:\D|$))/g, '')
                      .replace(',', '.')
                : v;
        const n = Number(normalized);
        return Number.isFinite(n) ? n : fallback;
    };
    const servicoFromState: any = (ordemServico as any).servicos;
    const servicoObjState = Array.isArray(servicoFromState) ? servicoFromState[0] : servicoFromState;
    const baseServico = servicoObjState ?? selectedServico ?? null;
    const servicoSelecionado = selectedServico ?? servicoObjState ?? null;
    const formaArrFromState: any[] = (ordemServico as any).formas_recebimento;
    const formaObjFromState: any = (ordemServico as any).forma_recebimento;
    const baseForma =
        (Array.isArray(formaArrFromState) ? formaArrFromState[0] : formaObjFromState) ??
        selectedFormaPagamento ??
        null;
    const formaSelecionada = selectedFormaPagamento ?? baseForma;
    const newErrors: Record<string, string> = {};
    if (!selectedEmpresa && !ordemServico.id_empresa) newErrors.selectedEmpresa = 'Selecione a empresa.';
    if (!selectedCliente && !ordemServico.id_cliente) newErrors.selectedCliente = 'Selecione o cliente.';
    if (!baseServico) newErrors.selectedServico = 'Selecione o serviço.';
    if (!selectedVendedor && !ordemServico.id_vendedor) {
    }
    if (!baseForma) newErrors.selectedFormaPagamento = 'Selecione a forma de pagamento.';
    if (Object.keys(newErrors).length > 0) {
        setErrors((prev) => ({ ...prev, ...newErrors }));
        msgs.current?.show({
            severity: 'warn',
            summary: 'Campos obrigatórios',
            detail: 'Preencha os campos destacados antes de emitir.',
            life: 4000
        });
        return;
    }
    const servicos = baseServico && servicoSelecionado
        ? [
              {
                  id_servico: num((servicoSelecionado as any).id ?? (servicoSelecionado as any).id_servico, 0),
                  descricao: (baseServico as any).descricao ?? (servicoSelecionado as any).descricao ?? '',
                  descricao_completa: (baseServico as any).descricao_completa ?? (servicoSelecionado as any).descricao_completa ?? '',
                  codigo: (baseServico as any).codigo ?? (servicoSelecionado as any).codigo ?? '',
                  quantidade: num((baseServico as any).quantidade, 0),
                  valor_servico: num((baseServico as any).valor_servico, 0),
                  valor_desconto: num((baseServico as any).valor_desconto, 0)
              }
          ]
        : [];
    const totalOrdemServico = Number(
        Math.max(
            0,
            servicos.reduce(
                (total, servico) =>
                    total + servico.quantidade * servico.valor_servico - servico.valor_desconto,
                0
            )
        ).toFixed(2)
    );
    const valorRecebidoInformado = num((baseForma as any)?.valor_recebido, 0);
    const formas_recebimento = baseForma && formaSelecionada
        ? [
              {
                  id_forma_recebimento: num((formaSelecionada as any).id ?? (formaSelecionada as any).id_forma_recebimento, 0),
                  // A tela não solicita um valor de recebimento separado. Para uma O.S.
                  // com uma única forma de pagamento, ele precisa cobrir o total calculado.
                  valor_recebido: Math.max(valorRecebidoInformado, totalOrdemServico),
                  valor_taxa: num((baseForma as any).valor_taxa, 0),
                  percentual_taxa: num((baseForma as any).percentual_taxa, 0)
              }
          ]
        : [];

    const OrdemServicoData: OrdemServicoPayload = {
        numero: num(ordemServico.numero, 0),
        descricao: ordemServico.descricao ?? '',
        consideracoes_finais: ordemServico.consideracoes_finais ?? '',
        data_hora_inicio: toISO(ordemServico.data_hora_inicio),
        data_hora_prevista: toISO(ordemServico.data_hora_prevista),
        data_hora_conclusao: toISO(ordemServico.data_hora_conclusao),
        orcar: !!ordemServico.orcar,
        observacao_servico: ordemServico.observacao_servico ?? '',
        observacao_interna: ordemServico.observacao_interna ?? '',
        id_vendedor: num(selectedVendedor?.id ?? ordemServico.id_vendedor, 0),
        id_cliente: num(selectedCliente?.id ?? (ordemServico as any).id_cliente, 0),
        id_empresa: num(selectedEmpresa?.id ?? (ordemServico as any).id_empresa, 0),
        servicos,
        formas_recebimento
    };
    const parsedOrdemServicoId = Number(ordemServicoId ?? ordemServico.id);
    const isEditing = Number.isInteger(parsedOrdemServicoId) && parsedOrdemServicoId > 0;
    const payload = isEditing
        ? {
              ...OrdemServicoData,
              id: parsedOrdemServicoId,
              versao: num(ordemServico.versao, 0)
          }
        : OrdemServicoData;

    try {
        const resp = isEditing
            ? await api.put('/ordem-servico', payload)
            : await api.post('/ordem-servico', payload);
        const created = new ServiceOrderEntity(resp.data?.ordemServico ?? resp.data);
        msgs.current?.show({
            severity: 'success',
            summary: 'Sucesso:',
            detail: isEditing
                ? 'Ordem de Serviço atualizada com sucesso!'
                : 'Ordem de Serviço cadastrada com sucesso!'
        });
        console.log('Payload enviado:', payload);
        if (redirectAfterSave) {
            router.push('/ordemServicos');
        }
        setEmitirOS(created);
        return created;
    } catch (error: any) {
        console.group(isEditing ? 'Erro ao atualizar OS' : 'Erro ao criar OS');
        console.error('Erro completo:', error);
        console.log(' Payload enviado:', payload);
        if (error?.response) {
            const { status, data } = error.response;
            if (data?.errors && typeof data.errors === 'object') {
                console.log('Errors de validação:', data.errors);
                setErrors((prev) => ({ ...prev, ...data.errors }));
            }
            console.groupEnd();
            msgs.current?.show({
                severity: 'error',
                summary: `Atenção: ${status}`,
                detail: data?.message ?? data?.mensagem ?? 'Erro ao cadastrar a Ordem de Serviço.',
                life: 6000
            });
        } else {
            console.groupEnd();
            msgs.current?.show({
                severity: 'error',
                summary: 'Atenção:',
                detail: error?.message || 'Falha na comunicação com o servidor.',
                life: 6000
            });
        }
    }
};

type OrdemServicoServicoResponse = {
    id?: number | null;
    id_servico?: number | null;
    descricao?: string | null;
    codigo?: string | null;
    quantidade?: number | null;
    valor_servico?: number | null;
    valor_desconto?: number | null;
};

type OrdemServicoFormaRecebimentoResponse = {
    id?: number | null;
    id_forma_pagamento?: number | null;
    forma_pagamento?: string | null;
    valor_recebido?: number | null;
    valor_taxa?: number | null;
    percentual_taxa?: number | null;
};

type OrdemServicoResponse = {
    id?: number | null;
    versao?: number | null;
    numero?: number | null;
    ativo?: boolean;
    status?: string | null;
    descricao?: string | null;
    consideracoes_finais?: string | null;
    obervacao_servico?: string | null;
    observacao_servico?: string | null;
    observacao_interna?: string | null;
    data_inicio?: string | null;
    data_prevista?: string | null;
    data_conclusao?: string | null;
    data_hora_inicio?: string | null;
    data_hora_prevista?: string | null;
    data_hora_conclusao?: string | null;
    id_vendedor?: number | null;
    razao_social_vendedor?: string | null;
    id_empresa?: number | null;
    razao_social_empresa?: string | null;
    id_cliente?: number | null;
    razao_social_cliente?: string | null;
    id_forma_pagamento?: number | null;
    orcar?: boolean;
    servicos?: OrdemServicoServicoResponse[] | null;
    formas_recebimento?: OrdemServicoFormaRecebimentoResponse[] | null;
};

const parseOptionalDate = (value?: string | null) => {
    if (!value) {
        return undefined;
    }

    const parsedDate = new Date(value);
    return Number.isNaN(parsedDate.getTime()) ? undefined : parsedDate;
};

const mapOrdemServicoResponseToForm = (ordemServico: OrdemServicoResponse) => {
    const servico = ordemServico.servicos?.[0] ?? null;
    const formaRecebimento = ordemServico.formas_recebimento?.[0] ?? null;

    return new ServiceOrderEntity({
        id: ordemServico.id ?? 0,
        versao: ordemServico.versao ?? 0,
        numero: ordemServico.numero ?? 0,
        ativo: ordemServico.ativo ?? true,
        status: ordemServico.status ?? '',
        descricao: ordemServico.descricao ?? '',
        consideracoes_finais: ordemServico.consideracoes_finais ?? '',
        observacao_servico: ordemServico.observacao_servico ?? ordemServico.obervacao_servico ?? '',
        observacao_interna: ordemServico.observacao_interna ?? '',
        data_hora_inicio: parseOptionalDate(ordemServico.data_hora_inicio ?? ordemServico.data_inicio),
        data_hora_prevista: parseOptionalDate(ordemServico.data_hora_prevista ?? ordemServico.data_prevista),
        data_hora_conclusao: parseOptionalDate(ordemServico.data_hora_conclusao ?? ordemServico.data_conclusao),
        id_vendedor: ordemServico.id_vendedor ?? 0,
        id_cliente: ordemServico.id_cliente ?? 0,
        id_empresa: ordemServico.id_empresa ?? 0,
        id_forma_pagamento:
            ordemServico.id_forma_pagamento ??
            formaRecebimento?.id_forma_pagamento ??
            formaRecebimento?.id ??
            0,
        servicos: new DetalServiceOSEntity({
            id_servico: servico?.id_servico ?? servico?.id ?? 0,
            descricao: servico?.descricao ?? '',
            descricao_completa: servico?.descricao ?? '',
            codigo: servico?.codigo ?? '',
            quantidade: servico?.quantidade ?? 1,
            valor_servico: servico?.valor_servico ?? 0,
            valor_desconto: servico?.valor_desconto ?? 0
        }),
        formas_recebimento: new Formas_recebimento({
            id: formaRecebimento?.id ?? null,
            id_forma_recebimento: formaRecebimento?.id_forma_pagamento ?? formaRecebimento?.id ?? 0,
            valor_taxa: formaRecebimento?.valor_taxa ?? 0,
            valor_recebido: formaRecebimento?.valor_recebido ?? 0,
            percentual_taxa: formaRecebimento?.percentual_taxa ?? 0
        }),
        orcar: ordemServico.orcar ?? false
    });
};

const mapSelectedEmpresa = (ordemServico: OrdemServicoResponse): CompanyEntity | null => {
    if (!ordemServico.id_empresa) {
        return null;
    }

    return {
        id: ordemServico.id_empresa,
        razao_social: ordemServico.razao_social_empresa ?? ''
    } as CompanyEntity;
};

const mapSelectedCliente = (ordemServico: OrdemServicoResponse): PessoaEntity | null => {
    if (!ordemServico.id_cliente) {
        return null;
    }

    return {
        id: ordemServico.id_cliente,
        razao_social: ordemServico.razao_social_cliente ?? ''
    } as PessoaEntity;
};

const mapSelectedVendedor = (ordemServico: OrdemServicoResponse): VendedorEntity | null => {
    if (!ordemServico.id_vendedor) {
        return null;
    }

    return {
        id: ordemServico.id_vendedor,
        razao_social: ordemServico.razao_social_vendedor ?? ''
    } as VendedorEntity;
};

const mapSelectedService = (servico: OrdemServicoServicoResponse | null): ServiceEntity | null => {
    if (!servico || (!servico.id_servico && !servico.id)) {
        return null;
    }

    return {
        id: servico.id_servico ?? servico.id ?? 0,
        descricao: servico.descricao ?? '',
        descricao_completa: servico.descricao ?? '',
        codigo: servico.codigo ?? '',
        item_lista_servico: '',
        valor_servico: servico.valor_servico ?? 0,
        valor_desconto: servico.valor_desconto ?? 0
    } as ServiceEntity;
};

const mapSelectedFormaPagamento = (
    formaRecebimento: OrdemServicoFormaRecebimentoResponse | null
): FormaPagamentoEntity | null => {
    if (!formaRecebimento || (!formaRecebimento.id_forma_pagamento && !formaRecebimento.id)) {
        return null;
    }

    return {
        id: formaRecebimento.id_forma_pagamento ?? formaRecebimento.id ?? 0,
        descricao: formaRecebimento.forma_pagamento?.trim() ?? '',
        valor_recebido: formaRecebimento.valor_recebido ?? 0,
        valor_taxa: formaRecebimento.valor_taxa ?? 0,
        percentual_taxa: formaRecebimento.percentual_taxa ?? 0
    } as FormaPagamentoEntity;
};
export const fetchOrdemServiceByID = async (ordemServicoID: string) => {
    try {
        const { data } = await api.get(`/ordem-servico/${ordemServicoID}`);
        const dataOrdemServico = data as OrdemServicoResponse;
        const servico = dataOrdemServico.servicos?.[0] ?? null;
        const formaRecebimento = dataOrdemServico.formas_recebimento?.[0] ?? null;
        console.log("dataOrdemServico selecionado:", dataOrdemServico);
        return {
            dataOrdemServico: mapOrdemServicoResponseToForm(dataOrdemServico),
            selectedEmpresa: mapSelectedEmpresa(dataOrdemServico),
            selectedCliente: mapSelectedCliente(dataOrdemServico),
            selectedService: mapSelectedService(servico),
            selectedVendedor: mapSelectedVendedor(dataOrdemServico),
            selectedFormaPagamento: mapSelectedFormaPagamento(formaRecebimento),
        };
    } catch (error) {
        console.error("Erro ao buscar Ordem Serviço:", error);
        throw error;
    }
};
export const fetchOrdemServiceBy1 = async (ordemServicoID: string) => {
    try {
        const response = await api.get(`/ordem-servico/${ordemServicoID}`);
        const data = response.data;
        return {
            ordemServico: data,
        };
    } catch (error) {
        console.error("Erro ao buscar Forma dePagamento:", error);
        throw error;
    }
};
export const handleActiveOrInativeOrdemServicos = async (
    rowData: ServiceOrderEntity,
    msgs: any,
    listPaginationOrdemServico: Record<string, any>,
    listarInativos: boolean,
    setLoading: (loading: boolean) => void,
    searchTerm: string,
    setListPaginationOrdemServico: (data: any) => void
) => {
    try {
        await deletarOrdemServico(rowData.id!, msgs, listPaginationOrdemServico, setLoading, searchTerm);
        const refreshList = await listOrdemServico(listPaginationOrdemServico, listarInativos, setLoading, searchTerm);
        setListPaginationOrdemServico(refreshList);
    } catch (error) {
        console.error("Erro ao ativar/desativar Ordem Serviço;:", error);
    }
};
