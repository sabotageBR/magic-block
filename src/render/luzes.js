// Sprites de luz das explosoes e do letreiro: bolas, riscos, feixes, aneis, raios, estrelas e a moldura acesa,
// pintados uma vez por cor e guardados. Por quadro so ha drawImage: nenhum gradiente nem shadowBlur.

import { TAU, alfa, arredondado, clarear, novoCanvas } from './desenho.js';

/**
 * Luz `img` centrada em (x, y) com `tam` de lado, so na parte que cai dentro da janela `r` (o tabuleiro): recorta
 * a origem do sprite em vez de ligar um clip. Quem chama ja ligou o aditivo.
 * @param {CanvasRenderingContext2D} ctx @param {any} img @param {number} x @param {number} y @param {number} tam
 * @param {number} a forca @param {{ x: number, y: number, w: number, h: number }} r
 */
export function luzNaJanela(ctx, img, x, y, tam, a, r) {
  const x0 = Math.max(r.x, x - tam / 2);
  const y0 = Math.max(r.y, y - tam / 2);
  const w = Math.min(r.x + r.w, x + tam / 2) - x0;
  const h = Math.min(r.y + r.h, y + tam / 2) - y0;
  if (a <= 0.003 || w <= 0 || h <= 0) return;
  const k = img.width / tam;
  ctx.globalAlpha = Math.min(1, a);
  ctx.drawImage(img, (x0 - x + tam / 2) * k, (y0 - y + tam / 2) * k, w * k, h * k, x0, y0, w, h);
  ctx.globalAlpha = 1;
}

/** A janela que a luz enche: as casas e a folga ate a moldura. @param {import('./layout.js').Layout} L */
export const janelaDaLuz = (L) => ({ x: L.tab.x - L.cs * 0.2, y: L.tab.y - L.cs * 0.2, w: L.tab.w + L.cs * 0.4, h: L.tab.h + L.cs * 0.4 });

