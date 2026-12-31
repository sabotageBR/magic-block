# CLAUDE.md

Magic Block é um quebra-cabeça de blocos no espaço para o californiagames.io (e, com build própria, para a Y8). A peça é arrastada até a grade 8×8 e linhas e colunas cheias somem. Um toque gira a peça. Estrelas cadentes caem numa casa e, quando essa casa é limpa, as 3 limpezas seguintes valem ×2. Feito em HTML + JavaScript puro. Não é cópia de nenhum jogo: nome, arte, sons e pontuação são próprios.

## Histórico

1. **Rodada de 6 modelos jogáveis** (`modelos/`, ver `modelos/README.md`). Em 2026-11-18 o usuário escolheu o **tema Galáxia** com as mecânicas **Girar e Estrelas**, que é a mecânica 7, `galaxia`, em `src/jogo/regras.js`.
2. **Jogo final** (versão 1.0.0): `index.html` e `src/main.js`, nascido só para o californiagames.io.
   - A base é o `../jogos/tic-tac-toe-deluxe`: camada da SDK, armazenamento, laço, áudio, háptico e empacotador.
   - O pacote de distribuição está em `../jogos/distribuicao/magic-block/californiagames/`, com zip, mídias, ficha, roteiro da prova e notas.
   - A especificação é `../jogos/distribuicao/INTEGRACAO.md`.
3. **Build da Y8** (2026-11-20), do mesmo código 1.0.0: `npm run empacotar:y8`. O pacote está em `../jogos/distribuicao/magic-block/y8/` (zip em `build/` e `ficha.md`).
   - Adaptador `src/core/portais/y8.js` sobre `fila-sdk.js`, copiados do kit multiportal (`../jogos/distribuicao/kit/src/core/portais/`). Só a build da Y8 os liga: o empacotador troca o `src/core/plataforma.js` por um reexport de `portais/y8.js`. A build do californiagames não leva `portais/`.
   - Os ids do Developer Portal (`appId`, `gameId`) ficam em `package.json` → `kit.ids.y8`, o mesmo lugar dos jogos do kit. O empacotador os grava no `IDS` do adaptador.
   - O `src/main.js` lê marcas do portal, que a camada do californiagames não tem, então o comportamento lá não muda: `intervaloSoNoClique` (no máximo 1 intervalo a cada 180 s, contando da abertura), `pausaSoNoAnuncio` (congela e cala só no `beforeAd`), `pausaNoBlur` (perder o foco abre a pausa) e `lacoAposInit` falso (o laço não espera o SDK async).
4. **1.1.0** (2026-11-22, não publicada): o som e as explosões crescem com a jogada, a pedido do usuário.
   - `src/jogo/jogada.js` classifica a jogada e nada mais mudou no núcleo: 200 partidas do bot dão os mesmos pontos da 1.0.0.
   - O combo é a mesma sequência (`E.seq`) que já multiplicava os pontos. Sobe 1 a cada jogada que faz linha ou coluna e acaba depois de 3 jogadas seguidas sem limpar (os 3 pontos ao lado do letreiro mostram quantas restam). `seguida` marca a limpeza que veio logo depois da anterior, sem jogada seca: só muda a festa, não os pontos.
   - Provas em `docs/provas/1.1.0/` (folhas de quadros, telas, desempenho) e `docs/provas/som/` (WAVs, medidas, espectrogramas).

## Stack e regras

- **Sem dependências:** ES modules nativos, Canvas 2D e WebAudio. Nada de bundler, framework ou TypeScript. As ferramentas usam Node 22+, Google Chrome e ffmpeg.
- **`src/main.js` é o único dono** do SDK (`core/plataforma.js`), do DOM, do áudio e do save. Ele também é o único que importa a camada da SDK.
- **`gameplayStart` só em `jogadorAgiu()`**, que é chamada só nos ouvintes `pointerdown` e `keydown`. O `test/estilo.test.js` vigia isso.
- **`src/jogo/`, o núcleo puro:**
  - não usa DOM, relógio nem `Math.random`; o sorteio vem de `core/rng.js`, com semente e contador (o save recria o mesmo ponto);
  - é ASCII fora dos comentários;
  - só importa `src/jogo/` e `core/rng.js`.
