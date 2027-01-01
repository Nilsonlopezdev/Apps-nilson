import { redact, isSensitive } from './privacy.js';
import { call } from './native.js';

const MESSAGES = { 404: 'El servidor no tiene esta función. Actualiza NEXI en la laptop.', 429: 'Demasiadas peticiones. Espera un momento.', 502: 'El modelo no respondió.', 503: 'La IA está ocupada.' };
let renewing = null;

async function send(path, body, token) {
  const { status, body: raw } = await call('http', { path, token: token || '', body: body ? JSON.stringify(body) : '' });
  let data = {};
  try { data = JSON.parse(raw); } catch {}
  if (status >= 200 && status < 300) return data;
  const error = new Error(MESSAGES[status] || data.error || `El servidor respondió ${status}.`);
  error.status = status;
  throw error;
}

const session = data => ({ user: data.usuario.nombre, access: data.access, refresh: data.refresh });

export const register = async (usuario, password) => session(await send('/api/auth/register', { usuario: usuario.trim(), password }));

export const login = async (usuario, password) => session(await send('/api/auth/login', { usuario: usuario.trim(), password }));

export const logout = account => send('/api/auth/logout', { refresh: account.refresh });

async function authorized(account, save, path, body) {
  try {
    return await send(path, body, account.access);
  } catch (error) {
    if (error.status !== 401) throw error;
    renewing = renewing || send('/api/auth/refresh', { refresh: account.refresh })
      .then(data => { Object.assign(account, session(data)); save(); })
      .finally(() => { renewing = null; });
    await renewing;
    return send(path, body, account.access);
  }
}

export const serverStatus = (account, save) => authorized(account, save, '/api/nexi/estado');

export const removeAccount = (account, save, password) => authorized(account, save, '/api/auth/eliminar', { password });

export function buildPayload({ incomingText, styleProfile, relevantMemories, tone, language, thread = [], pairs = [] }) {
  const safe = value => !isSensitive(value);
  return {
    incoming: redact(incomingText),
    tone,
    language,
    profile: {
      avgWords: styleProfile.avgWords,
      formality: styleProfile.formality,
      emojis: styleProfile.emojis,
      abbreviations: styleProfile.abbreviations,
      phrases: styleProfile.phrases.filter(safe).map(redact)
    },
    memories: relevantMemories.map(m => m.content.replace(/^[^:]{1,40}:\s/, '')).filter(safe).map(redact),
    examples: pairs.filter(p => safe(p.in) && safe(p.out)).slice(-8),
    thread: thread.slice(-24).filter(m => safe(m.text)).map(m => ({ mine: m.mine, text: redact(m.text) }))
  };
}

export const provider = (account, save) => {
  if (!account?.access) return null;
  return {
    async generate(input) {
      if (isSensitive(input.incomingText)) throw new Error('Tema sensible: no se envió al servidor.');
      return authorized(account, save, '/api/nexi/responder', buildPayload(input));
    }
  };
};
