import Image from "next/image";
import type { ReactNode } from "react";
import { BUSINESS } from "@/data/business";

export function Info({ title, intro, toc, photo, children }: { title: string; photo?: { url: string; alt: string; at?: string }; intro?: ReactNode; toc?: [string, string][]; children: ReactNode }) {
  return (
    <main className="st">
      <header className="wrap pg-head"><h1>{title}</h1>{intro && <p>{intro}</p>}</header>
      <div className={`wrap in ${toc ? "has-toc" : photo ? "has-photo" : ""}`}>
        {toc && <nav aria-label="En esta página"><ul>{toc.map(([id, t]) => <li key={id}><a href={`#${id}`}>{t}</a></li>)}</ul></nav>}
        <div className="in-text">{children}</div>
        {photo && <figure className="in-photo"><Image src={photo.url} alt={photo.alt} fill sizes="(max-width: 960px) 100vw, 40vw" style={{ objectPosition: photo.at }} /><figcaption>Imagen ambientada</figcaption></figure>}
      </div>
    </main>
  );
}
export const wa = (text: string) => `https://wa.me/${BUSINESS.whatsapp}?text=${encodeURIComponent(text)}`;

const LABEL = { legalName: "Razón social", rut: "RUT", address: "Domicilio", email: "Correo", permit: "Autorización sanitaria" } as const;
/** Ficha del vendedor. Lo que falta se marca en las pruebas y no se inventa. */
export function Seller() {
  const live = process.env.VERCEL_ENV === "production";
  const rows = (Object.keys(LABEL) as (keyof typeof LABEL)[]).filter((k) => BUSINESS[k] || !live);
  return (
    <dl className="in-seller">
      <div><dt>Nombre</dt><dd>{BUSINESS.name}</dd></div>
      {rows.map((k) => <div key={k}><dt>{LABEL[k]}</dt><dd>{BUSINESS[k] ?? <mark>Por completar</mark>}</dd></div>)}
      <div><dt>WhatsApp</dt><dd><a className="lnk" href={wa("Hola, tengo una consulta.")}>+56 9 7551 2281</a></dd></div>
    </dl>
  );
}
