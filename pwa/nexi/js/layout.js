const TIME = /(?<!(?:^|\s)(?:a las|a la|las|hasta|desde|tipo|sobre|at)\s)(?<=^|\s)(?:(?:editado|edited)\s+)?\d{1,2}[:.]\d{2}(?:\s*[ap]\.?\s?m\.?)?[\s✓✔√vVwW/\\|]*$/i;
const MARKS = /^(?:[✓✔√]+|vv|w|\/\/|\d{1,2}:\d{2})$/i;
const LABEL = /^(?:reenviado|forwarded|reenviado muchas veces)$/i;
const QUOTE = /^(?:tú|tu|you)$/i;
const NOISE = /^(hoy|ayer|today|yesterday|lunes|martes|miércoles|jueves|viernes|sábado|domingo|\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}|\d{1,2} de \p{L}+ de \d{4}|mensajes no leídos|\d+ mensajes? no leídos?)$/iu;
const SYSTEM = /(se eliminó este mensaje|eliminaste este mensaje|this message was deleted|llamada perdida|videollamada perdida|missed (?:voice|video) call|cifrad[oa]s? de extremo|end-to-end encrypted|se unió usando|cambió el asunto)/i;
const INPUT = /^\W{0,3}(mensaje|escribe un mensaje|message|type a message)\W{0,3}$/i;
const STATUS = /(en línea|en linea|online|últ\.? ?vez|ult\.? ?vez|last seen|escribiendo|typing)/i;

const clean = text => String(text).replace(TIME, '').replace(/\s*[✓]+\s*$/u, '').replace(/\s+/g, ' ').trim();
const meaningful = text => /[\p{L}\p{N}\p{Extended_Pictographic}?]/u.test(text);

export function readConversation(lines, width, height) {
  const sorted = lines.filter(l => l.text && l.text.trim()).sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
  const status = sorted.find(l => l.y0 < Math.min(height * 0.2, width * 0.45) && STATUS.test(l.text));
  const titleLimit = status ? status.y0 : Math.min(height * 0.11, width * 0.24);
  const title = sorted.find(l => l !== status && l.y0 < titleLimit && l.y0 > titleLimit - width * 0.15 && l.x0 > width * 0.11 && l.x0 < width * 0.33 && /\p{L}{2}/u.test(l.text));
  const top = status ? status.y1 : title ? title.y1 : 0;
  const input = sorted.find(l => l.y0 > height - Math.min(height * 0.2, width * 0.45) && INPUT.test(l.text.trim()));
  const bottom = input ? input.y0 : height + 1;
  const blocks = [];
  for (const line of sorted) {
    if (line.y0 < top || line.y0 >= bottom || line === title) continue;
    const text = clean(line.text);
    if (!text || !meaningful(text) || MARKS.test(text) || LABEL.test(text) || NOISE.test(text) || SYSTEM.test(text) || (line.confidence !== undefined && line.confidence < 35)) continue;
    const h = line.y1 - line.y0;
    const block = blocks[blocks.length - 1];
    if (block && line.y0 - block.y1 < h * 0.85 && Math.abs(line.x0 - block.x0) < width * 0.05) {
      block.lines.push({ ...line, text });
      block.x0 = Math.min(block.x0, line.x0);
      block.x1 = Math.max(block.x1, line.x1);
      block.y1 = line.y1;
    } else {
      blocks.push({ x0: line.x0, x1: line.x1, y1: line.y1, lines: [{ ...line, text }] });
    }
  }
  const messages = [];
  let speaker = '';
  for (const block of blocks) {
    const left = block.x0;
    const right = width - block.x1;
    if (Math.abs(left - right) < width * 0.04 && left > width * 0.14) continue;
    const mine = right < left;
    let parts = block.lines;
    if (QUOTE.test(parts[0].text)) continue;
    if (!mine && parts.length > 1 && parts[0].colored && parts[0].text.length <= 30) {
      speaker = parts[0].text.replace(/^~\s*/, '');
      parts = parts.slice(1);
    }
    messages.push({ mine, sender: mine ? '' : speaker, text: parts.map(l => l.text).join(' ') });
  }
  return { contact: title ? clean(title.text) : '', messages: messages.slice(-40) };
}

const same = (a, b) => a.mine === b.mine && a.text.toLowerCase().replace(/\W+/g, '') === b.text.toLowerCase().replace(/\W+/g, '');

export function joinThreads(previous, next) {
  for (let k = Math.min(previous.length, next.length); k > 0; k--) {
    if (previous.slice(-k).every((m, i) => same(m, next[i]))) return [...previous, ...next.slice(k)];
  }
  return [...previous, ...next];
}

export const transcript = (messages, contact) => messages.map(m => `${m.mine ? 'Yo' : m.sender || contact || 'Contacto'}: ${m.text.replace(/\s+/g, ' ').trim()}`).join('\n');

export function pendingText(messages) {
  let end = messages.length - 1;
  while (end >= 0 && messages[end].mine) end--;
  const block = [];
  for (let i = end; i >= 0 && !messages[i].mine && block.length < 3; i--) block.unshift(messages[i].text);
  return { text: block.join(' ').slice(0, 2000), answered: end < messages.length - 1 };
}
