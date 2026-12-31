// O premio sonoro (src/som/premio.js): cada jogada tem a sua frase, na mesma familia, e nenhuma vira catraca.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { colocar, criarPartida } from '../src/jogo/partida.js';
import { classificar } from '../src/jogo/jogada.js';
import { MEC_JOGO } from '../src/jogo/regras.js';
import { TOQUE_MIN, acordeCombo, grau, partitura, toques } from '../src/som/premio.js';
import { SONS } from '../src/som/galaxia.js';
import { hz } from '../src/som/receitas.js';
import { criarAudio } from '../src/core/audio.js';
import { CASOS, caso, montar } from '../demo/cenarios.js';

const classe = (id) => {
  const E = criarPartida({ mec: MEC_JOGO, semente: 11 });
  const j = montar(E, caso(id));
  return classificar(colocar(E, j.slot, j.gx, j.gy));
};
const frase = (id, giro = 0) => partitura(classe(id), giro);
/** notas com altura (o ar e so vento) */
const notas = (p) => p.filter((v) => v.m !== undefined);
const MI_MAIOR = new Set([4, 6, 8, 9, 11, 1, 3]);

/** Contexto falso que anota cada fonte (inicio, fim) e cada ganho. */
function contextoFalso() {
  const fontes = [];
  const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime(v, t, tau) { this.alvo = { v, t, tau }; }, cancelScheduledValues() {} });
  const no = () => ({ connect() {}, frequency: param(), gain: param(), Q: param(), pan: param(), delayTime: param(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(), type: '', buffer: null, loop: false });
  const fonte = () => {
    const f = { ini: 0, fim: 0 };
    return Object.assign(no(), { start(t) { f.ini = t; fontes.push(f); }, stop(t) { f.fim = t; } });
  };
  const ctx = {
    currentTime: 0, sampleRate: 8000, state: 'running', destination: {}, resume: () => Promise.resolve(), suspend: () => Promise.resolve(),
    createOscillator: fonte, createBufferSource: fonte, createGain: no, createBiquadFilter: no, createStereoPanner: no, createDynamicsCompressor: no,
    createConvolver: no, createDelay: no, createBuffer: (c, n) => ({ getChannelData: () => new Float32Array(n) }),
  };
  return { ctx, fontes };
}

test('nenhuma frase vira catraca: toques poucos e espacados, em todos os casos e giros', () => {
  for (const x of CASOS) for (let giro = 0; giro < 4; giro++) {
    const ts = toques(frase(x.id, giro));
    for (let i = 1; i < ts.length; i++) assert.ok(ts[i] - ts[i - 1] >= TOQUE_MIN - 1e-9, `${x.id}: toques a ${(ts[i] - ts[i - 1]).toFixed(3)} s`);
    assert.ok(ts.length <= 12, `${x.id}: ${ts.length} toques`);
    assert.ok(ts.length / (ts[ts.length - 1] + 0.2) <= 6.5, `${x.id}: toques por segundo`);
  }
});

test('degraus: cada linha (ou coluna) a mais acrescenta toque e camada', () => {
  for (const eixo of ['h', 'v']) {
    let antes = null;
    for (let d = 1; d <= 4; d++) {
      const p = frase(eixo + d);
      const agora = { toques: toques(p).length, vozes: p.length, camadas: new Set(p.map((v) => v.voz)).size };
      if (antes) {
        assert.ok(agora.toques > antes.toques, `${eixo}${d} toques`);
        assert.ok(agora.vozes > antes.vozes, `${eixo}${d} vozes`);
        assert.ok(agora.camadas >= antes.camadas, `${eixo}${d} camadas`);
      }
      antes = agora;
    }
  }
  assert.ok(frase('x4').length > frase('x3').length && frase('x3').length > frase('x2').length);
});

test('horizontal varre da esquerda para a direita, em vidro, subindo a escala', () => {
  for (const id of ['h1', 'h2', 'h3', 'h4']) {
    const v = frase(id).filter((o) => o.voz === 'vidro').sort((a, b) => a.t - b.t);
    assert.ok(v.length >= 2);
    for (let i = 1; i < v.length; i++) {
      assert.ok(v[i].pan > v[i - 1].pan, id + ' pan');
      assert.ok(v[i].m > v[i - 1].m, id + ' sobe');
    }
    assert.ok(v[0].pan <= -0.5 && v[v.length - 1].pan >= 0.5);
    assert.ok(!frase(id).some((o) => o.voz === 'tubo' || o.voz === 'gongo'), id + ' nao tem tubo');
  }
});

