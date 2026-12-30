import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Tile } from "@/components/estudio/tile";
import { getPublishedProducts } from "@/lib/catalog";
import { productPrice } from "@/lib/product-price";
import { getSiteContent } from "@/lib/site-content";
import { TONES, toneFor } from "@/lib/studio";

type Props = PageProps<"/colecciones/[slug]">;
const find = async (slug: string) => (await getSiteContent()).collections.find((c) => c.slug === slug && c.visible);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = await find((await params).slug);
  return c ? { title: c.title, description: c.text } : {};
}

async function Collection({ params }: Pick<Props, "params">) {
  const c = await find((await params).slug);
  if (!c) notFound();
  const all = await getPublishedProducts().catch(() => []);
  const products = c.productSlugs.flatMap((s) => all.filter((p) => p.slug === s));
  return (
    <>
      <header className="cl-head">
        <Image src={c.cover.src} alt={c.cover.alt} fill priority sizes="(max-width: 620px) 280vw, 100vw" style={{ objectPosition: `${c.cover.focal[0]}% ${c.cover.focal[1]}%` }} />
        <div className="wrap"><h1>{c.title}</h1><p>{c.text}</p></div>
        {c.cover.staged && <small>Imagen ambientada</small>}
      </header>
      <section className="wrap cl-grid" aria-label={`Colección ${c.title}`}>
        {products.flatMap((p) => {
          const name = p.name.split(" · ")[0], colors = (p.variants ?? []).filter((v) => v.front);
          const looks = colors.length ? colors.map((v) => ({ key: v.id, href: `/marcos/${p.slug}?color=${v.id}`, color: v.name, front: v.front!, back: v.back })) : [{ key: p.id, href: `/marcos/${p.slug}`, color: p.color, front: p.images[0], back: null }];
          return looks.map((l) => <Tile key={l.key} href={l.href} name={name} detail={l.color} price={productPrice(p).text} tone={TONES[toneFor(l.color)]} front={l.front.url} back={l.back?.url} alt={l.front.alt} sizes="(max-width: 760px) 100vw, 45vw" />);
        })}
      </section>
      <p className="wrap cl-more"><Link href="/marcos" className="btn-line">Ver todos los marcos</Link></p>
    </>
  );
}
export default function CollectionPage({ params }: Props) {
  return <main className="st"><Suspense fallback={<p className="wrap pv-wait" role="status">Cargando la colección…</p>}><Collection params={params} /></Suspense></main>;
}
