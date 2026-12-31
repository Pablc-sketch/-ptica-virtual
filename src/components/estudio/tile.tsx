import Link from "next/link";
import type { CSSProperties } from "react";
import { FramePhoto } from "./frame-photo";

/** Marco sobre su fondo. Al pasar el puntero muestra la parte de atrás, si hay foto. */
export function Tile({ href, name, detail, price, tone, front, back, alt, sizes, className = "" }: {
  href: string; name: string; detail: string | null; price: string; tone: string; front: string; back?: string | null; alt: string; sizes: string; className?: string;
}) {
  return (
    <Link href={href} className={`tl ${back ? "has-back" : ""} ${className}`}>
      <span className="tl-stage" style={{ "--tone": tone } as CSSProperties}>
        <FramePhoto src={front} alt={alt} sizes={sizes} className="tl-front" />
        {back && <FramePhoto src={back} alt="" sizes={sizes} className="tl-back" />}
      </span>
      <span className="tl-meta"><strong>{name}</strong><span>{price}</span>{detail && <small>{detail}</small>}</span>
    </Link>
  );
}
