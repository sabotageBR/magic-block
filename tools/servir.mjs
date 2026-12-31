// Servidor estatico minimo (sem dependencias) para jogar e para as ferramentas de teste. Como a origem
// de jogos do californiagames.io, serve a PlataformaSDK em /sdk/ (de ../plataforma/frontend/public/sdk,
// quando existe): fora de um iframe do portal ela entra no modo autonomo (anuncios simulados, chamadas
// no console). Sem a pasta, /sdk/ da 404 e o jogo roda igual, sem SDK.
// Uso direto: node tools/servir.mjs [porta] [--lan]
//   porta padrao 5420, so 127.0.0.1; com --lan escuta em 0.0.0.0 e mostra o endereco
//   para abrir no celular pela mesma Wi-Fi.
// Demonstracao: /?demo=som abre o jogo com o painel de demo/som.js (ouvir e ver cada jogada). O script e
// injetado aqui, no servidor local: o index.html e as builds dos portais nao tem nada dela.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const RAIZ = fileURLToPath(new URL('..', import.meta.url));
export const SDK_DIR = resolve(RAIZ, '..', 'plataforma', 'frontend', 'public', 'sdk');
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.gif': 'image/gif', '.webp': 'image/webp', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8',
};

/**
 * @param {number} porta @param {string} [host] @param {string} [raiz] pasta servida (padrao: o projeto)
 * @returns {Promise<() => Promise<void>>} fecha o servidor
 */
export function servir(porta, host = '127.0.0.1', raiz = RAIZ) {
  const srv = createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', 'http://x');
      const caminho = decodeURIComponent(url.pathname);
      let base = resolve(raiz);
      let rel = caminho;
      if (caminho.startsWith('/sdk/')) {
        base = SDK_DIR;
        rel = caminho.slice('/sdk'.length);
      }
      let arq = normalize(join(base, rel));
      if (arq !== base && !arq.startsWith(base + sep)) throw new Error('fora');
      if ((await stat(arq)).isDirectory()) arq = join(arq, 'index.html');
      /** @type {Buffer|string} */
      let corpo = await readFile(arq);
      if (url.searchParams.get('demo') === 'som' && arq === join(resolve(RAIZ), 'index.html')) {
        corpo = corpo.toString('utf8').replace('</body>', '<script type="module" src="/demo/som.js"></script>\n</body>');
      }
      res.writeHead(200, { 'content-type': TIPOS[/** @type {keyof typeof TIPOS} */ (extname(arq))] || 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(corpo);
    } catch {
      res.writeHead(404);
      res.end('404');
    }
  });
  return new Promise((ok, falha) => {
    srv.once('error', falha);
    srv.listen(porta, host, () => ok(() => new Promise((r) => srv.close(() => r()))));
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const lan = args.includes('--lan');
  const porta = Number(args.find((a) => /^\d+$/.test(a))) || 5420;
  await servir(porta, lan ? '0.0.0.0' : '127.0.0.1');
  process.stdout.write(`Magic Block em http://127.0.0.1:${porta}/\n`);
  if (lan) {
    for (const lista of Object.values(networkInterfaces())) {
      for (const n of lista || []) {
        if (n.family === 'IPv4' && !n.internal) process.stdout.write(`  no celular: http://${n.address}:${porta}/\n`);
      }
    }
  }
}
