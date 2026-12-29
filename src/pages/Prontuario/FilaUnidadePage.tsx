import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import {
  Activity,
  ClipboardList,
  FileText,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Stethoscope,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import { formatCPF } from '../../lib/utils';
import { listarPacientes } from '../../services/pacienteService';
import {
  abrirAtendimentoClinico,
  assumirAtendimentoClinico,
  cancelarAtendimentoClinico,
  listarFilaClinicaDia,
} from '../../services/prontuarioService';
import {
  isPerfilAssistencialFE,
  type AtendimentoClinico,
  type ClassificacaoRisco,
  type ContextoSigiloClinico,
  type Paciente,
  type StatusAtendimentoClinico,
} from '../../types';
import { TriagemModal } from './TriagemModal';

const STATUS_META: Record<StatusAtendimentoClinico, { label: string; badge: string }> = {
  AGUARDANDO_TRIAGEM: {
    label: 'Aguardando Triagem',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  EM_TRIAGEM: {
    label: 'Em Triagem',
    badge: 'bg-yellow-50 text-yellow-800 border-yellow-200',
  },
  AGUARDANDO_ATENDIMENTO: {
    label: 'Aguardando Consultório',
    badge: 'bg-blue-50 text-blue-800 border-blue-200',
  },
  EM_ATENDIMENTO: {
    label: 'Em Atendimento',
    badge: 'bg-cyan-50 text-cyan-800 border-cyan-200',
  },
  FINALIZADO: {
    label: 'Finalizado',
    badge: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  CANCELADO: {
    label: 'Cancelado',
    badge: 'bg-gray-100 text-gray-600 border-gray-200',
  },
};

const RISCO_META: Record<ClassificacaoRisco, { label: string; badge: string }> = {
  NAO_URGENTE: { label: 'Azul', badge: 'bg-blue-600 text-white' },
  POUCO_URGENTE: { label: 'Verde', badge: 'bg-emerald-600 text-white' },
  URGENTE: { label: 'Amarelo', badge: 'bg-amber-500 text-white' },
  MUITO_URGENTE: { label: 'Laranja', badge: 'bg-orange-600 text-white' },
  EMERGENCIA: { label: 'Vermelho', badge: 'bg-red-600 text-white' },
};

export function FilaUnidadePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const isAssistencial = isPerfilAssistencialFE(user?.perfil);
  const canTriagem =
    user?.perfil === 'ENFERMEIRO' || user?.perfil === 'TEC_ENFERMAGEM' || user?.perfil === 'MEDICO';

  const [statusFilter, setStatusFilter] = useState<string>('ABERTOS');
  const [searchTerm, setSearchTerm] = useState('');
  const [triagemTarget, setTriagemTarget] = useState<AtendimentoClinico | null>(null);
  const [showNovoModal, setShowNovoModal] = useState(false);
  const [novoModoDireto, setNovoModoDireto] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<AtendimentoClinico | null>(null);
  const [cancelMotivo, setCancelMotivo] = useState('');
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  // Estado modal abrir atendimento
  const [buscaPaciente, setBuscaPaciente] = useState('');
  const [pacienteSelecionado, setPacienteSelecionado] = useState<Paciente | null>(null);
  const [motivoVisita, setMotivoVisita] = useState('');
  const [pularTriagem, setPularTriagem] = useState(false);
  const [contextoSigilo, setContextoSigilo] = useState<ContextoSigiloClinico>(
    user?.perfil === 'PSICOLOGO' ? 'SAUDE_MENTAL' : 'AMBULATORIAL_GERAL'
  );
  const [criando, setCriando] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['prontuario-fila-dia', statusFilter],
    queryFn: () =>
      listarFilaClinicaDia({
        ...(statusFilter === 'ABERTOS' ? { apenasAbertos: true } : {}),
        ...(statusFilter !== 'TODOS' && statusFilter !== 'ABERTOS' ? { status: statusFilter } : {}),
      }),
    refetchInterval: 30000,
  });

  const { data: pacientesResp, isLoading: buscandoPacientes } = useQuery({
    queryKey: ['busca-paciente-fila', buscaPaciente],
    queryFn: () => listarPacientes({ busca: buscaPaciente, page: 1, limit: 8 }),
    enabled: showNovoModal && buscaPaciente.trim().length >= 2,
  });

  const pacientesEncontrados: Paciente[] = pacientesResp?.dados || [];
  const itens = (data?.itens || []).filter((atd) => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    const nome = (atd.paciente?.nomeSocial || atd.paciente?.nomeCompleto || '').toLowerCase();
    const pront = (atd.paciente?.prontuario || '').toLowerCase();
    const cpf = (atd.paciente?.cpf || '').toLowerCase();
    return nome.includes(q) || pront.includes(q) || cpf.includes(q);
  });

  const contadores = data?.contadores || {
    aguardandoTriagem: 0,
    aguardandoAtendimento: 0,
    emAtendimento: 0,
    finalizados: 0,
    cancelados: 0,
  };

  const abrirModalRecepcao = (direto: boolean) => {
    setNovoModoDireto(direto);
    setBuscaPaciente('');
    setPacienteSelecionado(null);
    setMotivoVisita('');
    setPularTriagem(false);
    setContextoSigilo(user?.perfil === 'PSICOLOGO' ? 'SAUDE_MENTAL' : 'AMBULATORIAL_GERAL');
    setShowNovoModal(true);
  };

  const handleCriarAtendimento = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pacienteSelecionado) {
      toast.error('Selecione um paciente para abrir o atendimento.');
      return;
    }
    try {
      setCriando(true);
      const criado = await abrirAtendimentoClinico({
        pacienteId: pacienteSelecionado.id,
        motivoVisita: motivoVisita.trim() || undefined,
        tipoEntrada: novoModoDireto ? 'ATENDIMENTO_DIRETO' : 'FILA_RECEPCAO',
        pularTriagem: !novoModoDireto && pularTriagem,
        contextoSigilo,
      });
      setShowNovoModal(false);
      toast.success(
        novoModoDireto
          ? 'Atendimento direto iniciado!'
          : 'Paciente adicionado à fila da unidade!'
      );
      if (novoModoDireto) {
        navigate(`/posto/atendimento/${criado.id}`);
      } else {
        refetch();
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Erro ao abrir atendimento.');
    } finally {
      setCriando(false);
    }
  };

  const handleAssumirAtendimento = async (atd: AtendimentoClinico) => {
    try {
      setActionLoadingId(atd.id);
      await assumirAtendimentoClinico(atd.id);
      navigate(`/posto/atendimento/${atd.id}`);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Erro ao assumir atendimento.');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleConfirmarCancelamento = async () => {
    if (!cancelTarget) return;
    if (cancelMotivo.trim().length < 3) {
      toast.error('Informe o motivo do cancelamento.');
      return;
    }
    try {
      setActionLoadingId(cancelTarget.id);
      await cancelarAtendimentoClinico(cancelTarget.id, cancelMotivo.trim());
      toast.success('Atendimento cancelado.');
      setCancelTarget(null);
      setCancelMotivo('');
      refetch();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Erro ao cancelar atendimento.');
    } finally {
      setActionLoadingId(null);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-gray-200 bg-white p-6 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight text-gray-900">
            <ClipboardList className="h-7 w-7 text-cyan-600" />
            Fila Clínica & Triagem
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            {isAssistencial
              ? 'Acompanhe acolhimento, classificação de risco e atendimentos da sua unidade com sigilo por perfil.'
              : 'Visão administrativa da recepção: abra atendimentos do dia e acompanhe o andamento sem acesso a dados clínicos.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => refetch()}
            className="flex items-center gap-1.5 rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100 cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" />
            Atualizar
          </button>
          <button
            onClick={() => abrirModalRecepcao(false)}
            className="flex items-center gap-2 rounded-xl bg-slate-800 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-slate-900 cursor-pointer"
          >
            <UserPlus className="h-4 w-4" />
            Abrir na Fila (Recepção)
          </button>
          {isAssistencial && (
            <button
              onClick={() => abrirModalRecepcao(true)}
              className="flex items-center gap-2 rounded-xl bg-cyan-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-cyan-700 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Atendimento Direto
            </button>
          )}
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
          <span className="text-xs font-semibold uppercase text-amber-800">Aguardando Triagem</span>
          <p className="mt-1 text-2xl font-extrabold text-amber-900">{contadores.aguardandoTriagem}</p>
        </div>
        <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4">
          <span className="text-xs font-semibold uppercase text-blue-800">Aguardando Consultório</span>
          <p className="mt-1 text-2xl font-extrabold text-blue-900">{contadores.aguardandoAtendimento}</p>
        </div>
        <div className="rounded-xl border border-cyan-200 bg-cyan-50/70 p-4">
          <span className="text-xs font-semibold uppercase text-cyan-800">Em Atendimento</span>
          <p className="mt-1 text-2xl font-extrabold text-cyan-900">{contadores.emAtendimento}</p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
          <span className="text-xs font-semibold uppercase text-emerald-800">Finalizados Hoje</span>
          <p className="mt-1 text-2xl font-extrabold text-emerald-900">{contadores.finalizados}</p>
        </div>
      </div>

      {/* Filtros */}
      <div className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filtrar por nome, CPF ou prontuário..."
            className="w-full rounded-lg border border-gray-200 py-2 pl-9 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 focus:outline-none focus:ring-2 focus:ring-cyan-500"
        >
          <option value="ABERTOS">Em Aberto</option>
          <option value="TODOS">Todos de Hoje</option>
          <option value="AGUARDANDO_TRIAGEM">Aguardando Triagem</option>
          <option value="AGUARDANDO_ATENDIMENTO">Aguardando Consultório</option>
          <option value="EM_ATENDIMENTO">Em Atendimento</option>
          <option value="FINALIZADO">Finalizados</option>
          <option value="CANCELADO">Cancelados</option>
        </select>
      </div>

      {/* Tabela da Fila */}
      {isLoading ? (
        <div className="flex items-center justify-center rounded-2xl border border-gray-200 bg-white p-12">
          <Loader2 className="h-6 w-6 animate-spin text-cyan-600" />
          <span className="ml-2 text-sm text-gray-500">Carregando fila clínica...</span>
        </div>
      ) : isError ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
          Erro ao carregar a fila da unidade. Verifique a conexão com o servidor.
        </div>
      ) : itens.length === 0 ? (
        <div className="rounded-2xl border border-gray-200 bg-white p-12 text-center">
          <ClipboardList className="mx-auto mb-3 h-10 w-10 text-gray-300" />
          <h3 className="text-base font-bold text-gray-800">Nenhum atendimento nesta visão</h3>
          <p className="mt-1 text-xs text-gray-500">
            Abra um novo atendimento pela recepção ou inicie um atendimento direto.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-gray-200 bg-gray-50 text-xs font-bold uppercase text-gray-500">
                <tr>
                  <th className="px-5 py-3.5">Paciente</th>
                  <th className="px-5 py-3.5">Risco</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Chegada</th>
                  <th className="px-5 py-3.5">
                    {isAssistencial ? 'Queixa / Motivo' : 'Motivo Administrativo'}
                  </th>
                  <th className="px-5 py-3.5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {itens.map((atd) => {
                  const st = STATUS_META[atd.status];
                  const riscoKey = atd.triagem?.classificacaoRisco || atd.classificacaoRisco;
                  const risco = riscoKey ? RISCO_META[riscoKey] : null;
                  const emAndamento =
                    atd.status === 'AGUARDANDO_TRIAGEM' ||
                    atd.status === 'EM_TRIAGEM' ||
                    atd.status === 'AGUARDANDO_ATENDIMENTO' ||
                    atd.status === 'EM_ATENDIMENTO';

                  return (
                    <tr key={atd.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-4">
                        <p className="font-bold text-gray-900">
                          {atd.paciente?.nomeSocial || atd.paciente?.nomeCompleto}
                        </p>
                        <p className="font-mono text-[11px] text-gray-500">
                          {atd.paciente?.prontuario}
                          {atd.paciente?.cpf ? ` • ${formatCPF(atd.paciente.cpf)}` : ''}
                        </p>
                      </td>
                      <td className="px-5 py-4">
                        {risco ? (
                          <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${risco.badge}`}>
                            {risco.label}
                          </span>
                        ) : (
                          <span className="text-xs text-gray-400">—</span>
                        )}
                      </td>
                      <td className="px-5 py-4">
                        <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${st.badge}`}>
                          {st.label}
                        </span>
                        {atd.sigiloRestrito && (
                          <span className="ml-1.5 inline-flex rounded bg-purple-100 px-1.5 py-0.5 text-[10px] font-bold text-purple-800">
                            Sigiloso
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-4 font-mono text-xs text-gray-600">
                        {new Date(atd.abertoEm).toLocaleTimeString('pt-BR', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="max-w-xs truncate px-5 py-4 text-xs text-gray-700">
                        {atd.sigiloRestrito
                          ? 'Restrito à categoria profissional'
                          : isAssistencial
                            ? atd.triagem?.queixaPrincipal || atd.motivoVisita || '—'
                            : atd.motivoVisita || '—'}
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => navigate(`/posto/prontuario/${atd.pacienteId}`)}
                            className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-100 cursor-pointer"
                            title="Abrir prontuário único"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            Prontuário
                          </button>

                          {canTriagem &&
                            (atd.status === 'AGUARDANDO_TRIAGEM' || atd.status === 'EM_TRIAGEM') && (
                              <button
                                onClick={() => setTriagemTarget(atd)}
                                className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-amber-600 cursor-pointer"
                              >
                                <Activity className="h-3.5 w-3.5" />
                                Triagem
                              </button>
                            )}

                          {isAssistencial && !atd.sigiloRestrito && atd.status !== 'CANCELADO' && (
                            <button
                              disabled={actionLoadingId === atd.id}
                              onClick={() =>
                                atd.status === 'AGUARDANDO_ATENDIMENTO' || atd.status === 'AGUARDANDO_TRIAGEM'
                                  ? handleAssumirAtendimento(atd)
                                  : navigate(`/posto/atendimento/${atd.id}`)
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-cyan-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-cyan-700 disabled:opacity-50 cursor-pointer"
                            >
                              <Stethoscope className="h-3.5 w-3.5" />
                              {atd.status === 'FINALIZADO' ? 'Ver Registro' : 'Atender'}
                            </button>
                          )}

                          {emAndamento && (
                            <button
                              onClick={() => {
                                setCancelTarget(atd);
                                setCancelMotivo('');
                              }}
                              className="rounded-lg p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                              title="Cancelar atendimento"
                            >
                              <XCircle className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Abrir Atendimento / Atendimento Direto */}
      {showNovoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <form
            onSubmit={handleCriarAtendimento}
            className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4">
              <h2 className="text-lg font-bold text-gray-900">
                {novoModoDireto ? 'Iniciar Atendimento Direto' : 'Abrir Atendimento na Fila'}
              </h2>
              <button
                type="button"
                onClick={() => setShowNovoModal(false)}
                className="rounded-lg p-1 text-gray-500 hover:bg-gray-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-4 p-6">
              <div>
                <label className="text-xs font-bold uppercase text-gray-600">Buscar Paciente *</label>
                <input
                  type="text"
                  value={buscaPaciente}
                  onChange={(e) => {
                    setBuscaPaciente(e.target.value);
                    setPacienteSelecionado(null);
                  }}
                  placeholder="Digite nome, CPF ou Cartão SUS (mín. 2 letras)"
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-cyan-500"
                />
                {buscandoPacientes && (
                  <p className="mt-1 text-xs text-gray-500">Buscando pacientes...</p>
                )}
                {!pacienteSelecionado && pacientesEncontrados.length > 0 && (
                  <ul className="mt-2 max-h-44 overflow-y-auto divide-y divide-gray-100 rounded-lg border border-gray-200 bg-white">
                    {pacientesEncontrados.map((pac) => (
                      <li key={pac.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setPacienteSelecionado(pac);
                            setBuscaPaciente(`${pac.nomeCompleto} (${pac.prontuario})`);
                          }}
                          className="w-full px-3 py-2 text-left text-xs hover:bg-cyan-50 cursor-pointer"
                        >
                          <p className="font-bold text-gray-900">{pac.nomeCompleto}</p>
                          <p className="font-mono text-gray-500">
                            {pac.prontuario} {pac.cpf ? `• CPF ${formatCPF(pac.cpf)}` : ''}
                          </p>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <label className="text-xs font-bold uppercase text-gray-600">
                  {novoModoDireto ? 'Motivo / Descrição breve' : 'Motivo administrativo da vinda'}
                </label>
                <input
                  type="text"
                  value={motivoVisita}
                  onChange={(e) => setMotivoVisita(e.target.value)}
                  placeholder="Ex.: Consulta agendada, demanda espontânea, renovação de receita"
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-cyan-500"
                />
              </div>

              {novoModoDireto ? (
                <div>
                  <label className="text-xs font-bold uppercase text-gray-600">Contexto de Sigilo</label>
                  <select
                    value={contextoSigilo}
                    onChange={(e) => setContextoSigilo(e.target.value as ContextoSigiloClinico)}
                    className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:ring-2 focus:ring-cyan-500"
                  >
                    <option value="AMBULATORIAL_GERAL">
                      {user?.perfil === 'PSICOLOGO'
                        ? 'Ambulatorial (Restrito à Psicologia)'
                        : 'Ambulatorial Geral (compartilhado entre equipe assistencial)'}
                    </option>
                    <option value="SAUDE_MENTAL">Saúde Mental (Restrito à Categoria)</option>
                    <option value="UTI_INTERNACAO">UTI / Internação (Restrito à Categoria)</option>
                    <option value="SIGILO_MANUAL">Sigilo Manual (Restrito à Categoria)</option>
                  </select>
                </div>
              ) : (
                <label className="flex items-center gap-2 text-xs text-gray-700">
                  <input
                    type="checkbox"
                    checked={pularTriagem}
                    onChange={(e) => setPularTriagem(e.target.checked)}
                    className="rounded border-gray-300"
                  />
                  Enviar direto para fila do consultório (pular triagem)
                </label>
              )}
            </div>
            <div className="flex justify-end gap-2 border-t border-gray-200 bg-gray-50 px-6 py-4">
              <button
                type="button"
                onClick={() => setShowNovoModal(false)}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-200 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={criando || !pacienteSelecionado}
                className="flex items-center gap-2 rounded-xl bg-cyan-600 px-5 py-2 text-xs font-bold text-white hover:bg-cyan-700 disabled:opacity-50 cursor-pointer"
              >
                {criando && <Loader2 className="h-4 w-4 animate-spin" />}
                {novoModoDireto ? 'Iniciar Agora' : 'Colocar na Fila'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Cancelamento */}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-gray-900">Cancelar Atendimento</h3>
            <p className="text-xs text-gray-600">
              Paciente: <strong>{cancelTarget.paciente?.nomeCompleto}</strong>
            </p>
            <textarea
              rows={3}
              value={cancelMotivo}
              onChange={(e) => setCancelMotivo(e.target.value)}
              placeholder="Informe o motivo do cancelamento..."
              className="w-full rounded-xl border border-gray-300 p-3 text-sm focus:ring-2 focus:ring-red-400"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setCancelTarget(null)}
                className="rounded-lg px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-100 cursor-pointer"
              >
                Voltar
              </button>
              <button
                onClick={handleConfirmarCancelamento}
                disabled={actionLoadingId === cancelTarget.id}
                className="rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer"
              >
                Confirmar Cancelamento
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Triagem */}
      {triagemTarget && (
        <TriagemModal
          atendimento={triagemTarget}
          onClose={() => setTriagemTarget(null)}
          onSaved={() => {
            setTriagemTarget(null);
            refetch();
          }}
        />
      )}
    </div>
  );
}
export default FilaUnidadePage;
