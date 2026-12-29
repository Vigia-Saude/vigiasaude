import {
  ClassificacaoRisco,
  ContextoSigiloClinico,
  Prisma,
  StatusAtendimentoClinico,
  TipoAtestadoClinico,
  TipoEntradaAtendimento,
} from '@prisma/client';
import path from 'path';
import fs from 'fs';
import { randomUUID } from 'crypto';
import prisma from '../config/prisma';
import { getPrismaForSchema } from '../lib/prismaFactory';
import {
  AuditoriaForenseMeta,
  calcularHashIntegridadeAtendimento,
  determinarSigiloPadrao,
  isPerfilAssistencial,
  mapPerfilToCategoria,
  podeLerConteudoClinico,
  projetarAtendimento,
  registrarAuditoriaProntuario,
  verificarConflitoAlergia,
} from './prontuarioAuthService';

export class ProntuarioError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export interface AuthUserContext {
  id: string;
  role: string;
  perfil?: string | null;
  unidadeId?: string | null;
  tenantSchema?: string | null;
  ip?: string | null;
  userAgent?: string | null;
}

function metaFromUser(user: AuthUserContext): AuditoriaForenseMeta {
  return {
    ip: user.ip || null,
    userAgent: user.userAgent || null,
    unidadeId: user.unidadeId || null,
  };
}

const PRIVATE_UPLOAD_DIR = path.join(__dirname, '..', '..', 'private_uploads', 'prontuario');
if (!fs.existsSync(PRIVATE_UPLOAD_DIR)) {
  fs.mkdirSync(PRIVATE_UPLOAD_DIR, { recursive: true });
}

const profissionalSelect = {
  id: true,
  nome: true,
  perfil: true,
  conselhoTipo: true,
  conselhoNumero: true,
  conselhoUf: true,
  cbo: true,
} as const;

const pacienteResumoSelect = {
  id: true,
  prontuario: true,
  cpf: true,
  cartaoSus: true,
  nomeCompleto: true,
  nomeSocial: true,
  dataNascimento: true,
  sexo: true,
  tipoSanguineo: true,
  alergias: true,
  alergiasNegadas: true,
  condicoesCronicas: true,
  medicamentosUsoContinuo: true,
  gestante: true,
  dum: true,
  celular: true,
  nomeMae: true,
  unidadeOrigem: { select: { id: true, nome: true } },
} as const;

const atendimentoInclude = {
  paciente: { select: pacienteResumoSelect },
  unidade: { select: { id: true, nome: true, cnes: true, tipo: true } },
  abertoPor: { select: { id: true, nome: true, perfil: true } },
  profissional: { select: profissionalSelect },
  triagem: {
    include: {
      profissional: { select: profissionalSelect },
    },
  },
  prescricaoItens: { orderBy: { criadoEm: 'asc' as const } },
  atestados: {
    include: { emitidoPor: { select: profissionalSelect } },
    orderBy: { emitidoEm: 'desc' as const },
  },
  adendos: {
    include: { autor: { select: profissionalSelect } },
    orderBy: { criadoEm: 'asc' as const },
  },
  anexos: {
    include: { enviadoPor: { select: profissionalSelect } },
    orderBy: { criadoEm: 'desc' as const },
  },
  fichasRegulacao: {
    select: {
      id: true,
      procedimentoSolicitado: true,
      statusAgendamento: true,
      criadoEm: true,
      dataAgendada: true,
      localAgendamento: true,
    },
    orderBy: { criadoEm: 'desc' as const },
  },
};

function getDayBounds(dateStr?: string): { start: Date; end: Date } {
  if (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const start = new Date(`${dateStr}T00:00:00.000-04:00`);
    const end = new Date(`${dateStr}T23:59:59.999-04:00`);
    return { start, end };
  }
  const now = new Date();
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const end = new Date(now);
  end.setHours(23, 59, 59, 999);
  return { start, end };
}

function formatarConselho(prof?: {
  nome?: string | null;
  conselhoTipo?: string | null;
  conselhoNumero?: string | null;
  conselhoUf?: string | null;
} | null): string {
  if (!prof?.nome) return 'Profissional de Saúde';
  if (prof.conselhoTipo && prof.conselhoNumero) {
    const uf = prof.conselhoUf ? `-${prof.conselhoUf}` : '';
    return `${prof.nome} (${prof.conselhoTipo}${uf} ${prof.conselhoNumero})`;
  }
  return prof.nome;
}

async function resolveUnidadeId(requestedUnidadeId?: string | null, userUnidadeId?: string | null): Promise<string> {
  const candidate = userUnidadeId || requestedUnidadeId;
  if (candidate) {
    const exists = await prisma.unidade.findUnique({ where: { id: candidate }, select: { id: true } });
    if (exists) return exists.id;
  }
  const fallback = await prisma.unidade.findFirst({
    where: { ativa: true, deletedAt: null },
    orderBy: { criadoEm: 'asc' },
    select: { id: true },
  });
  if (!fallback) {
    throw new ProntuarioError(400, 'Nenhuma unidade de saúde ativa encontrada para vincular o atendimento.');
  }
  return fallback.id;
}

async function buscarAcessosEmergenciaisAtivos(usuarioId: string, pacienteId?: string) {
  return prisma.prontuarioAcessoEmergencial.findMany({
    where: {
      usuarioId,
      ...(pacienteId ? { pacienteId } : {}),
      expiraEm: { gt: new Date() },
    },
    select: {
      id: true,
      pacienteId: true,
      atendimentoId: true,
      usuarioId: true,
      expiraEm: true,
    },
  });
}

