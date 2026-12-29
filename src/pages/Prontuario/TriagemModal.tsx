import { useState } from 'react';
import { Activity, AlertTriangle, Loader2, X } from 'lucide-react';
import { toast } from 'sonner';
import { salvarTriagemClinica } from '../../services/prontuarioService';
import type { AtendimentoClinico, ClassificacaoRisco } from '../../types';

interface TriagemModalProps {
  atendimento: AtendimentoClinico;
  onClose: () => void;
  onSaved: (atualizado: AtendimentoClinico) => void;
}

const RISCO_OPTIONS: Array<{
  value: ClassificacaoRisco;
  label: string;
  desc: string;
  activeClass: string;
}> = [
  {
    value: 'NAO_URGENTE',
    label: 'Azul — Não Urgente',
    desc: 'Até 240 min',
    activeClass: 'border-blue-600 bg-blue-600 text-white',
  },
  {
    value: 'POUCO_URGENTE',
    label: 'Verde — Pouco Urgente',
    desc: 'Até 120 min',
    activeClass: 'border-emerald-600 bg-emerald-600 text-white',
  },
  {
    value: 'URGENTE',
    label: 'Amarelo — Urgente',
    desc: 'Até 60 min',
    activeClass: 'border-amber-500 bg-amber-500 text-white',
  },
  {
    value: 'MUITO_URGENTE',
    label: 'Laranja — Muito Urgente',
    desc: 'Até 10 min',
    activeClass: 'border-orange-600 bg-orange-600 text-white',
  },
  {
    value: 'EMERGENCIA',
    label: 'Vermelho — Emergência',
    desc: 'Imediato',
    activeClass: 'border-red-600 bg-red-600 text-white',
  },
];

