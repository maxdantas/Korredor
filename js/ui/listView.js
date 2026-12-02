// @ts-check
import { CATEGORIES, CATEGORY_META } from '../core/dictionary.js';
import { groupByCategory, subtotal } from '../core/listing.js';
import { formatMoney, formatMoneyInput, parseMoney } from '../core/money.js';
import { comparePrice, lastPrice } from '../core/priceHistory.js';
import { escapeHtml } from '../core/text.js';
import { $, formatCurrencyInput, haptic, preservingFocus, refreshIcons, shortDate, toast } from './dom.js';

/** @typedef {import('../core/store.js').Store} Store */
/** @typedef {import('../types.js').Item} Item */
/** @typedef {import('../types.js').Category} Category */

/**
 * Badge de comparação "última compra vs hoje".
 * @param {Store} store
 * @param {Item} it
 */
export function compareBadge(store, it) {
  const cmp = comparePrice(store.state.priceHistory, it.key, it.priceCents);
  if (cmp) {
    const when = shortDate(cmp.previous.at);
    if (cmp.trend === 'same') {
      return {
        cls: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
        text: `= mesmo preço de ${when}`,
      };
    }
    const isUp = cmp.trend === 'up';
    const arrow = isUp ? '▲' : '▼';
    return {
      cls: isUp
        ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
        : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
      text: `${arrow} ${Math.abs(cmp.pct)}% (${cmp.diffCents > 0 ? '+' : '−'}${formatMoney(Math.abs(cmp.diffCents))}) vs ${formatMoney(cmp.previous.priceCents)} em ${when}`,
    };
  }
  const last = lastPrice(store.state.priceHistory, it.key);
  if (last) {
    return {
      cls: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
      text: `Última compra: ${formatMoney(last.priceCents)} em ${shortDate(last.at)}`,
    };
  }
  return { cls: '', text: '' };
}

/**
 * @param {Store} store
 * @param {Item} it
 */
