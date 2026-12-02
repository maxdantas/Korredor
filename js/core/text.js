// @ts-check

/**
 * Normaliza texto para comparação: minúsculas, sem acentos, sem pontuação, espaços colapsados.
 * @param {string} s
 */
export function normalize(s) {
  return String(s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9%\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const STOPWORDS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'com', 'sem', 'para', 'p', 'a', 'o', 'em']);

/**
 * Chave de produto: normalizada e sem stopwords — "Pão de Queijo" e "pao queijo" viram a mesma chave.
 * @param {string} name
 */
export function productKey(name) {
  return normalize(name)
    .split(' ')
    .filter((w) => w && !STOPWORDS.has(w))
    .join(' ');
}

/**
 * Capitaliza a primeira letra mantendo o restante como digitado.
 * @param {string} s
 */
export function capitalize(s) {
  const t = String(s ?? '').trim();
  return t ? t.charAt(0).toLocaleUpperCase('pt-BR') + t.slice(1) : t;
}

/** Escapa HTML para interpolação segura em templates. @param {unknown} s */
export function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => /** @type {Record<string,string>} */ ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c]);
}
