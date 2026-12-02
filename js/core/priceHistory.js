// @ts-check
import { percentChange } from './money.js';

/** @typedef {import('../types.js').PriceEntry} PriceEntry */
/** @typedef {import('../types.js').Item} Item */

export const MAX_ENTRIES_PER_PRODUCT = 24;
const DAY = 86_400_000;

/**
 * Registra no histórico os preços dos itens comprados (no carrinho e com preço).
 * Uma compra por produto por dia: se já houver registro no mesmo dia, ele é substituído.
 * Retorna um NOVO objeto de histórico (imutável).
 * @param {Record<string, PriceEntry[]>} history
 * @param {Item[]} items
 * @param {number} [at]
 */
export function recordPurchase(history, items, at = Date.now()) {
  const next = { ...history };
  for (const it of items) {
    if (it.deleted || !it.checked || !it.priceCents || !it.key) continue;
    const list = (next[it.key] ?? []).filter((e) => Math.floor(e.at / DAY) !== Math.floor(at / DAY));
    list.push({ priceCents: it.priceCents, at });
    list.sort((a, b) => a.at - b.at);
    next[it.key] = list.slice(-MAX_ENTRIES_PER_PRODUCT);
  }
  return next;
}

/**
 * Último preço pago (compra mais recente).
 * @param {Record<string, PriceEntry[]>} history
 * @param {string} key
 * @returns {PriceEntry|null}
 */
export function lastPrice(history, key) {
  const list = history[key];
  return list && list.length ? list[list.length - 1] : null;
}

/**
 * Comparativo "última compra vs hoje".
 * @param {Record<string, PriceEntry[]>} history
 * @param {string} key
 * @param {number|null} priceCents
 * @returns {{ previous: PriceEntry, diffCents: number, pct: number, trend: 'up'|'down'|'same' } | null}
 */
export function comparePrice(history, key, priceCents) {
  const previous = lastPrice(history, key);
  if (!previous || !priceCents) return null;
  const diffCents = priceCents - previous.priceCents;
  return {
    previous,
    diffCents,
    pct: percentChange(previous.priceCents, priceCents),
    trend: diffCents > 0 ? 'up' : diffCents < 0 ? 'down' : 'same',
  };
}

/**
 * Estatísticas de um produto.
 * @param {Record<string, PriceEntry[]>} history
 * @param {string} key
 */
export function priceStats(history, key) {
  const list = history[key] ?? [];
  if (!list.length) return null;
  const prices = list.map((e) => e.priceCents);
  return {
    count: list.length,
    min: Math.min(...prices),
    max: Math.max(...prices),
    avg: Math.round(prices.reduce((a, b) => a + b, 0) / prices.length),
    last: list[list.length - 1],
    first: list[0],
  };
}
