export type FornecedorStatus = 'ATIVO' | 'INATIVO';

export interface Fornecedor {
  id: string;
  cnpj: string;
  razaoSocial: string;
  nomeFantasia: string;
  email: string;
  whatsapp: string;
  status: FornecedorStatus;
  taxaAceitacao: number;
  categorias: string[];
  criadoEm: string;
  atualizadoEm: string;
}

export type AtaStatus = 'ATIVA' | 'VENCIDA' | 'CANCELADA' | 'EM_REVISAO' | 'ESGOTADA';

export interface Ata {
  id: string;
  numero: string;
  fornecedorNome: string;
  fornecedorCnpj?: string;
  fornecedorId?: string; // para compatibilidade retroativa
  processoLicitatorio?: string;
  numeroPregao?: string;
  numeroEdital?: string;
  vigenciaInicio: string; // ISO date string
  vigenciaFim: string; // ISO date string
  dataInicio: string; // ISO date string para compatibilidade retroativa
  dataFim: string; // ISO date string para compatibilidade retroativa
  valorTeto: number;
  valorConsumido: number;
  valorComprometido?: number;
  valorDisponivel?: number;
  diasRestantes?: number;
  porcentagemVigenciaDecorrente?: number;
  status: AtaStatus;
  documentoPdfUrl?: string;
  observacoes?: string;
}

export interface MedicamentoAta {
  id: string;
  ataId: string;
  catmatCodigo?: string;
  nome: string;
  unidadeFornecimento?: string;
  unidadeAta?: string;
  marca?: string;
  modelo?: string;
  precoUnitario: number;
  qtdeInicial: number; // quantidadeInicial no banco
  quantidadeInicial?: number; // compatibilidade retroativa
  quantidadeUsada: number;
  saldoAtual?: number;
  valorTotalItem?: number;
  precoBPS?: number;
  precoCMED?: number;
  observacoes?: string;
  consumos?: AtaConsumo[];
  qtdeConsumida?: number;
  qtdeComprometida?: number;
  saldoRestante?: number;
  porcentagemConsumida?: number;
}

export interface AtaConsumo {
  id: string;
  ataId: string;
  ataItemId: string;
  dataConsumo: string; // ISO date
  quantidade: number;
  valorUnitario: number;
  valorTotal: number;
  setorSolicitante?: string;
  observacao?: string;
  criadoEm: string;
}

export interface CatmatMedicamento {
  id: string;
  codigoBr: string;
  descricao: string;
  principioAtivo?: string | null;
  concentracao?: string | null;
  formaFarmaceutica?: string | null;
  unidadeFornecimento: string;
}

/** Estatística de preços efetivamente pagos por órgãos públicos (BPS). */
export interface ResumoBps {
  precoMediano: number;
  precoMinimo: number;
  precoMaximo: number;
  anoCompra: number;
  amostras: number;
  unidadeFornecimento: string | null;
  /** false = amostras de apresentações diferentes; use só como ordem de grandeza. */
  filtradoPorUnidade: boolean;
}

/** Preço Máximo de Venda ao Governo por apresentação (CMED). */
export interface ApresentacaoCmed {
  produto: string;
  laboratorio: string | null;
  apresentacao: string;
  precoPmvg: number;
  aliquotaIcms: number | null;
  publicadoEm: string;
}

export interface PrecosReferencia {
  codigoBr: string;
  principioAtivo: string | null;
  bps: ResumoBps | null;
  cmed: ApresentacaoCmed[];
  avisos: string[];
}

export type PedidoCompraStatus = 
  | 'RASCUNHO' 
  | 'PENDENTE' 
  | 'APROVADO' 
  | 'EM_TRANSITO' 
  | 'ENTREGUE' 
  | 'CANCELADO'
  | 'ACEITO'
  | 'REJEITADO';

export interface PedidoCompraItem {
  id?: string;
  pedidoId?: string;
  medicamentoId?: string | null;
  medicamentoNome: string;
  quantidade: number;
  precoUnitario: number;
  valorTotal: number;
  ataItemId?: string | null;
}

export interface PedidoCompra {
  id: string;
  numero: string;
  status: PedidoCompraStatus;
  ataId?: string | null;
  fornecedorId?: string | null;
  valorTotal: number;
  dataSolicitacao: string; // ISO date string
  criadoEm: string; // ISO date string
  justificativa?: string | null;
  itens?: PedidoCompraItem[];
  ata?: {
    id: string;
    numero: string;
  } | null;
  fornecedor?: {
    id: string;
    nomeFantasia: string;
    razaoSocial: string;
  } | null;
}

export type AuditoriaAcao = 'CRIACAO' | 'ATUALIZACAO' | 'EXCLUSAO' | 'APROVACAO' | 'BLOQUEIO';

