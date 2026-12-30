import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ModelForm } from "@/components/admin/model-form";
import { Loading, PageHead, Panel } from "@/components/admin/ui";
import { getAdmin } from "@/lib/admin";
import { meshyConnected } from "@/lib/admin/meshy";

export const metadata: Metadata = { title: "Crear modelo 3D" };
async function New({ searchParams }: { searchParams: PageProps<"/admin/modelos/nuevo">["searchParams"] }) {
  const { marco } = await searchParams, admin = await getAdmin(), [products, s] = await Promise.all([admin.products(), admin.settings()]);
  const frames = products.filter((p) => p.status !== "archived").map((p) => ({ id: p.id, name: p.name, colors: p.variants.map((v) => ({ id: v.id, name: v.name })), mm: p.mm }));
  return <Panel id="nuevo" title="Archivo o fotos" note={admin.demo ? "Aquí tus archivos se revisan en tu equipo y no se suben a ninguna parte." : undefined}><ModelForm frames={frames} demo={admin.demo} connected={admin.demo || meshyConnected()} creditClp={s.creditClp} initial={frames.some((f) => f.id === marco) ? String(marco) : undefined} /></Panel>;
}
export default function NuevoModeloPage({ searchParams }: PageProps<"/admin/modelos/nuevo">) {
  return <><p className="pn-back"><Link href="/admin/modelos">Volver al motor 3D</Link></p><PageHead title="Crear modelo" /><Suspense fallback={<Loading />}><New searchParams={searchParams} /></Suspense></>;
}
