// @ts-check
import { formatMoney, percentChange } from '../core/money.js';
import { priceStats } from '../core/priceHistory.js';
import { escapeHtml, normalize } from '../core/text.js';
import { $, openModal, shortDate } from './dom.js';

/** @typedef {import('../core/store.js').Store} Store */
/** @typedef {import('../types.js').PriceEntry} PriceEntry */

/** Mini-gráfico SVG da evolução de preço. @param {PriceEntry[]} entries */
function sparkline(entries) {
  if (entries.length < 2) return '';
  const w = 300, h = 38, pad = 4;
  const prices = entries.map((e) => e.priceCents);
  const min = Math.min(...prices), max = Math.max(...prices);
  const span = max - min || 1;
  const pts = entries.map((e, i) => [
    pad + (i * (w - pad * 2)) / (entries.length - 1),
    h - pad - ((e.priceCents - min) * (h - pad * 2)) / span,
  ]);
  const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const [lx, ly] = pts[pts.length - 1];
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><path d="${d}"/><circle cx="${lx}" cy="${ly}" r="3"/></svg>`;
}

export class HistoryView {
  /** @param {Store} store */
  constructor(store) {
    this.store = store;
    this.search = /** @type {HTMLInputElement} */ ($('#history-search'));
    this.content = $('#history-content');
    this.search.addEventListener('input', () => this.render());
    $('#btn-history').addEventListener('click', () => this.open());
  }

  /** @param {string} [key] */
  open(key = '') {
    const name = key ? (this.store.state.frequency[key]?.name ?? this.displayName(key)) : '';
    this.search.value = name;
    this.render();
    openModal('history-modal');
  }

  /** @param {string} key */
  displayName(key) {
    return this.store.state.frequency[key]?.name
      ?? this.store.state.items.find((i) => i.key === key)?.name
      ?? key;
  }

  render() {
    const q = normalize(this.search.value);
    const entries = Object.entries(this.store.state.priceHistory)
      .filter(([key]) => !q || key.includes(q) || normalize(this.displayName(key)).includes(q))
      .sort((a, b) => (b[1].at(-1)?.at ?? 0) - (a[1].at(-1)?.at ?? 0));

    if (!entries.length) {
      this.content.innerHTML = `<div class="text-center py-10 space-y-2 text-slate-500">
        <div class="text-3xl">📈</div>
        <p class="text-sm font-semibold">${q ? 'Nenhum produto encontrado.' : 'O histórico é criado ao finalizar uma compra.'}</p>
        <p class="text-xs">Os preços dos itens no carrinho são salvos para comparar na próxima ida ao mercado.</p>
      </div>`;
      return;
    }

    this.content.innerHTML = entries.map(([key, list]) => {
      const st = /** @type {NonNullable<ReturnType<typeof priceStats>>} */ (priceStats(this.store.state.priceHistory, key));
      const prev = list.length > 1 ? list[list.length - 2] : null;
      const pct = prev ? percentChange(prev.priceCents, st.last.priceCents) : 0;
      const trend = !prev || pct === 0
        ? ''
        : pct > 0
          ? `<span class="px-1.5 py-0.5 rounded-md text-[11px] font-bold bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">▲ ${pct}%</span>`
          : `<span class="px-1.5 py-0.5 rounded-md text-[11px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">▼ ${Math.abs(pct)}%</span>`;

      return `<article class="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2">
        <header class="flex items-center justify-between gap-2 font-bold text-sm">
          <span>${escapeHtml(this.displayName(key))}</span>
          <span class="flex items-center gap-1.5">${formatMoney(st.last.priceCents)} ${trend}</span>
        </header>
        ${sparkline(list)}
        <div class="flex gap-3 flex-wrap text-[11px] font-semibold text-slate-500">
          <span>Mín ${formatMoney(st.min)}</span><span>Máx ${formatMoney(st.max)}</span>
          <span>Média ${formatMoney(st.avg)}</span><span>${st.count} compra${st.count > 1 ? 's' : ''}</span>
        </div>
        <div class="flex gap-1.5 flex-wrap text-[11px]">${list.slice(-8).reverse().map((e) =>
          `<span class="px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700">${shortDate(e.at)}: ${formatMoney(e.priceCents)}</span>`).join('')}</div>
      </article>`;
    }).join('');
  }
}
