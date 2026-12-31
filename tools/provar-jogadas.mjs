// Prova visual das jogadas: abre o jogo num Chrome headless (CDP), monta cada caso de demo/cenarios.js, faz a
// jogada de verdade e grava folhas de quadros (o relogio da cena anda passo a passo: sempre os mesmos
// quadros), capturas inteiras do auge de cada degrau e as medidas de desempenho com o processador freado.
// Uso: node tools/provar-jogadas.mjs [--pasta=docs/provas/1.1.0] [--so=folhas|telas|desempenho|toque] [--casos=h1,v2]
import { mkdirSync, writeFileSync } from 'node:fs';
import { loadavg } from 'node:os';
import { join } from 'node:path';
import { RAIZ, servir } from './servir.mjs';
import { abrirChrome, espera, portaLivre } from './cdp.mjs';

const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const PASTA = join(RAIZ, arg('pasta', '.tmp/jogadas'));
const SO = arg('so', '');
const CASOS = arg('casos', '');
mkdirSync(PASTA, { recursive: true });

const TELAS = {
  celular: { largura: 390, altura: 844, escala: 2, toque: true, tempos: [0.03, 0.1, 0.18, 0.27, 0.38, 0.52, 0.72, 1.0], esc: 0.46 },
  computador: { largura: 1280, altura: 720, escala: 1, toque: false, tempos: [0.04, 0.14, 0.24, 0.38, 0.55, 0.8], esc: 0.34 },
};
const FOLHAS = {
  horizontal: ['h1', 'h2', 'h3', 'h4'],
  vertical: ['v1', 'v2', 'v3', 'v4'],
  cruzamento: ['x2', 'x3', 'x4', 'x6'],
  'estrela-e-limpo': ['estrela', 'dobro', 'limpo', 'limpo-x'],
  'combo-baixo': ['combo2', 'combo3', 'combo4', 'combo5'],
  'combo-alto': ['combo6', 'combo8', 'combo10', 'combo12'],
};

const porta = await portaLivre();
const fechar = await servir(porta);
const falhas = [];
/** @param {any} T @param {string} [lang] @param {string} [extra] */
async function abrir(T, lang = 'en', extra = '') {
  const c = await abrirChrome({ largura: T.largura, altura: T.altura, escala: T.escala, toque: T.toque, porta: await portaLivre() });
  await c.ir(`http://127.0.0.1:${porta}/?demo=prova&semente=5&lang=${lang}${extra}`, 1200);
  for (let k = 0; k < 40 && !(await c.avaliar('!!(window.__jogo && window.__jogo.E)')); k++) await espera(100);
  await c.avaliar(`(async () => { window.__cen = await import('/demo/cenarios.js'); return true; })()`);
  return c;
}
/** Para o laco e deixa o relogio da cena na mao da prova. */
const congelar = (c) => c.avaliar('window.__jogo.laco.pausar(true)');
/** Monta o caso, deixa a cena assentar e faz a jogada. */
const jogar = (c, id, semente = 7) => c.avaliar(`(() => {
  const J = window.__jogo; const C = window.__cen;
  J.cena.reiniciar();
  const j = C.montar(J.E, C.caso('${id}'), ${semente});
  J.refazer();
  for (let k = 0; k < 40; k++) J.passo(1 / 60);
  J.desenhar();
  return J.jogar(j.slot, j.gx, j.gy);
})()`);
/** Captura da pagina em JPEG. */
const foto = async (c, nome) => {
  await espera(60);
  const r = await c.cmd('Page.captureScreenshot', { format: 'jpeg', quality: 86 });
  writeFileSync(join(PASTA, nome + '.jpg'), Buffer.from(r.result.data, 'base64'));
};
const avancar = (c, s) => c.avaliar(`(() => { for (let k = 0; k < ${Math.round(s * 60)}; k++) window.__jogo.passo(1 / 60); window.__jogo.desenhar(); return 1; })()`);

