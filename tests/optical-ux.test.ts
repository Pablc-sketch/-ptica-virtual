import {it,expect} from 'vitest';
import {requiresNearReview} from '../src/lib/prescription-input';
import {supportedTint} from '../src/lib/lens-treatments';
it('normaliza un verde polarizado al elegir fotocromático sin alterar café',()=>{expect(supportedTint('photo','verde')).toBe('gris');expect(supportedTint('photo','cafe')).toBe('cafe');expect(supportedTint('polar','verde')).toBe('verde');});
it('receta de cerca con ADD exige revisión; nunca convierte ESF silenciosamente',()=>{expect(requiresNearReview('near',[{sign:'+',magnitude:'2.00'}])).toBe(true);expect(requiresNearReview('near',[{sign:'',magnitude:''}])).toBe(false);expect(requiresNearReview('distance',[{sign:'+',magnitude:'2.00'}])).toBe(false);expect(requiresNearReview('near',[{sign:'',magnitude:'2.00'}])).toBe(true);});
