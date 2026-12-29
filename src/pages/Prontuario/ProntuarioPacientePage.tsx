import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router';
import {
  AlertTriangle,
  ArrowLeft,
  Baby,
  Calendar,
  CheckCircle2,
  Clock,
  Edit3,
  FileText,
  Loader2,
  Lock,
  Plus,
  ShieldAlert,
  Stethoscope,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import { formatCPF } from '../../lib/utils';
import {
  abrirAtendimentoClinico,
  atualizarResumoClinico,
  obterProntuarioPaciente,
  solicitarAcessoEmergencial,
} from '../../services/prontuarioService';
import type { AtendimentoClinico } from '../../types';

function calcularIdade(dataNascimento?: string | null): string {
  if (!dataNascimento) return 'Idade não informada';
  const nasc = new Date(dataNascimento);
  const diff = Date.now() - nasc.getTime();
  const anos = Math.floor(diff / (365.25 * 24 * 60 * 60 * 1000));
  return `${anos} ano(s)`;
}

function calcularIG(dum?: string | null): string | null {
  if (!dum) return null;
  const dumDate = new Date(`${dum.slice(0, 10)}T12:00:00Z`);
  const diffDays = Math.floor((Date.now() - dumDate.getTime()) / (24 * 60 * 60 * 1000));
  if (diffDays < 0 || diffDays > 320) return null;
  const sem = Math.floor(diffDays / 7);
  const dias = diffDays % 7;
  return `${sem}s${dias}d`;
}

export function ProntuarioPacientePage() {
  const { pacienteId = '' } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [emergenciaTarget, setEmergenciaTarget] = useState<AtendimentoClinico | null>(null);
  const [justificativa, setJustificativa] = useState('');
  const [solicitando, setSolicitando] = useState(false);
  const [iniciandoDireto, setIniciandoDireto] = useState(false);

  // Modal Resumo Clínico (Folha de Rosto)
  const [showResumoModal, setShowResumoModal] = useState(false);
  const [resAlergias, setResAlergias] = useState('');
  const [resAlergiasNegadas, setResAlergiasNegadas] = useState(false);
  const [resCronicas, setResCronicas] = useState('');
  const [resUsoContinuo, setResUsoContinuo] = useState('');
  const [resGestante, setResGestante] = useState(false);
  const [resDum, setResDum] = useState('');
  const [salvandoResumo, setSalvandoResumo] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['prontuario-paciente', pacienteId],
    queryFn: () => obterProntuarioPaciente(pacienteId),
    enabled: Boolean(pacienteId),
  });

  const handleNovoAtendimentoDireto = async () => {
    try {
      setIniciandoDireto(true);
      const criado = await abrirAtendimentoClinico({
        pacienteId,
        tipoEntrada: 'ATENDIMENTO_DIRETO',
        contextoSigilo: user?.perfil === 'PSICOLOGO' ? 'SAUDE_MENTAL' : 'AMBULATORIAL_GERAL',
      });
      toast.success('Atendimento iniciado no prontuário.');
      navigate(`/posto/atendimento/${criado.id}`);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Erro ao iniciar atendimento.');
    } finally {
      setIniciandoDireto(false);
    }
  };

  const handleConfirmarEmergencia = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emergenciaTarget) return;
    if (justificativa.trim().length < 15) {
      toast.error('Descreva a justificativa clínica com pelo menos 15 caracteres.');
      return;
    }
    try {
      setSolicitando(true);
      await solicitarAcessoEmergencial(pacienteId, {
        atendimentoId: emergenciaTarget.id,
        justificativa: justificativa.trim(),
      });
      toast.success('Acesso emergencial concedido por 2h e registrado na auditoria LGPD.');
      setEmergenciaTarget(null);
      setJustificativa('');
      refetch();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Erro ao registrar acesso emergencial.');
    } finally {
      setSolicitando(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-gray-200 bg-white p-16">
        <Loader2 className="h-6 w-6 animate-spin text-cyan-600" />
        <span className="ml-2 text-sm text-gray-500">Carregando prontuário único...</span>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
        Não foi possível carregar o prontuário deste paciente.
      </div>
    );
  }

  const {
    paciente,
    perfilAssistencial,
    atendimentos,
    fichasRegulacao,
    historicoAcessosEmergenciais = [],
    alertaRetorno72h,
  } = data;

  const abrirModalResumo = () => {
    setResAlergias(paciente.alergias || '');
    setResAlergiasNegadas(Boolean(paciente.alergiasNegadas));
    setResCronicas(paciente.condicoesCronicas || '');
    setResUsoContinuo(paciente.medicamentosUsoContinuo || '');
    setResGestante(Boolean(paciente.gestante));
    setResDum(paciente.dum ? paciente.dum.slice(0, 10) : '');
    setShowResumoModal(true);
  };

  const handleSalvarResumo = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSalvandoResumo(true);
      await atualizarResumoClinico(pacienteId, {
        alergiasNegadas: resAlergiasNegadas,
        alergias: resAlergiasNegadas ? null : resAlergias.trim() || null,
        condicoesCronicas: resCronicas.trim() || null,
        medicamentosUsoContinuo: resUsoContinuo.trim() || null,
        gestante: resGestante,
        dum: resGestante && resDum ? resDum : null,
      });
      toast.success('Folha de Rosto clínica atualizada.');
      setShowResumoModal(false);
      refetch();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Erro ao atualizar resumo clínico.');
    } finally {
      setSalvandoResumo(false);
    }
  };

  const igEstimada = paciente.gestante ? calcularIG(paciente.dum) : null;

  return (
    <div className="space-y-6 pb-10">
      {/* Navegação de topo */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-gray-600 hover:text-gray-900 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar
        </button>
        {perfilAssistencial && (
          <button
            onClick={handleNovoAtendimentoDireto}
            disabled={iniciandoDireto}
            className="inline-flex items-center gap-2 rounded-xl bg-cyan-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-cyan-700 disabled:opacity-50 cursor-pointer"
          >
            {iniciandoDireto ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            Novo Atendimento Direto
          </button>
        )}
      </div>

      {/* Cabeçalho do Paciente */}
      <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-slate-900 px-2.5 py-0.5 font-mono text-xs font-bold text-white">
                {paciente.prontuario}
              </span>
              {!perfilAssistencial && (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                  <Lock className="h-3 w-3" />
                  Visão Administrativa (sigilo clínico ativo)
                </span>
              )}
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-gray-900">
              {paciente.nomeSocial || paciente.nomeCompleto}
            </h1>
            {paciente.nomeSocial && (
              <p className="text-xs text-gray-500">Nome civil: {paciente.nomeCompleto}</p>
            )}
            <div className="flex flex-wrap gap-x-5 gap-y-1 pt-1 text-xs text-gray-600">
              <span>{calcularIdade(paciente.dataNascimento)}</span>
              <span className="font-mono">
                CPF: {paciente.cpf ? formatCPF(paciente.cpf) : '—'}
              </span>
              <span className="font-mono">CNS: {paciente.cartaoSus || '—'}</span>
              {paciente.unidadeOrigem?.nome && <span>Origem: {paciente.unidadeOrigem.nome}</span>}
            </div>
          </div>
          {perfilAssistencial && paciente.tipoSanguineo && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-center">
              <span className="text-[10px] font-bold uppercase text-red-700">Tipo Sanguíneo</span>
              <p className="text-lg font-extrabold text-red-900">{paciente.tipoSanguineo}</p>
            </div>
          )}
        </div>

        {/* Folha de Rosto Clínica (somente assistencial) */}
        {perfilAssistencial && (
          <div className="mt-4 space-y-3 border-t border-gray-100 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {paciente.alergias ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-red-300 bg-red-50 px-3 py-1 text-xs font-bold text-red-900">
                    <AlertTriangle className="h-3.5 w-3.5 text-red-600" />
                    Alergias: {paciente.alergias}
                  </span>
                ) : paciente.alergiasNegadas ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    Nega alergias conhecidas
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-900">
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                    Alergias não investigadas
                  </span>
                )}

                {paciente.gestante && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-pink-300 bg-pink-50 px-3 py-1 text-xs font-bold text-pink-900">
                    <Baby className="h-3.5 w-3.5 text-pink-600" />
                    Gestante{igEstimada ? ` • IG est. ${igEstimada}` : ''}
                  </span>
                )}

                {alertaRetorno72h?.ativo && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-orange-300 bg-orange-50 px-3 py-1 text-xs font-bold text-orange-900">
                    <Clock className="h-3.5 w-3.5 text-orange-600" />
                    Retorno precoce (&lt; 72h)
                  </span>
                )}
              </div>
              <button
                onClick={abrirModalResumo}
                className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-100 cursor-pointer"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Editar Resumo Clínico
              </button>
            </div>

            {(paciente.condicoesCronicas || paciente.medicamentosUsoContinuo) && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {paciente.condicoesCronicas && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
                    <span className="font-bold uppercase text-slate-500">Condições Crônicas</span>
                    <p className="mt-0.5 text-slate-800">{paciente.condicoesCronicas}</p>
                  </div>
                )}
                {paciente.medicamentosUsoContinuo && (
                  <div className="rounded-xl border border-blue-200 bg-blue-50/50 px-3.5 py-2.5 text-xs">
                    <span className="font-bold uppercase text-blue-700">Uso Contínuo</span>
                    <p className="mt-0.5 text-blue-950">{paciente.medicamentosUsoContinuo}</p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Timeline Unificada */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <h2 className="flex items-center gap-2 text-base font-bold text-gray-900">
            <Stethoscope className="h-5 w-5 text-cyan-600" />
            Timeline de Atendimentos ({atendimentos.length})
          </h2>

          {atendimentos.length === 0 ? (
            <div className="rounded-2xl border border-gray-200 bg-white p-10 text-center text-sm text-gray-500">
              Nenhum atendimento clínico registrado neste prontuário até o momento.
            </div>
          ) : (
            <div className="space-y-4">
              {atendimentos.map((atd) => (
                <div
                  key={atd.id}
                  className={`rounded-2xl border p-5 shadow-xs ${
                    atd.sigiloRestrito
                      ? 'border-purple-200 bg-purple-50/40'
                      : 'border-gray-200 bg-white'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-gray-900">
                          {new Date(atd.abertoEm).toLocaleString('pt-BR', {
                            dateStyle: 'short',
                            timeStyle: 'short',
                          })}
                        </span>
                        <span className="rounded bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-gray-700">
                          {atd.unidade?.nome || 'Unidade'}
                        </span>
                        {!atd.restritoAdministrativo ? (
                          <span className="rounded bg-cyan-50 px-2 py-0.5 text-[11px] font-semibold text-cyan-800">
                            {atd.categoriaAutor}
                          </span>
                        ) : (
                          <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                            Atendimento na Unidade
                          </span>
                        )}
                        {!atd.restritoAdministrativo && atd.nivelSigilo === 'RESTRITO_CATEGORIA' && (
                          <span className="inline-flex items-center gap-1 rounded bg-purple-100 px-2 py-0.5 text-[10px] font-bold text-purple-900">
                            <Lock className="h-3 w-3" />
                            Restrito
                          </span>
                        )}
                        {atd.acessoViaEmergencia && (
                          <span className="inline-flex items-center gap-1 rounded bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-900">
                            <ShieldAlert className="h-3 w-3" />
                            Acesso Emergencial
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-gray-500">
                        Status: <strong>{atd.status}</strong>
                        {!atd.restritoAdministrativo && atd.profissional?.nome ? ` • ${atd.profissional.nome}` : ''}
                      </p>
                    </div>

                    {perfilAssistencial && !atd.sigiloRestrito && (
                      <button
                        onClick={() => navigate(`/posto/atendimento/${atd.id}`)}
                        className="rounded-lg border border-cyan-200 bg-cyan-50 px-3 py-1.5 text-xs font-bold text-cyan-800 hover:bg-cyan-100 cursor-pointer"
                      >
                        {atd.status === 'FINALIZADO' ? 'Abrir / Adendo' : 'Continuar'}
                      </button>
                    )}
                  </div>

                  {/* Corpo conforme camada de sigilo */}
                  {atd.restritoAdministrativo ? (
                    <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
                      <p className="font-semibold text-slate-700">
                        Motivo administrativo: {atd.motivoVisita || 'Atendimento na unidade'}
                      </p>
                      <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-500">
                        <Lock className="h-3 w-3" />
                        Evolução clínica, triagem, CID e prescrições protegidas por sigilo médico (LGPD/CFM).
                      </p>
                    </div>
                  ) : atd.sigiloRestrito ? (
                    <div className="mt-3 flex flex-col gap-3 rounded-xl border border-purple-200 bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                      <p className="text-xs text-purple-900">{atd.mensagemSigilo}</p>
                      <button
                        onClick={() => {
                          setEmergenciaTarget(atd);
                          setJustificativa('');
                        }}
                        className="shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-purple-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-purple-800 cursor-pointer"
                      >
                        <ShieldAlert className="h-3.5 w-3.5" />
                        Acesso Emergencial Justificado
                      </button>
                    </div>
                  ) : (
                    <div className="mt-3 space-y-2 text-xs text-gray-700">
                      {atd.triagem && (
                        <p className="rounded-lg bg-amber-50/70 px-3 py-1.5 text-amber-900">
                          <strong>Triagem ({atd.triagem.classificacaoRisco}):</strong>{' '}
                          {atd.triagem.queixaPrincipal}
                          {atd.triagem.pressaoSistolica
                            ? ` • PA ${atd.triagem.pressaoSistolica}/${atd.triagem.pressaoDiastolica}`
                            : ''}
                          {atd.triagem.temperatura ? ` • ${atd.triagem.temperatura}°C` : ''}
                          {atd.triagem.saturacaoO2 ? ` • SpO₂ ${atd.triagem.saturacaoO2}%` : ''}
                        </p>
                      )}
                      {atd.cid10Codigo && (
                        <p>
                          <strong>CID-10:</strong>{' '}
                          <span className="font-mono font-semibold">{atd.cid10Codigo}</span>{' '}
                          {atd.cid10Descricao || ''}
                        </p>
                      )}
                      {(atd.avaliacao || atd.evolucaoLivre || atd.subjetivo) && (
                        <p className="line-clamp-3 whitespace-pre-line text-gray-800">
                          {atd.avaliacao || atd.evolucaoLivre || atd.subjetivo}
                        </p>
                      )}
                      <div className="flex flex-wrap gap-2 pt-1 text-[11px] font-semibold text-gray-500">
                        {atd.prescricaoItens && atd.prescricaoItens.length > 0 && (
                          <span className="rounded bg-blue-50 px-2 py-0.5 text-blue-800">
                            {atd.prescricaoItens.length} prescrição(ões)
                          </span>
                        )}
                        {atd.atestados && atd.atestados.length > 0 && (
                          <span className="rounded bg-emerald-50 px-2 py-0.5 text-emerald-800">
                            {atd.atestados.length} atestado(s)
                          </span>
                        )}
                        {atd.adendos && atd.adendos.length > 0 && (
                          <span className="rounded bg-amber-50 px-2 py-0.5 text-amber-800">
                            {atd.adendos.length} adendo(s)
                          </span>
                        )}
                        {atd.anexos && atd.anexos.length > 0 && (
                          <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-800">
                            {atd.anexos.length} anexo(s)
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Coluna lateral: Histórico de Regulação */}
        <div className="space-y-4">
          <h2 className="flex items-center gap-2 text-base font-bold text-gray-900">
            <Calendar className="h-5 w-5 text-blue-600" />
            Regulação & Encaminhamentos ({fichasRegulacao.length})
          </h2>
          {fichasRegulacao.length === 0 ? (
            <div className="rounded-2xl border border-gray-200 bg-white p-6 text-center text-xs text-gray-500">
              Nenhuma ficha de regulação registrada.
            </div>
          ) : (
            <div className="space-y-3">
              {fichasRegulacao.map((ficha) => (
                <div
                  key={ficha.id}
                  className="rounded-xl border border-gray-200 bg-white p-4 shadow-xs text-xs space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-bold text-gray-900">{ficha.procedimentoSolicitado}</p>
                    <FileText className="h-4 w-4 shrink-0 text-blue-500" />
                  </div>
                  <p className="text-gray-600">Status: <strong>{ficha.statusAgendamento}</strong></p>
                  <p className="text-gray-500">
                    {new Date(ficha.criadoEm).toLocaleDateString('pt-BR')} • {ficha.unidadeEsf?.nome || 'UBS'}
                  </p>
                  {perfilAssistencial && ficha.observacaoClinica && (
                    <p className="line-clamp-2 rounded bg-blue-50/70 p-2 text-blue-900">
                      {ficha.observacaoClinica}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Transparência LGPD: histórico de acessos emergenciais */}
          {perfilAssistencial && historicoAcessosEmergenciais.length > 0 && (
            <div className="rounded-2xl border border-red-200 bg-red-50/40 p-4 space-y-2.5">
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase text-red-900">
                <ShieldAlert className="h-4 w-4 text-red-600" />
                Acessos Emergenciais Registrados ({historicoAcessosEmergenciais.length})
              </h3>
              <div className="space-y-2">
                {historicoAcessosEmergenciais.map((h) => (
                  <div key={h.id} className="rounded-lg border border-red-200 bg-white p-2.5 text-[11px]">
                    <p className="font-bold text-gray-900">
                      {h.usuario.nome} ({h.categoriaUsuario})
                    </p>
                    <p className="text-gray-500">
                      {new Date(h.concedidoEm).toLocaleString('pt-BR')}
                    </p>
                    <p className="mt-1 italic text-gray-700">“{h.justificativa}”</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modal Editar Resumo Clínico (Folha de Rosto) */}
      {showResumoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <form
            onSubmit={handleSalvarResumo}
            className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4">
              <h3 className="font-bold text-gray-900">Editar Folha de Rosto Clínica</h3>
              <button
                type="button"
                onClick={() => setShowResumoModal(false)}
                className="rounded-lg p-1 text-gray-500 hover:bg-gray-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-4 p-6 text-xs">
              <div>
                <div className="flex items-center justify-between">
                  <label className="font-bold uppercase text-red-700">Alergias Conhecidas</label>
                  <label className="flex items-center gap-1.5 font-semibold text-emerald-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={resAlergiasNegadas}
                      onChange={(e) => {
                        setResAlergiasNegadas(e.target.checked);
                        if (e.target.checked) setResAlergias('');
                      }}
                    />
                    Nega alergias conhecidas
                  </label>
                </div>
                <textarea
                  rows={2}
                  disabled={resAlergiasNegadas}
                  value={resAlergiasNegadas ? '' : resAlergias}
                  onChange={(e) => setResAlergias(e.target.value)}
                  placeholder="Ex.: Dipirona, Penicilina"
                  className="mt-1 w-full rounded-xl border border-gray-300 p-2.5 text-sm disabled:bg-emerald-50"
                />
              </div>

              <div>
                <label className="font-bold uppercase text-gray-600">Condições Crônicas / Antecedentes</label>
                <textarea
                  rows={2}
                  value={resCronicas}
                  onChange={(e) => setResCronicas(e.target.value)}
                  placeholder="Ex.: HAS, DM2, Asma, cirurgia prévia..."
                  className="mt-1 w-full rounded-xl border border-gray-300 p-2.5 text-sm"
                />
              </div>

              <div>
                <label className="font-bold uppercase text-gray-600">Medicamentos de Uso Contínuo</label>
                <textarea
                  rows={2}
                  value={resUsoContinuo}
                  onChange={(e) => setResUsoContinuo(e.target.value)}
                  placeholder="Ex.: Losartana 50mg 1x/dia, Metformina 850mg 2x/dia"
                  className="mt-1 w-full rounded-xl border border-gray-300 p-2.5 text-sm"
                />
              </div>

              {paciente.sexo !== 'MASCULINO' && (
                <div className="grid grid-cols-1 gap-3 rounded-xl border border-pink-200 bg-pink-50/50 p-3 sm:grid-cols-2">
                  <label className="flex items-center gap-2 font-bold text-pink-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={resGestante}
                      onChange={(e) => setResGestante(e.target.checked)}
                    />
                    Gestante
                  </label>
                  {resGestante && (
                    <div>
                      <label className="block font-semibold text-pink-800">DUM (opcional)</label>
                      <input
                        type="date"
                        value={resDum}
                        onChange={(e) => setResDum(e.target.value)}
                        className="mt-0.5 w-full rounded-lg border border-pink-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 border-t border-gray-200 bg-gray-50 px-6 py-4">
              <button
                type="button"
                onClick={() => setShowResumoModal(false)}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-200 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={salvandoResumo}
                className="flex items-center gap-2 rounded-xl bg-cyan-600 px-5 py-2 text-xs font-bold text-white hover:bg-cyan-700 disabled:opacity-50 cursor-pointer"
              >
                {salvandoResumo && <Loader2 className="h-4 w-4 animate-spin" />}
                Salvar Resumo
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Acesso Emergencial Justificado (Break-the-glass LGPD) */}
      {emergenciaTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <form
            onSubmit={handleConfirmarEmergencia}
            className="w-full max-w-lg rounded-2xl bg-white shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between border-b border-red-200 bg-red-50 px-6 py-4">
              <div className="flex items-center gap-2 text-red-900">
                <ShieldAlert className="h-5 w-5 text-red-600" />
                <h3 className="font-bold">Acesso Emergencial Justificado (LGPD)</h3>
              </div>
              <button
                type="button"
                onClick={() => setEmergenciaTarget(null)}
                className="rounded-lg p-1 text-red-700 hover:bg-red-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-4 p-6 text-sm">
              <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <strong>Atenção:</strong> este registro é restrito à categoria{' '}
                <strong>{emergenciaTarget.categoriaAutor}</strong>. Ao confirmar, seu usuário, data/hora e
                justificativa ficarão gravados permanentemente no log de auditoria LGPD. A liberação expira
                automaticamente em <strong>2 horas</strong>.
              </p>
              <div>
                <label className="text-xs font-bold uppercase text-gray-700">
                  Justificativa Clínica Obrigatória (mín. 15 caracteres) *
                </label>
                <textarea
                  rows={4}
                  required
                  value={justificativa}
                  onChange={(e) => setJustificativa(e.target.value)}
                  placeholder="Ex.: Paciente em urgência clínica relatando uso de medicação psiquiátrica contínua sem receita em mãos; necessária checagem de interações."
                  className="mt-1 w-full rounded-xl border border-gray-300 p-3 text-sm focus:ring-2 focus:ring-red-500"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-gray-200 bg-gray-50 px-6 py-4">
              <button
                type="button"
                onClick={() => setEmergenciaTarget(null)}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-200 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={solicitando || justificativa.trim().length < 15}
                className="flex items-center gap-2 rounded-xl bg-red-600 px-5 py-2 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer"
              >
                {solicitando && <Loader2 className="h-4 w-4 animate-spin" />}
                Registrar Justificativa e Liberar
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
export default ProntuarioPacientePage;