export interface Auditoria {
  id: string;
  timestamp: string; // ISO date string
  usuarioId: string;
  acao: AuditoriaAcao;
  entidadeId: string;
  detalhes: string;
  estadoAnterior?: any;
  estadoNovo?: any;
  ip?: string;
  justificativa?: string;
}

export type UserRole = 'COMPRADOR' | 'FORNECEDOR';

export type Perfil =
  | 'SECRETARIO_SAUDE'
  | 'GESTOR_ESTOQUE'
  | 'FARMACIA'
  | 'MEDICO'
  | 'ENTREGADOR'
  | 'POSTO_SAUDE'
  | 'REGULADOR'
  | 'RECEPCIONISTA_UBS'
  | 'GESTOR_UBS'
  | 'ENFERMEIRO'
  | 'TEC_ENFERMAGEM'
  | 'DENTISTA'
  | 'PSICOLOGO'
  | 'ASSISTENTE_SOCIAL'
  | 'FARMACEUTICO'
  | 'FISIOTERAPEUTA';

export type UserPerfil = Perfil;

export const PERFIS_ASSISTENCIAIS_FE: readonly Perfil[] = [
  'MEDICO',
  'ENFERMEIRO',
  'TEC_ENFERMAGEM',
  'DENTISTA',
  'PSICOLOGO',
  'ASSISTENTE_SOCIAL',
  'FARMACEUTICO',
  'FISIOTERAPEUTA',
];

export const isPerfilAssistencialFE = (perfil?: Perfil | null): boolean =>
  Boolean(perfil && PERFIS_ASSISTENCIAIS_FE.includes(perfil));

export interface User {
  id: string;
  nome: string;
  role: UserRole;
  email?: string;
  cpf?: string;
  perfil?: Perfil | null;
  tenantSchema?: string | null;
  unidadeId?: string | null;
  unidadeNome?: string;
  conselhoTipo?: string | null;
  conselhoNumero?: string | null;
  conselhoUf?: string | null;
  cbo?: string | null;
}

// ─── Módulo Regulação ───────────────────────────────────────────────────────────

export type StatusAgendamento = 
  | 'AGUARDANDO_ATENDIMENTO_MEDICO'
  | 'AGUARDANDO_REGULACAO'
  | 'PRE_AGENDADO' 
  | 'AGUARDANDO_RESPOSTA_PACIENTE'
  | 'CONFIRMADO'
  | 'CANCELADO';

export type TipoAtendimento = 'SUS' | 'PARCERIA';

export type SexoPaciente = 'MASCULINO' | 'FEMININO' | 'OUTRO' | 'PREFIRO_NAO_INFORMAR';

export interface Paciente {
  id: string;
  prontuario: string;
  cpf: string;
  cartaoSus?: string | null;
  nomeCompleto: string;
  dataNascimento: string | null; // ISO date string; null while queue registration is incomplete
  sexo: SexoPaciente;
  orientacaoSexual?: string | null;
  identidadeGenero?: string | null;
  nomeSocial?: string | null;
  municipioNascimento?: string | null;
  nacionalidade: string;
  paisNascimento: string;
  corRaca: string;
  etnia?: string | null;
  tipoSanguineo?: string | null;
  prontuariosAntigos?: string | null;
  alergias?: string | null;
  familia?: string | null;
  area?: string | null;
  subarea?: string | null;
  escolaridade?: string | null;

  celular: string;
  telefone?: string | null;
  email?: string | null;
  nomeMae?: string | null;
  maeDesconhecida: boolean;
  nomePai?: string | null;
  paiDesconhecido: boolean;

  rg?: string | null;
  orgaoEmissor?: string | null;
  ufRg?: string | null;
  dataExpedicaoRg?: string | null;
  nis?: string | null;
  certidaoNascimento?: string | null;
  dataObito?: string | null;
  tituloEleitor?: string | null;
  estadoCivil?: string | null;
  funcionarioExterno: boolean;
  observacao?: string | null;
  profissaoCbo?: string | null;
  localTrabalho?: string | null;

  situacaoRua: boolean;
  cep: string;
  tipoLogradouro: string;
  logradouro: string;
  numero: string;
  bairro: string;
  complemento?: string | null;
  municipio: string;
  localizacao: string;

  unidadeOrigemId?: string | null;
  unidadeOrigemNome?: string;
  criadoEm: string;
  atualizadoEm: string;
}

