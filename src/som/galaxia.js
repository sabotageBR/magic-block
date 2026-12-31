// Sons do Magic Block (tema Galaxia), todos sintetizados: sinos FM (o timbre de cristal), varridas de
// ruido e acordes de pad. Tudo em Mi maior, a mesma tonalidade da musica (src/som/musica.js), e passa pelo
// reverb do audio.js.
//
// O que repete a cada jogada (pegar, girar, pousar, bandeja) fica curto e baixo. O premio da jogada que
// limpa e uma frase so, composta em src/som/premio.js (linha, coluna, cruzamento, estrela, combo e
// tabuleiro limpo): aqui ele e o som `jogada`. Nada de arpejo rapido nem pings em serie (som de catraca):
// um evento = um toque ou um acorde junto.
// Contrato de cada receita: (v, t0, p) => duracao em s, sem sorteio.

import { tom, sopro, hz } from './receitas.js';
import { grau, partitura, tocarPartitura } from './premio.js';

export { grau };

const MIN = 0.0001;

/** Envelope sem clique. @param {AudioParam} g */
function envelope(g, t, pico, ataque, queda) {
  g.setValueAtTime(MIN, t);
  g.exponentialRampToValueAtTime(Math.max(MIN * 2, pico), t + Math.max(0.001, ataque));
  g.exponentialRampToValueAtTime(MIN, t + ataque + Math.max(0.01, queda));
  return t + ataque + queda;
}

/** A mesma via com um ganho a mais (os sons de recompensa ficam acima dos de jogada). */
function reforco(v, k) {
  try {
    const g = v.ctx.createGain();
    g.gain.value = k;
    g.connect(v.destino);
    return { ...v, destino: g };
  } catch {
    return v;
  }
}

/** Saida com pan estereo (se o navegador tiver). */
function saida(v, pan) {
  if (!pan) return v.destino;
  try {
    const p = v.ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    p.connect(v.destino);
    return p;
  } catch {
    return v.destino;
  }
}

/**
 * Sino FM: portadora senoidal modulada por outra (razao inarmonica = cristal); o indice cai junto
 * com o volume (o ataque brilha, a cauda fica pura).
 * @param {any} v
 * @param {number} t
 * @param {{ f: number, razao?: number, indice?: number, vol?: number, ataque?: number, queda?: number, pan?: number }} o
 */
function fm(v, t, o) {
  const { ctx } = v;
  const f = o.f;
  const queda = o.queda ?? 0.9;
  const ataque = o.ataque ?? 0.004;
  const car = ctx.createOscillator();
  car.frequency.setValueAtTime(f, t);
  const mod = ctx.createOscillator();
  mod.frequency.setValueAtTime(f * (o.razao ?? 3.5), t);
  const mg = ctx.createGain();
  mg.gain.setValueAtTime(f * (o.indice ?? 2), t);
  mg.gain.exponentialRampToValueAtTime(Math.max(1, f * 0.05), t + ataque + queda * 0.6);
  mod.connect(mg);
  mg.connect(car.frequency);
  const g = ctx.createGain();
  const fim = envelope(g.gain, t, o.vol ?? 0.06, ataque, queda);
  car.connect(g);
  g.connect(saida(v, o.pan));
  car.start(t);
  mod.start(t);
  car.stop(fim + 0.05);
  mod.stop(fim + 0.05);
  return fim;
}

/** Sino de cristal na nota MIDI m (FM + oitava senoidal baixinha). */
function sino(v, t, m, vol = 0.06, queda = 0.9, pan = 0) {
  const f = hz(m);
  const fim = fm(v, t, { f, razao: 3.5, indice: 2.2, vol, queda, pan });
  tom(v, t, { f: f * 2, tipo: 'sine', vol: vol * 0.25, ataque: 0.002, queda: queda * 0.4 });
  return fim;
}

/** Varrida de ruido (vento estelar). */
function varrida(v, t, dur, f1, f2, vol, filtro = 'bandpass') {
  return sopro(v, t, { f: f1, f2, glide: dur, q: 1.2, filtro, vol, ataque: dur * 0.3, queda: dur * 0.7 });
}

/** Pad que abre (acorde de triangulos levemente desafinados, filtro subindo). */
function pad(v, t, notas, vol = 0.035, dur = 1.4) {
  let fim = t;
  notas.forEach((m, i) => {
    for (const d of [-0.004, 0.004]) {
      fim = Math.max(fim, tom(v, t, {
        f: hz(m) * (1 + d), tipo: 'triangle', vol, ataque: 0.08 + i * 0.02, queda: dur,
        filtro: { f: 500, f2: 4200, glide: dur * 0.5, q: 0.7 },
      }));
    }
  });
  return fim;
}