- **Classificação da jogada:** `src/jogo/jogada.js` (puro) devolve `{ id, eixo, degrau, linhas, colunas, dobro, estrelas, limpo, combo, seguida, nivel… }`. É a única fonte do que o som, as explosões, o letreiro e a vibração fazem. Há 11 ids: `h1`–`h4` (linhas), `v1`–`v4` (colunas) e `x2`–`x4` (cruzamento); 4 quer dizer "quatro ou mais".
- **Render:** `src/render/cena.js` é a cena comum e `src/render/tema.js` é o tema do jogo, a Galáxia do modelo 5.
  - O tema do jogo liga `explosoes: true`: a limpeza é de `explosoes.js` e o combo é de `letreiro.js`. Os temas dos modelos seguem com os ganchos antigos (`limpar`, `limparGrupo`, `multi`, `combo`, `perfeito`).
  - Horizontal varre da esquerda para a direita; vertical decola de baixo para cima; cruzamento abre do encontro. Cada eixo e degrau tem a sua cor (`CORES`).
  - Orçamento fixo (`ORCAMENTO`, 3 qualidades): piscinas de cacos e faíscas e só `drawImage` de sprites de `luzes.js`. Nada de `shadowBlur` nem gradiente por quadro nas explosões. A qualidade começa em 1 no toque e 2 no desktop e só desce (`medirFolga`, no `main.js`).
  - Sem tremor: só um coice curto na direção da jogada (até 5 px). `prefers-reduced-motion` tira coice, riscos do céu e clarão.
  - O letreiro mora em `L.letreiro` (layout): nunca cobre casa, bandeja nem botão, e o `test/explosoes.test.js` confere em 14 telas.
- **Luz, sombra e relevo** (2026-12-30, técnicas aprovadas pelo dono; só no tema do jogo, os 6 modelos não mudam). Tudo é pintado uma vez e guardado, nada disso cria degradê ou borrão por quadro. O `test/tema.test.js` vigia os limites.
  - Céu: `nebulosa()` em `tema.js` faz a conta de cor num campo de 256×256 (ruído em oitavas de `ruido.js`) e estica para a tela. Valores em `CEU` e `MANCHAS`. Não refazer com `soft-light` por cima de degradê do canvas: ele multiplica a trama do navegador e o céu fica com cara de tecido.
  - Casas escavadas (`casaEscavada`) e cristal lapidado (`facetas`, com mesa central; abaixo de 24 px sem facetas, que sujam a cor).
  - Estrela da grade: `iluminarEstrela` pinta o dourado no tabuleiro, por baixo dos blocos, numa camada (`camLuz`) refeita só quando uma estrela chega, sai ou é coberta. No chão da casa vizinha, no máximo 0,26: mais que isso e a casa vazia parece cheia. Dourado por cima, não somado (amarelo somado ao azul dá cinza).
  - Explosão: a frente da varredura ilumina as casas em volta (`iluminar`, `LUZ_CASAS`, `LUZ_FORCA`), fora da qualidade 0, uma linha sim e uma não quando são vizinhas.
  - Sombra da peça na mão e na bandeja: `sombraDaPeca` na cena, valores em `tema.sombra`. É desenhada antes do fantasma e desloca no máximo 0,22 casa.
- **Som:**
  - `src/som/premio.js`: o prêmio da jogada é **uma frase só** por jogada (`partitura(classe)` é pura; `tocarPartitura` agenda). Tudo em Mi maior, na tonalidade da música. Vidro (horizontal, pan da esquerda para a direita), tubo (vertical, oitavas graves no centro), gongo (cruzamento), ouro (estrela), corda (combo), cadência Lá–Si–Mi (tabuleiro limpo).
  - **Proibido som de catraca:** toques a pelo menos 0,13 s um do outro, poucos por frase, sem arpejo rápido nem pings em série. O `test/som.test.js` vigia isso, a tonalidade, o teto de vozes e os agudos (até 1,7 kHz de fundamental, passa-baixa em 5,6 kHz).
  - Um prêmio por vez: `audio.tocarReceita(..., { grupo: 'premio' })` apaga a cauda do anterior. Com prêmio na jogada, aviso, estrela e bandeja ficam calados.
  - Barramentos presos em estéreo (`estereo()` em `core/audio.js`): sem isso, a troca mono/estéreo no meio da frase zera o filtro e estala.
  - `src/som/galaxia.js`: os outros efeitos. `src/som/musica.js`: pad generativo e sinos esparsos. `src/core/audio.js`: `montarGrafo` (o mesmo do jogo e das medidas offline).
  - O que repete a cada jogada fica baixo. Nada de onda quadrada ou serrote. Pico do prêmio até -6 dBFS.
- **Demonstração:** `npm run servir` e `http://127.0.0.1:5420/?demo=som` (no celular, `npm run lan`). Botões para ouvir e ver cada caso; nada é gravado. Mora em `demo/`, fora de `src/`: o `tools/servir.mjs` injeta o script e nenhuma build de portal o leva. `demo/cenarios.js` também serve aos testes e às provas.
- **Armazenamento:** só `src/core/armazenamento.js` toca o `localStorage`, com o prefixo `magicblock.`: recorde, prefs, tutorial e a partida em andamento. Nunca `clear()`.
- **Parâmetros de teste da URL** (`?auto`, `?fixo`, `?filme`, `?pre`, `?semente`, `?lang`…) só valem em endereço local (`src/core/depuracao.js`). No portal não existem.
- **Telas:** retrato primeiro (390×844), depois paisagem e desktop. O botão de pausa é DOM, no lugar que o layout reserva (`L.pausa`).
- **Estilo:** código, comentários, docs e respostas em português, com comentários em ASCII. 2 espaços, aspas simples, ponto e vírgula, JSDoc.
- **Git:** commit e push só com o OK do usuário.

