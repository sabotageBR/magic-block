// O premio sonoro da jogada: uma frase curta por jogada que limpa, composta da classificacao
// (src/jogo/jogada.js). Uma frase so por jogada: linha/coluna/cruzamento, o brilho da estrela, o acorde do
// combo e o climax do tabuleiro limpo entram em fila na mesma partitura, nunca um por cima do outro.
//
// A familia (Mi maior, a mesma da musica; melodia na pentatonica):
// - horizontal ('h'): sinos de vidro que varrem da esquerda para a direita (pan) e sobem a escala;
// - vertical ('v'): tubos graves no centro, que sobem em oitavas (a coluna decola);
// - cruzamento ('x'): tubo e vidro tocam juntos e se encontram num gongo;
// - cada degrau acrescenta uma camada: 1 = a voz sozinha; 2 = + segunda voz e corpo; 3 = + pad;
//   4 ou mais = + dois acordes (La -> Mi) e um corpo mais fundo;
// - estrela: ouro (celesta com tremolo lento): coletar e um toque que sobe deslizando; o x2 e o eco da propria
//   jogada, mais agudo;
// - combo: um acorde que sobe um grau da pentatonica a cada passo e um fecho proprio por nivel;
// - tabuleiro limpo: cadencia de tres acordes (La -> Si -> Mi), o climax.
//
// Regras da casa (o dono reprova som de catraca, alto ou aspero): um toque = um ataque ou um acorde junto;
// os toques ficam a pelo menos TOQUE_MIN s um do outro e sao poucos; agudos contidos (fundamental ate
// 1,7 kHz e passa-baixa no barramento); tudo com ataque macio. test/som.test.js vigia.
//
// `partitura(c)` e pura (devolve a lista de vozes com tempos relativos); `tocarPartitura` agenda no WebAudio.

import { tom, sopro, hz, bufferRuido } from './receitas.js';

const MIN = 0.0001;
const PENTA = [0, 2, 4, 7, 9];
/** Grau k da pentatonica de Mi (k = 0 e Mi4; 5 e Mi5...). */
export const grau = (k) => 64 + 12 * Math.floor(k / 5) + PENTA[((k % 5) + 5) % 5];

/** Menor distancia entre dois toques da mesma frase, s. */
export const TOQUE_MIN = 0.13;
/** Do ultimo toque da linha ao acorde do combo, s. */
const ESPERA_COMBO = 0.2;
/** Passa-baixa do barramento do premio, Hz (agudos contidos). */
const CORTE = 5600;
/** Ganho do barramento do premio. */
const REFORCO = 1.58;

/**
 * @typedef {object} Voz
 * @property {'vidro'|'tubo'|'gongo'|'ouro'|'corda'|'corpo'|'pad'|'ar'|'sobe'} voz
 * @property {number} t s, relativo ao comeco da frase
 * @property {number} [m] nota MIDI
 * @property {number} [m2] nota de chegada (glide do ouro e da subida)
 * @property {number} vol
 * @property {number} [queda] s
 * @property {number} [pan] -1..1
 * @property {number} [f] Hz (ar)
 * @property {number} [f2]
 * @property {number} [dur] s (ar, pad)
 * @property {number} [pan2] pan de chegada (ar)
 */

/** Vozes que sao toque (ataque ouvido); pad, ar e sobe sao textura. */
const TOQUES = new Set(['vidro', 'tubo', 'gongo', 'ouro', 'corda']);

/**
 * Os instantes dos toques de uma partitura, em ordem e sem repetir.
 * @param {Voz[]} vozes
 */
export function toques(vozes) {
  return [...new Set(vozes.filter((v) => TOQUES.has(v.voz)).map((v) => Math.round(v.t * 1000) / 1000))].sort((a, b) => a - b);
}

// ------------------------------------------------------------------ as frases de linha
/** Melodias (graus) por degrau; o giro alterna entre elas para as jogadas mais comuns nao cansarem. */
const MEL_H = {
  1: [[3, 5], [4, 5], [3, 6]],
  2: [[5, 7, 8], [4, 5, 8], [5, 6, 8]],
  3: [[5, 7, 8, 10]],
  4: [[4, 5, 7, 8, 10]],
};
/** Passo entre os toques, s (a vertical e mais pesada). */
const PASSO_H = 0.145;
const PASSO_V = 0.165;
const PASSO_X = 0.155;

