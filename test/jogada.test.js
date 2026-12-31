// Classificacao da jogada (src/jogo/jogada.js): eixo, degrau, cruzamento, estrela, tabuleiro limpo e combo,
// sempre a partir de jogadas de verdade (colocar), e a regra de quando o combo acaba.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { colocar, criarPartida, restaurarPartida, reviver, serializarPartida } from '../src/jogo/partida.js';
import { IDS, NIVEL_MAX, classificar, nivelCombo, restaCombo, vibracao } from '../src/jogo/jogada.js';
import { MEC_JOGO, TOLERANCIA_SEQUENCIA } from '../src/jogo/regras.js';
import { CASOS, caso, montar } from '../demo/cenarios.js';

/** Joga um caso da demonstracao e devolve a partida, os eventos e a classe. */
function jogar(id, semente = 7) {
  const c = typeof id === 'string' ? caso(id) : id;
  const E = criarPartida({ mec: MEC_JOGO, semente: 11 });
  const j = montar(E, c, semente);
  const ev = colocar(E, j.slot, j.gx, j.gy);
  assert.ok(ev, 'a jogada do caso ' + c.id + ' vale');
  return { E, ev, c: classificar(ev), caso: c };
}

test('as 11 jogadas que limpam: linhas 1..4+, colunas 1..4+ e cruzamentos 2..4+', () => {
  const vistos = new Set();
  for (const x of CASOS) {
    const { c } = jogar(x);
    assert.equal(c.linhas, x.linhas, x.id + ' linhas');
    assert.equal(c.colunas, x.colunas, x.id + ' colunas');
    assert.equal(c.total, x.linhas + x.colunas, x.id + ' total');
    assert.equal(c.eixo, x.linhas && x.colunas ? 'x' : x.linhas ? 'h' : 'v', x.id + ' eixo');
    assert.equal(c.degrau, Math.min(4, x.linhas + x.colunas), x.id + ' degrau');
    vistos.add(c.id);
  }
  assert.deepEqual([...vistos].sort(), [...IDS].sort(), 'a demonstracao passa por todas');
});

test('o caso monta so o que promete, com qualquer semente', () => {
  for (const x of CASOS) for (let s = 1; s <= 25; s++) {
    const { c, E } = jogar(x, s);
    assert.equal(c.linhas, x.linhas, `${x.id} semente ${s}`);
    assert.equal(c.colunas, x.colunas, `${x.id} semente ${s}`);
    assert.equal(c.limpo, !!x.limpo, `${x.id} semente ${s} limpo`);
    assert.equal(E.fim, false, `${x.id} semente ${s} fim`);
  }
});

test('linha de 4 e de 5 caem no mesmo degrau (4 ou mais)', () => {
  assert.equal(jogar('h4').c.id, 'h4');
  assert.equal(jogar('h5').c.id, 'h4');
  assert.equal(jogar('v5').c.id, 'v4');
  assert.equal(jogar('x6').c.id, 'x4');
  assert.equal(jogar('x6').c.total, 6);
});

test('jogada que nao limpa nao tem classe', () => {
  const E = criarPartida({ mec: MEC_JOGO, semente: 3 });
  E.bandeja[0] = { id: 1, forma: 't', cels: [[0, 0]], cor: 1, bomba: -1, contador: 0 };
  const ev = colocar(E, 0, 0, 0);
  assert.equal(classificar(ev), null);
  assert.equal(classificar(null), null);
});

test('estrela: coletar conta estrelas; o x2 vale na limpeza seguinte', () => {
  const a = jogar('estrela');
  assert.equal(a.c.estrelas, 1);
  assert.equal(a.c.dobro, false);
  assert.equal(a.E.dobro, 3);
  const b = jogar('dobro');
  assert.equal(b.c.estrelas, 0);
  assert.equal(b.c.dobro, true);
  assert.equal(b.c.pontos, 20, 'uma linha (10) valendo x2');
});

test('tabuleiro limpo: marca limpo e traz o bonus', () => {
  const { c, E } = jogar('limpo');
  assert.equal(c.limpo, true);
  assert.equal(c.bonus, 300);
  assert.ok(E.t.cor.every((v) => v === 0));
  assert.equal(jogar('h1').c.limpo, false);
});