## Comandos

```bash
npm test                 # núcleo, classificação, mecânicas, save, fronteiras, som, explosões, letreiro, textos (pt/en/es)
npm run servir           # http://127.0.0.1:5420/  (o jogo; /modelos/ tem os modelos e /modelos/sons.html os sons)
npm run lan              # o mesmo na Wi-Fi, para o celular
npm run sons             # renderiza cada som offline pelo grafo do jogo e mede pico, RMS, centroide e estalos (.tmp/sons/)
npm run sons:provas      # o mesmo para docs/provas/som/ (WAVs das jogadas, medidas.md, espectros.png)
npm run provar:jogadas   # folhas de quadros, telas, desempenho e toque durante a festa, em docs/provas/<versao>/
npm run empacotar        # testes + build do californiagames (dist-californiagames/*.zip, copiado para a distribuicao)
npm run empacotar:y8     # testes + build da Y8 (dist-y8/magic-block-y8-<versao>.zip, copiado para a distribuicao)
npm run provar:y8        # a build da Y8 no Chrome headless: SDK bloqueado e SDK falso (ids, intersticial, pausa, premio, foco)
node tools/empacotar.mjs [--alvo=y8] --sem-copia   # confere e zipa sem trocar o pacote da distribuicao
npm run midias           # screenshots, preview, thumb e capa a partir de dist/ (depois do empacotar)
npm run medir            # bot em todas as mecânicas -> modelos/medidas.json
```

**Prova do portal** (de `../jogos/distribuicao/`):

```bash
node ferramentas/provar.mjs magic-block [--mobile --largura=540 --altura=960 --escala=2 --lang=en]
node ferramentas/conferir.mjs magic-block
node ferramentas/ficha-md.mjs magic-block
```

No macOS, o Chrome headless não abre janela com menos de 500 px de largura. Por isso os prints passam pelo CDP com `Emulation.setDeviceMetricsOverride` (`tools/cdp.mjs`), não por `--screenshot`.

## Mapa

| Caminho | O que é |
|---|---|
| `src/main.js` | Jogo: entrada (arrasto, toque gira, teclado 1–3, setas, R, Enter), menus, fim com Reviver, SDK, save e o bot do `?auto` |
| `src/jogo/partida.js` | Estado e ações (`colocar`, `girar`, `reviver`, `usarFeitico`); serializar e restaurar; eventos para a cena e o som |
| `src/jogo/regras.js` | As 8 mecânicas (7 = galáxia, a do jogo) e o balanceamento |
| `src/jogo/sorteio.js`, `formas.js`, `tabuleiro.js`, `bot.js` | Bandeja anti-frustração, poliminós, grade e bot guloso |
| `src/jogo/jogada.js` | Classificação da jogada, nível do combo, quantas jogadas o combo ainda aguenta, vibração |
| `src/render/cena.js`, `tema.js`, `layout.js`, `particulas.js` | Desenho, tema Galáxia, geometria e textos flutuantes |
| `src/render/ruido.js` | Ruído da nebulosa e grão do fundo (calculados uma vez) |
| `src/render/explosoes.js`, `luzes.js`, `letreiro.js` | Espetáculo por jogada, sprites de luz e letreiro do combo |
| `src/som/premio.js`, `galaxia.js`, `musica.js` | Prêmio da jogada, efeitos e música |
| `demo/` | Demonstração (`?demo=som`), cenários das provas e medição de som; fora das builds |
| `src/i18n/textos.js` | Textos pt, en, es |
| `modelos/` | Rodada de modelos (histórico), hub, estúdio de sons |
| `src/core/plataforma.js` | Camada da PlataformaSDK do californiagames.io (na build da Y8 vira o reexport de `portais/y8.js`) |
| `src/core/portais/y8.js`, `fila-sdk.js` | Adaptador da Y8 (SDK 2-0), cópia do kit multiportal; só na build da Y8 |
| `tools/empacotar.mjs`, `midias.mjs` | Pacote (`--alvo=californiagames` ou `y8`) e mídias do californiagames.io |
| `tools/provar-y8.mjs` | Prova da build da Y8 pelo CDP (`tools/cdp.mjs`) |
| `tools/provar-jogadas.mjs`, `sons.mjs` | Provas visuais e de som de cada jogada |
