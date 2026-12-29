import { Response } from 'express';
import multer from 'multer';
import fs from 'fs';
import { z } from 'zod';
import { AuthRequest } from '../middlewares/auth';
import { AuthUserContext, ProntuarioError, ProntuarioService } from '../services/prontuarioService';
import { buscarCid10 } from '../data/cid10Catalog';

const service = new ProntuarioService();

function buildUserContext(req: AuthRequest): AuthUserContext {
  const forwarded = req.headers['x-forwarded-for'];
  const ip =
    (typeof forwarded === 'string' ? forwarded.split(',')[0]?.trim() : null) ||
    req.ip ||
    null;
  const userAgent =
    typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : null;
  return {
    id: req.user!.id,
    role: req.user!.role,
    perfil: req.user!.perfil,
    unidadeId: req.user!.unidadeId,
    tenantSchema: req.user!.tenantSchema,
    ip,
    userAgent,
  };
}

export const uploadProntuarioAnexoConfig = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = /\.(pdf|png|jpe?g)$/i.test(file.originalname || '');
    if (allowed) return cb(null, true);
    cb(new Error('Apenas arquivos PDF, PNG ou JPEG são permitidos.'));
  },
});

const criarAtendimentoSchema = z.object({
  pacienteId: z.string().min(1, 'Paciente é obrigatório.'),
  unidadeId: z.string().optional(),
  motivoVisita: z.string().max(500).optional(),
  tipoEntrada: z.enum(['FILA_RECEPCAO', 'ATENDIMENTO_DIRETO']).optional(),
  pularTriagem: z.boolean().optional(),
  contextoSigilo: z
    .enum(['AMBULATORIAL_GERAL', 'SAUDE_MENTAL', 'UTI_INTERNACAO', 'SIGILO_MANUAL'])
    .optional(),
});

const cancelarSchema = z.object({
  motivo: z.string().min(3, 'Informe o motivo do cancelamento.'),
});

const triagemSchema = z.object({
  pressaoSistolica: z.number().int().min(30).max(320).nullable().optional(),
  pressaoDiastolica: z.number().int().min(20).max(220).nullable().optional(),
  freqCardiaca: z.number().int().min(20).max(300).nullable().optional(),
  freqRespiratoria: z.number().int().min(4).max(80).nullable().optional(),
  temperatura: z.number().min(30).max(45).nullable().optional(),
  saturacaoO2: z.number().int().min(40).max(100).nullable().optional(),
  glicemiaCapilar: z.number().int().min(10).max(1000).nullable().optional(),
  glicemiaCondicao: z.enum(['JEJUM', 'POS_PRANDIAL', 'AO_ACASO']).nullable().optional(),
  escalaDor: z.number().int().min(0).max(10).nullable().optional(),
  pesoKg: z.number().min(0.3).max(450).nullable().optional(),
  alturaCm: z.number().min(25).max(260).nullable().optional(),
  queixaPrincipal: z.string().min(2, 'Informe a queixa principal.'),
  classificacaoRisco: z.enum([
    'NAO_URGENTE',
    'POUCO_URGENTE',
    'URGENTE',
    'MUITO_URGENTE',
    'EMERGENCIA',
  ]),
  alergiasInformadas: z.string().max(500).nullable().optional(),
  alergiasNegadas: z.boolean().optional(),
  observacao: z.string().max(1000).nullable().optional(),
  encaminharConsultorio: z.boolean().optional(),
});

const assumirSchema = z.object({
  contextoSigilo: z
    .enum(['AMBULATORIAL_GERAL', 'SAUDE_MENTAL', 'UTI_INTERNACAO', 'SIGILO_MANUAL'])
    .optional(),
});

const prescricaoItemSchema = z.object({
  catmatCodigo: z.string().nullable().optional(),
  medicamentoNome: z.string().min(2, 'Nome do medicamento é obrigatório.'),
  concentracao: z.string().nullable().optional(),
  formaFarmaceutica: z.string().nullable().optional(),
  posologia: z.string().min(2, 'Informe a posologia.'),
  viaAdministracao: z.string().nullable().optional(),
  duracaoDias: z.number().int().positive().max(365).nullable().optional(),
  quantidade: z.string().max(80).nullable().optional(),
  usoContinuo: z.boolean().optional(),
  observacao: z.string().max(500).nullable().optional(),
  disponivelRedeMomento: z.boolean().nullable().optional(),
  alertaAlergiaConfirmado: z.boolean().optional(),
  justificativaAlergia: z.string().max(500).nullable().optional(),
});

const resumoClinicoSchema = z.object({
  alergias: z.string().max(500).nullable().optional(),
  alergiasNegadas: z.boolean().optional(),
  condicoesCronicas: z.string().max(1000).nullable().optional(),
  medicamentosUsoContinuo: z.string().max(1000).nullable().optional(),
  gestante: z.boolean().optional(),
  dum: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'DUM inválida (AAAA-MM-DD).')
    .nullable()
    .optional(),
});

