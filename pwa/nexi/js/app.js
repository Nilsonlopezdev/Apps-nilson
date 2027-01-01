import { h, button, field, select, toast, copy, saveFile } from './dom.js';
import * as vault from './vault.js';
import { redact, uid } from './privacy.js';
import { parseChat, MAX_BYTES } from './parser.js';
import { analyzeStyle, defaultProfile } from './style.js';
import { CATEGORIES, extractCandidates, relevantMemories, newMemory } from './memory.js';
import { generateReplies, detectIntent } from './engine.js';
import { buildPairs, cleanPair, findReplies } from './match.js';
import { isNative } from './native.js';
import { chatFromZip } from './zip.js';
import { composer } from './composer.js';
import { provider, register, login, logout, removeAccount, serverStatus } from './online.js';
import { mountBubble, removeBubble } from './bubble.js';

const app = document.getElementById('app');
const nav = document.getElementById('nav');
const RELATIONS = [['', 'General'], ['amigos', 'Amigos'], ['familia', 'Familia'], ['pareja', 'Pareja'], ['trabajo', 'Trabajo']];
const NAV = [['home', 'Inicio'], ['chats', 'Chats'], ['reply', 'Responder'], ['memory', 'Memoria'], ['settings', 'Ajustes']];
const LOCK_AFTER = 5 * 60 * 1000;
const SAMPLE = [
  'Ana: hola', 'Yo: holaa q más', 'Ana: cómo estás?', 'Yo: bien bien y tú q tal', 'Ana: vienes el sábado?', 'Yo: uy déjame miro y te aviso',
  'Ana: gracias por la ayuda', 'Yo: con gusto parce', 'Ana: me puedes mandar las fotos?', 'Yo: ahorita las busco y te las paso',
  'Ana: ya viste la película?', 'Yo: todavía no, está buena? jaja', 'Ana: a qué hora sales del trabajo?', 'Yo: depende del día, por?',
  'Ana: perdón por la demora', 'Yo: tranqui no pasa nada', 'Ana: chao', 'Yo: chaito, hablamos'
].join('\n');

const initialState = () => ({
  version: 1, contacts: [], chats: [], memories: [], weights: {},
  settings: { mode: 'offline', consent: false, bubble: false, tone: 'Natural', bigText: false }
});

let state = null;
let route = 'home';
const emptyDraft = () => ({ items: [], contactId: '', detected: '' });
let draft = emptyDraft();
let pendingImport = null;
let hiddenAt = 0;
let ephemeral = false;
let signingUp = false;

const persist = () => vault.save(state).catch(() => toast('No se pudo guardar. Revisa el espacio del dispositivo.'));
const contactById = id => state.contacts.find(c => c.id === id);
const relationLabel = v => (RELATIONS.find(r => r[0] === v) || RELATIONS[0])[1];

function profileFor(contact) {
  const relation = contact?.relationshipLabel || '';
  const newest = [...state.chats].reverse();
  return (newest.find(c => c.relation === relation) || newest.find(c => !c.relation) || newest[0])?.profile || defaultProfile();
}

function addContact(name, relationshipLabel = '') {
  const clean = redact(name).trim().slice(0, 60);
  if (!clean) return null;
  let contact = state.contacts.find(c => c.displayName.toLowerCase() === clean.toLowerCase());
  if (!contact) {
    contact = { id: uid(), displayName: clean, relationshipLabel, createdAt: Date.now(), memoryEnabled: true };
    state.contacts.push(contact);
  }
  return contact;
}

function examplesFor(text, contact, items) {
  const seen = buildPairs(items.map(m => ({ sender: m.mine ? 'yo' : 'otro', text: m.text })), 'yo');
  const pools = state.chats.map(c => ({ pairs: c.pairs || [], own: contact ? c.contactId === contact.id : state.chats.length === 1 || !c.contactId }));
  return findReplies(text, [...pools, { pairs: seen, own: true }], detectIntent, state.rejected || []);
}

