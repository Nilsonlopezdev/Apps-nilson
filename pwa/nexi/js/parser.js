export const MAX_BYTES = 5 * 1024 * 1024;
const MAX_LINES = 120000;
const HEADER = /^\[?(\d{1,4}[\/.-]\d{1,2}[\/.-]\d{1,4}),?\s+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]\.?\s?m\.?)?)\]?\s*(?:[-–]\s*)?(.*)$/i;
const AUTHOR = /^([^:]{1,60}):\s?(.*)$/;
const PLAIN_AUTHOR = /^([\p{L}\p{M}\p{N} ._'~\p{Extended_Pictographic}]{1,30}):\s+(.+)$/u;
const OMITTED = /(multimedia omitido|media omitted|(imagen|audio|video|sticker|gif|documento) omitid[oa]|(image|audio|video|sticker|GIF|document) omitted|\(archivo adjunto\)|\(file attached\)|se elimin[oó] este mensaje|eliminaste este mensaje|this message was deleted|you deleted this message|llamada perdida|missed (voice|video) call)/i;
const EDITED = /\s*<(se editó este mensaje\.?|this message was edited)>/gi;

export function parseChat(raw) {
  const lines = String(raw).replace(/[\u200e\u200f\u202a-\u202e\ufeff]/g, '').replace(/[\u00a0\u202f]/g, ' ').split(/\r?\n/).slice(0, MAX_LINES);
  const exported = lines.some(l => HEADER.test(l));
  const messages = [];
  let current = null;
  let skipped = 0;
  for (const line of lines) {
    const header = exported ? line.match(HEADER) : null;
    const body = header ? header[3] : line;
    const author = exported ? (header && body.match(AUTHOR)) : body.match(PLAIN_AUTHOR);
    if (author) {
      current = { sender: author[1].trim(), text: author[2], quoted: false };
      messages.push(current);
    } else if (header) {
      current = null;
      skipped++;
    } else if (!exported && line.trim()) {
      messages.push({ sender: '', text: line, quoted: false });
    } else if (current && line.trim()) {
      current.text += `\n${line}`;
    }
  }
  const clean = messages.map(m => ({ ...m, text: m.text.replace(EDITED, '').trim(), quoted: /^\s*>/.test(m.text) }))
    .filter(m => {
      const ok = m.text && !OMITTED.test(m.text) && !m.quoted;
      if (!ok) skipped++;
      return ok;
    });
  const counts = new Map();
  for (const m of clean) counts.set(m.sender, (counts.get(m.sender) || 0) + 1);
  const participants = [...counts].sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count }));
  return { messages: clean, participants, skipped };
}