const atestadoSchema = z.object({
  tipo: z.enum(['ATESTADO_MEDICO', 'DECLARACAO_COMPARECIMENTO']),
  diasAfastamento: z.number().int().min(0).max(365).nullable().optional(),
  dataInicio: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inicial inválida (AAAA-MM-DD).'),
  incluirCid: z.boolean().optional(),
  cid10Codigo: z.string().max(20).nullable().optional(),
  texto: z.string().min(5, 'Informe o texto do atestado/declaração.'),
});

const evolucaoSchema = z.object({
  subjetivo: z.string().nullable().optional(),
  objetivo: z.string().nullable().optional(),
  avaliacao: z.string().nullable().optional(),
  plano: z.string().nullable().optional(),
  evolucaoLivre: z.string().nullable().optional(),
  cid10Codigo: z.string().max(20).nullable().optional(),
  cid10Descricao: z.string().max(300).nullable().optional(),
  ciap2Codigo: z.string().max(20).nullable().optional(),
  ciap2Descricao: z.string().max(300).nullable().optional(),
  condutaDesfecho: z.string().max(120).nullable().optional(),
  contextoSigilo: z
    .enum(['AMBULATORIAL_GERAL', 'SAUDE_MENTAL', 'UTI_INTERNACAO', 'SIGILO_MANUAL'])
    .optional(),
  prescricaoItens: z.array(prescricaoItemSchema).optional(),
  atestados: z.array(atestadoSchema).optional(),
});

const adendoSchema = z.object({
  texto: z.string().min(5, 'O adendo precisa ter ao menos 5 caracteres.'),
});

const encaminharRegulacaoSchema = z.object({
  procedimentoSolicitado: z.string().min(3, 'Informe o procedimento ou especialidade solicitada.'),
  observacaoClinica: z.string().max(2000).nullable().optional(),
  tipoAtendimento: z.enum(['SUS', 'PARCERIA']).optional(),
  acsResponsavel: z.string().max(120).nullable().optional(),
});

const acessoEmergencialSchema = z.object({
  justificativa: z
    .string()
    .min(15, 'Descreva a justificativa clínica com no mínimo 15 caracteres (auditoria LGPD).'),
  atendimentoId: z.string().optional().nullable(),
});

function handleError(res: Response, err: unknown) {
  if (err instanceof ProntuarioError) {
    return res.status(err.status).json({ error: err.message });
  }
  console.error('[ProntuarioController] Erro:', err);
  return res.status(500).json({ error: 'Erro interno no módulo de prontuário.' });
}

function firstIssue(err: z.ZodError): string {
  return err.issues[0]?.message || 'Dados inválidos.';
}

export class ProntuarioController {
  listarFilaDia = async (req: AuthRequest, res: Response) => {
    try {
      const data = req.query.data ? String(req.query.data) : undefined;
      const status = req.query.status ? String(req.query.status) : undefined;
      const unidadeId = req.query.unidadeId ? String(req.query.unidadeId) : undefined;
      const apenasAbertos = req.query.apenasAbertos === 'true';

      const result = await service.listarFilaDia(buildUserContext(req), {
        data,
        status,
        unidadeId,
        apenasAbertos,
      });
      return res.json(result);
    } catch (err) {
      return handleError(res, err);
    }
  };

