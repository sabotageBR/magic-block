// Ruido em oitavas da nebulosa e o grao do fundo. O sorteio tem semente fixa (o mesmo ceu em toda abertura) e
// tudo e calculado uma vez so, em 256x256; o tema estica para a tela ao pintar o fundo, que ja e uma camada
// guardada. Nada daqui roda por quadro.

import { criarRng } from '../core/rng.js';
import { novoCanvas } from './desenho.js';

export const LADO = 256;
const GRAO = 128;
/** Escolhida no olho: nuvens dos dois lados do tabuleiro no computador, em cima e embaixo no celular em pe. */
const SEMENTE = 3000;

/**
 * Uma oitava: malha de n x n valores, lida com interpolacao suave.
 * @param {number} n @param {number} k semente
 * @returns {(u: number, v: number) => number} u e v em 0..1 (fora disso repete a borda)
 */
function oitava(n, k) {
  const m = new Float32Array((n + 1) * (n + 1));
  const r = criarRng(k);
  for (let i = 0; i < m.length; i++) m[i] = r();
  return (u, v) => {
    const x = Math.max(0, Math.min(0.9999, u)) * n;
    const y = Math.max(0, Math.min(0.9999, v)) * n;
    const x0 = x | 0;
    const y0 = y | 0;
    const fx = x - x0;
    const fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const i = y0 * (n + 1) + x0;
    const a = m[i] + (m[i + 1] - m[i]) * sx;
    const b = m[i + n + 1] + (m[i + n + 2] - m[i + n + 1]) * sx;
    return a + (b - a) * sy;
  };
}

/** @type {Float32Array | null} */
let campo = null;

/** O campo de nuvens, 0..1, LADO x LADO. As oitavas maiores entortam as menores: a nuvem vira filete. */
export function nuvens() {
  if (campo) return campo;
  campo = new Float32Array(LADO * LADO);
  const dobraX = oitava(4, SEMENTE + 21);
  const dobraY = oitava(4, SEMENTE + 22);
  const oit = [[3, 1], [6, 0.55], [12, 0.3], [25, 0.17], [51, 0.1], [102, 0.05]].map(([n, p], k) => ({ f: oitava(n, SEMENTE + 31 + k), p }));
  let menor = 9;
  let maior = 0;
  for (let y = 0; y < LADO; y++) {
    for (let x = 0; x < LADO; x++) {
      const u = x / LADO;
      const v = y / LADO;
      const du = u * 0.8 + 0.1 + (dobraX(u, v) - 0.5) * 0.26;
      const dv = v * 0.8 + 0.1 + (dobraY(u, v) - 0.5) * 0.26;
      let s = 0;
      for (const o of oit) s += o.f(du, dv) * o.p;
      campo[y * LADO + x] = s;
      if (s < menor) menor = s;
      if (s > maior) maior = s;
    }
  }
  for (let i = 0; i < campo.length; i++) {
    const c = (campo[i] - menor) / (maior - menor);
    // mais contraste no meio: claro e escuro separados, sem lavar tudo de cinza
    const k = Math.max(0, Math.min(1, (c - 0.2) / 0.62));
    campo[i] = k * k * (3 - 2 * k);
  }
  return campo;
}

/** Quanto ha de nuvem no ponto (u, v em 0..1). @param {number} u @param {number} v */
export function nuvemEm(u, v) {
  const x = Math.max(0, Math.min(LADO - 1, Math.round(u * LADO)));
  const y = Math.max(0, Math.min(LADO - 1, Math.round(v * LADO)));
  return nuvens()[y * LADO + x];
}

/**
 * Imagem quadrada pintada pixel a pixel. `pixel(x, y, cor)` escreve r, g, b em 0..255 com fracao: o arredondamento
 * e sorteado, senao o degrade escuro vira faixas.
 * @param {(x: number, y: number, cor: Float64Array) => void} pixel
 */
export function pintarCampo(pixel) {
  const img = novoCanvas(LADO, LADO);
  const c = /** @type {CanvasRenderingContext2D} */ (img.getContext('2d'));
  const px = c.createImageData(LADO, LADO);
  const r = criarRng(SEMENTE);
  const cor = new Float64Array(3);
  for (let y = 0, i = 0; y < LADO; y++) {
    for (let x = 0; x < LADO; x++, i += 4) {
      pixel(x, y, cor);
      const d = r();
      px.data[i] = Math.floor(cor[0] + d);
      px.data[i + 1] = Math.floor(cor[1] + d);
      px.data[i + 2] = Math.floor(cor[2] + d);
      px.data[i + 3] = 255;
    }
  }
  c.putImageData(px, 0, 0);
  return img;
}

/** Grao fino, claro e escuro, para repetir em px de tela: quebra as faixas do degrade. @param {number} forca 0..1 */
export function telaGrao(forca) {
  const img = novoCanvas(GRAO, GRAO);
  const c = /** @type {CanvasRenderingContext2D} */ (img.getContext('2d'));
  const px = c.createImageData(GRAO, GRAO);
  const r = criarRng(77);
  for (let i = 0; i < px.data.length; i += 4) {
    const g = r() * 2 - 1;
    if (g > 0) { px.data[i] = 170; px.data[i + 1] = 185; px.data[i + 2] = 255; }
    px.data[i + 3] = Math.round(Math.abs(g) * forca * 255);
  }
  c.putImageData(px, 0, 0);
  return img;
}