/** @param {number} i @param {number} n -0,7 .. 0,7 */
const varre = (i, n) => (n > 1 ? -0.7 + (1.4 * i) / (n - 1) : 0);

/** @param {number} d degrau @param {number} giro @returns {Voz[]} */
function fraseH(d, giro) {
  /** @type {Voz[]} */
  const s = [];
  const lista = MEL_H[/** @type {1|2|3|4} */ (d)];
  const mel = lista[giro % lista.length];
  const n = mel.length;
  // a ultima nota da jogada de 4 chega um pouco depois (a resposta do segundo acorde)
  const tn = (i) => i * PASSO_H + (d === 4 && i === n - 1 ? 0.07 : 0);
  mel.forEach((g, i) => {
    const fim = i === n - 1;
    s.push({ voz: 'vidro', t: tn(i), m: grau(g), vol: 0.094 + d * 0.006 - (fim ? 0 : 0.012), queda: fim ? 0.8 + d * 0.28 : 0.5, pan: varre(i, n) });
    // a segunda voz (uma terca da pentatonica abaixo) entra no degrau 2
    if (d >= 2) s.push({ voz: 'corda', t: tn(i), m: grau(g - 2), vol: 0.026 + d * 0.005, queda: 0.45, pan: varre(i, n) * 0.6 });
  });
  const tf = tn(n - 1);
  // o vento que varre junto
  s.push({ voz: 'ar', t: 0, f: 900, f2: 2300 + d * 350, dur: 0.22 + n * 0.075, vol: 0.026 + d * 0.006, pan: -0.8, pan2: 0.8 });
  if (d >= 2) s.push({ voz: 'corpo', t: 0, m: 43, vol: 0.04 + d * 0.016, queda: 0.26 + d * 0.05 });
  if (d >= 3) s.push({ voz: 'ouro', t: tf, m: grau(d === 3 ? 12 : 11), vol: 0.016 + d * 0.003, queda: 1.2, pan: 0.6 });
  if (d === 3) s.push({ voz: 'pad', t: 0.02, m: 52, vol: 0.017, dur: 1.1 }, { voz: 'pad', t: 0.02, m: 64, vol: 0.02, dur: 1.1 }, { voz: 'pad', t: 0.02, m: 71, vol: 0.017, dur: 1.1 });
  if (d === 4) {
    for (const m of [52, 57, 61, 69]) s.push({ voz: 'pad', t: 0, m, vol: 0.019, dur: 0.5 });
    for (const m of [52, 59, 64, 68, 71]) s.push({ voz: 'pad', t: PASSO_H * 3, m, vol: 0.02, dur: 1.5 });
    s.push({ voz: 'corpo', t: PASSO_H * 3, m: 41, vol: 0.11, queda: 0.55 });
    s.push({ voz: 'corda', t: tf, m: grau(7), vol: 0.055, queda: 1.3, pan: -0.5 }, { voz: 'corda', t: tf, m: grau(8), vol: 0.05, queda: 1.3, pan: 0.2 });
    s.push({ voz: 'ouro', t: tf, m: grau(12), vol: 0.022, queda: 1.6, pan: -0.5 });
    s.push({ voz: 'ar', t: PASSO_H * 3, f: 700, f2: 3600, dur: 0.9, vol: 0.036, pan: -0.5, pan2: 0.9 });
  }
  return s;
}

/** Tubos: uma nota e as dobras dela (oitava e quinta). @param {Voz[]} s */
function tubo(s, t, m, vol, queda, dobras = []) {
  s.push({ voz: 'tubo', t, m, vol, queda, pan: 0 });
  for (const [d, k] of dobras) s.push({ voz: 'tubo', t, m: m + d, vol: vol * k, queda: queda * 0.85, pan: 0 });
}