export interface FilaRegulacao {
  id: string;
  unidadeEsfId: string;
  unidadeEsfNome?: string;
  responsavelEncaminhamento: string;
  acsResponsavel: string;
  pacienteId: string;
  paciente?: Paciente;
  tipoAtendimento: TipoAtendimento;
  procedimentoSolicitado: string;
  observacaoClinica?: string;
  anexoUrl?: string;
  dataAgendada?: string;
  horaAgendada?: string;
  localAgendamento?: string;
  statusAgendamento: StatusAgendamento;
  criadoPorUsuarioId: string;
  criadoPorNome?: string;
  agendadoPorUsuarioId?: string;
  agendadoPorNome?: string;
  criadoEm: string;
  atualizadoEm: string;
}

// ─── Módulo Prontuário Eletrônico Único (Fase 1) ─────────────────────────────

export type StatusAtendimentoClinico =
  | 'AGUARDANDO_TRIAGEM'
  | 'EM_TRIAGEM'
  | 'AGUARDANDO_ATENDIMENTO'
  | 'EM_ATENDIMENTO'
  | 'FINALIZADO'
  | 'CANCELADO';

export type ClassificacaoRisco =
  | 'NAO_URGENTE'
  | 'POUCO_URGENTE'
  | 'URGENTE'
  | 'MUITO_URGENTE'
  | 'EMERGENCIA';

export type NivelSigiloProntuario = 'ADMINISTRATIVO' | 'CLINICO_GERAL' | 'RESTRITO_CATEGORIA';

export type CategoriaClinica =
  | 'MEDICO'
  | 'ENFERMAGEM'
  | 'ODONTOLOGIA'
  | 'PSICOLOGIA'
  | 'SERVICO_SOCIAL'
  | 'FARMACIA'
  | 'FISIOTERAPIA'
  | 'ADMINISTRATIVO';

export type ContextoSigiloClinico =
  | 'AMBULATORIAL_GERAL'
  | 'SAUDE_MENTAL'
  | 'UTI_INTERNACAO'
  | 'SIGILO_MANUAL';

export type TipoEntradaAtendimento = 'FILA_RECEPCAO' | 'ATENDIMENTO_DIRETO';
export type TipoAtestadoClinico = 'ATESTADO_MEDICO' | 'DECLARACAO_COMPARECIMENTO';

export interface ProfissionalResumo {
  id: string;
  nome: string;
  perfil?: Perfil | null;
  conselhoTipo?: string | null;
  conselhoNumero?: string | null;
  conselhoUf?: string | null;
  cbo?: string | null;
}

export interface TriagemSinaisVitais {
  id?: string;
  atendimentoId?: string;
  pressaoSistolica?: number | null;
  pressaoDiastolica?: number | null;
  freqCardiaca?: number | null;
  freqRespiratoria?: number | null;
  temperatura?: number | string | null;
  saturacaoO2?: number | null;
  glicemiaCapilar?: number | null;
  glicemiaCondicao?: 'JEJUM' | 'POS_PRANDIAL' | 'AO_ACASO' | null;
  escalaDor?: number | null;
  pesoKg?: number | string | null;
  alturaCm?: number | string | null;
  queixaPrincipal: string;
  classificacaoRisco: ClassificacaoRisco;
  alergiasInformadas?: string | null;
  alergiasNegadas?: boolean;
  observacao?: string | null;
  registradoEm?: string;
  profissional?: ProfissionalResumo;
}

export interface PrescricaoItem {
  id?: string;
  catmatCodigo?: string | null;
  medicamentoNome: string;
  concentracao?: string | null;
  formaFarmaceutica?: string | null;
  posologia: string;
  viaAdministracao?: string | null;
  duracaoDias?: number | null;
  quantidade?: string | null;
  usoContinuo?: boolean;
  observacao?: string | null;
  disponivelRedeMomento?: boolean | null;
  alertaAlergiaConfirmado?: boolean;
  justificativaAlergia?: string | null;
}

export interface AtestadoClinico {
  id?: string;
  tipo: TipoAtestadoClinico;
  diasAfastamento?: number | null;
  dataInicio: string;
  incluirCid?: boolean;
  cid10Codigo?: string | null;
  texto: string;
  emitidoPor?: ProfissionalResumo;
  emitidoEm?: string;
}

export interface ProntuarioAdendo {
  id: string;
  texto: string;
  categoriaAutor: CategoriaClinica;
  autor: ProfissionalResumo;
  criadoEm: string;
}

export interface ProntuarioAnexo {
  id: string;
  nomeOriginal: string;
  mimeType: string;
  tamanhoBytes: number;
  descricao?: string | null;
  nivelSigilo: NivelSigiloProntuario;
  categoriaAutor: CategoriaClinica;
  criadoEm: string;
  enviadoPor?: ProfissionalResumo;
}

