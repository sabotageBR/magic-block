// Luz e sombra do tema do jogo (src/render/tema.js): os limites que mantem a grade legivel, e os modelos fora disso.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import tema from '../src/render/tema.js';
import { nuvemEm, nuvens } from '../src/render/ruido.js';
import { calcularLayout } from '../src/render/layout.js';
import { TEMAS } from '../modelos/temas/index.js';

/** Contexto falso que anota os degrades (raio e paradas); o resto nao faz nada. */
function ctxFalso() {
  const degrades = [];
  const alvo = { degrades, createRadialGradient: (x0, y0, r0, x1, y1, r1) => { const g = { r0, r1, paradas: [], addColorStop(p, c) { this.paradas.push([p, Number(c.match(/([\d.]+)\)$/)[1])]); } }; degrades.push(g); return g; } };
  return new Proxy(alvo, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
}

test('a luz da estrela no chao da casa vizinha fica abaixo de 0,26 (casa vazia nao parece cheia)', () => {
  const L = calcularLayout(390, 844, 8, { pausa: true });
  const ctx = ctxFalso();
  tema.iluminarEstrela(ctx, L, 3, 3, 1);
  const { r1, paradas } = ctx.degrades[0];
  // da borda da propria casa para fora
  const p = (L.cs * 0.5) / r1;
  const k = paradas.findIndex(([q]) => q >= p);
  const [p0, a0] = paradas[k - 1];
  const [p1, a1] = paradas[k];
  const a = a0 + ((a1 - a0) * (p - p0)) / (p1 - p0);
  assert.ok(a <= 0.26, a.toFixed(3));
  assert.ok(tema.luzEstrela.sobBloco <= 1);
});

test('a sombra da peca nao passa de 0,22 casa nem de 0,35 de forca', () => {
  const s = tema.sombra;
  assert.ok(Math.max(s.dx, s.dy) <= 0.22 && s.mao <= 0.35 && s.bandeja < s.mao);
});

test('a camada do tabuleiro cobre a moldura inteira em toda tela', () => {
  for (const [W, H] of [[320, 568], [390, 844], [844, 390], [1280, 720], [1920, 1080]]) {
    const L = calcularLayout(W, H, 8, { pausa: true });
    const r = tema.areaTabuleiro(L);
    const f = L.cs * 0.24 + 1.5;
    assert.ok(r.x <= L.tab.x - f && r.y <= L.tab.y - f && r.x + r.w >= L.tab.x + L.tab.w + f && r.y + r.h >= L.tab.y + L.tab.h + f, `${W}x${H}`);
  }
});

test('os modelos nao ganham luz, sombra nem camada recortada', () => {
  for (const t of TEMAS) assert.ok(!t.luzEstrela && !t.sombra && !t.areaTabuleiro, t.id);
});

test('nuvens: valores em 0..1, claro e escuro presentes', () => {
  const n = nuvens();
  let claro = 0;
  let escuro = 0;
  for (const v of n) { assert.ok(v >= 0 && v <= 1); if (v > 0.8) claro++; if (v < 0.2) escuro++; }
  assert.ok(claro > n.length * 0.05 && escuro > n.length * 0.05, `${claro} ${escuro}`);
  assert.equal(nuvemEm(0, 0), n[0]);
  assert.equal(nuvemEm(1, 1), n[n.length - 1]);
});
