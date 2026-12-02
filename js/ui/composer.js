// @ts-check
import { categorize } from '../core/categorizer.js';
import { CATEGORIES, CATEGORY_META } from '../core/dictionary.js';
import { formatMoney, parseMoney } from '../core/money.js';
import { parseLine, parseList } from '../core/parser.js';
import { lastPrice } from '../core/priceHistory.js';
import { suggest } from '../core/suggestions.js';
import { escapeHtml } from '../core/text.js';
import { $, closeModal, formatCurrencyInput, haptic, openModal, toast } from './dom.js';

/** @typedef {import('../core/store.js').Store} Store */
/** @typedef {import('../types.js').Category} Category */

/**
 * Formulário de adição rápida com autocomplete inteligente, auto-detecção de corredor,
 * chips "Sempre leva" e modal de colagem do WhatsApp com prévia colorida.
 */
export class Composer {
  /** @param {Store} store */
  constructor(store) {
    this.store = store;
    this.form = /** @type {HTMLFormElement} */ ($('#add-form'));
    this.input = /** @type {HTMLInputElement} */ ($('#item-name'));
    this.catSelect = /** @type {HTMLSelectElement} */ ($('#item-category'));
    this.qtyInput = /** @type {HTMLInputElement} */ ($('#item-qty'));
    this.priceInput = /** @type {HTMLInputElement} */ ($('#item-price'));
    this.listbox = $('#suggest-list');
    this.chips = $('#freq-chips');
    this.activeIndex = -1;
    /** @type {ReturnType<typeof suggest>} */
    this.current = [];

    this.populateCategorySelect();

    this.form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (this.activeIndex >= 0 && this.current[this.activeIndex]) this.pick(this.activeIndex);
      else this.addFromInput();
    });

    this.input.addEventListener('input', () => {
      this.autoSelectCategory();
      this.updateSuggestions();
    });
    this.input.addEventListener('focus', () => this.updateSuggestions());
    this.input.addEventListener('keydown', (e) => this.onKey(e));
    this.input.addEventListener('blur', () => setTimeout(() => this.closeSuggestions(), 150));

    $('#form-qty-dec').addEventListener('click', () => this.adjustQty(-1));
    $('#form-qty-inc').addEventListener('click', () => this.adjustQty(+1));
    this.priceInput.addEventListener('input', () => formatCurrencyInput(this.priceInput));

    this.listbox.addEventListener('pointerdown', (e) => {
      const li = /** @type {HTMLElement} */ (e.target).closest('li[data-index]');
      if (!li) return;
      e.preventDefault();
      this.pick(Number(li.getAttribute('data-index')));
    });

    this.chips.addEventListener('click', (e) => {
      const chip = /** @type {HTMLElement} */ (e.target).closest('[data-name]');
      if (!chip) return;
      haptic();
      const name = chip.getAttribute('data-name') ?? '';
      this.store.addItems([{ name, qty: 1, priceCents: null }]);
      toast(`"${name}" adicionado!`);
    });

    this.setupPasteDialog();
  }

  populateCategorySelect() {
    this.catSelect.innerHTML = CATEGORIES.map((c) =>
      `<option value="${escapeHtml(c)}">${escapeHtml(CATEGORY_META[c].full)}</option>`).join('');
  }

  /** @param {number} delta */
  adjustQty(delta) {
    const val = Math.max(1, Math.min(999, (parseInt(this.qtyInput.value, 10) || 1) + delta));
    this.qtyInput.value = String(val);
  }

  autoSelectCategory() {
    const val = this.input.value.trim();
    if (val.length < 3) return;
    const guessed = categorize(val, this.store.state.userDict).category;
    if (guessed !== 'Outros') this.catSelect.value = guessed;
  }

  inListKeys() {
    return new Set(this.store.liveItems.map((i) => i.key));
  }

  addFromInput() {
    const text = this.input.value.trim();
    if (!text) return;
    const formQty = Math.max(1, Math.min(999, parseInt(this.qtyInput.value, 10) || 1));
    const formPrice = parseMoney(this.priceInput.value);
    const chosenCat = /** @type {Category} */ (this.catSelect.value);

    if (/[,;\n]/.test(text)) {
      const parsed = parseList(text);
      if (!parsed.length) return;
      haptic();
      this.store.addItems(parsed);
      toast(`${parsed.length} itens adicionados!`);
    } else {
      const p = parseLine(text);
      if (!p) return;
      const qty = p.qty > 1 ? p.qty : formQty;
      const priceCents = p.priceCents ?? formPrice;
      const autoCat = categorize(p.name, this.store.state.userDict).category;
      const category = chosenCat !== 'Outros' || autoCat === 'Outros' ? chosenCat : autoCat;
      haptic();
      this.store.addItems([{ name: p.name, qty, priceCents, category }]);
      toast(`"${p.name}" adicionado!`);
    }

    this.input.value = '';
    this.qtyInput.value = '1';
    this.priceInput.value = '';
    this.updateSuggestions();
    this.input.focus();
  }

  /** @param {number} index */
  pick(index) {
    const s = this.current[index];
    if (!s) return;
    const typed = parseLine(this.input.value);
    const formQty = Math.max(1, Math.min(999, parseInt(this.qtyInput.value, 10) || 1));
    const formPrice = parseMoney(this.priceInput.value);
    this.store.addItems([{
      name: s.name,
      qty: typed && typed.qty > 1 ? typed.qty : formQty,
      priceCents: typed?.priceCents ?? formPrice,
      category: s.category,
    }]);
    haptic();
    this.input.value = '';
    this.qtyInput.value = '1';
    this.priceInput.value = '';
    this.updateSuggestions();
    toast(`"${s.name}" adicionado!`);
  }

  updateSuggestions() {
    const query = parseLine(this.input.value)?.name ?? '';
    if (!query) {
      this.closeSuggestions();
      return;
    }
    this.current = suggest(this.store.state.frequency, query, { exclude: this.inListKeys(), limit: 6 });
    this.activeIndex = -1;
    if (!this.current.length) {
      this.closeSuggestions();
      return;
    }
    const history = this.store.state.priceHistory;
    this.listbox.innerHTML = this.current.map((s, i) => {
      const lp = lastPrice(history, s.key);
      const meta = CATEGORY_META[s.category] ?? CATEGORY_META.Outros;
      return `<li role="option" id="sg-${i}" data-index="${i}" aria-selected="false" class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 aria-selected:bg-emerald-50 dark:aria-selected:bg-emerald-950/60">
        <div class="min-w-0">
          <div class="text-sm font-semibold truncate">${escapeHtml(s.name)}</div>
          <span class="inline-block px-1.5 py-0.5 rounded-md text-[10px] font-bold ${meta.badgeBg}">${escapeHtml(s.category)}</span>
        </div>
        <div class="text-right text-[11px] text-slate-500 shrink-0">
          ${lp ? `<div class="font-bold text-slate-700 dark:text-slate-300">${formatMoney(lp.priceCents)}</div>` : ''}
          <div>${s.count}× comprado</div>
        </div>
      </li>`;
    }).join('');
    this.listbox.hidden = false;
    this.input.setAttribute('aria-expanded', 'true');
  }

  closeSuggestions() {
    this.listbox.hidden = true;
    this.input.setAttribute('aria-expanded', 'false');
    this.input.removeAttribute('aria-activedescendant');
    this.activeIndex = -1;
  }

  /** @param {KeyboardEvent} e */
  onKey(e) {
    if (this.listbox.hidden) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = this.current.length;
      this.activeIndex = (this.activeIndex + (e.key === 'ArrowDown' ? 1 : -1) + n) % n;
      this.listbox.querySelectorAll('li').forEach((li, i) => li.setAttribute('aria-selected', String(i === this.activeIndex)));
      this.input.setAttribute('aria-activedescendant', `sg-${this.activeIndex}`);
    } else if (e.key === 'Escape') {
      this.closeSuggestions();
    }
  }

  /** Chips com os produtos mais frequentes que ainda não estão na lista. */
  renderChips() {
    const top = suggest(this.store.state.frequency, '', { exclude: this.inListKeys(), limit: 10 })
      .filter((s) => s.count >= 2);
    this.chips.innerHTML = top.length
      ? `<span class="shrink-0 text-[11px] font-semibold text-slate-400">Sempre leva:</span>` + top.map((s) =>
        `<button type="button" data-name="${escapeHtml(s.name)}" class="shrink-0 px-2.5 py-1 rounded-full text-xs font-semibold border border-dashed border-slate-300 dark:border-slate-700 hover:border-emerald-500 bg-slate-50 dark:bg-slate-800/60">+ ${escapeHtml(s.name)}</button>`).join('')
      : '';
  }

  setupPasteDialog() {
    const text = /** @type {HTMLTextAreaElement} */ ($('#whatsapp-textarea'));
    const box = $('#whatsapp-preview-box');
    const preview = $('#whatsapp-preview-list');
    const countEl = $('#whatsapp-preview-count');
    const confirm = /** @type {HTMLButtonElement} */ ($('#paste-confirm'));

    const refresh = () => {
      const items = parseList(text.value);
      confirm.disabled = !items.length;
      box.classList.toggle('hidden', !items.length);
      countEl.textContent = `${items.length} ${items.length === 1 ? 'item detectado' : 'itens detectados'}`;
      preview.innerHTML = items.map((p) => {
        const cat = categorize(p.name, this.store.state.userDict).category;
        const meta = CATEGORY_META[cat] ?? CATEGORY_META.Outros;
        return `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-semibold ${meta.badgeBg}">
          <span>${p.qty > 1 ? `${p.qty}× ` : ''}${escapeHtml(p.name)}${p.priceCents ? ' · ' + formatMoney(p.priceCents) : ''}</span>
          <span class="opacity-70">(${escapeHtml(cat)})</span>
        </span>`;
      }).join('');
    };

    $('#btn-paste').addEventListener('click', () => {
      text.value = '';
      refresh();
      openModal('whatsapp-modal');
      setTimeout(() => text.focus(), 80);
    });
    text.addEventListener('input', refresh);
    $('#paste-from-clipboard').addEventListener('click', async () => {
      try {
        text.value = await navigator.clipboard.readText();
        refresh();
      } catch {
        toast('Sem permissão — cole manualmente.');
      }
    });
    confirm.addEventListener('click', () => {
      const items = parseList(text.value);
      if (!items.length) return;
      this.store.addItems(items);
      closeModal('whatsapp-modal');
      toast(`${items.length} ${items.length === 1 ? 'item importado' : 'itens importados'}!`);
    });
  }
}
