import {afterEach, describe, expect, it, vi} from 'vitest';
import {createPreference,credentialKind,getPayment,isTestAccount,refundPayment} from '../src/lib/mercadopago';

const payment = {id: 123456789, status: 'approved', external_reference: '11111111-1111-4111-8111-111111111111', transaction_amount: 28000, currency_id: 'CLP', date_last_updated: '2026-12-30T12:00:00.000-03:00'};
const extra={statusDetail:null,refunded:0,feeClp:null,netClp:null,method:'otro',liveMode:false,approvedAt:null,updatedAt:payment.date_last_updated,expiresAt:null};
const response = (data: unknown, status=200) => new Response(JSON.stringify(data), {status, headers: {'Content-Type':'application/json'}});
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});

describe('consulta del pago antes de confirmar la compra',()=>{
 it('rechaza identificadores inválidos sin consultar al proveedor',async()=>{
  const fetcher=vi.fn();vi.stubGlobal('fetch',fetcher);
  expect(await getPayment('../otro')).toEqual({kind:'ignored',reason:'invalid_id'});
  expect(fetcher).not.toHaveBeenCalled();
 });
 it('limita datos, tiempo de espera y redirecciones de la consulta',async()=>{
  const fetcher=vi.fn().mockResolvedValue(response({...payment,payer:{email:'privado@example.test'}}));
  vi.stubGlobal('fetch',fetcher);vi.stubEnv('MP_ACCESS_TOKEN','test-placeholder');
  expect(await getPayment('123456789')).toEqual({kind:'found',payment:{id:'123456789',status:'approved',externalReference:payment.external_reference,amount:28000,currency:'CLP',...extra}});
  const [url,options]=fetcher.mock.calls[0];
  expect(url).toBe('https://api.mercadopago.com/v1/payments/123456789');
  expect(options).toMatchObject({cache:'no-store',redirect:'error',headers:{Authorization:'Bearer test-placeholder'}});
  expect(options.signal).toBeInstanceOf(AbortSignal);
 });
 it('un pago inexistente se distingue de una falla del proveedor',async()=>{
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue(response({},404)));
  expect(await getPayment('123456789')).toEqual({kind:'ignored',reason:'not_found'});
 });
 it.each([401,403,429,500,503])('conserva la posibilidad de reintentar HTTP %s',async status=>{
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue(response({},status)));
  expect(await getPayment('123456789')).toEqual({kind:'retry'});
 });
 it('conserva el evento cuando hay fallo de red o respuesta no JSON',async()=>{
  vi.stubGlobal('fetch',vi.fn().mockRejectedValue(new Error('detalle privado')));
  expect(await getPayment('123456789')).toEqual({kind:'retry'});
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response('<html>error</html>')));
  expect(await getPayment('123456789')).toEqual({kind:'retry'});
 });
 it.each([null,{}, {...payment,id:987}, {...payment,id:9007199254740992}, {...payment,status:null}, {...payment,transaction_amount:28000.4}, {...payment,transaction_amount_refunded:10.5}, {...payment,date_last_updated:undefined}])('no confirma con datos inconsistentes: %j',async data=>{
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue(response(data)));
  expect(await getPayment('123456789')).toEqual({kind:'retry'});
 });
 it('conserva moneda y monto extranjeros para que la sincronización pueda descartarlos',async()=>{
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue(response({...payment,currency_id:'USD',transaction_amount:12.5})));
  expect(await getPayment('123456789')).toMatchObject({kind:'found',payment:{currency:'USD',amount:12.5}});
 });
 it('acepta pagos sin referencia de tienda para poder descartarlos sin reintentos',async()=>{
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue(response({...payment,external_reference:undefined})));
  expect(await getPayment('123456789')).toMatchObject({kind:'found',payment:{externalReference:null}});
 });
 it('lee comisión, neto, devoluciones y medio de pago en pesos enteros',async()=>{
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue(response({...payment,live_mode:true,payment_type_id:'credit_card',transaction_amount_refunded:8000,fee_details:[{amount:900.4,fee_payer:'collector'},{amount:500,fee_payer:'payer'}],transaction_details:{net_received_amount:27099.6}})));
  expect(await getPayment('123456789')).toMatchObject({payment:{liveMode:true,method:'credito',refunded:8000,feeClp:900,netClp:27100}});
 });
});

describe('cobro y devolución',()=>{
 const input={orderId:payment.external_reference,token:'abc',title:'Compra',totalClp:42000,email:'a@example.test',siteUrl:'https://example.test',expiresAt:'2026-12-30T15:00:00.123456+00:00'};
 it('manda el total entero, el vencimiento y una llave que cambia con cada intento',async()=>{
  const fetcher=vi.fn().mockImplementation(()=>Promise.resolve(response({id:'p',init_point:'https://pago.example.test/'})));vi.stubGlobal('fetch',fetcher);
  await createPreference(input);await createPreference(input);await createPreference({...input,expiresAt:'2026-12-30T16:00:00Z'});
  const keys=fetcher.mock.calls.map(c=>c[1].headers['X-Idempotency-Key']);expect(keys[0]).toBe(keys[1]);expect(keys[2]).not.toBe(keys[0]);
  expect(JSON.parse(fetcher.mock.calls[0][1].body)).toMatchObject({items:[{unit_price:42000,quantity:1,currency_id:'CLP'}],external_reference:payment.external_reference,expires:true,expiration_date_to:'2026-12-30T15:00:00.123+00:00'});
 });
 it.each([0,-1,28000.5,Number.NaN])('no abre un cobro por %s',async totalClp=>{await expect(createPreference({...input,totalClp})).rejects.toThrow('mp_preference_amount');});
 it('no acepta una dirección de pago sin https',async()=>{vi.stubGlobal('fetch',vi.fn().mockResolvedValue(response({id:'p',init_point:'javascript:alert(1)'})));await expect(createPreference(input)).rejects.toThrow('mp_preference_body');});
 it.each([[400,'refused'],[404,'refused'],[409,'unknown'],[429,'unknown'],[500,'unknown']])('devolución: HTTP %s es %s',async(status,kind)=>{vi.stubGlobal('fetch',vi.fn().mockResolvedValue(response({},status)));expect((await refundPayment('123',1000,'k')).kind).toBe(kind);});
 it.each([[{tags:['test_user']},true],[{tags:['normal']},false],[{},false]])('solo una cuenta marcada de prueba cuenta como prueba: %j',async(me,expected)=>{vi.stubEnv('MP_ACCESS_TOKEN','x');vi.stubGlobal('fetch',vi.fn().mockResolvedValue(response(me)));expect(await isTestAccount()).toBe(expected);});
 it('distingue por qué una credencial no sirve para probar',async()=>{
  const kind=async(status:number,me:unknown={})=>{vi.stubEnv('MP_ACCESS_TOKEN','x');vi.stubGlobal('fetch',vi.fn().mockResolvedValue(response(me,status)));return credentialKind();};
  expect([await kind(200,{tags:['test_user']}),await kind(200,{tags:['normal']}),await kind(401),await kind(500)]).toEqual(['prueba','no_es_de_prueba','rechazada','sin_respuesta']);
  vi.stubGlobal('fetch',vi.fn().mockRejectedValue(new Error('red')));expect(await credentialKind()).toBe('sin_respuesta');
  vi.stubEnv('MP_ACCESS_TOKEN','');expect(await credentialKind()).toBe('falta');
 });
});