function itemHtml(store, it) {
  const meta = CATEGORY_META[it.category] ?? CATEGORY_META.Outros;
  const last = lastPrice(store.state.priceHistory, it.key);
  const badge = compareBadge(store, it);
  const sub = subtotal(it);
  const hasPrice = Boolean(it.priceCents && it.priceCents > 0);

  return `
  <div data-id="${escapeHtml(it.id)}" class="group relative bg-white dark:bg-slate-900 rounded-2xl p-3 border transition-all ${it.checked ? 'border-emerald-200/80 dark:border-emerald-900/50 bg-emerald-50/30 dark:bg-emerald-950/10' : 'border-slate-200/90 dark:border-slate-800 shadow-2xs'}">
    <div class="flex items-start justify-between gap-2">
      <button type="button" data-action="toggle" aria-pressed="${it.checked}" class="flex items-start gap-3 flex-1 text-left pt-0.5 active:scale-[0.99] transition-transform min-w-0">
        <div class="w-6 h-6 rounded-lg border-2 flex items-center justify-center shrink-0 transition-colors ${it.checked ? 'bg-emerald-600 border-emerald-600 text-white' : 'border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800'}">
          ${it.checked ? '<i data-lucide="check" class="w-4 h-4 stroke-[3]"></i>' : ''}
        </div>
        <span data-action="rename" title="Toque duplo para renomear" class="font-semibold text-sm sm:text-base leading-snug break-words ${it.checked ? 'line-through text-slate-400 dark:text-slate-500' : 'text-slate-800 dark:text-slate-100'}">${escapeHtml(it.name)}</span>
      </button>

      <div class="flex items-center gap-1 shrink-0">
        <button type="button" data-action="category" title="Trocar corredor/categoria" class="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold ${meta.badgeBg} opacity-90 hover:opacity-100 active:scale-95 transition-all">
          <span>${escapeHtml(it.category)}</span>
          <i data-lucide="chevrons-up-down" class="w-3 h-3"></i>
        </button>
        <button type="button" data-action="delete" title="Remover item" aria-label="Remover ${escapeHtml(it.name)}" class="p-1.5 -mr-1 rounded-lg text-slate-300 hover:text-rose-500 hover:bg-rose-50 dark:text-slate-600 dark:hover:text-rose-400 dark:hover:bg-rose-950/50 transition-colors">
          <i data-lucide="trash-2" class="w-4 h-4"></i>
        </button>
      </div>
    </div>

    <div class="mt-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2">
      <div class="flex items-center bg-slate-100 dark:bg-slate-800 rounded-xl p-0.5">
        <button type="button" data-action="dec" aria-label="Diminuir" class="w-8 h-8 flex items-center justify-center rounded-lg bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200 shadow-2xs active:scale-90 font-bold text-base">−</button>
        <span data-role="qty" class="w-8 text-center text-xs font-extrabold text-slate-800 dark:text-slate-100">${it.qty}</span>
        <button type="button" data-action="inc" aria-label="Aumentar" class="w-8 h-8 flex items-center justify-center rounded-lg bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200 shadow-2xs active:scale-90 font-bold text-base">+</button>
      </div>

      <div class="flex items-center gap-1.5">
        <span class="text-xs font-bold text-slate-400">×</span>
        <div class="relative w-24 sm:w-28">
          <span class="absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-400">R$</span>
          <input
            data-field="price"
            type="text"
            inputmode="decimal"
            enterkeyhint="next"
            aria-label="Preço unitário de ${escapeHtml(it.name)}"
            value="${formatMoneyInput(it.priceCents)}"
            placeholder="${last ? formatMoneyInput(last.priceCents) : '0,00'}"
            class="w-full h-9 pl-7 pr-2 bg-slate-100 dark:bg-slate-800 focus:bg-white dark:focus:bg-slate-950 border border-transparent focus:border-emerald-500 rounded-xl text-xs sm:text-sm font-bold text-right text-slate-800 dark:text-slate-100 outline-none transition-all"
          />
        </div>
      </div>

      <div class="text-right min-w-[74px]">
        <div class="text-[10px] font-semibold text-slate-400 uppercase leading-none">Subtotal</div>
        <div data-role="subtotal" class="${hasPrice ? 'text-sm font-extrabold text-emerald-600 dark:text-emerald-400' : 'text-xs font-medium text-slate-400'} mt-0.5">
          ${hasPrice ? formatMoney(sub) : 'Sem preço'}
        </div>
      </div>
    </div>

    <button type="button" data-action="history" data-role="compare" ${badge.text ? '' : 'hidden'} class="mt-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-semibold ${badge.cls}">
      ${escapeHtml(badge.text)}
    </button>
  </div>`;
}

