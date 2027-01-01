const MAX = 10 * 1024 * 1024;

import { isNative, call } from './native.js';

const LIBRARY = 'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.min.js';

export const FRAME = `
let ready;
let current;
function load() {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.min.js';
    s.onload = resolve;
    s.onerror = () => reject(new Error('no se descargó la librería'));
    document.head.append(s);
  }).then(() => new Promise((resolve, reject) => {
    Tesseract.createWorker('spa', 1, {
      cacheMethod: 'none',
      logger: m => parent.postMessage({ id: current, stage: m.status, progress: m.progress }, '*'),
      errorHandler: e => reject(new Error(String(e)))
    }).then(resolve, reject);
  }));
}
addEventListener('message', async e => {
  if (e.source !== parent) return;
  const { id, image } = e.data;
  current = id;
  try {
    ready = ready || load();
    const worker = await ready;
    const { data } = await worker.recognize(image, {}, { blocks: true });
    const lines = (data.blocks || []).flatMap(b => b.paragraphs).flatMap(p => p.lines).map(l => ({ text: l.text.trim(), x0: l.bbox.x0, y0: l.bbox.y0, x1: l.bbox.x1, y1: l.bbox.y1, confidence: l.confidence }));
    parent.postMessage({ id, lines }, '*');
  } catch (error) {
    ready = null;
    parent.postMessage({ id, error: String(error && error.message || error) }, '*');
  }
});
`;

let direct = null;
let compatible = false;

function loadDirect(report) {
  return new Promise((resolve, reject) => {
    if (window.Tesseract) return resolve();
    const s = document.createElement('script');
    s.src = LIBRARY;
    s.crossOrigin = 'anonymous';
    s.referrerPolicy = 'no-referrer';
    s.onload = resolve;
    s.onerror = () => { s.remove(); reject(new Error('no se descargó la librería')); };
    document.head.append(s);
  }).then(() => new Promise((resolve, reject) => {
    window.Tesseract.createWorker('spa', 1, { logger: m => report(m.status, m.progress), errorHandler: e => reject(new Error(String(e))) }).then(resolve, reject);
  }));
}

async function askDirect(image, report) {
  try {
    direct = direct || loadDirect(report);
    const worker = await direct;
    const { data } = await worker.recognize(image, {}, { blocks: true });
    return (data.blocks || []).flatMap(b => b.paragraphs).flatMap(p => p.lines).map(l => ({ text: l.text.trim(), x0: l.bbox.x0, y0: l.bbox.y0, x1: l.bbox.x1, y1: l.bbox.y1, confidence: l.confidence }));
  } catch (error) {
    direct = null;
    throw new Error(`El lector falló: ${String(error?.message || error).slice(0, 120)}`);
  }
}

let frame = null;
let loaded = null;
let counter = 0;

export const captureAvailable = () => Boolean(navigator.mediaDevices?.getDisplayMedia);

function engine() {
  if (!frame) {
    frame = document.createElement('iframe');
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.hidden = true;
    frame.title = 'Lector de texto';
    loaded = new Promise(resolve => { frame.onload = resolve; });
    frame.srcdoc = `<script>${FRAME}<\/script>`;
    document.body.append(frame);
  }
  return loaded;
}

function reset() {
  frame?.remove();
  frame = null;
}

async function ask(image, report) {
  await engine();
  const id = ++counter;
  return new Promise((resolve, reject) => {
    let stage = 'inicio';
    let timer;
    const done = (fn, value) => {
      clearTimeout(timer);
      removeEventListener('message', listen);
      fn(value);
    };
    const fail = reason => {
      reset();
      done(reject, new Error(`El lector falló en "${stage}": ${String(reason).slice(0, 120)}`));
    };
    const wait = () => {
      clearTimeout(timer);
      timer = setTimeout(() => fail('tardó demasiado'), 60000);
    };
    const listen = e => {
      if (!frame || e.source !== frame.contentWindow || e.data?.id !== id) return;
      if (e.data.stage) {
        stage = String(e.data.stage);
        report(stage, e.data.progress);
        wait();
      } else if (Array.isArray(e.data.lines)) done(resolve, e.data.lines);
      else fail(e.data.error);
    };
    wait();
    addEventListener('message', listen);
    frame.contentWindow.postMessage({ id, image }, '*');
  });
}