const suggest = (text, contact, seed = 0, tone = state.settings.tone, items = [], mode = state.settings.mode) => {
  const mine = items.filter(m => m.mine).map(m => m.text);
  const styleProfile = !state.chats.length && mine.length ? analyzeStyle(mine) : profileFor(contact);
  const memories = relevantMemories(state.memories, contact, text);
  const pairs = [...state.chats.filter(c => !contact || c.contactId === contact.id).flatMap(c => c.pairs || []), ...buildPairs(items.map(m => ({ sender: m.mine ? 'yo' : 'otro', text: m.text })), 'yo')];
  const input = { incomingText: text, styleProfile, relevantMemories: memories, tone, seed, weights: state.weights, examples: examplesFor(text, contact, items), thread: items, pairs };
  return generateReplies(input, mode, state.settings.consent, provider(state.account, persist))
    .then(result => ({ ...result, memories }));
};

function go(to) {
  if (to !== route) {
    try { history.pushState({ route: to }, ''); } catch {}
  }
  route = to;
  render();
  app.focus({ preventScroll: true });
  scrollTo(0, 0);
}

function render() {
  if (!state) return;
  document.body.classList.toggle('big', state.settings.bigText);
  nav.hidden = false;
  nav.replaceChildren(...NAV.map(([id, label]) => h('button', { type: 'button', 'aria-current': route === id ? 'page' : null, onclick: () => go(id) }, label)));
  app.replaceChildren(h('div', { class: 'view' }, VIEWS[route]()));
}

function syncBubble() {
  if (state?.settings.bubble) mountBubble({ suggest: text => suggest(text, contactById(draft.contactId)), openApp: text => { if (text.trim()) draft.items.push({ mine: false, sender: '', text: text.trim() }); go('reply'); } });
  else removeBubble();
}

function lockApp() {
  state = null;
  pendingImport = null;
  draft = emptyDraft();
  vault.lock();
  removeBubble();
  nav.hidden = true;
  gate();
}

const hero = () => [h('img', { class: 'avatar', src: 'icons/icon-512.png', alt: 'Avatar de NEXI' }), h('h1', { class: 'brand' }, 'NEXI'), h('p', {}, 'Responde como tú')];

function welcome() {
  nav.hidden = true;
  app.replaceChildren(h('div', { class: 'view hero' }, hero(),
    h('ul', { class: 'points' }, h('li', {}, 'Aprende tu estilo a partir de los chats que tú importes.'), h('li', {}, 'Recuerda solo el contexto que confirmes.'), h('li', {}, 'Te ayuda a responder. Tú copias y envías.')),
    button('Comenzar', setup, 'primary wide'),
    h('details', { class: 'card' }, h('summary', {}, 'Privacidad'), h('p', { class: 'muted' }, 'Tus conversaciones son tuyas. NEXI procesa tus importaciones en este dispositivo y guarda tus datos cifrados. Solo si entras a una cuenta y lo permites, envía al servidor el mensaje y un poco de contexto para generar respuestas.'))));
}

function passForm(title, hint, confirm, submit) {
  const pass = h('input', { type: 'password', autocomplete: confirm ? 'new-password' : 'current-password', maxlength: '128', required: true });
  const again = confirm ? h('input', { type: 'password', autocomplete: 'new-password', maxlength: '128', required: true }) : null;
  const send = h('button', { type: 'submit', class: 'btn primary wide' }, confirm ? 'Crear mi espacio' : 'Desbloquear');
  const form = h('form', { onsubmit: async e => {
    e.preventDefault();
    if (confirm && pass.value.length < 10) return toast('Usa al menos 10 caracteres.');
    if (confirm && pass.value !== again.value) return toast('Las contraseñas no coinciden.');
    send.disabled = true;
    await submit(pass.value);
    send.disabled = false;
  } }, field('Contraseña', pass), again && field('Repite la contraseña', again), send);
  nav.hidden = true;
  app.replaceChildren(h('div', { class: 'view hero' }, hero(), h('h2', {}, title), h('p', { class: 'muted' }, hint), form, confirm ? null : button('Olvidé mi contraseña: borrar todo', wipe, 'danger wide')));
}

function setup() {
  passForm('Protege tus datos', 'Esta contraseña cifra todo lo que guardes. No se puede recuperar: si la olvidas, solo podrás borrar los datos.', true, async pass => {
    state = initialState();
    await vault.create(pass, state);
    navigator.storage?.persist?.();
    go('home');
  });
}

let failures = 0;
function gate() {
  passForm('Bienvenido de nuevo', 'Escribe tu contraseña para descifrar tus datos.', false, async pass => {
    try {
      state = await vault.unlock(pass);
      if (state.account && !state.account.user) {
        delete state.account;
        state.settings.consent = false;
      }
      failures = 0;
      route = 'home';
      render();
      syncBubble();
      } catch {
      failures++;
      await new Promise(r => setTimeout(r, Math.min(failures * 1000, 8000)));
      toast('Contraseña incorrecta.');
    }
  });
}

