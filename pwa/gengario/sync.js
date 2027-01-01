/* Sincronización con la cuenta de SpiderFinance. Solo se activa si la app la sirve ese servidor. */
(function () {
  "use strict";
  // En el APK la app vive en el celular y habla con el servidor por su dirección pública.
  const NATIVA = !!window.Capacitor?.isNativePlatform?.();
  const API = NATIVA ? "https://pc-nilson.tail06618d.ts.net" : "";
  const leerJ = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
  const ponerJ = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const firma = t => JSON.stringify({ ...t, m: 0 });
  let auth = leerJ("ag.auth", null), borradas = leerJ("ag.borradas", {}), dueno = leerJ("ag.dueno", "");
  let app, hay = false, foto = new Map(), reloj, ocupado = false, otraVez = false, estado = "";

  /* Une dos agendas: por cada tarea gana el cambio más reciente, incluido borrar. */
  function unir(a, b) {
    const tareas = new Map(), idas = { ...a.borradas };
    for (const [id, m] of Object.entries(b.borradas || {})) idas[id] = Math.max(m, idas[id] || 0);
    for (const t of [...a.tareas, ...(b.tareas || [])]) { const v = tareas.get(t.id); if (!v || (t.m || 0) > (v.m || 0)) tareas.set(t.id, t); }
    for (const [id, m] of Object.entries(idas)) { const t = tareas.get(id); if (t && (t.m || 0) <= m) tareas.delete(id); else if (t) delete idas[id]; }
    return { tareas: [...tareas.values()], borradas: idas };
  }

  const tomarFoto = () => { foto = new Map(app.leer().map(t => [t.id, firma(t)])); };

  /* Se llama antes de guardar: marca la hora de lo que cambió y anota lo borrado. */
  function cambio() {
    if (!app) return;
    const ahora = Date.now(), T = app.leer(), vivos = new Set();
    let hubo = false;
    for (const t of T) { vivos.add(t.id); if (foto.get(t.id) !== firma(t)) { t.m = ahora; delete borradas[t.id]; hubo = true; } }
    for (const id of foto.keys()) if (!vivos.has(id)) { borradas[id] = ahora; hubo = true; }
    tomarFoto(); ponerJ("ag.borradas", borradas);
    if (hubo && auth) { clearTimeout(reloj); reloj = setTimeout(sincronizar, 1500); }
  }

  async function pedir(ruta, metodo = "GET", body, token) {
    const res = await fetch(API + "/api" + ruta, { method: metodo, headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) }, body: body && JSON.stringify(body) });
    let data = {}; try { data = await res.json(); } catch (e) {}
    if (!res.ok) { const err = new Error(data.error || "Algo salió mal."); err.status = res.status; throw err; }
    return data;
  }

  const sesion = r => { auth = r; ponerJ("ag.auth", r); };

  async function conSesion(ruta, metodo, body) {
    try { return await pedir(ruta, metodo, body, auth.access); }
    catch (e) {
      if (e.status !== 401) throw e;
      try { sesion(await pedir("/auth/refresh", "POST", { refresh: auth.refresh })); }
      catch (x) { if (x.status === 401 || x.status === 403) sesion(null); throw x; }
      return pedir(ruta, metodo, body, auth.access);
    }
  }

  async function sincronizar() {
    if (!hay || !auth) return;
    if (ocupado) { otraVez = true; return; }
    ocupado = true;
    try {
      for (let intento = 0; intento < 3; intento++) {
        const r = await conSesion("/agenda");
        const remoto = r.datos || { tareas: [], borradas: {} };
        const antes = JSON.stringify(app.leer());
        const junto = unir({ tareas: app.leer(), borradas }, remoto);
        borradas = junto.borradas; ponerJ("ag.borradas", borradas);
        app.poner(junto.tareas); tomarFoto(); app.guardar();
        try {
          if (JSON.stringify(junto) !== JSON.stringify(remoto)) await conSesion("/agenda", "PUT", { datos: junto, version: r.version });
          estado = "Al día ✓";
          if (antes !== JSON.stringify(junto.tareas)) app.pintar();
          break;
        } catch (e) { if (e.status !== 409) throw e; }
      }
    } catch (e) { estado = e.status ? e.message : "Sin conexión, se sincroniza después."; if (!auth) app.pintar(); }
    ocupado = false;
    if (otraVez) { otraVez = false; sincronizar(); }
  }

  async function entrar(form) {
    const d = Object.fromEntries(new FormData(form));
    try {
      const r = await pedir("/auth/login", "POST", d);
      // Otra cuenta en el mismo celular: no se mezclan las agendas.
      if (dueno && dueno !== r.usuario.email) { app.poner([]); borradas = {}; tomarFoto(); app.guardar(); }
      dueno = r.usuario.email; ponerJ("ag.dueno", dueno); sesion(r);
      await sincronizar(); app.render(); app.toast("Cuenta conectada");
    } catch (e) { app.toast(app.esc(e.message)); }
  }

  function salir() {
    const refresh = auth && auth.refresh; sesion(null);
    if (refresh) pedir("/auth/logout", "POST", { refresh }).catch(() => {});
    app.render();
  }

  function tarjeta() {
    if (!hay) return "";
    const titulo = '<div class="head">Cuenta SpiderFinance</div>';
    if (auth) return titulo + `<div class="card">${app.esc(auth.usuario.email)}<br><span class="muted">${app.esc(estado)}</span><button class="btn" data-s="ya">Sincronizar ahora</button><button class="btn s" data-s="salir">Cerrar sesión</button></div>`;
    return titulo + '<form class="card" id="lf"><input class="field" type="email" name="email" placeholder="Correo" autocomplete="username" required><input class="field" type="password" name="password" placeholder="Contraseña" autocomplete="current-password" required><button class="btn">Entrar y sincronizar</button></form>';
  }

  async function iniciar(x) {
    app = x; tomarFoto();
    if (!location.protocol.startsWith("http")) return;
    if (NATIVA) hay = true; // aunque el servidor esté caído, se muestra la cuenta
    else try { hay = (await pedir("/salud")).ok === true; } catch (e) { return; }
    document.addEventListener("click", async e => {
      const b = e.target.closest("[data-s]"); if (!b) return;
      if (b.dataset.s === "salir") salir(); else { await sincronizar(); app.render(); }
    });
    document.addEventListener("visibilitychange", () => { if (!document.hidden) sincronizar(); });
    setInterval(() => { if (!document.hidden) sincronizar(); }, 30000);
    await sincronizar(); app.pintar();
  }

  window.Sync = { iniciar, cambio, entrar, tarjeta, unir };
})();
