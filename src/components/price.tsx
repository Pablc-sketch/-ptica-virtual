/** Precio en la tipografía de la portada. La fuente no trae el signo $, así que se compone aparte. */
export function Price({ clp }: { clp: number }) {
  return <span className="price"><span className="price-sign">$</span>{clp.toLocaleString("es-CL")}</span>;
}
