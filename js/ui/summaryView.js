// @ts-check
import { totals } from '../core/listing.js';
import { formatMoney } from '../core/money.js';
import { $ } from './dom.js';

/** @typedef {import('../core/store.js').Store} Store */

/** @param {Store} store */
export function renderSummary(store) {
  const t = totals(store.state.items);
  $('#total-in-cart').textContent = formatMoney(t.cart);
  $('#total-estimated').textContent = formatMoney(t.forecast);
  $('#footer-progress-badge').textContent = `${t.checkedCount}/${t.count}`;
  /** @type {HTMLButtonElement} */ ($('#btn-finish')).disabled = t.checkedCount === 0;

  const budget = store.state.meta.budgetCents;
  const pill = $('#budget-pill-text');
  const wrapper = $('#budget-bar-wrapper');

  if (budget && budget > 0) {
    pill.textContent = `Meta: ${formatMoney(budget)}`;
    wrapper.classList.remove('hidden');

    const pct = Math.min(100, (t.cart / budget) * 100);
    const diff = budget - t.cart;
    const bar = $('#budget-progress-bar');
    const statusLabel = $('#budget-status-label');
    const remLabel = $('#budget-remaining-label');

    bar.style.width = `${pct.toFixed(1)}%`;
    statusLabel.textContent = `Meta: ${formatMoney(budget)} (${Math.round((t.cart / budget) * 100)}%)`;

    if (diff < 0) {
      bar.className = 'h-full bg-rose-500 transition-all duration-300 rounded-full';
      remLabel.textContent = `Passou ${formatMoney(Math.abs(diff))}`;
      remLabel.className = 'text-rose-600 dark:text-rose-400 font-bold';
    } else if (pct >= 80) {
      bar.className = 'h-full bg-amber-500 transition-all duration-300 rounded-full';
      remLabel.textContent = `Restam ${formatMoney(diff)}`;
      remLabel.className = 'text-amber-600 dark:text-amber-400 font-bold';
    } else {
      bar.className = 'h-full bg-emerald-500 transition-all duration-300 rounded-full';
      remLabel.textContent = `Restam ${formatMoney(diff)}`;
      remLabel.className = 'text-emerald-600 dark:text-emerald-400 font-bold';
    }
  } else {
    pill.textContent = 'Definir Meta';
    wrapper.classList.add('hidden');
  }

  const listName = store.state.meta.name || 'Korredor';
  $('#list-name').textContent = listName === 'Lista de compras' ? 'Korredor' : listName;
  document.title = `${formatMoney(t.cart)} · Korredor`;
}
