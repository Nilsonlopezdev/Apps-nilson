import { detectLanguage } from './style.js';
import { uni } from './privacy.js';

export const TONES = ['Natural', 'Cariñoso', 'Gracioso', 'Serio', 'Directo'];

const INTENTS = [
  ['badnews', uni(/\b(muri[oó]|falleci\p{L}*|accidente|hospital|me siento mal|estoy (triste|mal|enferm)|terminamos|me echaron|passed away|i'?m sad)\b/i)],
  ['thanks', uni(/\b(gracias|thank|thanks)\b/i)],
  ['apology', uni(/\b(perd[oó]n|disculpa|lo siento|sorry)\b/i)],
  ['affection', uni(/\b(te quiero|te amo|te extrañ|love you|miss you|tqm)/i)],
  ['invite', uni(/\b(vamos|salimos|vienes|vas a (ir|venir)|quieres (ir|venir|salir)|nos vemos (el|hoy|mañana)|te apuntas|wanna|want to (go|come|hang))\b/i)],
  ['request', uni(/\b(me (puedes|podr[ií]as|ayudas|mandas|env[ií]as|prestas|haces)|puedes|podr[ií]as|necesito que|porfa|por favor|can you|could you)\b/i)],
  ['time', uni(/\b(a qu[eé] hora|cu[aá]ndo|qu[eé] d[ií]a|what time|when)\b/i)],
  ['how', uni(/(c[oó]mo (est[aá]s|vas|te va|and[aá]s|sigues)|qu[eé] (tal|m[aá]s|haces)|how are you|what'?s up)/i)],
  ['greeting', uni(/^\W*(hola|holi|buenas|buenos|hey|ey|hi|hello|quiubo)\b/i)],
  ['goodbye', uni(/\b(chao|chau|adi[oó]s|hasta (luego|mañana|pronto)|que descanses|feliz noche|bye)\b/i)],
  ['laugh', uni(/(jaja|jeje|haha|😂|🤣)/i)],
  ['question', /\?/]
];

const T = {
  es: {
    greeting: { Natural: ['Hola, ¿cómo vas?', 'Hola, qué más'], 'Cariñoso': ['Holaa, qué alegría leerte. ¿Cómo estás?'], Gracioso: ['¡Apareciste! ¿Qué cuentas?'], Serio: ['Hola, ¿cómo estás?'], Directo: ['Hola, cuéntame'] },
    how: { Natural: ['Bien, ¿y tú cómo vas?', 'Todo bien, ¿y tú?'], 'Cariñoso': ['Bien, gracias por preguntar. ¿Tú cómo estás?'], Gracioso: ['Aquí, sobreviviendo con estilo. ¿Y tú?'], Serio: ['Bien, gracias. ¿Cómo estás tú?'], Directo: ['Bien. ¿Y tú?'] },
    invite: { Natural: ['Suena bien, déjame revisar y te confirmo', 'Déjame mirar y te digo'], 'Cariñoso': ['Qué lindo que me invites, déjame revisar y te cuento'], Gracioso: ['Déjame consultar con mi agenda, que es muy exigente, y te digo'], Serio: ['Gracias por la invitación. Reviso y te confirmo'], Directo: ['Reviso y te confirmo'] },
    request: { Natural: ['Déjame ver y te digo', 'Lo reviso y te cuento'], 'Cariñoso': ['Claro que lo miro, déjame revisar y te aviso'], Gracioso: ['Recibido, mi departamento de favores lo está evaluando'], Serio: ['Lo reviso y te respondo en cuanto pueda'], Directo: ['Lo miro y te aviso'] },
    time: { Natural: ['Déjame revisar y te digo la hora', 'No estoy seguro todavía, ¿a ti cuándo te sirve?'], 'Cariñoso': ['Déjame revisar, ¿a ti qué momento te queda mejor?'], Gracioso: ['Mi reloj y yo lo estamos negociando, ¿a ti cuándo te sirve?'], Serio: ['Lo verifico y te confirmo el horario'], Directo: ['¿Cuándo te sirve a ti?'] },
    thanks: { Natural: ['Con gusto', 'De nada, para eso estamos'], 'Cariñoso': ['Con todo el gusto, ya sabes que cuentas conmigo'], Gracioso: ['De nada, la factura va en camino'], Serio: ['Con mucho gusto'], Directo: ['De nada'] },
    apology: { Natural: ['Tranqui, no pasa nada', 'Todo bien, no te preocupes'], 'Cariñoso': ['No te preocupes, en serio. Todo bien'], Gracioso: ['Te perdono, pero que conste en actas'], Serio: ['No hay problema, gracias por decirlo'], Directo: ['Todo bien'] },
    affection: { Natural: ['Qué bonito leer eso', 'Me alegra mucho que me lo digas'], 'Cariñoso': ['Ay, qué lindo. Me sacaste una sonrisa'], Gracioso: ['Cuidado, que me lo voy a creer'], Serio: ['Gracias por decírmelo, lo valoro'], Directo: ['Gracias por decirlo'] },
    badnews: { Natural: ['Uy, lo siento mucho. ¿Quieres contarme?', 'Lo lamento, aquí estoy si quieres hablar'], 'Cariñoso': ['Lo siento muchísimo. Aquí estoy para ti'], Gracioso: ['Lo siento. Si te sirve, aquí estoy para escucharte'], Serio: ['Lamento mucho lo que me cuentas. ¿Cómo puedo ayudar?'], Directo: ['Lo siento. ¿Qué necesitas?'] },
    goodbye: { Natural: ['Dale, hablamos', 'Chao, que te vaya bien'], 'Cariñoso': ['Cuídate mucho, hablamos'], Gracioso: ['Chao, no me extrañes demasiado'], Serio: ['Hasta luego, que estés bien'], Directo: ['Chao'] },
    laugh: { Natural: ['jajaja muy bueno', 'jajaja en serio'], 'Cariñoso': ['jajaja me encanta cómo lo cuentas'], Gracioso: ['jajaja no puedo con esto'], Serio: ['Jaja, buena esa'], Directo: ['jaja'] },
    question: { Natural: ['Buena pregunta, déjame revisar y te digo', 'No estoy seguro, ¿me das un momento?'], 'Cariñoso': ['Déjame pensarlo bien y te cuento'], Gracioso: ['Pregunta difícil, mi cerebro está cargando'], Serio: ['Permíteme verificarlo y te respondo'], Directo: ['Lo verifico y te digo'] },
    other: { Natural: ['Ah ya, cuéntame más', 'Entiendo, ¿y entonces?'], 'Cariñoso': ['Qué bueno que me cuentas, ¿cómo te sientes con eso?'], Gracioso: ['A ver, suelta el chisme completo'], Serio: ['Entendido. ¿Me das más detalle?'], Directo: ['Entendido'] }
  },
  en: {
    greeting: { Natural: ['Hi, how are you?', 'Hey, what’s up'] }, how: { Natural: ['Good, how about you?', 'All good, you?'] },
    invite: { Natural: ['Sounds nice, let me check and confirm', 'Let me check and get back to you'] }, request: { Natural: ['Let me see and I’ll tell you', 'I’ll check it'] },
    time: { Natural: ['Let me check the time and tell you', 'When works for you?'] }, thanks: { Natural: ['You’re welcome', 'Anytime'] },
    apology: { Natural: ['No worries', 'It’s all good'] }, affection: { Natural: ['That’s really sweet', 'Glad you told me'] },
    badnews: { Natural: ['I’m so sorry. Want to talk?', 'Sorry to hear that, I’m here'] }, goodbye: { Natural: ['Talk soon', 'Bye, take care'] },
    laugh: { Natural: ['haha that’s good', 'haha really'] }, question: { Natural: ['Good question, let me check', 'Not sure yet, give me a moment'] },
    other: { Natural: ['I see, tell me more', 'Got it, and then?'] }
  }
};

export function detectIntent(text) {
  const plain = String(text).replace(/(\p{L})\1{2,}/gu, '$1');
  return (INTENTS.find(([, re]) => re.test(plain)) || ['other'])[0];
}

const ABBR = [[/\bporque\b/gi, ['xq', 'pq']], [/\btambién\b/gi, ['tmb', 'tb', 'tbn']], [/\bpor favor\b/gi, ['porfa', 'porfis']], [/\bque\b/gi, ['q', 'k']], [/\bbien\b/gi, ['bn']]].map(([re, list]) => [uni(re), list]);
const EMOJI = /\p{Extended_Pictographic}\ufe0f?/gu;
const lowerFirst = s => s.charAt(0).toLowerCase() + s.slice(1);
const upperFirst = s => s.replace(/\p{L}/u, c => c.toUpperCase());

export function applyStyle(text, profile, { emoji = false, lang = 'es' } = {}) {
  let out = text;
  if (lang === 'es') {
    const greeting = profile.greetings[0];
    if (greeting && /^Holaa?\b/.test(out)) out = out.replace(/^Holaa?/, upperFirst(greeting));
    for (const [re, options] of ABBR) {
      const used = options.find(o => profile.abbreviations.includes(o));
      if (used) out = out.replace(re, used);
    }
    if (!profile.openingMarks) out = out.replace(/[¿¡]/g, '');
  }
  if (profile.laugh) out = out.replace(/\b(ja){2,}\b/gi, profile.laugh);
  if (profile.lowercaseStartRate > 0.4) out = lowerFirst(out.replace(/^([¿¡])(\p{Lu})/u, (_, m, c) => m + c.toLowerCase()));
  if (profile.finalPeriodRate > 0.5 && !/[.!?…]$/.test(out)) out += '.';
  if (emoji && profile.emojis.length) out += ` ${profile.emojis[0]}`;
  return out;
}

const UNSUPPORTED = uni(/(^s[ií],? |\b(all[aá] estar[eé]|claro que (voy|s[ií] voy)|te quiero|te amo|te lo prometo|de una voy|confirmado)\b)/i);

export function validate(text, incoming, memories) {
  const source = `${incoming} ${memories.map(m => m.content).join(' ')}`.toLowerCase();
  const numbers = text.match(/\d+/g) || [];
  if (numbers.some(n => !source.includes(n))) return false;
  if (UNSUPPORTED.test(text)) return false;
  const days = text.toLowerCase().match(uni(/\b(lunes|martes|miércoles|jueves|viernes|sábado|domingo)\b/g)) || [];
  return days.every(d => source.includes(d));
}

const pick = (list, seed) => list[seed % list.length];

export function ruleEngine({ incomingText, styleProfile, relevantMemories, tone, seed = 0, weights = {}, examples = [] }) {
  const lang = detectLanguage(incomingText);
  const intent = detectIntent(incomingText);
  const bank = T[lang][intent];
  const natural = bank.Natural;
  const toneList = bank[tone] || natural;
  const sensitive = intent === 'badnews';
  const emojiChance = Math.max(0, styleProfile.emojiRate + (weights.emoji || 0));
  const emoji = !sensitive && emojiChance >= 0.15;
  const brief = intent === 'badnews' ? natural[1] : (bank.Directo || natural.slice().sort((a, b) => a.length - b.length))[0];
  const second = tone === 'Natural' ? natural[(seed + 1) % natural.length] : pick(toneList, seed);
  const pending = relevantMemories.find(m => m.category === 'pending_topic');
  const prefersShort = relevantMemories.some(m => m.category === 'preference' && /(corto|breve)/i.test(m.content)) || (weights.short || 0) > 0.2;
  let third = tone === 'Natural' ? T[lang].other.Natural[seed % 2] : brief;
  if (tone === 'Natural' && ['greeting', 'how', 'thanks', 'apology', 'affection', 'goodbye', 'laugh', 'badnews', 'invite'].includes(intent)) third = (T[lang][intent].Serio || natural)[0];
  if (pending && lang === 'es' && ['invite', 'time', 'question'].includes(intent)) third = '¿Ya quedó confirmado eso que teníamos pendiente?';
  const raw = [
    { text: pick(natural, seed), tone: 'Natural', note: 'Tu forma habitual' },
    { text: prefersShort || tone === 'Natural' ? brief : second, tone: 'Breve', note: 'Más corta' },
    { text: tone === 'Natural' ? third : pick(toneList, seed), tone: tone === 'Natural' ? 'Alternativa' : tone, note: tone === 'Natural' ? 'Otro matiz' : 'Tono elegido' }
  ];
  const keyOf = t => t.replace(EMOJI, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const seen = new Set();
  const options = [];
  const spare = [...toneList, ...natural, brief, ...T[lang].other.Natural, ...(T[lang].question.Serio || T[lang].question.Natural)];
  raw.forEach((option, i) => {
    let candidate = applyStyle(option.text, styleProfile, { emoji: emoji && i === 0, lang });
    let j = 0;
    while ((seen.has(keyOf(candidate)) || !validate(candidate, incomingText, relevantMemories)) && j < spare.length) candidate = applyStyle(spare[j++], styleProfile, { lang });
    if (seen.has(keyOf(candidate)) || !validate(candidate, incomingText, relevantMemories)) return;
    seen.add(keyOf(candidate));
    options.push({ ...option, text: candidate });
  });
  const usable = examples.filter(e => validate(e.text, incomingText, relevantMemories));
  const offset = usable.length ? seed % usable.length : 0;
  const own = [...usable.slice(offset), ...usable.slice(0, offset)].slice(0, tone === 'Natural' ? 3 : 2)
    .map(e => ({ text: e.text, tone: 'Como tú', note: 'Ya respondiste así', own: true }));
  const used = new Set(own.map(o => keyOf(o.text)));
  const chosen = options.filter(o => !used.has(keyOf(o.text)));
  if (tone !== 'Natural') chosen.sort((a, b) => Number(b.tone === tone) - Number(a.tone === tone));
  const merged = [...own, ...chosen].slice(0, 3);
  const uncertainty = own.length ? 'baja' : intent === 'other' ? 'alta' : intent === 'question' || styleProfile.confidence === 'low' ? 'media' : 'baja';
  return { options: merged, intent, language: lang, uncertainty };
}

export async function generateReplies(input, mode, consent, provider = null) {
  const local = ruleEngine(input);
  if (mode === 'offline' || !provider || !consent || !input.incomingText.trim()) return { ...local, engine: 'local' };
  if (!navigator.onLine) return { ...local, engine: 'local', note: 'Sin conexión: uso el motor local.' };
  try {
    const remote = await provider.generate({ ...input, language: local.language });
    const source = `${input.incomingText} ${(input.thread || []).map(m => m.text).join(' ')}`;
    const ai = remote.options
      .filter(o => validate(o.text, source, input.relevantMemories))
      .map(o => ({ text: o.text, tone: 'IA', note: o.tone || 'Tu servidor' }));
    if (!ai.length) return { ...local, engine: 'local', note: 'La IA no dio una respuesta segura; uso el motor local.' };
    const seen = new Set(ai.map(o => o.text.toLowerCase()));
    const options = [...ai, ...local.options.filter(o => !seen.has(o.text.toLowerCase()))].slice(0, 3);
    const uncertainty = { low: 'baja', medium: 'media', high: 'alta' }[remote.uncertainty] || 'media';
    return { ...local, options, uncertainty, engine: 'online', note: remote.needs_clarification ? 'La IA sugiere pedir más contexto.' : '' };
  } catch (error) {
    return { ...local, engine: 'local', note: `${error.message || 'No pude conectar con tu servidor.'} Uso el motor local.` };
  }
}
