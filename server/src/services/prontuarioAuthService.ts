import crypto from 'crypto';
import { CategoriaClinica, ContextoSigiloClinico, NivelSigiloProntuario, Perfil } from '@prisma/client';
import prisma from '../config/prisma';

export const PERFIS_ASSISTENCIAIS: readonly Perfil[] = [
  'MEDICO',
  'ENFERMEIRO',
  'TEC_ENFERMAGEM',
  'DENTISTA',
  'PSICOLOGO',
  'ASSISTENTE_SOCIAL',
  'FARMACEUTICO',
  'FISIOTERAPEUTA',
] as const;

export const PERFIS_TRIAGEM: readonly Perfil[] = [
  'ENFERMEIRO',
  'TEC_ENFERMAGEM',
  'MEDICO',
] as const;

export const PERFIS_RECEPCAO_OU_GESTAO: readonly Perfil[] = [
  'RECEPCIONISTA_UBS',
  'GESTOR_UBS',
  'POSTO_SAUDE',
  'REGULADOR',
  'SECRETARIO_SAUDE',
] as const;

export const PERFIS_PRONTUARIO_LEITURA: readonly Perfil[] = [
  ...PERFIS_ASSISTENCIAIS,
  ...PERFIS_RECEPCAO_OU_GESTAO,
] as const;

export const PERFIS_UBS_ACESSO: readonly string[] = [
  'POSTO_SAUDE',
  'GESTOR_UBS',
  'RECEPCIONISTA_UBS',
  ...PERFIS_ASSISTENCIAIS,
] as const;

export function mapPerfilToCategoria(perfil?: string | null): CategoriaClinica {
  switch (perfil) {
    case 'MEDICO':
      return 'MEDICO';
    case 'ENFERMEIRO':
    case 'TEC_ENFERMAGEM':
      return 'ENFERMAGEM';
    case 'DENTISTA':
      return 'ODONTOLOGIA';
    case 'PSICOLOGO':
      return 'PSICOLOGIA';
    case 'ASSISTENTE_SOCIAL':
      return 'SERVICO_SOCIAL';
    case 'FARMACEUTICO':
    case 'FARMACIA':
      return 'FARMACIA';
    case 'FISIOTERAPEUTA':
      return 'FISIOTERAPIA';
    default:
      return 'ADMINISTRATIVO';
  }
}

export function isPerfilAssistencial(perfil?: string | null): boolean {
  if (!perfil) return false;
  return (PERFIS_ASSISTENCIAIS as readonly string[]).includes(perfil);
}

export function isPerfilRecepcaoOuGestao(perfil?: string | null): boolean {
  if (!perfil) return false;
  return (PERFIS_RECEPCAO_OU_GESTAO as readonly string[]).includes(perfil);
}

export function determinarSigiloPadrao(
  perfil?: string | null,
  contextoSigilo?: ContextoSigiloClinico | null
): NivelSigiloProntuario {
  if (perfil === 'PSICOLOGO') {
    return 'RESTRITO_CATEGORIA';
  }
  if (
    contextoSigilo === 'SAUDE_MENTAL' ||
    contextoSigilo === 'UTI_INTERNACAO' ||
    contextoSigilo === 'SIGILO_MANUAL'
  ) {
    return 'RESTRITO_CATEGORIA';
  }
  return 'CLINICO_GERAL';
}

export function rotuloCategoriaClinica(categoria: CategoriaClinica | string): string {
  const labels: Record<string, string> = {
    MEDICO: 'Medicina',
    ENFERMAGEM: 'Enfermagem',
    ODONTOLOGIA: 'Odontologia',
    PSICOLOGIA: 'Psicologia',
    SERVICO_SOCIAL: 'Serviço Social',
    FARMACIA: 'Farmácia',
    FISIOTERAPIA: 'Fisioterapia',
    ADMINISTRATIVO: 'Administrativo',
  };
  return labels[categoria] || categoria;
}

export interface AcessoEmergencialAtivo {
  id?: string;
  pacienteId: string;
  atendimentoId?: string | null;
  usuarioId: string;
  expiraEm: Date;
}

export interface AtendimentoParaSigilo {
  id: string;
  pacienteId: string;
  unidadeId: string;
  abertoPorId: string;
  profissionalId?: string | null;
  categoriaAutor: CategoriaClinica;
  status: string;
  tipoEntrada: string;
  nivelSigilo: NivelSigiloProntuario;
  contextoSigilo: ContextoSigiloClinico;
  motivoVisita?: string | null;
  abertoEm: Date;
  iniciadoEm?: Date | null;
  finalizadoEm?: Date | null;
  canceladoEm?: Date | null;
  motivoCancelamento?: string | null;
  unidade?: any;
  profissional?: any;
  abertoPor?: any;
  triagem?: any;
  prescricaoItens?: any[];
  atestados?: any[];
  adendos?: any[];
  anexos?: any[];
  fichasRegulacao?: any[];
  paciente?: any;
  [key: string]: any;
}

