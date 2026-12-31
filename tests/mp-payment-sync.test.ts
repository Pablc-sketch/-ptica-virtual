import {beforeEach, describe, expect, it, vi} from 'vitest';
const {lookup,rpc,createClient}=vi.hoisted(()=>({lookup:vi.fn(),rpc:vi.fn(),createClient:vi.fn()}));
vi.mock('@/lib/supabase/server',()=>({createClient}));
vi.mock('@/lib/mercadopago',()=>({getPayment:lookup}));
import {syncPayment} from '../src/lib/store-orders';

const pay={id:'123456789',status:'approved',externalReference:'11111111-1111-4111-8111-111111111111',amount:28000,currency:'CLP',statusDetail:'accredited',refunded:0,feeClp:1000,netClp:27000,method:'debito',liveMode:true,approvedAt:'2026-12-30T12:00:00Z',updatedAt:'2026-12-30T12:00:00Z',expiresAt:null};
const ok={result:'ok',status:'paid',payment_state:'aprobado'};
beforeEach(()=>{vi.resetAllMocks();lookup.mockResolvedValue({kind:'found',payment:pay});createClient.mockResolvedValue({rpc});rpc.mockResolvedValue({data:ok,error:null});});

describe('confirmación de pagos de la tienda',()=>{
 it('solo registra datos comprobados contra Mercado Pago',async()=>{
  expect(await syncPayment(pay.id)).toEqual({kind:'synced',status:'paid',orderId:pay.externalReference});
  expect(rpc).toHaveBeenCalledWith('record_store_payment',expect.objectContaining({p_order:pay.externalReference,p:expect.objectContaining({id:pay.id,status:'approved',amount:28000,currency:'CLP',live_mode:true,fee:1000,net:27000})}));
 });
 it('distingue fallo del proveedor y no registra nada todavía',async()=>{
  lookup.mockResolvedValue({kind:'retry'});
  expect(await syncPayment(pay.id)).toEqual({kind:'retry',reason:'provider'});
  expect(createClient).not.toHaveBeenCalled();
 });
 it.each([['invalid_id'],['not_found']])('descarta %s sin consultar la base',async reason=>{
  lookup.mockResolvedValue({kind:'ignored',reason});
  expect(await syncPayment(pay.id)).toEqual({kind:'ignored',reason});expect(createClient).not.toHaveBeenCalled();
 });
 it.each([[null,'unlinked'],['referencia-ajena','unlinked']])('descarta referencia ajena %s',async(reference,reason)=>{
  lookup.mockResolvedValue({kind:'found',payment:{...pay,externalReference:reference}});
  expect(await syncPayment(pay.id)).toEqual({kind:'ignored',reason});expect(createClient).not.toHaveBeenCalled();
 });
 it('otra moneda queda registrada como problema, sin monto en pesos',async()=>{
  lookup.mockResolvedValue({kind:'found',payment:{...pay,currency:'USD',amount:12.5}});rpc.mockResolvedValue({data:{result:'problem',problem:'moneda',status:'pending_payment'},error:null});
  expect(await syncPayment(pay.id)).toEqual({kind:'ignored',reason:'currency'});expect(rpc.mock.calls[0][1].p).toMatchObject({amount:null,currency:'USD',refunded:0});
 });
 it('no reintenta indefinidamente un pedido inexistente o un monto incompatible',async()=>{
  rpc.mockResolvedValueOnce({data:{result:'not_found'},error:null});
  expect(await syncPayment(pay.id)).toEqual({kind:'ignored',reason:'not_found'});
  rpc.mockResolvedValueOnce({data:{result:'problem',problem:'monto',status:'pending_payment'},error:null});
  expect(await syncPayment(pay.id)).toEqual({kind:'ignored',reason:'amount_mismatch'});
  rpc.mockResolvedValueOnce({data:null,error:{code:'22023',message:'payment_order_mismatch'}});
  expect(await syncPayment(pay.id)).toEqual({kind:'ignored',reason:'rejected_data'});
 });
 it.each([{code:'42501',message:'forbidden'},{code:'08006',message:'network'}])('conserva el evento si falla la base o su configuración: %j',async error=>{
  rpc.mockResolvedValue({data:null,error});expect(await syncPayment(pay.id)).toEqual({kind:'retry',reason:'storage'});
 });
 it('conserva el evento si falla la creación del cliente o no hay respuesta de la base',async()=>{
  createClient.mockRejectedValueOnce(new Error('detalle privado'));
  expect(await syncPayment(pay.id)).toEqual({kind:'retry',reason:'storage'});
  rpc.mockResolvedValue({data:null,error:null});expect(await syncPayment(pay.id)).toEqual({kind:'retry',reason:'storage'});
 });
});