/** @param {number} d degrau @param {number} giro @returns {Voz[]} */
function fraseV(d, giro) {
  /** @type {Voz[]} */
  const s = [];
  const P = PASSO_V;
  if (d === 1) {
    const base = [52, 49, 54][giro % 3];
    tubo(s, 0, base, 0.105, 0.45);
    tubo(s, P, base + 12, 0.1, 0.85);
  } else if (d === 2) {
    const base = [47, 52, 49][giro % 3];
    tubo(s, 0, base, 0.11, 0.45);
    tubo(s, P, base + 12, 0.1, 0.5, [[7, 0.45]]);
    tubo(s, P * 2, base + 24, 0.085, 1.1, [[-12, 0.5]]);
  } else if (d === 3) {
    tubo(s, 0, 40, 0.12, 0.5, [[12, 0.5]]);
    tubo(s, P, 52, 0.105, 0.5, [[7, 0.45]]);
    tubo(s, P * 2, 64, 0.085, 0.5, [[-12, 0.55], [7, 0.4]]);
    tubo(s, P * 3, 76, 0.07, 1.4, [[-12, 0.75], [-5, 0.5]]);
    for (const m of [52, 59, 64, 71]) s.push({ voz: 'pad', t: P, m, vol: 0.016, dur: 1.2 });
    s.push({ voz: 'ouro', t: P * 3, m: 83, vol: 0.02, queda: 1.2, pan: 0 });
  } else {
    tubo(s, 0, 45, 0.095, 0.5, [[12, 0.4], [7, 0.4]]);
    tubo(s, P, 57, 0.08, 0.5, [[4, 0.5], [12, 0.3]]);
    tubo(s, P * 2, 52, 0.085, 0.5, [[-12, 0.5], [7, 0.5]]);
    tubo(s, P * 3, 64, 0.075, 0.6, [[-12, 0.5], [7, 0.5]]);
    const tf = P * 4 + 0.06;
    tubo(s, tf, 76, 0.056, 1.9, [[-12, 0.85], [-5, 0.7], [-24, 0.5], [7, 0.5]]);
    for (const m of [57, 61, 69]) s.push({ voz: 'pad', t: 0, m, vol: 0.015, dur: 0.5 });
    for (const m of [52, 59, 64, 71]) s.push({ voz: 'pad', t: P * 2, m, vol: 0.014, dur: 1.7 });
    s.push({ voz: 'ouro', t: tf, m: 88, vol: 0.024, queda: 1.6, pan: 0 });
    s.push({ voz: 'corpo', t: tf, m: 40, vol: 0.07, queda: 0.5 });
  }
  // a coluna decola: grave que sobe e vento de baixo para cima, no centro
  s.push({ voz: 'sobe', t: 0, m: 35, m2: 48 + d, vol: 0.035 + d * 0.01, queda: 0.28 + d * 0.07 });
  s.push({ voz: 'ar', t: 0, f: 170, f2: 900 + d * 260, dur: 0.3 + d * 0.11, vol: 0.055 + d * 0.012, pan: 0, pan2: 0 });
  if (d >= 2) s.push({ voz: 'corpo', t: 0, m: 40, vol: 0.04 + d * 0.015, queda: 0.3 + d * 0.05 });
  return s;
}

/** @param {number} d degrau (2..4) @param {number} giro @returns {Voz[]} */
function fraseX(d, giro) {
  /** @type {Voz[]} */
  const s = [];
  const P = PASSO_X;
  const alto = d === 2 ? [[3, 5], [4, 5], [3, 6]][giro % 3] : d === 3 ? [4, 5, 8] : [4, 5, 7, 8];
  const baixo = d === 2 ? [52, 64] : d === 3 ? [40, 52, 59] : [45, 57, 52, 64];
  alto.forEach((g, i) => {
    // o vidro vem das pontas para o centro: esquerda, direita, esquerda... cada vez mais perto do meio
    const lado = (i % 2 ? 1 : -1) * 0.75 * (1 - i / (alto.length + 0.6));
    s.push({ voz: 'vidro', t: i * P, m: grau(g), vol: 0.08 + d * 0.004, queda: 0.5, pan: lado });
    tubo(s, i * P, baixo[i], 0.08 + d * 0.003, 0.5, d >= 3 ? [[12, 0.4]] : []);
  });
  // o encontro: gongo e o acorde no centro
  const tx = alto.length * P + 0.03;
  s.push({ voz: 'gongo', t: tx, m: 52, vol: 0.05 + d * 0.002, queda: 1.0 + d * 0.3 });
  for (const [g, pan] of /** @type {[number, number][]} */ ([[3, -0.3], [5, 0.3]])) s.push({ voz: 'vidro', t: tx, m: grau(g), vol: 0.06, queda: 0.9 + d * 0.25, pan });
  if (d >= 3) s.push({ voz: 'vidro', t: tx, m: grau(7), vol: 0.055, queda: 1.2, pan: 0 }, { voz: 'ouro', t: tx, m: grau(10), vol: 0.024, queda: 1.2, pan: 0.5 });
  if (d >= 4) s.push({ voz: 'vidro', t: tx, m: grau(8), vol: 0.05, queda: 1.6, pan: -0.5 }, { voz: 'tubo', t: tx, m: 52, vol: 0.07, queda: 1.5, pan: 0 }, { voz: 'ouro', t: tx, m: grau(12), vol: 0.022, queda: 1.7, pan: -0.5 });
  s.push({ voz: 'corpo', t: 0, m: 41, vol: 0.04 + d * 0.008, queda: 0.32 });
  s.push({ voz: 'corpo', t: tx, m: 41, vol: 0.04 + d * 0.011, queda: 0.36 + d * 0.06 });
  s.push({ voz: 'ar', t: 0, f: 600, f2: 2900, dur: tx + 0.1, vol: 0.03 + d * 0.006, pan: -0.8, pan2: 0.1 });
  s.push({ voz: 'ar', t: 0, f: 250, f2: 1300, dur: tx + 0.1, vol: 0.034 + d * 0.004, pan: 0.8, pan2: -0.1 });
  if (d === 3) for (const m of [52, 59, 64, 71]) s.push({ voz: 'pad', t: tx - 0.06, m, vol: 0.016, dur: 1.2 });
  if (d === 4) {
    for (const m of [57, 61, 69]) s.push({ voz: 'pad', t: 0, m, vol: 0.016, dur: 0.5 });
    for (const m of [52, 59, 64, 68, 71]) s.push({ voz: 'pad', t: tx - 0.06, m, vol: 0.015, dur: 1.8 });
  }
  return s;
}