export interface AtendimentoClinico {
  id: string;
  pacienteId: string;
  paciente?: {
    id: string;
    prontuario: string;
    cpf?: string | null;
    cartaoSus?: string | null;
    nomeCompleto: string;
    nomeSocial?: string | null;
    dataNascimento?: string | null;
    sexo: SexoPaciente;
    tipoSanguineo?: string | null;
    alergias?: string | null;
    alergiasNegadas?: boolean;
    condicoesCronicas?: string | null;
    medicamentosUsoContinuo?: string | null;
    gestante?: boolean;
    dum?: string | null;
    celular?: string;
    nomeMae?: string | null;
    unidadeOrigem?: { id: string; nome: string } | null;
  };
  unidadeId: string;
  unidade?: { id: string; nome: string; cnes?: string | null; tipo?: string };
  profissionalId?: string | null;
  profissional?: ProfissionalResumo | null;
  categoriaAutor: CategoriaClinica;
  status: StatusAtendimentoClinico;
  tipoEntrada: TipoEntradaAtendimento;
  nivelSigilo: NivelSigiloProntuario;
  contextoSigilo?: ContextoSigiloClinico;
  motivoVisita?: string | null;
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
  abertoEm: string;
  iniciadoEm?: string | null;
  finalizadoEm?: string | null;
  canceladoEm?: string | null;
  motivoCancelamento?: string | null;
  hashIntegridade?: string | null;
  alertaRetorno72h?: {
    ativo: boolean;
    ultimoAtendimentoEm: string | null;
    ultimoAtendimentoId: string | null;
  };
  restritoAdministrativo?: boolean;
  sigiloRestrito?: boolean;
  acessoViaEmergencia?: boolean;
  acessoEmergencialExpiraEm?: string | null;
  mensagemSigilo?: string;
  classificacaoRisco?: ClassificacaoRisco | null;
  triagem?: TriagemSinaisVitais | null;
  prescricaoItens?: PrescricaoItem[];
  atestados?: AtestadoClinico[];
  adendos?: ProntuarioAdendo[];
  anexos?: ProntuarioAnexo[];
  fichasRegulacao?: Array<{
    id: string;
    procedimentoSolicitado: string;
    statusAgendamento: StatusAgendamento;
    criadoEm: string;
    dataAgendada?: string | null;
    localAgendamento?: string | null;
  }>;
}

export interface ProntuarioPacienteResponse {
  paciente: {
    id: string;
    prontuario: string;
    cpf?: string | null;
    cartaoSus?: string | null;
    nomeCompleto: string;
    nomeSocial?: string | null;
    dataNascimento?: string | null;
    sexo: SexoPaciente;
    tipoSanguineo?: string | null;
    alergias?: string | null;
    alergiasNegadas?: boolean;
    condicoesCronicas?: string | null;
    medicamentosUsoContinuo?: string | null;
    gestante?: boolean;
    dum?: string | null;
    celular?: string;
    telefone?: string | null;
    email?: string | null;
    nomeMae?: string | null;
    bairro?: string;
    municipio?: string;
    logradouro?: string;
    numero?: string;
    prontuariosAntigos?: string | null;
    observacao?: string | null;
    unidadeOrigem?: { id: string; nome: string } | null;
  };
  perfilAssistencial: boolean;
  acessosEmergenciaisAtivos: Array<{
    id: string;
    atendimentoId?: string | null;
    expiraEm: string;
  }>;
  historicoAcessosEmergenciais?: Array<{
    id: string;
    atendimentoId?: string | null;
    categoriaUsuario: CategoriaClinica;
    justificativa: string;
    concedidoEm: string;
    expiraEm: string;
    usuario: { id: string; nome: string; perfil?: Perfil | null };
  }>;
  alertaRetorno72h?: {
    ativo: boolean;
    ultimoAtendimentoEm: string | null;
    ultimoAtendimentoId: string | null;
  } | null;
  atendimentos: AtendimentoClinico[];
  fichasRegulacao: Array<{
    id: string;
    procedimentoSolicitado: string;
    statusAgendamento: StatusAgendamento;
    tipoAtendimento: TipoAtendimento;
    dataAgendada?: string | null;
    horaAgendada?: string | null;
    localAgendamento?: string | null;
    responsavelEncaminhamento: string;
    observacaoClinica?: string | null;
    atendimentoClinicoId?: string | null;
    criadoEm: string;
    unidadeEsf?: { id: string; nome: string };
  }>;
}

export interface MedicamentoCatalogoItem {
  catmatCodigo: string;
  nome: string;
  principioAtivo?: string | null;
  concentracao?: string | null;
  formaFarmaceutica?: string | null;
  saldoCd: number;
  saldoUnidade: number;
  disponivelRede: boolean;
}

export interface Cid10CatalogoItem {
  codigo: string;
  descricao: string;
  grupo: string;
}
