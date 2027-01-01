import { h, button, copy } from './dom.js';

const root = () => document.getElementById('bubble-root');

export function removeBubble() {
  root().replaceChildren();
}

export function mountBubble({ suggest, openApp }) {
  removeBubble();
  let panel = null;
  let drag = null;
  let moved = false;
  const bubble = h('button', { type: 'button', class: 'bubble', 'aria-label': 'Abrir NEXI Bubble' }, h('img', { src: 'icons/icon-192.png', alt: '' }));

  const place = (x, y) => {
    bubble.style.left = `${Math.min(Math.max(x, 4), innerWidth - 62)}px`;
    bubble.style.top = `${Math.min(Math.max(y, 4), innerHeight - 130)}px`;
  };

  const close = () => {
    panel?.remove();
    panel = null;
  };

  const open = () => {
    const input = h('textarea', { 'aria-label': 'Mensaje detectado', placeholder: 'Pega aquí el mensaje', maxlength: '2000' });
    const results = h('div', {});
    const run = async () => {
      if (!input.value.trim()) return;
      const { options } = await suggest(input.value.trim());
      results.replaceChildren(...options.slice(0, 3).map(o => {
        const text = h('textarea', { 'aria-label': `Respuesta ${o.tone}`, value: o.text });
        return h('div', { class: 'card' }, h('span', { class: 'tag' }, o.tone), text, h('div', { class: 'row' }, button('Copiar', () => copy(text.value), 'small')));
      }));
    };
    panel = h('section', { class: 'panel', role: 'dialog', 'aria-label': 'NEXI' },
      h('header', {}, h('img', { src: 'icons/icon-192.png', alt: '' }), h('strong', {}, 'NEXI'), button('Cerrar', close, 'small')),
      input,
      h('div', { class: 'row' }, button('Sugerir', run, 'primary small'), button('Abrir NEXI', () => { close(); openApp(input.value); }, 'small')),
      results);
    root().append(panel);
  };

  bubble.addEventListener('pointerdown', e => {
    bubble.setPointerCapture(e.pointerId);
    drag = { x: e.clientX - bubble.offsetLeft, y: e.clientY - bubble.offsetTop, sx: e.clientX, sy: e.clientY };
    moved = false;
  });
  bubble.addEventListener('pointermove', e => {
    if (!drag) return;
    if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 6) moved = true;
    if (moved) place(e.clientX - drag.x, e.clientY - drag.y);
  });
  bubble.addEventListener('pointerup', () => { drag = null; });
  bubble.addEventListener('pointercancel', () => { drag = null; });
  bubble.addEventListener('click', () => {
    if (moved) return;
    if (panel) close();
    else open();
  });
  root().append(bubble);
  place(innerWidth - 70, innerHeight * 0.55);
}
