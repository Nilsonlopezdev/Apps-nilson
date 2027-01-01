/* Sincronización con la cuenta de SpiderFinance. Solo se activa si la app la sirve ese servidor. */
(function () {
  "use strict";
  // En el APK la app vive en el celular y habla con el servidor por su dirección pública.
  const NATIVA = !!window.Capacitor?.isNativePlatform?.();
  const API = NATIVA ? "https://pc-nilson.tail06618d.ts.net" : "";
  const leerJ = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
  const ponerJ = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  let auth = leerJ("cz.auth", null), dueno = leerJ("cz.dueno", ""), app, hay = false, reloj, ocupado = false, otraVez = false, estado = "";

  /* Une dos copias: por cada registro gana el cambio más reciente, incluido borrar. */
  function unir(a, b) {
    const idas = { ...a.borradas };
    for (const [id, m] of Object.entries(b.borradas || {})) idas[id] = Math.max(m, idas[id] || 0);
    const lista = k => {
      const todo = new Map();
      for (const x of [...a[k], ...(b[k] || [])]) { const v = todo.get(x.id); if (!v || (x.m || 0) > (v.m || 0)) todo.set(x.id, x); }
      return [...todo.values()].filter(x => !(idas[x.id] >= (x.m || 0)));
    };
    const negocio = (b.negocio?.m || 0) > (a.negocio.m || 0) ? b.negocio : a.negocio;
    return { negocio, clientes: lista("clientes"), catalogo: lista("catalogo"), cots: lista("cots"), borradas: idas };
  }

  async function pedir(ruta, metodo = "GET", body, token) {
    const res = await fetch(API + "/api" + ruta, { method: metodo, headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) }, body: body && JSON.stringify(body) });
    let data = {}; try { data = await res.json(); } catch (e) {}
    if (!res.ok) { const err = new Error(data.error || "Algo salió mal."); err.status = res.status; throw err; }
    return data;
  }
  const sesion = r => { auth = r; ponerJ("cz.auth", r); };
  async function conSesion(ruta, metodo, body) {
    try { return await pedir(ruta, metodo, body, auth.access); }
    catch (e) {
      if (e.status !== 401) throw e;
      try { sesion(await pedir("/auth/refresh", "POST", { refresh: auth.refresh })); }
      catch (x) { if (x.status === 401 || x.status === 403) sesion(null); throw x; }
      return pedir(ruta, metodo, body, auth.access);
    }
  }

  /* Visitas anotadas en Gengario: las de Trabajo o las que dicen "visita". */
  let visitas = [];
  async function traerVisitas() {
    try {
      const r = await conSesion("/agenda");
      visitas = (r.datos?.tareas || []).filter(x => x.cat === "Trabajo" || /visita/i.test(x.t)).sort((a, b) => (b.f || "").localeCompare(a.f || "")).slice(0, 8)
        .map(x => ({ id: String(x.id), titulo: x.t, fecha: x.f, cliente: x.t.replace(/^\s*visita(r)?\b\s*(al?\b|de\b|para\b|:|-)?\s*/i, "").slice(0, 80) }));
    } catch (e) {} // sin Gengario en el servidor no hay visitas
  }

  /* Crea, actualiza o quita en SpiderFinance el ingreso de cada cuenta pagada. */
  async function mandarPagos() {
    const firma = c => c.estado === "cobrada" ? `${Math.round(app.total(c))}|${app.concepto(c)}` : "";
    const pend = app.datos().cots.filter(c => (c.sf || "") !== firma(c));
    if (!pend.length) return;
    for (let i = 0; i < 3; i++) {
      const r = await conSesion("/datos");
      const d = r.datos || { seq: 1, rec: { income: [], obligation: [] }, one: { income: [], obligation: [] }, goals: [] };
      d.one ||= {}; d.one.income ||= []; d.one.obligation ||= [];
      for (const c of pend) {
        const ref = "dp-" + c.id, n = d.one.income.findIndex(x => x.ref === ref);
        if (c.estado !== "cobrada") { if (n >= 0) d.one.income.splice(n, 1); continue; }
        const fecha = c.pagada || c.fecha, dato = { month: fecha.slice(0, 7), concept: app.concepto(c), amount: Math.round(app.total(c)), date: fecha, day: Number(fecha.slice(8, 10)), ref };
        if (n >= 0) Object.assign(d.one.income[n], dato);
        else { const id = d.seq || 1; d.seq = id + 1; d.one.income.push({ id, ...dato }); }
      }
      try { await conSesion("/datos", "PUT", { datos: d, version: r.version }); } catch (e) { if (e.status !== 409) throw e; continue; }
      for (const c of pend) app.marcar(c.id, firma(c));
      return true;
    }
  }

  async function sincronizar() {
    if (!hay || !auth) return;
    if (ocupado) { otraVez = true; return; }
    ocupado = true;
    try {
      const enviados = await mandarPagos();
      await traerVisitas();
      for (let i = 0; i < 3; i++) {
        const r = await conSesion("/deadprice");
        const antes = JSON.stringify(app.datos()), junto = r.datos ? unir(app.datos(), r.datos) : app.datos();
        app.poner(junto);
        try {
          if (JSON.stringify(junto) !== JSON.stringify(r.datos)) await conSesion("/deadprice", "PUT", { datos: junto, version: r.version });
          estado = "Al día ✓";
          app.pintar();
          if (enviados) app.toast("SpiderFinance actualizado ✓");
          break;
        } catch (e) { if (e.status !== 409) throw e; }
      }
    } catch (e) { estado = e.status ? e.message : "Sin conexión, se sincroniza después."; }
    ocupado = false;
    if (otraVez) { otraVez = false; sincronizar(); }
  }

  async function entrar(d) {
    try {
      const r = await pedir("/auth/login", "POST", d);
      // Otra cuenta en el mismo equipo: no se mezclan los datos.
      if (dueno && dueno !== r.usuario.email) app.poner(app.vacio());
      dueno = r.usuario.email; ponerJ("cz.dueno", dueno); sesion(r);
      await sincronizar(); app.render(); app.toast("Cuenta conectada");
    } catch (e) { app.toast(e.message); }
  }
  function salir() {
    const refresh = auth?.refresh; sesion(null);
    if (refresh) pedir("/auth/logout", "POST", { refresh }).catch(() => {});
    app.render();
  }
  function tarjeta() {
    if (!hay) return "";
    const t = '<div class="head">Cuenta SpiderFinance</div>';
    if (auth) return t + `<div class="card">${app.esc(auth.usuario.email)}<br><span class="muted">${app.esc(estado)}</span><button class="btn s" data-a="salir-cuenta">Cerrar sesión</button></div>`;
    return t + `<form class="card" id="lf">${app.campo("email", "Correo", "", 'type="email" autocomplete="username" required')}${app.campo("password", "Contraseña", "", 'type="password" autocomplete="current-password" required')}<button class="btn">Entrar y sincronizar</button></form>`;
  }
  async function iniciar(x) {
    app = x;
    if (!location.protocol.startsWith("http")) return;
    if (NATIVA) hay = true; // aunque el servidor esté caído, se muestra la cuenta
    else try { hay = (await pedir("/salud")).ok === true; } catch (e) { return; }
    document.addEventListener("visibilitychange", () => { if (!document.hidden) sincronizar(); });
    setInterval(() => { if (!document.hidden) sincronizar(); }, 30000);
    await sincronizar(); app.pintar();
  }
  const programar = () => { if (auth) { clearTimeout(reloj); reloj = setTimeout(sincronizar, 1500); } };
  window.Sync = { conectado: () => hay && !!auth, visitas: () => (auth ? visitas : []), iniciar, programar, entrar, salir, tarjeta, unir };
})();
