import Image from 'next/image';
import Link from 'next/link';
import {Suspense} from 'react';
import {getPublishedProducts} from '@/lib/catalog';
import {CatalogClient} from '@/components/catalog-client';
import {clp} from '@/lib/format';
import {SCREEN_LENSES} from '@/lib/screen-lenses';
export const metadata={title:'Lentes para pantallas · Sin aumento',description:'Tu estilo también frente a la pantalla. Marco + cristales con filtro de luz azul sin aumento, desde $38.000. Elige tu marco sin enviar receta.'};
async function Frames(){
 let products;
 try{products=await getPublishedProducts();}catch{return <p role="alert">No pudimos cargar los marcos. <Link href="/sin-aumento">Reintentar</Link></p>;}
 return <CatalogClient products={products} screen/>;
}
export default function Page(){return <main className="container-page py-10">
 <section className="screen-hero" aria-labelledby="screen-title">
  <div className="screen-hero-copy">
   <h1 id="screen-title">¿Todo el día en el computador?</h1>
   <p>Lentes con filtro azul y sin aumento. Eliges el marco y listo, no necesitas receta.</p>
   <p className="screen-hero-price"><span>El par completo desde</span><strong>{clp(SCREEN_LENSES.fromClp)}</strong></p>
   
   <a href="#elige-tu-marco" className="btn mt-5">Elegir mi marco</a>
  </div>
  <div className="screen-hero-photo"><Image src="/products/ctx-optico-oslo-1.webp" alt="Marco Oslo negro sobre un escritorio, junto a un computador. Imagen ambientada" fill priority sizes="(min-width:768px) 45vw,100vw" className="object-cover"/><span className="screens-tag">Imagen ambientada</span></div>
 </section>
 <section id="elige-tu-marco" className="screen-collection" aria-labelledby="screen-frames-title"><h2 id="screen-frames-title" className="text-3xl mt-3 mb-5">Elige tu marco</h2>
  <Suspense fallback={<p role="status">Cargando marcos…</p>}><Frames/></Suspense>
 </section>
 <section className="screen-prescription-note"><h2 className="text-2xl">¿Ya usas lentes con aumento?</h2><p>El filtro azul también se puede hacer con tu receta.</p><Link href="/marcos" className="arrow-link">Ver lentes con receta</Link></section>
</main>;}