test('combo: e a sequencia que ja multiplicava os pontos (1.0.0 compativel)', () => {
  for (let n = 2; n <= 12; n++) {
    const x = { id: 'c', grupo: 'c', rotulo: '', linhas: 1, colunas: 0, combo: n };
    const { c, E } = jogar(x);
    assert.equal(c.combo, n);
    assert.equal(E.seq, n);
    assert.equal(c.pontos, 10 * n, 'os pontos nao mudaram: 10 x combo');
    assert.equal(c.nivel, nivelCombo(n));
  }
  assert.equal(jogar('h1').c.nivel, 0, 'a primeira limpeza nao e combo');
});

test('nivel da comemoracao sobe com o combo e nunca desce', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 25].map(nivelCombo), [0, 0, 1, 2, 3, 4, 5, 5, 6, 6, 7, 7]);
  for (let s = 0; s < 40; s++) assert.ok(nivelCombo(s + 1) >= nivelCombo(s) && nivelCombo(s) <= NIVEL_MAX);
});

test('seguida: so quando a jogada anterior tambem limpou', () => {
  assert.equal(jogar('combo3').c.seguida, true);
  const f = jogar('combo3-seca');
  assert.equal(f.c.combo, 3, 'com folga o combo segue');
  assert.equal(f.c.seguida, false);
});

test('o combo acaba depois de 3 jogadas seguidas sem limpar, e restaCombo conta as que faltam', () => {
  const { E } = jogar('combo4');
  assert.equal(restaCombo(E), TOLERANCIA_SEQUENCIA);
  // casas livres que nao fecham nada: usa a peca de 1 casa
  const por = () => { E.bandeja[2] = { id: 5, forma: 't', cels: [[0, 0]], cor: 1, bomba: -1, contador: 0 }; };
  const livre = () => { for (let i = 0; i < 64; i++) if (!E.t.cor[i]) return i; return -1; };
  const restos = [];
  let quebrou = null;
  for (let k = 0; k < TOLERANCIA_SEQUENCIA; k++) {
    por();
    // a limpeza do caso deixou a linha inteira vazia: nao da para fecha-la com 3 casas
    const i = 3 * 8 + k;
    assert.equal(E.t.cor[i], 0, 'casa livre ' + i + ' (' + livre() + ')');
    const ev = colocar(E, 2, i % 8, Math.floor(i / 8));
    assert.equal(classificar(ev), null);
    quebrou = ev.find((e) => e.tipo === 'quebrou') || null;
    restos.push(restaCombo(E));
  }
  assert.deepEqual(restos, [2, 1, 0]);
  assert.deepEqual(quebrou, { tipo: 'quebrou', seq: 4 });
  assert.equal(E.seq, 0);
});

test('reviver zera o combo e nao tem premio de jogada', () => {
  const { E } = jogar('combo5');
  E.fim = true;
  const ev = reviver(E);
  assert.equal(E.seq, 0);
  assert.equal(classificar(ev), null);
});

test('save da 1.0.0 continua valendo (nenhum campo novo obrigatorio)', () => {
  const E = criarPartida({ mec: MEC_JOGO, semente: 77 });
  const o = serializarPartida(E);
  // os campos que a 1.0.0 gravava
  assert.deepEqual(Object.keys(o).sort(), ['aviso', 'bandeja', 'bomba', 'coletadas', 'cor', 'desarmadas', 'dobro', 'estrela', 'explosoes', 'feitico',
    'feiticos', 'fim', 'jogadas', 'limpezas', 'mana', 'mec', 'melhorSeq', 'pecasGeradas', 'perfeitos', 'pontos', 'proximoId', 'puras', 'revividas',
    'semLimpar', 'semente', 'seq', 'sorteios', 'unidades', 'v'].sort());
  assert.ok(restaurarPartida(JSON.parse(JSON.stringify(o))));
});

test('vibracao: mais toques a cada degrau, curta no total', () => {
  const soma = (a) => a.reduce((x, y) => x + y, 0);
  let antes = 0;
  for (const id of ['h1', 'h2', 'h3', 'h4']) {
    const v = vibracao(jogar(id).c);
    assert.ok(v.length % 2 === 1, 'comeca e termina vibrando');
    assert.ok(soma(v) > antes);
    antes = soma(v);
  }
  for (const x of CASOS) assert.ok(soma(vibracao(jogar(x).c)) <= 420, x.id);
});
