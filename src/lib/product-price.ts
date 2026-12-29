import { clp } from './format';
import { STARTING_EXTRA_CLP } from './store-price';

export type ProductPricing = {priceClp: number | null; pairBasePriceClp?: number | null; use?: 'optical' | 'solar'};
export function productPrice(p: ProductPricing): { amount: number | null; label: string; text: string } {
  if (p.pairBasePriceClp != null && Number.isSafeInteger(p.pairBasePriceClp) && p.pairBasePriceClp > 0)
  {
    const amount=p.use==='solar'?p.pairBasePriceClp:p.pairBasePriceClp+STARTING_EXTRA_CLP;
    return {amount,label:p.use==='solar'?'el par, con sus cristales de sol':'marco y cristales con antirreflejo',text:`Desde ${clp(amount)}`};
  }
  if (p.priceClp != null && Number.isSafeInteger(p.priceClp) && p.priceClp > 0)
    return {amount:p.priceClp,label:'solo marco',text:clp(p.priceClp)};
  return {amount:null,label:'',text:'Precio por confirmar'};
}
