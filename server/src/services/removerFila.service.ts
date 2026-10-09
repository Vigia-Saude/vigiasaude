import {randomUUID} from 'crypto';
import prisma from '../config/prisma';
import {lockAgenda, conciliarEnvioSemReenvio} from './regulacaoConfiavel.service';
export const ENTRADA_REMOVIDA='REMOVIDO_DA_FILA_PELO_REGULADOR';
export async function conciliarEnviosParaRemocao(queueEntryId:string){
 // Only consult already uncertain dispatches. Never send or retry a pending message here.
 const unknown=await prisma.regulacaoOutbox.findMany({where:{queueEntryId,status:'UNKNOWN'}});
 for(const item of unknown)if((item.payload as any)?.tipo!=='CANCELAMENTO')await conciliarEnvioSemReenvio(item.callbackId);
}
export function erroRemocao(err:any){
 if(err?.code==='P2028'||err?.code==='P1001'||err?.code==='P1017'||/Unable to start a transaction|Can.t reach database|timeout exceeded when trying to connect/i.test(err?.message||''))return {status:503,mensagem:'O banco DEV demorou a responder ou perdeu a conexão. Confira o gerenciador e tente novamente. Nenhum histórico foi apagado.'};
 return {status:err?.status||500,mensagem:err?.message||'Não foi possível remover. Tente novamente.'};
}
export async function removerEntradaFila(queueEntryId:string,actorId?:string){
 await conciliarEnviosParaRemocao(queueEntryId);
 const ref=await prisma.queueEntry.findUnique({where:{id:queueEntryId}});
 if(!ref)throw Object.assign(new Error('Entrada da fila não encontrada.'),{status:404});
 return prisma.$transaction(async tx=>{
  // Same order as dispatch/response: agenda, then entry.
  if(ref.unidadeId&&ref.dataAgendada&&await tx.slotAgenda.findFirst({where:{unidadeId:ref.unidadeId,data:ref.dataAgendada,procedimento:ref.procedimentoNome||ref.procedimentoId||'Regulação'}}))await lockAgenda(tx,ref);
  await tx.$queryRaw`SELECT id FROM queue_entries WHERE id=${queueEntryId} FOR UPDATE`;
  const entry=await tx.queueEntry.findUniqueOrThrow({where:{id:queueEntryId}});
  if(entry.bloqueioEnvio===ENTRADA_REMOVIDA){
   const pending=await tx.regulacaoOutbox.findFirst({where:{queueEntryId,status:{in:['PENDING','UNKNOWN']}},orderBy:{criadoEm:'desc'}});
   return {ok:true,...(pending && (pending.payload as any)?.tipo==='CANCELAMENTO'?{callbackId:pending.callbackId}:{}),mensagem:'Participante já removido da fila. Histórico preservado.'};
  }
  await tx.$queryRaw`SELECT id FROM regulacao_outbox WHERE queue_entry_id=${queueEntryId} FOR UPDATE`;
  const uncertain=await tx.regulacaoOutbox.findFirst({where:{queueEntryId,status:{in:['SENDING','UNKNOWN']}}});
  if(uncertain)throw Object.assign(new Error('Concilie o envio pendente antes de remover o participante.'),{status:409});
  await tx.regulacaoOutbox.updateMany({where:{queueEntryId,status:'PENDING'},data:{status:'CANCELLED',error:'Participante removido pelo regulador.'}});
  await tx.cicloConfirmacao.updateMany({where:{queueEntryId,status:'CONVOCADO'},data:{status:'EXPIRADO'}});
  await tx.queueEntry.update({where:{id:queueEntryId},data:{statusPaciente:'CANCELADO',status:'DECLINED',bloqueioEnvio:ENTRADA_REMOVIDA}});
  await tx.messageLog.create({data:{queueEntryId,pacienteId:entry.pacienteId,direction:'INBOUND',status:'RECEIVED',body:'Participante removido da fila pelo regulador.',rawPayload:{tipo:'REMOCAO_ADMINISTRATIVA',actorId:actorId||null,statusAnterior:entry.statusPaciente}}});
  const callbackId=randomUUID();
  await tx.regulacaoOutbox.create({data:{callbackId,queueEntryId,payload:{tipo:'CANCELAMENTO',queueEntryId}}});
  return {ok:true,callbackId,mensagem:'Participante removido. Histórico preservado; encerramento no Chat registrado.'};
 },{maxWait:15000,timeout:30000});
}
