// Explosoes, letreiro e layout da comemoracao (src/render): direcao, crescimento por degrau, orcamento,
// menos movimento e a regra de nao cobrir as casas nem a bandeja. Canvas falso: so anota o que foi pedido.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { colocar, criarPartida } from '../src/jogo/partida.js';
import { classificar } from '../src/jogo/jogada.js';
import { MEC_JOGO } from '../src/jogo/regras.js';
import { TEXTOS } from '../src/i18n/textos.js';
import { calcularLayout } from '../src/render/layout.js';
import { CASOS, caso, montar } from '../demo/cenarios.js';

/** Contexto 2D falso: anota os textos com a posicao na tela (translate e scale valem). */
function ctxFalso() {
  let m = { a: 1, d: 1, e: 0, f: 0 };
  const pilha = [];
  const textos = [];
  const alvo = {
    textos, globalAlpha: 1, font: '10px x', desenhos: 0,
    save() { pilha.push({ ...m }); }, restore() { m = pilha.pop() || m; },
    translate(x, y) { m.e += m.a * x; m.f += m.d * y; }, scale(x, y) { m.a *= x; m.d *= y; }, rotate() {},
    getTransform: () => ({ ...m, b: 0, c: 0 }),
    setTransform() {},
    measureText(t) { return { width: String(t).length * parseFloat(this.font.split(' ')[1]) * 0.6 }; },
    fillText(t, x, y) { const tam = parseFloat(this.font.split(' ')[1]) * m.d; textos.push({ t, x: m.a * x + m.e, y: m.d * y + m.f, tam, w: String(t).length * tam * 0.6, alinhado: this.textAlign }); },
    drawImage() { this.desenhos++; },
    createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }),
  };
  return new Proxy(alvo, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
}
globalThis.OffscreenCanvas = /** @type {any} */ (class { constructor(w, h) { this.width = w; this.height = h; } getContext() { return ctxFalso(); } });
const { CORES, ORCAMENTO, corDaJogada, criarExplosoes } = await import('../src/render/explosoes.js');
const { CORES_NIVEL, PULO_MAX, criarLetreiro } = await import('../src/render/letreiro.js');

const L = calcularLayout(390, 844, 8, { pausa: true });
const COR = ['#4da3ff', '#ff6ad5', '#ffcf5a', '#3ff0c8', '#a77bff', '#ff7b6a'];
function explodir(id, { q = 2, menos = false } = {}) {
  const E = criarPartida({ mec: MEC_JOGO, semente: 11 });
  const j = montar(E, caso(id));
  const ev = colocar(E, j.slot, j.gx, j.gy);
  const c = classificar(ev);
  const l = ev.find((e) => e.tipo === 'limpou');
  const ex = criarExplosoes();
  ex.definirQualidade(q);
  ex.definirMenosMovimento(menos);
  ex.jogada({ c, cels: l.cels, grupos: l.grupos, coletadas: ev.filter((e) => e.tipo === 'coletou').map((e) => e.i), cores: COR, L, dpr: 2, hexCor: (k) => COR[(k - 1) % 6], pintarBloco() {} });
  return { ex, c, l, E };
}
const andar = (ex, s, fn) => { for (let k = 0; k < Math.round(s * 60); k++) { ex.atualizar(1 / 60); if (fn) fn(); } };

test('a ordem da quebra conta a direcao: esquerda para a direita, de baixo para cima, do encontro para fora', () => {
  const ordem = (id) => explodir(id).ex.fila.sort((a, b) => a.em - b.em);
  for (const id of ['h1', 'h2', 'h3', 'h4']) {
    const { ex } = explodir(id);
    for (const p of ex.fila) for (const o of ex.fila) if (Math.floor(p.i / 8) === Math.floor(o.i / 8) && p.i < o.i) assert.ok(p.em < o.em, id);
  }
  for (const id of ['v1', 'v2', 'v3', 'v4']) {
    const { ex } = explodir(id);
    for (const p of ex.fila) for (const o of ex.fila) if (p.i % 8 === o.i % 8 && p.i > o.i) assert.ok(p.em < o.em, id);
  }
  const x = ordem('x2');
  assert.equal(x[0].i, 3 * 8 + 3, 'a primeira casa e o cruzamento');
  for (const p of x) assert.ok(Math.abs(p.em - 0.02 - 0.044 * Math.max(Math.abs((p.i % 8) - 3), Math.abs(Math.floor(p.i / 8) - 3))) < 1e-9);
});