export class ProntuarioService {
  async listarFilaDia(
    user: AuthUserContext,
    params: { data?: string; status?: string; unidadeId?: string; apenasAbertos?: boolean }
  ) {
    const targetUnidadeId = user.unidadeId || params.unidadeId || undefined;
    const { start, end } = getDayBounds(params.data);

    const where: Prisma.AtendimentoClinicoWhereInput = {
      ...(targetUnidadeId ? { unidadeId: targetUnidadeId } : {}),
      ...(params.status ? { status: params.status as StatusAtendimentoClinico } : {}),
    };

    if (params.apenasAbertos) {
      where.status = {
        in: ['AGUARDANDO_TRIAGEM', 'EM_TRIAGEM', 'AGUARDANDO_ATENDIMENTO', 'EM_ATENDIMENTO'],
      };
    } else if (!params.status) {
      where.OR = [
        { abertoEm: { gte: start, lte: end } },
        {
          status: {
            in: ['AGUARDANDO_TRIAGEM', 'EM_TRIAGEM', 'AGUARDANDO_ATENDIMENTO', 'EM_ATENDIMENTO'],
          },
        },
      ];
    }

    const atendimentos = await prisma.atendimentoClinico.findMany({
      where,
      include: atendimentoInclude,
      orderBy: [{ abertoEm: 'asc' }],
      take: 150,
    });

    const acessos = isPerfilAssistencial(user.perfil)
      ? await buscarAcessosEmergenciaisAtivos(user.id)
      : [];

    const itens = atendimentos.map((atd) => projetarAtendimento(atd, user.perfil, user.id, acessos));

    const contadores = {
      aguardandoTriagem: atendimentos.filter((a) => a.status === 'AGUARDANDO_TRIAGEM' || a.status === 'EM_TRIAGEM').length,
      aguardandoAtendimento: atendimentos.filter((a) => a.status === 'AGUARDANDO_ATENDIMENTO').length,
      emAtendimento: atendimentos.filter((a) => a.status === 'EM_ATENDIMENTO').length,
      finalizados: atendimentos.filter((a) => a.status === 'FINALIZADO').length,
      cancelados: atendimentos.filter((a) => a.status === 'CANCELADO').length,
    };

    return { itens, contadores };
  }

  async criarAtendimento(
    user: AuthUserContext,
    input: {
      pacienteId: string;
      unidadeId?: string;
      motivoVisita?: string;
      tipoEntrada?: TipoEntradaAtendimento;
      pularTriagem?: boolean;
      contextoSigilo?: ContextoSigiloClinico;
    }
  ) {
    const paciente = await prisma.paciente.findUnique({
      where: { id: input.pacienteId },
      select: { id: true, nomeCompleto: true },
    });
    if (!paciente) {
      throw new ProntuarioError(404, 'Paciente não encontrado.');
    }

    const unidadeId = await resolveUnidadeId(input.unidadeId, user.unidadeId);
    const assistencial = isPerfilAssistencial(user.perfil);
    const isDireto = input.tipoEntrada === 'ATENDIMENTO_DIRETO';

    if (isDireto && !assistencial) {
      throw new ProntuarioError(
        403,
        'Apenas profissionais assistenciais podem iniciar atendimento clínico direto.'
      );
    }

    const contexto: ContextoSigiloClinico = input.contextoSigilo || 'AMBULATORIAL_GERAL';
    const nivelSigilo = isDireto
      ? determinarSigiloPadrao(user.perfil, contexto)
      : 'CLINICO_GERAL';

    const status: StatusAtendimentoClinico = isDireto
      ? 'EM_ATENDIMENTO'
      : input.pularTriagem
        ? 'AGUARDANDO_ATENDIMENTO'
        : 'AGUARDANDO_TRIAGEM';

    const criado = await prisma.atendimentoClinico.create({
      data: {
        pacienteId: paciente.id,
        unidadeId,
        abertoPorId: user.id,
        profissionalId: isDireto ? user.id : null,
        categoriaAutor: isDireto ? mapPerfilToCategoria(user.perfil) : 'ADMINISTRATIVO',
        status,
        tipoEntrada: isDireto ? 'ATENDIMENTO_DIRETO' : 'FILA_RECEPCAO',
        nivelSigilo,
        contextoSigilo: contexto,
        motivoVisita: input.motivoVisita?.trim() || null,
        iniciadoEm: isDireto ? new Date() : null,
      },
      include: atendimentoInclude,
    });

    await registrarAuditoriaProntuario(
      user.id,
      'PRONTUARIO_ATENDIMENTO_ABERTO',
      criado.id,
      {
        pacienteId: paciente.id,
        tipoEntrada: criado.tipoEntrada,
        status: criado.status,
        nivelSigilo: criado.nivelSigilo,
      },
      null,
      metaFromUser(user)
    );

    return projetarAtendimento(criado, user.perfil, user.id, []);
  }

  async cancelarAtendimento(user: AuthUserContext, atendimentoId: string, motivo: string) {
    const atd = await prisma.atendimentoClinico.findUnique({ where: { id: atendimentoId } });
    if (!atd) {
      throw new ProntuarioError(404, 'Atendimento não encontrado.');
    }
    if (atd.status === 'FINALIZADO') {
      throw new ProntuarioError(409, 'Atendimentos finalizados são imutáveis e não podem ser cancelados.');
    }
    if (atd.status === 'CANCELADO') {
      throw new ProntuarioError(409, 'Este atendimento já está cancelado.');
    }

    const atualizado = await prisma.atendimentoClinico.update({
      where: { id: atendimentoId },
      data: {
        status: 'CANCELADO',
        canceladoEm: new Date(),
        motivoCancelamento: motivo.trim(),
      },
      include: atendimentoInclude,
    });

    await registrarAuditoriaProntuario(
      user.id,
      'PRONTUARIO_ATENDIMENTO_CANCELADO',
      atendimentoId,
      { pacienteId: atd.pacienteId },
      motivo.trim()
    );

    const acessos = isPerfilAssistencial(user.perfil)
      ? await buscarAcessosEmergenciaisAtivos(user.id, atd.pacienteId)
      : [];
    return projetarAtendimento(atualizado, user.perfil, user.id, acessos);
  }