async function wipe() {
  if (!confirm('Se borrarán chats, perfiles, recuerdos y ajustes de este dispositivo. ¿Continuar?')) return;
  await vault.destroy();
  state = null;
  removeBubble();
  welcome();
}

function home() {
  const ready = state.chats.length > 0;
  return [
    ephemeral ? h('p', { class: 'card' }, 'Modo prueba: este visor no permite guardar. Todo se borra al cerrar.') : null,
    h('p', { class: 'status' }, navigator.onLine ? 'Motor local · con conexión' : 'Motor local · sin conexión'),
    h('h1', {}, 'Hola'),
    h('div', { class: 'card' }, h('p', {}, ready ? 'Tu estilo está listo.' : 'Importa un chat para comenzar.'), ready ? h('span', { class: 'tag' }, `Confianza: ${({ low: 'provisional', medium: 'media', high: 'alta' })[profileFor().confidence]}`) : null),
    button('Responder una conversación', () => go('reply'), 'primary wide'),
    state.account || !isNative ? null : button('Crear cuenta o entrar para usar la IA', () => go('settings'), 'wide'),
    h('div', { class: 'grid' }, button('Importar chat', () => go('chats')), button('Mi estilo', () => go('style')), button('Memoria', () => go('memory')), button('Premium', () => go('premium')))
  ];
}

function chats() {
  if (pendingImport) return importStep();
  const file = h('input', { type: 'file' });
  const paste = h('textarea', { placeholder: 'Ana: hola, ¿cómo vas?\nYo: bien jaja', maxlength: String(MAX_BYTES) });
  const read = async () => {
    const chosen = file.files[0];
    let raw = paste.value;
    if (chosen) {
      const zip = /\.zip$/i.test(chosen.name);
      if (!zip && !/\.txt$/i.test(chosen.name)) return toast('Elige el archivo ZIP o TXT que exportó WhatsApp.');
      if (!zip && chosen.size > 20 * 1024 * 1024) return toast('Ese TXT es demasiado grande.');
      try {
        raw = zip ? await chatFromZip(chosen) : await chosen.text();
      } catch (error) {
        return toast(error.message || 'No pude leer el archivo.');
      }
      if (raw.length > MAX_BYTES) raw = raw.slice(raw.indexOf('\n', raw.length - MAX_BYTES) + 1);
    }
    const parsed = parseChat(raw);
    if (!parsed.messages.length) return toast('No se pudieron reconocer mensajes.');
    pendingImport = { ...parsed, sourceType: chosen ? 'txt' : 'paste', fileName: chosen ? redact(chosen.name).slice(0, 80) : 'Texto pegado' };
    render();
  };
  const name = h('input', { maxlength: '60', placeholder: 'Nombre' });
  const relation = select(RELATIONS, '');
  return [
    h('h1', {}, 'Importar chat'),
    h('p', { class: 'muted' }, 'El archivo se lee en este dispositivo y no se conserva. Los chats incluyen datos de otras personas: importa solo lo necesario.'),
    field('Archivo ZIP o TXT de WhatsApp', file),
    field('O pega el texto', paste),
    button('Ver vista previa', read, 'primary wide'),
    button('Probar con un chat de ejemplo', () => { file.value = ''; paste.value = SAMPLE; read(); }, 'wide'),
    h('h2', {}, 'Importaciones'),
    state.chats.length ? state.chats.map(c => h('div', { class: 'card' }, h('p', {}, c.fileName), h('p', { class: 'muted' }, `${c.messageCount} mensajes tuyos · ${relationLabel(c.relation)} · ${new Date(c.importedAt).toLocaleDateString('es-CO')}`),
      button('Borrar chat y su perfil', () => {
        if (!confirm('¿Borrar esta importación, su perfil y sus recuerdos?')) return;
        state.chats = state.chats.filter(x => x.id !== c.id);
        state.memories = state.memories.filter(m => m.sourceChatId !== c.id);
        persist();
        render();
      }, 'danger small'))) : h('p', { class: 'muted' }, 'Aún no hay importaciones.'),
    h('h2', {}, 'Contactos'),
    state.contacts.map(c => h('div', { class: 'card' }, h('p', {}, c.displayName), h('p', { class: 'muted' }, relationLabel(c.relationshipLabel)),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: c.memoryEnabled, onchange: e => { c.memoryEnabled = e.target.checked; persist(); } }), 'Usar memoria con este contacto'),
      button('Eliminar contacto y sus datos', () => {
        if (!confirm(`¿Eliminar a ${c.displayName} y todos sus datos?`)) return;
        const owned = new Set(state.chats.filter(x => x.contactId === c.id).map(x => x.id));
        state.chats = state.chats.filter(x => !owned.has(x.id));
        state.memories = state.memories.filter(m => m.contactId !== c.id);
        state.contacts = state.contacts.filter(x => x.id !== c.id);
        if (draft.contactId === c.id) draft.contactId = '';
        persist();
        render();
      }, 'danger small'))),
    h('div', { class: 'card' }, field('Nuevo contacto', name), field('Perfil de relación', relation), button('Añadir contacto', () => {
      if (!addContact(name.value, relation.value)) return toast('Escribe un nombre.');
      persist();
      render();
    }, 'wide'))
  ];
}