export interface DecisaoAcessoClinico {
  permitido: boolean;
  motivo: string;
  viaEmergencia?: boolean;
  acessoEmergencialExpiraEm?: Date | null;
}

export function podeLerConteudoClinico(
  atendimento: Pick<
    AtendimentoParaSigilo,
    'id' | 'pacienteId' | 'profissionalId' | 'abertoPorId' | 'categoriaAutor' | 'nivelSigilo'
  >,
  userPerfil?: string | null,
  userId?: string | null,
  acessosEmergenciaisAtivos: AcessoEmergencialAtivo[] = [],
  agora: Date = new Date()
): DecisaoAcessoClinico {
  if (!isPerfilAssistencial(userPerfil)) {
    return {
      permitido: false,
      motivo: 'PERFIL_ADMINISTRATIVO',
    };
  }

  if (atendimento.nivelSigilo === 'ADMINISTRATIVO' || atendimento.nivelSigilo === 'CLINICO_GERAL') {
    return {
      permitido: true,
      motivo: 'CLINICO_COMPARTILHADO',
    };
  }

  // RESTRITO_CATEGORIA
  if (userId && atendimento.profissionalId && atendimento.profissionalId === userId) {
    return {
      permitido: true,
      motivo: 'AUTOR_PROFISSIONAL',
    };
  }

  if (userId && atendimento.abertoPorId === userId && !atendimento.profissionalId) {
    return {
      permitido: true,
      motivo: 'AUTOR_ABERTURA',
    };
  }

  const categoriaUsuario = mapPerfilToCategoria(userPerfil);
  if (categoriaUsuario === atendimento.categoriaAutor && categoriaUsuario !== 'ADMINISTRATIVO') {
    return {
      permitido: true,
      motivo: 'MESMA_CATEGORIA',
    };
  }

  if (userId) {
    const emergencia = acessosEmergenciaisAtivos.find(
      (acesso) =>
        acesso.usuarioId === userId &&
        acesso.pacienteId === atendimento.pacienteId &&
        (!acesso.atendimentoId || acesso.atendimentoId === atendimento.id) &&
        new Date(acesso.expiraEm).getTime() > agora.getTime()
    );
    if (emergencia) {
      return {
        permitido: true,
        motivo: 'ACESSO_EMERGENCIAL',
        viaEmergencia: true,
        acessoEmergencialExpiraEm: emergencia.expiraEm,
      };
    }
  }

  return {
    permitido: false,
    motivo: 'RESTRITO_CATEGORIA',
  };
}

export function projetarAtendimento(
  atendimento: AtendimentoParaSigilo,
  userPerfil?: string | null,
  userId?: string | null,
  acessosEmergenciaisAtivos: AcessoEmergencialAtivo[] = [],
  agora: Date = new Date()
) {
  const decisao = podeLerConteudoClinico(
    atendimento,
    userPerfil,
    userId,
    acessosEmergenciaisAtivos,
    agora
  );

  // Projeção administrativa estrita: nunca vaza SOAP, triagem, CID, prescrição, atestados, adendos ou anexos.
  if (!isPerfilAssistencial(userPerfil)) {
    return {
      id: atendimento.id,
      pacienteId: atendimento.pacienteId,
      paciente: atendimento.paciente
        ? {
            id: atendimento.paciente.id,
            nomeCompleto: atendimento.paciente.nomeCompleto,
            nomeSocial: atendimento.paciente.nomeSocial,
            prontuario: atendimento.paciente.prontuario,
            cpf: atendimento.paciente.cpf,
            cartaoSus: atendimento.paciente.cartaoSus,
            dataNascimento: atendimento.paciente.dataNascimento,
            sexo: atendimento.paciente.sexo,
          }
        : undefined,
      unidadeId: atendimento.unidadeId,
      unidade: atendimento.unidade,
      status: atendimento.status,
      tipoEntrada: atendimento.tipoEntrada,
      motivoVisita: atendimento.motivoVisita ?? null,
      nivelSigilo: 'ADMINISTRATIVO' as const,
      // LGPD estrita: não expõe especialidade/categoria sensível (ex.: PSICOLOGIA) nem profissional na visão administrativa.
      categoriaAutor: 'ADMINISTRATIVO' as const,
      abertoEm: atendimento.abertoEm,
      iniciadoEm: atendimento.iniciadoEm ?? null,
      finalizadoEm: atendimento.finalizadoEm ?? null,
      canceladoEm: atendimento.canceladoEm ?? null,
      motivoCancelamento: atendimento.motivoCancelamento ?? null,
      restritoAdministrativo: true,
      sigiloRestrito: false,
      acessoViaEmergencia: false,
      triagem: null,
      classificacaoRisco: atendimento.triagem?.classificacaoRisco ?? null,
      profissional: null,
    };
  }

  // Profissional assistencial bloqueado por sigilo de categoria
  if (!decisao.permitido) {
    return {
      id: atendimento.id,
      pacienteId: atendimento.pacienteId,
      paciente: atendimento.paciente
        ? {
            id: atendimento.paciente.id,
            nomeCompleto: atendimento.paciente.nomeCompleto,
            nomeSocial: atendimento.paciente.nomeSocial,
            prontuario: atendimento.paciente.prontuario,
            cpf: atendimento.paciente.cpf,
            cartaoSus: atendimento.paciente.cartaoSus,
            dataNascimento: atendimento.paciente.dataNascimento,
            sexo: atendimento.paciente.sexo,
            alergias: atendimento.paciente.alergias,
          }
        : undefined,
      unidadeId: atendimento.unidadeId,
      unidade: atendimento.unidade,
      status: atendimento.status,
      tipoEntrada: atendimento.tipoEntrada,
      categoriaAutor: atendimento.categoriaAutor,
      nivelSigilo: atendimento.nivelSigilo,
      contextoSigilo: atendimento.contextoSigilo,
      abertoEm: atendimento.abertoEm,
      iniciadoEm: atendimento.iniciadoEm ?? null,
      finalizadoEm: atendimento.finalizadoEm ?? null,
      canceladoEm: atendimento.canceladoEm ?? null,
      restritoAdministrativo: false,
      sigiloRestrito: true,
      acessoViaEmergencia: false,
      mensagemSigilo: `Registro restrito à categoria ${rotuloCategoriaClinica(atendimento.categoriaAutor)} (${atendimento.contextoSigilo.replace(/_/g, ' ')}). Use Acesso Emergencial Justificado somente em situação clínica que exija consulta imediata.`,
      profissional: atendimento.profissional
        ? {
            id: atendimento.profissional.id,
            nome: atendimento.profissional.nome,
            perfil: atendimento.profissional.perfil,
          }
        : null,
      triagem: null,
      prescricaoItens: [],
      atestados: [],
      adendos: [],
      anexos: [],
      fichasRegulacao: [],
    };
  }

  return {
    ...atendimento,
    restritoAdministrativo: false,
    sigiloRestrito: false,
    acessoViaEmergencia: Boolean(decisao.viaEmergencia),
    acessoEmergencialExpiraEm: decisao.acessoEmergencialExpiraEm ?? null,
  };
}

