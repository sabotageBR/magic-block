// Cenarios da demonstracao (?demo=som), das provas e dos testes: montam o tabuleiro numa posicao em que UMA
// jogada de verdade (colocar) faz exatamente o caso pedido. Fora de src/: nenhuma build de portal leva isto.

import { criarRng } from '../src/core/rng.js';

/**
 * @typedef {object} Caso
 * @property {string} id
 * @property {string} grupo
 * @property {string} rotulo
 * @property {number} linhas
 * @property {number} colunas
 * @property {number} [combo] sequencia que a jogada alcanca (2 = combo 2x)
 * @property {boolean} [seca] houve uma jogada sem limpar antes (o combo segue, mas nao e "seguida")
 * @property {boolean} [estrela] ha uma estrela numa casa que vai ser limpa
 * @property {boolean} [dobro] o x2 da estrela vale nesta jogada
 * @property {boolean} [limpo] nada sobra no tabuleiro
 */

/** @type {Caso[]} */
export const CASOS = [
  { id: 'h1', grupo: 'h', rotulo: '1 linha', linhas: 1, colunas: 0 },
  { id: 'h2', grupo: 'h', rotulo: '2 linhas', linhas: 2, colunas: 0 },
  { id: 'h3', grupo: 'h', rotulo: '3 linhas', linhas: 3, colunas: 0 },
  { id: 'h4', grupo: 'h', rotulo: '4 linhas', linhas: 4, colunas: 0 },
  { id: 'h5', grupo: 'h', rotulo: '5 linhas', linhas: 5, colunas: 0 },
  { id: 'v1', grupo: 'v', rotulo: '1 coluna', linhas: 0, colunas: 1 },
  { id: 'v2', grupo: 'v', rotulo: '2 colunas', linhas: 0, colunas: 2 },
  { id: 'v3', grupo: 'v', rotulo: '3 colunas', linhas: 0, colunas: 3 },
  { id: 'v4', grupo: 'v', rotulo: '4 colunas', linhas: 0, colunas: 4 },
  { id: 'v5', grupo: 'v', rotulo: '5 colunas', linhas: 0, colunas: 5 },
  { id: 'x2', grupo: 'x', rotulo: '1 linha + 1 coluna', linhas: 1, colunas: 1 },
  { id: 'x3', grupo: 'x', rotulo: '2 linhas + 1 coluna', linhas: 2, colunas: 1 },
  { id: 'x4', grupo: 'x', rotulo: '2 linhas + 2 colunas', linhas: 2, colunas: 2 },
  { id: 'x6', grupo: 'x', rotulo: '3 linhas + 3 colunas', linhas: 3, colunas: 3 },
  { id: 'estrela', grupo: 'e', rotulo: 'Pega a estrela', linhas: 1, colunas: 0, estrela: true },
  { id: 'dobro', grupo: 'e', rotulo: 'Estrela valendo x2', linhas: 1, colunas: 0, dobro: true },
  { id: 'dobro-v2', grupo: 'e', rotulo: '2 colunas com x2', linhas: 0, colunas: 2, dobro: true },
  { id: 'limpo', grupo: 'l', rotulo: 'Tabuleiro limpo', linhas: 1, colunas: 0, limpo: true },
  { id: 'limpo-x', grupo: 'l', rotulo: 'Limpo em cruz', linhas: 2, colunas: 2, limpo: true },
  ...[2, 3, 4, 5, 6, 7, 8, 9, 10, 12].map((n) => ({ id: `combo${n}`, grupo: 'c', rotulo: `Combo ${n}x`, linhas: 1, colunas: 0, combo: n })),
  { id: 'combo3-seca', grupo: 'c', rotulo: 'Combo 3x (com folga)', linhas: 1, colunas: 0, combo: 3, seca: true },
  { id: 'combo4-v2', grupo: 'c', rotulo: '2 colunas em combo 4x', linhas: 0, colunas: 2, combo: 4 },
  { id: 'combo8-x4', grupo: 'c', rotulo: 'Cruz de 4 em combo 8x', linhas: 2, colunas: 2, combo: 8 },
];