function importStep() {
  const { messages, participants, skipped } = pendingImport;
  const me = select(participants.map(p => [p.name, `${p.name || 'Todo el texto es mío'} (${p.count})`]), (participants.find(p => p.name === 'Yo') || participants[0]).name, () => other());
  const contact = h('input', { maxlength: '60', placeholder: 'Opcional' });
  const relation = select(RELATIONS, '');
  const progress = h('p', { class: 'muted', role: 'status' });
  const other = () => { contact.value = participants.find(p => p.name && p.name !== me.value)?.name || ''; };
  other();
  const analyze = async () => {
    const mine = messages.filter(m => m.sender === me.value).map(m => m.text);
    progress.textContent = 'Extrayendo patrones…';
    await new Promise(r => setTimeout(r, 30));
    const profile = analyzeStyle(mine, participants.map(p => p.name));
    const candidates = extractCandidates(messages);
    const pairs = buildPairs(messages, me.value, participants.map(p => p.name));
    pendingImport.result = { profile, candidates, pairs, contactName: contact.value, relation: relation.value };
    render();
  };
  if (pendingImport.result) return preview();
  return [
    h('h1', {}, 'Vista previa'),
    h('p', { class: 'muted' }, `${messages.length} mensajes reconocidos · ${skipped} líneas omitidas. Los mensajes reenviados no se pueden identificar en un TXT.`),
    h('div', { class: 'card' }, messages.slice(0, 4).map(m => h('p', {}, h('strong', {}, m.sender ? `${m.sender}: ` : ''), redact(m.text).slice(0, 120)))),
    field('¿Cuál eres tú?', me),
    field('Contacto de esta conversación', contact),
    field('Perfil de relación', relation),
    h('p', { class: 'muted' }, 'Se extraerá: longitud, puntuación, emojis, abreviaciones, saludos, frases cortas repetidas y posibles recuerdos que tú confirmarás.'),
    progress,
    button('Analizar', analyze, 'primary wide'),
    button('Cancelar y descartar', () => { pendingImport = null; render(); }, 'wide')
  ];
}

function profileEditor(profile) {
  const list = (label, key) => {
    const input = h('input', { value: profile[key].join(', '), maxlength: '300', onchange: e => { profile[key] = e.target.value.split(',').map(x => redact(x).trim()).filter(Boolean).slice(0, 8); persist(); } });
    return field(label, input);
  };
  return [
    h('table', {}, h('tbody', {}, [
      ['Idioma', profile.language === 'en' ? 'Inglés' : 'Español'],
      ['Formalidad', profile.formality],
      ['Mensajes analizados', profile.messageCount],
      ['Palabras por mensaje', `${profile.avgWords} (mediana ${profile.medianWords})`],
      ['Mensajes con emojis', `${Math.round(profile.emojiRate * 100)}%`],
      ['Con punto final', `${Math.round(profile.finalPeriodRate * 100)}%`],
      ['Inician en minúscula', `${Math.round(profile.lowercaseStartRate * 100)}%`],
      ['Confianza', ({ low: 'Provisional (pocos mensajes)', medium: 'Media', high: 'Alta' })[profile.confidence]]
    ].map(([k, v]) => h('tr', {}, h('th', {}, k), h('td', {}, String(v)))))),
    list('Emojis frecuentes', 'emojis'), list('Abreviaciones', 'abbreviations'), list('Saludos', 'greetings'), list('Cierres', 'closings'), list('Frases propias', 'phrases')
  ];
}

