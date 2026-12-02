// @ts-check
/**
 * Sincronização opcional em nuvem via Supabase.
 *
 * Modelo:
 *  - Persistência: tabela `mf_items` (uma linha por item + linha '__meta'), upsert com regra LWW no banco.
 *  - Tempo real: canal Realtime *Broadcast* `mf:<código>` — envia apenas os itens alterados.
 *  - Presença: mostra quantas pessoas estão com a lista aberta.
 *  - Offline-first: alterações ficam em `state.dirty` (persistido) e são enviadas ao reconectar.
 *
 * O SDK é carregado sob demanda (só quem ativa a sincronização baixa a lib).
 */

/** @typedef {import('../core/store.js').Store} Store */
/** @typedef {import('../types.js').Item} Item */
/** @typedef {import('../types.js').ListMeta} ListMeta */
/** @typedef {'off'|'connecting'|'online'|'offline'|'error'} SyncStatus */

const SDK_URL = 'https://esm.sh/@supabase/supabase-js@2.45.4';
const TABLE = 'mf_items';
const META_ID = '__meta';

export class SupabaseSync {
  /**
   * @param {Store} store
   * @param {(status: SyncStatus, info: { peers: number, error?: string }) => void} onStatus
   */
  constructor(store, onStatus) {
    this.store = store;
    this.onStatus = onStatus;
    /** @type {any} */ this.client = null;
    /** @type {any} */ this.channel = null;
    /** @type {(() => void) | null} */ this.unsubscribe = null;
    /** @type {ReturnType<typeof setTimeout> | undefined} */ this.pushTimer = undefined;
    /** @type {ReturnType<typeof setInterval> | undefined} */ this.pollTimer = undefined;
    this.pushing = false;
    this.peers = 1;
    /** @type {SyncStatus} */ this.status = 'off';
    this.handleOnline = () => this.resync();
    this.handleOffline = () => this.setStatus('offline');
    this.handleVisible = () => document.visibilityState === 'visible' && this.resync();
  }

  /** @param {SyncStatus} status @param {string} [error] */
  setStatus(status, error) {
    this.status = status;
    this.onStatus(status, { peers: this.peers, error });
  }

  get code() {
    return this.store.state.sync.code;
  }

  async start() {
    const { url, anonKey, code } = this.store.state.sync;
    if (!url || !anonKey || !code) throw new Error('Preencha URL, chave anônima e código da lista.');
    await this.stop();
    this.setStatus('connecting');

    const { createClient } = await import(/* @vite-ignore */ SDK_URL);
    this.client = createClient(url, anonKey, {
      auth: { persistSession: false },
      // A política RLS só libera linhas cujo list_code == este header (o código funciona como chave de acesso).
      global: { headers: { 'x-list-code': code } },
      realtime: { params: { eventsPerSecond: 10 } },
    });

    this.channel = this.client.channel(`mf:${code}`, {
      config: { broadcast: { self: false }, presence: { key: this.store.state.sync.deviceId } },
    });
    this.channel
      .on('broadcast', { event: 'changes' }, (/** @type {any} */ msg) => {
        const { items = [], meta = null } = msg.payload ?? {};
        this.store.applyRemote(items, meta);
      })
      .on('presence', { event: 'sync' }, () => {
        this.peers = Math.max(1, Object.keys(this.channel.presenceState()).length);
        this.setStatus(this.status === 'connecting' ? 'online' : this.status);
      })
      .subscribe(async (/** @type {string} */ state) => {
        if (state === 'SUBSCRIBED') {
          await this.channel.track({ at: Date.now() });
          this.setStatus('online');
        } else if (state === 'CHANNEL_ERROR' || state === 'TIMED_OUT') {
          this.setStatus(navigator.onLine ? 'error' : 'offline', 'Canal em tempo real indisponível');
        }
      });

    this.unsubscribe = this.store.subscribe((e) => {
      if (e.source === 'local' && this.store.state.dirty.length) this.schedulePush();
    });
    window.addEventListener('online', this.handleOnline);
    window.addEventListener('offline', this.handleOffline);
    document.addEventListener('visibilitychange', this.handleVisible);
    // rede de segurança caso algum broadcast se perca
    this.pollTimer = setInterval(() => this.pull().catch(() => {}), 60_000);

    await this.resync();
  }

  async stop() {
    clearTimeout(this.pushTimer);
    clearInterval(this.pollTimer);
    this.unsubscribe?.();
    this.unsubscribe = null;
    window.removeEventListener('online', this.handleOnline);
    window.removeEventListener('offline', this.handleOffline);
    document.removeEventListener('visibilitychange', this.handleVisible);
    if (this.channel) await this.client?.removeChannel(this.channel);
    this.channel = null;
    this.client = null;
    this.peers = 1;
    this.setStatus('off');
  }

  async resync() {
    if (!this.client) return;
    if (!navigator.onLine) return this.setStatus('offline');
    try {
      await this.pull();
      await this.push();
      if (this.status !== 'online') this.setStatus('online');
    } catch (err) {
      this.setStatus(navigator.onLine ? 'error' : 'offline', /** @type {Error} */ (err).message);
    }
  }

  /** Baixa o estado completo da lista e faz merge LWW. */
  async pull() {
    if (!this.client) return;
    const { data, error } = await this.client.from(TABLE).select('id, data').eq('list_code', this.code);
    if (error) throw new Error(error.message);
    /** @type {Item[]} */ const items = [];
    /** @type {ListMeta|null} */ let meta = null;
    for (const row of data ?? []) {
      if (row.id === META_ID) meta = row.data;
      else items.push(row.data);
    }
    this.store.applyRemote(items, meta);
  }

  schedulePush() {
    clearTimeout(this.pushTimer);
    this.pushTimer = setTimeout(() => this.push().catch((err) => this.setStatus('error', err.message)), 400);
  }

  /** Envia itens pendentes (state.dirty) e transmite para quem está conectado. */
  async push() {
    if (!this.client || this.pushing || !navigator.onLine) return;
    const { dirty, items, meta } = this.store.state;
    if (!dirty.length) return;
    this.pushing = true;
    try {
      const ids = new Set(dirty);
      const changedItems = items.filter((i) => ids.has(i.id));
      const rows = changedItems.map((i) => ({ list_code: this.code, id: i.id, data: i, updated_at: i.updatedAt }));
      const sendMeta = ids.has(META_ID);
      if (sendMeta) rows.push({ list_code: this.code, id: META_ID, data: /** @type {any} */ (meta), updated_at: meta.updatedAt });

      const { error } = await this.client.from(TABLE).upsert(rows, { onConflict: 'list_code,id' });
      if (error) throw new Error(error.message);

      await this.channel?.send({
        type: 'broadcast',
        event: 'changes',
        payload: { items: changedItems, meta: sendMeta ? meta : null },
      });
      // só marca como enviado o que não mudou de novo durante o upload
      const sentAt = new Map(rows.map((r) => [r.id, r.updated_at]));
      const now = this.store.state;
      const clean = [...ids].filter((id) =>
        id === META_ID ? now.meta.updatedAt === sentAt.get(id) : now.items.find((i) => i.id === id)?.updatedAt === sentAt.get(id));
      this.store.markClean(clean);
    } finally {
      this.pushing = false;
    }
    // alterações feitas durante o envio
    if (this.store.state.dirty.length) this.schedulePush();
  }
}
