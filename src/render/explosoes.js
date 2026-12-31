// Explosoes da jogada: cada classe (src/jogo/jogada.js) tem o seu espetaculo, na direcao da jogada e maior a
// cada degrau.
// - horizontal: um cometa de vento corre a linha da esquerda para a direita e quebra os blocos ao passar; os
//   cacos sao arrastados para o lado e abrem em leque; azul, turquesa, ouro e rosa a cada degrau;
// - vertical: a coluna decola. Um foguete sobe de baixo para cima, deixa um pilar de luz e os cacos sao
//   lancados para o alto, caem com peso e quicam no chao do tabuleiro; violeta e fogo;
// - cruzamento: quatro feixes saem do encontro, os cacos voam em espiral para fora e uma estrela gira no
//   centro; branco e ouro;
// - 2: onda de choque na direcao; 3: aurora no ceu atras do tabuleiro e moldura acesa; 4 ou mais: supernova
//   (raios, cometas, segunda onda); tabuleiro limpo: ondulacao na grade, raios e chuva de estrelas.
//
// Orcamento: cacos e faiscas em piscinas de tamanho fixo (a mais velha da lugar), tudo em drawImage de sprites
// pintados uma vez (nenhum gradiente nem shadowBlur por quadro). A qualidade (0..2) corta quantidades; o
// `menosMovimento` (prefers-reduced-motion) tira coice, riscos do ceu e clarao. Nada aqui pausa a jogada.
// Determinismo: sorteio proprio com semente (o mesmo filme sai igual).

import { TAU, arredondado, clarear, misturar, novoCanvas } from './desenho.js';
import { criarLuzes, janelaDaLuz, luzNaJanela } from './luzes.js';

/** Cacos e faiscas vivos ao mesmo tempo, por qualidade. */
export const ORCAMENTO = Object.freeze([
  { cacos: 110, faiscas: 90, porBloco: 2 },
  { cacos: 190, faiscas: 160, porBloco: 3 },
  { cacos: 300, faiscas: 260, porBloco: 4 },
]);
/** Passo da quebra de uma casa para a seguinte, s. */
const PASSO_H = 0.036;
const PASSO_V = 0.04;
const PASSO_X = 0.044;
/** Quanto uma linha (ou coluna) espera a anterior, s. */
const ESCADA = 0.055;

/** Cor do premio por eixo e degrau (1..4). */
export const CORES = Object.freeze({
  h: ['#8fd0ff', '#3ff0c8', '#ffd45e', '#ff8ae2'],
  v: ['#b79bff', '#8f7bff', '#ff9a4d', '#ff5fa8'],
  x: ['#8fe6ff', '#8fe6ff', '#ffe07a', '#ffc247'],
});
/** @param {import('../jogo/jogada.js').Classe} c */
export const corDaJogada = (c) => (c.dobro ? '#ffd23f' : CORES[c.eixo][c.degrau - 1]);

/** Luz da frente da varredura nas casas em volta: lado, em casas, e forca. No meio da casa ao lado chega a 0,21 (teto 0,26: mais que isso e a casa vazia parece cheia). */
const LUZ_CASAS = 5;
const LUZ_FORCA = 0.5;

/** A chama do foguete (vertical) sai da cor da jogada. @param {string} cor */
const fogoDe = (cor) => misturar(cor, '#ffb347', 0.45);

/** Cortes do bloco em cacos (poligonos em 0..1): 2, 3 ou 4 pedacos que juntos fazem o bloco inteiro. */
const CORTES = {
  2: [[[0, 0], [0.62, 0], [0.38, 1], [0, 1]], [[0.62, 0], [1, 0], [1, 1], [0.38, 1]]],
  3: [[[0, 0], [0.58, 0], [0.46, 0.54], [0, 0.66]], [[0.58, 0], [1, 0], [1, 0.72], [0.46, 0.54]], [[0, 0.66], [0.46, 0.54], [1, 0.72], [1, 1], [0, 1]]],
  4: [[[0, 0], [0.56, 0], [0.47, 0.53], [0, 0.6]], [[0.56, 0], [1, 0], [1, 0.42], [0.47, 0.53]], [[1, 0.42], [1, 1], [0.4, 1], [0.47, 0.53]], [[0.4, 1], [0, 1], [0, 0.6], [0.47, 0.53]]],
};
/** Centro de cada caco (para a fisica). */
const centroide = (p) => [p.reduce((a, q) => a + q[0], 0) / p.length, p.reduce((a, q) => a + q[1], 0) / p.length];

