// @ts-check
import { CATEGORY_META } from '../core/dictionary.js';
import { groupByCategory } from '../core/listing.js';
import { formatMoney, formatMoneyInput, parseMoney } from '../core/money.js';
import { parseLine } from '../core/parser.js';
import { comparePrice, lastPrice } from '../core/priceHistory.js';
import { escapeHtml } from '../core/text.js';
import { $, closeModal, formatCurrencyInput, haptic, openModal, refreshIcons, shortDate, toast } from './dom.js';

/** @typedef {import('../core/store.js').Store} Store */
/** @typedef {import('../types.js').Item} Item */

/**
 * Modo "Leitura Rápida de Etiqueta": percorre os itens pendentes na ordem dos corredores,
 * um por vez, com campo de preço grande + comparação instantânea com a última compra.
 */
export class LabelMode {
  /** @param {Store} store */
  constructor(store) {
    this.store = store;
    this.form = /** @type {HTMLFormElement} */ ($('#label-form'));
    this.content = $('#label-content');
    /** @type {Set<string>} */
    this.skipped = new Set();
    /** @type {string|null} */
    this.currentId = null;
    this.qty = 1;

    $('#btn-label-mode').addEventListener('click', () => this.open());
    this.form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (document.activeElement?.id === 'label-extra') {
        /** @type {HTMLElement|null} */ (this.content.querySelector('[data-action="extra"]'))?.click();
      } else {
        this.confirm();
      }
    });
    this.content.addEventListener('click', (e) => this.onClick(e));
    this.content.addEventListener('input', (e) => {
      const t = /** @type {HTMLInputElement} */ (e.target);
      if (t.id === 'label-price') {
        formatCurrencyInput(t);
        this.updateHint();
      }
    });
  }

  open() {
    this.skipped.clear();
    openModal('label-modal');
    this.next();
  }

  /** @returns {Item[]} */
  pending() {
    return groupByCategory(this.store.state.items).flatMap(([, items]) => items).filter((i) => !i.checked);
  }

  next() {
    const pending = this.pending();
    let item = pending.find((i) => !this.skipped.has(i.id));
    if (!item && pending.length) {
      this.skipped.clear();
      item = pending[0];
    }
    this.currentId = item?.id ?? null;
    this.qty = item?.qty ?? 1;
    this.render(pending.length);
  }

  /** @param {number} pendingCount */
  render(pendingCount) {
    const it = this.currentId ? this.store.getItem(this.currentId) : null;
    const total = this.store.liveItems.length;
    const outOfList = `
      <details class="pt-3 border-t border-slate-200 dark:border-slate-800 text-left">
        <summary class="text-xs font-bold text-slate-500 cursor-pointer">➕ Lançar item fora da lista</summary>
        <div class="flex gap-2 mt-2">
          <input id="label-extra" type="text" placeholder="Ex.: chocolate 5,99" enterkeyhint="done" class="flex-1 px-3 py-2 bg-slate-100 dark:bg-slate-800 rounded-xl text-sm outline-none" />
          <button class="px-3.5 py-2 rounded-xl bg-slate-200 dark:bg-slate-700 text-xs font-bold" type="button" data-action="extra">Lançar</button>
        </div>
      </details>`;

    if (!it) {
      this.content.innerHTML = `
        <div class="text-center space-y-4 py-4">
          <div class="text-4xl">🎉</div>
          <p class="font-extrabold text-xl">${total ? 'Tudo no carrinho!' : 'Lista vazia'}</p>
          <button class="w-full py-3 rounded-xl bg-emerald-600 text-white font-bold text-sm" type="button" data-close>Fechar</button>
        </div>${outOfList}`;
      return;
    }

    const meta = CATEGORY_META[it.category] ?? CATEGORY_META.Outros;
    const last = lastPrice(this.store.state.priceHistory, it.key);
    this.content.innerHTML = `
      <div class="text-center space-y-3.5">
        <div class="flex items-center justify-center gap-2 text-xs text-slate-500">
          <span>${total - pendingCount + 1} de ${total}</span>
          <span class="px-2 py-0.5 rounded-lg font-bold ${meta.badgeBg}">${escapeHtml(it.category)}</span>
        </div>
        <p class="font-extrabold text-2xl leading-tight">${escapeHtml(it.name)}</p>

        <div class="inline-flex items-center bg-slate-100 dark:bg-slate-800 rounded-xl p-1">
          <button type="button" data-action="dec" aria-label="Diminuir" class="w-9 h-9 rounded-lg bg-white dark:bg-slate-700 font-bold text-lg shadow-2xs">−</button>
          <span id="label-qty" class="w-10 text-center font-extrabold text-base">${this.qty}</span>
          <button type="button" data-action="inc" aria-label="Aumentar" class="w-9 h-9 rounded-lg bg-white dark:bg-slate-700 font-bold text-lg shadow-2xs">+</button>
        </div>

        <div class="relative">
          <span class="absolute left-4 top-1/2 -translate-y-1/2 text-lg font-bold text-slate-400">R$</span>
          <input id="label-price" type="text" inputmode="decimal" enterkeyhint="done"
            aria-label="Preço da etiqueta" placeholder="${last ? formatMoneyInput(last.priceCents) : '0,00'}"
            value="${formatMoneyInput(it.priceCents)}"
            class="w-full pl-12 pr-4 py-3.5 bg-slate-100 dark:bg-slate-800 focus:bg-white dark:focus:bg-slate-950 border-2 border-transparent focus:border-emerald-500 rounded-2xl text-3xl font-extrabold text-right outline-none" />
        </div>

        <div id="label-hint" class="text-xs font-bold min-h-[1.25rem]"></div>

        <div class="grid grid-cols-3 gap-2 pt-1">
          <button class="py-3 rounded-xl bg-slate-100 dark:bg-slate-800 font-semibold text-sm" type="button" data-action="skip">Pular</button>
          <button class="col-span-2 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-md shadow-emerald-600/20" type="submit">✓ No carrinho</button>
        </div>
      </div>${outOfList}`;

    this.updateHint();
    refreshIcons();
    const price = /** @type {HTMLInputElement} */ ($('#label-price', this.content));
    requestAnimationFrame(() => { price.focus(); price.select(); });
  }

  updateHint() {
    const it = this.currentId ? this.store.getItem(this.currentId) : null;
    const hint = this.content.querySelector('#label-hint');
    const input = /** @type {HTMLInputElement|null} */ (this.content.querySelector('#label-price'));
    if (!it || !hint || !input) return;
    const cents = parseMoney(input.value);
    const cmp = comparePrice(this.store.state.priceHistory, it.key, cents);
    if (cmp) {
      const verb = cmp.trend === 'up' ? `▲ subiu ${cmp.pct}%` : cmp.trend === 'down' ? `▼ caiu ${Math.abs(cmp.pct)}%` : '= mesmo preço';
      hint.className = `text-xs font-bold min-h-[1.25rem] ${cmp.trend === 'up' ? 'text-rose-600 dark:text-rose-400' : cmp.trend === 'down' ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500'}`;
      hint.textContent = `${verb} · última: ${formatMoney(cmp.previous.priceCents)} (${shortDate(cmp.previous.at)})`;
    } else if (cents) {
      hint.className = 'text-xs font-bold min-h-[1.25rem] text-emerald-600 dark:text-emerald-400';
      hint.textContent = `Subtotal: ${formatMoney(cents * this.qty)}`;
    } else {
      hint.className = 'text-xs font-semibold min-h-[1.25rem] text-slate-400';
      const last = lastPrice(this.store.state.priceHistory, it.key);
      hint.textContent = last ? `Última compra: ${formatMoney(last.priceCents)}` : 'Digite o preço da etiqueta';
    }
  }

  confirm() {
    const it = this.currentId ? this.store.getItem(this.currentId) : null;
    if (!it) return;
    const input = /** @type {HTMLInputElement} */ ($('#label-price', this.content));
    const cents = input.value.trim() ? parseMoney(input.value) : it.priceCents;
    if (input.value.trim() && cents === null) {
      toast('Preço inválido');
      return;
    }
    haptic(15);
    this.store.updateItem(it.id, { priceCents: cents, qty: this.qty, checked: true });
    this.next();
  }

  /** @param {MouseEvent} e */
  onClick(e) {
    const t = /** @type {HTMLElement} */ (e.target).closest('[data-action],[data-close]');
    if (!t) return;
    if (t.hasAttribute('data-close')) {
      closeModal('label-modal');
      return;
    }
    const action = t.getAttribute('data-action');
    if (action === 'skip' && this.currentId) {
      this.skipped.add(this.currentId);
      this.next();
    } else if (action === 'inc' || action === 'dec') {
      this.qty = Math.max(1, Math.min(999, this.qty + (action === 'inc' ? 1 : -1)));
      $('#label-qty', this.content).textContent = String(this.qty);
      this.updateHint();
    } else if (action === 'extra') {
      const input = /** @type {HTMLInputElement} */ ($('#label-extra', this.content));
      const p = parseLine(input.value);
      if (!p) return;
      const [id] = this.store.addItems([p]);
      if (id) this.store.updateItem(id, { checked: true });
      toast(`"${p.name}" lançado no carrinho!`);
      input.value = '';
      this.next();
    }
  }
}