/** Folha: uma linha por caso, uma coluna por instante. */
async function folha(c, nome, ids, T) {
  const url = await c.avaliar(`(async () => {
    const J = window.__jogo; const C = window.__cen; const tela = document.getElementById('tela');
    const tempos = ${JSON.stringify(T.tempos)}; const esc = ${T.esc};
    const w = Math.round(tela.clientWidth * esc); const h = Math.round(tela.clientHeight * esc);
    const ids = ${JSON.stringify(ids)};
    const f = document.createElement('canvas'); f.width = w * tempos.length + 4 * (tempos.length - 1); f.height = (h + 22) * ids.length;
    const x = f.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, f.width, f.height); x.font = '600 14px system-ui'; x.textBaseline = 'middle';
    ids.forEach((id, l) => {
      J.cena.reiniciar();
      const j = C.montar(J.E, C.caso(id), 7);
      J.refazer();
      for (let k = 0; k < 40; k++) J.passo(1 / 60);
      J.desenhar();
      const cl = J.jogar(j.slot, j.gx, j.gy);
      let t = 0;
      x.fillStyle = '#ffd54a';
      x.fillText(C.caso(id).rotulo + '  [' + cl.id + (cl.combo > 1 ? ' combo ' + cl.combo + 'x' : '') + ']', 6, (h + 22) * l + 11);
      tempos.forEach((q, i) => {
        while (t < q - 1e-6) { J.passo(1 / 60); t += 1 / 60; }
        J.desenhar();
        x.drawImage(tela, i * (w + 4), (h + 22) * l + 22, w, h);
        x.fillStyle = '#9fb0ff'; x.fillText(q.toFixed(2) + ' s', i * (w + 4) + w - 52, (h + 22) * l + 11);
      });
    });
    return f.toDataURL('image/jpeg', 0.86);
  })()`);
  const arq = join(PASTA, `folha-${nome}.jpg`);
  writeFileSync(arq, Buffer.from(url.split(',')[1], 'base64'));
  process.stdout.write(`folha ${arq}\n`);
}

