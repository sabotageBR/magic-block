// Letreiro do combo: mora na faixa que o layout reserva (L.letreiro: entre o placar e o tabuleiro em retrato,
// na coluna lateral em paisagem), nunca por cima das casas nem da bandeja.
// - celebrar(): o letreiro pula, acende na cor do nivel, mostra a palavra do nivel ("Nice!" ... "Supernova!")
//   e o selo com o numero ("4x") ganha pontas, aneis e satelites conforme o combo cresce;
// - parado: "COMBO 4x" e tres pontos de folego (quantas jogadas sem limpar o combo ainda aguenta);
// - quebrou(): o letreiro perde a cor, cai um pouco e some;
// - perfeito(): a vez do tabuleiro limpo.
// So desenho: quem decide o combo e a partida (E.seq, restaCombo).

import { TAU, alfa, clarear, escurecer, misturar } from './desenho.js';
import { nivelCombo } from '../jogo/jogada.js';

/** Cor por nivel (1..7). */
export const CORES_NIVEL = Object.freeze(['#7fe8ff', '#7fe8ff', '#3ff0c8', '#ffe066', '#ffab4d', '#ff6ad5', '#c48bff', '#fff1b0']);
/** Maior escala do pulo (o letreiro cresce para cima, ancorado no pe da faixa). */
export const PULO_MAX = 1.26;
/** Duracao da comemoracao por nivel, s. */
const festa = (nivel) => 1.15 + nivel * 0.12;
/** Pontas do selo por nivel. */
const PONTAS = [0, 5, 6, 8, 10, 12, 14, 18];

const sair = (u) => 1 - Math.pow(1 - u, 3);

/**
 * @param {{ luz: (cor: string) => any, estrela5: (cor: string) => any, raios: (cor: string) => any }} luzes sprites de explosoes.js
 */
