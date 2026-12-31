// Tema do Magic Block: a Galaxia do modelo 5 (modelos/temas/galaxia.js), escolhida em 2026-11-18.
// Espaco profundo com nebulosas, estrelas que piscam em paralaxe e um cometa de vez em quando;
// tabuleiro como janela de nave; blocos sao cristais estelares de nucleo brilhante. As explosoes da limpeza
// e a comemoracao do combo sao de explosoes.js e letreiro.js (`explosoes: true`); aqui o ceu so reage a elas
// (fundoVivo recebe a energia do combo e o impulso da jogada).

import { TAU, alfa, arredondado, clarear, escurecer, estrela, rgb } from './desenho.js';
import { LADO, nuvemEm, nuvens, pintarCampo, telaGrao } from './ruido.js';
import { h } from './util.js';

/** Ceu: forca das nuvens (luz suave) e dos filetes acesos, do escuro atras da bandeja, da vinheta e do grao. */
const CEU = { nuvens: 0.35, filetes: 0.3, bandeja: 0.3, vinheta: 0.28, noite: rgb('#02041a'), grao: 0.04, de: rgb('#03040f'), ate: rgb('#140a33') };
/** As tres manchas de cor da nebulosa: centro e raio em fracao da tela. @type {[number, number, number, [number, number, number]][]} */
const MANCHAS = [[0.15, 0.2, 0.55, rgb('#6b2fbf')], [0.85, 0.75, 0.6, rgb('#1f6f8f')], [0.7, 0.1, 0.35, rgb('#b23a8a')]];

const COR = ['#4da3ff', '#ff6ad5', '#ffcf5a', '#3ff0c8', '#a77bff', '#ff7b6a'];

/** Luz suave (a mesma conta do modo soft-light do canvas), em 0..1. @param {number} c fundo @param {number} l luz */
function luzSuave(c, l) {
  if (l <= 0.5) return c - (1 - 2 * l) * c * (1 - c);
  const d = c <= 0.25 ? ((16 * c - 12) * c + 4) * c : Math.sqrt(c);
  return c + (2 * l - 1) * (d - c);
}

/** Quanto a vinheta escurece o ponto (px CSS): 0 no meio, CEU.vinheta no canto. */
const vinheta = (x, y, W, H) => CEU.vinheta * Math.max(0, Math.min(1, (Math.sqrt(((x - W / 2) ** 2 + (y - H / 2) ** 2) / (W * W + H * H)) - 0.22) / 0.28));

/**
 * O ceu inteiro num campo de LADO x LADO que cobre a tela (um quadrado de lado `m` centrado): degrade, manchas de
 * cor, nuvens, o escuro atras da bandeja e a vinheta. A conta e feita com fracao, nao com camadas do canvas: a luz
 * suave multiplicava a trama que o navegador poe nos degrades escuros e o ceu ficava com cara de tecido.
 * @param {import('./layout.js').Layout} L @param {number} m
 */
function nebulosa(L, m) {
  const { W, H } = L;
  // a tela e refeita a cada mudanca de tamanho (na abertura, duas vezes): o mesmo tamanho aproveita o mesmo ceu
  if (ceuPronto.img && ceuPronto.W === W && ceuPronto.H === H) return ceuPronto.img;
  const n = nuvens();
  const px = W * 0.3;
  const comp = px * px + H * H;
  const esc = m / LADO;
  const x0 = (W - m) / 2 + esc / 2;
  const y0 = (H - m) / 2 + esc / 2;
  const a = [0, 0, 0];
  const img = pintarCampo((i, j, cor) => {
    const x = x0 + i * esc;
    const y = y0 + j * esc;
    // fora da tela (o campo e quadrado): so a borda que a ampliacao ainda le
    if (x < -esc * 3 || y < -esc * 3 || x > W + esc * 3 || y > H + esc * 3) return;
    const u = Math.max(0, Math.min(1, (x * px + y * H) / comp));
    const v = n[j * LADO + i];
    for (let q = 0; q < 3; q++) {
      const dx = x - W * MANCHAS[q][0];
      const dy = y - H * MANCHAS[q][1];
      a[q] = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy) / (m * MANCHAS[q][2]));
    }
    // o que some para o azul-noite: atras das vagas e nos cantos
    let some = 0;
    for (const g of L.vagas) {
      const dx = (x - g.x - g.w / 2) / (g.w * 0.62);
      const dy = (y - g.y - g.h / 2) / (g.h * 0.62);
      const d = dx * dx + dy * dy;
      if (d < 1) some = Math.max(some, CEU.bandeja * Math.min(1, 1.5 * (1 - Math.sqrt(d))));
    }
    const vin = vinheta(x, y, W, H);
    for (let k = 0; k < 3; k++) {
      let c = CEU.de[k] + (CEU.ate[k] - CEU.de[k]) * u;
      let f = 0;
      for (let q = 0; q < 3; q++) {
        const mc = MANCHAS[q][3][k];
        c += (mc - c) * a[q] * 0.32;
        f += (mc - f) * a[q];
      }
      c += (luzSuave(c / 255, v) * 255 - c) * CEU.nuvens;
      // os filetes claros acendem na cor da mancha onde estao
      c += f * v * v * CEU.filetes;
      c += (CEU.noite[k] - c) * some;
      cor[k] = c + (CEU.noite[k] - c) * vin;
    }
  });
  ceuPronto = { W, H, img };
  return img;
}
/** @type {{ W: number, H: number, img: HTMLCanvasElement | null }} */
let ceuPronto = { W: 0, H: 0, img: null };

