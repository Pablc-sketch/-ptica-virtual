import type { Metadata } from "next";
import { Suspense } from "react";
import { savePrice, saveSettings } from "@/app/admin/panel-actions";
import { ActionForm } from "@/components/admin/action-form";
import { Empty, Loading, PageHead, Panel, Thumb } from "@/components/admin/ui";
import { getAdmin } from "@/lib/admin";
import { marginFor, SALE_LENSES } from "@/lib/admin/pricing";
import { clp } from "@/lib/format";

export const metadata: Metadata = { title: "Precios y costos" };
async function Prices() {
  const admin = await getAdmin(), [s, products] = await Promise.all([admin.settings(), admin.products()]);
  const fields: [string, string, number | null][] = [["lensBasico", "Cristal básico, el par", s.lensBasico], ["lensAntirreflejo", "Antirreflejo, el par", s.lensAntirreflejo], ["lensFiltroAzul", "Filtro luz azul, el par", s.lensFiltroAzul], ["packaging", "Empaque por pedido", s.packaging], ["shipping", "Envío que pagas tú", s.shipping]];
  const rows = products.filter((p) => p.status !== "archived");
  return (
    <>
      <Panel id="costos" title="Costos de cada venta" note="Lo que te cuesta a ti, en pesos y con IVA. Déjalo vacío si no lo sabes: el margen queda sin calcular en vez de salir inflado. Los cambios valen para los próximos pagos.">
        <ActionForm action={saveSettings} label="Guardar costos">
          <div className="pn-fields">{fields.map(([k, t, v]) => <label key={k} className="pn-field"><span>{t}</span><input name={k} inputMode="numeric" defaultValue={v ?? ""} /></label>)}
            <label className="pn-field"><span>Comisión de pago (%)</span><input name="fee" inputMode="decimal" defaultValue={s.feeBp === null ? "" : (s.feeBp / 100).toLocaleString("es-CL")} /><small>Con IVA, como la cobra Mercado Pago</small></label>
            <label className="pn-field"><span>Tope mensual de créditos 3D</span><input name="creditCap" inputMode="numeric" required defaultValue={s.creditCap} /></label>
            <label className="pn-field"><span>Valor de un crédito 3D</span><input name="creditClp" inputMode="numeric" defaultValue={s.creditClp ?? ""} /><small>Precio de tu plan dividido en sus créditos</small></label></div>
        </ActionForm>
      </Panel>
      <Panel id="precios" title="Precio y margen por marco" note="El precio es el del par con cristal básico, o el del lente de sol completo. Antirreflejo suma $10.000 y filtro azul $20.000: ese recargo está fijo en la tienda.">
        {rows.length ? <ul className="pn-stock pn-prices">{rows.map((p) => {
          const lenses = p.use === "solar" ? ([null] as const) : SALE_LENSES;
          return <li key={p.id}><div className="pn-price"><Thumb src={p.image} /><div><strong>{p.name}</strong><span className="pn-block pn-small pn-soft">{p.use === "solar" ? "Lente de sol" : "Óptico"}{p.status === "draft" ? ", borrador" : ""}</span></div>
            <dl className="pn-margins">{lenses.map((l) => { const m = marginFor(p, l, s); return <div key={l ?? "sol"}><dt>{l === null ? "Te deja" : l === "basico" ? "Básico" : l === "antirreflejo" ? "Antirreflejo" : "Filtro azul"}</dt><dd className={m !== null && m < 0 ? "pn-bad" : ""}>{m === null ? "Falta costo" : clp(m)}</dd></div>; })}</dl>
            <ActionForm action={savePrice.bind(null, p.id)} label="Guardar" tone="quiet" className="pn-inline"><label className="pn-field"><span>Precio</span><input name="price" inputMode="numeric" defaultValue={p.pairPriceClp ?? ""} /></label><label className="pn-field"><span>Costo del marco</span><input name="cost" inputMode="numeric" defaultValue={p.frameCostClp ?? ""} /></label></ActionForm></div></li>; })}</ul>
          : <Empty title="Aún no hay marcos" />}
      </Panel>
    </>
  );
}
export default function PreciosPage() {
  return <><PageHead title="Precios y costos" note="Al guardar, el precio cambia de inmediato en la tienda." /><Suspense fallback={<Loading />}><Prices /></Suspense></>;
}
