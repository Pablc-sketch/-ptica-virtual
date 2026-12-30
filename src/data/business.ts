// Datos legales del vendedor. La norma de comercio electrónico pide mostrarlos: sin ellos no se abre la venta.
// null = todavía no lo tenemos. En las versiones de prueba se ve "por completar"; en producción se omite.
export const BUSINESS = {
  name: "Óptica Global",
  whatsapp: "56975512281",
  legalName: null as string | null,
  rut: null as string | null,
  address: null as string | null,
  email: null as string | null,
  /** Autorización sanitaria de la óptica que fabrica o responde por los lentes con receta. */
  permit: null as string | null,
};
export const missingBusiness = () => (["legalName", "rut", "address", "email", "permit"] as const).filter((k) => !BUSINESS[k]);