test('vertical: tubo no centro, grave e em oitavas', () => {
  for (const id of ['v1', 'v2', 'v3', 'v4']) {
    const p = frase(id);
    assert.ok(!p.some((o) => o.voz === 'vidro'), id + ' nao tem vidro');
    const t = p.filter((o) => o.voz === 'tubo');
    assert.ok(t.every((o) => o.pan === 0), id + ' centro');
    const ms = [...new Set(t.map((o) => o.m))].sort((a, b) => a - b);
    assert.ok(ms.some((m) => ms.includes(m + 12)), id + ' oitavas');
    assert.ok(ms[0] <= 54, id + ' comeca grave');
    assert.ok(p.some((o) => o.voz === 'sobe'), id + ' decola');
  }
});

test('cruzamento: vidro e tubo juntos e um gongo no encontro (o ultimo toque)', () => {
  for (const id of ['x2', 'x3', 'x4', 'x6']) {
    const p = frase(id);
    const g = p.filter((o) => o.voz === 'gongo');
    assert.equal(g.length, 1, id);
    assert.ok(p.some((o) => o.voz === 'vidro') && p.some((o) => o.voz === 'tubo'));
    assert.equal(Math.max(...toques(p)), Math.round(g[0].t * 1000) / 1000, id);
  }
});

test('mesma tonalidade (Mi maior) e agudos contidos em tudo', () => {
  for (const x of CASOS) for (const v of notas(frase(x.id))) {
    for (const m of [v.m, v.m2].filter((y) => y !== undefined)) {
      if (v.voz === 'corpo' || v.voz === 'sobe') continue; // peso, sem altura definida
      assert.ok(MI_MAIOR.has(((m % 12) + 12) % 12), `${x.id}: nota ${m} em ${v.voz}`);
      assert.ok(hz(m) <= 1700, `${x.id}: ${hz(m).toFixed(0)} Hz em ${v.voz}`);
    }
  }
});

test('todos os casos soam diferentes entre si', () => {
  const vistos = new Map();
  for (const x of CASOS) {
    const c = classe(x.id);
    const chave = JSON.stringify(frase(x.id).map((v) => [v.voz, v.t.toFixed(3), v.m, v.m2]));
    const outro = vistos.get(chave);
    // so o mesmo degrau ("4 ou mais") pode soar igual
    if (outro) assert.equal(outro.id, c.id, x.id);
    vistos.set(chave, c);
  }
  assert.ok(vistos.size >= CASOS.length - 4);
});

test('combo: o acorde sobe a cada passo e cada nivel tem o seu fecho', () => {
  let antes = -1;
  for (let n = 2; n <= 9; n++) {
    const s = acordeCombo(n).reduce((a, g) => a + grau(g), 0);
    assert.ok(s > antes, 'combo ' + n);
    antes = s;
  }
  assert.notDeepEqual(acordeCombo(10), acordeCombo(11), 'no topo o premio continua mexendo');
  for (let n = 9; n < 60; n++) for (const g of acordeCombo(n)) assert.ok(hz(grau(g)) <= 1700);
  // o fecho: os toques depois do acorde, relativos a ele
  const fechos = [2, 3, 4, 5, 6, 8, 10].map((n) => {
    const p = frase('combo' + n);
    const base = toques(frase('h1'));
    const ts = toques(p).filter((t) => t > base[base.length - 1]);
    return ts.map((t) => (t - ts[0]).toFixed(2)).join(' ') + '|' + p.length;
  });
  assert.equal(new Set(fechos).size, fechos.length, fechos.join('  '));
  // jogadas seguidas de verdade ganham a oitava no fecho
  assert.ok(frase('combo3').length > frase('combo3-seca').length);
});

test('tabuleiro limpo e o climax: a frase mais longa, com a cadencia e sem o acorde de combo por cima', () => {
  const l = frase('limpo');
  const maior = Math.max(...CASOS.filter((x) => !x.limpo).map((x) => Math.max(...toques(frase(x.id)))));
  assert.ok(Math.max(...toques(l)) > maior);
  const c = { ...classe('limpo'), combo: 4, nivel: 3 };
  assert.deepEqual(partitura(c), partitura({ ...c, combo: 1, nivel: 0 }), 'o climax substitui o combo');
});

