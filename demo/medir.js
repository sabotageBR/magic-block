// Medicao offline dos sons (tools/sons.mjs e a demonstracao): renderiza a receita num OfflineAudioContext
// pelo MESMO grafo do jogo (montarGrafo: compressor, reverb, eco e mestre) e devolve pico, RMS, centroide,
// pan, fracao de grave e de agudo, a impressao espectral (para comparar dois sons) e o WAV.

import { montarGrafo } from '../src/core/audio.js';
import { bufferRuido } from '../src/som/receitas.js';
import { SONS } from '../src/som/galaxia.js';

const SR = 44100;
/** faixas da impressao espectral (Hz, em escala log) */
const FAIXAS = Array.from({ length: 25 }, (_, k) => 55 * Math.pow(9000 / 55, k / 24));
const FATIAS = 24;
const FATIA_S = 0.08;

/** FFT radix-2 no lugar. @param {Float64Array} re @param {Float64Array} im */
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k;
        const b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci;
        const ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti;
        re[a] += tr; im[a] += ti;
        const nc = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = nc;
      }
    }
  }
}

/** Potencia por bin de uma janela (Hann) de n amostras a partir de i. */
function espectro(x, i, n) {
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let k = 0; k < n; k++) re[k] = (x[i + k] || 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * k) / n));
  fft(re, im);
  const p = new Float64Array(n / 2);
  for (let k = 0; k < n / 2; k++) p[k] = re[k] * re[k] + im[k] * im[k];
  return p;
}

/**
 * @param {string} nome receita de SONS
 * @param {any} p
 * @param {number} dur segundos renderizados
 * @param {{ volta?: boolean, vezes?: number, cada?: number }} [op] vezes/cada: repete o som (cansaco, empilhamento)
 */
export async function renderizar(nome, p, dur, op = {}) {
  const ctx = new OfflineAudioContext(2, Math.ceil(SR * dur), SR);
  const g = montarGrafo(ctx);
  const ruido = bufferRuido(ctx);
  let d = 0;
  for (let k = 0; k < (op.vezes || 1); k++) d = SONS[nome]({ ctx, destino: g.sfx, ruido }, 0.01 + k * (op.cada || 0), { ...p, giro: (p.giro || 0) + k });
  return { buf: await ctx.startRendering(), dur: d };
}

