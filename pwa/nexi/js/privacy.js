const EDGE = '(?:(?<![\\p{L}\\p{N}_])(?=[\\p{L}\\p{N}_])|(?<=[\\p{L}\\p{N}_])(?![\\p{L}\\p{N}_]))';

export const uni = re => new RegExp(re.source.replaceAll('\\b', EDGE), re.flags.includes('u') ? re.flags : `${re.flags}u`);

const PATTERNS = [
  /https?:\/\/\S+|www\.\S+/gi,
  /[\w.+-]+@[\w-]+\.[\w.-]+/g,
  /(?:contraseña|clave|password|pin|c[oó]digo|token|cvv|c[eé]dula|nit)\s*(?:es|:|=)?\s*\S+/gi,
  /(?:calle|carrera|cra|cll|cl|kr|avenida|av|diagonal|transversal)\.?\s*\d+[a-z]?\s*(?:sur|norte|bis)?\s*(?:#|n[o°º]\.?)\s*\d+[a-z]?(?:\s*-\s*\d+)?/gi,
  /\+?\d(?:[\s().-]?\d){5,}/g
];

const SENSITIVE = uni(/\b(diagn[oó]stic|enferm|hospital|c[aá]ncer|vih|embaraz|depresi|ansiedad|terapia|psic[oó]log|psiquiatr|medicament|iglesia|religi|dios m[ií]o que|gay|lesbian|bisexual|trans\b|partido|vot(o|ar|é)|elecci|sueldo|salario|deuda|pr[eé]stamo|sex|droga|suicid|abus|polic[ií]a|denuncia|c[aá]rcel)/i);

export const uid = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
export const redact = text => PATTERNS.reduce((t, p) => t.replace(p, '[dato]'), String(text));
export const isPrivate = text => redact(text) !== String(text);
export const isSensitive = text => SENSITIVE.test(text);