  criarAtendimento = async (req: AuthRequest, res: Response) => {
    const parsed = criarAtendimentoSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: firstIssue(parsed.error) });
    }
    try {
      const item = await service.criarAtendimento(buildUserContext(req), parsed.data);
      return res.status(201).json(item);
    } catch (err) {
      return handleError(res, err);
    }
  };

  cancelarAtendimento = async (req: AuthRequest, res: Response) => {
    const parsed = cancelarSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: firstIssue(parsed.error) });
    }
    try {
      const item = await service.cancelarAtendimento(
        buildUserContext(req),
        String(req.params.id),
        parsed.data.motivo
      );
      return res.json(item);
    } catch (err) {
      return handleError(res, err);
    }
  };

  salvarTriagem = async (req: AuthRequest, res: Response) => {
    const parsed = triagemSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: firstIssue(parsed.error) });
    }
    try {
      const item = await service.salvarTriagem(buildUserContext(req), String(req.params.id), parsed.data);
      return res.json(item);
    } catch (err) {
      return handleError(res, err);
    }
  };

  assumirAtendimento = async (req: AuthRequest, res: Response) => {
    const parsed = assumirSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ error: firstIssue(parsed.error) });
    }
    try {
      const item = await service.assumirAtendimento(
        buildUserContext(req),
        String(req.params.id),
        parsed.data.contextoSigilo
      );
      return res.json(item);
    } catch (err) {
      return handleError(res, err);
    }
  };

  salvarEvolucao = async (req: AuthRequest, res: Response) => {
    const parsed = evolucaoSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: firstIssue(parsed.error) });
    }
    try {
      const item = await service.salvarEvolucao(buildUserContext(req), String(req.params.id), parsed.data);
      return res.json(item);
    } catch (err) {
      return handleError(res, err);
    }
  };

  finalizarAtendimento = async (req: AuthRequest, res: Response) => {
    try {
      const item = await service.finalizarAtendimento(buildUserContext(req), String(req.params.id));
      return res.json(item);
    } catch (err) {
      return handleError(res, err);
    }
  };

  adicionarAdendo = async (req: AuthRequest, res: Response) => {
    const parsed = adendoSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: firstIssue(parsed.error) });
    }
    try {
      const adendo = await service.adicionarAdendo(
        buildUserContext(req),
        String(req.params.id),
        parsed.data.texto
      );
      return res.status(201).json(adendo);
    } catch (err) {
      return handleError(res, err);
    }
  };

  encaminharRegulacao = async (req: AuthRequest, res: Response) => {
    const parsed = encaminharRegulacaoSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: firstIssue(parsed.error) });
    }
    try {
      const ficha = await service.encaminharRegulacao(
        buildUserContext(req),
        String(req.params.id),
        parsed.data
      );
      return res.status(201).json(ficha);
    } catch (err) {
      return handleError(res, err);
    }
  };

  obterProntuarioPaciente = async (req: AuthRequest, res: Response) => {
    try {
      const data = await service.obterProntuarioPaciente(
        buildUserContext(req),
        String(req.params.pacienteId)
      );
      return res.json(data);
    } catch (err) {
      return handleError(res, err);
    }
  };

  atualizarResumoClinico = async (req: AuthRequest, res: Response) => {
    const parsed = resumoClinicoSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: firstIssue(parsed.error) });
    }
    try {
      const data = await service.atualizarResumoClinico(
        buildUserContext(req),
        String(req.params.pacienteId),
        parsed.data
      );
      return res.json(data);
    } catch (err) {
      return handleError(res, err);
    }
  };

  listarAcessosEmergenciais = async (req: AuthRequest, res: Response) => {
    try {
      const pacienteId = req.query.pacienteId ? String(req.query.pacienteId) : undefined;
      const items = await service.listarAcessosEmergenciais(buildUserContext(req), pacienteId);
      return res.json(items);
    } catch (err) {
      return handleError(res, err);
    }
  };

  obterAtendimentoPorId = async (req: AuthRequest, res: Response) => {
    try {
      const data = await service.obterAtendimentoPorId(buildUserContext(req), String(req.params.id));
      return res.json(data);
    } catch (err) {
      return handleError(res, err);
    }
  };

  solicitarAcessoEmergencial = async (req: AuthRequest, res: Response) => {
    const parsed = acessoEmergencialSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: firstIssue(parsed.error) });
    }
    try {
      const registro = await service.solicitarAcessoEmergencial(
        buildUserContext(req),
        String(req.params.pacienteId),
        parsed.data.justificativa,
        parsed.data.atendimentoId
      );
      return res.status(201).json(registro);
    } catch (err) {
      return handleError(res, err);
    }
  };

  uploadAnexo = async (req: AuthRequest, res: Response) => {
    if (!req.file) {
      return res.status(400).json({ error: 'Selecione um arquivo PDF, PNG ou JPEG.' });
    }
    try {
      const descricao = typeof req.body?.descricao === 'string' ? req.body.descricao : undefined;
      const anexo = await service.salvarAnexo(
        buildUserContext(req),
        String(req.params.id),
        req.file,
        descricao
      );
      return res.status(201).json(anexo);
    } catch (err) {
      return handleError(res, err);
    }
  };

  downloadAnexo = async (req: AuthRequest, res: Response) => {
    try {
      const { anexo, fullPath } = await service.obterArquivoAnexo(
        buildUserContext(req),
        String(req.params.anexoId)
      );
      res.setHeader('Content-Type', anexo.mimeType);
      res.setHeader(
        'Content-Disposition',
        `inline; filename="${encodeURIComponent(anexo.nomeOriginal)}"`
      );
      return fs.createReadStream(fullPath).pipe(res);
    } catch (err) {
      return handleError(res, err);
    }
  };

  buscarMedicamentos = async (req: AuthRequest, res: Response) => {
    try {
      const q = String(req.query.q || '');
      const items = await service.buscarMedicamentos(req.user!, q);
      return res.json(items);
    } catch (err) {
      return handleError(res, err);
    }
  };

  buscarCid10 = async (req: AuthRequest, res: Response) => {
    const q = String(req.query.q || '');
    return res.json(buscarCid10(q, 20));
  };
}
