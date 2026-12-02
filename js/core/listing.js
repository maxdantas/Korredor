// @ts-check
import { CATEGORIES, CATEGORY_ICONS } from './dictionary.js';
import { formatMoney } from './money.js';

/** @typedef {import('../types.js').Item} Item */
/** @typedef {import('../types.js').Category} Category */

/** @param {Item} it */
export const subtotal = (it) => (it.priceCents ?? 0) * it.qty;

/**
 * Totais da lista.
 * @param {Item[]} items
 */
export function totals(items) {
  const live = items.filter((i) => !i.deleted);
  const cart = live.filter((i) => i.checked).reduce((s, i) => s + subtotal(i), 0);
  const forecast = live.reduce((s, i) => s + subtotal(i), 0);
  return {
    cart,
    forecast,
    count: live.length,
    checkedCount: live.filter((i) => i.checked).length,
    missingPrice: live.filter((i) => !i.priceCents).length,
  };
}

/**
 * Agrupa por corredor, na ordem de CATEGORIES; dentro do grupo, pendentes primeiro.
 * @param {Item[]} items
 * @returns {Array<[Category, Item[]]>}
 */
export function groupByCategory(items) {
  /** @type {Map<Category, Item[]>} */
  const map = new Map();
  for (const it of items) {
    if (it.deleted) continue;
    const arr = map.get(it.category) ?? [];
    arr.push(it);
    map.set(it.category, arr);
  }
  return CATEGORIES.filter((c) => map.has(c)).map((c) => [
    c,
    /** @type {Item[]} */ (map.get(c)).sort((a, b) => Number(a.checked) - Number(b.checked) || a.createdAt - b.createdAt),
  ]);
}

/**
 * Texto de resumo para compartilhar no WhatsApp.
 * @param {{ name: string, budgetCents: number|null }} meta
 * @param {Item[]} items
 */
export function buildWhatsAppSummary(meta, items) {
  const t = totals(items);
  const lines = [`🛒 *${meta.name || 'Lista de compras'}*`, ''];
  for (const [cat, list] of groupByCategory(items)) {
    lines.push(`${CATEGORY_ICONS[cat]} *${cat}*`);
    for (const it of list) {
      const price = it.priceCents ? ` — ${formatMoney(subtotal(it))}` : '';
      const mark = it.checked ? '✅' : '⬜';
      lines.push(`${mark} ${it.qty}x ${it.name}${price}`);
    }
    lines.push('');
  }
  lines.push(`🧺 No carrinho: *${formatMoney(t.cart)}* (${t.checkedCount}/${t.count} itens)`);
  lines.push(`📊 Previsão total: *${formatMoney(t.forecast)}*`);
  if (meta.budgetCents) {
    const left = meta.budgetCents - t.forecast;
    lines.push(`🎯 Meta: ${formatMoney(meta.budgetCents)} — ${left >= 0 ? `sobra ${formatMoney(left)}` : `⚠️ excede ${formatMoney(-left)}`}`);
  }
  lines.push('', '_Enviado pelo Korredor_');
  return lines.join('\n');
}