export class ListView {
  /**
   * @param {Store} store
   * @param {{ onCategory: (id: string) => void, onHistory: (key: string) => void }} hooks
   */
  constructor(store, hooks) {
    this.store = store;
    this.hooks = hooks;
    this.el = $('#shopping-list-container');
    /** @type {'all'|'pending'|'cart'} */
    this.filterStatus = 'all';
    /** @type {'all'|Category} */
    this.filterCategory = 'all';

    this.el.addEventListener('click', (e) => this.onClick(e));
    this.el.addEventListener('input', (e) => this.onInput(e));
    this.el.addEventListener('focusin', (e) => {
      const t = /** @type {HTMLInputElement} */ (e.target);
      if (t.dataset?.field === 'price') t.select();
    });
    this.el.addEventListener('focusout', (e) => this.onBlur(e));
    this.el.addEventListener('keydown', (e) => this.onKeyDown(e));

    document.querySelectorAll('[data-status]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.filterStatus = /** @type {'all'|'pending'|'cart'} */ (btn.getAttribute('data-status') ?? 'all');
        this.render();
      });
    });

    $('#category-pills').addEventListener('click', (e) => {
      const btn = /** @type {HTMLElement} */ (e.target).closest('[data-filter-cat]');
      if (!btn) return;
      this.filterCategory = /** @type {'all'|Category} */ (btn.getAttribute('data-filter-cat') ?? 'all');
      this.render();
    });

    $('#btn-clear-sample').addEventListener('click', () => {
      this.store.clearExamples();
      toast('Exemplos removidos!');
    });
  }

  renderFilters() {
    const live = this.store.liveItems;
    const total = live.length;
    const inCart = live.filter((i) => i.checked).length;
    const pending = total - inCart;

    $('#count-all').textContent = String(total);
    $('#count-pending').textContent = String(pending);
    $('#count-cart').textContent = String(inCart);

    /** @type {Array<'all'|'pending'|'cart'>} */ (['all', 'pending', 'cart']).forEach((tab) => {
      const btn = $(`#tab-${tab}`);
      btn.className = this.filterStatus === tab
        ? 'px-3 py-1.5 rounded-lg text-xs font-bold transition-all bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
        : 'px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-400 transition-all hover:text-slate-900 dark:hover:text-slate-200';
    });

    /** @type {Record<string, number>} */
    const counts = {};
    for (const it of live) counts[it.category] = (counts[it.category] || 0) + 1;

    let pills = `<button type="button" data-filter-cat="all" class="shrink-0 px-3 py-1.5 rounded-full text-xs font-bold transition-all ${this.filterCategory === 'all' ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800'}">Todas</button>`;
    for (const cat of CATEGORIES) {
      const count = counts[cat] || 0;
      if (!count && this.filterCategory !== cat) continue;
      const active = this.filterCategory === cat;
      pills += `<button type="button" data-filter-cat="${escapeHtml(cat)}" class="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all ${active ? 'bg-emerald-600 text-white shadow-xs' : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800'}">
        <span>${escapeHtml(cat)}</span>
        <span class="text-[10px] px-1.5 py-0.2 rounded-full ${active ? 'bg-emerald-700 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}">${count}</span>
      </button>`;
    }
    $('#category-pills').innerHTML = pills;

    const hasExamples = live.some((i) => i.id.startsWith('ex-'));
    $('#sample-banner').classList.toggle('hidden', !hasExamples);
  }

  render() {
    this.renderFilters();
    preservingFocus(this.el, () => {
      const filtered = this.store.liveItems.filter((it) => {
        if (this.filterStatus === 'pending' && it.checked) return false;
        if (this.filterStatus === 'cart' && !it.checked) return false;
        if (this.filterCategory !== 'all' && it.category !== this.filterCategory) return false;
        return true;
      });

      const groups = groupByCategory(filtered);
      if (!groups.length) {
        this.el.innerHTML = `
          <div class="bg-white dark:bg-slate-900 rounded-3xl p-8 text-center border border-slate-200/80 dark:border-slate-800 space-y-3">
            <div class="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 mx-auto flex items-center justify-center">
              <i data-lucide="shopping-bag" class="w-7 h-7"></i>
            </div>
            <div class="space-y-1">
              <h3 class="font-bold text-base text-slate-800 dark:text-slate-200">Nenhum item por aqui</h3>
              <p class="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto">Adicione produtos acima ou cole sua lista do WhatsApp para começar a somar.</p>
            </div>
          </div>`;
        refreshIcons();
        return;
      }

      this.el.innerHTML = groups.map(([cat, items]) => {
        const meta = CATEGORY_META[cat] ?? CATEGORY_META.Outros;
        const catSub = items.reduce((s, i) => s + subtotal(i), 0);
        return `
          <div class="space-y-2">
            <div class="flex items-center justify-between px-1">
              <div class="flex items-center gap-2">
                <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold ${meta.badgeBg}">
                  <i data-lucide="${meta.lucide}" class="w-3.5 h-3.5"></i>
                  ${escapeHtml(meta.full)}
                </span>
                <span class="text-xs font-semibold text-slate-400">${items.length}</span>
              </div>
              ${catSub > 0 ? `<span class="text-xs font-bold text-slate-500 dark:text-slate-400">${formatMoney(catSub)}</span>` : ''}
            </div>
            <div class="space-y-2">${items.map((it) => itemHtml(this.store, it)).join('')}</div>
          </div>`;
      }).join('');
      refreshIcons();
    });
  }

  /** Atualiza somente valores (qtd, subtotal, comparação) sem recriar o DOM. @param {string[]} ids */
  patch(ids) {
    for (const id of ids) {
      const it = this.store.getItem(id);
      const card = this.el.querySelector(`[data-id="${CSS.escape(id)}"]`);
      if (!it || !card) continue;
      /** @type {HTMLElement} */ (card.querySelector('[data-role="qty"]')).textContent = String(it.qty);
      const subEl = /** @type {HTMLElement} */ (card.querySelector('[data-role="subtotal"]'));
      const hasPrice = Boolean(it.priceCents && it.priceCents > 0);
      subEl.textContent = hasPrice ? formatMoney(subtotal(it)) : 'Sem preço';
      subEl.className = `${hasPrice ? 'text-sm font-extrabold text-emerald-600 dark:text-emerald-400' : 'text-xs font-medium text-slate-400'} mt-0.5`;

      const badge = compareBadge(this.store, it);
      const cmp = /** @type {HTMLElement} */ (card.querySelector('[data-role="compare"]'));
      cmp.hidden = !badge.text;
      cmp.className = `mt-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-semibold ${badge.cls}`;
      cmp.textContent = badge.text;

      const input = /** @type {HTMLInputElement} */ (card.querySelector('[data-field="price"]'));
      if (document.activeElement !== input) input.value = formatMoneyInput(it.priceCents);
    }
  }

  /** @param {Event} e */
  idOf(e) {
    return /** @type {HTMLElement} */ (e.target).closest('[data-id]')?.getAttribute('data-id') ?? null;
  }

  /** @param {MouseEvent} e */
  onClick(e) {
    const btn = /** @type {HTMLElement} */ (e.target).closest('[data-action]');
    const id = this.idOf(e);
    if (!btn || !id) return;
    const it = this.store.getItem(id);
    if (!it) return;
    switch (btn.getAttribute('data-action')) {
      case 'toggle': haptic(); this.store.toggleChecked(id); break;
      case 'inc': haptic(5); this.store.changeQty(id, +1); break;
      case 'dec': haptic(5); this.store.changeQty(id, -1); break;
      case 'category': this.hooks.onCategory(id); break;
      case 'history': this.hooks.onHistory(it.key); break;
      case 'delete':
        this.store.removeItem(id);
        toast(`"${it.name}" removido`, { action: 'Desfazer', onAction: () => this.store.updateItem(id, { deleted: false }) });
        break;
    }
  }

  /** @param {Event} e */
  onInput(e) {
    const input = /** @type {HTMLInputElement} */ (e.target);
    if (input.dataset.field !== 'price') return;
    formatCurrencyInput(input);
    const id = this.idOf(e);
    if (!id) return;
    const cents = parseMoney(input.value);
    this.store.setPrice(id, cents);
  }

  /** @param {FocusEvent} e */
  onBlur(e) {
    const input = /** @type {HTMLInputElement} */ (e.target);
    if (input.dataset.field !== 'price') return;
    const it = this.store.getItem(this.idOf(e) ?? '');
    if (it) input.value = formatMoneyInput(it.priceCents);
  }

  /** Enter no preço pula para o próximo item. @param {KeyboardEvent} e */
  onKeyDown(e) {
    const input = /** @type {HTMLInputElement} */ (e.target);
    if (e.key !== 'Enter' || input.dataset.field !== 'price') return;
    e.preventDefault();
    const all = /** @type {HTMLInputElement[]} */ ([...this.el.querySelectorAll('[data-field="price"]')]);
    const next = all[all.indexOf(input) + 1];
    if (next) next.focus(); else input.blur();
  }
}
