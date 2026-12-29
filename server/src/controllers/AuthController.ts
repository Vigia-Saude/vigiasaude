import { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import prisma from '../config/prisma';
import type { AuthRequest } from '../middlewares/auth';
import { enviarCodigoRecuperacao } from '../services/emailService';



const JWT_SECRET = process.env.JWT_SECRET || 'vigia-saude-jwt-secret-key-2026';

const loginSchema = z.object({
  cpf: z.string().min(11),
  password: z.string().min(1),
});

const perfilEnum = z.enum([
  'SECRETARIO_SAUDE',
  'GESTOR_ESTOQUE',
  'FARMACIA',
  'MEDICO',
  'ENTREGADOR',
  'POSTO_SAUDE',
  'REGULADOR',
  'RECEPCIONISTA_UBS',
  'GESTOR_UBS',
  'ENFERMEIRO',
  'TEC_ENFERMAGEM',
  'DENTISTA',
  'PSICOLOGO',
  'ASSISTENTE_SOCIAL',
  'FARMACEUTICO',
  'FISIOTERAPEUTA',
]);

const conselhoFieldsSchema = {
  conselhoTipo: z.string().max(20).optional().nullable(),
  conselhoNumero: z.string().max(30).optional().nullable(),
  conselhoUf: z.string().max(2).optional().nullable(),
  cbo: z.string().max(20).optional().nullable(),
};

const solicitarAcessoSchema = z.object({
  nome: z.string().min(2),
  cpf: z.string().length(11),
  email: z.string().email('E-mail inválido ou obrigatório'),
  telefone: z.string().optional(),
  role: z.enum(['COMPRADOR', 'FORNECEDOR']).default('COMPRADOR'),
  perfil: perfilEnum.optional(),
  justificativa: z.string().optional(),
  fornecedorId: z.string().uuid().optional(),
  password: z.string().min(8),
  ...conselhoFieldsSchema,
}).refine(data => {
  if (data.role === 'COMPRADOR') {
    return !!data.perfil && !!data.justificativa && data.justificativa.length >= 30;
  }
  if (data.role === 'FORNECEDOR') {
    return !!data.fornecedorId;
  }
  return true;
}, {
  message: 'Campos obrigatórios ausentes para o tipo de acesso selecionado.',
  path: ['perfil'],
});

const aprovarSchema = z.object({
  perfil: perfilEnum.optional(),
  unidadeId: z.string().optional(),
  tenantSchema: z.string().optional(),
  permissoesExtras: z.record(z.string(), z.boolean()).optional(),
  ...conselhoFieldsSchema,
});

const recusarSchema = z.object({
  motivoRecusa: z.string().min(5),
});

const editarSchema = z.object({
  nome: z.string().min(2, 'Nome muito curto'),
  email: z.string().email('E-mail inválido').optional().or(z.literal('')),
  perfil: perfilEnum.optional(),
  unidadeId: z.string().optional().nullable(),
  tenantSchema: z.string().optional().nullable(),
  permissoesExtras: z.record(z.string(), z.boolean()).optional().nullable(),
  status: z.enum(['ATIVO', 'DESATIVADO']).optional(),
  ...conselhoFieldsSchema,
});

const desativarSchema = z.object({
  motivoDesativacao: z.string().min(5, 'Informe um motivo de no mínimo 5 caracteres.'),
});

function firstIssue(err: z.ZodError): string {
  return err.issues[0]?.message ?? 'Dados inválidos';
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***@***.***';
  const visible = local.substring(0, Math.min(2, local.length));
  return `${visible}${'*'.repeat(Math.max(local.length - 2, 3))}@${domain}`;
}

function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 10) return '(**) *****-****';
  const last4 = digits.slice(-4);
  return `(**) *****-${last4}`;
}

