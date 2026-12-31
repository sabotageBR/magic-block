// Utilitarios dos temas (copia de modelos/temas/util.js).

/** Hash pequeno e deterministico em 0..1 (posicoes de estrelas, folhas, bolhas...). */
export const h = (i, k = 1) => {
  let x = Math.imul(i * 374761393 + k * 668265263, 1274126177) >>> 0;
  x ^= x >>> 13;
  return (Math.imul(x, 1103515245) >>> 0) / 4294967296;
};