test('estrela: coletar e o x2 acrescentam ouro; o x2 e o eco da propria jogada', () => {
  const ouro = (id) => frase(id).filter((v) => v.voz === 'ouro');
  assert.equal(ouro('h1').length, 0);
  assert.equal(ouro('estrela').length, 1);
  assert.ok(ouro('estrela')[0].m2 > ouro('estrela')[0].m, 'sobe deslizando');
  const eco = ouro('dobro');
  const mel = frase('h1').filter((v) => v.voz === 'vidro');
  assert.equal(eco.length, 2);
  eco.forEach((e, i) => assert.equal((e.m - mel[i].m) % 12, 0, 'a mesma nota, em outra oitava'));
});

test('a linha e a coluna simples alternam a melodia para nao cansar', () => {
  for (const id of ['h1', 'v1', 'x2', 'h2', 'v2']) {
    const vs = new Set([0, 1, 2].map((g) => JSON.stringify(notas(frase(id, g)).map((v) => v.m))));
    assert.equal(vs.size, 3, id);
  }
});

test('teto de vozes: poucas fontes ao mesmo tempo, mesmo na jogada mais cheia', () => {
  for (const x of CASOS) {
    const { ctx, fontes } = contextoFalso();
    const dur = SONS.jogada({ ctx, destino: {} }, 0, { classe: classe(x.id), giro: 0 });
    assert.ok(dur > 0.4 && dur < 6, `${x.id}: ${dur}`);
    let pico = 0;
    for (const f of fontes) pico = Math.max(pico, fontes.filter((g) => g.ini <= f.ini && g.fim > f.ini).length);
    assert.ok(pico <= 64, `${x.id}: ${pico} fontes juntas`);
    assert.ok(fontes.length <= 130, `${x.id}: ${fontes.length} fontes`);
  }
});

test('nenhum outro som do jogo empilha toques rapidos', () => {
  for (const [nome, r] of Object.entries(SONS)) {
    if (nome === 'jogada') continue;
    const { ctx, fontes } = contextoFalso();
    r({ ctx, destino: {} }, 0, { n: 5, giro: 2 });
    const ts = [...new Set(fontes.map((f) => Math.round(f.ini * 1000) / 1000))].sort((a, b) => a - b);
    // ate 25 ms e o mesmo toque; dali em diante, pelo menos 80 ms
    for (let i = 1; i < ts.length; i++) assert.ok(ts[i] - ts[i - 1] <= 0.025 || ts[i] - ts[i - 1] >= 0.08, `${nome}: ${ts.join(' ')}`);
    assert.ok(ts.length <= 6, `${nome}: ${ts.length} toques`);
  }
});

test('um premio por vez: o novo apaga a cauda do anterior e nunca e recusado', async () => {
  const { ctx } = contextoFalso();
  const ganhos = [];
  const criar = ctx.createGain;
  ctx.createGain = () => { const g = criar(); ganhos.push(g); return g; };
  class Contexto { constructor() { return ctx; } }
  const audio = criarAudio({ Contexto, janela: null });
  audio.iniciar();
  await audio.pronto();
  const p = { classe: classe('h1'), giro: 0 };
  const op = { chave: 'jogada', max: 8, grupo: 'premio' };
  const n0 = ganhos.length;
  assert.ok(audio.tocarReceita(SONS.jogada, p, op) > 0);
  const barramento = ganhos[n0];
  assert.equal(barramento.gain.alvo, undefined);
  for (let k = 0; k < 6; k++) assert.ok(audio.tocarReceita(SONS.jogada, p, op) > 0, 'premio ' + k);
  assert.equal(barramento.gain.alvo.v, 0, 'o primeiro se apaga');
});

test('o jogo toca o premio uma vez por jogada, com a classe e em grupo exclusivo', () => {
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.equal((main.match(/SONS\.jogada/g) || []).length, 1);
  assert.match(main, /grupo: 'premio'/);
  assert.ok(!/tocar\('(limpar|combo|perfeito|coletou)'/.test(main), 'sem os sons antigos por cima');
});
