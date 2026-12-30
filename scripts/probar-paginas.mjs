// Recorre la compra de prueba por HTTP, sin navegador: carrito, formulario, simulador y pedido. Uso: node scripts/probar-paginas.mjs
// Levanta la tienda compilada contra un catálogo inventado; no se conecta a Supabase ni a Mercado Pago.
import { execFileSync, spawn } from "node:child_process";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";

const DB = 54390, APP = 3390, A = "11111111-1111-4111-8111-111111111111", B = "22222222-2222-4222-8222-222222222222", V = "33333333-3333-4333-8333-333333333333";
const row = (id, slug, name, use, variants) => ({ id, slug, name, use, description: null, price_clp: null, pair_base_price_clp: 28000, is_sample: true, frame_shape: "Redondo", material: "Acetato", color: null, gender: null, lens_width_mm: null, bridge_mm: null, temple_mm: null, brands: null, product_models: null,
  product_images: [{ path: `site/products/${slug}.webp`, alt: null, position: 0, verified: true, variant_id: variants ? V : null, view: "front" }], product_variants: variants ? [{ id: V, color_name: "Negro", color_hex: "#111111", color_hex_2: null, position: 0, status: "published" }] : [] });
const products = [row(A, "prueba-optico", "Prueba óptico", "optical", true), row(B, "prueba-sol", "Prueba sol", "solar", false)];
const db = createServer((req, res) => {
  const u = new URL(req.url, "http://x"), json = (o, s = 200) => res.writeHead(s, { "Content-Type": "application/json" }).end(JSON.stringify(o));
  if (u.pathname === "/rest/v1/products") {
    const slug = u.searchParams.get("slug")?.slice(3), ids = u.searchParams.get("id")?.slice(4, -1).split(","), list = products.filter((p) => (!slug || p.slug === slug) && (!ids || ids.includes(p.id)));
    return (req.headers.accept ?? "").includes("pgrst.object") ? (list[0] ? json(list[0]) : json({ code: "PGRST116", message: "0 rows", details: "The result contains 0 rows" }, 406)) : json(list);
  }
  return u.pathname.startsWith("/auth/") ? json({}, 401) : json({ code: "PGRST202", message: "no existe" }, 404);
}).listen(DB);
const env = { ...process.env, NEXT_PUBLIC_SUPABASE_URL: `http://localhost:${DB}`, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "ficticia", NEXT_DIST_DIR: ".next-e2e", NEXT_TELEMETRY_DISABLED: "1", MP_ACCESS_TOKEN: "", VERCEL_ENV: "" };
execFileSync("npx", ["next", "build"], { env, stdio: ["ignore", "ignore", "inherit"] });
const start = (port, extra) => spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(port)], { env: { ...env, ...extra }, stdio: "ignore" });
const demo = start(APP, { CHECKOUT_DEMO: "1" }), real = start(APP + 1, { CHECKOUT_DEMO: "1", VERCEL_ENV: "production" });
const base = `http://localhost:${APP}`, prod = `http://localhost:${APP + 1}`;
let cookie = "", bad = 0, n = 0;
const check = (ok, text) => { n++; if (!ok) bad++; console.log(`${ok ? "OK   " : "FALLO"} ${text}`); };
const page = async (path, origin = base) => { const r = await fetch(origin + path, { headers: { cookie }, redirect: "manual" }); return { status: r.status, location: r.headers.get("location"), html: (await r.text()).replaceAll("<!-- -->", "") }; };
const actionId = (name) => { const m = JSON.parse(readFileSync(".next-e2e/server/server-reference-manifest.json", "utf8")).node; return Object.keys(m).find((k) => m[k].exportedName === name); };
async function call(path, name, args, form, origin = base) {
  const body = new FormData(); if (form) for (const [k, v] of Object.entries(form)) body.append(`_1_${k}`, v);
  body.append("0", JSON.stringify(form ? ["$K1", ...args] : args));
  const r = await fetch(origin + path, { method: "POST", headers: { "Next-Action": actionId(name), cookie, Origin: origin }, body, redirect: "manual" });
  for (const c of r.headers.getSetCookie()) cookie = c.split(";")[0];
  const text = await r.text(), last = text.split("\n").filter((l) => /^1:/.test(l)).at(-1);
  return { status: r.status, redirect: r.headers.get("x-action-redirect"), data: last?.startsWith("1:{") ? JSON.parse(last.slice(2)) : null };
}
try {
  for (const o of [base, prod]) for (let i = 0; i < 80; i++) { try { await fetch(`${o}/pedido`); break; } catch { await new Promise((r) => setTimeout(r, 150)); } }
  if (!actionId("startCheckout")) throw new Error("no se encontraron las acciones del servidor");
  const rx = { productId: A, variantId: V, quantity: 2, lens: { kind: "receta", use: "lejos", treatment: "antirreflejo", prescription: "subir_despues" } }, sun = { productId: B, variantId: null, quantity: 1, lens: { kind: "sol" } };
  const choose = await page("/comprar/prueba-optico?para=lejos"); check((await page("/comprar/prueba-optico")).html.includes("$38.000"), "el precio se ve antes de elegir"); check(choose.status === 200 && choose.html.includes("Agregar al carrito") && choose.html.includes("$38.000"), "elegir cristales muestra el precio");
  check((await page("/comprar/prueba-sol")).html.includes("$28.000"), "lentes de sol muestran su precio");
  for (const p of ["/carrito", "/comprar", "/pedido", "/mi-cuenta"]) check((await page(p)).status === 200, `${p} responde`);
  check((await page("/carrito")).html.includes("Compra de prueba"), "la prueba está rotulada");
  const q = await call("/carrito", "quoteCart", [[rx, sun]]); check(q.data?.ok && q.data.cart.subtotalClp === 104000 && q.data.open, "el servidor calcula el carrito");
  const form = { name: "persona ficticia", email: "persona@example.invalid", phone: "+569 1111 1111", region: "Metropolitana", comuna: "Quilicura", street: "Calle", street_number: "1", shipping: "00000000-0000-4000-8000-0000000000d1", acepto: "on" };
  const go = (over = {}, total = 105000, key = crypto.randomUUID()) => call("/comprar", "startCheckout", [[rx, sun], key, total], { ...form, ...over });
  for (const [f, v] of [["email", "malo"], ["phone", "123"], ["comuna", ""], ["shipping", "otra"], ["acepto", ""]]) check((await go({ [f]: v })).data?.field === f, `pide corregir ${f}`);
  check((await go({}, 1)).data?.error?.totalClp === 105000, "un total alterado no pasa y muestra el correcto");
  const key = crypto.randomUUID(), one = await go({}, 105000, key), two = await go({}, 105000, key);
  check(one.data?.ok && one.data.orderId === two.data?.orderId, "enviar dos veces da el mismo pedido");
  const { orderId, token, payUrl } = one.data, order = `/pedido/${orderId}?t=${token}`;
  check((await page(payUrl)).html.includes("Lo que recibiría Lentia"), "simulador muestra lo que recibiría Lentia");
  const waiting = await page(order); check(waiting.html.includes("Falta el pago") && waiting.html.includes("Pagar $105.000"), "pedido sin pagar ofrece pagar");
  check(waiting.html.includes('content="no-referrer"') && waiting.html.includes("noindex"), "el enlace del pedido no se comparte ni se indexa");
  check(!(await page(`/pedido/${orderId}?t=${"a".repeat(32)}`)).html.includes("105.000"), "sin la llave correcta no se ve el pedido");
  check(!(await page(`${order}&status=approved&collection_status=approved&payment_id=1`)).html.includes("Pago recibido"), "volver con «aprobado» en la dirección no marca pagado");
  const pay = (s) => call(payUrl, "simulatePayment", [orderId, token, s]);
  await pay("rejected"); check((await page(order)).html.includes("El pago no se completó"), "rechazado");
  await pay("pending"); check((await page(order)).html.includes("Tu pago está en revisión"), "en revisión");
  await pay("approved"); const paid = await page(order); check(paid.html.includes("Pago recibido") && !paid.html.includes("Pagar $"), "aprobado");
  await pay("rejected"); check((await page(order)).html.includes("Pago recibido"), "un rechazo posterior no lo revierte");
  const old = await page(`/comprar/estado?pedido=${orderId}&t=${token}`); check(old.location?.includes(`/pedido/${orderId}`) || old.html.includes(`/pedido/${orderId}`), "el enlace antiguo lleva al pedido");
  cookie = "";
  check(!(await page("/carrito", prod)).html.includes("Compra de prueba"), "producción: sin modo de prueba");
  check((await call("/carrito", "quoteCart", [[rx]], null, prod)).data?.open === false, "producción sin configurar: cobro cerrado");
  check((await call("/comprar", "startCheckout", [[rx], crypto.randomUUID(), 77000], form, prod)).data?.ok === false, "producción sin configurar: no crea pedidos");
  const sim = await page(`/comprar/simulador?pedido=${orderId}&t=${token}`, prod); check(!sim.html.includes("Aprobar el pago"), "producción: no existe el simulador");
  check((await fetch(`${prod}/api/pagos/mercadopago?data.id=1`, { method: "POST" })).status === 503, "producción sin claves: el aviso no se da por recibido");
  check((await fetch(`${prod}/api/tareas/tienda`)).status === 503, "producción sin clave: la tarea no corre");
} finally { demo.kill(); real.kill(); db.close(); }
console.log(`${n - bad} de ${n} pasan`); process.exit(bad ? 1 : 0);
