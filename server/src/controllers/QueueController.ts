import { Response } from 'express';
import prisma from '../config/prisma';
import { ENTRADA_REMOVIDA, removerEntradaFila, conciliarEnviosParaRemocao, erroRemocao } from '../services/removerFila.service';
import { processarOutbox } from '../services/regulacaoConfiavel.service';
const entradasAtivas = { OR: [{bloqueioEnvio:null}, {bloqueioEnvio:{not:ENTRADA_REMOVIDA}}] };
import { convocarEntrada, convocarTodosService } from '../services/confirmacao.service';
import { AuthRequest } from '../middlewares/auth';

function getParam(param: string | string[] | undefined): string {
  if (Array.isArray(param)) return param[0];
  return param || '';
}

export class QueueController {
  listarQueues = async (_req: AuthRequest, res: Response): Promise<void> => {
    try {
      const entries=await prisma.queueEntry.findMany({where:entradasAtivas,orderBy:{posicao:'asc'}});
      const groups=new Map<string,any>();
      for(const e of entries){
        const name=e.procedimentoNome||e.procedimentoId||'Regulação';
        const id=name.toLowerCase().replace(/[^a-z0-9]/g,'-');
        const g=groups.get(id)||{procedureId:id,name,total:0,confirmed:0,awaiting:0,cancelled:0};
        g.total++;if(['CONFIRMADO','RECONFIRMADO'].includes(e.statusPaciente))g.confirmed++;
        else if(['RECUSOU','CANCELADO','NAO_RESPONDEU'].includes(e.statusPaciente))g.cancelled++;else g.awaiting++;
        groups.set(id,g);
      }
      res.json([...groups.values()]);
    } catch(err:any){res.status(500).json({erro:err.message});}
  };
  detalhesQueue = async (req: AuthRequest,res: Response): Promise<void> => {
    try {
      const id=getParam(req.params.procedureId);
      const entries=(await prisma.queueEntry.findMany({where:entradasAtivas,orderBy:{posicao:'asc'},include:{ciclos:{orderBy:{enviadoEm:'desc'},take:1},messages:{orderBy:{criadoEm:'desc'},take:10}}})).filter(e=>(e.procedimentoNome||'').toLowerCase().replace(/[^a-z0-9]/g,'-')===id);
      res.json({procedure:{id,name:entries[0]?.procedimentoNome||id},entries});
    }catch(err:any){res.status(500).json({erro:err.message});}
  };
  resendAll = async(req:AuthRequest,res:Response):Promise<void> => {
    try {
      const id=getParam(req.params.procedureId);
      const all=await prisma.queueEntry.findMany({select:{procedimentoNome:true}});
      const name=all.find(e=>(e.procedimentoNome||'').toLowerCase().replace(/[^a-z0-9]/g,'-')===id)?.procedimentoNome;
      if(!name){res.status(404).json({erro:'Fila não encontrada.'});return;}
      res.json(await convocarTodosService(null,name));
    }catch(err:any){res.status(400).json({erro:err.message});}
  };
  resendSingle = async(req:AuthRequest,res:Response):Promise<void> => {
    try {const e=await convocarEntrada(null,getParam(req.params.entryId));res.json({mensagem:'Convocação registrada. Consulte o status de entrega.',queueEntryId:e.id});}
    catch(err:any){res.status(400).json({erro:err.message});}
  };

  // DELETE /api/regulacao/queues/:procedureId
  excluirQueue = async (req: AuthRequest, res: Response): Promise<void> => {
    const procedureId = getParam(req.params.procedureId);
    if (!procedureId) {
      res.status(400).json({ erro: 'ID ou nome do procedimento é obrigatório.' });
      return;
    }

    try {
      const entries = await prisma.queueEntry.findMany();
      const matching = entries.filter(e => {
        const name = e.procedimentoNome || e.procedimentoId || '';
        return name.toLowerCase().replace(/[^a-z0-9]/g, '-') === procedureId || name.toLowerCase() === procedureId.toLowerCase();
      });
      if(!matching.length){res.status(404).json({erro:'Fila não encontrada. Atualize a lista.'});return;}
      for(const entry of matching)await conciliarEnviosParaRemocao(entry.id);
      const uncertain = await prisma.regulacaoOutbox.count({where:{queueEntryId:{in:matching.map(e=>e.id)},status:{in:['SENDING','UNKNOWN']}}});
      if(uncertain){res.status(409).json({erro:'Concilie os envios pendentes antes de encerrar a fila.'});return;}
      // Each removal is durable and idempotent. Retrying completes any partial operation.
      for(const entry of matching){
        const result = await removerEntradaFila(entry.id, req.user?.id);
        if(result.callbackId) await processarOutbox(result.callbackId);
      }
      res.json({ok:true,mensagem:'Fila encerrada. Pacientes e histórico preservados; cancelamentos registrados no Chat.',procedureId,participantesRemovidos:matching.length});
    } catch (err: any) {
      console.error('Erro ao excluir fila:', err);
      const erro=erroRemocao(err);
      res.status(erro.status).json({erro:erro.mensagem});
    }
  };
}