export function criarExplosoes() {
  const luzes = criarLuzes();
  const { luz, nevoa, risco, feixeH, feixeV, anel, raios, clarao4, estrela5, casa, moldura } = luzes;
  /** @type {Map<string, any>} cacos por cor e tamanho */
  const pedacos = new Map();
  let qualidade = 2;
  let menosMovimento = false;
  let t = 0;
  /** @type {any[]} */
  let cacos = [];
  /** @type {any[]} */
  let faiscas = [];
  let proxCaco = 0;
  let proxFaisca = 0;
  let vivosCacos = 0;
  let vivasFaiscas = 0;
  /** @type {{ i: number, x: number, y: number, s: number, cor: number, hex: string, t0: number, feito: boolean, plano: any }[]} blocos que ainda vao quebrar */
  let saindo = [];
  /** @type {{ t0: number, vida: number, camada: 'fundo'|'tras'|'frente', desenhar: (ctx: CanvasRenderingContext2D, u: number) => void, passo?: (u: number) => void }[]} */
  let efeitos = [];
  let coice = { t0: -9, x: 0, y: 0, zoom: 0 };
  /** reacao do ceu: impulso na direcao da jogada (riscos das estrelas) */
  const ceu = { t0: -9, x: 0, y: 0, forca: 0, vida: 0.9 };
  let s = 11;
  const r = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };

  /** desenha um sprite centrado (aditivo ja ligado por quem chama) */
  function carimbar(ctx, img, x, y, w, h = w, a = 1, rot = 0) {
    if (a <= 0.003) return;
    ctx.globalAlpha = Math.min(1, a);
    if (rot) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
      ctx.restore();
    } else ctx.drawImage(img, x - w / 2, y - h / 2, w, h);
    ctx.globalAlpha = 1;
  }

  /** Os cacos de um bloco: recortes do proprio sprite do bloco. */
  function cacosDoBloco(hex, lado, dpr, pintar, n) {
    const chave = `${hex}@${Math.round(lado)}x${dpr}/${n}`;
    let lista = pedacos.get(chave);
    if (!lista) {
      const l = Math.max(4, Math.round(lado));
      lista = CORTES[/** @type {2|3|4} */ (n)].map((pol) => {
        const img = novoCanvas(Math.ceil(l * dpr), Math.ceil(l * dpr));
        const c = /** @type {CanvasRenderingContext2D} */ (img.getContext('2d'));
        c.scale(dpr, dpr);
        c.beginPath();
        pol.forEach(([x, y], k) => (k ? c.lineTo(x * l, y * l) : c.moveTo(x * l, y * l)));
        c.closePath();
        c.save();
        c.clip();
        pintar(c, l);
        c.restore();
        // as arestas do corte (nao as da casa) brilham como vidro partido, so por cima do proprio caco
        c.globalCompositeOperation = 'source-atop';
        c.lineWidth = Math.max(1.4, l * 0.045);
        c.strokeStyle = 'rgba(255,255,255,0.8)';
        c.beginPath();
        pol.forEach(([x, y], k) => {
          const [x2, y2] = pol[(k + 1) % pol.length];
          if ((x === x2 && (x === 0 || x === 1)) || (y === y2 && (y === 0 || y === 1))) return;
          c.moveTo(x * l, y * l);
          c.lineTo(x2 * l, y2 * l);
        });
        c.stroke();
        const [cx, cy] = centroide(pol);
        return { img, cx, cy };
      });
      pedacos.set(chave, lista);
      if (pedacos.size > 60) pedacos.delete(pedacos.keys().next().value);
    }
    return lista;
  }

  // ---------------------------------------------------------------- piscinas
  function novoCaco(o) {
    const max = ORCAMENTO[qualidade].cacos;
    if (proxCaco >= max) proxCaco = 0;
    const c = cacos[proxCaco] || (cacos[proxCaco] = {});
    proxCaco++;
    if (!c.vivo) vivosCacos++;
    c.vivo = true;
    c.t = 0;
    c.vz = 0;
    c.chao = Infinity;
    c.x0 = -Infinity;
    c.x1 = Infinity;
    c.g = 900;
    c.arrasto = 0.985;
    Object.assign(c, o);
  }
  function novaFaisca(o) {
    const max = ORCAMENTO[qualidade].faiscas;
    if (proxFaisca >= max) proxFaisca = 0;
    const f = faiscas[proxFaisca] || (faiscas[proxFaisca] = {});
    proxFaisca++;
    if (!f.vivo) vivasFaiscas++;
    f.vivo = true;
    f.t = 0;
    f.g = 0;
    f.arrasto = 0.96;
    f.gira = 0;
    f.rot = 0;
    f.fundo = false;
    f.atraso = 0;
    f.tipo = 'risco';
    Object.assign(f, o);
  }
  const corte = (n) => Math.max(1, Math.round(n * (qualidade === 2 ? 1 : qualidade === 1 ? 0.65 : 0.4) * (menosMovimento ? 0.5 : 1)));

  /** @param {'fundo'|'tras'|'frente'} camada */
  function efeito(atraso, vida, camada, desenhar, passo) { efeitos.push({ t0: t + atraso, vida, camada, desenhar, passo }); }

  // ---------------------------------------------------------------- pecas do espetaculo
  /** a frente da varredura ilumina as casas em volta, por baixo dos blocos (fora do orcamento mais baixo) */
  function iluminar(ctx, img, x, y, L, a) {
    if (qualidade > 0) luzNaJanela(ctx, img, x, y, L.cs * LUZ_CASAS, LUZ_FORCA * a, janelaDaLuz(L));
  }
  /** Quais linhas (ou colunas) levam a luz: das vizinhas, uma sim, uma nao (a luz ja cobre a do lado). @param {number[]} ks */
  function comLuz(ks) {
    const s2 = new Set();
    for (const k of [...ks].sort((a, b) => a - b)) if (!s2.has(k - 1)) s2.add(k);
    return s2;
  }
  /** onda de choque eliptica */
  function onda(atraso, x, y, rx, ry, cor, vida, forca = 1, camada = /** @type {'frente'} */ ('frente')) {
    const img = anel(cor);
    efeito(atraso, vida, camada, (ctx, u) => {
      const k = 1 - (1 - u) * (1 - u);
      carimbar(ctx, img, x, y, rx * 2 * (0.15 + k * 0.95), ry * 2 * (0.15 + k * 0.95), forca * (1 - u) * (1 - u * 0.3));
    });
  }
  /** clarao curto (bola de luz) */
  function clarao(atraso, x, y, w, h, cor, vida, forca) {
    const img = luz(cor);
    const f = menosMovimento ? forca * 0.35 : forca;
    efeito(atraso, vida, 'frente', (ctx, u) => carimbar(ctx, img, x, y, w * (0.7 + u * 0.5), h * (0.7 + u * 0.5), f * (1 - u) * (1 - u)));
  }
  /** raios girando atras do tabuleiro */
  function leque(atraso, x, y, raio, cor, vida, forca, giro = 0.5) {
    const img = raios(cor);
    efeito(atraso, vida, 'fundo', (ctx, u) => {
      const a = Math.sin(Math.min(1, u * 3) * Math.PI / 2) * (1 - u);
      carimbar(ctx, img, x, y, raio * 2 * (0.7 + u * 0.5), raio * 2 * (0.7 + u * 0.5), forca * a, menosMovimento ? 0 : u * giro);
    });
  }
  /** aurora: faixa de luz atravessando o ceu atras do tabuleiro */
  function aurora(atraso, L, eixo, centro, larg, cor, vida, forca) {
    const img = eixo === 'h' ? feixeH(cor) : feixeV(cor);
    efeito(atraso, vida, 'fundo', (ctx, u) => {
      const a = forca * Math.sin(Math.min(1, u * 4) * Math.PI / 2) * (1 - u);
      const l = larg * (0.5 + u * 0.9);
      ctx.globalAlpha = Math.max(0, a);
      if (eixo === 'h') ctx.drawImage(img, 0, centro - l / 2, L.W, l);
      else ctx.drawImage(img, centro - l / 2, 0, l, L.H);
      ctx.globalAlpha = 1;
    });
  }
  /** moldura do tabuleiro acesa */
  function acender(atraso, L, cor, vida, forca) {
    const img = moldura(cor, L);
    efeito(atraso, vida, 'fundo', (ctx, u) => {
      ctx.globalAlpha = Math.max(0, forca * (1 - u) * Math.min(1, u * 8));
      ctx.drawImage(img, L.tab.x - L.cs, L.tab.y - L.cs, L.tab.w + L.cs * 2, L.tab.h + L.cs * 2);
      ctx.globalAlpha = 1;
    });
  }
  /** cometa que cruza o ceu atras do tabuleiro */
  function cometa(atraso, x0, y0, x1, y1, cor, vida, larg) {
    const img = risco(cor);
    const ang = Math.atan2(y1 - y0, x1 - x0);
    const comp = Math.hypot(x1 - x0, y1 - y0) * 0.4;
    efeito(atraso, vida, 'fundo', (ctx, u) => {
      const k = u * (2 - u);
      const x = x0 + (x1 - x0) * k;
      const y = y0 + (y1 - y0) * k;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.globalAlpha = Math.min(1, u * 6) * (1 - u);
      ctx.drawImage(img, -comp, -larg / 2, comp, larg);
      ctx.restore();
    });
  }
  /** coice do tabuleiro: um empurrao so, na direcao da jogada */
  function empurrar(x, y, zoom) {
    if (menosMovimento) return;
    coice = { t0: t, x, y, zoom };
  }
  function moverCeu(x, y, forca, vida = 0.9) {
    if (menosMovimento) return;
    Object.assign(ceu, { t0: t, x, y, forca, vida });
  }

  /** Agenda a quebra de uma casa. */
  function quebrar(cel, atraso, L, hex, plano) {
    saindo.push({ i: cel.i, x: L.tab.x + (cel.i % L.n) * L.cs, y: L.tab.y + Math.floor(cel.i / L.n) * L.cs, s: L.cs, cor: cel.cor, hex, t0: t + atraso, feito: false, plano });
  }

  /** O bloco quebra: cacos com a cor e a textura dele, faiscas e um lampejo. */
  function estilhacar(b, A) {
    const { s: cs, plano: P } = b;
    const n = ORCAMENTO[qualidade].porBloco;
    const lista = cacosDoBloco(b.hex, cs, A.dpr, (c, l) => A.pintarBloco(c, l, b.hex, b.cor), n);
    const e = cs / 45;
    for (const k of lista) {
      const px = b.x + k.cx * cs;
      const py = b.y + k.cy * cs;
      const v = P.vel(px, py, k.cx - 0.5, k.cy - 0.5);
      novoCaco({
        x: px, y: py, vx: v.x * e, vy: v.y * e, g: (P.g ?? 900) * e, arrasto: P.arrasto ?? 0.985, rot: 0, vr: (r() - 0.5) * (P.vr ?? 16),
        vida: (P.vida ?? 0.7) * (0.75 + r() * 0.5), img: k.img, lado: cs, ox: k.cx * cs, oy: k.cy * cs, vz: (P.vz ?? 0) * (0.5 + r()),
        chao: P.quica || P.paredes ? A.L.tab.y + A.L.tab.h - cs * 0.12 : Infinity,
        x0: P.paredes ? A.L.tab.x + cs * 0.1 : -Infinity, x1: P.paredes ? A.L.tab.x + A.L.tab.w - cs * 0.1 : Infinity,
      });
    }
    const cor = P.cor || b.hex;
    const img = risco(cor);
    for (let k = 0, m = corte(P.faiscas ?? 3); k < m; k++) {
      const v = P.vel(b.x + cs / 2, b.y + cs / 2, r() - 0.5, r() - 0.5);
      novaFaisca({
        x: b.x + cs * (0.25 + r() * 0.5), y: b.y + cs * (0.25 + r() * 0.5), vx: v.x * e * (1.1 + r()), vy: v.y * e * (1.1 + r()),
        g: (P.g ?? 900) * 0.35 * e, arrasto: 0.955, vida: 0.35 + r() * 0.3, img, tam: cs * (0.1 + r() * 0.1), tipo: 'risco',
      });
    }
    // o lampejo da casa
    novaFaisca({ x: b.x + cs / 2, y: b.y + cs / 2, vx: 0, vy: 0, arrasto: 1, vida: 0.2, img: nevoa(cor), tam: cs * (1.5 + (P.lampejo ?? 0)), tipo: 'luz' });
  }

  // ---------------------------------------------------------------- as tres direcoes
  /** HORIZONTAL: cometa de vento, da esquerda para a direita. */
  function horizontal(c, A) {
    const { L, cels, grupos } = A;
    const d = c.degrau;
    const cor = corDaJogada(c);
    // varias unidades juntas dividem a luz (a cor da jogada nao pode virar branco)
    const luzU = 1 / (1 + 0.3 * (c.total - 1));
    const linhas = grupos.filter((g) => g.tipo === 'linha').map((g) => g.k).sort((a, b) => a - b);
    const cs = L.cs;
    const dur = PASSO_H * (L.n + 0.6);
    const acesas = comLuz(linhas);
    linhas.forEach((k, j) => {
      const y = L.tab.y + (k + 0.5) * cs;
      const at = j * ESCADA;
      const fx = feixeH(cor);
      const cab = clarao4(cor);
      const bola = luz(cor);
      // a fita que fica: acende atras do cometa e fecha na altura
      efeito(at, dur + 0.34, 'tras', (ctx, u) => {
        const tt = u * (dur + 0.34);
        const w = Math.min(1, tt / dur) * L.tab.w;
        const ap = Math.max(0, (tt - dur * 0.5) / (0.34 + dur * 0.5));
        const alt = cs * (0.95 + d * 0.1) * (1 - ap * ap);
        ctx.globalAlpha = 0.85 * luzU * luzU * (1 - ap);
        ctx.drawImage(fx, L.tab.x, y - alt / 2, w, alt);
        ctx.globalAlpha = 1;
        if (acesas.has(k)) iluminar(ctx, bola, L.tab.x + w, y, L, luzU * (1 - ap));
      });
      let emitidas = 0;
      const img = risco(cor);
      efeito(at, dur, 'frente', (ctx, u) => {
        const x = L.tab.x - cs * 0.3 + (L.tab.w + cs * 0.6) * u;
        const a = u > 0.85 ? (1 - u) / 0.15 : 1;
        // rastro, frente vertical e cabeca
        ctx.globalAlpha = 0.95 * a * luzU;
        ctx.drawImage(img, x - cs * (2.2 + d * 0.5), y - cs * 0.24, cs * (2.2 + d * 0.5), cs * 0.48);
        carimbar(ctx, bola, x, y, cs * (0.9 + d * 0.12), cs * (1.5 + d * 0.28), 0.8 * luzU * a);
        carimbar(ctx, cab, x, y, cs * (1.8 + d * 0.2), cs * (1.8 + d * 0.2), a * (0.1 + 0.9 * luzU));
      }, (u) => {
        const quer = Math.floor(u * corte(7 + d * 3));
        while (emitidas < quer) {
          emitidas++;
          const x = L.tab.x + L.tab.w * u;
          novaFaisca({ x, y: y + (r() - 0.5) * cs * 0.6, vx: -(60 + r() * 160) * cs / 45, vy: (r() - 0.5) * 120 * cs / 45, arrasto: 0.95, vida: 0.4 + r() * 0.35, img: risco(cor), tam: cs * 0.12, tipo: 'risco' });
        }
      });
      // sai pela direita do tabuleiro
      const fimX = L.tab.x + L.tab.w;
      efeito(at + dur * 0.9, 0.3, 'fundo', (ctx, u) => carimbar(ctx, bola, fimX + cs * u * 2.4, y, cs * 2.4, cs * 0.7, 0.7 * (1 - u)));
    });
    const plano = {
      cor, faiscas: 2 + Math.min(2, d), g: 760, vida: 0.6 + d * 0.035, vr: 18, paredes: d <= 2, arrasto: 0.975, vz: d >= 4 ? 0.5 : 0, lampejo: d * 0.05,
      vel: (x, y, ox, oy) => ({ x: 110 + r() * 170 + ox * 110, y: (oy >= 0 ? 1 : -1) * (90 + r() * 150) * (0.85 + d * 0.16) - 60 }),
    };
    for (const q of cels) {
      const x = q.i % L.n;
      const j = Math.max(0, linhas.indexOf(Math.floor(q.i / L.n)));
      quebrar(q, 0.02 + x * PASSO_H + j * ESCADA, L, A.hexCor(q.cor), plano);
    }
    const meioY = L.tab.y + (linhas.reduce((a, k) => a + k + 0.5, 0) / linhas.length) * cs;
    const meioX = L.tab.x + L.tab.w / 2;
    empurrar((0.9 + d * 0.75) * cs / 45, 0, 0);
    moverCeu(1, 0, 0.2 + d * 0.2, 0.6 + d * 0.15);
    if (d >= 2) {
      // linhas de vento que atravessam o tabuleiro
      const img = risco(clarear(cor, 0.4));
      for (let k = 0, m = corte(d * 3); k < m; k++) {
        const y = meioY + (r() - 0.5) * cs * (1.6 + linhas.length);
        const at = r() * 0.22;
        const comp = cs * (1.4 + r() * 2);
        efeito(at, 0.36, 'frente', (ctx, u) => {
          ctx.globalAlpha = 0.5 * Math.sin(u * Math.PI);
          ctx.drawImage(img, L.tab.x - comp + (L.tab.w + comp) * u, y, comp, cs * 0.07);
          ctx.globalAlpha = 1;
        });
      }
      onda(dur * 0.45, meioX, meioY, L.tab.w * (0.5 + d * 0.06), cs * (0.7 + linhas.length * 0.5), cor, 0.5, 0.8);
    }
    if (d >= 3) {
      aurora(0.05, L, 'h', meioY, cs * (2.2 + d), cor, 0.9, 0.55);
      acender(0.08, L, cor, 0.8, 0.8);
      clarao(dur * 0.5, meioX, meioY, L.tab.w * 1.1, cs * (3 + d), cor, 0.32, 0.22);
    }
    if (d >= 4) supernova(c, A, meioX, meioY, cor, 'h');
  }

  /** VERTICAL: a coluna decola, de baixo para cima. */
  function vertical(c, A) {
    const { L, cels, grupos } = A;
    const d = c.degrau;
    const cor = corDaJogada(c);
    const luzU = 1 / (1 + 0.3 * (c.total - 1));
    const fogo = fogoDe(cor);
    const colunas = grupos.filter((g) => g.tipo === 'coluna').map((g) => g.k).sort((a, b) => a - b);
    const cs = L.cs;
    const dur = PASSO_V * (L.n + 0.6);
    const acesas = comLuz(colunas);
    const base = L.tab.y + L.tab.h;
    colunas.forEach((k, j) => {
      const x = L.tab.x + (k + 0.5) * cs;
      const at = j * ESCADA;
      const fx = feixeV(cor);
      const cab = clarao4(fogo);
      const bola = luz(fogo);
      const poeira = anel(cor);
      // o pilar: sobe atras do foguete, afina e some
      efeito(at, dur + 0.42, 'tras', (ctx, u) => {
        const tt = u * (dur + 0.42);
        const h = Math.min(1, tt / dur) * L.tab.h;
        const ap = Math.max(0, (tt - dur * 0.6) / (0.42 + dur * 0.4));
        const larg = cs * (1.0 + d * 0.1) * (1 - ap * ap);
        ctx.globalAlpha = 0.9 * luzU * luzU * (1 - ap);
        ctx.drawImage(fx, x - larg / 2, base - h, larg, h);
        ctx.globalAlpha = 1;
        if (acesas.has(k)) iluminar(ctx, bola, x, base - h, L, luzU * (1 - ap));
      });
      // poeira da decolagem, achatada no chao
      efeito(at, 0.5, 'frente', (ctx, u) => carimbar(ctx, poeira, x, base - cs * 0.1, cs * (0.8 + u * (2.2 + d * 0.4)), cs * (0.25 + u * 0.5), 0.8 * (1 - u)));
      let emitidas = 0;
      const img = risco(fogo);
      efeito(at, dur, 'frente', (ctx, u) => {
        const k2 = u * u * 0.35 + u * 0.65; // o foguete acelera
        const y = base + cs * 0.3 - (L.tab.h + cs * 0.9) * k2;
        const a = u > 0.88 ? (1 - u) / 0.12 : 1;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(-Math.PI / 2);
        ctx.globalAlpha = 0.95 * a * luzU;
        ctx.drawImage(img, -cs * (2.0 + d * 0.3), -cs * 0.28, cs * (2.0 + d * 0.3), cs * 0.56);
        ctx.restore();
        carimbar(ctx, bola, x, y, cs * (1.3 + d * 0.22), cs * (1.1 + d * 0.12), 0.85 * luzU * a);
        carimbar(ctx, cab, x, y, cs * (1.4 + d * 0.18), cs * (2.2 + d * 0.3), a * (0.1 + 0.9 * luzU));
      }, (u) => {
        const quer = Math.floor(u * corte(8 + d * 3));
        while (emitidas < quer) {
          emitidas++;
          const y = base - L.tab.h * u;
          // a chama cai para baixo, atras do foguete
          novaFaisca({ x: x + (r() - 0.5) * cs * 0.5, y, vx: (r() - 0.5) * 150 * cs / 45, vy: (90 + r() * 220) * cs / 45, g: 500 * cs / 45, arrasto: 0.95, vida: 0.4 + r() * 0.35, img: risco(fogo), tam: cs * 0.13, tipo: 'risco' });
        }
      });
      // o jato sai por cima do tabuleiro
      efeito(at + dur * 0.92, 0.34, 'fundo', (ctx, u) => carimbar(ctx, bola, x, L.tab.y - cs * u * 2.2, cs * 0.8, cs * 2.4, 0.75 * (1 - u)));
    });
    const plano = {
      cor: fogo, faiscas: 2 + Math.min(2, d), g: 1500, vida: 0.82 + d * 0.06, vr: 22, arrasto: 0.988, quica: true, paredes: d <= 2, vz: d >= 4 ? 0.4 : 0, lampejo: d * 0.05,
      vel: (x, y, ox) => ({ x: (r() - 0.5) * 120 + ox * 190, y: -(300 + r() * 240) * (0.85 + d * 0.1) }),
    };
    for (const q of cels) {
      const y = Math.floor(q.i / L.n);
      const j = Math.max(0, colunas.indexOf(q.i % L.n));
      quebrar(q, 0.02 + (L.n - 1 - y) * PASSO_V + j * ESCADA, L, A.hexCor(q.cor), plano);
    }
    const meioX = L.tab.x + (colunas.reduce((a, k) => a + k + 0.5, 0) / colunas.length) * cs;
    const meioY = L.tab.y + L.tab.h / 2;
    empurrar(0, -(1.1 + d * 0.85) * cs / 45, 0);
    moverCeu(0, 1, 0.22 + d * 0.22, 0.65 + d * 0.15);
    if (d >= 2) onda(dur * 0.4, meioX, meioY, cs * (0.7 + colunas.length * 0.5), L.tab.h * (0.5 + d * 0.06), cor, 0.55, 0.8);
    if (d >= 3) {
      aurora(0.05, L, 'v', meioX, cs * (2.2 + d), cor, 0.95, 0.55);
      acender(0.1, L, cor, 0.85, 0.8);
      clarao(0, meioX, base, cs * (4 + d * 1.5), cs * (2.4 + d * 0.6), fogo, 0.36, 0.3);
    }
    if (d >= 4) supernova(c, A, meioX, meioY, cor, 'v');
  }

  /** CRUZAMENTO: quatro feixes saem do encontro; espiral para fora. */
  function cruzamento(c, A) {
    const { L, cels, grupos } = A;
    const d = c.degrau;
    const cor = corDaJogada(c);
    const luzU = 1 / (1 + 0.35 * (c.total - 1));
    const cs = L.cs;
    const linhas = grupos.filter((g) => g.tipo === 'linha').map((g) => g.k);
    const colunas = grupos.filter((g) => g.tipo === 'coluna').map((g) => g.k);
    const media = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
    const mx = L.tab.x + (colunas.length ? media(colunas) + 0.5 : L.n / 2) * cs;
    const my = L.tab.y + (linhas.length ? media(linhas) + 0.5 : L.n / 2) * cs;
    const alcance = PASSO_X * L.n;
    const bola = luz(cor);
    /** feixe que cresce do encontro para as duas pontas */
    const feixe = (eixo, centro, origem, ini, tam, at, acesa) => {
      const img = eixo === 'h' ? feixeH(cor) : feixeV(cor);
      efeito(at, alcance + 0.4, 'tras', (ctx, u) => {
        const tt = u * (alcance + 0.4);
        const k = Math.min(1, tt / (alcance * 0.8));
        const ap = Math.max(0, (tt - alcance * 0.5) / (alcance * 0.5 + 0.4));
        const larg = cs * (1.0 + d * 0.1) * (1 - ap * ap);
        const a0 = origem - (origem - ini) * k;
        const a1 = origem + (ini + tam - origem) * k;
        ctx.globalAlpha = 1.1 * luzU * (1 - ap);
        if (eixo === 'h') ctx.drawImage(img, a0, centro - larg / 2, a1 - a0, larg);
        else ctx.drawImage(img, centro - larg / 2, a0, larg, a1 - a0);
        ctx.globalAlpha = 1;
        if (acesa) for (const p of [a0, a1]) iluminar(ctx, bola, eixo === 'h' ? p : centro, eixo === 'h' ? centro : p, L, luzU * (1 - ap));
      });
      efeito(at, alcance * 0.8, 'frente', (ctx, u) => {
        const a = u > 0.8 ? (1 - u) / 0.2 : 1;
        for (const p of [origem - (origem - ini) * u, origem + (ini + tam - origem) * u]) {
          if (eixo === 'h') carimbar(ctx, bola, p, centro, cs * 1.7, cs * 1.1, 1.1 * luzU * a);
          else carimbar(ctx, bola, centro, p, cs * 1.1, cs * 1.7, 1.1 * luzU * a);
        }
      });
    };
    const lAcesas = comLuz(linhas);
    const cAcesas = comLuz(colunas);
    linhas.forEach((k, j) => feixe('h', L.tab.y + (k + 0.5) * cs, mx, L.tab.x, L.tab.w, j * 0.04, lAcesas.has(k)));
    colunas.forEach((k, j) => feixe('v', L.tab.x + (k + 0.5) * cs, my, L.tab.y, L.tab.h, j * 0.04, cAcesas.has(k)));
    // a estrela do encontro gira e fecha
    const est = clarao4(cor);
    efeito(0, 0.75, 'frente', (ctx, u) => {
      const k = u < 0.2 ? u / 0.2 : 1;
      const tam = cs * (3.2 + d * 1.0) * k * (1 - Math.max(0, u - 0.2) * 0.75);
      const giro = menosMovimento ? 0 : u * u * 1.6;
      carimbar(ctx, est, mx, my, tam, tam, (1 - u * u) * 0.9, giro);
      carimbar(ctx, est, mx, my, tam * 0.62, tam * 0.62, (1 - u) * 0.6, giro + Math.PI / 4);
    });
    clarao(0, mx, my, cs * (2.6 + d * 0.4), cs * (2.6 + d * 0.4), cor, 0.28, 0.7 * luzU + 0.15);
    const plano = {
      cor, faiscas: 2 + Math.min(2, d), g: 380, vida: 0.6 + d * 0.045, vr: 24, arrasto: 0.968, paredes: d <= 2, vz: d >= 3 ? 0.7 : 0.25, lampejo: d * 0.05,
      vel: (x, y) => {
        const dx = x - mx;
        const dy = y - my;
        const m = Math.hypot(dx, dy) || 1;
        const v = 190 + r() * 180 + d * 22;
        // para fora e girando (espiral)
        return { x: (dx / m) * v - (dy / m) * 130 + (r() - 0.5) * 80, y: (dy / m) * v + (dx / m) * 130 + (r() - 0.5) * 80 - 60 };
      },
    };
    const dentroX = new Set(colunas);
    const dentroY = new Set(linhas);
    for (const q of cels) {
      const x = q.i % L.n;
      const y = Math.floor(q.i / L.n);
      let dist = 0;
      if (!(dentroX.has(x) && dentroY.has(y))) {
        const dx = Math.min(...colunas.map((k) => Math.abs(k - x)), L.n);
        const dy = Math.min(...linhas.map((k) => Math.abs(k - y)), L.n);
        dist = Math.max(dentroX.has(x) ? 0 : dx === L.n ? 0 : dx, dentroY.has(y) ? 0 : dy === L.n ? 0 : dy);
      }
      quebrar(q, 0.02 + dist * PASSO_X, L, A.hexCor(q.cor), plano);
    }
    empurrar(0, 0, 0.004 + d * 0.0022);
    moverCeu(0, 0, 0.2 + d * 0.2, 0.7 + d * 0.15);
    onda(0.03, mx, my, L.tab.w * (0.36 + d * 0.07), L.tab.w * (0.36 + d * 0.07), cor, 0.6, 0.9);
    if (d >= 3) {
      onda(0.16, mx, my, L.tab.w * 0.8, L.tab.w * 0.8, clarear(cor, 0.4), 0.7, 0.6);
      leque(0, mx, my, L.tab.w * 0.95, cor, 1.0, 0.7);
      acender(0.06, L, cor, 0.9, 0.85);
    }
    if (d >= 4) supernova(c, A, mx, my, cor, 'x');
  }

  /** Quatro ou mais: supernova atras do tabuleiro, segunda onda e cometas na direcao da jogada. */
  function supernova(c, A, x, y, cor, eixo) {
    const { L } = A;
    const cs = L.cs;
    const raio = Math.max(L.W, L.H) * 0.62;
    const nv = nevoa(cor);
    efeito(0.08, 1.15, 'fundo', (ctx, u) => {
      const a = Math.sin(Math.min(1, u * 3.2) * Math.PI / 2) * (1 - u);
      carimbar(ctx, nv, x, y, raio * (1.1 + u * 0.8), raio * (1.1 + u * 0.8), 0.85 * a);
    });
    leque(0.1, x, y, raio * 0.95, cor, 1.25, 0.8, eixo === 'x' ? 0.9 : 0.35);
    onda(0.2, x, y, L.tab.w * 0.85, L.tab.w * 0.85, clarear(cor, 0.5), 0.65, 0.6);
    if (qualidade > 0) onda(0.36, x, y, L.tab.w * 1.05, L.tab.w * 1.05, cor, 0.75, 0.5);
    clarao(0.14, x, y, L.tab.w * 0.9, L.tab.w * 0.9, cor, 0.34, 0.2);
    // cometas na direcao da jogada
    const n = corte(6);
    for (let k = 0; k < n; k++) {
      const at = 0.12 + (k / n) * 0.45;
      if (eixo === 'h') { const yy = L.H * (0.08 + r() * 0.84); cometa(at, -L.W * 0.2, yy, L.W * 1.2, yy + (r() - 0.5) * cs * 2, cor, 0.6, cs * 0.16); }
      else if (eixo === 'v') { const xx = L.W * (0.06 + r() * 0.88); cometa(at, xx, L.H * 1.15, xx + (r() - 0.5) * cs * 2, -L.H * 0.15, cor, 0.6, cs * 0.16); }
      else { const a = (k / n) * TAU + r(); cometa(at, x, y, x + Math.cos(a) * raio * 1.3, y + Math.sin(a) * raio * 1.3, cor, 0.7, cs * 0.16); }
    }
    // poeira de estrela que fica caindo, atras dos blocos que sobraram
    poeira(0.15, A, corte(20 + c.total * 3), [cor, '#ffffff', clarear(cor, 0.5)]);
  }

  /** Estrelinhas lentas pelo tabuleiro (so atras: nao cobrem as pecas). */
  function poeira(atraso, A, n, cores) {
    const { L } = A;
    const at0 = t + atraso;
    let feito = false;
    efeitos.push({
      t0: at0, vida: 0.1, camada: 'fundo', desenhar() {}, passo() {
        if (feito) return;
        feito = true;
        for (let k = 0; k < n; k++) {
          const a = r() * TAU;
          const v = (60 + r() * 260) * L.cs / 45;
          novaFaisca({
            x: L.tab.x + L.tab.w * r(), y: L.tab.y + L.tab.h * r(), vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, g: 60, arrasto: 0.955,
            vida: 0.8 + r() * 0.7, img: k % 3 ? luz(cores[k % cores.length]) : estrela5(cores[k % cores.length]), tam: L.cs * (0.22 + r() * 0.24), tipo: 'luz', gira: (r() - 0.5) * 6, fundo: true,
          });
        }
      },
    });
  }

  /** TABULEIRO LIMPO: ondulacao na grade, raios, tres ondas e chuva de estrelas. */
  function limpo(A, atraso) {
    const { L } = A;
    const cs = L.cs;
    const x = L.tab.x + L.tab.w / 2;
    const y = L.tab.y + L.tab.h / 2;
    const ouro = '#ffe066';
    const cores = A.cores.map((x) => casa(x));
    efeito(atraso, 1.3, 'tras', (ctx, u) => {
      const raio = u * L.n * 1.5;
      for (let i = 0; i < L.n * L.n; i++) {
        const gx = i % L.n;
        const gy = Math.floor(i / L.n);
        const dist = Math.hypot(gx - (L.n - 1) / 2, gy - (L.n - 1) / 2);
        const a = 1 - Math.abs(dist - raio) / 1.5;
        if (a <= 0) continue;
        ctx.globalAlpha = a * (1 - u * 0.6);
        ctx.drawImage(cores[(gx * 3 + gy * 5) % cores.length], L.tab.x + gx * cs, L.tab.y + gy * cs, cs, cs);
      }
      ctx.globalAlpha = 1;
    });
    const raio = Math.max(L.W, L.H) * 0.75;
    const nv = nevoa(ouro);
    efeito(atraso, 1.9, 'fundo', (ctx, u) => {
      const a = Math.sin(Math.min(1, u * 3) * Math.PI / 2) * (1 - u);
      carimbar(ctx, nv, x, y, raio * (1.2 + u), raio * (1.2 + u), 0.95 * a);
    });
    leque(atraso, x, y, raio * 1.05, ouro, 2.0, 0.9, 1.1);
    // camadas de tela cheia a mais so onde ha folga de preenchimento
    if (qualidade > 0) leque(atraso + 0.1, x, y, raio * 0.8, '#ff8ae2', 1.8, 0.6, -0.9);
    onda(atraso, x, y, L.tab.w * 0.7, L.tab.w * 0.7, '#ffffff', 0.7, 0.9);
    onda(atraso + 0.16, x, y, L.tab.w * 0.95, L.tab.w * 0.95, ouro, 0.85, 0.8);
    if (qualidade > 0) onda(atraso + 0.34, x, y, L.tab.w * 1.2, L.tab.w * 1.2, '#8fd0ff', 1.0, 0.7);
    clarao(atraso, x, y, L.tab.w * 1.3, L.tab.w * 1.3, '#fff2c2', 0.5, 0.55);
    acender(atraso, L, ouro, 2.0, 1);
    for (let k = 0, n = corte(9); k < n; k++) {
      const a = (k / n) * TAU + 0.3;
      cometa(atraso + 0.1 + k * 0.05, x, y, x + Math.cos(a) * raio * 1.3, y + Math.sin(a) * raio * 1.3, k % 2 ? ouro : '#ff8ae2', 0.8, cs * 0.2);
    }
    poeira(atraso + 0.1, A, corte(60), [ouro, '#ffffff', '#8fd0ff', '#ff8ae2']);
    // o tabuleiro esta vazio: a chuva de estrelas pode vir na frente
    for (let k = 0, n = corte(54); k < n; k++) {
      const a = (k / n) * TAU + r() * 0.3;
      const v = (190 + r() * 300) * cs / 45;
      const cr = [ouro, '#8fd0ff', '#ff8ae2', '#7dffd6'][k % 4];
      novaFaisca({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, g: 260 * cs / 45, arrasto: 0.965, vida: 0.9 + r() * 0.6,
        img: k % 2 ? estrela5(cr) : luz(cr), tam: cs * (0.26 + r() * 0.26), tipo: 'luz', gira: (r() - 0.5) * 9, atraso: atraso + r() * 0.12,
      });
    }
    moverCeu(0, 0, 1.1, 1.8);
  }

  /** A estrela coletada voa ate o indicador do x2. */
  function voarEstrela(x0, y0, x1, y1, cs) {
    const img = estrela5('#ffd23f');
    const br = luz('#ffd23f');
    let emitidas = 0;
    const pos = (u) => {
      const k = u * u * (3 - 2 * u);
      return { x: x0 + (x1 - x0) * k, y: y0 + (y1 - y0) * k - Math.sin(k * Math.PI) * cs * 1.6 };
    };
    efeito(0.12, 0.62, 'frente', (ctx, u) => {
      const p = pos(u);
      carimbar(ctx, br, p.x, p.y, cs * 1.6, cs * 1.6, 0.9);
      carimbar(ctx, img, p.x, p.y, cs * (0.8 - u * 0.2), cs * (0.8 - u * 0.2), 1, menosMovimento ? 0 : u * 5);
    }, (u) => {
      const quer = Math.floor(u * corte(14));
      while (emitidas < quer) {
        emitidas++;
        const p = pos(u);
        novaFaisca({ x: p.x, y: p.y, vx: (r() - 0.5) * 60, vy: (r() - 0.5) * 60 + 20, g: 80, vida: 0.5 + r() * 0.3, img: br, tam: cs * (0.16 + r() * 0.16), tipo: 'luz' });
      }
    });
  }

  /**
   * O espetaculo da jogada.
   * @param {{ c: import('../jogo/jogada.js').Classe, cels: { i: number, cor: number }[], grupos: any[], coletadas: number[],
   *   cores: string[], L: import('./layout.js').Layout, dpr: number, hexCor: (cor: number) => string, pintarBloco: (c: any, l: number, hex: string, cor: number) => void }} A
   */
  function jogada(A) {
    const { c, L } = A;
    atual = A;
    if (c.eixo === 'h') horizontal(c, A);
    else if (c.eixo === 'v') vertical(c, A);
    else cruzamento(c, A);
    for (const i of A.coletadas) {
      const x = L.tab.x + ((i % L.n) + 0.5) * L.cs;
      const y = L.tab.y + (Math.floor(i / L.n) + 0.5) * L.cs;
      onda(0, x, y, L.cs * 1.3, L.cs * 1.3, '#ffe066', 0.5, 0.9);
      voarEstrela(x, y, L.orbe.x + L.orbe.w / 2, L.orbe.y + L.orbe.h / 2, L.cs);
    }
    if (c.limpo) limpo(A, 0.4);
  }

  /** O premio do video: as casas somem do centro para fora, sem placar. */
  function reviveu(A) {
    atual = A;
    const { L, cels } = A;
    const mx = L.tab.x + L.tab.w / 2;
    const my = L.tab.y + L.tab.h / 2;
    const plano = { cor: '#8fd0ff', faiscas: 2, g: 500, vida: 0.8, vr: 18, vel: (x, y) => ({ x: (x - mx) * 1.2 + (r() - 0.5) * 120, y: (y - my) * 1.2 - 90 + (r() - 0.5) * 120 }) };
    for (const q of cels) quebrar(q, 0.1 + Math.hypot((q.i % L.n) - 3.5, Math.floor(q.i / L.n) - 3.5) * 0.05, L, A.hexCor(q.cor), plano);
    onda(0.1, mx, my, L.tab.w * 0.8, L.tab.w * 0.8, '#8fd0ff', 0.8, 0.8);
    leque(0.1, mx, my, L.tab.w, '#8fd0ff', 1.1, 0.6);
  }

  /**
   * A reacao do ceu ao combo (tudo atras do tabuleiro): pulso do letreiro, moldura na cor e, nos niveis altos,
   * cometas e raios.
   * @param {number} nivel 1..7 @param {string} cor @param {{ x: number, y: number }} de @param {import('./layout.js').Layout} L @param {number} atraso
   */
  function combo(nivel, cor, de, L, atraso) {
    const cs = L.cs;
    onda(atraso, de.x, de.y, L.tab.w * (0.28 + nivel * 0.05), L.tab.w * (0.28 + nivel * 0.05), cor, 0.7, 0.45 + nivel * 0.06, /** @type {any} */ ('fundo'));
    acender(atraso, L, cor, 0.7 + nivel * 0.12, 0.45 + nivel * 0.07);
    const n = corte(6 + nivel * 4);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU + r() * 0.4;
      const v = (90 + r() * 120 + nivel * 18) * cs / 45;
      novaFaisca({
        x: de.x, y: de.y, vx: Math.cos(a) * v * 1.5, vy: Math.sin(a) * v, g: 40, arrasto: 0.955, vida: 0.55 + r() * 0.4 + nivel * 0.04,
        img: nivel >= 3 && k % 3 === 0 ? estrela5(cor) : luz(cor), tam: cs * (0.18 + r() * 0.14 + nivel * 0.012), tipo: 'luz', gira: (r() - 0.5) * 8, fundo: true, atraso,
      });
    }
    if (nivel >= 2) moverCeu(0, 0, 0.12 + nivel * 0.08, 0.9);
    if (nivel >= 3) {
      for (let k = 0, m = corte(nivel - 1); k < m; k++) {
        const y0 = L.H * r() * 0.6;
        const lado = k % 2 ? 1 : -1;
        cometa(atraso + k * 0.09, lado > 0 ? -60 : L.W + 60, y0, lado > 0 ? L.W + 60 : -60, y0 + L.H * (0.1 + r() * 0.25), cor, 0.75, cs * (0.1 + nivel * 0.012));
      }
    }
    if (nivel >= 5) leque(atraso, de.x, de.y, Math.max(L.W, L.H) * (0.35 + nivel * 0.04), cor, 1.1, 0.3 + nivel * 0.05, 0.6);
    if (nivel >= 6) aurora(atraso, L, 'h', de.y, cs * (2 + nivel * 0.5), cor, 1.1, 0.5);
  }

  /** @type {any} */
  let atual = null;

  // ---------------------------------------------------------------- passo
  /** @param {number} dt */
  function atualizar(dt) {
    t += dt;
    if (!efeitos.length) luzes.pintarUma();
    for (const b of saindo) {
      if (!b.feito && t >= b.t0) {
        b.feito = true;
        if (atual) estilhacar(b, atual);
      }
    }
    if (saindo.length && saindo.every((b) => b.feito)) saindo = [];
    for (const e of efeitos) if (e.passo && t >= e.t0) e.passo(Math.min(1, (t - e.t0) / e.vida));
    if (efeitos.length) efeitos = efeitos.filter((e) => t < e.t0 + e.vida);
    for (const c of cacos) {
      if (!c || !c.vivo) continue;
      c.t += dt;
      if (c.t >= c.vida) { c.vivo = false; vivosCacos--; continue; }
      c.vy += c.g * dt;
      const k = Math.pow(c.arrasto, dt * 60);
      c.vx *= k;
      c.vy *= k;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.rot += c.vr * dt;
      // bate na moldura do tabuleiro (a janela da nave) e volta
      if ((c.x < c.x0 && c.vx < 0) || (c.x > c.x1 && c.vx > 0)) {
        c.x = c.x < c.x0 ? c.x0 : c.x1;
        c.vx *= -0.45;
        c.vr *= -0.6;
      }
      if (c.y > c.chao && c.vy > 0) {
        // quica no chao do tabuleiro: perde energia e gira ao contrario
        c.y = c.chao;
        c.vy *= -0.42;
        c.vx *= 0.7;
        c.vr *= -0.5;
      }
    }
    for (const f of faiscas) {
      if (!f || !f.vivo) continue;
      if (f.atraso > 0) { f.atraso -= dt; continue; }
      f.t += dt;
      if (f.t >= f.vida) { f.vivo = false; f.atraso = 0; vivasFaiscas--; continue; }
      f.vy += f.g * dt;
      const k = Math.pow(f.arrasto, dt * 60);
      f.vx *= k;
      f.vy *= k;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.rot += f.gira * dt;
    }
  }

  // ---------------------------------------------------------------- desenho
  /** @param {CanvasRenderingContext2D} ctx @param {'fundo'|'tras'|'frente'} camada */
  function desenharEfeitos(ctx, camada) {
    let algum = false;
    for (const e of efeitos) {
      if (e.camada !== camada || t < e.t0) continue;
      if (!algum) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; algum = true; }
      e.desenhar(ctx, Math.min(1, (t - e.t0) / e.vida));
    }
    if (algum) ctx.restore();
  }

  /** @param {CanvasRenderingContext2D} ctx @param {boolean} fundo so as de tras do tabuleiro (ou so as da frente) */
  function desenharFaiscas(ctx, fundo) {
    if (!vivasFaiscas) return;
    const b = ctx.getTransform();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const f of faiscas) {
      if (!f || !f.vivo || f.fundo !== fundo || f.atraso > 0) continue;
      const u = f.t / f.vida;
      ctx.globalAlpha = u < 0.55 ? 1 : (1 - u) / 0.45;
      if (f.tipo === 'risco') {
        const v = Math.hypot(f.vx, f.vy);
        const comp = Math.max(f.tam * 1.6, Math.min(f.tam * 8, v * 0.07));
        const co = v > 1 ? f.vx / v : 1;
        const se = v > 1 ? f.vy / v : 0;
        ctx.setTransform(b.a * co, b.d * se, -b.a * se, b.d * co, b.e + f.x * b.a, b.f + f.y * b.d);
        ctx.drawImage(f.img, -comp, -f.tam / 2, comp, f.tam);
      } else {
        const tam = f.tam * (1 - u * 0.35);
        const co = Math.cos(f.rot);
        const se = Math.sin(f.rot);
        ctx.setTransform(b.a * co, b.d * se, -b.a * se, b.d * co, b.e + f.x * b.a, b.f + f.y * b.d);
        ctx.drawImage(f.img, -tam / 2, -tam / 2, tam, tam);
      }
    }
    ctx.restore();
    ctx.setTransform(b);
  }

  /** @param {CanvasRenderingContext2D} ctx */
  function desenharCacos(ctx) {
    if (!vivosCacos) return;
    const b = ctx.getTransform();
    for (const c of cacos) {
      if (!c || !c.vivo) continue;
      const u = c.t / c.vida;
      ctx.globalAlpha = u < 0.6 ? 1 : (1 - u) / 0.4;
      // vz: o caco vem para perto da camera
      const e = (1 - u * 0.3) * (1 + c.vz * c.t * 1.6);
      const co = Math.cos(c.rot) * e;
      const se = Math.sin(c.rot) * e;
      ctx.setTransform(b.a * co, b.d * se, -b.a * se, b.d * co, b.e + c.x * b.a, b.f + c.y * b.d);
      ctx.drawImage(c.img, -c.ox, -c.oy, c.lado, c.lado);
    }
    ctx.globalAlpha = 1;
    ctx.setTransform(b);
  }

  /**
   * Blocos que ainda nao quebraram: incham um pouco quando a frente chega.
   * @param {CanvasRenderingContext2D} ctx @param {(x: number, y: number, s: number, cor: number) => void} bloco @param {Int8Array} ocupado cores do tabuleiro (casa ja ocupada de novo nao desenha)
   */
  function desenharSaindo(ctx, bloco, ocupado) {
    for (const b of saindo) {
      if (b.feito || ocupado[b.i]) continue;
      const falta = b.t0 - t;
      if (falta >= 0.07) { bloco(b.x, b.y, b.s, b.cor); continue; }
      // escala pelo contexto: pedir o bloco noutro tamanho pintaria um sprite novo por quadro
      const u = 1 - Math.max(0, falta) / 0.07;
      const k = 1 + u * 0.1;
      ctx.save();
      ctx.translate(b.x + b.s / 2, b.y + b.s / 2);
      ctx.scale(k, k);
      bloco(-b.s / 2, -b.s / 2, b.s, b.cor);
      ctx.globalAlpha = u * (menosMovimento ? 0.2 : 0.45);
      ctx.fillStyle = '#ffffff';
      arredondado(ctx, -b.s * 0.43, -b.s * 0.43, b.s * 0.86, b.s * 0.86, b.s * 0.22);
      ctx.fill();
      ctx.restore();
    }
  }

  return {
    jogada, reviveu, combo, atualizar, desenharSaindo,
    /** pinta os sprites do espetaculo com antecedencia @param {string[]} niveis cores do letreiro */
    aquecer(niveis) {
      luzes.aquecer({
        cores: [...CORES.h, ...CORES.v, ...CORES.x, '#ffd23f', '#ffe066', '#ffffff', '#7dffd6', '#fff2c2'], fogos: CORES.v.map(fogoDe),
        raios: [CORES.h[3], CORES.v[3], CORES.x[2], CORES.x[3], '#ffe066', ...niveis.slice(2)], niveis,
      });
    },
    /**
     * O que depende do tamanho da tela: os cacos de cada cor, as casas e as molduras acesas.
     * @param {import('./layout.js').Layout} L @param {string[]} cores @param {number} dpr @param {(c: any, l: number, hex: string, cor: number) => void} pintar
     */
    aquecerTela(L, cores, dpr, pintar) {
      const n = ORCAMENTO[qualidade].porBloco;
      for (const hex of cores) luzes.depois(() => { cacosDoBloco(hex, L.cs, dpr, (c, l) => pintar(c, l, hex, 1), n); casa(hex); });
      for (const cor of [CORES.h[2], CORES.h[3], CORES.v[2], CORES.v[3], CORES.x[2], CORES.x[3], '#ffe066']) luzes.depois(() => moldura(cor, L));
    },
    /** atras do tabuleiro: ceu, moldura, cometas @param {CanvasRenderingContext2D} ctx */
    desenharFundo(ctx) { desenharEfeitos(ctx, 'fundo'); desenharFaiscas(ctx, true); },
    /** sobre o tabuleiro, atras dos blocos @param {CanvasRenderingContext2D} ctx */
    desenharTras(ctx) { desenharEfeitos(ctx, 'tras'); },
    /** na frente dos blocos @param {CanvasRenderingContext2D} ctx */
    desenharFrente(ctx) { desenharCacos(ctx); desenharFaiscas(ctx, false); desenharEfeitos(ctx, 'frente'); },
    /** deslocamento e zoom do tabuleiro neste instante */
    coice() {
      const u = (t - coice.t0) / 0.24;
      if (u < 0 || u >= 1) return null;
      const k = Math.sin(u * Math.PI) * (1 - u);
      return { x: coice.x * k * 1.6, y: coice.y * k * 1.6, zoom: 1 + coice.zoom * k * 1.6 };
    },
    /** riscos do ceu: direcao e forca (0 = parado) */
    ceu() {
      const u = (t - ceu.t0) / ceu.vida;
      if (u < 0 || u >= 1) return null;
      return { x: ceu.x, y: ceu.y, forca: ceu.forca * Math.sin(Math.min(1, u * 5) * Math.PI / 2) * (1 - u) };
    },
    /** luz solta para os outros modulos (letreiro) */
    luz, estrela5, raios, clarao4,
    limpar() {
      cacos = [];
      faiscas = [];
      proxCaco = 0;
      proxFaisca = 0;
      vivosCacos = 0;
      vivasFaiscas = 0;
      saindo = [];
      efeitos = [];
      coice.t0 = -9;
      ceu.t0 = -9;
    },
    /** sprites presos ao tamanho da casa saem quando a tela muda */
    esquecerTamanho() { pedacos.clear(); luzes.esquecerTamanho(); },
    /** @param {number} q 0..2 */
    definirQualidade(q) { qualidade = Math.max(0, Math.min(2, q | 0)); proxCaco = 0; proxFaisca = 0; },
    get qualidade() { return qualidade; },
    /** @param {boolean} v */
    definirMenosMovimento(v) { menosMovimento = !!v; },
    get menosMovimento() { return menosMovimento; },
    /** cacos vivos (testes) */
    get cacosVivos() { return cacos.filter((c) => c && c.vivo); },
    /** blocos na fila da quebra: casa e instante relativo (testes) */
    get fila() { return saindo.filter((b) => !b.feito).map((b) => ({ i: b.i, em: b.t0 - t })); },
    /** particulas vivas (o laco mede a folga so com elas na tela) */
    get vivas() { return vivosCacos + vivasFaiscas; },
    get quantos() { return { cacos: vivosCacos, faiscas: vivasFaiscas, efeitos: efeitos.length, saindo: saindo.filter((b) => !b.feito).length }; },
  };
}
