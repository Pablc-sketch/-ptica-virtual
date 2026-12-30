"use client";
import { useEffect, useId, useRef, useState } from "react";
import { clp } from "@/lib/format";
import type { Bucket } from "@/lib/admin/analytics";

type Metric = "sales" | "margin" | "orders";
const NAME: Record<Metric, string> = { sales: "Ventas", margin: "Margen", orders: "Pedidos" };
const H = 220, L = 62, B = 24, T = 14;

function ticks(max: number): number[] {
  if (max <= 0) return [0];
  const raw = max / 3, p = 10 ** Math.floor(Math.log10(raw)), step = Math.max(1, ([1, 2, 2.5, 5, 10].find((m) => m * p >= raw) ?? 10) * p);
  const out: number[] = [];
  for (let v = 0; v < max + step * 0.999; v += step) out.push(Math.round(v));
  return out;
}
const axis = (v: number, m: Metric) => (m === "orders" ? String(v) : v === 0 ? "$0" : `$${(v / 1000).toLocaleString("es-CL")} mil`);

export function BarChart({ data }: { data: Bucket[] }) {
  const [metric, setMetric] = useState<Metric>("sales"), [on, setOn] = useState<number | null>(null), [W, setW] = useState(720), box = useRef<HTMLDivElement>(null), id = useId();
  // El dibujo mide lo mismo que su caja: así los números del eje se leen igual en celular y computador.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const o = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width))));
    o.observe(el);
    return () => o.disconnect();
  }, []);
  const show = (d: Bucket) => {
    const v = d[metric];
    if (metric === "orders") return `${v} ${v === 1 ? "pedido" : "pedidos"}`;
    if (metric === "margin" && d.uncosted) return `${v === null ? "Sin costos cargados" : clp(v)} (${d.uncosted} ${d.uncosted === 1 ? "pedido" : "pedidos"} sin costo)`;
    return clp(v ?? 0);
  };
  const marks = ticks(Math.max(...data.map((d) => d[metric] ?? 0), 0)), top = marks[marks.length - 1] || 1;
  const slot = (W - L) / data.length, bw = Math.min(24, Math.max(3, slot - 3)), y = (v: number) => T + (H - T - B) * (1 - Math.max(0, v) / top);
  const every = Math.ceil(data.length / Math.max(3, Math.min(8, Math.floor((W - L) / 68)))), cur = on === null ? null : data[on];
  return (
    <div className="pn-chart" ref={box}>
      <div className="pn-seg" role="group" aria-label="Qué mostrar">{(Object.keys(NAME) as Metric[]).map((m) => <button key={m} type="button" aria-pressed={metric === m} onClick={() => setMetric(m)}>{NAME[m]}</button>)}</div>
      <p className="pn-chart-read" aria-live="polite">{cur ? <><strong>{show(cur)}</strong> {cur.label}</> : <>Toca una barra para ver su valor</>}</p>
      <svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label={`${NAME[metric]} por período`} onPointerLeave={() => setOn(null)}>
        {marks.map((v) => <g key={v}><line x1={L} x2={W} y1={y(v)} y2={y(v)} className="pn-grid" /><text x={L - 8} y={y(v) + 4} textAnchor="end">{axis(v, metric)}</text></g>)}
        {data.map((d, i) => {
          const x = L + slot * i + (slot - bw) / 2, h = H - B - y(d[metric] ?? 0), r = Math.min(4, bw / 2, h);
          return (
            <g key={d.key}>
              {h > 0 && <path d={`M${x} ${H - B}v${-(h - r)}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}v${h - r}z`} className={on === null || on === i ? "pn-bar" : "pn-bar pn-dim"} />}
              <rect x={L + slot * i} y={0} width={slot} height={H - B} fill="transparent" tabIndex={0} role="img" aria-label={`${d.label}: ${show(d)}`} onPointerEnter={() => setOn(i)} onPointerDown={() => setOn(i)} onFocus={() => setOn(i)} onBlur={() => setOn(null)} />
              {i % every === 0 && <text x={L + slot * i + slot / 2} y={H - 6} textAnchor="middle">{d.label.replace("Semana del ", "")}</text>}
            </g>
          );
        })}
      </svg>
      <details className="pn-more"><summary>Ver en tabla</summary>
        <div className="pn-scroll"><table aria-labelledby={id}><caption id={id} className="sr-only">Ventas, margen y pedidos por período</caption><thead><tr><th>Período</th><th className="num">Ventas</th><th className="num">Margen</th><th className="num">Pedidos</th></tr></thead>
          <tbody>{data.filter((d) => d.orders).map((d) => <tr key={d.key}><td>{d.label}</td><td className="num">{clp(d.sales)}</td><td className="num">{d.margin === null ? "Falta costo" : clp(d.margin)}{d.margin !== null && d.uncosted > 0 && <small>sin {d.uncosted} por costo</small>}</td><td className="num">{d.orders}</td></tr>)}</tbody></table></div>
      </details>
    </div>
  );
}
