// @ts-check
import { CATEGORY_META } from '../core/dictionary.js';
import { formatMoney, formatMoneyInput, parseMoney } from '../core/money.js';
import { buildShareUrl, encodeShareHash } from '../core/shareLink.js';
import { shareCode } from '../core/sync-merge.js';
import { escapeHtml } from '../core/text.js';
import { $, closeModal, formatCurrencyInput, openModal, toast } from './dom.js';

/** @typedef {import('../core/store.js').Store} Store */
/** @typedef {import('../sync/supabase.js').SupabaseSync} SupabaseSync */
/** @typedef {import('../sync/supabase.js').SyncStatus} SyncStatus */

const STATUS_LABEL = /** @type {Record<SyncStatus, string>} */ ({
  off: 'Desligado', connecting: 'Conectando…', online: 'Ao vivo', offline: 'Offline', error: 'Erro',
});

export class SettingsView {
  /**
   * @param {Store} store
   * @param {() => Promise<SupabaseSync>} getSync
   */
  constructor(store, getSync) {
    this.store = store;
    this.getSync = getSync;
    /** @type {any} */
    this.installPrompt = null;

    this.applyTheme();
    $('#btn-menu').addEventListener('click', () => openModal('menu-modal'));

    $('#list-name').addEventListener('click', () => {
      const name = prompt('Nome da lista', store.state.meta.name);
      if (name !== null && name.trim()) store.updateMeta({ name: name.trim().slice(0, 60) });
    });

    this.setupBudget();
    this.setupSync();
    this.setupDictionary();
    this.setupBackup();
    this.setupApp();
  }

  applyTheme() {
    const dark = Boolean(this.store.state.darkMode);
    document.documentElement.classList.toggle('dark', dark);
    document.documentElement.classList.toggle('light', !dark);
    $('#theme-label').textContent = dark ? 'Alternar Tema Claro' : 'Alternar Tema Escuro';
  }

  // ---------- Meta de Orçamento ----------
  setupBudget() {
    const input = /** @type {HTMLInputElement} */ ($('#budget-input'));
    input.addEventListener('input', () => formatCurrencyInput(input));

    $('#btn-budget').addEventListener('click', () => {
      input.value = this.store.state.meta.budgetCents ? formatMoneyInput(this.store.state.meta.budgetCents) : '';
      openModal('budget-modal');
      setTimeout(() => input.focus(), 80);
    });
    $('#budget-save').addEventListener('click', () => {
      const cents = parseMoney(input.value);
      this.store.updateMeta({ budgetCents: cents && cents > 0 ? cents : null });
      closeModal('budget-modal');
      toast(cents && cents > 0 ? `Meta definida: ${formatMoney(cents)}` : 'Meta removida');
    });
    $('#budget-clear').addEventListener('click', () => {
      this.store.updateMeta({ budgetCents: null });
      closeModal('budget-modal');
      toast('Meta removida');
    });
  }

  // ---------- Sincronização ----------
  setupSync() {
    const url = /** @type {HTMLInputElement} */ ($('#sync-url'));
    const key = /** @type {HTMLInputElement} */ ($('#sync-key'));
    const code = /** @type {HTMLInputElement} */ ($('#sync-code'));

    const openSync = () => {
      const { sync } = this.store.state;
      url.value = sync.url;
      key.value = sync.anonKey;
      code.value = sync.code;
      closeModal('menu-modal');
      openModal('sync-modal');
    };

    $('#btn-open-sync').addEventListener('click', openSync);
    $('#sync-chip').addEventListener('click', openSync);
    $('#sync-generate').addEventListener('click', () => { code.value = shareCode(10); });

    $('#sync-connect').addEventListener('click', async () => {
      const sync = await this.getSync();
      if (this.store.state.sync.enabled) {
        await sync.stop();
        this.store.updateSync({ enabled: false });
        toast('Sincronização desligada.');
        return;
      }
      const cleanCode = code.value.trim().toUpperCase().replace(/\s/g, '');
      if (cleanCode.length < 8) return toast('Use um código com pelo menos 8 caracteres (toque em Gerar).');
      const changingList = cleanCode !== this.store.state.sync.code;
      this.store.updateSync({ url: url.value.trim().replace(/\/$/, ''), anonKey: key.value.trim(), code: cleanCode, enabled: true });
      if (changingList) this.store.markAllDirty();
      try {
        await sync.start();
        toast('Conectado! Compartilhe o código com quem vai ao mercado.');
      } catch (err) {
        this.store.updateSync({ enabled: false });
        this.setStatus('error', 1, /** @type {Error} */ (err).message);
      }
    });

    $('#sync-share').addEventListener('click', async () => {
      const c = code.value.trim() || this.store.state.sync.code;
      if (!c) return toast('Gere um código primeiro.');
      const text = `Entra na minha lista do Korredor 🛒\nCódigo: ${c}`;
      try {
        if (navigator.share) await navigator.share({ title: 'Korredor', text });
        else {
          await navigator.clipboard.writeText(c);
          toast('Código copiado!');
        }
      } catch { /* cancelado */ }
    });
  }

