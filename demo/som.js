// Demonstracao dos sons e das explosoes: http://127.0.0.1:5420/?demo=som (npm run servir) ou, no celular pela
// Wi-Fi, npm run lan. Cada botao monta o tabuleiro e faz UMA jogada de verdade (colocar -> processar): e o som,
// a explosao, o letreiro e a vibracao do jogo, sem atalho. Nada e gravado (o recorde fica como estava).
// So existe no servidor local (tools/servir.mjs injeta este script); nenhuma build de portal o leva.

import { CASOS, caso, montar } from './cenarios.js';

const $ = (tag, o = {}, ...filhos) => {
  const e = Object.assign(document.createElement(tag), o);
  e.append(...filhos);
  return e;
};
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
/** @type {any} */
let J = null;
for (let k = 0; k < 200 && !J; k++) {
  J = /** @type {any} */ (window).__jogo || null;
  if (!J) await espera(50);
}

// no celular o painel fica por cima da bandeja (o tabuleiro e o letreiro no tamanho de verdade); em tela larga, ao lado
const css = $('style');
css.textContent = `
  #demo { position: fixed; z-index: 15; background: rgba(8,10,34,.96); color: #fff; border: 2px solid #3a4190; font: 600 13px/1.25 system-ui, sans-serif; overflow: auto; padding: 10px; display: flex; flex-direction: column; gap: 8px; -webkit-overflow-scrolling: touch; touch-action: pan-y; }
  #demo h4 { margin: 4px 0 2px; font-size: 12px; color: #b9c6ff; text-transform: uppercase; letter-spacing: .05em; }
  #demo .g { display: flex; flex-wrap: wrap; gap: 5px; }
  #demo button { font: inherit; color: #fff; background: #1b2058; border: 1px solid #4a54b0; border-radius: 9px; padding: 8px 10px; min-height: 38px; cursor: pointer; }
  #demo button.on { background: #5b6cff; border-color: #cfd6ff; }
  #demo button.forte { background: #7a4a00; border-color: #ffcf5a; }
  #demo .estado { color: #ffd54a; min-height: 2.5em; font-size: 12px; }
  @media (min-aspect-ratio: 1/1) { #demo { right: 0; top: 0; bottom: 0; width: min(300px, 34vw); } #palco { right: min(300px, 34vw) !important; } }
  @media not all and (min-aspect-ratio: 1/1) { #demo { left: 0; right: 0; bottom: 0; height: 24vh; } }
`;
document.head.append(css);
const estado = $('div', { className: 'estado', textContent: 'Toque num caso. Cada botao faz uma jogada de verdade.' });
const painel = $('div', { id: 'demo' }, estado);
document.body.append(painel);

let semente = 7;
let vez = 0;
/** Monta o caso e faz a jogada (a peca voa da bandeja ate a casa). @param {string} id @param {number} [voo] ms */
async function fazer(id, voo = 320) {
  const minha = ++vez;
  J.audio.iniciar();
  const c = caso(id);
  const E = J.E;
  const j = montar(E, c, semente++);
  J.S.recorde = Math.max(J.S.recorde, 99999);
  J.refazer();
  const L = J.cena.L;
  const p = E.bandeja[j.slot];
  const w = Math.max(...p.cels.map((q) => q[0])) + 1;
  const h = Math.max(...p.cels.map((q) => q[1])) + 1;
  const de = J.cena.centroVaga(j.slot);
  const para = { x: L.tab.x + (j.gx + w / 2) * L.cs, y: L.tab.y + (j.gy + h / 2) * L.cs };
  if (voo) {
    const a = { slot: j.slot, peca: p, fx: de.x, fy: de.y, x: de.x, y: de.y, moveu: true, cresce: 0, alvo: null, previa: null, pid: -3 };
    J.S.arrasto = a;
    const t0 = performance.now();
    while (performance.now() - t0 < voo) {
      if (minha !== vez) return;
      const u = Math.min(1, (performance.now() - t0) / voo);
      const k = u * u * (3 - 2 * u);
      a.fx = de.x + (para.x - de.x) * k;
      a.fy = de.y + (para.y - de.y) * k;
      await new Promise(requestAnimationFrame);
    }
    if (minha !== vez) return;
    J.S.arrasto = null;
  }
  const classe = J.jogar(j.slot, j.gx, j.gy);
  if (classe) {
    estado.textContent = `${c.rotulo}: classe ${classe.id}${classe.dobro ? ', x2 da estrela' : ''}${classe.estrelas ? ', pegou estrela' : ''}${classe.limpo ? ', TABULEIRO LIMPO' : ''}`
      + `${classe.combo > 1 ? `, combo ${classe.combo}x (nivel ${classe.nivel}${classe.seguida ? ', seguida' : ', com folga'})` : ''} | +${classe.pontos}${classe.bonus ? ` +${classe.bonus}` : ''}`;
  }
}

