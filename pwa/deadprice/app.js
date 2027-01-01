"use strict";
const $ = s => document.querySelector(s);
const vacio = () => ({ negocio: { nombre: "", doc: "", tel: "", correo: "", color: "#c1121f", logo: "", pago: "", nota: "Gracias por tu confianza.", iva: 0, mo: 20, m: 0 }, clientes: [], catalogo: [], cots: [], borradas: {} });
let D = vacio();
try { D = { ...D, ...JSON.parse(localStorage.getItem("cz.datos")) }; } catch (e) {}
let visita = null, sel = [], vista = "cuentas", tab = "inicio", ver = null, borr = null, cliente = null, calc = "hora", editp = null, guia = false, tm;

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const num = v => Math.max(0, Number(/^\d{1,3}(\.\d{3})+$/.test(v) ? String(v).replace(/\./g, "") : v) || 0);
const miles = v => v === "" || v == null ? "" : num(v).toLocaleString("es-CO", { maximumFractionDigits: 0, useGrouping: true });
const plata = n => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(n || 0);
const nuevoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const hoy = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const logoOk = s => /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s || "") ? s : "";
const colorOk = s => /^#[0-9a-f]{6}$/i.test(s || "") ? s : "#c1121f";

const suma = (c, tipo) => c.items.reduce((a, i) => a + ((i.tipo || "repuesto") === tipo ? num(i.cant) * num(i.precio) : 0), 0);
/* Total = repuestos + trabajos + mano de obra (porcentaje fijo sobre los dos). */
function totales(c) {
  const rep = suma(c, "repuesto"), trab = suma(c, "trabajo"), mano = Math.round((rep + trab) * num(c.mo) / 100);
  const sub = rep + trab + mano, desc = sub * Math.min(num(c.desc), 100) / 100, iva = (sub - desc) * num(c.iva) / 100;
  return { rep, trab, mano, sub, desc, iva, total: sub - desc + iva };
}

function toast(t) { const x = $("#toast"); x.textContent = t; x.hidden = false; clearTimeout(tm); tm = setTimeout(() => x.hidden = true, 3000); }
function guardar() {
  try { localStorage.setItem("cz.datos", JSON.stringify(D)); } catch (e) { toast("No se pudo guardar en este dispositivo."); }
  window.Sync?.programar();
}
function borrar(lista, id) { D[lista] = D[lista].filter(x => x.id !== id); D.borradas[id] = Date.now(); guardar(); }
function poner(lista, x) { x.m = Date.now(); const i = D[lista].findIndex(y => y.id === x.id); i < 0 ? D[lista].unshift(x) : D[lista][i] = x; guardar(); }

const campo = (k, label, val, extra = "") => `<label>${label}<input class="field" name="${k}" value="${esc(val)}" ${extra}></label>`;
const dinero = (k, label, val) => campo(k, label, miles(val), 'type="text" inputmode="numeric" data-plata autocomplete="off"');
const numero = (k, label, val) => campo(k, label, val, 'type="number" min="0" step="any" inputmode="decimal"');

/* Descripción con la que el pago llega a SpiderFinance. */
function concepto(c) {
  const rep = c.items.some(i => (i.tipo || "repuesto") === "repuesto"), serv = c.items.some(i => i.tipo === "trabajo") || totales(c).mano > 0;
  const que = rep && serv ? "Venta y servicio" : rep ? "Venta" : "Servicio";
  return `${que}: ${c.items.map(i => (num(i.cant) > 1 ? num(i.cant) + " x " : "") + i.nombre).join(", ")} · ${c.cliente}`.slice(0, 120);
}
function cambiarEstado(c, estado) {
  c.estado = estado;
  if (estado === "cobrada") c.pagada ||= hoy(); else delete c.pagada;
  poner("cots", c);
  if (estado === "cobrada") toast(window.Sync?.conectado() ? "Pago registrado. Enviando a SpiderFinance…" : "Pagada. Llegará a SpiderFinance cuando entres a tu cuenta en Mi negocio.");
}