// ------------------------------------------------------------------ estrela, combo e tabuleiro limpo
/**
 * Camada da estrela: coletar e um toque de ouro que sobe deslizando; o x2 e o eco da propria jogada (as duas
 * ultimas notas de vidro ou de tubo, em ouro e mais agudas): a jogada soa em dobro.
 * @param {Voz[]} s @param {number} t @param {import('../jogo/jogada.js').Classe} c @returns {number} ultimo toque
 */
function estrela(s, t, c) {
  let f = t;
  if (c.estrelas) {
    s.push({ voz: 'ouro', t, m: grau(5), m2: grau(10), vol: 0.07, queda: 1.0, pan: 0.2 });
    s.push({ voz: 'pad', t, m: grau(3), vol: 0.02, dur: 0.8 }, { voz: 'pad', t, m: grau(5), vol: 0.018, dur: 0.8 });
  }
  if (c.dobro) {
    const alto = s.filter((v) => v.voz === (c.eixo === 'v' ? 'tubo' : 'vidro')).sort((a, b) => a.t - b.t || (a.m || 0) - (b.m || 0));
    const notas = [...new Set(alto.map((v) => /** @type {number} */ (v.m)))].slice(-2);
    notas.forEach((m, i) => {
      let n = m + 12;
      while (n > 92) n -= 12;
      while (n < 74) n += 12;
      f = t + (c.estrelas ? 0.2 : 0.04) + i * 0.16;
      s.push({ voz: 'ouro', t: f, m: n, vol: 0.046 + i * 0.008, queda: 0.5 + i * 0.6, pan: i ? 0.4 : -0.4 });
    });
  }
  return f;
}

/**
 * Acorde do combo (graus): sobe um grau da pentatonica a cada passo ate 9x; dali em diante fica no topo e
 * alterna entre as duas ultimas posicoes (o premio nao para de mexer).
 * @param {number} seq
 */
export function acordeCombo(seq) {
  const passo = seq <= 9 ? seq - 2 : 6 + (seq % 2);
  return [passo, passo + 2, passo + 4];
}

