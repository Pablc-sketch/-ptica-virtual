import { getAdmin } from "@/lib/admin";

// Avance de un trabajo 3D. Al terminar, el servidor descarga el modelo de Meshy y lo guarda en privado.
export async function GET(_: Request, { params }: RouteContext<"/api/admin/modelos/[id]">) {
  const { id } = await params, admin = await getAdmin();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ error: "not_found" }, { status: 404 });
  const j = await admin.refreshJob(id);
  return j ? Response.json({ status: j.status, progress: j.progress }, { headers: { "Cache-Control": "private, no-store" } }) : Response.json({ error: "not_found" }, { status: 404 });
}