function preview() {
  const { profile, candidates, pairs, contactName, relation } = pendingImport.result;
  const boxes = candidates.map(c => h('input', { type: 'checkbox' }));
  const saveAll = () => {
    const contact = contactName.trim() ? addContact(contactName, relation) : null;
    if (contact && relation) contact.relationshipLabel = relation;
    const chat = { id: uid(), sourceType: pendingImport.sourceType, fileName: pendingImport.fileName, importedAt: Date.now(), messageCount: profile.messageCount, relation, contactId: contact?.id || null, profile, pairs };
    state.chats.push(chat);
    if (contact) candidates.forEach((c, i) => { if (boxes[i].checked) state.memories.push(newMemory(contact.id, c.content, c.category, c.confidence, chat.id)); });
    pendingImport = null;
    persist();
    toast('Perfil guardado.');
    go('style');
  };
  return [
    h('h1', {}, 'Tu estilo'),
    h('p', { class: 'muted' }, `${pairs.length} respuestas tuyas guardadas como ejemplos, sin datos privados ni temas sensibles.`),
    profileEditor(profile),
    candidates.length && contactName.trim() ? [h('h2', {}, 'Posibles recuerdos'), candidates.map((c, i) => h('label', { class: 'check' }, boxes[i], h('span', {}, h('span', { class: 'tag' }, CATEGORIES[c.category]), ' ', c.content)))] : null,
    button('Guardar', saveAll, 'primary wide'),
    button('Descartar', () => { pendingImport = null; render(); }, 'wide')
  ];
}

function styleView() {
  if (!state.chats.length) return [h('h1', {}, 'Mi estilo'), h('p', {}, 'Todavía no hay un perfil.'), button('Importar chat', () => go('chats'), 'primary wide')];
  return [h('h1', {}, 'Mi estilo'), [...state.chats].reverse().map((c, i) => h('details', { class: 'card', open: i === 0 }, h('summary', {}, `${relationLabel(c.relation)} · ${c.fileName}`), profileEditor(c.profile)))];
}

function reply() {
  return composer({
    state,
    draft,
    replyCard,
    addContact,
    persist,
    usesServer: () => Boolean(isNative && state.account && state.settings.consent && state.settings.mode !== 'offline'),
    suggest: (text, seed, local) => suggest(text, contactById(draft.contactId), seed, state.settings.tone, draft.items, local ? 'offline' : state.settings.mode)
  });
}

function adjust(key, delta) {
  state.weights[key] = Math.max(-0.5, Math.min(0.5, (state.weights[key] || 0) + delta));
}

function learn(incoming, answer) {
  const contact = contactById(draft.contactId);
  const chat = [...state.chats].reverse().find(c => !contact || c.contactId === contact.id);
  const pair = cleanPair(incoming, answer);
  if (!chat || !pair) return false;
  chat.pairs = [...(chat.pairs || []), pair].slice(-1500);
  state.rejected = (state.rejected || []).filter(t => t !== answer);
  return true;
}

function replyCard(option, incoming) {
  const text = h('textarea', { 'aria-label': `Respuesta ${option.tone}`, value: option.text, maxlength: '500' });
  const feedback = good => {
    if (good) learn(incoming, text.value);
    else state.rejected = [...(state.rejected || []), text.value].slice(-200);
    if (/\p{Extended_Pictographic}/u.test(text.value)) adjust('emoji', good ? 0.1 : -0.1);
    if (text.value.split(/\s+/).length <= 4) adjust('short', good ? 0.1 : -0.1);
    persist();
    toast('Gracias, lo tendré en cuenta.');
  };
  const remember = () => {
    if (text.value === option.text) return toast('Primero edita la respuesta.');
    if (!learn(incoming, text.value)) return toast('No se guardó: importa un chat de ese contacto y evita datos privados.');
    persist();
    toast('Aprendido. La próxima vez usaré tu versión.');
  };
  return h('div', { class: 'card' }, h('span', { class: 'tag' }, option.tone), h('span', { class: 'muted' }, ` ${option.note}`), text,
    h('div', { class: 'row' }, button('Copiar', () => copy(text.value), 'primary small'), button('Se parece a mí', () => feedback(true), 'small'), button('No se parece', () => feedback(false), 'small'), button('Guardar edición', remember, 'small')));
}