/** @param {Voz[]} s @param {number} t @param {import('../jogo/jogada.js').Classe} c @returns {number} fim dos toques */
function combo(s, t, c) {
  const nv = c.nivel;
  const ac = acordeCombo(c.combo);
  const vol = 0.052 + nv * 0.003;
  const base = ac[0];
  const acorde = (quando, graus, v, queda) => graus.forEach((g, i) => s.push({ voz: 'corda', t: quando, m: grau(g), vol: v * (1 - i * 0.12), queda, pan: (i - 1) * 0.45 }));
  // o baixo do acorde, uma oitava abaixo: o que sobe por baixo
  s.push({ voz: 'tubo', t, m: grau(base - 5), vol: 0.06 + nv * 0.003, queda: 0.5, pan: 0 });
  acorde(t, ac, vol, 0.6);
  let f = t;
  const nota = (dt, g, v, queda) => {
    f = t + dt;
    s.push({ voz: 'vidro', t: f, m: grau(g), vol: v, queda, pan: 0 });
    // jogadas seguidas de verdade (nenhuma seca no meio): a nota do fecho ganha a oitava, baixinha
    if (c.seguida) s.push({ voz: 'ouro', t: f, m: Math.min(grau(g) + 12, 92), vol: v * 0.28, queda: queda * 0.8, pan: 0.3 });
  };
  // o fecho de cada nivel
  if (nv === 1) nota(0.17, base + 5, 0.05, 0.7);
  else if (nv === 2) { nota(0.16, base + 4, 0.045, 0.45); nota(0.33, base + 5, 0.052, 0.8); }
  else if (nv === 3) { nota(0.17, base + 5, 0.05, 0.45); nota(0.36, base + 7, 0.052, 0.95); s.push({ voz: 'corpo', t, m: 41, vol: 0.06, queda: 0.34 }); }
  else if (nv === 4) {
    nota(0.16, base + 5, 0.05, 0.4);
    nota(0.32, base + 4, 0.045, 0.4);
    nota(0.5, base + 6, 0.055, 1.0);
    s.push({ voz: 'corpo', t, m: 41, vol: 0.07, queda: 0.38 });
    for (const g of [base - 5, base - 3, base]) s.push({ voz: 'pad', t, m: grau(g), vol: 0.015, dur: 1.0 });
  } else if (nv === 5) {
    nota(0.16, base + 3, 0.05, 0.4);
    f = t + 0.34;
    acorde(f, [base + 1, base + 3, base + 5], vol, 1.1);
    s.push({ voz: 'tubo', t: f, m: grau(base - 4), vol: 0.1, queda: 0.8, pan: 0 });
    s.push({ voz: 'corpo', t, m: 41, vol: 0.07, queda: 0.38 }, { voz: 'corpo', t: f, m: 41, vol: 0.085, queda: 0.42 });
    for (const g of [base - 5, base - 2, base]) s.push({ voz: 'pad', t, m: grau(g), vol: 0.017, dur: 1.3 });
  } else if (nv === 6) {
    f = t + 0.2;
    acorde(f, [base - 1, base + 1, base + 3], vol * 0.9, 0.5);
    nota(0.4, base + 4, 0.055, 1.2);
    s.push({ voz: 'tubo', t: f, m: 57, vol: 0.075, queda: 0.5, pan: 0 }, { voz: 'tubo', t: f + 0.2, m: 52, vol: 0.085, queda: 1.0, pan: 0 });
    s.push({ voz: 'corpo', t, m: 41, vol: 0.06, queda: 0.36 }, { voz: 'corpo', t: f + 0.2, m: 41, vol: 0.095, queda: 0.5 });
    for (const m of [57, 61, 69]) s.push({ voz: 'pad', t, m, vol: 0.016, dur: 0.4 });
    for (const m of [52, 59, 64, 68, 71]) s.push({ voz: 'pad', t: f + 0.2, m, vol: 0.017, dur: 1.5 });
    s.push({ voz: 'ouro', t: f + 0.2, m: grau(10), vol: 0.024, queda: 1.4, pan: 0.4 });
    s.push({ voz: 'ar', t, f: 500, f2: 2600, dur: 0.5, vol: 0.028, pan: -0.6, pan2: 0.6 });
  } else {
    // 10x em diante: a cadencia inteira, com o ouro no alto
    f = t + 0.22;
    acorde(f, [base - 2, base, base + 2], vol * 0.9, 0.5);
    s.push({ voz: 'tubo', t: f, m: 59, vol: 0.075, queda: 0.5, pan: 0 });
    f = t + 0.44;
    acorde(f, [5, 7, 8], vol, 1.6);
    s.push({ voz: 'tubo', t: f, m: 52, vol: 0.085, queda: 1.3, pan: 0 });
    f = t + 0.62;
    s.push({ voz: 'ouro', t: f, m: grau(8), vol: 0.04, queda: 1.4, pan: -0.4 }, { voz: 'ouro', t: f, m: grau(10), vol: 0.032, queda: 1.6, pan: 0.4 });
    s.push({ voz: 'corpo', t, m: 41, vol: 0.06, queda: 0.36 }, { voz: 'corpo', t: t + 0.44, m: 40, vol: 0.11, queda: 0.6 });
    for (const m of [57, 61, 69]) s.push({ voz: 'pad', t, m, vol: 0.015, dur: 0.3 });
    for (const m of [59, 66, 71]) s.push({ voz: 'pad', t: t + 0.22, m, vol: 0.015, dur: 0.3 });
    for (const m of [52, 59, 64, 68, 76]) s.push({ voz: 'pad', t: t + 0.44, m, vol: 0.017, dur: 1.9 });
    s.push({ voz: 'ar', t, f: 400, f2: 3000, dur: 0.7, vol: 0.03, pan: -0.8, pan2: 0.8 });
  }
  return f;
}