try {
  if (!SO || SO === 'folhas') {
    for (const [nome, T] of Object.entries(TELAS)) {
      const c = await abrir(T);
      await congelar(c);
      for (const [g, ids] of Object.entries(FOLHAS)) {
        const l = CASOS ? ids.filter((i) => CASOS.split(',').includes(i)) : ids;
        if (l.length) await folha(c, `${nome}-${g}`, l, T);
      }
      falhas.push(...c.erros.map((e) => `${nome}: ${e}`));
      await c.fechar();
    }
  }

  if (!SO || SO === 'telas') {
    // o auge de cada degrau em tela inteira, nas telas pedidas e nos tres idiomas
    const auge = { h1: 0.16, h2: 0.2, h3: 0.24, h4: 0.34, v1: 0.2, v2: 0.24, v3: 0.28, v4: 0.4, x2: 0.16, x3: 0.2, x4: 0.3, limpo: 0.75, combo4: 0.62, combo8: 0.66, combo12: 0.7 };
    const telas = [['640x360', 640, 360, 2, true, 'en'], ['844x390', 844, 390, 2, true, 'pt'], ['390x844', 390, 844, 2, true, 'es'], ['1280x720', 1280, 720, 1, false, 'en'], ['360x640', 360, 640, 2, true, 'pt']];
    for (const [nome, largura, altura, escala, toque, lang] of /** @type {any[]} */ (telas)) {
      const c = await abrir({ largura, altura, escala, toque }, lang);
      await congelar(c);
      for (const id of ['h4', 'v3', 'x4', 'limpo', 'combo4', 'combo8', 'combo12']) {
        if (CASOS && !CASOS.split(',').includes(id)) continue;
        await jogar(c, id);
        await avancar(c, auge[id]);
        await foto(c, `tela-${nome}-${lang}-${id}`);
      }
      // o letreiro parado (combo vivo com uma jogada seca) e o combo acabando
      await jogar(c, 'combo5');
      await avancar(c, 2.6);
      await foto(c, `tela-${nome}-${lang}-combo-parado`);
      process.stdout.write(`telas ${nome}\n`);
      falhas.push(...c.erros.map((e) => `${nome}: ${e}`));
      await c.fechar();
    }
  }

  if (!SO || SO === 'telas') {
    // menos movimento (prefers-reduced-motion) e o orcamento mais baixo, no auge do cruzamento de 4
    const c = await abrirChrome({ largura: 390, altura: 844, escala: 2, toque: true, porta: await portaLivre() });
    await c.cmd('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await c.ir(`http://127.0.0.1:${porta}/?demo=prova&semente=5&lang=en`, 1500);
    await c.avaliar(`(async () => { window.__cen = await import('/demo/cenarios.js'); return true; })()`);
    await congelar(c);
    if (!(await c.avaliar('window.__jogo.cena.ex.menosMovimento'))) falhas.push('menos movimento nao chegou a cena');
    await jogar(c, 'combo8-x4');
    await avancar(c, 0.3);
    await foto(c, 'tela-390x844-en-menos-movimento');
    await c.avaliar('window.__jogo.cena.definirMenosMovimento(false); window.__jogo.definirQualidade(0)');
    await jogar(c, 'combo8-x4');
    await avancar(c, 0.3);
    await foto(c, 'tela-390x844-en-qualidade-0');
    falhas.push(...c.erros.map((e) => `menos movimento: ${e}`));
    await c.fechar();
    // a demonstracao (?demo=som), no computador e no celular
    for (const [nome, largura, altura, escala, toque] of /** @type {any[]} */ ([['computador', 1280, 720, 1, false], ['celular', 390, 844, 2, true]])) {
      const d = await abrirChrome({ largura, altura, escala, toque, porta: await portaLivre() });
      await d.ir(`http://127.0.0.1:${porta}/?demo=som&lang=pt`, 1800);
      await d.avaliar("window.__demo.fazer('combo6')");
      await espera(620);
      await foto(d, `demo-${nome}`);
      const st = await d.avaliar("({ audio: window.__jogo.audio.estado().agendados, recorde: localStorage.getItem('magicblock.recorde'), botoes: document.querySelectorAll('#demo button').length })");
      if (!st.audio || st.recorde !== null || st.botoes < 35) falhas.push(`demo ${nome}: ${JSON.stringify(st)}`);
      falhas.push(...d.erros.map((e) => `demo ${nome}: ${e}`));
      await d.fechar();
    }
  }

  if (!SO || SO === 'desempenho') {
    const linhas = [];
    for (const [nome, T, freio] of /** @type {any[]} */ ([
      ['celular 390x844@2 freado 4x', TELAS.celular, 4], ['celular 390x844@2 freado 6x', TELAS.celular, 6], ['computador 1280x720', TELAS.computador, 1]])) {
      const c = await abrir(T);
      await c.cmd('Emulation.setCPUThrottlingRate', { rate: freio });
      for (const id of ['h1', 'h4', 'v4', 'x4', 'limpo-x', 'combo8-x4', 'combo12']) {
        const r = await c.avaliar(`(async () => {
          const J = window.__jogo; const C = window.__cen;
          J.cena.reiniciar();
          const j = C.montar(J.E, C.caso('${id}'), 7);
          J.refazer();
          await new Promise((f) => setTimeout(f, 500));
          const q = []; let ult = performance.now(); let desenho = 0; let n = 0; let pico = 0; let vivo = true;
          const original = J.cena.desenhar;
          const laco = () => { const a = performance.now(); q.push(a - ult); ult = a; const x = J.cena.ex.quantos; pico = Math.max(pico, x.cacos + x.faiscas); desenho += J.laco.medidas.desenhoMs; n++; if (vivo) requestAnimationFrame(laco); };
          requestAnimationFrame(laco);
          J.jogar(j.slot, j.gx, j.gy);
          await new Promise((f) => setTimeout(f, 1700));
          vivo = false;
          q.shift();
          q.sort((a, b) => a - b);
          return { quadros: q.length, medio: q.reduce((a, b) => a + b, 0) / q.length, p95: q[Math.floor(q.length * 0.95)], pior: q[q.length - 1], desenhoMs: desenho / n, pico, qualidade: J.qualidade };
        })()`);
        linhas.push({ tela: nome, caso: id, fps: +(1000 / r.medio).toFixed(1), p95ms: +r.p95.toFixed(1), piorMs: +r.pior.toFixed(1), desenhoMs: +r.desenhoMs.toFixed(2), particulas: r.pico, qualidade: r.qualidade });
        const l = linhas[linhas.length - 1];
        process.stdout.write(`${nome.padEnd(30)} ${id.padEnd(10)} ${l.fps} fps  p95 ${l.p95ms} ms  pior ${l.piorMs} ms  desenho ${l.desenhoMs} ms  particulas ${l.particulas}  qualidade ${l.qualidade}\n`);
      }
      falhas.push(...c.erros.map((e) => `${nome}: ${e}`));
      await c.fechar();
    }
    // a carga da maquina vai junto: com outros Chromes rodando o numero cai sem culpa do jogo
    writeFileSync(join(PASTA, 'desempenho.json'), JSON.stringify({ cargaDaMaquina: loadavg().map((x) => +x.toFixed(1)), medidas: linhas }, null, 1) + '\n');
  }

  if (!SO || SO === 'toque') {
    // toque de verdade: arrasta a peca que fecha a jogada e, durante a festa (200 ms depois), pega e joga a
    // proxima: a comemoracao nao pode atrasar nem recusar o toque
    const T = TELAS.celular;
    const c = await abrir(T);
    const tocar = (type, x, y) => c.cmd('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
    const arrastar = async (slot, gx, gy) => {
      const a = await c.avaliar(`(() => { const J = window.__jogo; const L = J.cena.L; const p = J.E.bandeja[${slot}]; if (!p) return null; const r = document.getElementById('tela').getBoundingClientRect();
        const w = Math.max(...p.cels.map((q) => q[0])) + 1; const h = Math.max(...p.cels.map((q) => q[1])) + 1; const o = J.cena.centroVaga(${slot});
        return { x0: r.left + o.x, y0: r.top + o.y, x1: r.left + L.tab.x + (${gx} + w / 2) * L.cs, y1: r.top + L.tab.y + (${gy} + h / 2) * L.cs + (h * L.cs) / 2 + L.cs * 0.7 }; })()`);
      await tocar('touchStart', a.x0, a.y0);
      for (let k = 1; k <= 8; k++) { await tocar('touchMove', a.x0 + ((a.x1 - a.x0) * k) / 8, a.y0 + ((a.y1 - a.y0) * k) / 8); await espera(16); }
      await tocar('touchEnd', a.x1, a.y1);
    };
    for (const id of ['x4', 'limpo-x', 'combo12', 'v4']) {
      const j = await c.avaliar(`(() => { const J = window.__jogo; J.cena.reiniciar(); const j = window.__cen.montar(J.E, window.__cen.caso('${id}'), 7); J.refazer(); return j; })()`);
      await espera(500);
      const n0 = await c.avaliar('window.__jogo.E.jogadas');
      await arrastar(j.slot, j.gx, j.gy);
      await espera(200);
      const meio = await c.avaliar('({ j: window.__jogo.E.jogadas, f: window.__jogo.cena.ex.quantos })');
      // uma casa livre para a peca de 1 casa
      const livre = await c.avaliar('(() => { const t = window.__jogo.E.t; for (let i = 0; i < 64; i++) if (!t.cor[i] && i % 8 !== 0) return i; return -1; })()');
      await arrastar(2, livre % 8, Math.floor(livre / 8));
      await espera(80);
      const fim = await c.avaliar('({ j: window.__jogo.E.jogadas, ocupada: window.__jogo.E.t.cor[' + livre + '] })');
      const ok = meio.j === n0 + 1 && fim.j === n0 + 2 && fim.ocupada > 0;
      if (!ok) falhas.push(`toque em ${id}: ${JSON.stringify({ n0, meio, fim })}`);
      process.stdout.write(`${ok ? 'OK   ' : 'FALHA'} toque durante a festa de ${id} (${meio.f.cacos} cacos e ${meio.f.faiscas} faiscas na tela)\n`);
      await espera(1500);
    }
    falhas.push(...c.erros.map((e) => `toque: ${e}`));
    await c.fechar();
  }
} finally {
  await fechar();
}
if (falhas.length) process.stdout.write(`FALHAS:\n  ${falhas.join('\n  ')}\n`);
process.stdout.write(falhas.length ? '' : `ok: ${PASTA}\n`);
process.exit(falhas.length ? 1 : 0);
