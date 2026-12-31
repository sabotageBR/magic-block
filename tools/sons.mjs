// Renderiza cada som do jogo offline no Chrome (OfflineAudioContext, pelo MESMO grafo do jogo: compressor,
// reverb, eco e mestre), mede pico, RMS, centroide, pan e agudos e compara as jogadas entre si (a distancia
// espectral diz se duas jogadas se distinguem de ouvido). Grava os WAV e as medidas.
// Uso: node tools/sons.mjs                       tudo em .tmp/sons/ (npm run sons)
//      node tools/sons.mjs --pasta=docs/provas/som  a prova: so as jogadas, medidas.json, medidas.md e espectros.png
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { abrirChrome, portaLivre } from './cdp.mjs';
import { servir } from './servir.mjs';
import { CASOS, montar } from '../demo/cenarios.js';
import { colocar, criarPartida } from '../src/jogo/partida.js';
import { classificar } from '../src/jogo/jogada.js';
import { MEC_JOGO } from '../src/jogo/regras.js';
import { partitura, toques } from '../src/som/premio.js';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const DESTINO = (process.argv.find((a) => a.startsWith('--pasta=')) || '--pasta=.tmp/sons').slice(8);
const PASTA = join(RAIZ, DESTINO);
/** na prova so as jogadas viram WAV, uma vez cada (5 linhas soam como 4) */
const PROVA = DESTINO.startsWith('docs/');
mkdirSync(PASTA, { recursive: true });
for (const f of readdirSync(PASTA)) if (f.endsWith('.wav')) rmSync(join(PASTA, f));

/** Teto de pico (dBFS) e de agudo (fracao da energia acima de 5 kHz). */
const PICO_MAX = -6;
const AGUDO_MAX = 0.06;
/** Distancia minima entre duas jogadas diferentes (dB medio na impressao espectral, sem contar o volume). */
const DIST_MIN = 2;

const classeDoCaso = (c) => {
  const E = criarPartida({ mec: MEC_JOGO, semente: 11 });
  const j = montar(E, c);
  return classificar(colocar(E, j.slot, j.gx, j.gy));
};
const JOGADAS = CASOS.map((c) => ({ rotulo: c.id, nome: 'jogada', p: { classe: classeDoCaso(c), giro: 0 }, dur: 6 }));
const OUTROS = [
  ['pegar', {}], ['girar', { giro: 1 }], ['colocar', { n: 3 }], ['recusa', {}], ['bandeja', {}], ['quebrou', {}],
  ['aviso', {}], ['estrela', {}], ['fim', {}], ['recorde', {}], ['reviver', {}], ['botao', {}],
].map(([nome, p]) => ({ rotulo: `outro-${nome}`, nome, p, dur: 4 }));