/** Tabuleiro limpo: La -> Si -> Mi, o climax. @param {Voz[]} s @param {number} t @returns {number} */
function limpo(s, t) {
  const passo = 0.4;
  const acorde = (quando, notas, v, queda) => notas.forEach((m, i) => s.push({ voz: 'corda', t: quando, m, vol: v, queda, pan: (i - (notas.length - 1) / 2) * 0.4 }));
  acorde(t, [69, 73, 76], 0.055, 0.6);
  s.push({ voz: 'vidro', t, m: 85, vol: 0.05, queda: 0.6, pan: -0.5 });
  s.push({ voz: 'tubo', t, m: 57, vol: 0.085, queda: 0.6, pan: 0 }, { voz: 'corpo', t, m: 41, vol: 0.085, queda: 0.4 });
  for (const m of [57, 61, 64, 69]) s.push({ voz: 'pad', t, m, vol: 0.018, dur: passo * 0.8 });
  acorde(t + passo, [71, 75, 78], 0.055, 0.6);
  s.push({ voz: 'vidro', t: t + passo, m: 87, vol: 0.05, queda: 0.6, pan: 0.5 });
  s.push({ voz: 'tubo', t: t + passo, m: 59, vol: 0.085, queda: 0.6, pan: 0 }, { voz: 'corpo', t: t + passo, m: 41, vol: 0.085, queda: 0.4 });
  for (const m of [59, 63, 66, 71]) s.push({ voz: 'pad', t: t + passo, m, vol: 0.018, dur: passo * 0.8 });
  // a chegada em Mi: tudo
  const c = t + passo * 2;
  acorde(c, [64, 68, 71, 76], 0.044, 2.2);
  s.push({ voz: 'vidro', t: c, m: 88, vol: 0.06, queda: 1.6, pan: 0 });
  s.push({ voz: 'tubo', t: c, m: 40, vol: 0.055, queda: 2.0, pan: 0 }, { voz: 'tubo', t: c, m: 52, vol: 0.065, queda: 2.0, pan: 0 }, { voz: 'gongo', t: c, m: 64, vol: 0.036, queda: 2.4 });
  s.push({ voz: 'corpo', t: c, m: 40, vol: 0.085, queda: 0.7 });
  for (const m of [52, 59, 64, 71, 76]) s.push({ voz: 'pad', t: c - 0.05, m, vol: 0.016, dur: 2.4 });
  s.push({ voz: 'vidro', t: c + 0.24, m: 83, vol: 0.055, queda: 1.2, pan: -0.5 });
  s.push({ voz: 'vidro', t: c + 0.48, m: 88, vol: 0.055, queda: 2.0, pan: 0.5 });
  s.push({ voz: 'ouro', t: c + 0.72, m: 83, vol: 0.036, queda: 1.8, pan: -0.3 }, { voz: 'ouro', t: c + 0.72, m: 92, vol: 0.024, queda: 1.8, pan: 0.3 });
  s.push({ voz: 'ar', t: t + passo, f: 400, f2: 3600, dur: 1.0, vol: 0.045, pan: -0.9, pan2: 0.9 });
  return c + 0.72;
}

/**
 * A frase inteira de uma jogada.
 * @param {import('../jogo/jogada.js').Classe} c
 * @param {number} [giro] contador de limpezas (alterna a melodia das jogadas simples)
 * @returns {Voz[]}
 */