  async salvarTriagem(
    user: AuthUserContext,
    atendimentoId: string,
    input: {
      pressaoSistolica?: number | null;
      pressaoDiastolica?: number | null;
      freqCardiaca?: number | null;
      freqRespiratoria?: number | null;
      temperatura?: number | null;
      saturacaoO2?: number | null;
      glicemiaCapilar?: number | null;
      glicemiaCondicao?: string | null;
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
  ) {
    const atd = await prisma.atendimentoClinico.findUnique({ where: { id: atendimentoId } });
    if (!atd) throw new ProntuarioError(404, 'Atendimento não encontrado.');
    if (atd.status === 'FINALIZADO' || atd.status === 'CANCELADO') {
      throw new ProntuarioError(409, 'Não é possível alterar a triagem de um atendimento encerrado.');
    }

    const novoStatus: StatusAtendimentoClinico =
      input.encaminharConsultorio === false ? 'EM_TRIAGEM' : 'AGUARDANDO_ATENDIMENTO';

    const atualizado = await prisma.$transaction(async (tx) => {
      await tx.triagemSinaisVitais.upsert({
        where: { atendimentoId },
        create: {
          atendimentoId,
          profissionalId: user.id,
          pressaoSistolica: input.pressaoSistolica ?? null,
          pressaoDiastolica: input.pressaoDiastolica ?? null,
          freqCardiaca: input.freqCardiaca ?? null,
          freqRespiratoria: input.freqRespiratoria ?? null,
          temperatura: input.temperatura ?? null,
          saturacaoO2: input.saturacaoO2 ?? null,
          glicemiaCapilar: input.glicemiaCapilar ?? null,
          glicemiaCondicao: input.glicemiaCondicao ?? null,
          escalaDor: input.escalaDor ?? null,
          pesoKg: input.pesoKg ?? null,
          alturaCm: input.alturaCm ?? null,
          queixaPrincipal: input.queixaPrincipal.trim(),
          classificacaoRisco: input.classificacaoRisco,
          alergiasInformadas: input.alergiasNegadas ? null : input.alergiasInformadas?.trim() || null,
          observacao: input.observacao?.trim() || null,
        },
        update: {
          profissionalId: user.id,
          pressaoSistolica: input.pressaoSistolica ?? null,
          pressaoDiastolica: input.pressaoDiastolica ?? null,
          freqCardiaca: input.freqCardiaca ?? null,
          freqRespiratoria: input.freqRespiratoria ?? null,
          temperatura: input.temperatura ?? null,
          saturacaoO2: input.saturacaoO2 ?? null,
          glicemiaCapilar: input.glicemiaCapilar ?? null,
          glicemiaCondicao: input.glicemiaCondicao ?? null,
          escalaDor: input.escalaDor ?? null,
          pesoKg: input.pesoKg ?? null,
          alturaCm: input.alturaCm ?? null,
          queixaPrincipal: input.queixaPrincipal.trim(),
          classificacaoRisco: input.classificacaoRisco,
          alergiasInformadas: input.alergiasNegadas ? null : input.alergiasInformadas?.trim() || null,
          observacao: input.observacao?.trim() || null,
        },
      });

      if (input.alergiasNegadas === true) {
        await tx.paciente.update({
          where: { id: atd.pacienteId },
          data: { alergias: null, alergiasNegadas: true },
        });
      } else if (input.alergiasInformadas && input.alergiasInformadas.trim().length > 0) {
        await tx.paciente.update({
          where: { id: atd.pacienteId },
          data: { alergias: input.alergiasInformadas.trim(), alergiasNegadas: false },
        });
      }

      return tx.atendimentoClinico.update({
        where: { id: atendimentoId },
        data: { status: novoStatus },
        include: atendimentoInclude,
      });
    });

    await registrarAuditoriaProntuario(
      user.id,
      'PRONTUARIO_TRIAGEM_REGISTRADA',
      atendimentoId,
      {
        pacienteId: atd.pacienteId,
        classificacaoRisco: input.classificacaoRisco,
        escalaDor: input.escalaDor ?? null,
      },
      null,
      metaFromUser(user)
    );

    return projetarAtendimento(atualizado, user.perfil, user.id, []);
  }

  async assumirAtendimento(
    user: AuthUserContext,
    atendimentoId: string,
    contextoSigilo?: ContextoSigiloClinico
  ) {
    const atd = await prisma.atendimentoClinico.findUnique({ where: { id: atendimentoId } });
    if (!atd) throw new ProntuarioError(404, 'Atendimento não encontrado.');
    if (atd.status === 'FINALIZADO' || atd.status === 'CANCELADO') {
      throw new ProntuarioError(409, 'Este atendimento já foi encerrado.');
    }

    const contextoFinal = contextoSigilo || atd.contextoSigilo;
    const nivelSigilo = determinarSigiloPadrao(user.perfil, contextoFinal);
    const categoriaAutor = mapPerfilToCategoria(user.perfil);

    const atualizado = await prisma.atendimentoClinico.update({
      where: { id: atendimentoId },
      data: {
        profissionalId: user.id,
        categoriaAutor,
        nivelSigilo,
        contextoSigilo: contextoFinal,
        status: 'EM_ATENDIMENTO',
        iniciadoEm: atd.iniciadoEm ?? new Date(),
      },
      include: atendimentoInclude,
    });

    await registrarAuditoriaProntuario(user.id, 'PRONTUARIO_ATENDIMENTO_ASSUMIDO', atendimentoId, {
      pacienteId: atd.pacienteId,
      categoriaAutor,
      nivelSigilo,
    });

    return projetarAtendimento(atualizado, user.perfil, user.id, []);
  }

  async salvarEvolucao(
    user: AuthUserContext,
    atendimentoId: string,
    input: {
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
      prescricaoItens?: Array<{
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
      }>;
      atestados?: Array<{
        tipo: TipoAtestadoClinico;
        diasAfastamento?: number | null;
        dataInicio: string;
        incluirCid?: boolean;
        cid10Codigo?: string | null;
        texto: string;
      }>;
    }
  ) {
    const atd = await prisma.atendimentoClinico.findUnique({
      where: { id: atendimentoId },
      include: {
        paciente: { select: { id: true, alergias: true, alergiasNegadas: true } },
      },
    });
    if (!atd) throw new ProntuarioError(404, 'Atendimento não encontrado.');
    if (atd.status === 'FINALIZADO') {
      throw new ProntuarioError(
        409,
        'Atendimento finalizado é imutável (CFM/LGPD). Utilize o recurso de Adendo/Retificação.'
      );
    }
    if (atd.status === 'CANCELADO') {
      throw new ProntuarioError(409, 'Atendimento cancelado não pode ser editado.');
    }

    // Dono do rascunho: somente o profissional que assumiu pode editar o atendimento em andamento.
    if (atd.profissionalId && atd.profissionalId !== user.id) {
      throw new ProntuarioError(
        403,
        'Este atendimento está em andamento com outro profissional. Somente o profissional responsável pode editar ou finalizar o rascunho.'
      );
    }

    const acessos = await buscarAcessosEmergenciaisAtivos(user.id, atd.pacienteId);
    if (atd.profissionalId) {
      const decisao = podeLerConteudoClinico(atd, user.perfil, user.id, acessos);
      if (!decisao.permitido) {
        throw new ProntuarioError(403, 'Sem permissão para editar atendimento restrito de outra categoria.');
      }
    }

    // Validação crítica Alergia × Prescrição (server-side)
    if (Array.isArray(input.prescricaoItens) && input.prescricaoItens.length > 0) {
      for (const item of input.prescricaoItens) {
        const conflitos = verificarConflitoAlergia(
          atd.paciente?.alergias,
          atd.paciente?.alergiasNegadas,
          item.medicamentoNome
        );
        if (conflitos.length > 0) {
          const justOk =
            Boolean(item.alertaAlergiaConfirmado) &&
            typeof item.justificativaAlergia === 'string' &&
            item.justificativaAlergia.trim().length >= 10;
          if (!justOk) {
            throw new ProntuarioError(
              422,
              `ALERTA DE ALERGIA: "${item.medicamentoNome}" conflita com alergia registrada (${conflitos.join(', ')}). Confirme ciência e informe justificativa clínica (mín. 10 caracteres).`
            );
          }
        }
      }
    }

    const contextoFinal = input.contextoSigilo || atd.contextoSigilo;
    const nivelSigilo = determinarSigiloPadrao(user.perfil, contextoFinal);
    const categoriaAutor = atd.profissionalId ? atd.categoriaAutor : mapPerfilToCategoria(user.perfil);

    const atualizado = await prisma.$transaction(async (tx) => {
      if (Array.isArray(input.prescricaoItens)) {
        await tx.prescricaoItem.deleteMany({ where: { atendimentoId } });
        if (input.prescricaoItens.length > 0) {
          await tx.prescricaoItem.createMany({
            data: input.prescricaoItens.map((item) => ({
              atendimentoId,
              catmatCodigo: item.catmatCodigo || null,
              medicamentoNome: item.medicamentoNome.trim(),
              concentracao: item.concentracao || null,
              formaFarmaceutica: item.formaFarmaceutica || null,
              posologia: item.posologia.trim(),
              viaAdministracao: item.viaAdministracao || null,
              duracaoDias: item.duracaoDias ?? null,
              quantidade: item.quantidade || null,
              usoContinuo: Boolean(item.usoContinuo),
              observacao: item.observacao || null,
              disponivelRedeMomento: item.disponivelRedeMomento ?? null,
              alertaAlergiaConfirmado: Boolean(item.alertaAlergiaConfirmado),
              justificativaAlergia: item.alertaAlergiaConfirmado
                ? item.justificativaAlergia?.trim() || null
                : null,
            })),
          });
        }
      }

      if (Array.isArray(input.atestados)) {
        await tx.atestadoClinico.deleteMany({ where: { atendimentoId } });
        if (input.atestados.length > 0) {
          await tx.atestadoClinico.createMany({
            data: input.atestados.map((at) => ({
              atendimentoId,
              tipo: at.tipo,
              diasAfastamento: at.diasAfastamento ?? null,
              dataInicio: new Date(`${at.dataInicio}T00:00:00.000Z`),
              incluirCid: Boolean(at.incluirCid),
              cid10Codigo: at.incluirCid ? at.cid10Codigo || input.cid10Codigo || null : null,
              texto: at.texto.trim(),
              emitidoPorId: user.id,
            })),
          });
        }
      }

      return tx.atendimentoClinico.update({
        where: { id: atendimentoId },
        data: {
          profissionalId: atd.profissionalId || user.id,
          categoriaAutor,
          status: 'EM_ATENDIMENTO',
          iniciadoEm: atd.iniciadoEm ?? new Date(),
          contextoSigilo: contextoFinal,
          nivelSigilo,
          subjetivo: input.subjetivo !== undefined ? input.subjetivo : atd.subjetivo,
          objetivo: input.objetivo !== undefined ? input.objetivo : atd.objetivo,
          avaliacao: input.avaliacao !== undefined ? input.avaliacao : atd.avaliacao,
          plano: input.plano !== undefined ? input.plano : atd.plano,
          evolucaoLivre: input.evolucaoLivre !== undefined ? input.evolucaoLivre : atd.evolucaoLivre,
          cid10Codigo: input.cid10Codigo !== undefined ? input.cid10Codigo : atd.cid10Codigo,
          cid10Descricao: input.cid10Descricao !== undefined ? input.cid10Descricao : atd.cid10Descricao,
          ciap2Codigo: input.ciap2Codigo !== undefined ? input.ciap2Codigo : atd.ciap2Codigo,
          ciap2Descricao: input.ciap2Descricao !== undefined ? input.ciap2Descricao : atd.ciap2Descricao,
          condutaDesfecho: input.condutaDesfecho !== undefined ? input.condutaDesfecho : atd.condutaDesfecho,
        },
        include: atendimentoInclude,
      });
    });

    return projetarAtendimento(atualizado, user.perfil, user.id, acessos);
  }

  async finalizarAtendimento(user: AuthUserContext, atendimentoId: string) {
    const atd = await prisma.atendimentoClinico.findUnique({
      where: { id: atendimentoId },
      include: {
        triagem: true,
        prescricaoItens: { orderBy: { criadoEm: 'asc' } },
        atestados: { orderBy: { emitidoEm: 'asc' } },
      },
    });
    if (!atd) throw new ProntuarioError(404, 'Atendimento não encontrado.');
    if (atd.status === 'FINALIZADO') {
      throw new ProntuarioError(409, 'Este atendimento já foi finalizado.');
    }
    if (atd.status === 'CANCELADO') {
      throw new ProntuarioError(409, 'Não é possível finalizar um atendimento cancelado.');
    }
    if (atd.profissionalId && atd.profissionalId !== user.id) {
      throw new ProntuarioError(
        403,
        'Este atendimento está em andamento com outro profissional. Somente o profissional responsável pode editar ou finalizar o rascunho.'
      );
    }

    const temConteudo = [atd.subjetivo, atd.objetivo, atd.avaliacao, atd.plano, atd.evolucaoLivre].some(
      (txt) => typeof txt === 'string' && txt.trim().length > 0
    );
    if (!temConteudo) {
      throw new ProntuarioError(
        400,
        'Preencha ao menos um campo da evolução clínica (SOAP ou evolução livre) antes de finalizar.'
      );
    }

    const nivelSigilo = determinarSigiloPadrao(user.perfil, atd.contextoSigilo);
    const finalizedAt = new Date();
    const profissionalIdFinal = atd.profissionalId || user.id;
    const categoriaAutorFinal = atd.profissionalId ? atd.categoriaAutor : mapPerfilToCategoria(user.perfil);

    const hashIntegridade = calcularHashIntegridadeAtendimento({
      id: atd.id,
      pacienteId: atd.pacienteId,
      unidadeId: atd.unidadeId,
      profissionalId: profissionalIdFinal,
      categoriaAutor: categoriaAutorFinal,
      nivelSigilo,
      contextoSigilo: atd.contextoSigilo,
      subjetivo: atd.subjetivo,
      objetivo: atd.objetivo,
      avaliacao: atd.avaliacao,
      plano: atd.plano,
      evolucaoLivre: atd.evolucaoLivre,
      cid10Codigo: atd.cid10Codigo,
      cid10Descricao: atd.cid10Descricao,
      ciap2Codigo: atd.ciap2Codigo,
      condutaDesfecho: atd.condutaDesfecho,
      triagem: atd.triagem
        ? {
            pressaoSistolica: atd.triagem.pressaoSistolica,
            pressaoDiastolica: atd.triagem.pressaoDiastolica,
            freqCardiaca: atd.triagem.freqCardiaca,
            freqRespiratoria: atd.triagem.freqRespiratoria,
            temperatura: atd.triagem.temperatura?.toString() ?? null,
            saturacaoO2: atd.triagem.saturacaoO2,
            glicemiaCapilar: atd.triagem.glicemiaCapilar,
            glicemiaCondicao: atd.triagem.glicemiaCondicao,
            escalaDor: atd.triagem.escalaDor,
            pesoKg: atd.triagem.pesoKg?.toString() ?? null,
            alturaCm: atd.triagem.alturaCm?.toString() ?? null,
            queixaPrincipal: atd.triagem.queixaPrincipal,
            classificacaoRisco: atd.triagem.classificacaoRisco,
          }
        : null,
      prescricaoItens: atd.prescricaoItens.map((p) => ({
        catmatCodigo: p.catmatCodigo,
        medicamentoNome: p.medicamentoNome,
        posologia: p.posologia,
        viaAdministracao: p.viaAdministracao,
        duracaoDias: p.duracaoDias,
        quantidade: p.quantidade,
        usoContinuo: p.usoContinuo,
        alertaAlergiaConfirmado: p.alertaAlergiaConfirmado,
        justificativaAlergia: p.justificativaAlergia,
      })),
      atestados: atd.atestados.map((a) => ({
        tipo: a.tipo,
        diasAfastamento: a.diasAfastamento,
        dataInicio: a.dataInicio,
        incluirCid: a.incluirCid,
        cid10Codigo: a.cid10Codigo,
        texto: a.texto,
      })),
      finalizadoEm: finalizedAt,
    });

    const finalizado = await prisma.atendimentoClinico.update({
      where: { id: atendimentoId },
      data: {
        profissionalId: profissionalIdFinal,
        categoriaAutor: categoriaAutorFinal,
        nivelSigilo,
        status: 'FINALIZADO',
        finalizadoEm: finalizedAt,
        hashIntegridade,
      },
      include: atendimentoInclude,
    });

    await registrarAuditoriaProntuario(
      user.id,
      'PRONTUARIO_ATENDIMENTO_FINALIZADO',
      atendimentoId,
      {
        pacienteId: atd.pacienteId,
        nivelSigilo: finalizado.nivelSigilo,
        contextoSigilo: finalizado.contextoSigilo,
        categoriaAutor: finalizado.categoriaAutor,
        cid10Codigo: finalizado.cid10Codigo,
        hashIntegridade,
      },
      null,
      metaFromUser(user)
    );

    return projetarAtendimento(finalizado, user.perfil, user.id, []);
  }

  async adicionarAdendo(user: AuthUserContext, atendimentoId: string, texto: string) {
    const atd = await prisma.atendimentoClinico.findUnique({ where: { id: atendimentoId } });
    if (!atd) throw new ProntuarioError(404, 'Atendimento não encontrado.');
    if (atd.status !== 'FINALIZADO') {
      throw new ProntuarioError(409, 'Adendos só podem ser registrados em atendimentos já finalizados.');
    }

    const acessos = await buscarAcessosEmergenciaisAtivos(user.id, atd.pacienteId);
    const decisao = podeLerConteudoClinico(atd, user.perfil, user.id, acessos);
    if (!decisao.permitido) {
      throw new ProntuarioError(403, 'Sem permissão para adicionar adendo a atendimento restrito.');
    }

    const adendo = await prisma.prontuarioAdendo.create({
      data: {
        atendimentoId,
        autorId: user.id,
        categoriaAutor: mapPerfilToCategoria(user.perfil),
        texto: texto.trim(),
      },
      include: { autor: { select: profissionalSelect } },
    });

    await registrarAuditoriaProntuario(user.id, 'PRONTUARIO_ADENDO_CRIADO', atendimentoId, {
      adendoId: adendo.id,
      pacienteId: atd.pacienteId,
    });

    return adendo;
  }

  async encaminharRegulacao(
    user: AuthUserContext,
    atendimentoId: string,
    input: {
      procedimentoSolicitado: string;
      observacaoClinica?: string | null;
      tipoAtendimento?: 'SUS' | 'PARCERIA';
      acsResponsavel?: string | null;
    }
  ) {
    const atd = await prisma.atendimentoClinico.findUnique({
      where: { id: atendimentoId },
      include: { profissional: { select: profissionalSelect } },
    });
    if (!atd) throw new ProntuarioError(404, 'Atendimento não encontrado.');

    const profAtual = await prisma.user.findUnique({
      where: { id: user.id },
      select: profissionalSelect,
    });

    const cidPrefix = atd.cid10Codigo
      ? `CID-10: ${atd.cid10Codigo}${atd.cid10Descricao ? ` (${atd.cid10Descricao})` : ''}`
      : '';
    const obsTexto = [cidPrefix, input.observacaoClinica?.trim()].filter(Boolean).join(' — ');

    const ficha = await prisma.filaRegulacao.create({
      data: {
        unidadeEsfId: atd.unidadeId,
        pacienteId: atd.pacienteId,
        atendimentoClinicoId: atd.id,
        responsavelEncaminhamento: formatarConselho(atd.profissional || profAtual),
        acsResponsavel: input.acsResponsavel?.trim() || 'N/A',
        tipoAtendimento: input.tipoAtendimento || 'SUS',
        procedimentoSolicitado: input.procedimentoSolicitado.trim(),
        observacaoClinica: obsTexto || null,
        statusAgendamento: 'AGUARDANDO_REGULACAO',
        criadoPorUsuarioId: user.id,
      },
      include: {
        unidadeEsf: { select: { id: true, nome: true } },
      },
    });

    await registrarAuditoriaProntuario(user.id, 'PRONTUARIO_ENCAMINHADO_REGULACAO', atd.id, {
      pacienteId: atd.pacienteId,
      fichaRegulacaoId: ficha.id,
      procedimentoSolicitado: ficha.procedimentoSolicitado,
    });

    return ficha;
  }

  async obterProntuarioPaciente(user: AuthUserContext, pacienteId: string) {
    const paciente = await prisma.paciente.findUnique({
      where: { id: pacienteId },
      select: {
        ...pacienteResumoSelect,
        telefone: true,
        email: true,
        bairro: true,
        municipio: true,
        logradouro: true,
        numero: true,
        prontuariosAntigos: true,
        observacao: true,
      },
    });
    if (!paciente) {
      throw new ProntuarioError(404, 'Paciente não encontrado.');
    }

    const assistencial = isPerfilAssistencial(user.perfil);
    const acessos = assistencial ? await buscarAcessosEmergenciaisAtivos(user.id, pacienteId) : [];

    const atendimentos = await prisma.atendimentoClinico.findMany({
      where: { pacienteId },
      include: atendimentoInclude,
      orderBy: { abertoEm: 'desc' },
      take: 100,
    });

    const fichasRegulacao = await prisma.filaRegulacao.findMany({
      where: { pacienteId },
      select: {
        id: true,
        procedimentoSolicitado: true,
        statusAgendamento: true,
        tipoAtendimento: true,
        dataAgendada: true,
        horaAgendada: true,
        localAgendamento: true,
        responsavelEncaminhamento: true,
        atendimentoClinicoId: true,
        criadoEm: true,
        unidadeEsf: { select: { id: true, nome: true } },
        ...(assistencial ? { observacaoClinica: true } : {}),
      },
      orderBy: { criadoEm: 'desc' },
      take: 50,
    });

    const timeline = atendimentos.map((atd) => projetarAtendimento(atd, user.perfil, user.id, acessos));

    await registrarAuditoriaProntuario(
      user.id,
      'PRONTUARIO_VISUALIZADO',
      pacienteId,
      {
        perfil: user.perfil,
        assistencial,
        totalAtendimentos: atendimentos.length,
      },
      null,
      metaFromUser(user)
    );

    const limite72h = Date.now() - 72 * 60 * 60 * 1000;
    const ultimoRecente = atendimentos.find(
      (a) => a.status === 'FINALIZADO' && a.finalizadoEm && a.finalizadoEm.getTime() >= limite72h
    );

    const historicoAcessosEmergenciais = assistencial
      ? await prisma.prontuarioAcessoEmergencial.findMany({
          where: { pacienteId },
          include: {
            usuario: { select: { id: true, nome: true, perfil: true } },
          },
          orderBy: { concedidoEm: 'desc' },
          take: 10,
        })
      : [];

    return {
      paciente: assistencial
        ? paciente
        : {
            id: paciente.id,
            prontuario: paciente.prontuario,
            cpf: paciente.cpf,
            cartaoSus: paciente.cartaoSus,
            nomeCompleto: paciente.nomeCompleto,
            nomeSocial: paciente.nomeSocial,
            dataNascimento: paciente.dataNascimento,
            sexo: paciente.sexo,
            celular: paciente.celular,
            telefone: paciente.telefone,
            nomeMae: paciente.nomeMae,
            bairro: paciente.bairro,
            municipio: paciente.municipio,
            unidadeOrigem: paciente.unidadeOrigem,
          },
      perfilAssistencial: assistencial,
      acessosEmergenciaisAtivos: acessos,
      historicoAcessosEmergenciais: historicoAcessosEmergenciais.map((h) => ({
        id: h.id,
        atendimentoId: h.atendimentoId,
        categoriaUsuario: h.categoriaUsuario,
        justificativa: h.justificativa,
        concedidoEm: h.concedidoEm,
        expiraEm: h.expiraEm,
        usuario: h.usuario,
      })),
      alertaRetorno72h: assistencial
        ? {
            ativo: Boolean(ultimoRecente),
            ultimoAtendimentoEm: ultimoRecente?.finalizadoEm ?? null,
            ultimoAtendimentoId: ultimoRecente?.id ?? null,
          }
        : null,
      atendimentos: timeline,
      fichasRegulacao,
    };
  }

  async obterAtendimentoPorId(user: AuthUserContext, atendimentoId: string) {
    const atd = await prisma.atendimentoClinico.findUnique({
      where: { id: atendimentoId },
      include: atendimentoInclude,
    });
    if (!atd) {
      throw new ProntuarioError(404, 'Atendimento não encontrado.');
    }

    const assistencial = isPerfilAssistencial(user.perfil);
    const acessos = assistencial
      ? await buscarAcessosEmergenciaisAtivos(user.id, atd.pacienteId)
      : [];

    const projetado = projetarAtendimento(atd, user.perfil, user.id, acessos);

    await registrarAuditoriaProntuario(
      user.id,
      'PRONTUARIO_VISUALIZADO',
      atendimentoId,
      {
        pacienteId: atd.pacienteId,
        perfil: user.perfil,
        sigiloRestrito: projetado.sigiloRestrito,
        acessoViaEmergencia: projetado.acessoViaEmergencia,
      },
      null,
      metaFromUser(user)
    );

    if (assistencial && !projetado.sigiloRestrito) {
      const limite72h = new Date(atd.abertoEm.getTime() - 72 * 60 * 60 * 1000);
      const anterior = await prisma.atendimentoClinico.findFirst({
        where: {
          pacienteId: atd.pacienteId,
          id: { not: atd.id },
          status: 'FINALIZADO',
          finalizadoEm: { gte: limite72h, lte: atd.abertoEm },
        },
        orderBy: { finalizadoEm: 'desc' },
        select: { id: true, finalizadoEm: true },
      });
      return {
        ...projetado,
        alertaRetorno72h: {
          ativo: Boolean(anterior),
          ultimoAtendimentoEm: anterior?.finalizadoEm ?? null,
          ultimoAtendimentoId: anterior?.id ?? null,
        },
      };
    }

    return projetado;
  }

  async atualizarResumoClinico(
    user: AuthUserContext,
    pacienteId: string,
    input: {
      alergias?: string | null;
      alergiasNegadas?: boolean;
      condicoesCronicas?: string | null;
      medicamentosUsoContinuo?: string | null;
      gestante?: boolean;
      dum?: string | null;
    }
  ) {
    const paciente = await prisma.paciente.findUnique({
      where: { id: pacienteId },
      select: { id: true, sexo: true },
    });
    if (!paciente) {
      throw new ProntuarioError(404, 'Paciente não encontrado.');
    }

    const negadas = Boolean(input.alergiasNegadas);
    const gestanteFinal = paciente.sexo === 'MASCULINO' ? false : Boolean(input.gestante);
    const dumFinal =
      gestanteFinal && input.dum ? new Date(`${input.dum}T00:00:00.000Z`) : null;

    const atualizado = await prisma.paciente.update({
      where: { id: pacienteId },
      data: {
        alergiasNegadas: negadas,
        alergias: negadas ? null : input.alergias?.trim() || null,
        condicoesCronicas: input.condicoesCronicas?.trim() || null,
        medicamentosUsoContinuo: input.medicamentosUsoContinuo?.trim() || null,
        gestante: gestanteFinal,
        dum: dumFinal,
      },
      select: pacienteResumoSelect,
    });

    await registrarAuditoriaProntuario(
      user.id,
      'PRONTUARIO_RESUMO_CLINICO_ATUALIZADO',
      pacienteId,
      {
        alergiasNegadas: atualizado.alergiasNegadas,
        temAlergias: Boolean(atualizado.alergias),
        gestante: atualizado.gestante,
      },
      null,
      metaFromUser(user)
    );

    return atualizado;
  }

  async listarAcessosEmergenciais(user: AuthUserContext, pacienteId?: string) {
    const isGestao = user.perfil === 'SECRETARIO_SAUDE' || user.perfil === 'GESTOR_UBS';
    const isAssistencial = isPerfilAssistencial(user.perfil);
    if (!isGestao && !isAssistencial) {
      throw new ProntuarioError(403, 'Acesso negado ao relatório de acessos emergenciais.');
    }
    const where: Prisma.ProntuarioAcessoEmergencialWhereInput = {
      ...(pacienteId ? { pacienteId } : {}),
      ...(!isGestao && !pacienteId ? { usuarioId: user.id } : {}),
    };
    return prisma.prontuarioAcessoEmergencial.findMany({
      where,
      include: {
        usuario: { select: { id: true, nome: true, perfil: true } },
        paciente: { select: { id: true, nomeCompleto: true, prontuario: true } },
      },
      orderBy: { concedidoEm: 'desc' },
      take: 50,
    });
  }

  async solicitarAcessoEmergencial(
    user: AuthUserContext,
    pacienteId: string,
    justificativa: string,
    atendimentoId?: string | null
  ) {
    const paciente = await prisma.paciente.findUnique({ where: { id: pacienteId }, select: { id: true } });
    if (!paciente) throw new ProntuarioError(404, 'Paciente não encontrado.');

    if (atendimentoId) {
      const atd = await prisma.atendimentoClinico.findFirst({
        where: { id: atendimentoId, pacienteId },
        select: { id: true },
      });
      if (!atd) throw new ProntuarioError(404, 'Atendimento não encontrado para este paciente.');
    }

    const expiraEm = new Date(Date.now() + 2 * 60 * 60 * 1000); // 2 horas
    const registro = await prisma.prontuarioAcessoEmergencial.create({
      data: {
        pacienteId,
        atendimentoId: atendimentoId || null,
        usuarioId: user.id,
        categoriaUsuario: mapPerfilToCategoria(user.perfil),
        justificativa: justificativa.trim(),
        ipOrigem: user.ip || null,
        userAgent: user.userAgent ? user.userAgent.slice(0, 300) : null,
        unidadeId: user.unidadeId || null,
        expiraEm,
      },
    });

    await registrarAuditoriaProntuario(
      user.id,
      'PRONTUARIO_ACESSO_EMERGENCIAL',
      atendimentoId || pacienteId,
      {
        acessoEmergencialId: registro.id,
        pacienteId,
        atendimentoId: atendimentoId || null,
        expiraEm: expiraEm.toISOString(),
        categoriaUsuario: registro.categoriaUsuario,
      },
      justificativa.trim(),
      metaFromUser(user)
    );

    return registro;
  }

  async salvarAnexo(
    user: AuthUserContext,
    atendimentoId: string,
    file: Express.Multer.File,
    descricao?: string
  ) {
    const atd = await prisma.atendimentoClinico.findUnique({ where: { id: atendimentoId } });
    if (!atd) throw new ProntuarioError(404, 'Atendimento não encontrado.');

    const acessos = await buscarAcessosEmergenciaisAtivos(user.id, atd.pacienteId);
    if (atd.profissionalId) {
      const decisao = podeLerConteudoClinico(atd, user.perfil, user.id, acessos);
      if (!decisao.permitido) {
        throw new ProntuarioError(403, 'Sem permissão para anexar arquivos a este atendimento.');
      }
    }

    const buf = file.buffer;
    if (!buf || buf.length < 4) {
      throw new ProntuarioError(400, 'Arquivo inválido ou corrompido.');
    }

    const isPdf = buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46;
    const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;

    let ext = '';
    let mimeType = '';
    if (isPdf) {
      ext = '.pdf';
      mimeType = 'application/pdf';
    } else if (isPng) {
      ext = '.png';
      mimeType = 'image/png';
    } else if (isJpeg) {
      ext = '.jpg';
      mimeType = 'image/jpeg';
    } else {
      throw new ProntuarioError(
        400,
        'Assinatura de arquivo inválida. Envie apenas PDF, PNG ou JPEG reais.'
      );
    }

    const storageKey = `${randomUUID()}${ext}`;
    const filePath = path.join(PRIVATE_UPLOAD_DIR, storageKey);
    await fs.promises.writeFile(filePath, buf);

    const anexo = await prisma.prontuarioAnexo.create({
      data: {
        pacienteId: atd.pacienteId,
        atendimentoId: atd.id,
        enviadoPorId: user.id,
        categoriaAutor: atd.profissionalId ? atd.categoriaAutor : mapPerfilToCategoria(user.perfil),
        nivelSigilo: atd.nivelSigilo,
        nomeOriginal: file.originalname,
        mimeType,
        tamanhoBytes: buf.length,
        storageKey,
        descricao: descricao?.trim() || null,
      },
      include: { enviadoPor: { select: profissionalSelect } },
    });

    await registrarAuditoriaProntuario(user.id, 'PRONTUARIO_ANEXO_ENVIADO', anexo.id, {
      atendimentoId: atd.id,
      pacienteId: atd.pacienteId,
      nivelSigilo: anexo.nivelSigilo,
      nomeOriginal: anexo.nomeOriginal,
    });

    return anexo;
  }

  async obterArquivoAnexo(user: AuthUserContext, anexoId: string) {
    const anexo = await prisma.prontuarioAnexo.findUnique({
      where: { id: anexoId },
      include: {
        atendimento: {
          select: {
            id: true,
            pacienteId: true,
            profissionalId: true,
            abertoPorId: true,
            categoriaAutor: true,
            nivelSigilo: true,
          },
        },
      },
    });
    if (!anexo) {
      throw new ProntuarioError(404, 'Anexo não encontrado.');
    }

    const acessos = await buscarAcessosEmergenciaisAtivos(user.id, anexo.pacienteId);
    const referencia = anexo.atendimento || {
      id: anexo.id,
      pacienteId: anexo.pacienteId,
      profissionalId: anexo.enviadoPorId,
      abertoPorId: anexo.enviadoPorId,
      categoriaAutor: anexo.categoriaAutor,
      nivelSigilo: anexo.nivelSigilo,
    };

    const decisao = podeLerConteudoClinico(referencia, user.perfil, user.id, acessos);
    if (!decisao.permitido) {
      throw new ProntuarioError(
        403,
        'Acesso negado: você não possui autorização para visualizar este anexo clínico.'
      );
    }

    const safeFileName = path.basename(anexo.storageKey);
    const fullPath = path.join(PRIVATE_UPLOAD_DIR, safeFileName);
    if (!fs.existsSync(fullPath)) {
      throw new ProntuarioError(404, 'Arquivo físico não encontrado no armazenamento.');
    }

    await registrarAuditoriaProntuario(user.id, 'PRONTUARIO_ANEXO_VISUALIZADO', anexo.id, {
      pacienteId: anexo.pacienteId,
      atendimentoId: anexo.atendimentoId,
      viaEmergencia: Boolean(decisao.viaEmergencia),
    });

    return { anexo, fullPath };
  }

  async buscarMedicamentos(user: AuthUserContext, termo: string) {
    const q = termo.trim();
    if (q.length < 2) return [];

    const itens = await prisma.catmatMedicamento.findMany({
      where: {
        OR: [
          { principioAtivo: { contains: q, mode: 'insensitive' } },
          { descricao: { contains: q, mode: 'insensitive' } },
          { codigoBr: { contains: q, mode: 'insensitive' } },
        ],
      },
      select: {
        codigoBr: true,
        descricao: true,
        principioAtivo: true,
        concentracao: true,
        formaFarmaceutica: true,
      },
      take: 20,
      orderBy: { principioAtivo: 'asc' },
    });

    const codigos = itens.map((i) => i.codigoBr);
    const estoqueCd = codigos.length
      ? await prisma.cdEstoqueLote.groupBy({
          by: ['catmatCodigo'],
          where: {
            catmatCodigo: { in: codigos },
            status: 'DISPONIVEL',
            quantidadeAtual: { gt: 0 },
          },
          _sum: { quantidadeAtual: true },
        })
      : [];

    const saldoCdMap = new Map<string, number>();
    for (const row of estoqueCd) {
      if (row.catmatCodigo) {
        saldoCdMap.set(row.catmatCodigo, row._sum.quantidadeAtual || 0);
      }
    }

    const saldoUnidadeMap = new Map<string, number>();
    if (user.tenantSchema && codigos.length > 0) {
      try {
        const tenant = getPrismaForSchema(user.tenantSchema);
        const placeholders = codigos.map((_, idx) => `$${idx + 1}`).join(', ');
        const rows: Array<{ catmat_codigo: string; saldo: number }> = await tenant.$queryRawUnsafe(
          `SELECT m.catmat_codigo, COALESCE(SUM(l.quantidade_atual), 0)::int AS saldo
           FROM medicamentos m
           INNER JOIN lotes l ON l.medicamento_id = m.id AND l.deleted_at IS NULL AND l.quantidade_atual > 0
           WHERE m.deleted_at IS NULL AND m.catmat_codigo IN (${placeholders})
           GROUP BY m.catmat_codigo`,
          ...codigos
        );
        for (const r of rows) {
          saldoUnidadeMap.set(r.catmat_codigo, Number(r.saldo || 0));
        }
      } catch {
        // Falha de schema tenant não impede prescrição; retorna apenas saldo CD.
      }
    }

    return itens.map((med) => {
      const saldoCd = saldoCdMap.get(med.codigoBr) || 0;
      const saldoUnidade = saldoUnidadeMap.get(med.codigoBr) || 0;
      return {
        catmatCodigo: med.codigoBr,
        nome: med.descricao || med.principioAtivo,
        principioAtivo: med.principioAtivo,
        concentracao: med.concentracao,
        formaFarmaceutica: med.formaFarmaceutica,
        saldoCd,
        saldoUnidade,
        disponivelRede: saldoCd + saldoUnidade > 0,
      };
    });
  }
}