export function criarLetreiro(luzes) {
  let t = 0;
  let t0 = -9;
  let nivel = 0;
  let seq = 0;
  let palavra = '';
  let seguida = false;
  /** @type {{ t0: number, seq: number } | null} */
  let fim = null;
  /** @type {{ t0: number, texto: string, bonus: string } | null} */
  let limpo = null;
  let menosMovimento = false;

  function caminhoSelo(ctx, r, ri, pontas) {
    ctx.beginPath();
    for (let k = 0; k < pontas * 2; k++) {
      const a = -Math.PI / 2 + (k * Math.PI) / pontas;
      const rr = k % 2 ? ri : r;
      if (k) ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
  }

  /** Cor viva do nivel (o 7 passeia pelas cores da galaxia). */
  function corViva(nv) {
    if (nv < 7) return CORES_NIVEL[nv];
    const lista = ['#fff1b0', '#ffd45e', '#ff8ae2', '#8fd0ff', '#7dffd6'];
    const f = menosMovimento ? 0 : t * 1.4;
    const i = Math.floor(f);
    // degraus de 1/5: poucas cores diferentes (os sprites de luz ficam em cache por cor)
    return misturar(lista[i % lista.length], lista[(i + 1) % lista.length], Math.floor((f - i) * 5) / 5);
  }

  /** O selo redondo com o numero. */
  function selo(ctx, x, y, r, nv, txt, cor, fonte, brilho) {
    ctx.save();
    ctx.translate(x, y);
    // a luz do nivel 7 nao passeia com a cor (um sprite so)
    const corLuz = CORES_NIVEL[nv];
    const luz = luzes.luz(corLuz);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.35 + brilho * 0.5;
    const gl = r * (2.6 + brilho * 0.9);
    ctx.drawImage(luz, -gl, -gl, gl * 2, gl * 2);
    if (nv >= 3) {
      // raios que giram atras do selo
      const ra = luzes.raios(corLuz);
      const tam = r * (2.5 + nv * 0.18 + brilho * 0.8);
      ctx.save();
      ctx.rotate(menosMovimento ? 0 : t * (0.3 + nv * 0.07));
      ctx.globalAlpha = 0.4 + brilho * 0.45;
      ctx.drawImage(ra, -tam, -tam, tam * 2, tam * 2);
      ctx.restore();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.rotate(menosMovimento ? 0 : Math.sin(t * 1.3) * 0.07 + (nv >= 5 ? t * 0.25 : 0));
    const n = PONTAS[nv];
    caminhoSelo(ctx, r, r * (nv <= 1 ? 0.66 : nv <= 3 ? 0.76 : 0.84), n);
    const g = ctx.createLinearGradient(0, -r, 0, r);
    g.addColorStop(0, clarear(cor, 0.55));
    g.addColorStop(0.55, cor);
    g.addColorStop(1, escurecer(cor, 0.35));
    ctx.fillStyle = g;
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2, r * 0.12);
    ctx.strokeStyle = 'rgba(5,6,25,0.9)';
    ctx.stroke();
    ctx.fill();
    ctx.restore();
    if (nv >= 2) {
      ctx.lineWidth = Math.max(1.2, r * 0.07);
      ctx.strokeStyle = alfa(clarear(cor, 0.7), 0.9);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.64, 0, TAU);
      ctx.stroke();
    }
    if (nv >= 5) {
      // satelites em orbita
      const k = nv - 3;
      for (let i = 0; i < k; i++) {
        const a = (menosMovimento ? 0 : t * (1.6 + nv * 0.12)) + (i / k) * TAU;
        const est = luzes.estrela5(corLuz);
        const tam = r * 0.52;
        ctx.drawImage(est, Math.cos(a) * r * 1.34 - tam / 2, Math.sin(a) * r * 0.92 - tam / 2, tam, tam);
      }
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.font = `700 ${Math.round(r * (txt.length > 2 ? 0.72 : 0.88))}px ${fonte}`;
    ctx.lineWidth = r * 0.2;
    ctx.strokeStyle = 'rgba(40,10,60,0.85)';
    ctx.strokeText(txt, 0, r * 0.05);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(txt, 0, r * 0.05);
    ctx.restore();
  }

  /** Texto com contorno e gradiente; `onda` balanca letra por letra. */
  function escrever(ctx, txt, x, y, tam, cor, contorno, fonte, onda) {
    ctx.font = `700 ${Math.round(tam)}px ${fonte}`;
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(3, tam * 0.2);
    const g = ctx.createLinearGradient(0, y - tam * 0.5, 0, y + tam * 0.5);
    g.addColorStop(0, clarear(cor, 0.65));
    g.addColorStop(0.5, clarear(cor, 0.15));
    g.addColorStop(1, cor);
    if (!onda) {
      ctx.textAlign = 'center';
      ctx.strokeStyle = contorno;
      ctx.strokeText(txt, x, y);
      ctx.fillStyle = g;
      ctx.fillText(txt, x, y);
      return;
    }
    ctx.textAlign = 'left';
    let cx = x - ctx.measureText(txt).width / 2;
    const letras = [...txt];
    const pos = letras.map((l, i) => {
      const p = { l, x: cx, y: y + Math.sin(t * 9 - i * 0.6) * onda };
      cx += ctx.measureText(l).width;
      return p;
    });
    ctx.strokeStyle = contorno;
    for (const p of pos) ctx.strokeText(p.l, p.x, p.y);
    ctx.fillStyle = g;
    for (const p of pos) ctx.fillText(p.l, p.x, p.y);
  }

  /** O tamanho de letra que cabe em `larg` (com folga para o pulo). */
  function caber(ctx, txt, tam, larg, fonte) {
    ctx.font = `700 ${Math.round(tam)}px ${fonte}`;
    const w = ctx.measureText(txt).width + tam * 0.24;
    return w * PULO_MAX > larg ? (tam * larg) / (w * PULO_MAX) : tam;
  }

  /** Os tres pontos de folego. */
  function folego(ctx, x, y, r, resta, cor, vertical) {
    for (let k = 0; k < 3; k++) {
      const cheio = k < resta;
      const px = vertical ? x : x + (k - 1) * r * 3;
      const py = vertical ? y + (1 - k) * r * 3 : y;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, TAU);
      ctx.fillStyle = cheio ? cor : 'rgba(255,255,255,0.14)';
      ctx.fill();
      ctx.lineWidth = Math.max(1, r * 0.4);
      ctx.strokeStyle = 'rgba(5,6,25,0.8)';
      ctx.stroke();
    }
  }

  /** Nada do letreiro (nem a luz dele) passa por cima das casas: a moldura do tabuleiro o encobre. */
  function recortar(ctx, L) {
    const b = L.cs * 0.24;
    ctx.beginPath();
    if (L.retrato) ctx.rect(0, 0, L.W, L.tab.y - b);
    else ctx.rect(0, 0, L.tab.x - b, L.H);
    ctx.clip();
  }

  /** O letreiro inteiro (ja recortado). */
  function desenharDentro(ctx, L, o, A, cx, pe, c) {
    if (limpo) {
      const u = (t - limpo.t0) / 2.4;
      if (u >= 1) limpo = null;
      else if (u >= 0) {
        const a = Math.min(1, u * 12) * Math.min(1, (1 - u) * 5);
        const k = menosMovimento ? 1 : 1 + Math.sin(Math.min(1, u * 5) * Math.PI) * (PULO_MAX - 1);
        ctx.save();
        ctx.globalAlpha = a;
        ctx.translate(cx, pe);
        ctx.scale(k, k);
        ctx.translate(-cx, -pe);
        const cor = corViva(7);
        const tam = caber(ctx, limpo.texto, A.pilha ? Math.min(A.w * 0.2, A.h * 0.22) : Math.min(A.h * 0.56, A.w * 0.12), A.w, o.fonte);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = a * 0.7;
        ctx.drawImage(luzes.luz('#ffd45e'), cx - A.w * 0.4, A.y + A.h / 2 - A.h * 0.9, A.w * 0.8, A.h * 1.8);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = a;
        const yT = A.pilha ? A.y + A.h * 0.4 : A.y + A.h * 0.36;
        escrever(ctx, limpo.texto, cx, yT, tam, cor, c, o.fonte, menosMovimento ? 0 : tam * 0.06);
        escrever(ctx, limpo.bonus, cx, yT + tam * 0.98, tam * 0.72, '#ffffff', c, o.fonte, 0);
        ctx.restore();
        return;
      }
    }

    if (fim) {
      const u = (t - fim.t0) / 0.7;
      if (u >= 1) fim = null;
      else {
        ctx.save();
        ctx.globalAlpha = (1 - u) * 0.8;
        const tam = A.pilha ? Math.min(A.w * 0.16, 26) : Math.min(A.h * 0.5, A.w * 0.075);
        escrever(ctx, `${o.rotulo} ${fim.seq}x`, cx, A.y + A.h * 0.5 + (menosMovimento ? 0 : sair(u) * A.h * 0.3), tam, '#8d93b8', c, o.fonte, 0);
        ctx.restore();
        if (o.seq < 2) return;
      }
    }
    if (o.seq < 2) return;

    // a festa comeca no tempo do acorde; ate la o letreiro mostra o numero anterior
    const espera = t < t0;
    const num = espera ? o.seq - 1 : o.seq;
    if (num < 2) return;
    const nv = nivelCombo(num);
    const cor = corViva(nv);
    const u = (t - t0) / festa(nivel);
    const vivo = u >= 0 && u < 1;
    const brilho = vivo ? (1 - u) * (1 - u) : 0;
    let k = 1;
    if (vivo && !menosMovimento) {
      const up = Math.min(1, (t - t0) / 0.34);
      const amp = (PULO_MAX - 1) * (0.55 + 0.45 * (nv / 7));
      k = up < 0.35 ? 0.7 + (0.3 + amp) * sair(up / 0.35) : 1 + amp * (1 - sair((up - 0.35) / 0.65));
    }
    ctx.save();
    ctx.translate(cx, pe);
    ctx.scale(k, k);
    ctx.translate(-cx, -pe);
    const onda = vivo && nv >= 4 && !menosMovimento ? 1 : 0;

    if (A.pilha) {
      // coluna lateral: palavra, COMBO, selo com o numero, folego
      const tam = caber(ctx, o.rotulo, Math.min(A.h * 0.165, 46) * (0.86 + nv * 0.02), A.w, o.fonte);
      const r = Math.min(A.w * 0.3, A.h * 0.22, 70) * (0.78 + nv * 0.032);
      const alto = tam * 2.1 + r * 2.3 + tam * 0.7;
      const y0 = A.y + Math.max(0, (A.h - alto) * 0.3);
      if (vivo && palavra) {
        ctx.globalAlpha = Math.min(1, u * 10) * Math.min(1, (1 - u) * 4);
        escrever(ctx, palavra, cx, y0 + tam * 0.5, caber(ctx, palavra, tam * 0.86, A.w, o.fonte), '#ffffff', c, o.fonte, 0);
        ctx.globalAlpha = 1;
      }
      escrever(ctx, o.rotulo, cx, y0 + tam * 1.55, tam, cor, c, o.fonte, onda * tam * 0.08);
      selo(ctx, cx, y0 + tam * 2.2 + r * 1.06, r, nv, `${num}x`, cor, o.fonte, brilho);
      folego(ctx, cx, y0 + tam * 2.2 + r * 2.35, Math.max(2.4, r * 0.1), o.resta, cor, false);
    } else {
      // faixa: COMBO (e a palavra em cima) + selo + folego
      const duas = A.h >= 36;
      const tam = Math.min(duas ? A.h * 0.46 : A.h * 0.72, A.w * 0.105) * (0.82 + nv * 0.026);
      const r = Math.min(A.h * 0.46, A.w * 0.115) * (0.78 + nv * 0.032);
      ctx.font = `700 ${Math.round(tam)}px ${o.fonte}`;
      const wt = ctx.measureText(o.rotulo).width;
      const gap = r * 0.32;
      const pip = Math.max(2, r * 0.12);
      const total = wt + gap + r * 2 + pip * 4;
      const x0 = cx - total / 2;
      const mostraPalavra = duas && vivo && palavra;
      const yM = A.y + A.h * 0.52;
      const yC = mostraPalavra ? A.y + A.h * 0.7 : yM;
      if (mostraPalavra) {
        ctx.globalAlpha = Math.min(1, u * 10) * Math.min(1, (1 - u) * 4);
        const tp = tam * 0.62;
        ctx.font = `700 ${Math.round(tp)}px ${o.fonte}`;
        escrever(ctx, palavra, x0 + wt / 2, A.y + A.h * 0.22, tp, '#ffffff', c, o.fonte, 0);
        ctx.globalAlpha = 1;
      }
      escrever(ctx, o.rotulo, x0 + wt / 2, yC, tam * (mostraPalavra ? 0.92 : 1), cor, c, o.fonte, onda * tam * 0.08);
      selo(ctx, x0 + wt + gap + r, yM, r, nv, `${num}x`, cor, o.fonte, brilho);
      folego(ctx, x0 + wt + gap + r * 2 + pip * 3, yM, pip, o.resta, cor, true);
    }
    // jogadas seguidas: um rastro de luz por baixo do letreiro
    if (vivo && seguida) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.5 * (1 - u);
      const w = A.w * (0.3 + sair(u) * 0.6);
      ctx.drawImage(luzes.luz(CORES_NIVEL[nv]), cx - w / 2, A.y + A.h * (A.pilha ? 0.8 : 0.84), w, A.h * (A.pilha ? 0.1 : 0.22));
    }
    ctx.restore();
  }

  return {
    /**
     * A jogada fez combo.
     * @param {{ seq: number, nivel: number, palavra: string, seguida: boolean, atraso?: number }} o
     */
    celebrar(o) {
      t0 = t + (o.atraso || 0);
      nivel = o.nivel;
      seq = o.seq;
      palavra = o.palavra;
      seguida = o.seguida;
      fim = null;
      // a jogada seguinte toma o lugar da festa do tabuleiro limpo
      if (limpo && t >= limpo.t0) limpo = null;
    },
    /** o combo acabou @param {number} s */
    quebrou(s) { if (s >= 2) fim = { t0: t, seq: s }; t0 = -9; },
    /** @param {string} texto @param {number} bonus */
    perfeito(texto, bonus, atraso = 0) { limpo = { t0: t + atraso, texto, bonus: '+' + bonus }; },
    /** @param {number} dt */
    atualizar(dt) { t += dt; },
    limpar() { t0 = -9; fim = null; limpo = null; nivel = 0; seq = 0; },
    /** @param {boolean} v */
    definirMenosMovimento(v) { menosMovimento = !!v; },
    /** a comemoracao esta na tela (0..1) */
    get festa() { const u = (t - t0) / festa(nivel); return u >= 0 && u < 1 ? 1 - u : 0; },
    get nivel() { return nivel; },
    /** cor do nivel (reacao do ceu) @param {number} nv */
    cor: (nv) => CORES_NIVEL[nv],
    /**
     * @param {CanvasRenderingContext2D} ctx
     * @param {import('./layout.js').Layout} L
     * @param {{ seq: number, resta: number, nivel: number, rotulo: string, fonte: string, contorno: string }} o
     */
    desenhar(ctx, L, o) {
      const A = L.letreiro;
      const cx = A.x + A.w / 2;
      // o pulo cresce para cima (faixa) ou a partir do meio (coluna lateral)
      const pe = A.pilha ? A.y + A.h * 0.45 : A.y + A.h;
      const c = o.contorno;
      if (!limpo && !fim && o.seq < 2) return;
      ctx.save();
      recortar(ctx, L);
      desenharDentro(ctx, L, o, A, cx, pe, c);
      ctx.restore();
    },
  };
}