/** @param {AudioBuffer} buf */
export function medir(buf) {
  const L = buf.getChannelData(0);
  const R = buf.getChannelData(1);
  const n = buf.length;
  let pico = 0;
  let nan = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.abs(L[i]);
    const b = Math.abs(R[i]);
    if (!Number.isFinite(a + b)) nan++;
    if (a > pico) pico = a;
    if (b > pico) pico = b;
  }
  // trecho ativo: ate a ultima amostra acima de -50 dB do pico
  let fim = n - 1;
  const lim = pico * 0.00316;
  while (fim > 1 && Math.abs(L[fim]) < lim && Math.abs(R[fim]) < lim) fim--;
  let soma = 0;
  for (let i = 0; i <= fim; i++) soma += L[i] * L[i] + R[i] * R[i];
  const rms = Math.sqrt(soma / (2 * (fim + 1)));
  // RMS mais alto numa janela de 100 ms (o quanto "bate")
  const jan = Math.round(SR * 0.1);
  let rmsMax = 0;
  for (let i = 0; i + jan < fim + jan; i += jan >> 1) {
    let s = 0;
    for (let k = 0; k < jan; k++) s += (L[i + k] || 0) ** 2 + (R[i + k] || 0) ** 2;
    rmsMax = Math.max(rmsMax, Math.sqrt(s / (2 * jan)));
  }
  // estalos: um salto de amostra isolado (quarta diferenca muito acima das janelas vizinhas de 5 ms)
  const jc = Math.round(SR * 0.005);
  const niveis = [];
  for (let i = 4; i + jc < fim; i += jc) {
    let m = 0;
    for (let k = i; k < i + jc; k++) m = Math.max(m, Math.abs(L[k] - 4 * L[k - 1] + 6 * L[k - 2] - 4 * L[k - 3] + L[k - 4]), Math.abs(R[k] - 4 * R[k - 1] + 6 * R[k - 2] - 4 * R[k - 3] + R[k - 4]));
    niveis.push(m);
  }
  let estalos = 0;
  for (let i = 6; i < niveis.length - 2; i++) if (niveis[i] > 0.004 && niveis[i] > 6 * Math.max(niveis[i - 2], niveis[i + 2])) estalos++;
  // centroide (media das frequencias pesada pela magnitude) e fracoes da energia, janela de 2048
  const N = 2048;
  let num = 0;
  let den = 0;
  let pot = 0;
  let grave = 0;
  let agudo = 0;
  for (let i = 0; i < fim; i += N / 2) {
    const a = espectro(L, i, N);
    const b = espectro(R, i, N);
    for (let k = 1; k < N / 2; k++) {
      const f = (k * SR) / N;
      const pw = a[k] + b[k];
      const mag = Math.sqrt(pw);
      num += f * mag;
      den += mag;
      pot += pw;
      if (f < 220) grave += pw;
      if (f > 5000) agudo += pw;
    }
  }
  // pan ao longo do tempo: -1 esquerda, 1 direita (energia), no primeiro e no ultimo terco dos primeiros 0,6 s
  const lado = (a, b) => {
    let l = 0;
    let r = 0;
    for (let i = Math.round(a * SR); i < Math.round(b * SR); i++) { l += (L[i] || 0) ** 2; r += (R[i] || 0) ** 2; }
    return l + r > 0 ? (r - l) / (r + l) : 0;
  };
  // impressao espectral: 24 faixas x 24 fatias de 80 ms, em dB relativo ao maior valor (chao -48 dB)
  const imp = [];
  const passo = Math.round(FATIA_S * SR);
  let maior = 1e-12;
  for (let f = 0; f < FATIAS; f++) {
    const i0 = f * passo;
    const linha = new Array(24).fill(0);
    for (const x of [L, R]) {
      const e = espectro(x, i0, 4096);
      for (let k = 1; k < 2048; k++) {
        const hz = (k * SR) / 4096;
        let b = 0;
        while (b < 24 && hz > FAIXAS[b + 1]) b++;
        if (b < 24 && hz >= FAIXAS[0]) linha[b] += e[k];
      }
    }
    for (const v of linha) maior = Math.max(maior, v);
    imp.push(linha);
  }
  const impressao = imp.map((l) => l.map((v) => Math.max(-48, 10 * Math.log10(v / maior + 1e-12))));
  return {
    pico, rms, rmsMax, nan, estalos, fim: fim / SR, centroide: den ? num / den : 0, grave: pot ? grave / pot : 0, agudo: pot ? agudo / pot : 0,
    panIni: lado(0.01, 0.11), panFim: lado(0.3, 0.42), impressao,
  };
}

/** WAV 16 bits estereo (base64), cortado em `fim` s com saida de 30 ms. @param {AudioBuffer} buf @param {number} fim */
export function wav(buf, fim) {
  const n = Math.min(buf.length, Math.ceil((fim + 0.05) * SR));
  const dv = new DataView(new ArrayBuffer(44 + n * 4));
  const str = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); dv.setUint32(4, 36 + n * 4, true); str(8, 'WAVE'); str(12, 'fmt ');
  dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 2, true); dv.setUint32(24, SR, true);
  dv.setUint32(28, SR * 4, true); dv.setUint16(32, 4, true); dv.setUint16(34, 16, true); str(36, 'data'); dv.setUint32(40, n * 4, true);
  const L = buf.getChannelData(0);
  const R = buf.getChannelData(1);
  const saida = Math.round(0.03 * SR);
  for (let i = 0; i < n; i++) {
    const k = Math.min(1, (n - 1 - i) / saida) * 32767;
    dv.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * k, true);
    dv.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[i])) * k, true);
  }
  let bin = '';
  const u8 = new Uint8Array(dv.buffer);
  for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return btoa(bin);
}