const porta = await portaLivre();
const fechar = await servir(porta);
const c = await abrirChrome({ largura: 800, altura: 600, porta: await portaLivre() });
const db = (x) => (x > 0 ? 20 * Math.log10(x) : -99);
let ruins = 0;
/** @type {any[]} */
const linhas = [];
try {
  await c.ir(`http://127.0.0.1:${porta}/demo/medir.html`, 800);
  for (const s of [...JOGADAS, ...OUTROS]) {
    const r = await c.avaliar(`medirSom(${JSON.stringify(s.nome)}, ${JSON.stringify(s.p)}, ${s.dur})`);
    const jogada = s.nome === 'jogada';
    if (!PROVA || (jogada && !['h5', 'v5', 'x6'].includes(s.rotulo))) writeFileSync(join(PASTA, s.rotulo + '.wav'), Buffer.from(r.wav, 'base64'));
    const ts = jogada ? toques(partitura(s.p.classe, 0)) : [];
    const passos = ts.slice(1).map((t, i) => t - ts[i]);
    const m = {
      som: s.rotulo, duracao: +r.fim.toFixed(2), pico: +db(r.pico).toFixed(1), rms: +db(r.rms).toFixed(1), rms100: +db(r.rmsMax).toFixed(1),
      centroide: Math.round(r.centroide), grave: +(r.grave * 100).toFixed(0), agudo: +(r.agudo * 100).toFixed(1),
      estalos: r.estalos, panIni: +r.panIni.toFixed(2), panFim: +r.panFim.toFixed(2), toques: ts.length, menorPasso: passos.length ? +Math.min(...passos).toFixed(3) : 0,
      impressao: r.impressao,
    };
    const ruim = r.nan > 0 || r.estalos > 0 || m.pico < -50 || m.pico > PICO_MAX || m.agudo > AGUDO_MAX * 100;
    if (ruim) ruins++;
    linhas.push(m);
    process.stdout.write(`${ruim ? 'RUIM' : 'ok  '} ${m.som.padEnd(16)} ${m.duracao.toFixed(2).padStart(5)} s  pico ${m.pico.toFixed(1).padStart(6)} dB  rms ${m.rms.toFixed(1).padStart(6)} dB  rms100 ${m.rms100.toFixed(1).padStart(6)}  centroide ${String(m.centroide).padStart(5)} Hz  grave ${String(m.grave).padStart(3)}%  >5k ${m.agudo.toFixed(1).padStart(4)}%  pan ${m.panIni.toFixed(2).padStart(5)} -> ${m.panFim.toFixed(2).padStart(5)}  estalos ${m.estalos}  toques ${m.toques}${m.menorPasso ? ` (menor passo ${Math.round(m.menorPasso * 1000)} ms)` : ''}\n`);
  }
  // cansaco e empilhamento: a mesma linha 8 vezes a cada 0,9 s nao pode crescer
  const rep = await c.avaliar(`medirSom('jogada', ${JSON.stringify({ classe: classeDoCaso(CASOS[0]), giro: 0 })}, 9, { vezes: 8, cada: 0.9, wav: true })`);
  writeFileSync(join(PASTA, 'repeticao-h1-8x.wav'), Buffer.from(rep.wav, 'base64'));
  process.stdout.write(`     h1 8x a cada 0,9 s: pico ${db(rep.pico).toFixed(1)} dB (uma vez: ${linhas[0].pico} dB)\n`);
  linhas.push({ som: 'repeticao-h1-8x', pico: +db(rep.pico).toFixed(1), rms: +db(rep.rms).toFixed(1), centroide: Math.round(rep.centroide) });
  if (c.erros.length) { process.stderr.write(c.erros.join('\n') + '\n'); ruins++; }
} finally {
  await c.fechar();
  await fechar();
}

// ------------------------------------------------------------------ distancia entre as jogadas
/** dB medio de diferenca entre duas impressoes (cada uma normalizada pelo proprio maximo: o volume nao conta). */
const dist = (a, b) => {
  let s = 0;
  let n = 0;
  a.forEach((l, i) => l.forEach((v, k) => {
    const m = Math.max(v, b[i][k]);
    if (m <= -47) return; // silencio nos dois
    s += Math.abs(v - b[i][k]);
    n++;
  }));
  return n ? s / n : 0;
};
const BASE = ['h1', 'h2', 'h3', 'h4', 'v1', 'v2', 'v3', 'v4', 'x2', 'x3', 'x4', 'estrela', 'dobro', 'limpo', 'combo2', 'combo3', 'combo4', 'combo5', 'combo6', 'combo8', 'combo10'];
const por = Object.fromEntries(linhas.map((l) => [l.som, l]));
const pares = [];
for (let i = 0; i < BASE.length; i++) for (let j = i + 1; j < BASE.length; j++) pares.push({ a: BASE[i], b: BASE[j], d: +dist(por[BASE[i]].impressao, por[BASE[j]].impressao).toFixed(2) });
pares.sort((a, b) => a.d - b.d);
process.stdout.write(`\nmenores distancias entre jogadas (dB):\n${pares.slice(0, 10).map((p) => `  ${p.a} x ${p.b}: ${p.d}`).join('\n')}\n`);
const iguais = pares.filter((p) => p.d < DIST_MIN);
if (iguais.length) { ruins++; process.stdout.write(`RUIM: pares parecidos demais: ${iguais.map((p) => `${p.a}x${p.b} ${p.d}`).join(', ')}\n`); }