test('os cacos tem fisica na direcao da jogada', () => {
  // velocidade media logo que nascem
  const media = (id, s) => {
    const { ex } = explodir(id);
    andar(ex, s);
    const cs = ex.cacosVivos.filter((c) => c.t < 0.12);
    assert.ok(cs.length >= 8, id + ' ' + cs.length);
    return { x: cs.reduce((a, c) => a + c.vx, 0) / cs.length, y: cs.reduce((a, c) => a + c.vy, 0) / cs.length, cs };
  };
  const h = media('h1', 0.2);
  assert.ok(h.x > 60 && Math.abs(h.y) < h.x, `horizontal ${h.x.toFixed(0)} ${h.y.toFixed(0)}`);
  const v = media('v1', 0.2);
  assert.ok(v.y < -120 && Math.abs(v.x) < 60, `vertical ${v.x.toFixed(0)} ${v.y.toFixed(0)}`);
  const x = media('x4', 0.2);
  const mx = L.tab.x + L.tab.w / 2;
  const my = L.tab.y + L.tab.h / 2;
  const fora = x.cs.filter((c) => (c.x - mx) * c.vx + (c.y - my) * c.vy > 0).length;
  assert.ok(fora / x.cs.length > 0.85, 'cruzamento: para fora');
});

test('os cacos de jogada pequena ficam dentro da moldura e quicam no chao', () => {
  for (const id of ['h1', 'h2', 'v1', 'v2', 'x2']) {
    const { ex } = explodir(id);
    let quicou = false;
    const antes = new Map();
    andar(ex, 1.4, () => {
      for (const c of ex.cacosVivos) {
        assert.ok(c.x >= L.tab.x - 1 && c.x <= L.tab.x + L.tab.w + 1, id + ' saiu pelos lados');
        assert.ok(c.y <= L.tab.y + L.tab.h, id + ' caiu na bandeja');
        if (antes.get(c) > 50 && c.vy < 0) quicou = true;
        antes.set(c, c.vy);
      }
    });
    if (id[0] === 'v') assert.ok(quicou, id + ' quica');
  }
});

test('cada degrau e maior que o anterior, em todas as direcoes', () => {
  for (const ids of [['h1', 'h2', 'h3', 'h4'], ['v1', 'v2', 'v3', 'v4'], ['x2', 'x3', 'x4']]) {
    let antes = { efeitos: 0, massa: 0 };
    for (const id of ids) {
      const { ex } = explodir(id);
      const efeitos = ex.quantos.efeitos;
      let massa = 0;
      andar(ex, 1.2, () => { massa = Math.max(massa, ex.quantos.cacos + ex.quantos.faiscas); });
      assert.ok(efeitos > antes.efeitos, `${id}: ${efeitos} efeitos (antes ${antes.efeitos})`);
      assert.ok(massa > antes.massa, `${id}: ${massa} particulas (antes ${antes.massa})`);
      antes = { efeitos, massa };
    }
  }
  assert.ok(explodir('limpo').ex.quantos.efeitos > explodir('h1').ex.quantos.efeitos + 10, 'tabuleiro limpo');
});

