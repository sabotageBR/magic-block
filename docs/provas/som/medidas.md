# Medidas do prêmio sonoro

Render offline pelo grafo do jogo (compressor, reverb, eco e mestre), 44,1 kHz estéreo. Teto de pico: -6 dBFS.
Centroide: média das frequências pesada pela magnitude. Pan: -1 esquerda, 1 direita (no começo e em 0,3 a 0,4 s). Toques: ataques ouvidos; passo: a menor distância entre eles. Estalos: saltos de amostra isolados (o primeiro render pegou um em v3, v4 e combo8, corrigido prendendo os barramentos em estéreo).

| Som | Duração (s) | Pico (dBFS) | RMS (dBFS) | RMS 100 ms | Centroide (Hz) | Grave <220 Hz | Agudo >5 kHz | Estalos | Pan | Toques (passo) |
|---|---|---|---|---|---|---|---|---|---|---|
| h1 | 2.02 | -17.5 | -36.7 | -26.2 | 1317 | 0% | 0% | 0 | -0.9 → 0.81 | 2 (145 ms) |
| h2 | 2.25 | -14.4 | -33.4 | -24.6 | 1347 | 5% | 0% | 0 | -0.49 → 0.85 | 3 (145 ms) |
| h3 | 2.15 | -13.2 | -31 | -23.5 | 1254 | 12% | 0.2% | 0 | -0.4 → 0.18 | 4 (145 ms) |
| h4 | 2.68 | -10 | -28 | -21 | 1077 | 22% | 0.1% | 0 | -0.26 → 0.02 | 5 (145 ms) |
| h5 | 2.68 | -10 | -28 | -21 | 1076 | 22% | 0.1% | 0 | -0.26 → 0.02 | 5 (145 ms) |
| v1 | 1.93 | -13.2 | -34.2 | -23.9 | 674 | 18% | 0% | 0 | -0.01 → 0.07 | 2 (165 ms) |
| v2 | 2.13 | -10.8 | -31.4 | -22.3 | 693 | 19% | 0% | 0 | 0.02 → 0.02 | 3 (165 ms) |
| v3 | 2.4 | -11.2 | -29.2 | -22.2 | 714 | 31% | 0% | 0 | -0.01 → 0.01 | 4 (165 ms) |
| v4 | 2.66 | -8.1 | -27.5 | -19 | 694 | 26% | 0% | 0 | 0.01 → 0 | 5 (165 ms) |
| v5 | 2.66 | -8.1 | -27.5 | -19 | 699 | 26% | 0% | 0 | 0.01 → 0 | 5 (165 ms) |
| x2 | 2.2 | -10.5 | -31.2 | -22.6 | 710 | 31% | 0% | 0 | -0.31 → 0 | 3 (155 ms) |
| x3 | 2.46 | -10.1 | -28.5 | -20.5 | 730 | 36% | 0% | 0 | -0.21 → -0.13 | 4 (155 ms) |
| x4 | 2.83 | -7.7 | -26.8 | -18.8 | 733 | 39% | 0% | 0 | -0.15 → -0.18 | 5 (155 ms) |
| x6 | 2.83 | -7.7 | -26.8 | -18.8 | 731 | 39% | 0% | 0 | -0.15 → -0.18 | 5 (155 ms) |
| estrela | 2.29 | -16.8 | -33.8 | -26.2 | 1107 | 0% | 0% | 0 | -0.9 → 0.46 | 3 (145 ms) |
| dobro | 2.2 | -17.5 | -36 | -26.2 | 1283 | 0% | 0% | 0 | -0.9 → 0.44 | 4 (145 ms) |
| dobro-v2 | 2.26 | -10.7 | -31.2 | -22.3 | 712 | 17% | 0% | 0 | 0.02 → 0.02 | 5 (160 ms) |
| limpo | 3.96 | -8.3 | -26.9 | -19.3 | 791 | 21% | 0% | 0 | -0.9 → 0.11 | 8 (145 ms) |
| limpo-x | 4.45 | -7.6 | -25.5 | -18.9 | 772 | 30% | 0% | 0 | -0.18 → -0.17 | 11 (155 ms) |
| combo2 | 2.17 | -13.3 | -33.4 | -24.9 | 909 | 10% | 0% | 0 | -0.9 → 0.04 | 4 (145 ms) |
| combo3 | 2.26 | -12.8 | -33.3 | -24.2 | 975 | 10% | 0% | 0 | -0.9 → 0.09 | 5 (145 ms) |
| combo4 | 2.39 | -11.6 | -32.9 | -23.3 | 1008 | 17% | 0% | 0 | -0.9 → 0.02 | 5 (145 ms) |
| combo5 | 2.52 | -9.9 | -31.4 | -22.1 | 945 | 8% | 0% | 0 | -0.9 → 0.06 | 6 (145 ms) |
| combo6 | 2.52 | -9 | -29.3 | -19.9 | 800 | 12% | 0% | 0 | -0.9 → 0.02 | 5 (145 ms) |
| combo7 | 2.57 | -10.3 | -29.3 | -19.8 | 892 | 11% | 0% | 0 | -0.9 → 0.05 | 5 (145 ms) |
| combo8 | 2.93 | -10.7 | -29 | -21.7 | 810 | 33% | 0% | 0 | -0.9 → 0.01 | 6 (145 ms) |
| combo9 | 2.9 | -9.6 | -28.9 | -21.7 | 855 | 33% | 0% | 0 | -0.9 → 0.01 | 6 (145 ms) |
| combo10 | 3.15 | -9.2 | -28.1 | -19.2 | 783 | 29% | 0% | 0 | -0.9 → 0.01 | 6 (145 ms) |
| combo12 | 3.15 | -9.2 | -28.1 | -19.3 | 783 | 29% | 0% | 0 | -0.9 → 0.01 | 6 (145 ms) |
| combo3-seca | 2.26 | -12.8 | -33.3 | -24.2 | 959 | 10% | 0% | 0 | -0.9 → 0.09 | 5 (145 ms) |
| combo4-v2 | 2.56 | -9.7 | -30.4 | -22.3 | 770 | 21% | 0% | 0 | 0.02 → 0.02 | 6 (165 ms) |
| combo8-x4 | 3.38 | -7.7 | -25.8 | -18.8 | 744 | 37% | 0% | 0 | -0.15 → -0.19 | 9 (155 ms) |

## Distância entre as jogadas

Diferença média em dB entre as impressões espectrais (24 faixas × 24 fatias de 80 ms, cada uma normalizada pelo próprio máximo, então o volume não conta). Mínimo exigido: 2 dB. 210 pares; os 12 mais parecidos:

| Par | Distância (dB) |
|---|---|
| estrela × dobro | 4.87 |
| combo2 × combo3 | 5.32 |
| h1 × dobro | 5.67 |
| combo4 × combo5 | 7.02 |
| combo8 × combo10 | 7.41 |
| v3 × x3 | 7.71 |
| combo2 × combo4 | 7.81 |
| combo5 × combo6 | 7.88 |
| h1 × estrela | 8.09 |
| h4 × x4 | 8.17 |
| x2 × combo2 | 8.21 |
| combo3 × combo4 | 8.24 |

Repetição: 1 linha 8 vezes a cada 0,9 s fica em -17.5 → -17 dBFS de pico (não empilha).