/** Medidas da casa escavada: margem, lado, canto e espessura do filete. @param {number} cs */
const medidasCasa = (cs) => { const m = Math.max(2, cs * 0.05); return { m, l: cs - m * 2, r: cs * 0.2, f: Math.max(1.2, cs * 0.045) }; };

/**
 * Parede do rebaixo: a sobra entre a casa e a mesma casa deslocada de (dx, dy). Quem chama ja recortou a casa.
 * @param {CanvasRenderingContext2D} ctx
 */
function parede(ctx, px, py, cs, dx, dy, cor) {
  const { m, l, r } = medidasCasa(cs);
  arredondado(ctx, px + m + dx, py + m + dy, l, l, r);
  ctx.rect(px - cs, py - cs, cs * 3, cs * 3);
  ctx.fillStyle = cor;
  ctx.fill('evenodd');
}

/**
 * Casa vazia: um rebaixo. O fundo do buraco e mais escuro que a placa; a parede de cima e a da esquerda ficam
 * na sombra e a de baixo e a da direita pegam a luz.
 * @param {CanvasRenderingContext2D} ctx
 */
function casaEscavada(ctx, px, py, cs) {
  const { m, l, r, f } = medidasCasa(cs);
  ctx.save();
  arredondado(ctx, px + m, py + m, l, l, r);
  const g = ctx.createLinearGradient(px, py, px + cs * 0.4, py + cs);
  g.addColorStop(0, 'rgba(1,4,18,0.5)');
  g.addColorStop(1, 'rgba(60,90,190,0.14)');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.clip();
  // em passos, para a quina ficar macia
  for (const k of [1, 1.7, 2.6]) parede(ctx, px, py, cs, f * k, f * k, 'rgba(0,0,8,0.24)');
  for (const k of [0.6, 1.1]) parede(ctx, px, py, cs, -f * k, -f * k, 'rgba(140,175,255,0.13)');
  ctx.restore();
  // o centro da casa
  ctx.fillStyle = 'rgba(180,200,255,0.18)';
  ctx.beginPath();
  ctx.arc(px + cs / 2, py + cs / 2, 1.2, 0, TAU);
  ctx.fill();
}

/**
 * Facetas do cristal lapidado, com a luz do alto a esquerda: a de cima clareia, a de baixo escurece e as laterais
 * ficam no meio. As quatro param numa mesa central, que deixa o nucleo aceso limpo (triangulos ate o centro
 * sujavam o branco de cinza). O escuro e a propria cor: a casa continua lida pela cor. Bloco pequeno (bandeja no
 * celular) fica sem.
 * @param {CanvasRenderingContext2D} ctx @param {number} s lado @param {number} m margem do bloco @param {string} cor
 */
function facetas(ctx, s, m, cor) {
  const forca = Math.min(1, (s - 24) / 8);
  if (forca <= 0) return;
  const a = m;
  const b = s - m;
  const i = a + s * 0.2;
  const j = b - s * 0.2;
  const escuro = escurecer(cor, 0.38);
  ctx.save();
  arredondado(ctx, a, a, b - a, b - a, s * 0.24);
  ctx.clip();
  for (const [pts, tinta, alf] of /** @type {[number[], string, number][]} */ ([
    [[a, a, b, a, j, i, i, i], '#ffffff', 0.3], [[a, a, i, i, i, j, a, b], '#ffffff', 0.12],
    [[b, a, b, b, j, j, j, i], escuro, 0.26], [[a, b, i, j, j, j, b, b], escuro, 0.55]])) {
    ctx.fillStyle = alfa(tinta, alf * forca);
    ctx.beginPath();
    for (let k = 0; k < 8; k += 2) {
      if (k) ctx.lineTo(pts[k], pts[k + 1]);
      else ctx.moveTo(pts[0], pts[1]);
    }
    ctx.closePath();
    ctx.fill();
  }
  // o fio de luz da mesa
  ctx.lineWidth = Math.max(0.6, s * 0.014);
  ctx.strokeStyle = `rgba(255,255,255,${0.28 * forca})`;
  arredondado(ctx, i, i, j - i, j - i, s * 0.05);
  ctx.stroke();
  ctx.restore();
}

