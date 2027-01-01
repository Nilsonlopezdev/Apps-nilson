import { redact, isPrivate, isSensitive, uni, uid } from './privacy.js';

export const CATEGORIES = { confirmed_fact: 'Dato confirmado', preference: 'Preferencia', pending_topic: 'Tema pendiente', recent_context: 'Contexto reciente', uncertain: 'Posible tema' };

const WHEN = uni(/\b(lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo|mañana|hoy|fin de semana|finde|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\b/i);
const EVENT = uni(/\b(reuni[oó]n|cita|cumplea|examen|entrega|viaje|partido de|concierto|fiesta|almuerzo|cena|clase|entrevista)/i);
const HEDGE = uni(/\b(quiz[aá]s?|tal vez|creo|a lo mejor|puede que|capaz|ojal[aá]|si puedo|no s[eé]|depende)\b/i);
const PENDING = uni(/\b(me avisas|te aviso|me confirmas|te confirmo|queda(mos)? pendiente|pendiente|quedamos en|luego miramos|despu[eé]s vemos)\b/i);
const PREFERENCE = uni(/\b(prefiero|me gusta que|mejor (escr[ií]beme|ll[aá]mame)|no me (llames|escribas)|me encanta)\b/i);
const JOKE = /jaja|jeje|😂|🤣/i;

export function extractCandidates(messages, limit = 12) {
  const seen = new Set();
  const out = [];
  for (let i = messages.length - 1; i >= 0 && out.length < limit; i--) {
    const { sender, text } = messages[i];
    if (text.length > 220 || text.length < 8 || isPrivate(text) || isSensitive(text) || JOKE.test(text)) continue;
    const question = text.includes('?');
    let category = null;
    if (PENDING.test(text)) category = 'pending_topic';
    else if (question) continue;
    else if (HEDGE.test(text) && (WHEN.test(text) || EVENT.test(text))) category = 'uncertain';
    else if (PREFERENCE.test(text)) category = 'preference';
    else if (WHEN.test(text) && EVENT.test(text)) category = 'confirmed_fact';
    else if (WHEN.test(text)) category = 'recent_context';
    if (!category) continue;
    const content = `${sender ? `${sender}: ` : ''}${text.replace(/\s+/g, ' ')}`.slice(0, 200);
    if (seen.has(content)) continue;
    seen.add(content);
    out.push({ content, category, confidence: category === 'confirmed_fact' || category === 'preference' ? 'medium' : 'low' });
  }
  return out;
}

const tokens = t => new Set((t.toLowerCase().match(/\p{L}{4,}/gu) || []).filter(w => !['para', 'pero', 'como', 'este', 'esta', 'cuando', 'porque'].includes(w)));

export function relevantMemories(memories, contact, incoming) {
  if (!contact || contact.memoryEnabled === false) return [];
  const words = tokens(incoming);
  const now = Date.now();
  return memories
    .filter(m => m.contactId === contact.id && (!m.expiresAt || m.expiresAt > now))
    .map(m => ({ m, score: [...tokens(m.content)].filter(w => words.has(w)).length + (m.category === 'preference' || m.category === 'pending_topic' ? 0.5 : 0) }))
    .filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(x => x.m);
}

export function newMemory(contactId, content, category, confidence, sourceChatId = null) {
  const createdAt = Date.now();
  const days = category === 'recent_context' ? 30 : category === 'uncertain' ? 45 : 0;
  return { id: uid(), contactId, content: redact(content).slice(0, 200), category, confidence, sourceChatId, createdAt, expiresAt: days ? createdAt + days * 864e5 : null };
}
