import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Baby,
  CheckCircle2,
  Clock,
  FilePlus2,
  FileText,
  Loader2,
  Lock,
  Paperclip,
  Pill,
  Plus,
  Printer,
  Save,
  Send,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';

function normalizarAlergia(txt: string): string {
  return txt
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function detectarConflitosAlergia(
  alergiasTexto: string | null | undefined,
  alergiasNegadas: boolean | undefined,
  medNome: string
): string[] {
  if (alergiasNegadas || !alergiasTexto?.trim() || !medNome.trim()) return [];
  const alvo = normalizarAlergia(medNome);
  const ignorados = new Set(['nega', 'negar', 'nenhum', 'nenhuma', 'nada', 'sem', 'nao', 'desconhece']);
  const tokens = alergiasTexto
    .split(/[,;\n/+]+|\s+e\s+/i)
    .map((t) => t.trim())
    .filter(Boolean);
  const matches: string[] = [];
  for (const bruto of tokens) {
    const norm = normalizarAlergia(bruto).replace(/^(alergia\s+a|alergico\s+a)\s+/i, '').trim();
    if (norm.length < 4 || ignorados.has(norm)) continue;
    if (alvo.includes(norm)) matches.push(bruto);
  }
  return [...new Set(matches)];
}
import { useAuth } from '../../context/AuthContext';
import { formatCPF } from '../../lib/utils';
import {
  abrirAnexoAutenticado,
  adicionarAdendoProntuario,
  buscarCid10Prontuario,
  buscarMedicamentosProntuario,
  encaminharParaRegulacao,
  finalizarAtendimentoClinico,
  obterAtendimentoClinico,
  salvarEvolucaoClinica,
  uploadAnexoProntuario,
} from '../../services/prontuarioService';
import type {
  AtestadoClinico,
  Cid10CatalogoItem,
  ContextoSigiloClinico,
  MedicamentoCatalogoItem,
  PrescricaoItem,
  TipoAtestadoClinico,
} from '../../types';
import { DocumentosClinicosPrint } from './DocumentosClinicosPrint';

type Aba = 'evolucao' | 'prescricao' | 'atestado' | 'anexos' | 'regulacao';

export function ConsultorioAtendimentoPage() {
  const { atendimentoId = '' } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [aba, setAba] = useState<Aba>('evolucao');
  const [subjetivo, setSubjetivo] = useState('');
  const [objetivo, setObjetivo] = useState('');
  const [avaliacao, setAvaliacao] = useState('');
  const [plano, setPlano] = useState('');
  const [evolucaoLivre, setEvolucaoLivre] = useState('');
  const [cid10Codigo, setCid10Codigo] = useState('');
  const [cid10Descricao, setCid10Descricao] = useState('');
  const [ciap2Codigo, setCiap2Codigo] = useState('');
  const [condutaDesfecho, setCondutaDesfecho] = useState('Alta ambulatorial');
  const [contextoSigilo, setContextoSigilo] = useState<ContextoSigiloClinico>('AMBULATORIAL_GERAL');
  const [prescricaoItens, setPrescricaoItens] = useState<PrescricaoItem[]>([]);
  const [atestados, setAtestados] = useState<AtestadoClinico[]>([]);

  // Busca CID e Medicamentos
  const [cidBusca, setCidBusca] = useState('');
  const [cidResultados, setCidResultados] = useState<Cid10CatalogoItem[]>([]);
  const [medBusca, setMedBusca] = useState('');
  const [medResultados, setMedResultados] = useState<MedicamentoCatalogoItem[]>([]);

  // Novo item de prescrição
  const [medNome, setMedNome] = useState('');
  const [medCatmat, setMedCatmat] = useState<string | null>(null);
  const [medConc, setMedConc] = useState('');
  const [medForma, setMedForma] = useState('');
  const [medPosologia, setMedPosologia] = useState('');
  const [medVia, setMedVia] = useState('Oral');
  const [medDuracao, setMedDuracao] = useState('');
  const [medQtd, setMedQtd] = useState('');
  const [medContinuo, setMedContinuo] = useState(false);
  const [medDisponivel, setMedDisponivel] = useState<boolean | null>(null);
  const [alergiaCiente, setAlergiaCiente] = useState(false);
  const [alergiaJustificativa, setAlergiaJustificativa] = useState('');

  // Novo atestado
  const [atTipo, setAtTipo] = useState<TipoAtestadoClinico>('ATESTADO_MEDICO');
  const [atDias, setAtDias] = useState('1');
  const [atDataInicio, setAtDataInicio] = useState(() => new Date().toISOString().slice(0, 10));
  const [atIncluirCid, setAtIncluirCid] = useState(false);
  const [atTexto, setAtTexto] = useState('');

  // Adendo
  const [novoAdendo, setNovoAdendo] = useState('');
  const [salvandoAdendo, setSalvandoAdendo] = useState(false);

  // Encaminhamento Regulação
  const [regProcedimento, setRegProcedimento] = useState('');
  const [regObs, setRegObs] = useState('');
  const [regTipo, setRegTipo] = useState<'SUS' | 'PARCERIA'>('SUS');
  const [enviandoReg, setEnviandoReg] = useState(false);

  // Anexo
  const [anexoFile, setAnexoFile] = useState<File | null>(null);
  const [anexoDesc, setAnexoDesc] = useState('');
  const [enviandoAnexo, setEnviandoAnexo] = useState(false);

  // Impressão & Ações
  const [saving, setSaving] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const [printMode, setPrintMode] = useState<{ tipo: 'receita' | 'atestado'; atestado?: AtestadoClinico } | null>(null);

  const hydratedIdRef = useRef<string | null>(null);

  const { data: atd, isLoading, isError, refetch } = useQuery({
    queryKey: ['atendimento-clinico', atendimentoId],
    queryFn: () => obterAtendimentoClinico(atendimentoId),
    enabled: Boolean(atendimentoId),
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (!atd) return;
    if (hydratedIdRef.current === atd.id) return;
    hydratedIdRef.current = atd.id;
    setSubjetivo(atd.subjetivo || '');
    setObjetivo(atd.objetivo || '');
    setAvaliacao(atd.avaliacao || '');
    setPlano(atd.plano || '');
    setEvolucaoLivre(atd.evolucaoLivre || '');
    setCid10Codigo(atd.cid10Codigo || '');
    setCid10Descricao(atd.cid10Descricao || '');
    setCiap2Codigo(atd.ciap2Codigo || '');
    setCondutaDesfecho(atd.condutaDesfecho || 'Alta ambulatorial');
    setContextoSigilo(atd.contextoSigilo || 'AMBULATORIAL_GERAL');
    setPrescricaoItens(atd.prescricaoItens || []);
    setAtestados(atd.atestados || []);
  }, [atd]);

  useEffect(() => {
    const t = setTimeout(async () => {
      if (cidBusca.trim().length >= 2) {
        const res = await buscarCid10Prontuario(cidBusca);
        setCidResultados(res);
      } else {
        setCidResultados([]);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [cidBusca]);

  useEffect(() => {
    const t = setTimeout(async () => {
      if (medBusca.trim().length >= 2) {
        const res = await buscarMedicamentosProntuario(medBusca);
        setMedResultados(res);
      } else {
        setMedResultados([]);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [medBusca]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-gray-200 bg-white p-16">
        <Loader2 className="h-6 w-6 animate-spin text-cyan-600" />
        <span className="ml-2 text-sm text-gray-500">Carregando atendimento...</span>
      </div>
    );
  }

  if (isError || !atd) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
        Erro ao carregar atendimento clínico.
      </div>
    );
  }

  if (atd.restritoAdministrativo || atd.sigiloRestrito) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-purple-200 bg-purple-50 p-8 text-center space-y-4">
        <Lock className="mx-auto h-10 w-10 text-purple-700" />
        <h2 className="text-lg font-bold text-purple-950">Registro Protegido por Sigilo</h2>
        <p className="text-sm text-purple-900">
          {atd.mensagemSigilo ||
            'Seu perfil não possui autorização para visualizar o conteúdo clínico deste atendimento.'}
        </p>
        <button
          onClick={() => navigate(`/posto/prontuario/${atd.pacienteId}`)}
          className="rounded-xl bg-purple-700 px-5 py-2.5 text-xs font-bold text-white hover:bg-purple-800 cursor-pointer"
        >
          Ir para o Prontuário do Paciente
        </button>
      </div>
    );
  }

  const isFinalizado = atd.status === 'FINALIZADO';
  const isCancelado = atd.status === 'CANCELADO';
  const isOutroProfissional = Boolean(
    atd.status === 'EM_ATENDIMENTO' && atd.profissionalId && atd.profissionalId !== user?.id
  );
  const readOnly = isFinalizado || isCancelado || isOutroProfissional;
  const conflitosAlergiaAtuais = detectarConflitosAlergia(
    atd.paciente?.alergias,
    atd.paciente?.alergiasNegadas,
    medNome
  );
  const sigiloAutomatico =
    user?.perfil === 'PSICOLOGO' ||
    contextoSigilo === 'SAUDE_MENTAL' ||
    contextoSigilo === 'UTI_INTERNACAO' ||
    contextoSigilo === 'SIGILO_MANUAL';

  const buildPayload = () => ({
    subjetivo,
    objetivo,
    avaliacao,
    plano,
    evolucaoLivre,
    cid10Codigo: cid10Codigo || null,
    cid10Descricao: cid10Descricao || null,
    ciap2Codigo: ciap2Codigo || null,
    condutaDesfecho,
    contextoSigilo,
    prescricaoItens,
    atestados: atestados.map((a) => ({
      tipo: a.tipo,
      diasAfastamento: a.diasAfastamento ?? null,
      dataInicio: a.dataInicio.slice(0, 10),
      incluirCid: Boolean(a.incluirCid),
      cid10Codigo: a.incluirCid ? a.cid10Codigo || cid10Codigo || null : null,
      texto: a.texto,
    })),
  });

  const handleSalvarRascunho = async () => {
    try {
      setSaving(true);
      await salvarEvolucaoClinica(atd.id, buildPayload());
      toast.success('Rascunho salvo com sucesso.');
      hydratedIdRef.current = null;
      refetch();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Erro ao salvar rascunho.');
    } finally {
      setSaving(false);
    }
  };

  const handleFinalizar = async () => {
    try {
      setFinalizing(true);
      await salvarEvolucaoClinica(atd.id, buildPayload());
      await finalizarAtendimentoClinico(atd.id);
      toast.success('Atendimento finalizado e travado (imutável CFM/LGPD).');
      hydratedIdRef.current = null;
      refetch();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Erro ao finalizar atendimento.');
    } finally {
      setFinalizing(false);
    }
  };

  const handleAdicionarMedicamento = () => {
    if (!medNome.trim() || !medPosologia.trim()) {
      toast.error('Informe ao menos o medicamento e a posologia.');
      return;
    }
    if (conflitosAlergiaAtuais.length > 0) {
      if (!alergiaCiente || alergiaJustificativa.trim().length < 10) {
        toast.error(
          `ALERTA DE ALERGIA (${conflitosAlergiaAtuais.join(', ')}): confirme ciência e justifique clinicamente (mín. 10 caracteres).`
        );
        return;
      }
    }
    setPrescricaoItens((prev) => [
      ...prev,
      {
        catmatCodigo: medCatmat,
        medicamentoNome: medNome.trim(),
        concentracao: medConc.trim() || null,
        formaFarmaceutica: medForma.trim() || null,
        posologia: medPosologia.trim(),
        viaAdministracao: medVia.trim() || null,
        duracaoDias: medDuracao ? Number(medDuracao) : null,
        quantidade: medQtd.trim() || null,
        usoContinuo: medContinuo,
        disponivelRedeMomento: medDisponivel,
        alertaAlergiaConfirmado: conflitosAlergiaAtuais.length > 0 ? true : false,
        justificativaAlergia:
          conflitosAlergiaAtuais.length > 0 ? alergiaJustificativa.trim() : null,
      },
    ]);
    setMedBusca('');
    setMedResultados([]);
    setMedNome('');
    setMedCatmat(null);
    setMedConc('');
    setMedForma('');
    setMedPosologia('');
    setMedDuracao('');
    setMedQtd('');
    setMedContinuo(false);
    setMedDisponivel(null);
    setAlergiaCiente(false);
    setAlergiaJustificativa('');
  };

  const handleAdicionarAtestado = () => {
    const textoPadrao =
      atTexto.trim() ||
      (atTipo === 'DECLARACAO_COMPARECIMENTO'
        ? `Declaro que ${atd.paciente?.nomeCompleto} compareceu a esta unidade de saúde na data de hoje para atendimento.`
        : `Atesto, para os devidos fins, que ${atd.paciente?.nomeCompleto} esteve sob meus cuidados profissionais necessitando de ${atDias || 0} dia(s) de afastamento de suas atividades.`);
    setAtestados((prev) => [
      ...prev,
      {
        tipo: atTipo,
        diasAfastamento: atTipo === 'ATESTADO_MEDICO' && atDias ? Number(atDias) : null,
        dataInicio: atDataInicio,
        incluirCid: atIncluirCid,
        cid10Codigo: atIncluirCid ? cid10Codigo || null : null,
        texto: textoPadrao,
      },
    ]);
    setAtTexto('');
  };

  const handleEnviarAdendo = async () => {
    if (novoAdendo.trim().length < 5) {
      toast.error('O adendo precisa ter ao menos 5 caracteres.');
      return;
    }
    try {
      setSalvandoAdendo(true);
      await adicionarAdendoProntuario(atd.id, novoAdendo.trim());
      toast.success('Adendo registrado de forma permanente.');
      setNovoAdendo('');
      refetch();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Erro ao adicionar adendo.');
    } finally {
      setSalvandoAdendo(false);
    }
  };

  const handleEncaminharRegulacao = async (e: React.FormEvent) => {
    e.preventDefault();
    if (regProcedimento.trim().length < 3) {
      toast.error('Informe o procedimento ou especialidade solicitada.');
      return;
    }
    try {
      setEnviandoReg(true);
      await encaminharParaRegulacao(atd.id, {
        procedimentoSolicitado: regProcedimento.trim(),
        observacaoClinica: regObs.trim() || avaliacao || undefined,
        tipoAtendimento: regTipo,
      });
      toast.success('Encaminhamento enviado para a Fila de Regulação Municipal!');
      setRegProcedimento('');
      setRegObs('');
      refetch();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Erro ao encaminhar para a regulação.');
    } finally {
      setEnviandoReg(false);
    }
  };

  const handleUploadAnexo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!anexoFile) {
      toast.error('Selecione um arquivo PDF, PNG ou JPEG.');
      return;
    }
    try {
      setEnviandoAnexo(true);
      await uploadAnexoProntuario(atd.id, anexoFile, anexoDesc.trim() || undefined);
      toast.success('Anexo clínico enviado com controle de sigilo.');
      setAnexoFile(null);
      setAnexoDesc('');
      refetch();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || 'Erro ao enviar anexo.');
    } finally {
      setEnviandoAnexo(false);
    }
  };

  return (
    <div className="space-y-5 pb-12">
      {/* Barra superior */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200 bg-white px-5 py-4 shadow-xs">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/posto/fila-clinica')}
            className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 cursor-pointer"
            title="Voltar para a fila"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-extrabold text-gray-900">
                {atd.paciente?.nomeSocial || atd.paciente?.nomeCompleto}
              </h1>
              <span className="rounded bg-gray-100 px-2 py-0.5 font-mono text-xs font-bold text-gray-700">
                {atd.paciente?.prontuario}
              </span>
              {isFinalizado && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                  <Lock className="h-3 w-3" />
                  Finalizado (Imutável)
                </span>
              )}
              {isFinalizado && atd.hashIntegridade && (
                <span
                  className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600"
                  title={`Hash SHA-256 completo: ${atd.hashIntegridade}`}
                >
                  SHA-256: {atd.hashIntegridade.slice(0, 12)}…
                </span>
              )}
              {sigiloAutomatico && (
                <span className="inline-flex items-center gap-1 rounded-full bg-purple-100 px-2.5 py-0.5 text-xs font-bold text-purple-900">
                  <ShieldAlert className="h-3 w-3" />
                  Restrito à Categoria
                </span>
              )}
            </div>
            <p className="text-xs text-gray-500">
              {atd.paciente?.cpf ? `CPF ${formatCPF(atd.paciente.cpf)} • ` : ''}
              {atd.unidade?.nome || 'Unidade'} • Status: <strong>{atd.status}</strong>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => navigate(`/posto/prontuario/${atd.pacienteId}`)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100 cursor-pointer"
          >
            <FileText className="h-4 w-4" />
            Timeline Completa
          </button>
          {prescricaoItens.length > 0 && (
            <button
              onClick={() => setPrintMode({ tipo: 'receita' })}
              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-bold text-blue-800 hover:bg-blue-100 cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              Imprimir Receita
            </button>
          )}
          {!readOnly && (
            <>
              <button
                onClick={handleSalvarRascunho}
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-4 py-2 text-xs font-bold text-white hover:bg-slate-900 disabled:opacity-50 cursor-pointer"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Salvar Rascunho
              </button>
              <button
                onClick={handleFinalizar}
                disabled={finalizing}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
              >
                {finalizing ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                Finalizar Atendimento
              </button>
            </>
          )}
        </div>
      </div>

      {atd.acessoViaEmergencia && (
        <div className="flex items-center gap-2 rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-900">
          <ShieldAlert className="h-4 w-4 text-red-600" />
          Visualização liberada por Acesso Emergencial Justificado (auditado conforme LGPD).
        </div>
      )}

      {isOutroProfissional && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-950">
          <Lock className="h-4 w-4 text-amber-600" />
          Atendimento em andamento com <strong>{atd.profissional?.nome || 'outro profissional'}</strong>. Exibido em modo somente leitura para proteger a autoria do rascunho.
        </div>
      )}

      {atd.alertaRetorno72h?.ativo && (
        <div className="flex items-center gap-2 rounded-xl border border-orange-300 bg-orange-50 px-4 py-2.5 text-xs font-semibold text-orange-950">
          <Clock className="h-4 w-4 text-orange-600" />
          Alerta clínico: paciente teve atendimento finalizado na rede há menos de 72 horas
          {atd.alertaRetorno72h.ultimoAtendimentoEm
            ? ` (${new Date(atd.alertaRetorno72h.ultimoAtendimentoEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })})`
            : ''}
          .
        </div>
      )}

      {/* Layout 2 colunas */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Esquerda: Folha de Rosto + Triagem */}
        <div className="space-y-4 lg:col-span-4">
          {atd.paciente?.alergias ? (
            <div className="rounded-2xl border border-red-300 bg-red-50 p-4 text-red-900">
              <div className="flex items-center gap-2 font-bold text-sm">
                <AlertTriangle className="h-4 w-4 text-red-600" />
                Alergias Registradas
              </div>
              <p className="mt-1 text-xs">{atd.paciente.alergias}</p>
            </div>
          ) : atd.paciente?.alergiasNegadas ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-emerald-900 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              Nega alergias conhecidas
            </div>
          ) : (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5 text-amber-900 text-xs font-semibold flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              Alergias ainda não investigadas
            </div>
          )}

          {(atd.paciente?.gestante || atd.paciente?.condicoesCronicas || atd.paciente?.medicamentosUsoContinuo) && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-2.5 text-xs">
              <h3 className="font-bold uppercase tracking-wider text-[11px] text-slate-500">Folha de Rosto</h3>
              {atd.paciente?.gestante && (
                <p className="inline-flex items-center gap-1.5 rounded-full border border-pink-300 bg-pink-50 px-2.5 py-1 font-bold text-pink-900">
                  <Baby className="h-3.5 w-3.5 text-pink-600" />
                  Gestante
                </p>
              )}
              {atd.paciente?.condicoesCronicas && (
                <div>
                  <span className="font-semibold text-gray-500">Condições Crônicas:</span>
                  <p className="text-gray-800">{atd.paciente.condicoesCronicas}</p>
                </div>
              )}
              {atd.paciente?.medicamentosUsoContinuo && (
                <div>
                  <span className="font-semibold text-gray-500">Uso Contínuo:</span>
                  <p className="text-gray-800">{atd.paciente.medicamentosUsoContinuo}</p>
                </div>
              )}
            </div>
          )}

          <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-xs space-y-3">
            <h2 className="flex items-center gap-2 text-sm font-bold text-gray-900">
              <Activity className="h-4 w-4 text-cyan-600" />
              Sinais Vitais (Triagem)
            </h2>
            {atd.triagem ? (
              <div className="space-y-3 text-xs">
                <p className="rounded-lg bg-amber-50 p-2.5 font-semibold text-amber-900">
                  Classificação: {atd.triagem.classificacaoRisco}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg bg-gray-50 p-2">
                    <span className="text-gray-500">PA</span>
                    <p className="font-mono font-bold text-gray-900">
                      {atd.triagem.pressaoSistolica
                        ? `${atd.triagem.pressaoSistolica}/${atd.triagem.pressaoDiastolica}`
                        : '—'}
                    </p>
                  </div>
                  <div className="rounded-lg bg-gray-50 p-2">
                    <span className="text-gray-500">FC / FR</span>
                    <p className="font-mono font-bold text-gray-900">
                      {atd.triagem.freqCardiaca || '—'} / {atd.triagem.freqRespiratoria || '—'}
                    </p>
                  </div>
                  <div className="rounded-lg bg-gray-50 p-2">
                    <span className="text-gray-500">Temp / SpO₂</span>
                    <p className="font-mono font-bold text-gray-900">
                      {atd.triagem.temperatura ? `${atd.triagem.temperatura}°C` : '—'} •{' '}
                      {atd.triagem.saturacaoO2 ? `${atd.triagem.saturacaoO2}%` : '—'}
                    </p>
                  </div>
                  <div className="rounded-lg bg-gray-50 p-2">
                    <span className="text-gray-500">Peso / Alt</span>
                    <p className="font-mono font-bold text-gray-900">
                      {atd.triagem.pesoKg || '—'}kg / {atd.triagem.alturaCm || '—'}cm
                    </p>
                  </div>
                  {(atd.triagem.glicemiaCapilar !== null && atd.triagem.glicemiaCapilar !== undefined) && (
                    <div className="rounded-lg bg-gray-50 p-2">
                      <span className="text-gray-500">Glicemia</span>
                      <p className="font-mono font-bold text-gray-900">
                        {atd.triagem.glicemiaCapilar} mg/dL
                        {atd.triagem.glicemiaCondicao ? ` (${atd.triagem.glicemiaCondicao.replace('_', ' ')})` : ''}
                      </p>
                    </div>
                  )}
                  {(atd.triagem.escalaDor !== null && atd.triagem.escalaDor !== undefined) && (
                    <div className="rounded-lg bg-orange-50 p-2">
                      <span className="text-orange-700">Escala de Dor</span>
                      <p className="font-mono font-bold text-orange-900">{atd.triagem.escalaDor} / 10</p>
                    </div>
                  )}
                </div>
                <div>
                  <span className="font-semibold text-gray-500">Queixa Principal:</span>
                  <p className="mt-0.5 text-gray-800">{atd.triagem.queixaPrincipal}</p>
                </div>
                {atd.triagem.observacao && (
                  <div>
                    <span className="font-semibold text-gray-500">Obs. Enfermagem:</span>
                    <p className="mt-0.5 text-gray-700">{atd.triagem.observacao}</p>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-gray-500">Nenhuma triagem registrada para este atendimento.</p>
            )}
          </div>

          {/* Adendos (quando finalizado) */}
          {isFinalizado && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-5 space-y-3">
              <h3 className="text-sm font-bold text-amber-950">
                Adendos / Retificações ({atd.adendos?.length || 0})
              </h3>
              {atd.adendos && atd.adendos.length > 0 && (
                <div className="space-y-2">
                  {atd.adendos.map((ad) => (
                    <div key={ad.id} className="rounded-lg border border-amber-200 bg-white p-3 text-xs">
                      <p className="whitespace-pre-line text-gray-800">{ad.texto}</p>
                      <p className="mt-1 text-[10px] text-gray-500">
                        {ad.autor.nome} ({ad.categoriaAutor}) •{' '}
                        {new Date(ad.criadoEm).toLocaleString('pt-BR')}
                      </p>
                    </div>
                  ))}
                </div>
              )}
              <textarea
                rows={3}
                value={novoAdendo}
                onChange={(e) => setNovoAdendo(e.target.value)}
                placeholder="Registrar adendo ou retificação sem alterar o registro original..."
                className="w-full rounded-xl border border-amber-300 bg-white p-2.5 text-xs focus:ring-2 focus:ring-amber-400"
              />
              <button
                onClick={handleEnviarAdendo}
                disabled={salvandoAdendo}
                className="w-full rounded-xl bg-amber-600 py-2 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-50 cursor-pointer"
              >
                {salvandoAdendo ? 'Salvando...' : 'Adicionar Adendo Permanente'}
              </button>
            </div>
          )}
        </div>

        {/* Direita: Abas clínicas */}
        <div className="space-y-4 lg:col-span-8">
          <div className="flex flex-wrap gap-1.5 rounded-xl border border-gray-200 bg-white p-1.5 shadow-xs">
            {[
              { id: 'evolucao', label: 'Evolução (SOAP) & CID', icon: FileText },
              { id: 'prescricao', label: `Prescrição (${prescricaoItens.length})`, icon: Pill },
              { id: 'atestado', label: `Atestados (${atestados.length})`, icon: FilePlus2 },
              { id: 'anexos', label: `Anexos (${atd.anexos?.length || 0})`, icon: Paperclip },
              { id: 'regulacao', label: `Regulação (${atd.fichasRegulacao?.length || 0})`, icon: Send },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = aba === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setAba(tab.id as Aba)}
                  className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-all cursor-pointer ${
                    active ? 'bg-cyan-600 text-white shadow-xs' : 'text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-xs">
            {aba === 'evolucao' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-bold uppercase text-gray-600">
                      Contexto de Sigilo do Registro
                    </label>
                    <select
                      disabled={readOnly}
                      value={contextoSigilo}
                      onChange={(e) => setContextoSigilo(e.target.value as ContextoSigiloClinico)}
                      className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm disabled:bg-gray-100"
                    >
                      <option value="AMBULATORIAL_GERAL">
                        {user?.perfil === 'PSICOLOGO'
                          ? 'Ambulatorial (Restrito à Psicologia)'
                          : 'Ambulatorial Geral (Compartilhado)'}
                      </option>
                      <option value="SAUDE_MENTAL">Saúde Mental (Restrito à Categoria)</option>
                      <option value="UTI_INTERNACAO">UTI / Internação (Restrito à Categoria)</option>
                      <option value="SIGILO_MANUAL">Sigilo Manual (Restrito à Categoria)</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-bold uppercase text-gray-600">Desfecho / Conduta</label>
                    <input
                      type="text"
                      disabled={readOnly}
                      value={condutaDesfecho}
                      onChange={(e) => setCondutaDesfecho(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm disabled:bg-gray-100"
                    />
                  </div>
                </div>

                {/* CID-10 & CIAP-2 */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="relative">
                    <label className="text-xs font-bold uppercase text-gray-600">CID-10 Principal</label>
                    <input
                      type="text"
                      disabled={readOnly}
                      value={cid10Codigo ? `${cid10Codigo}${cid10Descricao ? ` — ${cid10Descricao}` : ''}` : cidBusca}
                      onChange={(e) => {
                        setCid10Codigo('');
                        setCid10Descricao('');
                        setCidBusca(e.target.value);
                      }}
                      placeholder="Buscar CID-10 (ex.: J06, hipertensão, F41)..."
                      className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm disabled:bg-gray-100"
                    />
                    {cidResultados.length > 0 && !readOnly && (
                      <ul className="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white shadow-lg">
                        {cidResultados.map((c) => (
                          <li key={c.codigo}>
                            <button
                              type="button"
                              onClick={() => {
                                setCid10Codigo(c.codigo);
                                setCid10Descricao(c.descricao);
                                setCidBusca('');
                                setCidResultados([]);
                              }}
                              className="w-full px-3 py-2 text-left text-xs hover:bg-cyan-50 cursor-pointer"
                            >
                              <span className="font-mono font-bold text-cyan-800">{c.codigo}</span> —{' '}
                              {c.descricao}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div>
                    <label className="text-xs font-bold uppercase text-gray-600">CIAP-2 (opcional)</label>
                    <input
                      type="text"
                      disabled={readOnly}
                      value={ciap2Codigo}
                      onChange={(e) => setCiap2Codigo(e.target.value)}
                      placeholder="Ex.: R74, K86"
                      className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm disabled:bg-gray-100"
                    />
                  </div>
                </div>

                {/* SOAP */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-bold uppercase text-gray-600">S — Subjetivo</label>
                    <textarea
                      rows={4}
                      disabled={readOnly}
                      value={subjetivo}
                      onChange={(e) => setSubjetivo(e.target.value)}
                      placeholder="Queixa, história da doença atual, relatos..."
                      className="mt-1 w-full rounded-xl border border-gray-300 p-3 text-sm disabled:bg-gray-100"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold uppercase text-gray-600">O — Objetivo</label>
                    <textarea
                      rows={4}
                      disabled={readOnly}
                      value={objetivo}
                      onChange={(e) => setObjetivo(e.target.value)}
                      placeholder="Exame físico, achados clínicos..."
                      className="mt-1 w-full rounded-xl border border-gray-300 p-3 text-sm disabled:bg-gray-100"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold uppercase text-gray-600">A — Avaliação</label>
                    <textarea
                      rows={4}
                      disabled={readOnly}
                      value={avaliacao}
                      onChange={(e) => setAvaliacao(e.target.value)}
                      placeholder="Hipóteses diagnósticas, evolução..."
                      className="mt-1 w-full rounded-xl border border-gray-300 p-3 text-sm disabled:bg-gray-100"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold uppercase text-gray-600">P — Plano</label>
                    <textarea
                      rows={4}
                      disabled={readOnly}
                      value={plano}
                      onChange={(e) => setPlano(e.target.value)}
                      placeholder="Condutas, orientações, retorno..."
                      className="mt-1 w-full rounded-xl border border-gray-300 p-3 text-sm disabled:bg-gray-100"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold uppercase text-gray-600">Evolução Livre (complementar)</label>
                  <textarea
                    rows={3}
                    disabled={readOnly}
                    value={evolucaoLivre}
                    onChange={(e) => setEvolucaoLivre(e.target.value)}
                    placeholder="Registro corrido opcional..."
                    className="mt-1 w-full rounded-xl border border-gray-300 p-3 text-sm disabled:bg-gray-100"
                  />
                </div>
              </div>
            )}

            {aba === 'prescricao' && (
              <div className="space-y-5">
                {!readOnly && (
                  <div className="rounded-xl border border-cyan-200 bg-cyan-50/40 p-4 space-y-3">
                    <h3 className="text-xs font-bold uppercase text-cyan-900">
                      Adicionar Item (catálogo CATMAT + saldo da rede ou livre)
                    </h3>
                    <div className="relative">
                      <input
                        type="text"
                        value={medBusca}
                        onChange={(e) => {
                          setMedBusca(e.target.value);
                          setMedNome(e.target.value);
                          setMedCatmat(null);
                          setMedDisponivel(null);
                        }}
                        placeholder="Buscar medicamento no CATMAT ou digitar nome livre..."
                        className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
                      />
                      {medResultados.length > 0 && (
                        <ul className="absolute z-20 mt-1 max-h-52 w-full overflow-y-auto divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white shadow-lg">
                          {medResultados.map((m) => (
                            <li key={m.catmatCodigo}>
                              <button
                                type="button"
                                onClick={() => {
                                  setMedCatmat(m.catmatCodigo);
                                  setMedNome(m.nome);
                                  setMedConc(m.concentracao || '');
                                  setMedForma(m.formaFarmaceutica || '');
                                  setMedDisponivel(m.disponivelRede);
                                  setMedBusca(m.nome);
                                  setMedResultados([]);
                                }}
                                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-cyan-50 cursor-pointer"
                              >
                                <div>
                                  <p className="font-bold text-gray-900">{m.nome}</p>
                                  <p className="text-[11px] text-gray-500">
                                    {m.principioAtivo} • {m.concentracao || ''} • {m.catmatCodigo}
                                  </p>
                                </div>
                                <span
                                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                    m.disponivelRede
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-gray-100 text-gray-600'
                                  }`}
                                >
                                  {m.disponivelRede ? 'Disponível na Rede' : 'Sem estoque'}
                                </span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                      <input
                        type="text"
                        value={medPosologia}
                        onChange={(e) => setMedPosologia(e.target.value)}
                        placeholder="Posologia * (ex: 1 cp 12/12h)"
                        className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs sm:col-span-2"
                      />
                      <input
                        type="text"
                        value={medVia}
                        onChange={(e) => setMedVia(e.target.value)}
                        placeholder="Via (Oral)"
                        className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs"
                      />
                      <input
                        type="number"
                        value={medDuracao}
                        onChange={(e) => setMedDuracao(e.target.value)}
                        placeholder="Dias"
                        className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <input
                          type="text"
                          value={medQtd}
                          onChange={(e) => setMedQtd(e.target.value)}
                          placeholder="Qtd (ex: 1 caixa / 30 cp)"
                          className="w-48 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs"
                        />
                        <label className="flex items-center gap-1.5 text-xs text-gray-700">
                          <input
                            type="checkbox"
                            checked={medContinuo}
                            onChange={(e) => setMedContinuo(e.target.checked)}
                          />
                          Uso contínuo
                        </label>
                      </div>
                      <button
                        type="button"
                        onClick={handleAdicionarMedicamento}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold text-white cursor-pointer ${
                          conflitosAlergiaAtuais.length > 0
                            ? 'bg-red-600 hover:bg-red-700'
                            : 'bg-cyan-600 hover:bg-cyan-700'
                        }`}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        {conflitosAlergiaAtuais.length > 0 ? 'Incluir com Justificativa' : 'Incluir na Receita'}
                      </button>
                    </div>

                    {conflitosAlergiaAtuais.length > 0 && (
                      <div className="rounded-xl border-2 border-red-400 bg-red-50 p-3.5 text-xs text-red-950 space-y-2">
                        <div className="flex items-center gap-2 font-extrabold text-red-800">
                          <AlertTriangle className="h-4 w-4 text-red-600 shrink-0" />
                          ALERTA CRÍTICO DE ALERGIA: conflito detectado com “{conflitosAlergiaAtuais.join(', ')}”
                        </div>
                        <label className="flex items-center gap-2 font-semibold cursor-pointer">
                          <input
                            type="checkbox"
                            checked={alergiaCiente}
                            onChange={(e) => setAlergiaCiente(e.target.checked)}
                          />
                          Estou ciente do risco de alergia e assumo a prescrição sob justificativa clínica.
                        </label>
                        <input
                          type="text"
                          value={alergiaJustificativa}
                          onChange={(e) => setAlergiaJustificativa(e.target.value)}
                          placeholder="Justificativa clínica obrigatória (mín. 10 caracteres)..."
                          className="w-full rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs"
                        />
                      </div>
                    )}
                  </div>
                )}

                {prescricaoItens.length === 0 ? (
                  <p className="py-6 text-center text-xs text-gray-500">
                    Nenhum medicamento prescrito neste atendimento.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {prescricaoItens.map((item, idx) => (
                      <div
                        key={item.id || idx}
                        className="flex items-start justify-between gap-3 rounded-xl border border-gray-200 p-3.5 text-xs"
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-bold text-gray-900">
                              {idx + 1}. {item.medicamentoNome}
                              {item.concentracao ? ` — ${item.concentracao}` : ''}
                            </p>
                            {item.disponivelRedeMomento !== null && item.disponivelRedeMomento !== undefined && (
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                  item.disponivelRedeMomento
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-gray-100 text-gray-600'
                                }`}
                              >
                                {item.disponivelRedeMomento ? 'Disponível na Rede' : 'Sem estoque no momento'}
                              </span>
                            )}
                            {item.alertaAlergiaConfirmado && (
                              <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-800">
                                Alerta de alergia confirmado
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-gray-700">
                            {item.viaAdministracao ? `[${item.viaAdministracao}] ` : ''}
                            {item.posologia}
                            {item.duracaoDias ? ` • ${item.duracaoDias} dia(s)` : ''}
                            {item.quantidade ? ` • ${item.quantidade}` : ''}
                            {item.usoContinuo ? ' • Uso contínuo' : ''}
                          </p>
                        </div>
                        {!readOnly && (
                          <button
                            type="button"
                            onClick={() =>
                              setPrescricaoItens((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="rounded p-1 text-gray-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {aba === 'atestado' && (
              <div className="space-y-5">
                {!readOnly && (
                  <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 space-y-3">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <select
                        value={atTipo}
                        onChange={(e) => setAtTipo(e.target.value as TipoAtestadoClinico)}
                        className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs"
                      >
                        <option value="ATESTADO_MEDICO">Atestado Médico</option>
                        <option value="DECLARACAO_COMPARECIMENTO">Declaração de Comparecimento</option>
                      </select>
                      <input
                        type="date"
                        value={atDataInicio}
                        onChange={(e) => setAtDataInicio(e.target.value)}
                        className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs"
                      />
                      {atTipo === 'ATESTADO_MEDICO' && (
                        <input
                          type="number"
                          min="0"
                          value={atDias}
                          onChange={(e) => setAtDias(e.target.value)}
                          placeholder="Dias de afastamento"
                          className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs"
                        />
                      )}
                    </div>
                    <textarea
                      rows={3}
                      value={atTexto}
                      onChange={(e) => setAtTexto(e.target.value)}
                      placeholder="Texto opcional (se deixar vazio, geramos o texto padrão automaticamente)."
                      className="w-full rounded-lg border border-gray-300 bg-white p-2.5 text-xs"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="flex items-center gap-2 text-xs text-gray-700">
                        <input
                          type="checkbox"
                          checked={atIncluirCid}
                          onChange={(e) => setAtIncluirCid(e.target.checked)}
                        />
                        Incluir CID-10 ({cid10Codigo || 'nenhum selecionado'}) com autorização do paciente
                      </label>
                      <button
                        type="button"
                        onClick={handleAdicionarAtestado}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 px-4 py-2 text-xs font-bold text-white hover:bg-cyan-700 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Adicionar Documento
                      </button>
                    </div>
                  </div>
                )}

                {atestados.length === 0 ? (
                  <p className="py-6 text-center text-xs text-gray-500">
                    Nenhum atestado ou declaração adicionado.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {atestados.map((at, idx) => (
                      <div key={at.id || idx} className="rounded-xl border border-gray-200 p-4 text-xs space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-gray-900">
                            {at.tipo === 'DECLARACAO_COMPARECIMENTO'
                              ? 'Declaração de Comparecimento'
                              : `Atestado Médico (${at.diasAfastamento || 0} dia(s))`}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setPrintMode({ tipo: 'atestado', atestado: at })}
                              className="inline-flex items-center gap-1 rounded bg-blue-50 px-2.5 py-1 font-bold text-blue-800 hover:bg-blue-100 cursor-pointer"
                            >
                              <Printer className="h-3.5 w-3.5" />
                              Imprimir
                            </button>
                            {!readOnly && (
                              <button
                                type="button"
                                onClick={() => setAtestados((prev) => prev.filter((_, i) => i !== idx))}
                                className="rounded p-1 text-gray-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </div>
                        <p className="whitespace-pre-line text-gray-700">{at.texto}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {aba === 'anexos' && (
              <div className="space-y-5">
                <form
                  onSubmit={handleUploadAnexo}
                  className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-gray-50 p-4 sm:flex-row sm:items-end"
                >
                  <div className="flex-1 space-y-2">
                    <label className="block text-xs font-bold uppercase text-gray-600">
                      Anexar Exame / Laudo (PDF, PNG ou JPEG até 10 MB)
                    </label>
                    <input
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg"
                      onChange={(e) => setAnexoFile(e.target.files?.[0] || null)}
                      className="block w-full text-xs text-gray-600"
                    />
                    <input
                      type="text"
                      value={anexoDesc}
                      onChange={(e) => setAnexoDesc(e.target.value)}
                      placeholder="Descrição opcional (ex: Hemograma completo)"
                      className="w-full rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={enviandoAnexo || !anexoFile}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-4 py-2 text-xs font-bold text-white hover:bg-slate-900 disabled:opacity-50 cursor-pointer"
                  >
                    {enviandoAnexo ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                    Enviar Anexo
                  </button>
                </form>

                {!atd.anexos || atd.anexos.length === 0 ? (
                  <p className="py-6 text-center text-xs text-gray-500">
                    Nenhum anexo clínico vinculado a este atendimento.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {atd.anexos.map((anx) => (
                      <div
                        key={anx.id}
                        className="flex items-center justify-between rounded-xl border border-gray-200 p-3 text-xs"
                      >
                        <div>
                          <p className="font-bold text-gray-900">{anx.nomeOriginal}</p>
                          <p className="text-[11px] text-gray-500">
                            {anx.descricao || anx.mimeType} • {(anx.tamanhoBytes / 1024).toFixed(1)} KB •
                            Sigilo: {anx.nivelSigilo}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => abrirAnexoAutenticado(anx.id, anx.nomeOriginal)}
                          className="rounded-lg bg-cyan-50 px-3 py-1.5 font-bold text-cyan-800 hover:bg-cyan-100 cursor-pointer"
                        >
                          Visualizar
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {aba === 'regulacao' && (
              <div className="space-y-5">
                <form
                  onSubmit={handleEncaminharRegulacao}
                  className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/40 p-4"
                >
                  <h3 className="text-xs font-bold uppercase text-blue-900">
                    Encaminhar Direto para a Fila de Regulação Municipal
                  </h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <input
                      type="text"
                      required
                      value={regProcedimento}
                      onChange={(e) => setRegProcedimento(e.target.value)}
                      placeholder="Ex.: Cardiologia, Ultrassom Abdome..."
                      className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs sm:col-span-2"
                    />
                    <select
                      value={regTipo}
                      onChange={(e) => setRegTipo(e.target.value as 'SUS' | 'PARCERIA')}
                      className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs"
                    >
                      <option value="SUS">SUS</option>
                      <option value="PARCERIA">Parceria</option>
                    </select>
                  </div>
                  <textarea
                    rows={3}
                    value={regObs}
                    onChange={(e) => setRegObs(e.target.value)}
                    placeholder="Justificativa clínica para o regulador (o CID-10 do atendimento é anexado automaticamente)."
                    className="w-full rounded-lg border border-gray-300 bg-white p-2.5 text-xs"
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={enviandoReg}
                      className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                    >
                      {enviandoReg ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                      Enviar para Regulação
                    </button>
                  </div>
                </form>

                {atd.fichasRegulacao && atd.fichasRegulacao.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold uppercase text-gray-500">
                      Encaminhamentos gerados neste atendimento
                    </h4>
                    {atd.fichasRegulacao.map((f) => (
                      <div key={f.id} className="rounded-xl border border-gray-200 p-3 text-xs">
                        <p className="font-bold text-gray-900">{f.procedimentoSolicitado}</p>
                        <p className="text-gray-500">
                          Status: <strong>{f.statusAgendamento}</strong> •{' '}
                          {new Date(f.criadoEm).toLocaleDateString('pt-BR')}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {printMode && (
        <DocumentosClinicosPrint
          tipo={printMode.tipo}
          atendimento={{ ...atd, prescricaoItens }}
          atestado={printMode.atestado}
          onClose={() => setPrintMode(null)}
        />
      )}
    </div>
  );
}
export default ConsultorioAtendimentoPage;
