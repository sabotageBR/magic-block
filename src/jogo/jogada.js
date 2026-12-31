// Classificacao da jogada: o que a jogada fez (quantas linhas e colunas, cruzamento, estrela, tabuleiro
// limpo, combo) num objeto so, que o som (src/som/premio.js), as explosoes (src/render/explosoes.js), o
// letreiro (src/render/letreiro.js) e a vibracao leem. Puro: nao muda a partida nem os pontos.
//
// - eixo: 'h' so linhas, 'v' so colunas, 'x' linha e coluna na mesma jogada (cruzamento);
// - degrau: 1, 2, 3 ou 4 (4 = quatro ou mais unidades juntas);
// - id: eixo + degrau ('h1'..'h4', 'v1'..'v4', 'x2'..'x4'): as 11 jogadas que limpam;
// - dobro: o x2 da estrela cadente valeu nesta jogada; estrelas: quantas foram coletadas nela;
// - limpo: o tabuleiro ficou vazio;
// - combo: a sequencia da partida (E.seq, a mesma que multiplica os pontos). Sobe 1 a cada jogada que faz
//   linha ou coluna e acaba quando TOLERANCIA_SEQUENCIA jogadas seguidas nao limpam nada (restaCombo conta
//   quantas ainda faltam). seguida: a jogada anterior tambem limpou (nenhuma jogada seca no meio);
// - nivel: degrau da comemoracao do combo (0 sem combo; 1 = 2x, 2 = 3x, 3 = 4x, 4 = 5x, 5 = 6x e 7x,
//   6 = 8x e 9x, 7 = 10x em diante).

import { TOLERANCIA_SEQUENCIA } from './regras.js';

/** O degrau mais alto ("4 ou mais"). */
export const DEGRAU_MAX = 4;
/** O nivel de comemoracao mais alto (10x em diante). */
export const NIVEL_MAX = 7;
/** Todas as jogadas que limpam, da mais simples a mais complexa em cada eixo. */
export const IDS = Object.freeze(['h1', 'h2', 'h3', 'h4', 'v1', 'v2', 'v3', 'v4', 'x2', 'x3', 'x4']);

/**
 * @typedef {object} Classe
 * @property {string} id
 * @property {'h'|'v'|'x'} eixo
 * @property {number} linhas
 * @property {number} colunas
 * @property {number} total unidades limpas juntas
 * @property {1|2|3|4} degrau
 * @property {boolean} dobro
 * @property {number} estrelas
 * @property {boolean} limpo
 * @property {number} combo 1 = primeira limpeza da sequencia (sem combo)
 * @property {boolean} seguida
 * @property {number} nivel
 * @property {number} pontos pontos da limpeza
 * @property {number} bonus bonus de tabuleiro limpo
 */

/** Nivel da comemoracao do combo (0..NIVEL_MAX). @param {number} seq */
export function nivelCombo(seq) {
  if (seq < 2) return 0;
  if (seq <= 5) return seq - 1;
  if (seq <= 7) return 5;
  if (seq <= 9) return 6;
  return NIVEL_MAX;
}

/**
 * Classifica os eventos de uma jogada (o retorno de colocar).
 * @param {any[] | null} ev
 * @returns {Classe | null} null se a jogada nao limpou nada
 */
export function classificar(ev) {
  if (!ev) return null;
  const l = ev.find((e) => e.tipo === 'limpou' && e.seq > 0);
  if (!l) return null;
  let linhas = 0;
  let colunas = 0;
  for (const g of l.grupos) {
    if (g.tipo === 'linha') linhas++;
    else if (g.tipo === 'coluna') colunas++;
  }
  const total = l.grupos.length;
  /** @type {'h'|'v'|'x'} */
  const eixo = linhas === total ? 'h' : colunas === total ? 'v' : 'x';
  const degrau = /** @type {1|2|3|4} */ (Math.max(eixo === 'x' ? 2 : 1, Math.min(DEGRAU_MAX, total)));
  const p = ev.find((e) => e.tipo === 'perfeito');
  return {
    id: eixo + degrau, eixo, linhas, colunas, total, degrau,
    dobro: !!l.dobro,
    estrelas: ev.filter((e) => e.tipo === 'coletou').length,
    limpo: !!p,
    combo: l.seq,
    seguida: l.seq >= 2 && l.secas === 0,
    nivel: nivelCombo(l.seq),
    pontos: l.pontos,
    bonus: p ? p.pontos : 0,
  };
}

/** Jogadas sem limpar que ainda cabem antes de o combo acabar (0 sem combo). @param {{ seq: number, semLimpar: number }} E */
export function restaCombo(E) {
  return E.seq > 0 ? Math.max(0, TOLERANCIA_SEQUENCIA - E.semLimpar) : 0;
}

/**
 * Vibracao da jogada (ms): um toque por unidade, mais longo a cada degrau; o tabuleiro limpo e o maior.
 * @param {Classe} c
 * @returns {number[]}
 */
export function vibracao(c) {
  if (c.limpo) return [36, 70, 36, 70, 90];
  const toque = c.eixo === 'v' ? 30 : 22;
  const out = [];
  for (let k = 0; k < c.degrau; k++) {
    if (k) out.push(60);
    out.push(toque + k * 8);
  }
  return out;
}