/* ---------- documentos ---------- */
const ESTADOS = ["borrador", "enviada", "aprobada", "rechazada", "cobrada"];
const tarjetaCot = c => `<button class="card" data-a="ver" data-id="${esc(c.id)}"><div class="row"><b>${esc(c.tipo)} #${esc(c.num)}</b><span class="tag fit">${esc(c.estado)}</span></div><div class="row"><span class="muted">${esc(c.cliente)} · ${esc(c.fecha)}</span><b class="fit">${plata(totales(c).total)}</b></div></button>`;

function vistaCuentas() {
  const seg = `<div class="seg">${[["cuentas", "Cuentas"], ["clientes", "Clientes"]].map(([k, t]) => `<button class="${vista === k ? "on" : ""}" data-a="vista" data-id="${k}">${t}</button>`).join("")}</div>`;
  if (vista === "clientes") return seg + vistaClientes();
  const de = e => D.cots.filter(c => c.estado === e).reduce((a, c) => a + totales(c).total, 0);
  return `${seg}<div class="row"><div class="card"><span class="muted">Por cobrar</span><div class="cifra">${plata(de("aprobada"))}</div></div><div class="card"><span class="muted">Cobrado</span><div class="cifra ok">${plata(de("cobrada"))}</div></div></div>
  ${D.cots.map(tarjetaCot).join("") || '<p class="muted centro">Aún no hay cuentas. Calcula en Cobrar y guarda la cuenta.</p>'}`;
}

/* ---------- inicio: cuánto puedo cobrar ---------- */
const actual = () => ({ items: sel, mo: D.negocio.mo, desc: 0, iva: D.negocio.iva });
function desglose() {
  const t = totales(actual());
  return [["Repuestos", t.rep], ["Trabajos", t.trab], [`Mano de obra ${num(D.negocio.mo)}%`, t.mano], ...(t.iva ? [["IVA", t.iva]] : [])].map(([k, v]) => `<div><span>${k}</span><b>${plata(v)}</b></div>`).join("");
}
function visitasHtml() {
  const hechas = new Set(D.cots.map(c => c.visita)), l = (window.Sync?.visitas() || []).filter(v => !hechas.has(v.id));
  return l.length ? `<div class="head">Visitas de Gengario</div><div class="visitas">${l.map(v => `<button class="${visita?.id === v.id ? "on" : ""}" data-a="visita" data-id="${esc(v.id)}">${esc(v.titulo)}<small>${esc(v.fecha || "Sin fecha")}</small></button>`).join("")}</div>` : "";
}
function vistaInicio() {
  const grupo = (tipo, titulo) => {
    const l = D.catalogo.filter(p => (p.tipo || "repuesto") === tipo);
    return l.length ? `<div class="head">${titulo}</div>` + l.map(p => {
      const i = sel.find(x => x.cat === p.id);
      return `<div class="item ${i ? "on" : ""}"><button class="marca" data-a="marcar" data-id="${esc(p.id)}" aria-pressed="${!!i}"><i>${i ? "✓" : "+"}</i><span>${esc(p.nombre)}<small>${plata(p.precio)}</small></span></button>${i ? `<div class="paso"><button data-a="menos" data-id="${esc(p.id)}" aria-label="Menos">−</button><b>${i.cant}</b><button data-a="mas" data-id="${esc(p.id)}" aria-label="Más">+</button></div>` : ""}</div>`;
    }).join("") : "";
  };
  return `<section class="heroe"><span>Puedes cobrar</span><div class="total" id="total">${plata(totales(actual()).total)}</div><div class="desglose" id="des">${desglose()}</div></section>
  <label class="mo">Mano de obra fija (% sobre el total)<input class="field" id="mo" type="number" min="0" step="any" inputmode="decimal" value="${num(D.negocio.mo)}"></label>
  ${visitasHtml()}
  ${grupo("trabajo", "¿Qué vas a hacer?")}${grupo("repuesto", "¿Qué repuestos pones?")}
  ${D.catalogo.length ? "" : '<div class="card centro"><b>Empieza con tus precios</b><p class="muted">Guárdalos una vez y aquí solo marcas.</p><button class="btn" data-a="tab" data-id="cat">Agregar mis precios</button></div>'}
  ${sel.length ? '<button class="btn" data-a="cuenta">Hacer cuenta de cobro</button><button class="btn s" data-a="limpiar">Limpiar</button>' : ""}`;
}