/** @param {string} id */
export const caso = (id) => CASOS.find((c) => c.id === id) || null;

/** Retangulo w x h de celulas. @param {number} w @param {number} h @returns {[number, number][]} */
const bloco = (w, h) => Array.from({ length: w * h }, (_, k) => /** @type {[number, number]} */ ([k % w, Math.floor(k / w)]));

/**
 * Monta o caso na partida (mexe no estado) e diz a jogada que o faz.
 * @param {import('../src/jogo/partida.js').Partida} E
 * @param {Caso} c
 * @param {number} [semente]
 * @returns {{ slot: number, gx: number, gy: number }}
 */
export function montar(E, c, semente = 7) {
  const n = E.n;
  const rng = criarRng(semente * 97 + c.linhas * 11 + c.colunas * 5 + (c.combo || 0));
  const l0 = Math.floor((n - c.linhas) / 2);
  const c0 = Math.floor((n - c.colunas) / 2);
  const naLinha = (/** @type {number} */ y) => c.linhas > 0 && y >= l0 && y < l0 + c.linhas;
  const naColuna = (/** @type {number} */ x) => c.colunas > 0 && x >= c0 && x < c0 + c.colunas;
  // a lacuna (a peca que fecha a jogada)
  let w;
  let h;
  let gx;
  let gy;
  if (c.linhas && c.colunas) { w = c.colunas; h = c.linhas; gx = c0; gy = l0; }
  else if (c.linhas) { w = c.linhas === 1 ? 3 : c.linhas === 2 ? 2 : 1; h = c.linhas; gx = 3; gy = l0; }
  else { w = c.colunas; h = c.colunas === 1 ? 3 : c.colunas === 2 ? 2 : 1; gx = c0; gy = 3; }
  const naLacuna = (/** @type {number} */ x, /** @type {number} */ y) => x >= gx && x < gx + w && y >= gy && y < gy + h;

  E.t.cor.fill(0);
  E.t.bomba.fill(0);
  E.t.estrela.fill(0);
  // cores em manchas de 2 casas, como pecas de verdade
  const cor = (/** @type {number} */ x, /** @type {number} */ y) => 1 + Math.floor(criarRng((x >> 1) * 31 + (y >> 1) * 17 + semente * 13 + ((x + y) >> 2))() * 6);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (naLacuna(x, y)) continue;
      if (naLinha(y) || naColuna(x)) E.t.cor[y * n + x] = cor(x, y);
      else if (!c.limpo && rng() < 0.42) E.t.cor[y * n + x] = cor(x, y);
    }
  }
  // nenhuma outra linha ou coluna pode estar cheia antes da jogada
  for (let k = 0; k < n; k++) {
    if (!naLinha(k)) { let ok = true; for (let x = 0; x < n; x++) if (!E.t.cor[k * n + x] && !naLacuna(x, k)) ok = false; if (ok) E.t.cor[k * n + (naColuna(0) ? n - 1 : 0)] = 0; }
    if (!naColuna(k)) { let ok = true; for (let y = 0; y < n; y++) if (!E.t.cor[y * n + k] && !naLacuna(k, y)) ok = false; if (ok) E.t.cor[(naLinha(0) ? n - 1 : 0) * n + k] = 0; }
  }
  E.aviso = -1;
  E.dobro = c.dobro ? 3 : 0;
  if (c.estrela) E.t.estrela[(c.linhas ? l0 * n + 1 : n + c0)] = 1;
  E.seq = (c.combo || 1) - 1;
  E.semLimpar = c.seca ? 1 : 0;
  E.jogadas = 4;
  E.fim = false;
  E.bandeja = [
    { id: 9001, forma: 'demo', cels: bloco(w, h), cor: 1 + Math.floor(rng() * 6), bomba: -1, contador: 0 },
    { id: 9002, forma: 'demo', cels: [[0, 0], [1, 0]], cor: 3, bomba: -1, contador: 0 },
    { id: 9003, forma: 'demo', cels: [[0, 0]], cor: 4, bomba: -1, contador: 0 },
  ];
  return { slot: 0, gx, gy };
}
