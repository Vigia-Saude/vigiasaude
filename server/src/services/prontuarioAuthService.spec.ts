import { describe, expect, it } from 'vitest';
import {
  calcularHashIntegridadeAtendimento,
  determinarSigiloPadrao,
  isPerfilAssistencial,
  mapPerfilToCategoria,
  podeLerConteudoClinico,
  projetarAtendimento,
  verificarConflitoAlergia,
} from './prontuarioAuthService';

const baseAtendimento = {
  id: 'atd-1',
  pacienteId: 'pac-1',
  unidadeId: 'uni-1',
  abertoPorId: 'user-rec',
  profissionalId: 'user-psi',
  categoriaAutor: 'PSICOLOGIA' as const,
  status: 'FINALIZADO',
  tipoEntrada: 'FILA_RECEPCAO',
  nivelSigilo: 'RESTRITO_CATEGORIA' as const,
  contextoSigilo: 'SAUDE_MENTAL' as const,
  motivoVisita: 'Acolhimento agendado',
  subjetivo: 'Relato sigiloso de psicoterapia',
  objetivo: 'Afeto restrito',
  avaliacao: 'F41.1 - Ansiedade generalizada',
  plano: 'Sessões semanais',
  cid10Codigo: 'F41.1',
  abertoEm: new Date('2026-12-23T10:00:00Z'),
  finalizadoEm: new Date('2026-12-23T10:45:00Z'),
  triagem: {
    queixaPrincipal: 'Insônia e angústia',
    classificacaoRisco: 'POUCO_URGENTE',
  },
  prescricaoItens: [{ id: 'p-1', medicamentoNome: 'Sertralina 50mg' }],
  atestados: [{ id: 'a-1', texto: 'Compareceu à consulta psicológica' }],
  adendos: [{ id: 'ad-1', texto: 'Adendo sigiloso' }],
  anexos: [{ id: 'anx-1', nomeOriginal: 'laudo.pdf' }],
};