function numOrNull(value: string): number | null {
  if (!value.trim()) return null;
  const n = Number(value.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

export function TriagemModal({ atendimento, onClose, onSaved }: TriagemModalProps) {
  const existing = atendimento.triagem;
  const [pressaoSistolica, setPressaoSistolica] = useState(existing?.pressaoSistolica?.toString() || '');
  const [pressaoDiastolica, setPressaoDiastolica] = useState(existing?.pressaoDiastolica?.toString() || '');
  const [freqCardiaca, setFreqCardiaca] = useState(existing?.freqCardiaca?.toString() || '');
  const [freqRespiratoria, setFreqRespiratoria] = useState(existing?.freqRespiratoria?.toString() || '');
  const [temperatura, setTemperatura] = useState(existing?.temperatura?.toString() || '');
  const [saturacaoO2, setSaturacaoO2] = useState(existing?.saturacaoO2?.toString() || '');
  const [glicemiaCapilar, setGlicemiaCapilar] = useState(existing?.glicemiaCapilar?.toString() || '');
  const [glicemiaCondicao, setGlicemiaCondicao] = useState<'JEJUM' | 'POS_PRANDIAL' | 'AO_ACASO' | ''>(
    existing?.glicemiaCondicao || ''
  );
  const [escalaDor, setEscalaDor] = useState<number | null>(
    existing?.escalaDor !== undefined && existing?.escalaDor !== null ? existing.escalaDor : null
  );
  const [pesoKg, setPesoKg] = useState(existing?.pesoKg?.toString() || '');
  const [alturaCm, setAlturaCm] = useState(existing?.alturaCm?.toString() || '');
  const [queixaPrincipal, setQueixaPrincipal] = useState(existing?.queixaPrincipal || atendimento.motivoVisita || '');
  const [classificacaoRisco, setClassificacaoRisco] = useState<ClassificacaoRisco>(
    existing?.classificacaoRisco || 'POUCO_URGENTE'
  );
  const [alergiasNegadas, setAlergiasNegadas] = useState(Boolean(atendimento.paciente?.alergiasNegadas));
  const [alergiasInformadas, setAlergiasInformadas] = useState(
    existing?.alergiasInformadas || atendimento.paciente?.alergias || ''
  );
  const [observacao, setObservacao] = useState(existing?.observacao || '');
  const [saving, setSaving] = useState(false);

  const pesoNum = numOrNull(pesoKg);
  const alturaNum = numOrNull(alturaCm);
  const imc =
    pesoNum && alturaNum && alturaNum > 30
      ? (pesoNum / Math.pow(alturaNum / 100, 2)).toFixed(1)
      : null;

  const alertaPa = (numOrNull(pressaoSistolica) || 0) >= 140 || (numOrNull(pressaoDiastolica) || 0) >= 90;
  const alertaFebre = (numOrNull(temperatura) || 0) >= 37.8;
  const spo2Num = numOrNull(saturacaoO2);
  const alertaSpo2 = spo2Num !== null && spo2Num < 94;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!queixaPrincipal.trim() || queixaPrincipal.trim().length < 2) {
      toast.error('Informe a queixa principal do paciente.');
      return;
    }

    try {
      setSaving(true);
      const updated = await salvarTriagemClinica(atendimento.id, {
        pressaoSistolica: numOrNull(pressaoSistolica),
        pressaoDiastolica: numOrNull(pressaoDiastolica),
        freqCardiaca: numOrNull(freqCardiaca),
        freqRespiratoria: numOrNull(freqRespiratoria),
        temperatura: numOrNull(temperatura),
        saturacaoO2: numOrNull(saturacaoO2),
        glicemiaCapilar: numOrNull(glicemiaCapilar),
        glicemiaCondicao: glicemiaCondicao || null,
        escalaDor,
        pesoKg: pesoNum,
        alturaCm: alturaNum,
        queixaPrincipal: queixaPrincipal.trim(),
        classificacaoRisco,
        alergiasNegadas,
        alergiasInformadas: alergiasNegadas ? null : alergiasInformadas.trim() || null,
        observacao: observacao.trim() || null,
        encaminharConsultorio: true,
      });
      toast.success('Triagem salva! Paciente encaminhado para a fila do consultório.');
      onSaved(updated);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.friendlyMessage || 'Erro ao salvar triagem.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <form
        onSubmit={handleSubmit}
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-gray-200 bg-cyan-50/70 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-cyan-600 p-2.5 text-white">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-gray-900">Triagem / Acolhimento</h2>
              <p className="text-xs text-gray-600">
                {atendimento.paciente?.nomeCompleto} • Prontuário {atendimento.paciente?.prontuario}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-200 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 overflow-y-auto p-6">
          {(alertaPa || alertaFebre || alertaSpo2) && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-900">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              <span>Atenção clínica detectada:</span>
              {alertaPa && <span className="rounded bg-amber-200 px-2 py-0.5">PA elevada</span>}
              {alertaFebre && <span className="rounded bg-amber-200 px-2 py-0.5">Estado febril</span>}
              {alertaSpo2 && <span className="rounded bg-red-200 px-2 py-0.5 text-red-900">SpO₂ baixa (&lt; 94%)</span>}
            </div>
          )}

          {/* Sinais Vitais */}
          <div>
            <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-gray-500">Sinais Vitais</h3>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <label className="text-xs font-medium text-gray-700">PA Sistólica (mmHg)</label>
                <input
                  type="number"
                  value={pressaoSistolica}
                  onChange={(e) => setPressaoSistolica(e.target.value)}
                  placeholder="120"
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-cyan-500"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-700">PA Diastólica (mmHg)</label>
                <input
                  type="number"
                  value={pressaoDiastolica}
                  onChange={(e) => setPressaoDiastolica(e.target.value)}
                  placeholder="80"
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-cyan-500"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-700">FC (bpm)</label>
                <input
                  type="number"
                  value={freqCardiaca}
                  onChange={(e) => setFreqCardiaca(e.target.value)}
                  placeholder="76"
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-cyan-500"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-700">FR (irpm)</label>
                <input
                  type="number"
                  value={freqRespiratoria}
                  onChange={(e) => setFreqRespiratoria(e.target.value)}
                  placeholder="16"
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-cyan-500"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-700">Temp (°C)</label>
                <input
                  type="number"
                  step="0.1"
                  value={temperatura}
                  onChange={(e) => setTemperatura(e.target.value)}
                  placeholder="36.5"
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-cyan-500"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-700">SpO₂ (%)</label>
                <input
                  type="number"
                  value={saturacaoO2}
                  onChange={(e) => setSaturacaoO2(e.target.value)}
                  placeholder="98"
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-cyan-500"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-700">Glicemia (mg/dL)</label>
                <input
                  type="number"
                  value={glicemiaCapilar}
                  onChange={(e) => setGlicemiaCapilar(e.target.value)}
                  placeholder="95"
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-cyan-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-medium text-gray-700">Peso (kg)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={pesoKg}
                    onChange={(e) => setPesoKg(e.target.value)}
                    placeholder="70"
                    className="mt-1 w-full rounded-lg border border-gray-300 px-2 py-2 text-sm focus:ring-2 focus:ring-cyan-500"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-gray-700">Alt (cm)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={alturaCm}
                    onChange={(e) => setAlturaCm(e.target.value)}
                    placeholder="170"
                    className="mt-1 w-full rounded-lg border border-gray-300 px-2 py-2 text-sm focus:ring-2 focus:ring-cyan-500"
                  />
                </div>
              </div>
            </div>
            {imc && (
              <p className="mt-2 text-xs font-semibold text-cyan-800">
                IMC calculado automaticamente: <span className="font-mono">{imc} kg/m²</span>
              </p>
            )}

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="text-xs font-medium text-gray-700">Condição da Glicemia</label>
                <select
                  value={glicemiaCondicao}
                  onChange={(e) => setGlicemiaCondicao(e.target.value as any)}
                  className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs focus:ring-2 focus:ring-cyan-500"
                >
                  <option value="">Não informado</option>
                  <option value="JEJUM">Jejum</option>
                  <option value="POS_PRANDIAL">Pós-prandial</option>
                  <option value="AO_ACASO">Ao acaso</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs font-medium text-gray-700">
                  Escala Visual Analógica de Dor (EVA 0–10)
                  {escalaDor !== null ? `: ${escalaDor}/10` : ''}
                </label>
                <div className="mt-1 flex flex-wrap gap-1">
                  {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => {
                    const active = escalaDor === n;
                    const color =
                      n === 0
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : n <= 3
                          ? 'bg-lime-600 text-white border-lime-600'
                          : n <= 6
                            ? 'bg-amber-500 text-white border-amber-500'
                            : n <= 8
                              ? 'bg-orange-600 text-white border-orange-600'
                              : 'bg-red-600 text-white border-red-600';
                    return (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setEscalaDor(active ? null : n)}
                        className={`h-8 w-8 rounded-lg border text-xs font-bold transition-all cursor-pointer ${
                          active ? color : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                        }`}
                      >
                        {n}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Classificação de Risco */}
          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-gray-500">
              Classificação de Risco *
            </h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
              {RISCO_OPTIONS.map((opt) => {
                const active = classificacaoRisco === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setClassificacaoRisco(opt.value)}
                    className={`rounded-xl border px-3 py-2.5 text-left text-xs transition-all cursor-pointer ${
                      active
                        ? opt.activeClass + ' shadow-sm'
                        : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    <p className="font-bold leading-tight">{opt.label}</p>
                    <p className={`mt-0.5 text-[10px] ${active ? 'opacity-90' : 'text-gray-500'}`}>
                      {opt.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Queixa & Alergias */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="text-xs font-bold uppercase tracking-wider text-gray-600">
                Queixa Principal *
              </label>
              <textarea
                rows={3}
                required
                value={queixaPrincipal}
                onChange={(e) => setQueixaPrincipal(e.target.value)}
                placeholder="Descreva a queixa principal e início dos sintomas..."
                className="mt-1 w-full rounded-xl border border-gray-300 p-3 text-sm focus:ring-2 focus:ring-cyan-500"
              />
            </div>
            <div>
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold uppercase tracking-wider text-red-700">
                  Alergias Informadas
                </label>
                <label className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={alergiasNegadas}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setAlergiasNegadas(checked);
                      if (checked) setAlergiasInformadas('');
                    }}
                  />
                  Nega alergias conhecidas
                </label>
              </div>
              <textarea
                rows={3}
                disabled={alergiasNegadas}
                value={alergiasNegadas ? '' : alergiasInformadas}
                onChange={(e) => setAlergiasInformadas(e.target.value)}
                placeholder={
                  alergiasNegadas
                    ? 'Paciente negou alergias conhecidas.'
                    : 'Ex.: Dipirona, Penicilina, frutos do mar...'
                }
                className="mt-1 w-full rounded-xl border border-red-200 bg-red-50/40 p-3 text-sm focus:ring-2 focus:ring-red-400 disabled:border-emerald-200 disabled:bg-emerald-50/50 disabled:text-emerald-900"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-bold uppercase tracking-wider text-gray-600">
              Observações de Enfermagem
            </label>
            <textarea
              rows={2}
              value={observacao}
              onChange={(e) => setObservacao(e.target.value)}
              placeholder="Informações adicionais relevantes para o consultório..."
              className="mt-1 w-full rounded-xl border border-gray-300 p-3 text-sm focus:ring-2 focus:ring-cyan-500"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-gray-200 bg-gray-50 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-200 cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-2 rounded-xl bg-cyan-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-cyan-700 disabled:opacity-50 cursor-pointer"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Salvar Triagem e Encaminhar
          </button>
        </div>
      </form>
    </div>
  );
}