/** @type {Readonly<Record<string, (v: any, t: number, p?: any) => number>>} */
export const SONS = Object.freeze({
  /** pegou a peca */
  pegar(v, t) {
    return tom(v, t, { f: 1150, f2: 1600, glide: 0.035, tipo: 'sine', vol: 0.07, ataque: 0.002, queda: 0.07 }) - t;
  },
  /** girou a peca (p.giro) */
  girar(v, t, p = {}) {
    varrida(v, t, 0.12, 700, 3800, 0.05);
    return sino(v, t + 0.02, grau(12 + ((p.giro || 0) % 4)), 0.03, 0.3, 0.2) - t;
  },
  /** peca pousou (p.n = casas) */
  colocar(v, t, p = {}) {
    const n = Math.min(9, p.n || 3);
    const f = 210 - n * 9;
    tom(v, t, { f, f2: f * 0.6, glide: 0.08, tipo: 'sine', vol: 0.16, ataque: 0.002, queda: 0.13 });
    fm(v, t, { f: 1250 + n * 40, razao: 1.41, indice: 3, vol: 0.028, queda: 0.06 });
    return sopro(v, t, { f: 1400, q: 0.8, filtro: 'lowpass', vol: 0.04, ataque: 0.001, queda: 0.05 }) - t;
  },
  recusa(v, t) {
    tom(v, t, { f: 196, tipo: 'triangle', vol: 0.06, ataque: 0.003, queda: 0.07, filtro: { f: 900 } });
    return tom(v, t + 0.085, { f: 165, tipo: 'triangle', vol: 0.06, ataque: 0.003, queda: 0.11, filtro: { f: 900 } }) - t;
  },
  /** o premio da jogada que limpa: p = { classe, giro } (src/jogo/jogada.js, src/som/premio.js) */
  jogada(v, t, p = {}) {
    return tocarPartitura(v, t, partitura(p.classe, p.giro || 0));
  },
  /** o combo acabou: um suspiro grave e curto */
  quebrou(v, t) {
    return tom(v, t, { f: 220, f2: 147, glide: 0.28, tipo: 'sine', vol: 0.045, ataque: 0.03, queda: 0.34 }) - t;
  },
  /** estrela avisada (o circulo tracejado) */
  aviso(v, t) {
    sino(v, t, grau(10), 0.02, 0.35, -0.4);
    return sino(v, t + 0.13, grau(12), 0.018, 0.45, 0.4) - t;
  },
  /** a estrela caiu na casa */
  estrela(v, t) {
    tom(v, t, { f: 2200, f2: 660, glide: 0.3, tipo: 'sine', vol: 0.03, ataque: 0.012, queda: 0.32 });
    return sino(v, t + 0.3, grau(10), 0.036, 0.6) - t;
  },
  /** fim de jogo: sinos descendo sobre um pad grave */
  fim(v, t) {
    v = reforco(v, 1.3);
    let fim = pad(v, t, [grau(-5), grau(-3), grau(-1)], 0.025, 2.2);
    [9, 7, 5, 2].forEach((g, i) => { fim = Math.max(fim, sino(v, t + i * 0.22, grau(g), 0.055, 1.1)); });
    return fim - t;
  },
  /** recorde batido: acorde e tres sinos espacados */
  recorde(v, t) {
    v = reforco(v, 1.5);
    let fim = pad(v, t, [grau(0), grau(2), grau(3)], 0.02, 1.6);
    [5, 7, 8].forEach((g, i) => { fim = Math.max(fim, sino(v, t, grau(g), 0.045, 0.9, (i - 1) * 0.5)); });
    [7, 8, 10].forEach((g, i) => { fim = Math.max(fim, sino(v, t + 0.32 + i * 0.18, grau(g), 0.05, 0.6 + i * 0.4, (i - 1) * 0.4)); });
    return fim - t;
  },
  /** reviveu (premio do video) */
  reviver(v, t) {
    v = reforco(v, 1.4);
    varrida(v, t, 0.6, 200, 5000, 0.07);
    tom(v, t, { f: 220, f2: 880, glide: 0.55, tipo: 'sine', vol: 0.05, ataque: 0.05, queda: 0.55 });
    let fim = t + 0.6;
    [5, 7, 9].forEach((g) => { fim = Math.max(fim, sino(v, t + 0.55, grau(g), 0.06, 1.2)); });
    return fim - t;
  },
  /** bandeja nova: uma diade baixinha, um toque so */
  bandeja(v, t) {
    sino(v, t, grau(8), 0.016, 0.3, -0.4);
    return sino(v, t, grau(10), 0.012, 0.35, 0.4) - t;
  },
  /** botao do menu */
  botao(v, t) {
    tom(v, t, { f: 900, tipo: 'sine', vol: 0.04, ataque: 0.002, queda: 0.04 });
    return tom(v, t, { f: 1350, tipo: 'sine', vol: 0.025, ataque: 0.004, queda: 0.07 }) - t;
  },
});
