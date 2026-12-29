import apiClient from './apiClient';
import type {
  AtendimentoClinico,
  AtestadoClinico,
  Cid10CatalogoItem,
  ClassificacaoRisco,
  ContextoSigiloClinico,
  MedicamentoCatalogoItem,
  PrescricaoItem,
  ProntuarioAdendo,
  ProntuarioAnexo,
  ProntuarioPacienteResponse,
  TipoEntradaAtendimento,
} from '../types';

export interface FilaDiaResponse {
  itens: AtendimentoClinico[];
  contadores: {
    aguardandoTriagem: number;
    aguardandoAtendimento: number;
    emAtendimento: number;
    finalizados: number;
    cancelados: number;
  };
}

export async function listarFilaClinicaDia(params?: {
  data?: string;
  status?: string;
  apenasAbertos?: boolean;
}): Promise<FilaDiaResponse> {
  const { data } = await apiClient.get<FilaDiaResponse>('/api/prontuario/fila-dia', { params });
  return data;
}

export async function abrirAtendimentoClinico(input: {
  pacienteId: string;
  motivoVisita?: string;
  tipoEntrada?: TipoEntradaAtendimento;
  pularTriagem?: boolean;
  contextoSigilo?: ContextoSigiloClinico;
}): Promise<AtendimentoClinico> {
  const { data } = await apiClient.post<AtendimentoClinico>('/api/prontuario/atendimentos', input);
  return data;
}

export async function obterAtendimentoClinico(id: string): Promise<AtendimentoClinico> {
  const { data } = await apiClient.get<AtendimentoClinico>(`/api/prontuario/atendimentos/${id}`);
  return data;
}

export async function cancelarAtendimentoClinico(id: string, motivo: string): Promise<AtendimentoClinico> {
  const { data } = await apiClient.patch<AtendimentoClinico>(`/api/prontuario/atendimentos/${id}/cancelar`, {
    motivo,
  });
  return data;
}

export async function salvarTriagemClinica(
  atendimentoId: string,
  payload: {
    pressaoSistolica?: number | null;
    pressaoDiastolica?: number | null;
    freqCardiaca?: number | null;
    freqRespiratoria?: number | null;
    temperatura?: number | null;
    saturacaoO2?: number | null;
    glicemiaCapilar?: number | null;
    glicemiaCondicao?: 'JEJUM' | 'POS_PRANDIAL' | 'AO_ACASO' | null;
    escalaDor?: number | null;
    pesoKg?: number | null;
    alturaCm?: number | null;
    queixaPrincipal: string;
    classificacaoRisco: ClassificacaoRisco;
    alergiasInformadas?: string | null;
    alergiasNegadas?: boolean;
    observacao?: string | null;
    encaminharConsultorio?: boolean;
  }
): Promise<AtendimentoClinico> {
  const { data } = await apiClient.put<AtendimentoClinico>(
    `/api/prontuario/atendimentos/${atendimentoId}/triagem`,
    payload
  );
  return data;
}

export async function assumirAtendimentoClinico(
  atendimentoId: string,
  contextoSigilo?: ContextoSigiloClinico
): Promise<AtendimentoClinico> {
  const { data } = await apiClient.post<AtendimentoClinico>(
    `/api/prontuario/atendimentos/${atendimentoId}/assumir`,
    { contextoSigilo }
  );
  return data;
}

export async function salvarEvolucaoClinica(
  atendimentoId: string,
  payload: {
    subjetivo?: string | null;
    objetivo?: string | null;
    avaliacao?: string | null;
    plano?: string | null;
    evolucaoLivre?: string | null;
    cid10Codigo?: string | null;
    cid10Descricao?: string | null;
    ciap2Codigo?: string | null;
    ciap2Descricao?: string | null;
    condutaDesfecho?: string | null;
    contextoSigilo?: ContextoSigiloClinico;
    prescricaoItens?: PrescricaoItem[];
    atestados?: Array<Omit<AtestadoClinico, 'id' | 'emitidoPor' | 'emitidoEm'>>;
  }
): Promise<AtendimentoClinico> {
  const { data } = await apiClient.put<AtendimentoClinico>(
    `/api/prontuario/atendimentos/${atendimentoId}/evolucao`,
    payload
  );
  return data;
}