function memory() {
  if (!state.contacts.length) return [h('h1', {}, 'Memoria'), h('p', {}, 'Añade un contacto para guardar recuerdos.'), button('Añadir contacto', () => go('chats'), 'primary wide')];
  const contact = select(state.contacts.map(c => [c.id, c.displayName]), state.contacts[0].id);
  const content = h('input', { maxlength: '200', placeholder: 'Ej.: Quedamos en confirmar el plan' });
  const category = select(Object.entries(CATEGORIES), 'pending_topic');
  return [
    h('h1', {}, 'Memoria'),
    h('div', { class: 'card' }, field('Contacto', contact), field('Recuerdo', content), field('Tipo', category), button('Guardar recuerdo', () => {
      if (!content.value.trim()) return toast('Escribe el recuerdo.');
      state.memories.push(newMemory(contact.value, content.value, category.value, category.value === 'uncertain' ? 'low' : 'high'));
      persist();
      render();
    }, 'primary wide')),
    state.contacts.map(c => {
      const items = state.memories.filter(m => m.contactId === c.id);
      return items.length ? [h('h2', {}, c.displayName), items.map(m => {
        const input = h('input', { value: m.content, maxlength: '200', 'aria-label': 'Recuerdo', onchange: e => { m.content = redact(e.target.value).slice(0, 200); persist(); } });
        const source = state.chats.find(x => x.id === m.sourceChatId);
        return h('div', { class: 'card' }, h('span', { class: 'tag' }, CATEGORIES[m.category]), input, h('p', { class: 'muted' }, `${new Date(m.createdAt).toLocaleDateString('es-CO')} · ${source ? source.fileName : 'Manual'}${m.expiresAt ? ` · caduca ${new Date(m.expiresAt).toLocaleDateString('es-CO')}` : ''}`),
          button('Eliminar', () => { state.memories = state.memories.filter(x => x.id !== m.id); persist(); render(); }, 'danger small'));
      })] : null;
    })
  ];
}

function premium() {
  const rows = [['Importar ZIP, TXT y texto', 'Más perfiles por contexto'], ['Perfil de estilo básico', 'Análisis más detallado'], ['Sugerencias locales', 'Más tonos y personalización'], ['Memoria editable', 'Más capacidad local'], ['Capturas manuales', 'Herramientas de organización'], ['Bubble básica', 'Personalizar Bubble']];
  return [
    h('h1', {}, 'NEXI ', h('span', { class: 'tag gold' }, '♛ Premium')),
    h('p', {}, 'Premium todavía no está disponible y no se cobra nada.'),
    h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Gratis (disponible)'), h('th', { class: 'gold' }, 'Premium (propuesta)'))), h('tbody', {}, rows.map(r => h('tr', {}, r.map(c => h('td', {}, c)))))),
    h('p', { class: 'muted' }, 'La suscripción requiere publicar una app Android con Google Play Billing. Borrar, exportar y proteger tus datos siempre será gratis.')
  ];
}

async function exportData() {
  if (!confirm('El archivo exportado NO va cifrado. Guárdalo en un lugar seguro. ¿Continuar?')) return;
  await saveFile('nexi-datos.json', 'application/json', JSON.stringify(state, (key, value) => (key === 'account' ? undefined : value), 2));
}

function disconnect() {
  delete state.account;
  state.settings.consent = false;
  persist();
  render();
}