export interface AuditoriaForenseMeta {
  ip?: string | null;
  userAgent?: string | null;
  unidadeId?: string | null;
}

const TERMOS_ALERGIA_IGNORADOS = new Set([
  'nega',
  'negar',
  'nenhum',
  'nenhuma',
  'nada',
  'sem',
  'nao',
  'null',
  'desconhece',
]);

function normalizarTexto(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Cruza a lista textual de alergias registradas do paciente com o nome/princípio ativo
 * de um medicamento a ser prescrito. Retorna os termos alérgicos coincidentes.
 */
export function verificarConflitoAlergia(
  alergiasTexto: string | null | undefined,
  alergiasNegadas: boolean | null | undefined,
  medicamentoNome: string,
  principioAtivo?: string | null
): string[] {
  if (alergiasNegadas || !alergiasTexto || !alergiasTexto.trim()) return [];
  const alvo = normalizarTexto(`${medicamentoNome} ${principioAtivo || ''}`);
  if (!alvo) return [];

  const tokensBrutos = alergiasTexto
    .split(/[,;\n/+]+|\s+e\s+/i)
    .map((t) => t.trim())
    .filter(Boolean);

  const conflitos: string[] = [];
  for (const bruto of tokensBrutos) {
    const norm = normalizarTexto(bruto).replace(/^(alergia\s+a|alergico\s+a)\s+/i, '').trim();
    if (norm.length < 4 || TERMOS_ALERGIA_IGNORADOS.has(norm)) continue;
    if (alvo.includes(norm)) {
      conflitos.push(bruto);
    }
  }
  return [...new Set(conflitos)];
}

function stableSortValue(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(stableSortValue);
  if (value && typeof value === 'object') {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      const v = (value as Record<string, unknown>)[key];
      if (v !== undefined) sorted[key] = stableSortValue(v);
    }
    return sorted;
  }
  return value;
}

export function calcularHashIntegridadeAtendimento(payload: Record<string, unknown>): string {
  const canonical = JSON.stringify(stableSortValue(payload));
  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
}

export async function registrarAuditoriaProntuario(
  usuarioId: string,
  acao: string,
  entidadeId: string,
  dadosDepois?: Record<string, unknown> | null,
  justificativa?: string | null,
  meta?: AuditoriaForenseMeta
): Promise<void> {
  try {
    const payload: Record<string, unknown> = {
      ...(dadosDepois || {}),
      ...(meta
        ? {
            _forense: {
              ip: meta.ip || null,
              userAgent: meta.userAgent ? meta.userAgent.slice(0, 300) : null,
              unidadeId: meta.unidadeId || null,
            },
          }
        : {}),
    };
    await prisma.auditoria.create({
      data: {
        usuarioId,
        acao,
        entidadeId,
        dadosDepois: (Object.keys(payload).length > 0 ? payload : undefined) as any,
        justificativa: justificativa ?? null,
      },
    });
  } catch (err) {
    console.error('[ProntuarioAuditoria] Falha ao gravar auditoria:', err);
  }
}
