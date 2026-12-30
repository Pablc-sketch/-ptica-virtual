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
  const rx = { productId: A, variantId: V, quantity: 2, lens: { kind: "receta", use: "lejos", treatment: "antirreflejo" } }, sun = { productId: B, variantId: null, quantity: 1, lens: { kind: "sol" } };
  const choose = await page("/comprar/prueba-optico?para=lejos"); check((await page("/comprar/prueba-optico")).html.includes("$38.000"), "el precio se ve antes de elegir"); check(choose.status === 200 && choose.html.includes("Agregar al carrito") && choose.html.includes("$38.000"), "elegir cristales muestra el precio");
  check((await page("/comprar/prueba-sol")).html.includes("$28.000"), "lentes de sol muestran su precio");
  for (const p of ["/carrito", "/comprar", "/pedido", "/mi-cuenta"]) check((await page(p)).status === 200, `${p} responde`);
  check((await page("/carrito")).html.includes("Compra de prueba"), "la prueba está rotulada");
  const q = await call("/carrito", "quoteCart", [[rx, sun]]); check(q.data?.ok && q.data.cart.subtotalClp === 104000 && q.data.open, "el servidor calcula el carrito");
  const form = { name: "persona ficticia", email: "persona@example.invalid", phone: "+569 1111 1111", region: "Metropolitana", comuna: "Quilicura", street: "Calle", street_number: "1", shipping: "00000000-0000-4000-8000-0000000000d1", acepto: "on" };
  const K = [A, V, "receta", "antirreflejo", "lejos"].join("|"), eyes = { source: "escrita", od_sph: -1.25, od_cyl: -0.5, od_axis: 90, od_add: null, oi_sph: -1, oi_cyl: null, oi_axis: null, oi_add: null, pd: null, prism: false };
  const recipe = (over = {}) => ({ receta: JSON.stringify([{ key: K, from: K, value: { ...eyes, ...over } }, { key: `${K}#2`, from: K }]), "receta-acepto": "on" }); Object.assign(form, recipe());
  const go = (over = {}, total = 105000, key = crypto.randomUUID()) => call("/comprar", "startCheckout", [[rx, sun], key, total], { ...form, ...over });
  for (const [f, v] of [["email", "malo"], ["phone", "123"], ["comuna", ""], ["shipping", "otra"], ["acepto", ""]]) check((await go({ [f]: v })).data?.field === f, `pide corregir ${f}`);
  check((await go({ receta: "[]" })).data?.rx?.why === "falta", "sin receta no se puede pagar");
  check((await go({ receta: JSON.stringify([{ key: K, from: K, value: eyes }]) })).data?.rx?.key === `${K}#2`, "dos lentes iguales: el segundo también pide la suya");
  check((await go({ "receta-acepto": "" })).data?.rx?.why === "permiso", "sin autorizar el uso de la receta tampoco");
  check((await go(recipe({ od_axis: null }))).data?.rx?.why === "falta", "una receta incompleta tampoco");
  check((await call("/comprar", "startCheckout", [[sun], crypto.randomUUID(), 29000], { ...form, receta: "", "receta-acepto": "" })).data?.ok, "los lentes de sol no piden receta");
  check((await go({}, 1)).data?.error?.totalClp === 105000, "un total alterado no pasa y muestra el correcto");
  const key = crypto.randomUUID(), one = await go({}, 105000, key), two = await go({}, 105000, key);
  check(one.data?.ok && one.data.orderId === two.data?.orderId, "enviar dos veces da el mismo pedido");
  const { orderId, token, payUrl } = one.data, order = `/pedido/${orderId}?t=${token}`;
  // Nadie sabe si el marco de prueba está: se pide sin pagar hasta que la óptica lo confirme.
  check(payUrl === order, "con un marco sin stock conocido va al pedido, no al pago");
  const loose = await page(order); check(loose.html.includes("Estamos confirmando tu marco") && !loose.html.includes("Pagar $"), "sin confirmar el marco no ofrece pagar");
  await call(order, "payAgain", [orderId, token]); check((await page(order)).html.includes("Estamos confirmando tu marco"), "pedir el pago a mano no salta la confirmación");
  await call(order, "simulateStock", [orderId, token]); const found = await page(order); check(found.html.includes("Tu marco está") && found.html.includes("Pagar $105.000"), "confirmado el marco, deja pagar");
  const cash = `/comprar/simulador?pedido=${orderId}&t=${token}`; check((await call(order, "payAgain", [orderId, token])).redirect?.startsWith(cash), "y lleva al pago");
  check((await page(cash)).html.includes("Lo que recibiría Lentia"), "simulador muestra lo que recibiría Lentia");
  const waiting = await page(order);
  check(waiting.html.includes('content="no-referrer"') && waiting.html.includes("noindex"), "el enlace del pedido no se comparte ni se indexa");
  check(!(await page(`/pedido/${orderId}?t=${"a".repeat(32)}`)).html.includes("105.000"), "sin la llave correcta no se ve el pedido");
  check(!(await page(`${order}&status=approved&collection_status=approved&payment_id=1`)).html.includes("Pago recibido"), "volver con «aprobado» en la dirección no marca pagado");
  const pay = (s) => call(cash, "simulatePayment", [orderId, token, s]);
  await pay("rejected"); check((await page(order)).html.includes("El pago no se completó"), "rechazado");
  await pay("pending"); check((await page(order)).html.includes("Tu pago está en revisión"), "en revisión");
  await pay("approved"); const paid = await page(order); check(paid.html.includes("Pago recibido") && !paid.html.includes("Pagar $"), "aprobado");
  await pay("rejected"); check((await page(order)).html.includes("Pago recibido"), "un rechazo posterior no lo revierte");
  const old = await page(`/comprar/estado?pedido=${orderId}&t=${token}`); check(old.location?.includes(`/pedido/${orderId}`) || old.html.includes(`/pedido/${orderId}`), "el enlace antiguo lleva al pedido");
  // Una graduación que no cabe: por revisar, sin cobro, hasta confirmar el precio.
  const high = (await go(recipe({ od_sph: -6.25 }))).data, wait = `/pedido/${high.orderId}?t=${high.token}`, review = (x) => call(wait, "simulateReview", [high.orderId, high.token, x]);
  check(high.ok && high.payUrl === wait, "una graduación alta va al pedido, no al pago");
  const held = await page(wait); check(held.html.includes("Estamos revisando tu receta") && !held.html.includes("Pagar $"), "por revisar no ofrece pagar");
  check(!held.html.includes("6.25") && !held.html.includes("6,25"), "la página del pedido no muestra la graduación");
  check(!Buffer.from(cookie.split("=").slice(1).join("="), "base64url").toString().includes("6.25"), "ni queda en la cookie de la prueba");
  await call(wait, "payAgain", [high.orderId, high.token]); check(!(await page(wait)).html.includes("Pago recibido") && (await page(wait)).html.includes("Estamos revisando"), "pedir el pago a mano no salta la revisión");
  await review(null); check((await page(wait)).html.includes("Necesitamos otra receta") && (await page(wait)).html.includes("Enviar receta"), "si no se lee, pide otra");
  const again = { receta: JSON.stringify([{ key: "1", from: "1", value: { ...eyes, od_sph: -5 } }, { key: "2", from: "1" }]), "receta-acepto": "on" };
  const sent = await fetch(base + wait, (() => { const b = new FormData(); for (const [k, v] of Object.entries(again)) b.append(`_1_${k}`, v); b.append("0", JSON.stringify([high.orderId, high.token, "$K1"])); return { method: "POST", headers: { "Next-Action": actionId("sendOrderRx"), cookie, Origin: base }, body: b }; })());
  for (const c of sent.headers.getSetCookie()) cookie = c.split(";")[0];
  check((await page(wait)).html.includes("Estamos revisando"), "la nueva vuelve a revisión");
  await call(wait, "simulateStock", [high.orderId, high.token]); check(!(await page(wait)).html.includes("Pagar $"), "con el marco confirmado, la receta sigue sin poder pagarse");
  await review(7000); const priced = await page(wait); check(priced.html.includes("Pagar $119.000") && priced.html.includes("$105.000"), "con el precio confirmado muestra el nuevo, el anterior y deja pagar");
  const photo = async (f) => { const b = new FormData(); for (const [k, v] of Object.entries({ ...form, receta: JSON.stringify([{ key: K, from: K, value: { source: "foto" } }, { key: `${K}#2`, from: K }]) })) b.append(`_1_${k}`, v); b.append(`_1_receta-archivo:${K}`, f); b.append("0", JSON.stringify(["$K1", [rx, sun], crypto.randomUUID(), 105000]));
    const t = await (await fetch(base + "/comprar", { method: "POST", headers: { "Next-Action": actionId("startCheckout"), cookie: "", Origin: base }, body: b })).text(), l = t.split("\n").filter((x) => /^1:/.test(x)).at(-1); return l?.startsWith("1:{") ? JSON.parse(l.slice(2)) : null; };
  check((await photo(new File([Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]), new Uint8Array(2.5e6)], "r.jpg")))?.payUrl?.startsWith("/pedido/"), "una foto de 2,5 MB llega y queda por revisar");
  check((await photo(new File(["<html>"], "r.jpg", { type: "image/jpeg" })))?.rx?.why === "archivo", "un archivo disfrazado de foto no entra");
  cookie = "";
  check(!(await page("/carrito", prod)).html.includes("Compra de prueba"), "producción: sin modo de prueba");
  check((await call("/carrito", "quoteCart", [[rx]], null, prod)).data?.open === false, "producción sin configurar: cobro cerrado");
  check((await call("/comprar", "startCheckout", [[rx], crypto.randomUUID(), 77000], form, prod)).data?.ok === false, "producción sin configurar: no crea pedidos");
  const sim = await page(`/comprar/simulador?pedido=${orderId}&t=${token}`, prod); check(!sim.html.includes("Aprobar el pago"), "producción: no existe el simulador");
  check((await fetch(`${prod}/api/pagos/mercadopago?data.id=1`, { method: "POST" })).status === 503, "producción sin claves: el aviso no se da por recibido");
  check((await fetch(`${prod}/api/tareas/tienda`)).status === 503, "producción sin clave: la tarea no corre");
} finally { demo.kill(); real.kill(); db.close(); }
console.log(`${n - bad} de ${n} pasan`); process.exit(bad ? 1 : 0);