const tipos = sel => [["repuesto", "Repuesto o producto"], ["trabajo", "Trabajo (mano de obra)"]].map(([v, t]) => `<option value="${v}" ${v === sel ? "selected" : ""}>${t}</option>`).join("");
function vistaEditar() {
  const c = borr;
  return `<form id="fc">${campo("cliente", "Cliente", c.cliente, 'list="lc" required maxlength="80"')}<datalist id="lc">${D.clientes.map(x => `<option value="${esc(x.nombre)}">`).join("")}</datalist>
  <div class="row"><label>Documento<select class="field" name="tipo">${["Cotización", "Cuenta de cobro"].map(t => `<option ${t === c.tipo ? "selected" : ""}>${t}</option>`).join("")}</select></label>${campo("fecha", "Fecha", c.fecha, 'type="date"')}</div>
  <div class="head">En esta cuenta</div>
  ${c.items.map((i, n) => `<div class="card" data-item="${n}"><div class="row"><input class="field" name="nombre" value="${esc(i.nombre)}" placeholder="Descripción" maxlength="200" required><button type="button" class="fit" data-a="quitar" data-id="${n}" aria-label="Quitar">✕</button></div><div class="row">${numero("cant", "Cantidad", i.cant)}${dinero("precio", "Precio", i.precio)}</div>${i.cat ? "" : `<label>Tipo<select class="field" name="tipo">${tipos(i.tipo)}</select></label>`}</div>`).join("")}
  <button type="button" class="btn s" data-a="item">+ Agregar otro</button>
  <div class="row">${numero("mo", "Mano de obra %", c.mo)}${numero("desc", "Descuento %", c.desc)}${numero("iva", "IVA %", c.iva)}</div>
  <label>Notas y condiciones<textarea class="field" name="nota" maxlength="500">${esc(c.nota)}</textarea></label>
  <p>Total <span class="big" id="tot">${plata(totales(c).total)}</span></p>
  <button class="btn">Guardar</button><button type="button" class="btn s" data-a="volver">Cancelar</button></form>`;
}

/* Pasa lo escrito en el formulario al borrador. */
function leerBorrador() {
  const f = $("#fc"); if (!f) return;
  for (const k of ["cliente", "tipo", "fecha", "mo", "desc", "iva", "nota"]) borr[k] = f.elements[k].value;
  f.querySelectorAll("[data-item]").forEach(el => el.querySelectorAll("input, select").forEach(x => borr.items[el.dataset.item][x.name] = x.value));
}

