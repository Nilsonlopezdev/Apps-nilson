import { isNative, call } from './native.js';

export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'class') el.className = value;
    else if (key === 'value') el.dataset.value = value;
    else if (key === 'checked') el.checked = true;
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat(Infinity).filter(c => c !== null && c !== undefined && c !== false));
  if (props && props.value !== undefined && props.value !== null) el.value = props.value;
  return el;
}

export const button = (label, onclick, cls = '') => h('button', { type: 'button', class: `btn ${cls}`, onclick }, label);

export function field(label, control) {
  const id = `f${Math.random().toString(36).slice(2, 9)}`;
  control.id = id;
  return [h('label', { for: id }, label), control];
}

export const select = (options, value, onchange) => h('select', { value, onchange }, options.map(([v, t]) => h('option', { value: v }, t)));

let timer;
export function toast(message) {
  const box = document.getElementById('toast');
  box.textContent = message;
  box.classList.add('on');
  clearTimeout(timer);
  timer = setTimeout(() => box.classList.remove('on'), 2600);
}

export async function saveFile(name, type, text) {
  if (isNative) {
    await call('save', { name, mime: type, text }).then(() => toast('Archivo guardado.')).catch(e => toast(e.message));
    return;
  }
  const file = new File([text], name, { type });
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file] }).catch(() => {});
    return;
  }
  const url = URL.createObjectURL(file);
  h('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copy(text) {
  try {
    if (isNative) await call('copy', { text });
    else await navigator.clipboard.writeText(text);
    toast('Copiado. Pégalo y envíalo tú.');
  } catch {
    toast('No se pudo copiar. Selecciona el texto manualmente.');
  }
}
