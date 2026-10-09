import {beforeEach,expect,it,vi} from 'vitest';
vi.mock('../config/prisma',()=>{
 const db:any={queueEntry:{findUnique:vi.fn(),findUniqueOrThrow:vi.fn(),update:vi.fn()},slotAgenda:{findFirst:vi.fn()},regulacaoOutbox:{findMany:vi.fn(),findFirst:vi.fn(),updateMany:vi.fn(),create:vi.fn()},cicloConfirmacao:{updateMany:vi.fn()},messageLog:{create:vi.fn()},$queryRaw:vi.fn(),$transaction:vi.fn()};
 db.$transaction.mockImplementation((fn:any)=>fn(db));return {default:db};
});
vi.mock('../services/regulacaoConfiavel.service',()=>({lockAgenda:vi.fn(),conciliarEnvioSemReenvio:vi.fn()}));
import prisma from '../config/prisma';
import {removerEntradaFila,conciliarEnviosParaRemocao,erroRemocao,ENTRADA_REMOVIDA} from '../services/removerFila.service';
import {conciliarEnvioSemReenvio} from '../services/regulacaoConfiavel.service';
const db=prisma as any;
beforeEach(()=>{vi.clearAllMocks();const entry={id:'entry',pacienteId:'patient',statusPaciente:'CONFIRMADO'};db.queueEntry.findUnique.mockResolvedValue(entry);db.queueEntry.findUniqueOrThrow.mockResolvedValue(entry);db.regulacaoOutbox.findMany.mockResolvedValue([]);db.regulacaoOutbox.findFirst.mockResolvedValue(null);});
it('preserves history and creates durable cancellation with tunnel transaction limits',async()=>{
 expect(await removerEntradaFila('entry','operator')).toMatchObject({ok:true});
 expect(db.queueEntry.update).toHaveBeenCalledWith({where:{id:'entry'},data:{statusPaciente:'CANCELADO',status:'DECLINED',bloqueioEnvio:ENTRADA_REMOVIDA}});
 expect(db.cicloConfirmacao.updateMany).toHaveBeenCalledWith({where:{queueEntryId:'entry',status:'CONVOCADO'},data:{status:'EXPIRADO'}});
 expect(db.messageLog.create.mock.calls[0][0].data.rawPayload.statusAnterior).toBe('CONFIRMADO');
 expect(db.regulacaoOutbox.create.mock.calls[0][0].data.payload).toEqual({tipo:'CANCELAMENTO',queueEntryId:'entry'});
 expect(db.$transaction.mock.calls[0][1]).toEqual({maxWait:15000,timeout:30000});
});
it('only reconciles unknown dispatches, never retries pending messages',async()=>{
 db.regulacaoOutbox.findMany.mockResolvedValue([{callbackId:'unknown',payload:{tipo:'CONFIRMACAO'}},{callbackId:'admin',payload:{tipo:'CANCELAMENTO'}}]);
 await conciliarEnviosParaRemocao('entry');expect(db.regulacaoOutbox.findMany).toHaveBeenCalledWith({where:{queueEntryId:'entry',status:'UNKNOWN'}});expect(conciliarEnvioSemReenvio).toHaveBeenCalledExactlyOnceWith('unknown');
});
it('unresolved uncertainty prevents release and historical writes',async()=>{
 db.regulacaoOutbox.findFirst.mockResolvedValue({status:'UNKNOWN'});await expect(removerEntradaFila('entry')).rejects.toMatchObject({status:409});expect(db.queueEntry.update).not.toHaveBeenCalled();expect(db.messageLog.create).not.toHaveBeenCalled();
});
it('duplicate removal resumes pending cancellation without duplicate audit',async()=>{
 db.queueEntry.findUniqueOrThrow.mockResolvedValue({id:'entry',bloqueioEnvio:ENTRADA_REMOVIDA});db.regulacaoOutbox.findFirst.mockResolvedValue({callbackId:'admin',payload:{tipo:'CANCELAMENTO'}});
 expect(await removerEntradaFila('entry')).toMatchObject({ok:true,callbackId:'admin'});expect(db.queueEntry.update).not.toHaveBeenCalled();expect(db.messageLog.create).not.toHaveBeenCalled();
});
it('transaction acquisition errors have an actionable response',()=>{
 expect(erroRemocao({code:'P2028'})).toMatchObject({status:503});expect(erroRemocao({code:'P2028'}).mensagem).toContain('Nenhum histórico foi apagado');expect(erroRemocao({status:409,message:'Concilie'})).toEqual({status:409,mensagem:'Concilie'});
});