export function partitura(c, giro = 0) {
  let s = c.eixo === 'h' ? fraseH(c.degrau, giro) : c.eixo === 'v' ? fraseV(c.degrau, giro) : fraseX(c.degrau, giro);
  // no tabuleiro limpo os pads sao os da cadencia (teto de vozes)
  if (c.limpo) s = s.filter((v) => v.voz !== 'pad' && v.voz !== 'ouro');
  let fim = Math.max(...toques(s));
  if (c.estrelas || c.dobro) {
    fim = estrela(s, fim + 0.16, c);
  }
  if (c.limpo) limpo(s, fim + 0.24);
  else if (c.nivel > 0) combo(s, fim + ESPERA_COMBO, c);
  return s;
}

/**
 * Quando o acorde do combo toca, em s desde o comeco da frase (o letreiro entra junto).
 * @param {import('../jogo/jogada.js').Classe} c
 * @param {number} [giro]
 */
export function instanteCombo(c, giro = 0) {
  return Math.max(...toques(partitura({ ...c, nivel: 0, limpo: false }, giro))) + ESPERA_COMBO;
}

// ------------------------------------------------------------------ as vozes no WebAudio
/** @param {AudioParam} g */
function envelope(g, t, pico, ataque, queda) {
  g.setValueAtTime(MIN, t);
  g.exponentialRampToValueAtTime(Math.max(MIN * 2, pico), t + ataque);
  g.exponentialRampToValueAtTime(MIN, t + ataque + Math.max(0.02, queda));
  return t + ataque + queda;
}

/** Saida com pan (fixo ou deslizando de pan a pan2). */
function saida(v, t, pan, pan2, dur) {
  if (!pan && pan2 === undefined) return v.destino;
  try {
    const p = v.ctx.createStereoPanner();
    p.pan.setValueAtTime(Math.max(-1, Math.min(1, pan || 0)), t);
    if (pan2 !== undefined && pan2 !== pan) p.pan.linearRampToValueAtTime(Math.max(-1, Math.min(1, pan2)), t + (dur || 0.3));
    p.connect(v.destino);
    return p;
  } catch {
    return v.destino;
  }
}

/** Portadora senoidal modulada (FM): a razao e o indice decidem o timbre; o indice cai mais rapido que o volume. */
function fm(v, t, f, razao, indice, vol, ataque, queda, destino) {
  const { ctx } = v;
  const car = ctx.createOscillator();
  car.frequency.setValueAtTime(f, t);
  const mod = ctx.createOscillator();
  mod.frequency.setValueAtTime(f * razao, t);
  const mg = ctx.createGain();
  mg.gain.setValueAtTime(f * indice, t);
  mg.gain.exponentialRampToValueAtTime(Math.max(1, f * indice * 0.04), t + ataque + queda * 0.4);
  mod.connect(mg);
  mg.connect(car.frequency);
  const g = ctx.createGain();
  const fim = envelope(g.gain, t, vol, ataque, queda);
  car.connect(g);
  g.connect(destino);
  car.start(t);
  mod.start(t);
  car.stop(fim + 0.05);
  mod.stop(fim + 0.05);
  return fim;
}