export function criarLuzes() {
  /** @type {Map<string, any>} */
  const mapa = new Map();
  /** @type {(() => void)[]} sprites que ainda vao ser pintados com antecedencia */
  let fila = [];

  /** @param {string} chave @param {number} w @param {number} h @param {(c: CanvasRenderingContext2D) => void} pintar */
  function sprite(chave, w, h, pintar) {
    let img = mapa.get(chave);
    if (!img) {
      img = novoCanvas(w, h);
      pintar(/** @type {CanvasRenderingContext2D} */ (img.getContext('2d')));
      mapa.set(chave, img);
      if (mapa.size > 300) mapa.delete(mapa.keys().next().value);
    }
    return img;
  }
  /** bola de luz (nucleo branco, borda na cor) */
  const luz = (cor) => sprite('luz' + cor, 64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.18, alfa(clarear(cor, 0.6), 0.85));
    g.addColorStop(0.45, alfa(cor, 0.32));
    g.addColorStop(1, alfa(cor, 0));
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });
  /** nevoa larga (sem nucleo) */
  const nevoa = (cor) => sprite('nevoa' + cor, 96, 96, (c) => {
    const g = c.createRadialGradient(48, 48, 0, 48, 48, 48);
    g.addColorStop(0, alfa(cor, 0.75));
    g.addColorStop(0.5, alfa(cor, 0.26));
    g.addColorStop(1, alfa(cor, 0));
    c.fillStyle = g;
    c.fillRect(0, 0, 96, 96);
  });
  /** risco de luz: cauda que afina para a esquerda e cabeca clara a direita, de borda macia */
  const risco = (cor) => sprite('risco' + cor, 128, 24, (c) => {
    c.globalCompositeOperation = 'lighter';
    for (let k = 4; k >= 1; k--) {
      const m = (k / 4) * 10.5;
      const g = c.createLinearGradient(0, 0, 128, 0);
      g.addColorStop(0, alfa(cor, 0));
      g.addColorStop(0.55, alfa(cor, 0.16));
      g.addColorStop(0.9, alfa(k === 1 ? clarear(cor, 0.85) : cor, 0.5));
      g.addColorStop(1, alfa(k === 1 ? clarear(cor, 0.9) : cor, 0.2));
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(0, 12);
      c.quadraticCurveTo(86, 12 - m, 116 - m * 0.2, 12 - m);
      c.quadraticCurveTo(127, 12 - m, 127, 12);
      c.quadraticCurveTo(127, 12 + m, 116 - m * 0.2, 12 + m);
      c.quadraticCurveTo(86, 12 + m, 0, 12);
      c.fill();
    }
  });
  /** feixe horizontal: perfil vertical de luz (estica em x) */
  const feixeH = (cor) => sprite('feixeH' + cor, 8, 64, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, alfa(cor, 0));
    g.addColorStop(0.3, alfa(cor, 0.55));
    g.addColorStop(0.5, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.7, alfa(cor, 0.55));
    g.addColorStop(1, alfa(cor, 0));
    c.fillStyle = g;
    c.fillRect(0, 0, 8, 64);
  });
  const feixeV = (cor) => sprite('feixeV' + cor, 64, 8, (c) => {
    const g = c.createLinearGradient(0, 0, 64, 0);
    g.addColorStop(0, alfa(cor, 0));
    g.addColorStop(0.3, alfa(cor, 0.55));
    g.addColorStop(0.5, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.7, alfa(cor, 0.55));
    g.addColorStop(1, alfa(cor, 0));
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 8);
  });
  /** anel de choque */
  const anel = (cor) => sprite('anel' + cor, 256, 256, (c) => {
    const g = c.createRadialGradient(128, 128, 84, 128, 128, 127);
    g.addColorStop(0, alfa(cor, 0));
    g.addColorStop(0.62, alfa(cor, 0.3));
    g.addColorStop(0.84, alfa(clarear(cor, 0.5), 0.95));
    g.addColorStop(0.93, alfa(cor, 0.3));
    g.addColorStop(1, alfa(cor, 0));
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 256);
  });
  /** raios de luz em leque, de borda macia (cunhas encaixadas) */
  const raios = (cor) => sprite('raios' + cor, 384, 384, (c) => {
    c.translate(192, 192);
    c.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 18; k++) {
      const ang = (k / 18) * TAU + Math.sin(k * 7.3) * 0.07;
      const larg = (k % 3 ? 0.07 : 0.13);
      const comp = k % 2 ? 148 : 190;
      for (let j = 1; j <= 6; j++) {
        const l = (larg * j) / 6;
        const g = c.createLinearGradient(0, 0, Math.cos(ang) * comp, Math.sin(ang) * comp);
        g.addColorStop(0, alfa(cor, 0.12));
        g.addColorStop(0.45, alfa(cor, 0.07));
        g.addColorStop(1, alfa(cor, 0));
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(Math.cos(ang - l) * comp, Math.sin(ang - l) * comp);
        c.lineTo(Math.cos(ang + l) * comp, Math.sin(ang + l) * comp);
        c.closePath();
        c.fill();
      }
    }
  });
  /** estrela de quatro pontas */
  const clarao4 = (cor) => sprite('c4' + cor, 128, 128, (c) => {
    c.translate(64, 64);
    for (let k = 0; k < 2; k++) {
      c.rotate(k * Math.PI / 2);
      const g = c.createLinearGradient(-62, 0, 62, 0);
      g.addColorStop(0, alfa(cor, 0));
      g.addColorStop(0.5, 'rgba(255,255,255,1)');
      g.addColorStop(1, alfa(cor, 0));
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(-62, 0);
      c.quadraticCurveTo(0, -7, 62, 0);
      c.quadraticCurveTo(0, 7, -62, 0);
      c.fill();
    }
    const n = c.createRadialGradient(0, 0, 0, 0, 0, 26);
    n.addColorStop(0, 'rgba(255,255,255,0.9)');
    n.addColorStop(1, alfa(cor, 0));
    c.fillStyle = n;
    c.fillRect(-30, -30, 60, 60);
  });
  /** estrela de cinco pontas cheia */
  const estrela5 = (cor) => sprite('e5' + cor, 48, 48, (c) => {
    c.translate(24, 24);
    c.fillStyle = cor;
    c.beginPath();
    for (let k = 0; k < 10; k++) {
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      const rr = k % 2 ? 9.5 : 21;
      if (k) c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else c.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    c.closePath();
    c.fill();
    c.fillStyle = alfa(clarear(cor, 0.6), 0.6);
    c.beginPath();
    c.arc(-1, -1, 5, 0, TAU);
    c.fill();
  });
  /** casa acesa (ondulacao do tabuleiro limpo) */
  const casa = (cor) => sprite('casa' + cor, 48, 48, (c) => {
    arredondado(c, 4, 4, 40, 40, 10);
    c.fillStyle = alfa(cor, 0.55);
    c.fill();
    c.lineWidth = 3;
    c.strokeStyle = alfa(clarear(cor, 0.5), 0.95);
    c.stroke();
  });
  /** moldura acesa do tabuleiro (meia resolucao: e so luz) */
  const moldura = (cor, L) => sprite(`mold${cor}${L.tab.w}x${L.tab.h}`, Math.ceil((L.tab.w + L.cs * 2) / 2), Math.ceil((L.tab.h + L.cs * 2) / 2), (c) => {
    c.scale(0.5, 0.5);
    const p = L.cs * 0.24;
    for (let k = 7; k >= 1; k--) {
      c.lineWidth = k * L.cs * 0.1;
      c.strokeStyle = alfa(cor, 0.07);
      arredondado(c, L.cs - p, L.cs - p, L.tab.w + p * 2, L.tab.h + p * 2, L.cs * 0.32);
      c.stroke();
    }
    c.lineWidth = 3;
    c.strokeStyle = alfa(clarear(cor, 0.5), 0.9);
    arredondado(c, L.cs - p, L.cs - p, L.tab.w + p * 2, L.tab.h + p * 2, L.cs * 0.32);
    c.stroke();
  });

  return {
    luz, nevoa, risco, feixeH, feixeV, anel, raios, clarao4, estrela5, casa, moldura,
    /**
     * Enfileira os sprites do espetaculo (a primeira jogada grande nao engasga pintando tudo de uma vez).
     * @param {{ cores: string[], fogos: string[], raios: string[], niveis: string[] }} o
     */
    aquecer(o) {
      fila = [];
      for (const cor of o.cores) for (const f of [luz, nevoa, risco, feixeH, feixeV, anel, clarao4, estrela5]) fila.push(() => f(cor));
      for (const cor of o.fogos) for (const f of [luz, risco, clarao4, nevoa]) fila.push(() => f(cor));
      for (const cor of o.raios) fila.push(() => raios(cor));
      for (const cor of o.niveis) fila.push(() => luz(cor), () => estrela5(cor), () => anel(cor));
    },
    /** enfileira outro preparo @param {() => void} f */
    depois(f) { fila.push(f); },
    /** pinta um da fila (chamado com a cena quieta) */
    pintarUma() { const f = fila.shift(); if (f) f(); },
    /** esquece os sprites presos ao tamanho do tabuleiro */
    esquecerTamanho() { for (const k of [...mapa.keys()]) if (k.startsWith('mold')) mapa.delete(k); },
  };
}
