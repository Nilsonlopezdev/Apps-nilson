import { redact, uni } from './privacy.js';

const EMOJI = /\p{Extended_Pictographic}(\u200d\p{Extended_Pictographic}|\ufe0f|\p{Emoji_Modifier})*/gu;
const ABBR = ['q', 'xq', 'pq', 'tmb', 'tb', 'tbn', 'bn', 'dnd', 'porfa', 'porfis', 'pls', 'ntp', 'msj', 'finde', 'tqm', 'vdd', 'k', 'thx', 'u'];
const GREETINGS = ['hola', 'holaa', 'holi', 'buenas', 'buenos días', 'buenas tardes', 'buenas noches', 'qué más', 'que mas', 'quiubo', 'ey', 'hey', 'hi', 'hello'];
const CLOSINGS = ['chao', 'chau', 'adiós', 'adios', 'nos vemos', 'hablamos', 'cuídate', 'cuidate', 'bye', 'feliz noche', 'que descanses', 'vale pues', 'listo pues'];

const FORMAL = uni(/\b(usted|cordial|estimad[oa]|atentamente|señor|señora|quedo atento|por favor)\b/i);

const top = (map, n, min = 1) => [...map].filter(e => e[1] >= min).sort((a, b) => b[1] - a[1]).slice(0, n).map(e => e[0]);
const bump = (map, k) => map.set(k, (map.get(k) || 0) + 1);
const median = arr => arr.slice().sort((a, b) => a - b)[Math.floor(arr.length / 2)];
const starts = (text, word) => text === word || (text.startsWith(word) && !/\p{L}/u.test(text[word.length]));

export function detectLanguage(text) {
  const words = String(text).toLowerCase().match(/\p{L}+/gu) || [];
  const es = new Set(['que', 'de', 'no', 'si', 'el', 'la', 'y', 'es', 'por', 'hola', 'pero', 'como', 'me', 'te', 'ya', 'bien', 'vas', 'hoy']);
  const en = new Set(['the', 'you', 'and', 'is', 'are', 'what', 'hi', 'hello', 'how', 'to', 'i', 'it', 'do', 'can', 'thanks', 'ok', 'will']);
  let a = 0;
  let b = 0;
  for (const w of words) {
    if (es.has(w)) a++;
    if (en.has(w)) b++;
  }
  return b > a ? 'en' : 'es';
}

export function analyzeStyle(texts, excluded = []) {
  const names = excluded.flatMap(n => n.toLowerCase().split(/\s+/)).filter(n => n.length > 2);
  const items = texts.map(t => redact(t).trim()).filter(Boolean);
  const total = items.length || 1;
  const emojis = new Map();
  const abbr = new Map();
  const greet = new Map();
  const close = new Map();
  const phrases = new Map();
  const laughs = new Map();
  const words = [];
  let chars = 0, withEmoji = 0, period = 0, ellipsis = 0, multi = 0, lower = 0, shout = 0, questions = 0, opening = 0, formal = 0, casual = 0;
  for (const text of items) {
    const low = text.toLowerCase();
    const tokens = low.match(/\p{L}+/gu) || [];
    words.push(tokens.length);
    chars += text.length;
    const found = text.match(EMOJI) || [];
    if (found.length) withEmoji++;
    found.forEach(e => bump(emojis, e));
    if (/(?<!\.)\.$/.test(text)) period++;
    if (/\.\.\.|…/.test(text)) ellipsis++;
    if (/([!?])\1/.test(text)) multi++;
    if (/^\p{Ll}/u.test(text)) lower++;
    if (/\b\p{Lu}{3,}\b/u.test(text)) shout++;
    if (text.includes('?')) { questions++; if (text.includes('¿')) opening++; }
    for (const t of tokens) {
      if (ABBR.includes(t)) bump(abbr, t);
      const laugh = t.match(/^(ja){2,}j?$|^(je){2,}$|^(ji){2,}$|^(ha){2,}h?$|^lol$/);
      if (laugh) bump(laughs, t);
    }
    if (FORMAL.test(low)) formal++;
    if (/\b(parce|bro|jaja|oye|amor|tranqui|porfa|de una|hágale|hagale)|jaja/.test(low)) casual++;
    const g = GREETINGS.find(w => starts(low, w));
    if (g) bump(greet, g);
    const c = CLOSINGS.find(w => low.includes(w));
    if (c) bump(close, c);
    if (tokens.length >= 1 && tokens.length <= 4 && !text.includes('[dato]') && !tokens.some(t => names.includes(t))) bump(phrases, low.replace(/[.!?¿¡,]+/g, '').replace(EMOJI, '').trim());
  }
  phrases.delete('');
  const avgWords = Math.round(words.reduce((a, b) => a + b, 0) / total * 10) / 10;
  const rate = n => Math.round(n / total * 100) / 100;
  return {
    language: detectLanguage(items.slice(0, 2000).join(' ')),
    formality: formal / total > 0.08 && formal > casual ? 'formal' : casual / total > 0.03 || lower / total > 0.4 ? 'informal' : 'neutral',
    messageCount: items.length,
    avgWords,
    medianWords: items.length ? median(words) : 0,
    avgChars: Math.round(chars / total),
    emojiRate: rate(withEmoji),
    emojis: top(emojis, 3),
    finalPeriodRate: rate(period),
    ellipsisRate: rate(ellipsis),
    multiMarkRate: rate(multi),
    lowercaseStartRate: rate(lower),
    capsRate: rate(shout),
    openingMarks: questions ? opening / questions > 0.5 : false,
    abbreviations: top(abbr, 8, 2),
    greetings: top(greet, 3),
    closings: top(close, 3),
    phrases: top(phrases, 8, 2),
    laugh: top(laughs, 1)[0] || '',
    replyLength: avgWords <= 7 ? 'short' : avgWords <= 16 ? 'medium' : 'long',
    confidence: items.length < 30 ? 'low' : items.length < 200 ? 'medium' : 'high'
  };
}

export const defaultProfile = () => ({
  language: 'es', formality: 'neutral', messageCount: 0, avgWords: 8, medianWords: 7, avgChars: 40, emojiRate: 0, emojis: [],
  finalPeriodRate: 0, ellipsisRate: 0, multiMarkRate: 0, lowercaseStartRate: 0, capsRate: 0, openingMarks: true,
  abbreviations: [], greetings: [], closings: [], phrases: [], laugh: '', replyLength: 'short', confidence: 'low'
});
