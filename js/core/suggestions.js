// @ts-check
import { normalize, productKey } from './text.js';

/** @typedef {import('../types.js').FrequencyEntry} FrequencyEntry */
/** @typedef {import('../types.js').Category} Category */

const HALF_LIFE_DAYS = 30;

/**
 * Registra uso de um produto (chamado ao adicionar à lista). Retorna novo objeto.
 * @param {Record<string, FrequencyEntry>} freq
 * @param {{ name: string, category: Category }} item
 * @param {number} [at]
 */
export function bumpFrequency(freq, item, at = Date.now()) {
  const key = productKey(item.name);
  if (!key) return freq;
  const prev = freq[key];
  return {
    ...freq,
    [key]: { name: item.name, category: item.category, count: (prev?.count ?? 0) + 1, lastAt: at },
  };
}

/**
 * "Frecency": frequência com decaimento exponencial pela última vez usada.
 * @param {FrequencyEntry} e
 * @param {number} now
 */
export function frecency(e, now = Date.now()) {
  const days = Math.max(0, (now - e.lastAt) / 86_400_000);
  return e.count * Math.pow(0.5, days / HALF_LIFE_DAYS);
}

/**
 * Sugestões de autocomplete.
 * - Sem consulta: produtos mais frequentes que ainda não estão na lista.
 * - Com consulta: casamento por início do nome > início de palavra > substring, ponderado por frecency.
 * @param {Record<string, FrequencyEntry>} freq
 * @param {string} query
 * @param {{ exclude?: Set<string>, limit?: number, now?: number }} [opts]
 * @returns {Array<FrequencyEntry & { key: string }>}
 */
export function suggest(freq, query, { exclude = new Set(), limit = 6, now = Date.now() } = {}) {
  const q = normalize(query);
  /** @type {Array<{e: FrequencyEntry & {key:string}, score:number}>} */
  const scored = [];
  for (const [key, e] of Object.entries(freq)) {
    if (exclude.has(key)) continue;
    const base = frecency(e, now);
    let match = 1;
    if (q) {
      const n = normalize(e.name);
      if (n === q) continue; // já digitou exatamente
      if (n.startsWith(q)) match = 100;
      else if (n.split(' ').some((w) => w.startsWith(q))) match = 50;
      else if (n.includes(q) || key.includes(q)) match = 10;
      else continue;
    }
    scored.push({ e: { ...e, key }, score: match + base });
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, limit).map((s) => s.e);
}
