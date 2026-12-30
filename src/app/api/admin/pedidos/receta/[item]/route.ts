import { getAdmin } from "@/lib/admin";
import { isUuid } from "@/lib/checkout/pricing";

// La foto o PDF de una receta. Exige sesión de administración en cada apertura, y la base anota quién la vio. No existe un enlace que se pueda reenviar.
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; frame-ancestors 'none'" };
export async function GET(_: Request, { params }: { params: Promise<{ item: string }> }) {
  const { item } = await params, admin = await getAdmin(), f = isUuid(item) ? await admin.orderRxFile(item) : null;
  if (!f) return new Response("Esa receta ya no está.", { status: 404, headers: { ...headers, "Content-Type": "text/plain; charset=utf-8" } });
  return new Response(new Uint8Array(f.bytes), { headers: { ...headers, "Content-Type": f.mime, "Content-Disposition": `inline; filename="receta.${f.mime.split("/")[1]}"` } });
}