export class AuthController {
  async login(req: Request, res: Response) {
    if (!req.body.cpf || !req.body.password) {
      return res.status(400).json({ error: 'CPF e senha são obrigatórios' });
    }

    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: firstIssue(parsed.error) });
    }

    const { cpf, password } = parsed.data;

    try {
      let user = null;
      try {
        user = await prisma.user.findUnique({
          where: { cpf },
          include: { unidade: { select: { id: true, nome: true } } }
        });
      } catch (dbErr: any) {
        console.warn('⚠️ [Auth] Primeira tentativa de busca falhou, reconectando ao banco...', dbErr.message);
        await new Promise((r) => setTimeout(r, 400));
        user = await prisma.user.findUnique({
          where: { cpf },
          include: { unidade: { select: { id: true, nome: true } } }
        });
      }

      if (!user) {
        return res.status(401).json({ error: 'Credenciais inválidas' });
      }

      const isMatch = user.senhaHash ? await bcrypt.compare(password, user.senhaHash) : false;
      if (!isMatch) {
        return res.status(401).json({ error: 'Credenciais inválidas' });
      }

      if (user.status === 'PENDENTE') {
        return res.status(403).json({ error: 'Seu cadastro ainda aguarda aprovação do secretário.' });
      }
      if (user.status === 'RECUSADO') {
        return res.status(403).json({ error: 'Seu cadastro foi recusado. Entre em contato com a secretaria.' });
      }
      if (user.status === 'DESATIVADO') {
        return res.status(403).json({ error: 'Conta desativada. Entre em contato com a secretaria.' });
      }

      const token = jwt.sign(
        {
          id: user.id,
          role: user.role,
          perfil: user.perfil,
          tenantSchema: user.tenantSchema,
          unidadeId: user.unidadeId,
          fornecedorId: user.fornecedorId ?? null,
        },
        JWT_SECRET,
        { expiresIn: '1d' }
      );

      return res.json({
        user: {
          id: user.id,
          nome: user.nome,
          cpf: user.cpf,
          email: user.email,
          role: user.role,
          perfil: user.perfil,
          tenantSchema: user.tenantSchema,
          unidadeId: user.unidadeId,
          unidadeNome: user.unidade?.nome,
          conselhoTipo: user.conselhoTipo,
          conselhoNumero: user.conselhoNumero,
          conselhoUf: user.conselhoUf,
          cbo: user.cbo,
        },
        token,
      });
    } catch (err: any) {
      console.error('Erro no login:', err);
      return res.status(500).json({ error: `Erro no servidor: ${err.message || 'Falha de comunicação com o banco'}` });
    }
  }

  async solicitarAcesso(req: Request, res: Response) {
    const parsed = solicitarAcessoSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: firstIssue(parsed.error) });
    }

    const {
      nome,
      cpf,
      email,
      telefone,
      role,
      perfil,
      justificativa,
      fornecedorId,
      password,
      conselhoTipo,
      conselhoNumero,
      conselhoUf,
      cbo,
    } = parsed.data;

    try {
      const existing = await prisma.user.findUnique({ where: { cpf } });
      if (existing) {
        return res.status(409).json({
          error: 'Não foi possível concluir o cadastro. Verifique os dados ou entre em contato com a secretaria.',
        });
      }

      const senhaHash = await bcrypt.hash(password, 12);

      const user = await prisma.user.create({
        data: {
          nome,
          cpf,
          email: email || null,
          telefone: telefone || null,
          senhaHash,
          role,
          perfil: role === 'COMPRADOR' ? perfil : null,
          justificativa: role === 'COMPRADOR' ? justificativa : null,
          fornecedorId: role === 'FORNECEDOR' ? fornecedorId : null,
          conselhoTipo: conselhoTipo || null,
          conselhoNumero: conselhoNumero || null,
          conselhoUf: conselhoUf ? conselhoUf.toUpperCase() : null,
          cbo: cbo || null,
          status: 'PENDENTE',
        },
      });

      return res.status(201).json({
        message: 'Solicitação enviada. Aguarde a aprovação do secretário.',
        id: user.id,
      });
    } catch (err) {
      console.error('Erro ao solicitar acesso:', err);
      return res.status(500).json({ error: 'Erro interno no servidor' });
    }
  }

  async listarPendentes(req: AuthRequest, res: Response) {
    try {
      const usuarios = await prisma.user.findMany({
        where: { status: 'PENDENTE', deletedAt: null },
        select: {
          id: true,
          nome: true,
          cpf: true,
          email: true,
          role: true,
          perfil: true,
          justificativa: true,
          fornecedorId: true,
          fornecedor: {
            select: {
              nomeFantasia: true,
            }
          },
          criadoEm: true,
        },
        orderBy: { criadoEm: 'asc' },
      });
      return res.json(usuarios);
    } catch (err) {
      console.error('Erro ao listar pendentes:', err);
      return res.status(500).json({ error: 'Erro interno no servidor' });
    }
  }

  async listarAtivos(req: AuthRequest, res: Response) {
    try {
      const usuarios = await prisma.user.findMany({
        where: { status: 'ATIVO', deletedAt: null },
        select: {
          id: true,
          nome: true,
          cpf: true,
          email: true,
          role: true,
          perfil: true,
          justificativa: true,
          fornecedorId: true,
          unidadeId: true,
          tenantSchema: true,
          conselhoTipo: true,
          conselhoNumero: true,
          conselhoUf: true,
          cbo: true,
          criadoEm: true,
          aprovadoEm: true,
          status: true,
        },
        orderBy: { nome: 'asc' },
      });

      return res.json(usuarios);
    } catch (err) {
      console.error('Erro ao listar ativos:', err);
      return res.status(500).json({ error: 'Erro interno no servidor' });
    }
  }

  async listarDesativados(req: AuthRequest, res: Response) {
    try {
      const usuarios = await prisma.user.findMany({
        where: { status: 'DESATIVADO', deletedAt: null },
        select: {
          id: true,
          nome: true,
          cpf: true,
          email: true,
          role: true,
          perfil: true,
          justificativa: true,
          fornecedorId: true,
          unidadeId: true,
          tenantSchema: true,
          criadoEm: true,
          atualizadoEm: true,
          status: true,
          motivoRecusa: true,
        },
        orderBy: { atualizadoEm: 'desc' },
      });

      return res.json(usuarios);
    } catch (err) {
      console.error('Erro ao listar desativados:', err);
      return res.status(500).json({ error: 'Erro interno no servidor' });
    }
  }

  async aprovarUsuario(req: AuthRequest, res: Response) {
    const id = String(req.params['id']);
    const parsed = aprovarSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: firstIssue(parsed.error) });
    }

    const { perfil, unidadeId, tenantSchema, permissoesExtras, conselhoTipo, conselhoNumero, conselhoUf, cbo } = parsed.data;

    try {
      const usuario = await prisma.user.findUnique({ where: { id } });
      if (!usuario || usuario.status !== 'PENDENTE') {
        return res.status(404).json({ error: 'Solicitação não encontrada ou já processada.' });
      }

      const resolvedPerfil = usuario.role === 'COMPRADOR' ? (perfil ?? usuario.perfil) : null;
      const isGlobalPerfil = resolvedPerfil === 'SECRETARIO_SAUDE' || resolvedPerfil === 'GESTOR_ESTOQUE';

      const atualizado = await prisma.user.update({
        where: { id },
        data: {
          status: 'ATIVO',
          perfil: resolvedPerfil,
          unidade: (usuario.role === 'COMPRADOR' && !isGlobalPerfil)
            ? (unidadeId ? { connect: { id: unidadeId } } : { disconnect: true })
            : { disconnect: true },
          tenantSchema: (usuario.role === 'COMPRADOR' && !isGlobalPerfil) ? (tenantSchema ?? null) : null,
          permissoesExtras: permissoesExtras as Prisma.InputJsonValue ?? Prisma.JsonNull,
          ...(conselhoTipo !== undefined ? { conselhoTipo: conselhoTipo || null } : {}),
          ...(conselhoNumero !== undefined ? { conselhoNumero: conselhoNumero || null } : {}),
          ...(conselhoUf !== undefined ? { conselhoUf: conselhoUf ? conselhoUf.toUpperCase() : null } : {}),
          ...(cbo !== undefined ? { cbo: cbo || null } : {}),
          aprovadoPor: req.user?.id,
          aprovadoEm: new Date(),
        },
        select: { id: true, nome: true, cpf: true, perfil: true, status: true, conselhoTipo: true, conselhoNumero: true, conselhoUf: true, cbo: true },
      });

      return res.json({ message: 'Usuário aprovado.', usuario: atualizado });
    } catch (err) {
      console.error('Erro ao aprovar usuário:', err);
      return res.status(500).json({ error: 'Erro interno no servidor' });
    }
  }

  async recusarUsuario(req: AuthRequest, res: Response) {
    const id = String(req.params['id']);
    const parsed = recusarSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: firstIssue(parsed.error) });
    }

    try {
      const usuario = await prisma.user.findUnique({ where: { id } });
      if (!usuario || usuario.status !== 'PENDENTE') {
        return res.status(404).json({ error: 'Solicitação não encontrada ou já processada.' });
      }

      const atualizado = await prisma.user.update({
        where: { id },
        data: {
          status: 'RECUSADO',
          motivoRecusa: parsed.data.motivoRecusa,
          aprovadoPor: req.user?.id,
          aprovadoEm: new Date(),
        },
        select: { id: true, nome: true, status: true },
      });

      return res.json({ message: 'Solicitação recusada.', usuario: atualizado });
    } catch (err) {
      console.error('Erro ao recusar usuário:', err);
      return res.status(500).json({ error: 'Erro interno no servidor' });
    }
  }

  async editarUsuario(req: AuthRequest, res: Response) {
    const id = String(req.params['id']);
    const parsed = editarSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: firstIssue(parsed.error) });
    }

    const { nome, email, perfil, unidadeId, tenantSchema, permissoesExtras, status, conselhoTipo, conselhoNumero, conselhoUf, cbo } = parsed.data;

    try {
      const usuario = await prisma.user.findUnique({ where: { id } });
      if (!usuario) {
        return res.status(404).json({ error: 'Usuário não encontrado.' });
      }

      const resolvedPerfil = usuario.role === 'COMPRADOR' ? (perfil ?? usuario.perfil) : null;
      const isGlobalPerfil = resolvedPerfil === 'SECRETARIO_SAUDE' || resolvedPerfil === 'GESTOR_ESTOQUE';

      const dataToUpdate: Prisma.UserUpdateInput = {
        nome,
        email: email || null,
        perfil: resolvedPerfil,
        unidade: (usuario.role === 'COMPRADOR' && !isGlobalPerfil)
          ? (unidadeId ? { connect: { id: unidadeId } } : { disconnect: true })
          : { disconnect: true },
        tenantSchema: (usuario.role === 'COMPRADOR' && !isGlobalPerfil) ? (tenantSchema ?? null) : null,
        permissoesExtras: permissoesExtras as Prisma.InputJsonValue ?? Prisma.JsonNull,
        ...(conselhoTipo !== undefined ? { conselhoTipo: conselhoTipo || null } : {}),
        ...(conselhoNumero !== undefined ? { conselhoNumero: conselhoNumero || null } : {}),
        ...(conselhoUf !== undefined ? { conselhoUf: conselhoUf ? conselhoUf.toUpperCase() : null } : {}),
        ...(cbo !== undefined ? { cbo: cbo || null } : {}),
      };

      if (status) {
        dataToUpdate.status = status;
      }

      const atualizado = await prisma.user.update({
        where: { id },
        data: dataToUpdate,
        select: {
          id: true,
          nome: true,
          email: true,
          perfil: true,
          status: true,
          unidadeId: true,
          tenantSchema: true,
          conselhoTipo: true,
          conselhoNumero: true,
          conselhoUf: true,
          cbo: true,
          permissoesExtras: true,
        },
      });

      return res.json({ message: 'Usuário atualizado com sucesso.', usuario: atualizado });
    } catch (err) {
      console.error('Erro ao editar usuário:', err);
      return res.status(500).json({ error: 'Erro interno no servidor' });
    }
  }

  async desativarUsuario(req: AuthRequest, res: Response) {
    const id = String(req.params['id']);
    const parsed = desativarSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: firstIssue(parsed.error) });
    }

    try {
      const usuario = await prisma.user.findUnique({ where: { id } });
      if (!usuario) {
        return res.status(404).json({ error: 'Usuário não encontrado.' });
      }

      const atualizado = await prisma.user.update({
        where: { id },
        data: {
          status: 'DESATIVADO',
          motivoRecusa: parsed.data.motivoDesativacao,
        },
        select: { id: true, nome: true, status: true },
      });

      return res.json({ message: 'Usuário desativado com sucesso.', usuario: atualizado });
    } catch (err) {
      console.error('Erro ao desativar usuário:', err);
      return res.status(500).json({ error: 'Erro interno no servidor' });
    }
  }

  async listarUsuarios(req: AuthRequest, res: Response) {
    const statusParam = req.query['status'];
    const statusValidos = ['ATIVO', 'DESATIVADO'] as const;

    if (!statusParam || !statusValidos.includes(statusParam as any)) {
      return res.status(400).json({ error: 'Parâmetro status deve ser ATIVO ou DESATIVADO' });
    }

    const status = statusParam as 'ATIVO' | 'DESATIVADO';

    try {
      const usuarios = await prisma.user.findMany({
        where: { status, deletedAt: null },
        select: {
          id: true,
          nome: true,
          cpf: true,
          email: true,
          role: true,
          perfil: true,
          unidadeId: true,
          tenantSchema: true,
          conselhoTipo: true,
          conselhoNumero: true,
          conselhoUf: true,
          cbo: true,
          permissoesExtras: true,
          criadoEm: true,
          aprovadoEm: true,
        },
        orderBy: { nome: 'asc' },
      });
      return res.json(usuarios);
    } catch (err) {
      console.error('Erro ao listar usuários:', err);
      return res.status(500).json({ error: 'Erro interno no servidor' });
    }
  }

  // ========== RECUPERAÇÃO DE SENHA ==========

  async esqueceuSenha(req: Request, res: Response) {
    const schema = z.object({ cpf: z.string().min(11) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'CPF é obrigatório.' });
    }

    const cpf = parsed.data.cpf.replace(/\D/g, '');

    try {
      const user = await prisma.user.findUnique({
        where: { cpf },
        select: { id: true, nome: true, email: true, telefone: true, status: true },
      });

      if (!user || user.status !== 'ATIVO') {
        // Retorna sucesso genérico para não revelar se CPF existe
        return res.json({
          message: 'Se o CPF estiver cadastrado e ativo, um código será enviado.',
          email: null,
          telefone: null,
        });
      }

      // Gerar código OTP de 6 dígitos
      const codigo = crypto.randomInt(100000, 999999).toString();
      const codigoHash = await bcrypt.hash(codigo, 10);
      const expiry = new Date(Date.now() + 15 * 60 * 1000); // 15 minutos

      // Salvar hash do código e expiração
      await prisma.user.update({
        where: { cpf },
        data: {
          resetToken: codigoHash,
          resetTokenExpiry: expiry,
        },
      });

      // Mascarar e-mail e telefone para mostrar ao frontend
      const maskedEmail = user.email ? maskEmail(user.email) : null;
      const maskedPhone = user.telefone ? maskPhone(user.telefone) : null;

      // Enviar código por e-mail
      if (user.email) {
        await enviarCodigoRecuperacao({
          to: user.email,
          nome: user.nome,
          codigo,
        });
      }

      return res.json({
        message: 'Código de recuperação enviado.',
        email: maskedEmail,
        telefone: maskedPhone,
      });
    } catch (err) {
      console.error('Erro ao processar esqueceu senha:', err);
      return res.status(500).json({ error: 'Erro interno no servidor.' });
    }
  }

  async resetarSenha(req: Request, res: Response) {
    const schema = z.object({
      cpf: z.string().min(11),
      codigo: z.string().length(6),
      novaSenha: z.string().min(8, 'A nova senha deve ter no mínimo 8 caracteres.'),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: firstIssue(parsed.error) });
    }

    const cpf = parsed.data.cpf.replace(/\D/g, '');
    const { codigo, novaSenha } = parsed.data;

    try {
      const user = await prisma.user.findUnique({
        where: { cpf },
        select: { id: true, resetToken: true, resetTokenExpiry: true, status: true },
      });

      if (!user || user.status !== 'ATIVO') {
        return res.status(400).json({ error: 'Solicitação inválida.' });
      }

      if (!user.resetToken || !user.resetTokenExpiry) {
        return res.status(400).json({ error: 'Nenhuma solicitação de recuperação encontrada. Solicite um novo código.' });
      }

      // Verificar expiração
      if (new Date() > user.resetTokenExpiry) {
        // Limpar token expirado
        await prisma.user.update({
          where: { cpf },
          data: { resetToken: null, resetTokenExpiry: null },
        });
        return res.status(400).json({ error: 'Código expirado. Solicite um novo código.' });
      }

      // Verificar código
      const codigoValido = await bcrypt.compare(codigo, user.resetToken);
      if (!codigoValido) {
        return res.status(400).json({ error: 'Código inválido. Verifique e tente novamente.' });
      }

      // Atualizar senha e limpar token
      const novaSenhaHash = await bcrypt.hash(novaSenha, 12);
      await prisma.user.update({
        where: { cpf },
        data: {
          senhaHash: novaSenhaHash,
          resetToken: null,
          resetTokenExpiry: null,
        },
      });

      return res.json({ message: 'Senha redefinida com sucesso! Faça login com sua nova senha.' });
    } catch (err) {
      console.error('Erro ao resetar senha:', err);
      return res.status(500).json({ error: 'Erro interno no servidor.' });
    }
  }

  async listarFornecedoresPublico(req: Request, res: Response) {
    try {
      const fornecedores = await prisma.fornecedor.findMany({
        where: { status: 'ATIVO', deletedAt: null },
        select: {
          id: true,
          nomeFantasia: true,
          razaoSocial: true,
          cnpj: true,
        },
        orderBy: { nomeFantasia: 'asc' },
      });
      return res.json(fornecedores);
    } catch (err) {
      console.error('Erro ao listar fornecedores público:', err);
      return res.status(500).json({ error: 'Erro interno ao listar fornecedores' });
    }
  }
}