  /**
   * @param {SyncStatus} status
   * @param {number} peers
   * @param {string} [error]
   */
  setStatus(status, peers, error) {
    const chip = $('#sync-chip');
    chip.hidden = status === 'off';
    const dot = $('.dot', chip);
    dot.className = `dot w-2 h-2 rounded-full ${
      status === 'online' ? 'bg-emerald-500'
        : status === 'connecting' ? 'bg-amber-400 animate-pulse'
          : status === 'offline' ? 'bg-amber-500' : 'bg-rose-500'
    }`;
    $('.label', chip).textContent = status === 'online' && peers > 1 ? `${peers} ao vivo` : STATUS_LABEL[status];
    $('#sync-connect').textContent = this.store.state.sync.enabled ? 'Desconectar' : 'Conectar';
    $('#sync-status-text').textContent = error
      ? `⚠️ ${error}`
      : status === 'online'
        ? `🟢 Conectado à lista ${this.store.state.sync.code}${peers > 1 ? ` · ${peers} pessoas agora` : ''}`
        : status === 'offline' ? '🟠 Sem internet — alterações serão enviadas ao reconectar.' : '';
  }

  // ---------- Dicionário aprendido ----------
  setupDictionary() {
    $('#btn-open-dict').addEventListener('click', () => {
      closeModal('menu-modal');
      this.renderDictionary();
      openModal('dict-modal');
    });
    $('#dict-list').addEventListener('click', (e) => {
      const btn = /** @type {HTMLElement} */ (e.target).closest('[data-forget]');
      if (!btn) return;
      this.store.forgetLearned(btn.getAttribute('data-forget') ?? '');
      this.renderDictionary();
    });
    $('#btn-recategorize').addEventListener('click', () => {
      this.store.recategorizeAll();
      toast('Categorias reaplicadas.');
    });
  }

  renderDictionary() {
    const entries = Object.entries(this.store.state.userDict).sort((a, b) => a[0].localeCompare(b[0]));
    $('#dict-list').innerHTML = entries.length
      ? entries.map(([k, cat]) => {
          const meta = CATEGORY_META[cat] ?? CATEGORY_META.Outros;
          return `<li class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold">
            <span class="truncate">${escapeHtml(k)} → <span class="px-1.5 py-0.5 rounded-md ${meta.badgeBg}">${escapeHtml(cat)}</span></span>
            <button type="button" data-forget="${escapeHtml(k)}" class="text-rose-500 font-bold px-2 py-1">Esquecer</button>
          </li>`;
        }).join('')
      : '<li class="text-xs text-slate-500 py-4 text-center">Nada aprendido ainda. Toque no corredor de um item para reclassificar.</li>';
  }

  // ---------- Backup & Link ----------
  setupBackup() {
    $('#btn-share-link').addEventListener('click', async () => {
      if (!this.store.liveItems.length) return toast('Adicione itens à lista antes de compartilhar.');
      const hash = await encodeShareHash(this.store.state.meta, this.store.state.items);
      const url = buildShareUrl(location.href, hash);
      const title = this.store.state.meta.name || 'Lista de compras';
      closeModal('menu-modal');
      if (navigator.share) {
        try {
          await navigator.share({ title, text: `🛒 ${title} (${this.store.liveItems.length} itens)`, url });
          return;
        } catch { /* fallback para clipboard */ }
      }
      try {
        await navigator.clipboard.writeText(url);
        toast('🔗 Link comprimido copiado! Cole no WhatsApp.');
      } catch {
        prompt('Copie o link da lista:', url);
      }
    });

    $('#btn-export').addEventListener('click', () => {
      const blob = new Blob([this.store.exportBackup()], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `korredor-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      toast('Backup JSON exportado!');
    });

    const input = /** @type {HTMLInputElement} */ ($('#input-import'));
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      if (!file) return;
      try {
        this.store.importBackup(await file.text());
        closeModal('menu-modal');
        toast('Backup importado!');
      } catch (err) {
        toast(`Erro ao importar: ${/** @type {Error} */ (err).message}`);
      } finally {
        input.value = '';
      }
    });
  }

  // ---------- App ----------
  setupApp() {
    $('#btn-theme').addEventListener('click', () => {
      this.store.setDarkMode(!this.store.state.darkMode);
      this.applyTheme();
    });

    const installBtn = /** @type {HTMLButtonElement} */ ($('#btn-install'));
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.installPrompt = e;
      installBtn.hidden = false;
    });
    installBtn.addEventListener('click', async () => {
      await this.installPrompt?.prompt();
      this.installPrompt = null;
      installBtn.hidden = true;
    });

    $('#btn-reset-trip').addEventListener('click', () => {
      this.store.resetForNextTrip();
      closeModal('menu-modal');
      toast('Lista pronta para nova compra!');
    });

    $('#btn-clear').addEventListener('click', () => {
      if (!confirm('Apagar todos os itens da lista? (histórico de preços e dicionário são mantidos)')) return;
      this.store.clearAll();
      closeModal('menu-modal');
      toast('Todos os itens apagados');
    });
  }
}
