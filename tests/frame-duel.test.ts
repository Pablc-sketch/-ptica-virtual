import {describe,expect,it} from 'vitest';
import {DUEL_ROUNDS,mixShapes,pickSide,startDuel} from '../src/lib/frame-duel';
import type {CatalogProduct} from '../src/lib/catalog-types';

const frame=(id:string,frameShape:string)=>({id,slug:id,name:id,frameShape} as CatalogProduct);
const pool=['a','b','c','d','e','f','g'].map((id,i)=>frame(id,i<4?'Redondo':'Rectangular'));

describe('duelo de marcos',()=>{
 it('enfrenta formas distintas y no pierde marcos',()=>{
  const mixed=mixShapes(pool);
  expect(mixed).toHaveLength(pool.length);
  expect(mixed[0].frameShape).not.toBe(mixed[1].frameShape);
 });
 it('mantiene al elegido en su lado y termina en la última ronda',()=>{
  let d=startDuel(pool)!;
  const first=d.pair[1];
  for(let i=0;i<DUEL_ROUNDS;i++)d=pickSide(d,1);
  expect(d.winner?.id).toBe(first.id);
  expect(d.liked).toHaveLength(1);
 });
 it('termina antes si se acaban los marcos y no parte con uno solo',()=>{
  expect(pickSide(startDuel(pool.slice(0,2))!,0).winner).not.toBeNull();
  expect(startDuel(pool.slice(0,1))).toBeNull();
 });
});