function accountCard() {
  if (!isNative) return h('p', { class: 'card muted' }, 'La IA en servidor funciona en la app de Android.');
  if (state.account) {
    const current = h('input', { type: 'password', autocomplete: 'current-password', maxlength: '128', required: true });
    return h('div', { class: 'card' }, h('p', {}, `Conectado como ${state.account.user}`),
      h('div', { class: 'row' }, button('Probar conexión', async () => {
        try {
          const info = await serverStatus(state.account, persist);
          toast(info.listo ? `IA lista: ${info.modelo}` : 'Conectado, pero el modelo no está listo en la laptop.');
        } catch (error) {
          toast(error.message);
        }
      }, 'small'), button('Cerrar sesión', () => {
        logout(state.account).catch(() => {});
        disconnect();
      }, 'small danger')),
      h('details', {}, h('summary', {}, 'Eliminar mi cuenta del servidor'),
        h('form', { onsubmit: async e => {
          e.preventDefault();
          if (!confirm('Se borrará tu cuenta del servidor. ¿Continuar?')) return;
          try {
            await removeAccount(state.account, persist, current.value);
            disconnect();
            toast('Cuenta eliminada.');
          } catch (error) {
            toast(error.message);
          }
        } }, field('Contraseña de la cuenta', current), h('button', { type: 'submit', class: 'btn small danger' }, 'Eliminar cuenta'))));
  }
  const user = h('input', { type: 'text', autocomplete: 'username', autocapitalize: 'none', spellcheck: false, minlength: '3', maxlength: '30', pattern: '[A-Za-z0-9._\\-]{3,30}', required: true });
  const password = h('input', { type: 'password', autocomplete: signingUp ? 'new-password' : 'current-password', minlength: '10', maxlength: '128', required: true });
  const again = h('input', { type: 'password', autocomplete: 'new-password', maxlength: '128', required: signingUp });
  const enter = h('button', { type: 'submit', class: 'btn primary wide' }, signingUp ? 'Crear mi cuenta' : 'Entrar');
  return h('form', { class: 'card', onsubmit: async e => {
    e.preventDefault();
    if (signingUp && password.value !== again.value) return toast('Las contraseñas no coinciden.');
    enter.disabled = true;
    try {
      state.account = signingUp ? await register(user.value, password.value) : await login(user.value, password.value);
      state.settings.mode = 'auto';
      state.settings.consent = confirm('¿Permitir que NEXI envíe al servidor el mensaje, algo de contexto y ejemplos de tu estilo para generar respuestas? Quien administra el servidor podría verlos mientras se procesan; no se guardan.');
      signingUp = false;
      persist();
      render();
      toast('Cuenta conectada.');
    } catch (error) {
      toast(error.message || 'No hay conexión con el servidor.');
      enter.disabled = false;
    }
  } }, h('p', {}, signingUp ? 'Crear cuenta de NEXI' : 'Entrar a tu cuenta de NEXI'),
    field('Usuario', user), field('Contraseña (mínimo 10 caracteres)', password),
    signingUp ? field('Repite la contraseña', again) : null,
    enter,
    button(signingUp ? 'Ya tengo cuenta' : 'Crear una cuenta nueva', () => { signingUp = !signingUp; render(); }, 'wide'));
}

function settings() {
  const s = state.settings;
  const toggle = (label, key, after) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: s[key], onchange: e => { s[key] = e.target.checked; persist(); after?.(); } }), label);
  return [
    h('h1', {}, 'Ajustes'),
    field('Modo de respuesta', select([['offline', 'Offline'], ['auto', 'Automático'], ['online', 'Online']], s.mode, e => { s.mode = e.target.value; persist(); render(); })),
    toggle('Activar NEXI Bubble (dentro de la app)', 'bubble', syncBubble),
    h('p', { class: 'muted' }, 'La burbuja sobre otras apps requiere la versión Android nativa.'),
    toggle('Texto grande', 'bigText', render),
    h('h2', {}, 'IA en servidor'),
    h('p', { class: 'muted' }, 'Cada persona usa su propia cuenta. No se envían nombres de contactos ni los temas sensibles que se detecten.'),
    accountCard(),
    state.account ? toggle('Permito enviar esos datos al servidor', 'consent') : null,
    h('h2', {}, 'Tus datos'),
    h('p', { class: 'muted' }, 'Se guardan cifrados (AES-256-GCM) en este dispositivo. La app se bloquea tras 5 minutos en segundo plano.'),
    button('Exportar datos', exportData, 'wide'),
    ephemeral ? null : button('Bloquear ahora', lockApp, 'wide'),
    button('Borrar todos los datos', wipe, 'danger wide')
  ];
}

const VIEWS = { home, chats, reply, memory, settings, style: styleView, premium };

document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenAt = Date.now();
  else if (state && !ephemeral && hiddenAt && Date.now() - hiddenAt > LOCK_AFTER) lockApp();
});

addEventListener('popstate', e => {
  if (!state) return;
  route = e.state?.route || 'home';
  render();
});

function startEphemeral() {
  ephemeral = true;
  state = initialState();
  render();
}

async function start() {
  if (window.top !== window.self) return;
  if (!isNative && document.querySelector('link[rel=manifest]') && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  if (!crypto.subtle) return startEphemeral();
  try {
    if (await vault.exists()) gate();
    else welcome();
  } catch {
    startEphemeral();
  }
}

start();