export async function finalizarAtendimentoClinico(atendimentoId: string): Promise<AtendimentoClinico> {
  const { data } = await apiClient.post<AtendimentoClinico>(
    `/api/prontuario/atendimentos/${atendimentoId}/finalizar`
  );
  return data;
}

export async function adicionarAdendoProntuario(
  atendimentoId: string,
  texto: string
): Promise<ProntuarioAdendo> {
  const { data } = await apiClient.post<ProntuarioAdendo>(
    `/api/prontuario/atendimentos/${atendimentoId}/adendos`,
    { texto }
  );
  return data;
}

export async function encaminharParaRegulacao(
  atendimentoId: string,
  payload: {
    procedimentoSolicitado: string;
    observacaoClinica?: string;
    tipoAtendimento?: 'SUS' | 'PARCERIA';
    acsResponsavel?: string;
  }
) {
  const { data } = await apiClient.post(
    `/api/prontuario/atendimentos/${atendimentoId}/encaminhar-regulacao`,
    payload
  );
  return data;
}

export async function obterProntuarioPaciente(pacienteId: string): Promise<ProntuarioPacienteResponse> {
  const { data } = await apiClient.get<ProntuarioPacienteResponse>(`/api/prontuario/pacientes/${pacienteId}`);
  return data;
}

export async function atualizarResumoClinico(
  pacienteId: string,
  payload: {
    alergias?: string | null;
    alergiasNegadas?: boolean;
    condicoesCronicas?: string | null;
    medicamentosUsoContinuo?: string | null;
    gestante?: boolean;
    dum?: string | null;
  }
) {
  const { data } = await apiClient.patch(`/api/prontuario/pacientes/${pacienteId}/resumo-clinico`, payload);
  return data;
}

export async function solicitarAcessoEmergencial(
  pacienteId: string,
  payload: { justificativa: string; atendimentoId?: string | null }
) {
  const { data } = await apiClient.post(
    `/api/prontuario/pacientes/${pacienteId}/acesso-emergencial`,
    payload
  );
  return data;
}

export async function uploadAnexoProntuario(
  atendimentoId: string,
  file: File,
  descricao?: string
): Promise<ProntuarioAnexo> {
  const form = new FormData();
  form.append('file', file);
  if (descricao) form.append('descricao', descricao);
  const { data } = await apiClient.post<ProntuarioAnexo>(
    `/api/prontuario/atendimentos/${atendimentoId}/anexos`,
    form
  );
  return data;
}

export async function abrirAnexoAutenticado(anexoId: string, nomeOriginal: string): Promise<void> {
  const response = await apiClient.get(`/api/prontuario/anexos/${anexoId}/download`, {
    responseType: 'blob',
  });
  const blobUrl = URL.createObjectURL(response.data);
  const win = window.open(blobUrl, '_blank', 'noopener,noreferrer');
  if (!win) {
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = nomeOriginal;
    a.click();
  }
  setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
}

export async function buscarMedicamentosProntuario(q: string): Promise<MedicamentoCatalogoItem[]> {
  if (q.trim().length < 2) return [];
  const { data } = await apiClient.get<MedicamentoCatalogoItem[]>('/api/prontuario/medicamentos/buscar', {
    params: { q },
  });
  return data;
}

export async function buscarCid10Prontuario(q: string): Promise<Cid10CatalogoItem[]> {
  const { data } = await apiClient.get<Cid10CatalogoItem[]>('/api/prontuario/cid10/buscar', {
    params: { q },
  });
  return data;
}