export default {
  id: 'galaxia',
  nome: 'Magic Block',
  mec: 7,
  fonte: 'Fredoka, system-ui, sans-serif',
  cores: COR,
  entulho: '#5a5f78',
  hud: { texto: '#ffffff', suave: '#b9c6ff', contorno: 'rgba(5,6,25,0.85)', destaque: '#ffe066', combo: '#7fe8ff', coroa: '#ffd54a' },
  painel: { fundo: '#0d1030', borda: '#7fa8ff', texto: '#ffffff', botao: '#5b6cff' },
  folga: 0.22,
  pouso: 0.1,
  explosoes: true,
  /** a estrela da grade acende as casas em volta (iluminarEstrela, pintado na camada do tabuleiro): 1 na casa vazia, menos sob um bloco */
  luzEstrela: { sobBloco: 0.6 },
  /** sombra macia da peca na mao e na bandeja: azul-noite (preta deixava o nucleo claro cinza), forca e deslocamento em casas (mais que 0,22 tapa o fantasma) */
  sombra: { cor: '#08104a', mao: 0.35, bandeja: 0.18, dx: 0.1, dy: 0.22 },
  saida: 'encolhe',
  timbre: { raiz: 64, onda: 'sine', harmonico: 1.5, volHarm: 0.3, queda: 0.6, brilho: 3600, ruido: 6000, volRuido: 0.03, pousoHz: 200, glide: 0.9 },

  /** @param {CanvasRenderingContext2D} ctx */
  fundo(ctx, L) {
    const { W, H } = L;
    const m = Math.max(W, H);
    const ox = (W - m) / 2;
    const oy = (H - m) / 2;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(nebulosa(L, m), ox, oy, m, m);
    // estrelas: boa parte procura as nuvens claras
    for (let k = 0; k < 160; k++) {
      let x = h(k, 1) * W;
      let y = h(k, 2) * H;
      if (k % 5 > 1) {
        for (let j = 1; j < 4; j++) {
          const x2 = h(k, 11 + j) * W;
          const y2 = h(k, 21 + j) * H;
          if (nuvemEm((x2 - ox) / m, (y2 - oy) / m) > nuvemEm((x - ox) / m, (y - oy) / m)) { x = x2; y = y2; }
        }
      }
      ctx.fillStyle = `rgba(255,255,255,${(0.2 + h(k, 3) * 0.5) * (1 - vinheta(x, y, W, H))})`;
      ctx.beginPath();
      ctx.arc(x, y, 0.4 + h(k, 4) * 0.9, 0, TAU);
      ctx.fill();
    }
    // grao em px de tela (nao em px CSS)
    const grao = ctx.createPattern(telaGrao(CEU.grao), 'repeat');
    if (grao) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = grao;
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.restore();
    }
  },

  /**
   * Estrelas que piscam, paralaxe lenta e cometa. Com o combo o ceu acende e anda mais depressa; cada jogada
   * risca as estrelas na direcao dela (horizontal, vertical ou para fora do centro).
   * @param {CanvasRenderingContext2D} ctx
   * @param {import('./layout.js').Layout} L
   * @param {number} t
   * @param {{ energia: number, tCeu: number, ceu: { x: number, y: number, forca: number } | null, luz: any }} [R]
   */
  fundoVivo(ctx, L, t, R) {
    const { W, H } = L;
    const energia = R ? R.energia : 0;
    const tc = R ? R.tCeu : t;
    const ceu = R ? R.ceu : null;
    ctx.save();
    if (R && R.luz && energia > 0.01) {
      // nebulosa na cor do nivel, respirando devagar (fora do orcamento mais baixo)
      ctx.globalCompositeOperation = 'lighter';
      const m = Math.max(W, H);
      ctx.globalAlpha = energia * (0.2 + Math.sin(t * 1.7) * 0.04);
      ctx.drawImage(R.luz, W * 0.12 - m * 0.5, H * 0.16 - m * 0.5, m, m);
      ctx.globalAlpha = energia * (0.17 + Math.cos(t * 1.3) * 0.04);
      ctx.drawImage(R.luz, W * 0.9 - m * 0.5, H * 0.86 - m * 0.5, m, m);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    for (let k = 0; k < 22; k++) {
      const x = (h(k, 5) * W + tc * (4 + h(k, 6) * 8)) % W;
      const y = h(k, 7) * H;
      const a = 0.35 + 0.65 * Math.abs(Math.sin(t * (0.8 + h(k, 8) * 1.5) + k));
      const tam = (2.6 + h(k, 9) * 2) * (1 + energia * 0.5);
      ctx.fillStyle = alfa(k % 4 ? '#ffffff' : '#9fd8ff', a);
      estrela(ctx, x, y, tam, 0.8, 4);
      ctx.fill();
      if (ceu && ceu.forca > 0.02) {
        // risco: a estrela estica na direcao da jogada (sem direcao = para fora do centro)
        let dx = ceu.x;
        let dy = ceu.y;
        if (!dx && !dy) {
          const m = Math.hypot(x - W / 2, y - H / 2) || 1;
          dx = (W / 2 - x) / m;
          dy = (H / 2 - y) / m;
        }
        const comp = ceu.forca * (50 + h(k, 10) * 90);
        ctx.strokeStyle = alfa(k % 4 ? '#ffffff' : '#9fd8ff', Math.min(0.8, a * ceu.forca * 1.2));
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - dx * comp, y + dy * comp);
        ctx.stroke();
      }
    }
    // cometa a cada 7 s
    const ciclo = t % 7;
    if (ciclo < 1.2) {
      const u = ciclo / 1.2;
      const x = W * (1.1 - u * 1.3);
      const y = H * (0.08 + u * 0.3);
      const cauda = ctx.createLinearGradient(x, y, x + 90, y - 30);
      cauda.addColorStop(0, 'rgba(255,255,255,0.9)');
      cauda.addColorStop(1, 'rgba(160,200,255,0)');
      ctx.strokeStyle = cauda;
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 90, y - 30);
      ctx.stroke();
    }
    ctx.restore();
  },

  /** O pedaco da tela que tabuleiro() pinta (moldura e traco): a camada guardada e copiada e so isto. */
  areaTabuleiro(L) {
    const f = L.cs * 0.24 + 3;
    return { x: L.tab.x - f, y: L.tab.y - f, w: L.tab.w + f * 2, h: L.tab.h + f * 2 };
  },

  /** janela de nave @param {CanvasRenderingContext2D} ctx */
  tabuleiro(ctx, L) {
    const { tab, cs, n } = L;
    const pad = cs * 0.24;
    arredondado(ctx, tab.x - pad, tab.y - pad, tab.w + pad * 2, tab.h + pad * 2, cs * 0.32);
    ctx.fillStyle = 'rgba(7,15,42,0.8)';
    ctx.fill();
    const borda = ctx.createLinearGradient(tab.x, tab.y, tab.x + tab.w, tab.y + tab.h);
    borda.addColorStop(0, '#8fb6ff');
    borda.addColorStop(1, '#b07bff');
    ctx.lineWidth = 3;
    ctx.strokeStyle = borda;
    ctx.stroke();
    // rebites
    ctx.fillStyle = '#8fb6ff';
    for (const [x, y] of [[tab.x - pad * 0.5, tab.y - pad * 0.5], [tab.x + tab.w + pad * 0.5, tab.y - pad * 0.5], [tab.x - pad * 0.5, tab.y + tab.h + pad * 0.5], [tab.x + tab.w + pad * 0.5, tab.y + tab.h + pad * 0.5]]) {
      ctx.beginPath();
      ctx.arc(x, y, Math.max(2, cs * 0.05), 0, TAU);
      ctx.fill();
    }
    // casas escavadas na placa, com a luz do alto a esquerda
    for (let i = 0; i < n * n; i++) casaEscavada(ctx, tab.x + (i % n) * cs, tab.y + Math.floor(i / n) * cs, cs);
  },

  /**
   * A luz da estrela que esta na casa (gx, gy), pintada no tabuleiro: um clarao dourado baixo no chao e, nas casas
   * em volta, brilho so na parede que olha para ela (o rebaixo pega a luz, o chao segue vazio). Dourado por cima, nao
   * somado: amarelo somado ao azul da cinza. Na casa vizinha o chao fica abaixo de 0,26: mais que isso e a casa
   * vazia parece cheia.
   * @param {CanvasRenderingContext2D} ctx @param {import('./layout.js').Layout} L @param {number} forca 0..1
   */
  iluminarEstrela(ctx, L, gx, gy, forca) {
    const { tab, cs, n } = L;
    const cx = tab.x + (gx + 0.5) * cs;
    const cy = tab.y + (gy + 0.5) * cs;
    const raio = cs * 2.2;
    ctx.save();
    ctx.globalAlpha = forca;
    ctx.save();
    // ate a moldura
    arredondado(ctx, tab.x - cs * 0.2, tab.y - cs * 0.2, tab.w + cs * 0.4, tab.h + cs * 0.4, cs * 0.28);
    ctx.clip();
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, raio);
    for (const [p, a] of [[0, 0.55], [0.11, 0.46], [0.23, 0.25], [0.45, 0.14], [0.75, 0.045], [1, 0]]) g.addColorStop(p, `rgba(255,190,60,${a})`);
    ctx.fillStyle = g;
    ctx.fillRect(cx - raio, cy - raio, raio * 2, raio * 2);
    ctx.restore();
    const { m, l, r, f } = medidasCasa(cs);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (gx + dx < 0 || gy + dy < 0 || gx + dx >= n || gy + dy >= n) continue;
        const px = tab.x + (gx + dx) * cs;
        const py = tab.y + (gy + dy) * cs;
        // some com a distancia
        const cor = ctx.createRadialGradient(cx, cy, cs * 0.4, cx, cy, cs * 2.3);
        for (const [p, a] of [[0, 0.6], [0.12, 0.42], [0.3, 0.2], [0.6, 0.11], [1, 0]]) cor.addColorStop(p, `rgba(255,190,70,${a})`);
        ctx.save();
        arredondado(ctx, px + m, py + m, l, l, r);
        ctx.clip();
        for (const [ax, ay] of dx || dy ? [[dx, dy]] : [[1, 1], [-1, -1]]) {
          for (const k of [0.8, 1.5]) parede(ctx, px, py, cs, -ax * f * k, -ay * f * k, cor);
        }
        ctx.restore();
      }
    }
    ctx.restore();
  },

  /** cristal estelar de nucleo brilhante @param {CanvasRenderingContext2D} ctx */
  pintarBloco(ctx, s, cor) {
    const m = s * 0.06;
    ctx.save();
    ctx.shadowColor = alfa(cor, 0.7);
    ctx.shadowBlur = s * 0.2;
    arredondado(ctx, m, m, s - m * 2, s - m * 2, s * 0.24);
    const g = ctx.createRadialGradient(s * 0.45, s * 0.42, s * 0.04, s * 0.5, s * 0.5, s * 0.62);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.22, clarear(cor, 0.55));
    g.addColorStop(0.65, cor);
    g.addColorStop(1, escurecer(cor, 0.4));
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
    facetas(ctx, s, m, cor);
    ctx.lineWidth = Math.max(1, s * 0.035);
    ctx.strokeStyle = alfa(clarear(cor, 0.6), 0.9);
    arredondado(ctx, m, m, s - m * 2, s - m * 2, s * 0.24);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    estrela(ctx, s * 0.3, s * 0.28, s * 0.12, s * 0.025, 4);
    ctx.fill();
  },

  /** asteroide @param {CanvasRenderingContext2D} ctx */
  pintarEntulho(ctx, s) {
    ctx.fillStyle = '#5a5f78';
    ctx.beginPath();
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * TAU;
      const r = s * (0.38 + h(k, 2) * 0.08);
      const x = s / 2 + Math.cos(a) * r;
      const y = s / 2 + Math.sin(a) * r;
      if (k) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3f4357';
    ctx.beginPath();
    ctx.arc(s * 0.4, s * 0.42, s * 0.09, 0, TAU);
    ctx.arc(s * 0.62, s * 0.6, s * 0.06, 0, TAU);
    ctx.fill();
  },

  /** gancho antigo da cena (o jogo usa explosoes.js) */
  limpar(fx, c) {
    fx.estourar(c.x + c.s / 2, c.y + c.s / 2, ['#ffffff', clarear(c.cor, 0.5), c.cor], 6, { forma: ['brilho', 'c'], tam: c.s * 0.22, forca: 0.7, g: 0, arrasto: 0.95, vida: 0.8, mistura: 'lighter', vr: 3 });
  },
};
