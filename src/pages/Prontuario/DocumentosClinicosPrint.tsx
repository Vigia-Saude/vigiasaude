import { Printer, X, Shield } from 'lucide-react';
import { formatCPF } from '../../lib/utils';
import type { AtendimentoClinico, AtestadoClinico } from '../../types';

interface DocumentosClinicosPrintProps {
  tipo: 'receita' | 'atestado';
  atendimento: AtendimentoClinico;
  atestado?: AtestadoClinico;
  onClose: () => void;
}

function formatarConselho(prof?: AtendimentoClinico['profissional']) {
  if (!prof) return '';
  if (prof.conselhoTipo && prof.conselhoNumero) {
    const uf = prof.conselhoUf ? `-${prof.conselhoUf}` : '';
    return `${prof.conselhoTipo}${uf} ${prof.conselhoNumero}`;
  }
  return prof.perfil || '';
}

export function DocumentosClinicosPrint({
  tipo,
  atendimento,
  atestado,
  onClose,
}: DocumentosClinicosPrintProps) {
  const paciente = atendimento.paciente;
  const unidade = atendimento.unidade;
  const prof = atestado?.emitidoPor || atendimento.profissional;
  const dataDoc = new Date(atestado?.emitidoEm || atendimento.finalizadoEm || atendimento.abertoEm).toLocaleDateString('pt-BR');

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 print:static print:bg-white print:p-0">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl print:max-h-none print:max-w-none print:rounded-none print:shadow-none">
        {/* Toolbar — oculta na impressão */}
        <div className="flex items-center justify-between border-b border-gray-200 bg-gray-50 px-6 py-4 print:hidden">
          <div className="flex items-center gap-2">
            <Printer className="h-5 w-5 text-cyan-600" />
            <h3 className="font-bold text-gray-900">
              {tipo === 'receita' ? 'Pré-visualização — Receituário' : 'Pré-visualização — Atestado / Declaração'}
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="flex items-center gap-2 rounded-lg bg-cyan-600 px-4 py-2 text-sm font-semibold text-white hover:bg-cyan-700 cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              Imprimir
            </button>
            <button
              onClick={onClose}
              className="rounded-lg p-2 text-gray-500 hover:bg-gray-200 cursor-pointer"
              title="Fechar"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Folha A4 */}
        <div className="overflow-y-auto p-8 print:overflow-visible print:p-10">
          <div className="mx-auto max-w-2xl border border-gray-200 p-8 print:border-0 print:p-0">
            {/* Cabeçalho */}
            <div className="flex items-center justify-between border-b-2 border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-900 text-white print:border print:border-slate-900 print:bg-white print:text-slate-900">
                  <Shield className="h-6 w-6" />
                </div>
                <div>
                  <h1 className="text-lg font-extrabold tracking-tight text-slate-900">
                    Vigia Saúde — {unidade?.nome || 'Unidade Básica de Saúde'}
                  </h1>
                  <p className="text-xs text-slate-600">
                    Sistema Municipal de Saúde{unidade?.cnes ? ` • CNES: ${unidade.cnes}` : ''}
                  </p>
                </div>
              </div>
              <div className="text-right text-xs text-slate-600">
                <p className="font-semibold text-slate-800">
                  {tipo === 'receita' ? 'RECEITUÁRIO' : atestado?.tipo === 'DECLARACAO_COMPARECIMENTO' ? 'DECLARAÇÃO DE COMPARECIMENTO' : 'ATESTADO MÉDICO'}
                </p>
                <p>Data: {dataDoc}</p>
              </div>
            </div>

            {/* Dados do Paciente */}
            <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <span className="text-xs font-semibold uppercase text-slate-500">Paciente</span>
                  <p className="font-bold text-slate-900">
                    {paciente?.nomeSocial || paciente?.nomeCompleto || 'Paciente'}
                  </p>
                </div>
                <div>
                  <span className="text-xs font-semibold uppercase text-slate-500">Prontuário</span>
                  <p className="font-mono font-semibold text-slate-800">{paciente?.prontuario || '—'}</p>
                </div>
                <div>
                  <span className="text-xs font-semibold uppercase text-slate-500">CPF</span>
                  <p className="font-mono text-slate-700">{paciente?.cpf ? formatCPF(paciente.cpf) : '—'}</p>
                </div>
                <div>
                  <span className="text-xs font-semibold uppercase text-slate-500">Cartão SUS (CNS)</span>
                  <p className="font-mono text-slate-700">{paciente?.cartaoSus || '—'}</p>
                </div>
              </div>
            </div>

            {/* Corpo do Documento */}
            {tipo === 'receita' ? (
              <div className="mt-8 space-y-5">
                <h2 className="text-center text-sm font-bold uppercase tracking-widest text-slate-700">
                  Prescrição de Medicamentos
                </h2>
                {atendimento.prescricaoItens && atendimento.prescricaoItens.length > 0 ? (
                  <ol className="space-y-4">
                    {atendimento.prescricaoItens.map((item, idx) => (
                      <li key={item.id || idx} className="border-b border-dashed border-slate-300 pb-3">
                        <div className="flex items-baseline justify-between gap-4">
                          <p className="text-base font-bold text-slate-900">
                            {idx + 1}. {item.medicamentoNome}
                            {item.concentracao ? ` — ${item.concentracao}` : ''}
                            {item.formaFarmaceutica ? ` (${item.formaFarmaceutica})` : ''}
                          </p>
                          <span className="shrink-0 text-sm font-semibold text-slate-700">
                            {item.quantidade || (item.usoContinuo ? 'Uso contínuo' : '')}
                          </span>
                        </div>
                        <p className="mt-1 text-sm text-slate-800">
                          {item.viaAdministracao ? `[${item.viaAdministracao}] ` : ''}
                          {item.posologia}
                          {item.duracaoDias ? ` — por ${item.duracaoDias} dia(s)` : ''}
                        </p>
                        {item.observacao && (
                          <p className="mt-1 text-xs italic text-slate-600">Obs.: {item.observacao}</p>
                        )}
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="py-8 text-center text-sm text-slate-500">
                    Nenhum item de prescrição registrado neste atendimento.
                  </p>
                )}
              </div>
            ) : (
              <div className="mt-8 space-y-6">
                <h2 className="text-center text-base font-bold uppercase tracking-widest text-slate-800">
                  {atestado?.tipo === 'DECLARACAO_COMPARECIMENTO'
                    ? 'Declaração de Comparecimento'
                    : 'Atestado Médico'}
                </h2>
                <p className="whitespace-pre-line text-justify text-base leading-relaxed text-slate-900">
                  {atestado?.texto || 'Texto não informado.'}
                </p>
                {atestado?.diasAfastamento !== null && atestado?.diasAfastamento !== undefined && atestado.diasAfastamento > 0 && (
                  <p className="text-sm font-semibold text-slate-800">
                    Período de afastamento: {atestado.diasAfastamento} dia(s) a partir de{' '}
                    {new Date(`${atestado.dataInicio.slice(0, 10)}T12:00:00Z`).toLocaleDateString('pt-BR')}.
                  </p>
                )}
                {atestado?.incluirCid && atestado?.cid10Codigo && (
                  <p className="text-sm font-semibold text-slate-800">
                    CID-10 (com autorização expressa do paciente): <span className="font-mono">{atestado.cid10Codigo}</span>
                  </p>
                )}
              </div>
            )}

            {/* Assinatura */}
            <div className="mt-16 flex flex-col items-center text-center">
              <div className="w-72 border-t border-slate-800 pt-2">
                <p className="font-bold text-slate-900">{prof?.nome || 'Profissional Responsável'}</p>
                <p className="text-xs font-semibold text-slate-600">{formatarConselho(prof)}</p>
                {prof?.cbo && <p className="text-[11px] text-slate-500">CBO: {prof.cbo}</p>}
              </div>
            </div>

            <div className="mt-10 border-t border-slate-200 pt-3 text-center text-[10px] text-slate-500">
              Documento gerado pelo Prontuário Eletrônico Único — Vigia Saúde • Atendimento #{atendimento.id.slice(0, 8)}
              {atendimento.hashIntegridade && (
                <span className="mt-0.5 block font-mono text-[9px] text-slate-400">
                  Integridade SHA-256: {atendimento.hashIntegridade.slice(0, 16)}…
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