function hoja(c) {
  const n = D.negocio, t = totales(c), logo = logoOk(n.logo), cli = D.clientes.find(x => x.nombre === c.cliente) || {};
  const fecha = f => f ? f.split("-").reverse().join("/") : "";
  const filas = tipo => c.items.filter(i => (i.tipo || "repuesto") === tipo).map(i => `<tr><td>${esc(i.nombre)}</td><td>${num(i.cant)}</td><td>${plata(num(i.precio))}</td><td>${plata(num(i.cant) * num(i.precio))}</td></tr>`).join("");
  const grupo = (titulo, cuerpo, valor) => cuerpo ? `<tbody><tr class="grupo"><th colspan="3">${titulo}</th><th>${plata(valor)}</th></tr>${cuerpo}</tbody>` : "";
  const mano = t.mano ? `<tr><td>Mano de obra (${num(c.mo)}%)</td><td>1</td><td>${plata(t.mano)}</td><td>${plata(t.mano)}</td></tr>` : "";
  const renglon = (k, v) => `<div><span>${k}</span><span>${v}</span></div>`;
  return `<div class="hoja" style="--doc:${colorOk(n.color)}">
  <div class="cabeza"><div class="quien">${logo ? `<img src="${logo}" alt="Logo">` : ""}<div><b>${esc(n.nombre || "Tu negocio")}</b>${[n.doc && "NIT/CC " + n.doc, n.tel, n.correo].filter(Boolean).map(x => `<span>${esc(x)}</span>`).join("")}</div></div>
  <div class="titulo"><h2>${esc(c.tipo)}</h2><b>N.º ${String(c.num).padStart(4, "0")}</b></div></div>
  <div class="datos"><div><small>Cobrar a</small><b>${esc(c.cliente)}</b>${[cli.tel, cli.correo].filter(Boolean).map(x => `<span>${esc(x)}</span>`).join("")}</div>
  <div><small>Fecha</small><b>${fecha(c.fecha)}</b>${c.estado === "cobrada" ? `<span class="sello">PAGADA ${fecha(c.pagada)}</span>` : "<span>Pendiente de pago</span>"}</div></div>
  <table><thead><tr><th>Descripción</th><th>Cant.</th><th>Valor</th><th>Total</th></tr></thead>${grupo("Servicios", filas("trabajo") + mano, t.trab + t.mano)}${grupo("Repuestos y productos", filas("repuesto"), t.rep)}</table>
  <div class="suma">${renglon("Subtotal", plata(t.sub))}${t.desc ? renglon("Descuento", "−" + plata(t.desc)) : ""}${t.iva ? renglon(`IVA ${num(c.iva)}%`, plata(t.iva)) : ""}<div class="final"><span>TOTAL A PAGAR</span><span>${plata(t.total)}</span></div></div>
  ${n.pago ? `<div class="bloque"><small>Cómo pagar</small><p>${esc(n.pago)}</p></div>` : ""}${c.nota ? `<div class="bloque"><small>Notas</small><p>${esc(c.nota)}</p></div>` : ""}
  <div class="firmas"><div>Entrega</div><div>Recibe a satisfacción</div></div></div>`;
}

function vistaVer() {
  const c = D.cots.find(x => x.id === ver);
  if (!c) { ver = null; return vistaLista(); }
  const texto = `${c.tipo} #${c.num} para ${c.cliente}\n${c.items.map(i => `• ${num(i.cant)} x ${i.nombre}: ${plata(num(i.cant) * num(i.precio))}`).join("\n")}${totales(c).mano ? `\n• Mano de obra: ${plata(totales(c).mano)}` : ""}\nTotal: ${plata(totales(c).total)}\n${c.nota}`;
  const enSF = c.estado === "cobrada" ? (c.sf ? '<div class="card aviso ok">✓ Este pago ya está en SpiderFinance</div>' : '<div class="card aviso">Pago pendiente de enviar a SpiderFinance</div>') : '<button class="btn pago" data-a="pagado">✓ Ya me pagaron</button>';
  return `${hoja(c)}<div class="noprint">${enSF}<label>Estado<select class="field" id="est">${ESTADOS.map(e => `<option ${e === c.estado ? "selected" : ""}>${e}</option>`).join("")}</select></label>
  <button class="btn" data-a="pdf">Imprimir o guardar PDF</button><a href="https://wa.me/?text=${encodeURIComponent(texto)}" target="_blank" rel="noopener"><button class="btn s">Enviar resumen por WhatsApp</button></a>
  <div class="row"><button class="btn s" data-a="editar">Editar</button><button class="btn s" data-a="copiar">Duplicar</button><button class="btn s" data-a="eliminar">Eliminar</button></div><button class="btn s" data-a="volver">Volver</button></div>`;
}

