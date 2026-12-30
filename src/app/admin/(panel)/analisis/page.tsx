import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BarChart } from "@/components/admin/bar-chart";
import { Empty, Loading, PageHead, Panel } from "@/components/admin/ui";
import { getAdmin } from "@/lib/admin";
import { analyse, change, type Ranked } from "@/lib/admin/analytics";
import { PERIODS, rangeFor, shortDay } from "@/lib/admin/dates";
import { STATUS_LABEL } from "@/lib/admin/order-status";
import { EVENT_LABEL, funnel } from "@/lib/admin/funnel";
import { clp } from "@/lib/format";

export const metadata: Metadata = { title: "Análisis" };
const pct = (v: number) => `${(v * 100).toLocaleString("es-CL", { maximumFractionDigits: 1 })} %`;

function Delta({ now, before, points }: { now: number | null; before: number | null; points?: boolean }) {
  if (points) { if (now === null || before === null) return <p>Sin período anterior</p>; const d = Math.round((now - before) * 1000) / 10; return <p><span className={d < 0 ? "pn-bad" : d > 0 ? "pn-good" : ""}>{d > 0 ? "+" : d < 0 ? "−" : ""}{Math.abs(d).toLocaleString("es-CL")} puntos</span> vs. antes</p>; }
  const c = change(now, before);
  return <p>{c === null ? "Sin período anterior" : <><span className={c < 0 ? "pn-bad" : c > 0 ? "pn-good" : ""}>{c > 0 ? "+" : c < 0 ? "−" : ""}{pct(Math.abs(c))}</span> vs. antes</>}</p>;
}
function Rank({ rows, max = 6 }: { rows: Ranked[]; max?: number }) {
  const top = rows[0]?.units ?? 1;
  return <ol className="pn-rank">{rows.slice(0, max).map((r) => <li key={r.key}><div><strong>{r.label}</strong><span>{r.units} {r.units === 1 ? "unidad" : "unidades"}, {clp(r.sales)}</span></div><i style={{ width: `${(r.units / top) * 100}%` }} /></li>)}</ol>;
}

async function Analysis({ searchParams }: { searchParams: PageProps<"/admin/analisis">["searchParams"] }) {
  const { periodo } = await searchParams;
  const admin = await getAdmin(), range = rangeFor(typeof periodo === "string" ? periodo : undefined, new Date());
  const [orders, visits] = await Promise.all([admin.orders(`${range.prevFrom}T00:00:00.000Z`), admin.events(range.from, range.to)]), a = analyse(orders, range), t = a.now, b = a.hasBefore ? a.before : null, way = funnel(visits, range, t.orders);
  return (
    <>
      <nav className="pn-seg pn-tabs" aria-label="Período">{PERIODS.map((p) => <Link key={p.key} href={`/admin/analisis?periodo=${p.key}`} aria-current={p.key === range.key ? "page" : undefined}>{p.label}</Link>)}</nav>
      <p className="pn-soft pn-small pn-range">Del {shortDay(range.from)} al {shortDay(range.to)}, comparado con los {range.days} días anteriores.</p>
      {!a.created && !t.orders ? <Empty title="No hay pedidos en este período">{orders.length ? "Prueba con un período más largo." : "Las ventas, el margen y los marcos más pedidos aparecerán aquí con tu primer pedido pagado."}</Empty> : <>
        <dl className="pn-figs">
          <div className="pn-fig"><dt>Ventas</dt><dd>{clp(t.sales)}</dd><Delta now={t.sales} before={b?.sales ?? null} /></div>
          <div className="pn-fig"><dt>Pedidos pagados</dt><dd>{t.orders}</dd><Delta now={t.orders} before={b?.orders ?? null} /></div>
          <div className="pn-fig"><dt>Compra promedio</dt><dd>{t.average === null ? "Sin datos" : clp(t.average)}</dd><Delta now={t.average} before={b?.average ?? null} /></div>
          <div className="pn-fig"><dt>Margen</dt><dd>{t.margin === null ? "Sin datos" : clp(t.margin)}</dd>{t.marginPct === null ? <p>Faltan costos</p> : <p>{pct(t.marginPct)} de lo vendido</p>}</div>
        </dl>
        {t.uncosted > 0 && <p className="pn-callout">{t.uncosted} de {t.orders} pedidos no tienen todos sus costos, así que no entran en el margen. <Link href="/admin/precios">Completa los costos</Link> para los próximos, o corrige cada pedido.</p>}
        <Panel id="serie" title="En el tiempo" note="Margen antes de impuestos: descuenta marco, cristales, empaque, envío y comisión de pago."><BarChart data={a.series} /></Panel>
        <div className="pn-two pn-even">
          <Panel id="top" title="Marcos más vendidos">{a.frames.length ? <Rank rows={a.frames} /> : <Empty title="Sin ventas pagadas" />}</Panel>
          <Panel id="cristales" title="Qué cristales eligen">{a.lenses.length ? <Rank rows={a.lenses} /> : <Empty title="Sin ventas pagadas" />}</Panel>
          <Panel id="comunas" title="A dónde despachas">{a.comunas.length ? <Rank rows={a.comunas} /> : <Empty title="Sin ventas pagadas" />}</Panel>
          <Panel id="estados" title="En qué quedaron" note={`${a.created} ${a.created === 1 ? "pedido creado" : "pedidos creados"} en el período.`}>
            <dl className="pn-sum">{a.statuses.filter((x) => x.count).map((x) => <div key={x.status}><dt>{STATUS_LABEL[x.status]}</dt><dd>{x.count}</dd></div>)}
              <div><dt>Terminan pagando</dt><dd>{a.paidOfCreated === null ? "Sin datos" : pct(a.paidOfCreated)}</dd></div><div><dt>Días entre pago y despacho</dt><dd>{a.daysToShip === null ? "Sin despachos" : a.daysToShip.toLocaleString("es-CL")}</dd></div></dl>
          </Panel>
        </div></>}
      <Panel id="camino" title="De la visita a la compra" note="Personas distintas por día, sin cookies de publicidad ni datos personales. Las compras se cuentan desde los pedidos pagados: recargar la página no suma otra.">
        {way.empty ? <Empty title="Sin visitas registradas">Se empiezan a contar cuando la tienda nueva esté publicada.</Empty> : <>
          <ol className="pn-funnel">{way.steps.map((s) => <li key={s.kind}><span>{EVENT_LABEL[s.kind]}</span><b>{s.people.toLocaleString("es-CL")}</b><i style={{ width: `${Math.max(0.6, (s.ofVisits ?? 1) * 100)}%` }} /><small>{s.ofPrevious === null ? "" : `${pct(s.ofPrevious)} del paso anterior`}</small></li>)}</ol>
          <p className="pn-soft pn-small">{way.tryOn.toLocaleString("es-CL")} usaron el probador{way.steps[1].people ? `, ${pct(way.tryOn / way.steps[1].people)} de quienes vieron un marco` : ""}.</p></>}
      </Panel>
    </>
  );
}
export default function AnalisisPage({ searchParams }: PageProps<"/admin/analisis">) {
  return <><PageHead title="Análisis" /><Suspense fallback={<Loading />}><Analysis searchParams={searchParams} /></Suspense></>;
}