const SLICE = 2200;
const OVERLAP = 240;

async function readNative(canvas, report) {
  const lines = [];
  const step = SLICE - OVERLAP;
  const total = Math.max(1, Math.ceil((canvas.height - OVERLAP) / step));
  for (let i = 0; i < total; i++) {
    const top = i * step;
    const piece = document.createElement('canvas');
    piece.width = canvas.width;
    piece.height = Math.min(SLICE, canvas.height - top);
    piece.getContext('2d').drawImage(canvas, 0, top, piece.width, piece.height, 0, 0, piece.width, piece.height);
    report('leyendo con ML Kit', i / total);
    const from = i ? top + OVERLAP / 2 : 0;
    const to = i === total - 1 ? Infinity : top + SLICE - OVERLAP / 2;
    for (const line of (await call('ocr', { image: piece.toDataURL('image/png') })).lines) {
      const middle = top + (line.y0 + line.y1) / 2;
      if (middle >= from && middle < to) lines.push({ ...line, y0: line.y0 + top, y1: line.y1 + top });
    }
  }
  return lines;
}

async function read(image, report) {
  if (compatible) return askDirect(image, report);
  try {
    return await ask(image, report);
  } catch (error) {
    if (!confirm(`${error.message}\n\n¿Usar el modo compatible? El lector (código de jsdelivr.net) tendrá acceso a la app mientras esté abierta, sin el aislamiento de seguridad.`)) throw error;
    const lines = await askDirect(image, report);
    compatible = true;
    return lines;
  }
}

function prepare(source) {
  const scale = Math.min(2, Math.max(1, 1400 / source.width), 9000 / source.height);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(source.width * scale);
  canvas.height = Math.round(source.height * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const original = new Uint8ClampedArray(image.data);
  const px = image.data;
  let total = 0;
  for (let i = 0; i < px.length; i += 4) total += px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11;
  const dark = total / (px.length / 4) < 115;
  for (let i = 0; i < px.length; i += 4) {
    const g = px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11;
    px[i] = px[i + 1] = px[i + 2] = dark ? 255 - g : g;
  }
  ctx.putImageData(image, 0, 0);
  return { canvas, original };
}

function isColored(pixels, width, line) {
  const counts = new Map();
  const samples = [];
  for (let y = line.y0; y < line.y1; y += 2) {
    for (let x = line.x0; x < line.x1; x += 2) {
      const i = (y * width + x) * 4;
      const rgb = [pixels[i], pixels[i + 1], pixels[i + 2]];
      const key = rgb.map(v => v >> 4).join();
      counts.set(key, (counts.get(key) || 0) + 1);
      samples.push(rgb);
    }
  }
  if (!samples.length) return false;
  const background = [...counts].sort((a, b) => b[1] - a[1])[0][0].split(',').map(v => v * 16 + 8);
  const ink = samples.filter(s => Math.abs(s[0] - background[0]) + Math.abs(s[1] - background[1]) + Math.abs(s[2] - background[2]) > 120);
  if (ink.length < 8) return false;
  return ink.filter(s => Math.max(...s) - Math.min(...s) > 70).length / ink.length > 0.4;
}

export async function recognize(source, report = () => {}) {
  const { canvas, original } = prepare(source);
  const lines = isNative ? await readNative(canvas, report) : await read(canvas.toDataURL('image/png'), report);
  return {
    width: canvas.width,
    height: canvas.height,
    lines: lines.slice(0, 400).map(l => ({ ...l, text: String(l.text).slice(0, 500), colored: isColored(original, canvas.width, l) }))
  };
}

export async function readImage(file, report) {
  if (!/^image\/(png|jpe?g|webp)$/.test(file.type) || file.size > MAX) throw new Error('Usa una imagen PNG, JPG o WEBP de menos de 10 MB.');
  const bitmap = await createImageBitmap(file);
  try {
    return await recognize(bitmap, report);
  } finally {
    bitmap.close();
  }
}

export async function captureScreen() {
  const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
  try {
    const video = document.createElement('video');
    video.muted = true;
    video.srcObject = stream;
    await video.play();
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d').drawImage(video, 0, 0);
    return canvas;
  } finally {
    stream.getTracks().forEach(t => t.stop());
  }
}