/** @type {Record<string, (v: any, t: number, o: Voz) => number>} */
const VOZES = {
  /** sino de vidro: FM de razao 3,5 com indice baixo (brilha no ataque e fica puro) */
  vidro(v, t, o) {
    const f = hz(/** @type {number} */ (o.m));
    return fm(v, t, f, 3.5, 0.75, o.vol, 0.006, o.queda || 0.8, saida(v, t, o.pan || 0, undefined, 0));
  },
  /** tubo grave: fundamental, oitava e quinta do meio, ataque macio e passa-baixa */
  tubo(v, t, o) {
    const f = hz(/** @type {number} */ (o.m));
    const q = o.queda || 0.6;
    tom(v, t, { f: f * 2, tipo: 'sine', vol: o.vol * 0.46, ataque: 0.012, queda: q * 0.7 });
    tom(v, t, { f: f * 3, tipo: 'sine', vol: o.vol * 0.2, ataque: 0.01, queda: q * 0.4 });
    return tom(v, t, { f, tipo: 'triangle', vol: o.vol, ataque: 0.016, queda: q, filtro: { f: Math.min(1500, f * 6), q: 0.5 } });
  },
  /** gongo do cruzamento: FM inarmonica grave, cauda longa */
  gongo(v, t, o) {
    const f = hz(/** @type {number} */ (o.m));
    fm(v, t, f * 2, 1.41, 0.9, o.vol * 0.5, 0.01, (o.queda || 1.2) * 0.7, v.destino);
    return fm(v, t, f, 1.41, 1.5, o.vol, 0.012, o.queda || 1.2, v.destino);
  },
  /** ouro da estrela: celesta (FM 2:1 suave) com tremolo lento; m2 = sobe deslizando */
  ouro(v, t, o) {
    const f = hz(/** @type {number} */ (o.m));
    const f2 = o.m2 ? hz(o.m2) : f;
    const q = o.queda || 0.8;
    const d = saida(v, t, o.pan || 0, undefined, 0);
    return tom({ ...v, destino: d }, t, { f, f2, glide: 0.2, tipo: 'sine', vol: o.vol, ataque: 0.02, segurar: o.m2 ? 0.12 : 0.02, queda: q, trem: { f: 5.2, prof: 0.22 } });
  },
  /** corda do combo e da segunda voz: triangulo macio com passa-baixa que fecha */
  corda(v, t, o) {
    const f = hz(/** @type {number} */ (o.m));
    const d = saida(v, t, o.pan || 0, undefined, 0);
    return tom({ ...v, destino: d }, t, { f, tipo: 'triangle', vol: o.vol, ataque: 0.01, queda: o.queda || 0.5, filtro: { f: Math.min(4200, f * 5), f2: Math.max(500, f * 1.6), glide: 0.35, q: 0.6 } });
  },
  /** corpo: o peso da jogada grande (seno grave que cai, sem estalo) */
  corpo(v, t, o) {
    const f = hz(/** @type {number} */ (o.m));
    return tom(v, t, { f: f * 1.7, f2: f * 0.75, glide: 0.16, tipo: 'sine', vol: o.vol, ataque: 0.009, queda: o.queda || 0.4 });
  },
  /** subida grave da coluna que decola */
  sobe(v, t, o) {
    return tom(v, t, { f: hz(/** @type {number} */ (o.m)), f2: hz(o.m2 || (o.m || 40) + 12), glide: o.queda || 0.3, tipo: 'sine', vol: o.vol, ataque: 0.04, queda: o.queda || 0.3 });
  },
  /** pad: dois triangulos levemente desafinados que abrem devagar */
  pad(v, t, o) {
    const f = hz(/** @type {number} */ (o.m));
    const dur = o.dur || 1;
    let fim = t;
    for (const k of [0.997, 1.003]) {
      fim = Math.max(fim, tom(v, t, { f: f * k, tipo: 'triangle', vol: o.vol, ataque: 0.09, segurar: dur * 0.2, queda: dur, filtro: { f: 420, f2: 2200, glide: dur * 0.45, q: 0.5 } }));
    }
    return fim;
  },
  /** vento: ruido em faixa larga que desliza em frequencia e no estereo */
  ar(v, t, o) {
    const dur = o.dur || 0.3;
    const d = saida(v, t, o.pan || 0, o.pan2, dur);
    return sopro({ ...v, destino: d }, t, { f: o.f, f2: o.f2, glide: dur, q: 0.9, filtro: 'bandpass', vol: o.vol, ataque: dur * 0.45, queda: dur * 0.75 });
  },
};

/**
 * Agenda a frase no contexto, por um barramento proprio com passa-baixa.
 * @param {{ ctx: any, destino: any, ruido?: any }} v
 * @param {number} t0
 * @param {Voz[]} vozes
 * @returns {number} duracao, s
 */
export function tocarPartitura(v, t0, vozes) {
  let via = v;
  try {
    const g = v.ctx.createGain();
    g.gain.value = REFORCO;
    // sempre estereo: o fim de uma voz com pan nao pode trocar os canais do filtro no meio da frase (estalo)
    g.channelCount = 2;
    g.channelCountMode = 'explicit';
    const fl = v.ctx.createBiquadFilter();
    fl.type = 'lowpass';
    fl.frequency.value = CORTE;
    fl.Q.value = 0.5;
    g.connect(fl);
    fl.connect(v.destino);
    via = { ...v, destino: g, ruido: v.ruido || bufferRuido(v.ctx) };
  } catch { /* sem filtro */ }
  let fim = t0;
  for (const o of vozes) fim = Math.max(fim, VOZES[o.voz](via, t0 + o.t, o));
  return fim - t0;
}
