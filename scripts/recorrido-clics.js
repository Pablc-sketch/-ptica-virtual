// Recorre la tienda con clics, sin recargar, como lo hace una persona: portada, ficha, catálogo, probador y compra, de ida y vuelta.
// Next guarda hasta tres páginas visitadas escondidas en el documento. Las fallas que busca esto solo aparecen al navegar así, nunca al recargar.
// Uso: abrir la vista previa en el navegador, pegar este archivo en la consola y ejecutar:
//   await recorrerConClics()            -> computador (1440 x 900) y celular (390 x 844)
//   await recorrerConClics([[320, 700]]) -> el tamaño que quieras
// Agrega un lente de sol al carrito para llegar al formulario y lo quita al final. No envía el formulario ni enciende la cámara.
window.recorrerConClics = async (sizes = [[1440, 900], [390, 844]]) => {
  const all = [], wait = (ms) => new Promise((r) => setTimeout(r, ms));
  for (const [w, h] of sizes) {
    const saved = { ...localStorage };
    const f = document.createElement("iframe");
    f.style.cssText = `position:fixed;left:0;top:0;width:${w}px;height:${h}px;z-index:99999;border:0;background:#fff`;
    const loaded = new Promise((r) => { f.onload = r; }); f.src = "/"; document.body.append(f); await loaded;
    const win = f.contentWindow, doc = () => f.contentDocument, tag = w <= 960 ? `celular ${w}` : `computador ${w}`;
    const until = async (test, ms = 12000) => { const end = Date.now() + ms; while (Date.now() < end) { try { const v = test(); if (v) return v; } catch { /* todavía no está */ } await wait(80); } return null; };
    const shown = (el) => { const r = el?.getBoundingClientRect(); return Boolean(r && r.width > 1 && r.height > 1 && win.getComputedStyle(el).visibility !== "hidden"); };
    const find = (sel, text) => [...doc().querySelectorAll(sel)].find((el) => shown(el) && (!text || text.test(el.getAttribute("aria-label") ?? el.textContent)));
    const main = () => [...doc().querySelectorAll("main")].filter(shown);
    const ok = (pass, what, extra = "") => all.push({ ok: Boolean(pass), what: `${tag}: ${what}`, ...(pass ? {} : { extra: String(extra) }) });
    // Los celulares no gastan ancho en la barra de desplazamiento; sin esto, 390 se mediría como 375.
    const bare = () => { if (w <= 960 && !doc().getElementById("sin-barra")) { const s = doc().createElement("style"); s.id = "sin-barra"; s.textContent = "::-webkit-scrollbar{display:none}"; doc().head.append(s); } };
    const hits = (el) => { const r = el.getBoundingClientRect(), at = doc().elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return at && (el === at || el.contains(at) || at.contains(el) && !at.matches("header,main,body,html")) ? null : at; };
    /** Clic de verdad: el elemento tiene que recibirlo donde se ve, sin que otra cosa lo tape. */
    const tap = async (sel, text, what) => {
      const el = await until(() => find(sel, text)); if (!el) { ok(false, `existe ${what}`, sel); return false; }
      const r = el.getBoundingClientRect(); if (r.bottom > win.innerHeight || r.top < 0) { el.scrollIntoView({ block: "center", behavior: "instant" }); await wait(250); }
      // La barra de compra fija puede tapar algo al pie: una persona baja un poco. El encabezado no tiene esa excusa.
      if (hits(el)?.closest(".pv-bar")) { el.scrollIntoView({ block: "center", behavior: "instant" }); await wait(250); }
      const over = hits(el); ok(!over, `${what} recibe el clic`, over && `lo tapa ${over.tagName}.${over.className}`);
      el.click(); return true;
    };
    const at = async (path, where) => {
      bare();
      const there = await until(() => path.test(win.location.pathname + win.location.search) && main().length === 1 && !find("main [role=status]", /Cargando|Preparando/)); await wait(900);
      ok(there, `llega a ${where}`, `${win.location.pathname}, ${main().length} páginas visibles`); if (!main()[0]) return;
      const hd = doc().querySelector("header.hd"), a = hd.getBoundingClientRect(), b = main()[0].getBoundingClientRect(), cs = win.getComputedStyle(hd), home = win.location.pathname === "/";
      if (win.scrollY < 24) { if (home) ok(Math.abs(b.top - a.top) < 2 && cs.backgroundColor === "rgba(0, 0, 0, 0)", `${where}: el encabezado va encima de la portada`, `${b.top} ${cs.backgroundColor}`);
        else ok(b.top >= a.bottom - 1 && cs.backgroundColor !== "rgba(0, 0, 0, 0)", `${where}: el encabezado no tapa la página`, `la página parte en ${b.top}, el encabezado termina en ${a.bottom}, fondo ${cs.backgroundColor}`);
      } else ok(win.history.length > 1, `${where}: vuelve al punto donde estaba`);
      ok(doc().documentElement.scrollWidth <= doc().documentElement.clientWidth, `${where}: nada se sale del ancho`, doc().documentElement.scrollWidth);
      const lost = [...main()[0].querySelectorAll("a,button")].filter((el) => { const r = el.getBoundingClientRect(); return !home && shown(el) && r.top < a.bottom && r.bottom > 0 && win.scrollY < 24; });
      ok(!lost.length, `${where}: ningún botón queda bajo el encabezado`, lost.map((el) => el.textContent.trim()).join(", "));
      const bar = Boolean(find(".pv-bar")), ft = parseFloat(win.getComputedStyle(doc().querySelector(".ft")).paddingBottom); ok(bar ? ft >= 76 : ft < 76, `${where}: el pie deja el espacio justo`, `${ft}, barra ${bar}`);
    };
    const title = () => main()[0]?.querySelector("h1")?.textContent.trim();
    const menu = async (text, what) => { if (w <= 960) { await tap(".hd-menu", null, "el menú"); await until(() => find("dialog.mn[open]")); await wait(250); await tap("dialog.mn nav a", text, `${what} en el menú`); } else await tap(".hd nav a", text, `${what} en el encabezado`); };
    const go = async (n, path, where) => { win.history.go(n); await at(path, where); };
    try {
      await at(/^\/$/, "portada");
      await tap(".sc-grid a[href^='/marcos/sol-riva']", null, "Riva en la portada"); await at(/^\/marcos\/sol-riva/, "ficha desde la portada");
      await tap(".pv-media button", /Girar/, "Girar en 3D"); ok(await until(() => find("[role=slider][aria-label^=Girar]")), "el giro se abre"); const spun = title();
      await go(-1, /^\/$/, "portada con el botón atrás"); await go(1, /^\/marcos\/sol-riva/, "ficha con el botón adelante"); ok(title() === spun, "la ficha sigue siendo la misma", title());
      win.scrollTo(0, 0); await wait(200); await tap("main a", /^Probármelos/, "Probármelos"); await at(/^\/probador\?marco=sol-riva/, "probador desde la ficha"); ok(title() === spun, "el probador abre el marco de la ficha", title());
      const live = async (when) => {
        await tap(".to-faces button", /ejemplo 1/, "rostro de ejemplo"); const on = await until(() => find(".to-tools") && !find(".to-hint", /Buscando|Preparando|Cargando/), 25000); await wait(1200);
        const paint = [...doc().querySelectorAll(".to-view canvas")].filter((c) => shown(c)).some((c) => { const t = doc().createElement("canvas"); t.width = t.height = 40; const x = t.getContext("2d"); x.drawImage(c, 0, 0, 40, 40); return x.getImageData(0, 0, 40, 40).data.some((v, i) => i % 4 === 3 && v > 200); });
        ok(on && paint, `${when}: el probador muestra el rostro`, `${Boolean(on)} ${paint}`);
      };
      await live("primera vez"); win.scrollTo(0, 0); await tap(".to-go", null, "Ver este marco"); await at(/^\/marcos\/sol-riva/, "ficha desde el probador");
      await go(-1, /^\/probador/, "probador con el botón atrás"); ok(find(".to-ask") || find(".to-tools"), "el probador vuelve usable"); if (!find(".to-ask")) ok(false, "el probador vuelve a su inicio", "quedó a medias, sin imagen"); await live("al volver");
      win.scrollTo(0, 0); await menu(/^Marcos$/, "Marcos"); await at(/^\/marcos$/, "catálogo desde el probador");
      await tap(".ct a[href^='/marcos/']:not([href*='sol-'])", null, "un marco óptico del catálogo"); await at(/^\/marcos\/[^?]/, "ficha desde el catálogo"); const optic = title();
      const other = [...main()[0].querySelectorAll(".pv-info input[type=radio],.pv input[type=radio]")].filter((x) => !x.checked)[0]; if (other) { other.click(); await wait(400); }
      const tone = new URL(win.location.href).searchParams.get("color");
      await tap(w <= 960 ? ".pv-bar a,main .btn-buy" : "main .btn-buy", /Comprar/, "Comprar"); await at(/^\/comprar\//, "elegir cristales"); ok(main()[0].textContent.includes(optic), "la compra sigue con el mismo marco", optic);
      await go(-1, /^\/marcos\/[^?]/, "ficha con el botón atrás desde la compra"); if (tone) ok(new URL(win.location.href).searchParams.get("color") === tone, "la ficha conserva el color elegido", win.location.search);
      win.scrollTo(0, 0); await wait(200); await tap(".hd-brand", null, "el logo"); await at(/^\/$/, "portada con el logo"); await menu(/^Probador$/, "Probador"); await at(/^\/probador$/, "probador desde la portada");
      await menu(/^De sol$/, "De sol"); await at(/^\/marcos\?categoria=sol/, "lentes de sol"); await tap(".ct a[href^='/marcos/sol-riva']", null, "Riva en el catálogo"); await at(/^\/marcos\/sol-riva/, "ficha de sol desde el catálogo");
      await tap(".btn-buy", /Agregar al carrito/, "Agregar al carrito"); await at(/^\/carrito/, "carrito"); await tap("main a[href='/comprar']", /Continuar/, "Continuar con la compra"); await at(/^\/comprar$/, "formulario de compra");
      await go(-1, /^\/carrito/, "carrito con el botón atrás"); win.scrollTo(0, 0); await wait(200); await tap(".hd-brand", null, "el logo"); await at(/^\/$/, "portada desde el carrito");
    } catch (e) { ok(false, "el recorrido termina", e.stack); }
    f.remove(); localStorage.clear(); for (const [k, v] of Object.entries(saved)) localStorage.setItem(k, v);
  }
  const bad = all.filter((x) => !x.ok); return { total: all.length, bien: all.length - bad.length, fallas: bad };
};