const sem = linhas.map(({ impressao, ...r }) => r);
writeFileSync(join(PASTA, 'medidas.json'), JSON.stringify({ picoMax: PICO_MAX, distanciaMinima: DIST_MIN, sons: sem, distancias: pares }, null, 1) + '\n');
if (PROVA) {
  const md = ['# Medidas do prêmio sonoro', '', `Render offline pelo grafo do jogo (compressor, reverb, eco e mestre), 44,1 kHz estéreo. Teto de pico: ${PICO_MAX} dBFS.`,
    'Centroide: média das frequências pesada pela magnitude. Pan: -1 esquerda, 1 direita (no começo e em 0,3 a 0,4 s). Toques: ataques ouvidos; passo: a menor distância entre eles. Estalos: saltos de amostra isolados (o primeiro render pegou um em v3, v4 e combo8, corrigido prendendo os barramentos em estéreo).', '',
    '| Som | Duração (s) | Pico (dBFS) | RMS (dBFS) | RMS 100 ms | Centroide (Hz) | Grave <220 Hz | Agudo >5 kHz | Estalos | Pan | Toques (passo) |', '|---|---|---|---|---|---|---|---|---|---|---|',
    ...sem.filter((l) => l.toques).map((l) => `| ${l.som} | ${l.duracao} | ${l.pico} | ${l.rms} | ${l.rms100} | ${l.centroide} | ${l.grave}% | ${l.agudo}% | ${l.estalos} | ${l.panIni} → ${l.panFim} | ${l.toques} (${Math.round(l.menorPasso * 1000)} ms) |`),
    '', '## Distância entre as jogadas', '', `Diferença média em dB entre as impressões espectrais (24 faixas × 24 fatias de 80 ms, cada uma normalizada pelo próprio máximo, então o volume não conta). Mínimo exigido: ${DIST_MIN} dB. ${pares.length} pares; os 12 mais parecidos:`, '',
    '| Par | Distância (dB) |', '|---|---|', ...pares.slice(0, 12).map((p) => `| ${p.a} × ${p.b} | ${p.d} |`), '',
    `Repetição: 1 linha 8 vezes a cada 0,9 s fica em ${por['h1'].pico} → ${sem[sem.length - 1].pico} dBFS de pico (não empilha).`, ''];
  writeFileSync(join(PASTA, 'medidas.md'), md.join('\n'));
  // espectrogramas lado a lado (grave embaixo, 80 Hz a 8 kHz em escala log, 2,6 s)
  const tmp = join(RAIZ, '.tmp/espectros');
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  BASE.forEach((n, k) => {
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', join(PASTA, `${n}.wav`), '-lavfi', `apad=whole_dur=3,atrim=0:2.6,showspectrumpic=s=300x200:legend=0:scale=log:fscale=log:start=80:stop=8000:gain=3,drawtext=fontfile=/System/Library/Fonts/Helvetica.ttc:text='${n}':x=8:y=8:fontsize=22:fontcolor=white:box=1:boxcolor=black@0.5`, join(tmp, `${String(k + 1).padStart(2, '0')}.png`)]);
  });
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', join(tmp, '%02d.png'), '-vf', 'tile=6x4:padding=4', '-frames:v', '1', join(PASTA, 'espectros.png')]);
}
process.stdout.write(ruins ? `\n${ruins} com problema\n` : `\nok: WAVs e medidas.json em ${PASTA}\n`);
process.exit(ruins ? 1 : 0);
