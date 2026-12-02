// @ts-check
import { CATEGORIES, CATEGORY_META } from './core/dictionary.js';
import { buildWhatsAppSummary, totals } from './core/listing.js';
import { formatMoney } from './core/money.js';
import { comparePrice } from './core/priceHistory.js';
import { decodeShareHash, HASH_PREFIX } from './core/shareLink.js';
import { Store } from './core/store.js';
import { escapeHtml } from './core/text.js';
import { Composer } from './ui/composer.js';
import { $, closeModal, openModal, refreshIcons, toast, wireAllModals } from './ui/dom.js';
import { HistoryView } from './ui/historyView.js';
import { LabelMode } from './ui/labelMode.js';
import { ListView } from './ui/listView.js';
import { SettingsView } from './ui/settingsView.js';
import { renderSummary } from './ui/summaryView.js';

export const APP_VERSION = '2.1.0';

const store = new Store(localStorage, { seedSample: true });
wireAllModals();

// ---------- Sincronização (carregada sob demanda) ----------
/** @type {import('./sync/supabase.js').SupabaseSync | null} */
let syncInstance = null;
async function getSync() {
  if (!syncInstance) {
    const { SupabaseSync } = await import('./sync/supabase.js');
    syncInstance = new SupabaseSync(store, (status, info) => settings.setStatus(status, info.peers, info.error));
  }
  return syncInstance;
}

// ---------- Views ----------
const historyView = new HistoryView(store);
const list = new ListView(store, {
  onCategory: (id) => openCategorySheet(id),
  onHistory: (key) => historyView.open(key),
});
const composer = new Composer(store);
const labelMode = new LabelMode(store);
const settings = new SettingsView(store, getSync);

// ---------- Reclassificação (aprendizado do dicionário) ----------
/** @param {string} id */
function openCategorySheet(id) {
  const it = store.getItem(id);
  if (!it) return;
  $('#category-picker-item-name').textContent = it.name;
  const grid = $('#category-picker-grid');
  grid.innerHTML = CATEGORIES.map((c) => {
    const meta = CATEGORY_META[c];
    const selected = c === it.category;
    return `<button type="button" data-cat="${escapeHtml(c)}" class="flex items-center gap-2 p-2.5 rounded-xl border text-left text-xs font-bold transition-all ${selected ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300' : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'}">
      <i data-lucide="${meta.lucide}" class="w-4 h-4 shrink-0"></i>
      <span class="truncate">${escapeHtml(c)}</span>
    </button>`;
  }).join('');
  grid.onclick = (e) => {
    const btn = /** @type {HTMLElement} */ (e.target).closest('[data-cat]');
    if (!btn) return;
    const cat = /** @type {import('./types.js').Category} */ (btn.getAttribute('data-cat'));
    closeModal('category-picker-modal');
    if (cat === it.category) return;
    store.reclassify(id, cat);
    toast(`🧠 Aprendido: "${it.name}" agora vai para ${cat}`);
  };
  openModal('category-picker-modal');
}

// ---------- Compartilhar / finalizar ----------
$('#btn-share').addEventListener('click', async () => {
  if (!store.liveItems.length) return toast('Sua lista está vazia');
  const text = buildWhatsAppSummary(store.state.meta, store.state.items);
  closeModal('menu-modal');
  if (navigator.share) {
    try { await navigator.share({ text }); return; } catch { /* fallback para clipboard */ }
  }
  try {
    await navigator.clipboard.writeText(text);
    toast('Resumo copiado! Cole no WhatsApp');
  } catch {
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  }
});

$('#btn-finish').addEventListener('click', () => {
  const inCart = store.liveItems.filter((i) => i.checked);
  if (!inCart.length) return;
  const t = totals(store.state.items);
  const pending = t.count - t.checkedCount;
  const msg = `Finalizar compra de ${inCart.length} ${inCart.length === 1 ? 'item' : 'itens'} (${formatMoney(t.cart)})?\n\n`
    + `• Os preços serão salvos no histórico\n• Itens no carrinho saem da lista`
    + (pending ? `\n• ${pending} pendente(s) continuam para a próxima` : '');
  if (!confirm(msg)) return;
  const up = inCart.filter((i) => comparePrice(store.state.priceHistory, i.key, i.priceCents)?.trend === 'up').length;
  const down = inCart.filter((i) => comparePrice(store.state.priceHistory, i.key, i.priceCents)?.trend === 'down').length;
  store.finishShopping();
  closeModal('menu-modal');
  toast(`✅ Compra salva: ${formatMoney(t.cart)}${up || down ? ` · ${up} subiram, ${down} baixaram` : ''}`, { duration: 4500 });
});

// ---------- Reatividade ----------
store.subscribe((e) => {
  if (e.scope === 'sync' || e.scope === 'dict') return;
  if (e.structural || e.scope === 'all' || e.scope === 'meta') {
    list.render();
    composer.renderChips();
  } else if (e.ids) {
    list.patch(e.ids);
  }
  renderSummary(store);
});

list.render();
composer.renderChips();
renderSummary(store);
refreshIcons();
$('#app-version').textContent = `Korredor v${APP_VERSION} · dados salvos neste aparelho`;
if (location.hash === '#etiqueta') labelMode.open();

// ---------- Importação de lista compartilhada via URL Hash ----------
async function checkSharedHash() {
  if (!location.hash.startsWith(HASH_PREFIX)) return;
  const rawHash = location.hash;
  history.replaceState(null, '', location.pathname + location.search);
  try {
    const payload = await decodeShareHash(rawHash);
    if (!payload || !payload.items.length) return;
    if (!store.liveItems.length) {
      store.importSharedList(payload, 'replace');
      toast(`🔗 Lista "${payload.meta.name}" carregada (${payload.items.length} itens)!`);
      return;
    }
    $('#import-link-summary').textContent = `Lista "${payload.meta.name}" com ${payload.items.length} ${payload.items.length === 1 ? 'item' : 'itens'}.`;
    $('#import-link-merge').onclick = () => {
      store.importSharedList(payload, 'merge');
      closeModal('import-link-modal');
      toast(`🔗 ${payload.items.length} itens mesclados à sua lista.`);
    };
    $('#import-link-replace').onclick = () => {
      store.importSharedList(payload, 'replace');
      closeModal('import-link-modal');
      toast(`🔗 Lista substituída por "${payload.meta.name}".`);
    };
    openModal('import-link-modal');
  } catch (err) {
    toast(`Não foi possível abrir o link da lista: ${/** @type {Error} */ (err).message}`);
  }
}
checkSharedHash();
addEventListener('hashchange', checkSharedHash);

addEventListener('pagehide', () => store.flush());
document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && store.flush());

if (store.state.sync.enabled) {
  getSync().then((s) => s.start()).catch((err) => settings.setStatus('error', 1, err.message));
}

// ---------- PWA: Service Worker ----------
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    const promptUpdate = (/** @type {ServiceWorker} */ worker) =>
      toast('Nova versão disponível', {
        action: 'Atualizar', duration: 15000,
        onAction: () => worker.postMessage({ type: 'SKIP_WAITING' }),
      });
    if (reg.waiting && navigator.serviceWorker.controller) promptUpdate(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const nw = reg.installing;
      nw?.addEventListener('statechange', () => {
        if (nw.state === 'installed' && navigator.serviceWorker.controller) promptUpdate(nw);
      });
    });
  }).catch((err) => console.warn('[Korredor] SW não registrado', err));

  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) return;
    reloading = true;
    store.flush();
    location.reload();
  });
}
