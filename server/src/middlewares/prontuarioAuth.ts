import { Response, NextFunction } from 'express';
import { AuthRequest } from './auth';

/**
 * Autorização estrita por `req.user.perfil` (sem fallback em `req.user.role`).
 * Essencial para módulos clínicos / LGPD onde `role = 'COMPRADOR'` não pode
 * conceder bypass de acesso.
 */
export const requirePerfil = (allowedPerfis: readonly string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Usuário não autenticado.' });
    }

    const perfil = req.user.perfil;
    if (!perfil || !allowedPerfis.includes(perfil)) {
      return res.status(403).json({
        error: 'Acesso negado: seu perfil profissional não possui permissão para este recurso clínico.',
      });
    }

    return next();
  };
};
