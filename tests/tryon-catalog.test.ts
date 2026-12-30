import {describe,it,expect} from 'vitest';
import {tryOnFrames,initialTryOnFrame} from '../src/lib/tryon-catalog';
import {compareFrameIdentity,type FrameIdentity} from '../src/lib/frame-identity';
import type {CatalogProduct} from '../src/lib/catalog-types';
const p=(id:string):CatalogProduct=>({id,slug:id,name:id,sku:null,brand:null,description:null,priceClp:null,frameShape:null,material:null,color:'Negro',gender:null,lensWidthMm:null,bridgeMm:null,templeMm:null,images:[{url:`/products/${id}.webp`,alt:id}],modelUrl:null});
const front=(url:string)=>({url:`/products/${url}.webp`,alt:url});
describe('marcos del probador',()=>{
 it('solo entran los que tienen un frente recortado',()=>{expect(tryOnFrames([p('inventado')])).toEqual([]);expect(tryOnFrames([{...p('x'),images:[]}])).toEqual([]);});
 it('cada color lleva su propio frente y respeta el enlace',()=>{
  const oslo={...p('oslo'),variants:[{id:'n',name:'Negro',hex:'#000',hex2:null,front:front('optico-oslo-negro')},{id:'l',name:'Lila',hex:'#ccc',hex2:null,front:front('optico-oslo-lila-translucido')},{id:'s',name:'Sin foto',hex:'#fff',hex2:null,front:null}]};
  const riva={...p('riva'),use:'solar' as const,images:[front('sol-riva-negro-frente')]},frames=tryOnFrames([oslo,riva]);
  expect(frames.map(f=>f.cut.src)).toEqual(['/tryon/marcos/optico-oslo-negro.webp','/tryon/marcos/optico-oslo-lila-translucido.webp','/tryon/marcos/sol-riva-negro-frente.webp']);
  expect(initialTryOnFrame(frames,'oslo','l')?.color).toBe('Lila');expect(initialTryOnFrame(frames,'riva','no')?.slug).toBe('riva');expect(initialTryOnFrame(frames,'nada')?.slug).toBe('oslo');
 });
 it('usa las medidas del marco y avisa cuando no las tiene',()=>{
  const [a]=tryOnFrames([{...p('a'),images:[front('ambar')],lensWidthMm:53,bridgeMm:16}]),[b]=tryOnFrames([{...p('b'),images:[front('ambar')]}]);
  expect([a.widthMm,a.measured]).toEqual([138,true]);expect(b.measured).toBe(false);
 });
});
const identity:FrameIdentity={manufacturer:'Fabricante de prueba',modelReference:'MODELO-A',shape:'Rectangular',material:'Metal',construction:'Semi al aire',bridgeDesign:'Simple',hingeDesign:'Estándar',lensWidthMm:52,bridgeMm:18,templeMm:140,evidenceVerified:true};
describe('criterios conservadores de identidad',()=>{
 it('solo permite agrupar con identidad, construcción y medidas verificadas',()=>expect(compareFrameIdentity(identity,{...identity})).toEqual({decision:'same-model',reasons:[]}));
 it.each(['modelReference','shape','material','construction','bridgeDesign','hingeDesign'] as const)('separa por diferencia en %s',key=>expect(compareFrameIdentity(identity,{...identity,[key]:'Distinto'}).decision).toBe('separate'));
 it.each(['lensWidthMm','bridgeMm','templeMm'] as const)('separa por diferencia en %s',key=>expect(compareFrameIdentity(identity,{...identity,[key]:99}).decision).toBe('separate'));
 it('exige revisión cuando faltan datos, aunque color y apariencia parezcan iguales',()=>{
  expect(compareFrameIdentity({},{}).decision).toBe('review');
  expect(compareFrameIdentity(identity,{...identity,evidenceVerified:false}).decision).toBe('review');
  expect(compareFrameIdentity(identity,{...identity,modelReference:undefined}).decision).toBe('review');
 });
});