/* ---------- catálogo y clientes ---------- */
function vistaCatalogo() {
  const p = D.catalogo.find(x => x.id === editp) || { nombre: "", precio: "", tipo: "trabajo" };
  return `<form class="card" id="fp">${campo("nombre", "Nombre (ej. Instalar RAM, Memoria 8 GB)", p.nombre, 'required maxlength="200"')}<label>Tipo<select class="field" name="tipo">${tipos(p.tipo || "repuesto")}</select></label>
  ${dinero("precio", "Precio", p.precio)}<button class="btn">${p.id ? "Guardar cambios" : "Agregar"}</button></form>
  <button class="btn s" data-a="guia">${guia ? "Cerrar la guía" : "💡 ¿No sabes qué precio poner?"}</button>${guia ? vistaCobrar() : ""}
  <div class="head">Mis precios (${D.catalogo.length})</div>${D.catalogo.map(x => `<div class="card row"><div data-a="editp" data-id="${esc(x.id)}"><b>${esc(x.nombre)}</b><br><span class="muted">${x.tipo === "trabajo" ? "Trabajo" : "Repuesto"} · tocar para editar</span></div><b class="fit">${plata(x.precio)}</b><button class="fit" data-a="delp" data-id="${esc(x.id)}" aria-label="Borrar">✕</button></div>`).join("")}`;
}

function vistaClientes() {
  if (cliente) {
    const c = D.clientes.find(x => x.id === cliente);
    if (c) {
      const h = D.cots.filter(x => x.cliente === c.nombre);
      return `<button class="btn s" data-a="atras">← Clientes</button><div class="head">${esc(c.nombre)}</div><form class="card" id="fl">${campo("tel", "Teléfono", c.tel, 'type="tel" maxlength="40"')}${campo("correo", "Correo", c.correo, 'type="email" maxlength="120"')}<button class="btn">Guardar datos</button></form><div class="head">Historial (${h.length})</div>${h.map(tarjetaCot).join("") || '<p class="muted">Sin documentos.</p>'}`;
    }
  }
  return `<form class="card" id="fl">${campo("nombre", "Nombre del cliente", "", 'required maxlength="80"')}<button class="btn">Agregar</button></form>${D.clientes.map(c => `<button class="card" data-a="cli" data-id="${esc(c.id)}"><b>${esc(c.nombre)}</b><br><span class="muted">${D.cots.filter(x => x.cliente === c.nombre).length} documentos</span></button>`).join("")}`;
}

/* ---------- guía: cuánto cobrar ---------- */
const PLATA = new Set(["meta", "gastos", "valor", "extra", "costo", "envio"]);
const GUIAS = {
  hora: { titulo: "Mi hora", campos: [["meta", "¿Cuánto quieres ganar al mes?"], ["gastos", "Gastos del trabajo al mes (internet, luz, equipo, programas)"], ["horas", "Horas al mes que de verdad le cobras a alguien"], ["reserva", "% para impuestos, salud y ahorro"]],
    ayuda: "No todas tus horas se cobran: buscar clientes, cotizar y corregir también toma tiempo. Si trabajas 160 horas, suele ser prudente calcular con bastante menos.",
    calcular: v => v.horas ? (v.meta + v.gastos) * (1 + v.reserva / 100) / v.horas : 0, que: "Valor mínimo de tu hora" },
  servicio: { titulo: "Un servicio", campos: [["horas", "Horas que te va a tomar"], ["valor", "Valor de tu hora"], ["extra", "Costos del proyecto (dominio, hosting, licencias, transporte)"], ["colchon", "% de imprevistos (cambios y errores)"]],
    ayuda: "Calcula las horas completas: reuniones, pruebas, entrega y ajustes. Deja por escrito cuántos cambios incluye el precio.",
    calcular: v => (v.horas * v.valor) * (1 + v.colchon / 100) + v.extra, que: "Precio sugerido del servicio" },
  producto: { titulo: "Un producto", campos: [["costo", "Lo que te cuesta a ti"], ["envio", "Envío, empaque y comisiones por unidad"], ["ganancia", "% de ganancia sobre el costo"]],
    ayuda: "Compara el resultado con lo que cobran otros en tu zona. Si queda muy por encima, busca bajar el costo o explica qué incluyes de más.",
    calcular: v => (v.costo + v.envio) * (1 + v.ganancia / 100), que: "Precio de venta sugerido" }
};
const vistaCobrar = () => { const g = GUIAS[calc]; return `<div class="row">${Object.entries(GUIAS).map(([k, x]) => `<button class="btn ${k === calc ? "" : "s"}" data-a="calc" data-id="${k}">${x.titulo}</button>`).join("")}</div><form class="card" id="fg">${g.campos.map(([k, l]) => (PLATA.has(k) ? dinero : numero)(k, l, "")).join("")}<p class="muted">${g.ayuda}</p><span class="muted">${g.que}</span><div class="big" id="res">${plata(0)}</div>${calc === "hora" ? "" : `${campo("nombre", "Nombre en mis precios", "", 'maxlength="200"')}<button class="btn">Guardar en mis precios</button>`}</form>`; };
function resultado() { const f = $("#fg"), g = GUIAS[calc]; return Math.round(g.calcular(Object.fromEntries(g.campos.map(([k]) => [k, num(f.elements[k].value)])))); }

