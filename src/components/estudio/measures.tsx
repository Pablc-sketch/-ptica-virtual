import Image from "next/image";

/** Medidas dibujadas sobre el frente del marco. Solo se usa con medidas anotadas del marco físico. */
export function Measures({ src, name, lens, bridge, temple }: { src: string; name: string; lens: number; bridge: number; temple: number }) {
  return (
    <figure className="ms">
      <div className="ms-front">
        <Image src={src} alt={`Frente del marco ${name}`} width={1200} height={389} sizes="(max-width: 760px) 90vw, 560px" />
        <span style={{ left: "8.2%", width: "35%" }}><b>{lens} mm</b></span>
        <span style={{ left: "43.2%", width: "13.6%" }}><b>{bridge} mm</b></span>
      </div>
      <figcaption>
        <span><b>{lens} mm</b> Ancho del cristal</span>
        <span><b>{bridge} mm</b> Puente, donde apoya la nariz</span>
        <span><b>{temple} mm</b> Largo de la varilla</span>
      </figcaption>
    </figure>
  );
}