/** Varios casos em fila. @param {string[]} ids @param {number} ms */
async function fila(ids, ms) {
  let minha;
  for (const id of ids) {
    const p = fazer(id);
    minha = vez;
    await p;
    if (minha !== vez) return;
    await espera(ms);
    if (minha !== vez) return;
  }
}

const GRUPOS = [['h', 'Horizontal (varre da esquerda para a direita)'], ['v', 'Vertical (decola, oitavas graves)'], ['x', 'Cruzamento'], ['e', 'Estrela cadente'], ['l', 'Tabuleiro limpo'], ['c', 'Combo: jogadas seguidas']];
for (const [g, titulo] of GRUPOS) {
  const caixa = $('div', { className: 'g' });
  for (const c of CASOS.filter((x) => x.grupo === g)) caixa.append($('button', { type: 'button', textContent: c.rotulo, onclick: () => fazer(c.id) }));
  if (g === 'h') caixa.append($('button', { type: 'button', className: 'forte', textContent: 'Escada 1-2-3-4', onclick: () => fila(['h1', 'h2', 'h3', 'h4'], 1900) }));
  if (g === 'v') caixa.append($('button', { type: 'button', className: 'forte', textContent: 'Escada 1-2-3-4', onclick: () => fila(['v1', 'v2', 'v3', 'v4'], 1900) }));
  if (g === 'x') caixa.append($('button', { type: 'button', className: 'forte', textContent: 'Escada 2-3-4', onclick: () => fila(['x2', 'x3', 'x4'], 2100) }));
  if (g === 'c') {
    caixa.append($('button', { type: 'button', className: 'forte', textContent: 'Subir 1x ate 12x', onclick: () => fila(['h1', 'combo2', 'combo3', 'combo4', 'combo5', 'combo6', 'combo7', 'combo8', 'combo9', 'combo10', 'combo12'], 1700) }));
    caixa.append($('button', {
      type: 'button', textContent: 'Quebrar o combo', onclick: () => {
        const E = J.E;
        for (let k = 0; k < 3; k++) {
          E.bandeja[2] = { id: 9100 + k, forma: 'demo', cels: [[0, 0]], cor: 2, bomba: -1, contador: 0 };
          for (let i = 0; i < 64; i++) {
            const linha = Math.floor(i / 8);
            const livres = Array.from({ length: 8 }, (_, x) => E.t.cor[linha * 8 + x]).filter((v) => !v).length;
            if (!E.t.cor[i] && livres > 3) { J.jogar(2, i % 8, linha); break; }
          }
        }
        estado.textContent = 'Tres jogadas sem limpar: o combo acabou.';
      },
    }));
  }
  painel.append($('h4', { textContent: titulo }), caixa);
}

// ajustes
const ajustes = $('div', { className: 'g' });
const chave = (rotulo, ligado, fn) => {
  const b = $('button', { type: 'button', textContent: rotulo });
  let on = ligado;
  b.classList.toggle('on', on);
  b.onclick = () => { on = !on; b.classList.toggle('on', on); fn(on); };
  return b;
};
ajustes.append(
  chave('Musica', J.audio.musicaLigada, (v) => { J.audio.iniciar(); J.audio.definirMusica(v); }),
  chave('Menos movimento', J.cena.ex.menosMovimento, (v) => J.cena.definirMenosMovimento(v)),
  $('button', { type: 'button', textContent: 'Linha 10 vezes seguidas', onclick: () => fila(Array(10).fill('h1'), 700) }),
);
for (const [q, nome] of [[0, 'Celular fraco'], [1, 'Celular'], [2, 'Computador']]) {
  const b = $('button', { type: 'button', textContent: nome, className: J.qualidade === q ? 'on q' : 'q' });
  b.onclick = () => { J.definirQualidade(q); for (const o of painel.querySelectorAll('.q')) o.classList.toggle('on', o === b); };
  ajustes.append(b);
}
painel.append($('h4', { textContent: 'Ajustes' }), ajustes);
/** para as provas (tools/provar-jogadas.mjs) */
/** @type {any} */ (window).__demo = { fazer, fila, caso, montar };
