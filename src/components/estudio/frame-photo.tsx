import Image from "next/image";
import { studioPhoto } from "@/lib/studio";

/** Foto de estudio del marco, multiplicada sobre el fondo del contenedor. */
export function FramePhoto({ src, alt, sizes, className = "", priority = false, zoom, style }: { src: string; alt: string; sizes: string; className?: string; priority?: boolean; zoom?: boolean; style?: React.CSSProperties }) {
  const s = studioPhoto(src);
  return <Image src={s?.url ?? src} alt={alt} width={s?.width ?? 1440} height={s?.height ?? 960} sizes={sizes} priority={priority} quality={zoom ? 90 : 82} className={`fp ${className}`} draggable={false} style={style} />;
}