test('cores: cada eixo e cada degrau tem a sua; o x2 e ouro', () => {
  const vistas = new Set();
  for (const id of ['h1', 'h2', 'h3', 'h4', 'v1', 'v2', 'v3', 'v4', 'x2', 'x3', 'x4']) vistas.add(corDaJogada(explodir(id).c));
  assert.equal(vistas.size, 11);
  assert.equal(corDaJogada(explodir('dobro').c), '#ffd23f');
  for (const l of Object.values(CORES)) for (const c of l) assert.match(c, /^#[0-9a-f]{6}$/);
});

test('orcamento: nenhuma qualidade passa do teto, nem com jogadas em cima de jogadas, e tudo acaba', () => {
  for (const q of [0, 1, 2]) for (const x of CASOS) {
    const { ex, c, l } = explodir(x.id, { q });
    let vezes = 0;
    andar(ex, 5, () => {
      const n = ex.quantos;
      assert.ok(n.cacos <= ORCAMENTO[q].cacos, `${x.id} q${q}: ${n.cacos} cacos`);
      assert.ok(n.faiscas <= ORCAMENTO[q].faiscas, `${x.id} q${q}: ${n.faiscas} faiscas`);
      // a cada 0,25 s no comeco, outra explosao igual
      if (++vezes % 15 === 0 && vezes <= 75) ex.jogada({ c, cels: l.cels, grupos: l.grupos, coletadas: [], cores: COR, L, dpr: 2, hexCor: () => COR[0], pintarBloco() {} });
    });
    assert.deepEqual(ex.quantos, { cacos: 0, faiscas: 0, efeitos: 0, saindo: 0 }, `${x.id} q${q}`);
  }
});

test('a jogada mais cheia se resolve em menos de 2,6 s e as casas quebram em menos de 0,6 s', () => {
  for (const x of CASOS) {
    const { ex } = explodir(x.id);
    for (const p of ex.fila) assert.ok(p.em <= 0.6, x.id);
    andar(ex, 2.6);
    assert.equal(ex.quantos.efeitos + ex.quantos.cacos, 0, x.id);
  }
});

test('coice: um empurrao pequeno na direcao da jogada, sem tremor; menos movimento zera coice e ceu', () => {
  for (const id of ['h1', 'h4', 'v1', 'v4', 'x2', 'x4', 'limpo']) {
    const { ex, c } = explodir(id);
    let trocas = 0;
    let antes = 0;
    let maior = 0;
    andar(ex, 0.5, () => {
      const k = ex.coice();
      if (!k) return;
      const v = c.eixo === 'h' ? k.x : c.eixo === 'v' ? -k.y : k.zoom - 1;
      assert.ok(v >= 0, id + ' sempre para o mesmo lado');
      if (v < antes - 1e-9 && !trocas) trocas = 1;
      antes = v;
      maior = Math.max(maior, Math.abs(k.x), Math.abs(k.y));
    });
    assert.ok(maior <= 5, `${id}: coice de ${maior.toFixed(1)} px`);
  }
  for (const id of ['h4', 'v4', 'x4', 'limpo-x']) {
    const { ex } = explodir(id, { menos: true });
    andar(ex, 0.1, () => { assert.equal(ex.coice(), null); assert.equal(ex.ceu(), null); });
  }
  assert.ok(explodir('h4', { menos: true }).ex.quantos.efeitos < explodir('h4').ex.quantos.efeitos, 'menos movimento, menos coisa na tela');
});

test('o ceu reage na direcao da jogada', () => {
  const ceu = (id) => { const { ex } = explodir(id); andar(ex, 0.15); return ex.ceu(); };
  assert.deepEqual([ceu('h2').x, ceu('h2').y], [1, 0]);
  assert.deepEqual([ceu('v2').x, ceu('v2').y], [0, 1]);
  assert.deepEqual([ceu('x2').x, ceu('x2').y], [0, 0]);
  assert.ok(ceu('h4').forca > ceu('h1').forca);
});

test('desenhar nao lanca em nenhum caso e o bloco que ja foi ocupado de novo nao aparece', () => {
  for (const x of CASOS) {
    const { ex } = explodir(x.id);
    const ctx = ctxFalso();
    andar(ex, 1, () => { ex.desenharFundo(ctx); ex.desenharTras(ctx); ex.desenharFrente(ctx); });
    assert.ok(ctx.desenhos > 100, x.id);
  }
  const { ex } = explodir('h1');
  let blocos = 0;
  const ocupado = new Int8Array(64).fill(1);
  ex.desenharSaindo(ctxFalso(), () => { blocos++; }, ocupado);
  assert.equal(blocos, 0);
});

// ------------------------------------------------------------------ letreiro e layout
const TELAS = [[360, 640], [390, 844], [320, 568], [412, 915], [540, 960], [768, 1024], [600, 700], [640, 360], [844, 390], [932, 430], [1024, 768], [1280, 720], [1920, 1080], [700, 700]];
const cruza = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test('a faixa do letreiro nao toca as casas, a bandeja nem o botao de pausa, em nenhuma tela', () => {
  for (const [W, H] of TELAS) {
    const K = calcularLayout(W, H, 8, { pausa: true });
    const A = K.letreiro;
    // o pulo cresce ate PULO_MAX: para cima (faixa) ou do meio (coluna)
    const pulo = A.pilha ? { x: A.x, y: A.y - A.h * (PULO_MAX - 1) * 0.45, w: A.w, h: A.h * PULO_MAX } : { x: A.x - (A.w * (PULO_MAX - 1)) / 2, y: A.y + A.h - A.h * PULO_MAX, w: A.w * PULO_MAX, h: A.h * PULO_MAX };
    const casas = { x: K.tab.x - K.cs * 0.2, y: K.tab.y - K.cs * 0.2, w: K.tab.w + K.cs * 0.4, h: K.tab.h + K.cs * 0.4 };
    assert.ok(A.w >= 70 && A.h >= 22, `${W}x${H}: faixa ${A.w.toFixed(0)}x${A.h.toFixed(0)}`);
    assert.ok(!cruza(A, casas), `${W}x${H} casas`);
    if (!A.pilha) assert.ok(!cruza(pulo, { ...casas, y: K.tab.y - K.cs * 0.2 }), `${W}x${H} pulo`);
    for (const v of K.vagas) assert.ok(!cruza(pulo, v), `${W}x${H} bandeja`);
    assert.ok(!cruza(A, K.pausa), `${W}x${H} pausa`);
    // a casa continua do mesmo tamanho que na 1.0.0
    const retrato = H >= W * 1.12;
    const m = Math.max(10, Math.min(W, H) * 0.035);
    const antes = retrato
      ? Math.floor(Math.min(W - m * 2, H - Math.max(84, Math.min(150, H * 0.15)) - Math.max(96, Math.min(W * 0.4, H * 0.21)) - m * 3) / 8)
      : Math.floor(Math.min(H - m * 2, W * 0.56) / 8);
    assert.equal(K.cs, antes, `${W}x${H} casa`);
    assert.ok(K.vagas[2].y + K.vagas[2].h <= H + 1, `${W}x${H}: a bandeja cabe`);
  }
});

test('o letreiro escreve COMBO, o numero e a palavra do nivel, dentro da faixa, nos tres idiomas', () => {
  for (const lang of ['pt', 'en', 'es']) {
    const palavras = [1, 2, 3, 4, 5, 6, 7].map((n) => TEXTOS[lang]['combo' + n]);
    assert.equal(new Set(palavras).size, 7, lang);
    for (const [W, H] of TELAS) {
      const K = calcularLayout(W, H, 8, { pausa: true });
      for (const [seq, nv] of [[2, 1], [3, 2], [4, 3], [5, 4], [7, 5], [9, 6], [12, 7]]) {
        const placa = criarLetreiro(/** @type {any} */ (criarExplosoes()));
        placa.celebrar({ seq, nivel: nv, palavra: palavras[nv - 1], seguida: true, atraso: 0 });
        for (let k = 0; k < 30; k++) {
          placa.atualizar(1 / 60);
          const ctx = ctxFalso();
          placa.desenhar(ctx, K, { seq, resta: 3, nivel: nv, rotulo: TEXTOS[lang].combo, fonte: 'x', contorno: '#000' });
          const juntos = ctx.textos.map((t) => t.t).join('');
          assert.ok(juntos.includes(seq + 'x'), `${lang} ${W}x${H} ${seq}`);
          for (const t of ctx.textos) {
            const x0 = t.alinhado === 'left' ? t.x : t.x - t.w / 2;
            // nunca entra no tabuleiro
            if (K.letreiro.pilha) assert.ok(x0 + t.w <= K.tab.x + 2, `${lang} ${W}x${H} ${seq}: ${t.t} invade o tabuleiro`);
            else assert.ok(t.y + t.tam * 0.5 <= K.tab.y, `${lang} ${W}x${H} ${seq}: ${t.t} invade o tabuleiro`);
          }
          if (k === 25 && (K.letreiro.pilha || K.letreiro.h >= 36)) assert.ok(juntos.replace(/\s/g, '').includes(palavras[nv - 1].replace(/\s/g, '')), `${lang} ${W}x${H}: ${juntos}`);
        }
      }
    }
  }
});

test('o letreiro fica enquanto o combo vive, some quando ele acaba e nao existe sem combo', () => {
  const placa = criarLetreiro(/** @type {any} */ (criarExplosoes()));
  const K = calcularLayout(390, 844, 8, { pausa: true });
  const ver = (seq, resta) => { const ctx = ctxFalso(); placa.desenhar(ctx, K, { seq, resta, nivel: Math.min(7, Math.max(0, seq - 1)), rotulo: 'COMBO', fonte: 'x', contorno: '#000' }); return ctx.textos.map((t) => t.t); };
  assert.deepEqual(ver(0, 0), []);
  assert.deepEqual(ver(1, 3), []);
  placa.celebrar({ seq: 3, nivel: 2, palavra: 'Great!', seguida: true });
  placa.atualizar(5);
  assert.deepEqual(ver(3, 2), ['COMBO', '3x'], 'parado: sem a palavra');
  placa.quebrou(3);
  placa.atualizar(0.1);
  assert.deepEqual(ver(0, 0), ['COMBO 3x']);
  placa.atualizar(1);
  assert.deepEqual(ver(0, 0), []);
});

test('enquanto o acorde nao chega o letreiro mostra o numero anterior', () => {
  const placa = criarLetreiro(/** @type {any} */ (criarExplosoes()));
  const K = calcularLayout(390, 844, 8, { pausa: true });
  placa.celebrar({ seq: 4, nivel: 3, palavra: 'Amazing!', seguida: true, atraso: 0.3 });
  const num = () => { const ctx = ctxFalso(); placa.desenhar(ctx, K, { seq: 4, resta: 3, nivel: 3, rotulo: 'COMBO', fonte: 'x', contorno: '#000' }); return ctx.textos.map((t) => t.t).find((t) => /x$/.test(t)); };
  placa.atualizar(0.1);
  assert.equal(num(), '3x');
  placa.atualizar(0.3);
  assert.equal(num(), '4x');
});

test('as cores do letreiro sao uma por nivel', () => {
  assert.equal(CORES_NIVEL.length, 8);
  assert.equal(new Set(CORES_NIVEL.slice(1)).size, 7);
});