/* ---------- mi negocio ---------- */
function vistaNegocio() {
  const n = D.negocio;
  return `<form class="card" id="fn">${campo("nombre", "Nombre del negocio", n.nombre, 'maxlength="80"')}${campo("doc", "NIT o documento", n.doc, 'maxlength="40"')}${campo("tel", "Teléfono", n.tel, 'maxlength="40"')}${campo("correo", "Correo", n.correo, 'maxlength="120"')}
  <div class="row">${campo("color", "Color del documento", colorOk(n.color), 'type="color"')}${numero("iva", "IVA % por defecto", n.iva)}</div>
  <label>Logo<input class="field" type="file" id="logo" accept="image/png,image/jpeg,image/webp"></label>${logoOk(n.logo) ? '<button type="button" class="btn s" data-a="sinlogo">Quitar logo</button>' : ""}
  <label>Cómo pueden pagarte (Nequi, cuenta, efectivo)<textarea class="field" name="pago" maxlength="300">${esc(n.pago)}</textarea></label>
  <label>Nota que sale en los documentos<textarea class="field" name="nota" maxlength="500">${esc(n.nota)}</textarea></label><button class="btn">Guardar</button></form>${window.Sync?.tarjeta() || ""}`;
}

const ico = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const TABS = {
  inicio: ["M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6", "Cobrar", vistaInicio, "logo", "¿Cuánto cobro?"],
  cat: ["M20 12l-8 8-9-9V3h8zM7.5 7.5h.01", "Mis precios", vistaCatalogo, "cat", "Mis precios"],
  cuentas: ["M6 2h9l5 5v15H6zM14 2v6h6M9 13h8M9 17h8", "Cuentas", vistaCuentas, "cots", "Cuentas"],
  neg: ["M4 21V9l8-6 8 6v12zM9 21v-7h6v7", "Mi negocio", vistaNegocio, "neg", "Mi negocio"]
};
function render() {
  $("#h").textContent = TABS[tab][4];
  $("#sub").textContent = D.negocio.nombre || "Sabe cuánto vale tu trabajo";
  $("#masc").src = `img/${borr || ver ? "logo" : tab === "cuentas" && vista === "clientes" ? "cli" : guia && tab === "cat" ? "cobrar" : TABS[tab][3]}.webp`;
  $("#v").innerHTML = borr ? vistaEditar() : ver ? vistaVer() : TABS[tab][2]();
  $("#n").innerHTML = Object.entries(TABS).map(([k, [d, t]]) => `<button class="${k === tab ? "on" : ""}" data-a="tab" data-id="${k}">${ico(d)}${t}</button>`).join("");
}
const linea = () => ({ nombre: "", cant: 1, precio: "", tipo: "repuesto" });

