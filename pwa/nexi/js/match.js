import { redact, isPrivate, isSensitive } from './privacy.js';

const LIMIT = 1500;
const STOP = new Set('a al de del el en es la las lo los me te se un una y o que por para con mi tu su ya pues the to is are you i it and of'.split(' '));
const SHORT = { q: 'que', k: 'que', xq: 'porque', pq: 'porque', tmb: 'tambien', tb: 'tambien', tbn: 'tambien', bn: 'bien', dnd: 'donde', tas: 'estas' };
const SAFE_ANYWHERE = ['greeting', 'how', 'thanks', 'apology', 'goodbye', 'laugh'];
const NEEDS_CARE = ['invite', 'request', 'time', 'question', 'affection', 'other'];
const COMMIT = /(^| )(si|sip|simon|dale|de una|listo|claro|voy|vamos|vamo|llego|alla estare|alla nos vemos|confirmado|hagale|obvio|perfecto|vale|ok|okay|okey|yes|yeah|sure|te quiero|te amo|te lo prometo|yo tambien|no puedo|no voy)( |$)/;

export const normalize = text => String(text).toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/(\p{L})\1{2,}/gu, '$1').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').map(w => SHORT[w] || w).join(' ');

const words = text => normalize(text).split(' ').filter(w => w && !STOP.has(w)).map(w => w.slice(0, 5));

export function cleanPair(incoming, reply, names = []) {
  const hidden = names.flatMap(n => normalize(n).split(' ')).filter(n => n.length > 2);
  const a = String(incoming).replace(/\s+/g, ' ').trim();
  const b = String(reply).replace(/\s+/g, ' ').trim();
  if (!a || !b || a.length > 200 || b.length > 160) return null;
  if (isPrivate(a) || isPrivate(b) || isSensitive(a) || isSensitive(b)) return null;
  if (normalize(b).split(' ').some(w => hidden.includes(w))) return null;
  return { in: redact(a), out: redact(b) };
}

export function buildPairs(messages, me, names = []) {
  const pairs = [];
  let incoming = [];
  let answer = [];
  const flush = () => {
    if (incoming.length && answer.length) {
      const pair = cleanPair(incoming.slice(-3).join(' '), answer.slice(0, 2).join(' '), names);
      if (pair) pairs.push(pair);
    }
    if (answer.length) {
      incoming = [];
      answer = [];
    }
  };
  for (const m of messages) {
    if (m.sender === me) {
      answer.push(m.text);
    } else {
      flush();
      incoming.push(m.text);
    }
  }
  flush();
  return pairs.slice(-LIMIT);
}

export function findReplies(incoming, pools, intentOf, rejected = []) {
  const intent = intentOf(incoming);
  if (intent === 'badnews') return [];
  const target = new Set(words(incoming));
  const all = pools.flatMap(p => p.pairs.map(pair => ({ ...pair, own: p.own, tokens: new Set(words(pair.in)) })));
  const df = new Map();
  for (const p of all) for (const w of p.tokens) df.set(w, (df.get(w) || 0) + 1);
  const weight = w => Math.log(1 + all.length / (1 + (df.get(w) || 0))) + 0.1;
  const sum = set => [...set].reduce((t, w) => t + weight(w), 0);
  const blocked = new Set(rejected.map(normalize));
  const source = normalize(incoming);
  const found = new Map();
  all.forEach((p, index) => {
    const same = intentOf(p.in) === intent;
    if (!p.own && !(SAFE_ANYWHERE.includes(intent) && same)) return;
    const shared = new Set([...target].filter(w => p.tokens.has(w)));
    const union = new Set([...target, ...p.tokens]);
    const overlap = union.size ? sum(shared) / sum(union) : 0;
    const exact = normalize(p.in) === source;
    const generic = SAFE_ANYWHERE.includes(intent) && same;
    const score = (exact ? 1 : overlap) + (same ? 0.25 : 0) + (generic ? 0.2 : 0) + (p.own ? 0.1 : 0);
    if (!exact && !generic && (overlap < 0.3 || !same)) return;
    const key = normalize(p.out);
    if (blocked.has(key)) return;
    if (NEEDS_CARE.includes(intent) && COMMIT.test(key)) return;
    const previous = found.get(key);
    if (previous) {
      previous.score = Math.max(previous.score, score) + 0.03;
    } else {
      found.set(key, { text: p.out, score: score + index / all.length * 0.02 });
    }
  });
  return [...found.values()].sort((a, b) => b.score - a.score).slice(0, 8);
}