describe('prontuarioAuthService', () => {
  it('mapeia perfis para categorias clínicas corretamente', () => {
    expect(mapPerfilToCategoria('MEDICO')).toBe('MEDICO');
    expect(mapPerfilToCategoria('ENFERMEIRO')).toBe('ENFERMAGEM');
    expect(mapPerfilToCategoria('TEC_ENFERMAGEM')).toBe('ENFERMAGEM');
    expect(mapPerfilToCategoria('PSICOLOGO')).toBe('PSICOLOGIA');
    expect(mapPerfilToCategoria('DENTISTA')).toBe('ODONTOLOGIA');
    expect(mapPerfilToCategoria('RECEPCIONISTA_UBS')).toBe('ADMINISTRATIVO');
    expect(mapPerfilToCategoria('SECRETARIO_SAUDE')).toBe('ADMINISTRATIVO');
  });

  it('identifica corretamente perfis assistenciais vs administrativos', () => {
    expect(isPerfilAssistencial('MEDICO')).toBe(true);
    expect(isPerfilAssistencial('ENFERMEIRO')).toBe(true);
    expect(isPerfilAssistencial('PSICOLOGO')).toBe(true);
    expect(isPerfilAssistencial('RECEPCIONISTA_UBS')).toBe(false);
    expect(isPerfilAssistencial('GESTOR_UBS')).toBe(false);
    expect(isPerfilAssistencial('SECRETARIO_SAUDE')).toBe(false);
    expect(isPerfilAssistencial('REGULADOR')).toBe(false);
  });

  it('define RESTRITO_CATEGORIA por padrão para Psicólogo, Saúde Mental e UTI/Internação', () => {
    expect(determinarSigiloPadrao('PSICOLOGO', 'AMBULATORIAL_GERAL')).toBe('RESTRITO_CATEGORIA');
    expect(determinarSigiloPadrao('MEDICO', 'SAUDE_MENTAL')).toBe('RESTRITO_CATEGORIA');
    expect(determinarSigiloPadrao('MEDICO', 'UTI_INTERNACAO')).toBe('RESTRITO_CATEGORIA');
    expect(determinarSigiloPadrao('ENFERMEIRO', 'SIGILO_MANUAL')).toBe('RESTRITO_CATEGORIA');
    expect(determinarSigiloPadrao('MEDICO', 'AMBULATORIAL_GERAL')).toBe('CLINICO_GERAL');
    expect(determinarSigiloPadrao('ENFERMEIRO', 'AMBULATORIAL_GERAL')).toBe('CLINICO_GERAL');
  });

  it('oculta totalmente conteúdo clínico para Recepcionista, Gestor UBS, Regulador e Secretário', () => {
    for (const perfil of ['RECEPCIONISTA_UBS', 'GESTOR_UBS', 'REGULADOR', 'SECRETARIO_SAUDE']) {
      const proj = projetarAtendimento(
        { ...baseAtendimento, nivelSigilo: 'CLINICO_GERAL', categoriaAutor: 'MEDICO' },
        perfil,
        'user-adm'
      );
      expect(proj.restritoAdministrativo).toBe(true);
      expect((proj as any).subjetivo).toBeUndefined();
      expect((proj as any).avaliacao).toBeUndefined();
      expect((proj as any).cid10Codigo).toBeUndefined();
      expect((proj as any).triagem).toBeNull();
      expect((proj as any).prescricaoItens).toBeUndefined();
      expect((proj as any).anexos).toBeUndefined();
      expect(proj.motivoVisita).toBe('Acolhimento agendado');
      expect(proj.categoriaAutor).toBe('ADMINISTRATIVO');
      expect(proj.profissional).toBeNull();
    }
  });

  it('não expõe categoria PSICOLOGIA nem profissional para recepção', () => {
    const proj = projetarAtendimento(
      { ...baseAtendimento, profissional: { id: 'user-psi', nome: 'Dra. Marina', perfil: 'PSICOLOGO' } },
      'RECEPCIONISTA_UBS',
      'user-rec'
    );
    expect(proj.categoriaAutor).toBe('ADMINISTRATIVO');
    expect(proj.profissional).toBeNull();
    expect(proj.restritoAdministrativo).toBe(true);
  });

  it('detecta conflitos de alergia x prescrição e respeita flag alergiasNegadas', () => {
    expect(verificarConflitoAlergia('Dipirona, Penicilina', false, 'Dipirona sódica 500mg')).toEqual([
      'Dipirona',
    ]);
    expect(verificarConflitoAlergia('Ácido acetilsalicílico; Amoxicilina', false, 'Amoxicilina 500mg')).toEqual([
      'Amoxicilina',
    ]);
    expect(verificarConflitoAlergia('Dipirona', true, 'Dipirona sódica 500mg')).toEqual([]);
    expect(verificarConflitoAlergia('Dipirona', false, 'Paracetamol 500mg')).toEqual([]);
    expect(verificarConflitoAlergia('Nega alergias', false, 'Amoxicilina')).toEqual([]);
  });

  it('gera hash SHA-256 determinístico independente da ordem das chaves e sensível a alterações', () => {
    const h1 = calcularHashIntegridadeAtendimento({ a: 1, b: 'ok', c: { x: 1, y: 2 } });
    const h2 = calcularHashIntegridadeAtendimento({ c: { y: 2, x: 1 }, b: 'ok', a: 1 });
    const h3 = calcularHashIntegridadeAtendimento({ a: 1, b: 'alterado', c: { x: 1, y: 2 } });
    expect(h1).toHaveLength(64);
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
  });

  it('compartilha CLINICO_GERAL entre categorias assistenciais diferentes', () => {
    const decisao = podeLerConteudoClinico(
      { ...baseAtendimento, nivelSigilo: 'CLINICO_GERAL', categoriaAutor: 'MEDICO', profissionalId: 'user-med' },
      'ENFERMEIRO',
      'user-enf'
    );
    expect(decisao.permitido).toBe(true);
    expect(decisao.motivo).toBe('CLINICO_COMPARTILHADO');
  });

  it('bloqueia RESTRITO_CATEGORIA para outra categoria assistencial sem acesso emergencial', () => {
    const proj = projetarAtendimento(baseAtendimento, 'MEDICO', 'user-med');
    expect(proj.sigiloRestrito).toBe(true);
    expect((proj as any).subjetivo).toBeUndefined();
    expect((proj as any).cid10Codigo).toBeUndefined();
    expect((proj as any).prescricaoItens).toEqual([]);
    expect((proj as any).anexos).toEqual([]);
    expect((proj as any).mensagemSigilo).toContain('Psicologia');
  });

  it('permite RESTRITO_CATEGORIA para mesma categoria ou autor', () => {
    expect(podeLerConteudoClinico(baseAtendimento, 'PSICOLOGO', 'user-psi').permitido).toBe(true);
    expect(podeLerConteudoClinico(baseAtendimento, 'PSICOLOGO', 'outro-psi').permitido).toBe(true);
  });

  it('libera RESTRITO_CATEGORIA com acesso emergencial válido e bloqueia quando expirado', () => {
    const agora = new Date('2026-12-23T12:00:00Z');
    const valido = [
      {
        pacienteId: 'pac-1',
        atendimentoId: null,
        usuarioId: 'user-med',
        expiraEm: new Date('2026-12-23T13:30:00Z'),
      },
    ];
    const expirado = [
      {
        pacienteId: 'pac-1',
        atendimentoId: null,
        usuarioId: 'user-med',
        expiraEm: new Date('2026-12-23T11:59:00Z'),
      },
    ];

    const projLiberado = projetarAtendimento(baseAtendimento, 'MEDICO', 'user-med', valido, agora);
    expect(projLiberado.sigiloRestrito).toBe(false);
    expect(projLiberado.acessoViaEmergencia).toBe(true);
    expect((projLiberado as any).subjetivo).toBe('Relato sigiloso de psicoterapia');

    const projExpirado = projetarAtendimento(baseAtendimento, 'MEDICO', 'user-med', expirado, agora);
    expect(projExpirado.sigiloRestrito).toBe(true);
    expect((projExpirado as any).subjetivo).toBeUndefined();
  });
});