/* Va en captura para que el valor ya tenga los puntos cuando se calcula el total. */
document.addEventListener("input", e => {
  if (!e.target.matches("[data-plata]")) return;
  const d = e.target.value.replace(/\D/g, "").slice(0, 12);
  e.target.value = d ? miles(Number(d)) : "";
}, true);

document.addEventListener("click", e => {
  const b = e.target.closest("[data-a]"); if (!b) return;
  const { a, id } = b.dataset, abierta = D.cots.find(x => x.id === ver);
  if (a === "salir-cuenta") return window.Sync.salir();
  if (a === "tab") { tab = id; ver = borr = cliente = editp = null; }
  else if (a === "cuenta") borr = { id: nuevoId(), num: 1 + Math.max(0, ...D.cots.map(c => c.num)), tipo: "Cuenta de cobro", visita: visita?.id, cliente: visita?.cliente || "", fecha: hoy(), items: structuredClone(sel), mo: D.negocio.mo, desc: 0, iva: D.negocio.iva, nota: D.negocio.nota, estado: "borrador" };
  else if (a === "limpiar") { sel = []; visita = null; }
  else if (a === "vista") { vista = id; cliente = null; }
  else if (a === "guia") guia = !guia;
  else if (a === "ver") { ver = id; tab = "cuentas"; }
  else if (a === "editar") borr = structuredClone(abierta);
  else if (a === "copiar") borr = { ...structuredClone(abierta), id: nuevoId(), num: 1 + Math.max(0, ...D.cots.map(c => c.num)), fecha: hoy(), estado: "borrador" }, delete borr.sf, delete borr.pagada, delete borr.visita;
  else if (a === "pagado") cambiarEstado(abierta, "cobrada");
  else if (a === "visita") { const v = window.Sync.visitas().find(x => x.id === id); visita = visita?.id === id ? null : v; const y = scrollY; render(); return scrollTo(0, y); }
  else if (a === "eliminar") { if (!confirm("¿Eliminar este documento?")) return; borrar("cots", ver); ver = null; }
  else if (a === "item") { leerBorrador(); borr.items.push(linea()); }
  else if (a === "quitar") { leerBorrador(); borr.items.splice(Number(id), 1); }
  else if (a === "marcar" || a === "mas" || a === "menos") {
    const n = sel.findIndex(i => i.cat === id), p = D.catalogo.find(x => x.id === id), y = scrollY;
    if (a === "marcar" && n >= 0) sel.splice(n, 1);
    else if (a === "marcar") sel.push({ cat: p.id, nombre: p.nombre, cant: 1, precio: p.precio, tipo: p.tipo || "repuesto" });
    else if (a === "mas") sel[n].cant++;
    else if (--sel[n].cant < 1) sel.splice(n, 1);
    render(); return scrollTo(0, y);
  }
  else if (a === "editp") editp = id;
  else if (a === "volver") { if (borr) borr = null; else ver = null; }
  else if (a === "pdf") {
    const impresora = window.Capacitor?.isNativePlatform?.() && window.Capacitor.Plugins.Printer;
    return impresora ? impresora.printWebView({ name: `Deadprice ${abierta.num} ${abierta.cliente}` }).catch(() => toast("No pude abrir la impresión.")) : window.print();
  }
  else if (a === "delp") { sel = sel.filter(i => i.cat !== id); borrar("catalogo", id); }
  else if (a === "cli") cliente = id;
  else if (a === "atras") cliente = null;
  else if (a === "calc") calc = id;
  else if (a === "sinlogo") { D.negocio.logo = ""; D.negocio.m = Date.now(); guardar(); }
  render(); scrollTo(0, 0);
});

