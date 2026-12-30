/** Marca visible de las vistas de prueba: nadie debe creer que está comprando. */
export function DemoNotice() {
  return <p role="note" className="mb-6 border-2 border-ink bg-white p-3 text-sm"><strong>Compra de prueba.</strong> No se cobra nada ni se guarda un pedido real. El valor del despacho es un ejemplo.</p>;
}
