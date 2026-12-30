import { Suspense } from "react";
import { requireAdmin } from "@/lib/auth";
import { DemoClosed, Loading, PageHead } from "@/components/admin/ui";
import { demoMode } from "@/lib/admin/demo-mode";
import { createProduct } from "@/app/admin/actions";

async function Form({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (demoMode()) return <DemoClosed>En la versión de prueba no se crean marcos.</DemoClosed>;
  await requireAdmin();
  const { error } = await searchParams;
  return (
    <form action={createProduct} className="flex max-w-lg flex-col gap-3">
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <label>Nombre<input name="name" required maxLength={120} className="field mt-1" /></label>
      <label>Identificador de tienda<input name="sku" required maxLength={80} className="field mt-1" /></label>
      <label>Solo marco (CLP, opcional)<input name="price_clp" type="number" min={1} step={1} className="field mt-1" /></label>
      <p className="text-sm text-muted">Se crea como borrador. Para publicar necesita código real, una foto verificada y precio mayor a 0.</p>
      <button className="btn self-start">Crear borrador</button>
    </form>
  );
}

export default function NuevoPage({ searchParams }: PageProps<"/admin/productos/nuevo">) {
  return (
    <>
      <PageHead title="Nuevo marco" />
      <Suspense fallback={<Loading />}><Form searchParams={searchParams} /></Suspense>
    </>
  );
}
