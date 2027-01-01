import { h, button, field, select, toast, saveFile } from './dom.js';
import { parseChat } from './parser.js';
import { TONES } from './engine.js';
import { readImage, recognize, captureScreen, captureAvailable } from './ocr.js';
import { readConversation, pendingText, joinThreads, transcript } from './layout.js';

export function composer({ state, draft, suggest, usesServer, replyCard, addContact, persist }) {
  const results = h('div', { 'aria-live': 'polite' });
  const list = h('div', { class: 'thread' });
  const status = h('p', { class: 'muted', role: 'status' });
  const preview = h('img', { class: 'shot', alt: 'Captura elegida', hidden: true });
  let seed = 0;
  let turn = 0;
  let timer;
  let clock;

  const contacts = () => [['', 'Sin contacto'], ...state.contacts.map(c => [c.id, c.displayName])];
  const contactSelect = select(contacts(), draft.contactId, e => { draft.contactId = e.target.value; detected(); run(); });

  const detected = () => {
    const known = state.contacts.some(c => c.displayName.toLowerCase() === draft.detected.toLowerCase());
    detectedBox.replaceChildren(...(draft.detected && !known ? [h('span', { class: 'muted' }, `Detectado: ${draft.detected}`), button('Guardar contacto', () => {
      const contact = addContact(draft.detected);
      if (!contact) return;
      persist();
      draft.contactId = contact.id;
      contactSelect.replaceChildren(...contacts().map(([v, t]) => h('option', { value: v }, t)));
      contactSelect.value = contact.id;
      detected();
    }, 'small')] : []));
  };
  const detectedBox = h('div', { class: 'row' });

  const show = (text, answered, { options, memories, uncertainty, note, engine }, pending) => results.replaceChildren(
    h('blockquote', {}, text),
    pending || '',
    engine === 'online' ? h('p', { class: 'status' }, 'Generado con tu servidor') : '',
    note ? h('p', { class: 'muted' }, note) : '',
    answered ? h('p', { class: 'muted' }, 'El último mensaje es tuyo. Estas opciones responden al anterior de la otra persona.') : '',
    uncertainty === 'alta' ? h('p', { class: 'muted' }, 'No estoy seguro del sentido. Revisa los mensajes antes de enviar.') : '',
    ...memories.map(m => h('p', { class: 'muted' }, `Ten presente: ${m.content}`)),
    ...options.map(o => replyCard(o, text)),
    button('Otras opciones', () => { seed++; run(); }, 'wide'));

  const run = async () => {
    const current = ++turn;
    clearInterval(clock);
    const { text, answered } = pendingText(draft.items);
    if (!text.trim()) return results.replaceChildren(h('p', { class: 'empty' }, 'Las respuestas aparecerán aquí.'));
    results.replaceChildren(h('p', { class: 'muted busy' }, 'Preparando respuestas…'));
    try {
      const quick = await suggest(text, seed, true);
      if (current !== turn) return;
      if (!usesServer()) return show(text, answered, quick);
      let seconds = 0;
      const waiting = h('p', { class: 'muted busy', role: 'status' });
      const tick = () => { waiting.textContent = `Mientras tanto usa estas. La IA del servidor está pensando… ${seconds++} s`; };
      tick();
      clock = setInterval(tick, 1000);
      show(text, answered, quick, waiting);
      const full = await suggest(text, seed);
      if (current !== turn) return;
      clearInterval(clock);
      show(text, answered, full);
    } catch {
      if (current !== turn) return;
      clearInterval(clock);
      results.replaceChildren(h('p', { class: 'muted' }, 'No pude preparar las respuestas.'), button('Reintentar', run, 'wide'));
    }
  };

  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(run, 500);
  };

  const draw = () => {
    list.replaceChildren(...draft.items.map((item, i) => {
      const text = h('textarea', { 'aria-label': `Mensaje ${i + 1}`, rows: '2', maxlength: '500', value: item.text, oninput: e => { item.text = e.target.value; later(); } });
      return h('div', { class: item.mine ? 'msg mine' : 'msg' },
        h('div', { class: 'msg-head' },
          h('button', { type: 'button', class: 'who', 'aria-label': 'Cambiar quién envió el mensaje', onclick: () => { item.mine = !item.mine; draw(); run(); } }, item.mine ? 'Yo ⇄' : `${item.sender || draft.detected || 'La otra persona'} ⇄`),
          h('button', { type: 'button', class: 'drop-msg', 'aria-label': 'Quitar mensaje', onclick: () => { draft.items.splice(i, 1); draw(); run(); } }, '✕')),
        text);
    }));
    if (!draft.items.length) list.append(h('p', { class: 'empty' }, 'Sube una captura o agrega el mensaje.'));
  };

  const append = h('input', { type: 'checkbox' });
  const report = (stage, progress) => { status.textContent = `Leyendo: ${stage} ${Math.round((progress || 0) * 100)}%`; };

  const exportChat = async () => {
    if (!draft.items.length) return toast('No hay mensajes para exportar.');
    if (!confirm('El chat se exporta sin cifrar. ¿Continuar?')) return;
    await saveFile('nexi-chat.txt', 'text/plain', transcript(draft.items, draft.detected));
  };

  const apply = async job => {
    status.textContent = 'Leyendo la conversación…';
    status.classList.add('busy');
    try {
      const { lines, width, height } = await job();
      const { contact, messages } = readConversation(lines, width, height);
      if (!messages.length) throw new Error('No reconocí mensajes. Prueba con una captura más nítida.');
      draft.items = append.checked ? joinThreads(draft.items, messages).slice(-200) : messages;
      draft.detected = contact || draft.detected;
      const match = state.contacts.find(c => c.displayName.toLowerCase() === contact.toLowerCase());
      draft.contactId = match ? match.id : '';
      contactSelect.value = draft.contactId;
      status.textContent = `${draft.items.length} mensajes en la conversación. Revisa quién envió cada uno.`;
      seed = 0;
      detected();
      draw();
      await run();
      results.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (error) {
      status.textContent = error.message || 'No se pudo leer la imagen.';
    } finally {
      status.classList.remove('busy');
    }
  };

  const load = file => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    preview.onload = () => URL.revokeObjectURL(url);
    preview.src = url;
    preview.hidden = false;
    apply(() => readImage(file, report));
  };

  const file = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', class: 'sr', onchange: e => { load(e.target.files[0]); e.target.value = ''; } });
  const zone = h('label', { class: 'dropzone', ondragover: e => e.preventDefault(), ondrop: e => { e.preventDefault(); load(e.dataTransfer.files[0]); } },
    file, h('strong', {}, 'Subir captura del chat'), h('span', { class: 'muted' }, 'Toca, arrastra o pega una imagen'));

  const pasted = h('textarea', { placeholder: 'Escribe el mensaje que te llegó o pega el chat', maxlength: '5000', 'aria-label': 'Mensaje o chat en texto' });
  const addText = () => {
    const { messages } = parseChat(pasted.value);
    if (!messages.length) return toast('Escribe o pega un mensaje.');
    draft.items = [...draft.items, ...messages.slice(-20).map(m => ({ mine: /^(yo|me)$/i.test(m.sender), sender: /^(yo|me)$/i.test(m.sender) ? '' : m.sender, text: m.text.slice(0, 500) }))].slice(-40);
    pasted.value = '';
    draw();
    run();
  };

  const tones = h('div', { class: 'chips', role: 'group', 'aria-label': 'Tono' }, TONES.map(tone => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(state.settings.tone === tone), onclick: e => {
    state.settings.tone = tone;
    [...tones.children].forEach(c => c.setAttribute('aria-pressed', String(c === e.currentTarget)));
    persist();
    run();
  } }, tone)));

  const root = h('div', { class: 'composer', onpaste: e => {
    const image = [...(e.clipboardData?.files || [])].find(f => f.type.startsWith('image/'));
    if (image) { e.preventDefault(); load(image); }
  } },
    h('h1', {}, 'Responde como tú'),
    h('section', { class: 'step' }, h('h2', {}, h('span', {}, '1'), 'Captura'), zone,
      captureAvailable() ? button('Capturar pantalla', () => apply(async () => recognize(await captureScreen(), report)), 'small wide') : null,
      h('label', { class: 'check' }, append, 'Sumar la siguiente captura a esta conversación'),
      preview, status,
      h('details', {}, h('summary', {}, 'Escribir o pegar texto'), pasted, button('Agregar', addText, 'small wide'))),
    h('section', { class: 'step' }, h('h2', {}, h('span', {}, '2'), 'Conversación'), field('Contacto', contactSelect), detectedBox, list,
      h('div', { class: 'row' }, button('Exportar chat', exportChat, 'small'), button('Vaciar', () => { draft.items = []; draft.detected = ''; detected(); draw(); run(); }, 'small'))),
    h('section', { class: 'step answers' }, h('h2', {}, h('span', {}, '3'), 'Respuestas'), tones, results));

  draw();
  detected();
  run();
  return root;
}