document.addEventListener("input", e => {
  if (e.target.id === "mo") { D.negocio.mo = num(e.target.value); D.negocio.m = Date.now(); guardar(); $("#total").textContent = plata(totales(actual()).total); $("#des").innerHTML = desglose(); }
  if ($("#fc")) { leerBorrador(); $("#tot").textContent = plata(totales(borr).total); }
  if ($("#fg")) $("#res").textContent = plata(resultado());
});

document.addEventListener("change", e => {
  if (borr && e.target.name === "tipo" && e.target.closest("[data-item]")) { leerBorrador(); render(); }
  if (e.target.id === "est") { cambiarEstado(D.cots.find(x => x.id === ver), e.target.value); render(); }
  if (e.target.id === "logo" && e.target.files[0]) {
    const img = new Image(), lector = new FileReader();
    img.onload = () => { // se achica para que no llene el almacenamiento
      const k = Math.min(1, 300 / Math.max(img.width, img.height)), c = document.createElement("canvas");
      c.width = img.width * k; c.height = img.height * k; c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      const escrito = $("#fn") ? Object.fromEntries([...new FormData($("#fn"))].filter(([, v]) => typeof v === "string")) : {};
      Object.assign(D.negocio, escrito, { iva: num(escrito.iva ?? D.negocio.iva) }); D.negocio.logo = c.toDataURL("image/png"); D.negocio.m = Date.now(); guardar(); render(); toast("Logo guardado");
    };
    img.onerror = () => toast("No pude leer esa imagen."); lector.onload = () => img.src = lector.result; lector.readAsDataURL(e.target.files[0]);
  }
});

document.addEventListener("submit", e => {
  e.preventDefault();
  const f = e.target, d = Object.fromEntries(new FormData(f));
  if (f.id === "lf") return window.Sync.entrar(d);
  if (f.id === "fc") {
    leerBorrador();
    if (!borr.items.length) return toast("Marca al menos un trabajo o repuesto.");
    borr.cliente = borr.cliente.trim();
    if (!borr.cliente) return toast("Escribe el nombre del cliente.");
    if (!D.clientes.some(c => c.nombre === borr.cliente)) poner("clientes", { id: nuevoId(), nombre: borr.cliente, tel: "", correo: "" });
    poner("cots", borr); ver = borr.id; borr = null; tab = "cuentas"; vista = "cuentas"; sel = []; visita = null;
  }
  if (f.id === "fp") { sel = sel.filter(i => i.cat !== editp); poner("catalogo", { id: editp || nuevoId(), nombre: d.nombre.trim(), tipo: d.tipo, precio: num(d.precio) }); editp = null; }
  if (f.id === "fg") {
    if (!d.nombre?.trim() || !resultado()) return toast("Llena los datos y ponle un nombre.");
    poner("catalogo", { id: nuevoId(), nombre: d.nombre.trim(), precio: resultado(), tipo: calc === "producto" ? "repuesto" : "trabajo" }); toast("Guardado en mis precios");
  }
  if (f.id === "fl") {
    if (cliente) { poner("clientes", { ...D.clientes.find(c => c.id === cliente), tel: d.tel, correo: d.correo }); toast("Datos guardados"); }
    else if (D.clientes.some(c => c.nombre === d.nombre.trim())) return toast("Ese cliente ya existe.");
    else poner("clientes", { id: nuevoId(), nombre: d.nombre.trim(), tel: "", correo: "" });
  }
  if (f.id === "fn") { Object.assign(D.negocio, d, { iva: num(d.iva), m: Date.now() }); guardar(); toast("Guardado"); }
  render();
});
render();
window.Sync?.iniciar({ total: c => totales(c).total, concepto, marcar: (id, f) => { const c = D.cots.find(x => x.id === id); if (c) { c.sf = f; poner("cots", c); } }, datos: () => D, poner: x => { D = { ...D, ...x }; try { localStorage.setItem("cz.datos", JSON.stringify(D)); } catch (e) {} }, pintar: () => { if (!borr && !document.activeElement?.closest("form")) render(); }, render, toast, esc, campo, vacio });
