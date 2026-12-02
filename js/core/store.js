// @ts-check
import { categorize, learn } from './categorizer.js';
import { CATEGORIES } from './dictionary.js';
import { parseMoney } from './money.js';
import { recordPurchase } from './priceHistory.js';
import { bumpFrequency } from './suggestions.js';
import { mergeItems, pruneTombstones, uid } from './sync-merge.js';
import { capitalize, productKey } from './text.js';

/** @typedef {import('../types.js').AppState} AppState */
/** @typedef {import('../types.js').Item} Item */
/** @typedef {import('../types.js').Category} Category */
/** @typedef {import('../types.js').ParsedLine} ParsedLine */
/** @typedef {import('../types.js').ListMeta} ListMeta */

/**
 * @typedef {Object} ChangeEvent
 * @property {'items'|'meta'|'dict'|'history'|'sync'|'all'} scope
 * @property {'local'|'remote'} source
 * @property {boolean} [structural]  false = só valores (preço/qtd) mudaram -> UI pode atualizar sem re-render
 * @property {string[]} [ids]
 */

export const STORAGE_KEY = 'korredor:v2';
const LEGACY_KEYS = ['mercadofacil:v2', 'mercadofacil_state_v1', 'mercadofacil', 'mercadoFacil', 'mercado-facil', 'mercadofacil:items', 'shoppingList', 'listaCompras'];
export const STATE_VERSION = 2;

/** @returns {AppState} */
export function createInitialState() {
  return {
    version: STATE_VERSION,
    meta: { name: 'Lista de compras', budgetCents: null, updatedAt: 0 },
    items: [],
    userDict: {},
    priceHistory: {},
    frequency: {},
    sync: { enabled: false, url: '', anonKey: '', code: '', deviceId: uid() },
    dirty: [],
    darkMode: false,
  };
}

/** Cria itens de exemplo na primeira visita para testar o app imediatamente. @returns {Partial<AppState>} */
function createSampleState() {
  const now = Date.now();
  /** @type {Array<[string, string, Category, number, number, boolean]>} */
  const seed = [
    ['ex-1', 'Arroz Tipo 1 (5kg)', 'Mercearia', 1, 2690, true],
    ['ex-2', 'Leite Integral 1L', 'Frios/Laticínios', 4, 489, true],
    ['ex-3', 'Peito de Frango (kg)', 'Açougue', 2, 1990, false],
    ['ex-4', 'Banana Nanica (kg)', 'Hortifruti', 1, 550, false],
    ['ex-5', 'Sabonete em Barra', 'Higiene', 3, 275, true],
    ['ex-6', 'Detergente Líquido', 'Limpeza', 2, 0, false],
  ];
  return {
    meta: { name: 'Lista de compras', budgetCents: 25000, updatedAt: now },
    items: seed.map(([id, name, category, qty, price, checked], idx) => ({
      id,
      name,
      key: productKey(name),
      qty,
      priceCents: price > 0 ? price : null,
      category,
      checked,
      createdAt: now + idx,
      updatedAt: now,
    })),
  };
}

/**
 * Converte dados do MVP (v1) — formato livre — para itens v2. Tolerante a nomes de campos PT/EN.
 * @param {any} legacy
 * @returns {Partial<AppState> | null}
 */
export function migrateLegacy(legacy) {
  const arr = Array.isArray(legacy) ? legacy : legacy?.items ?? legacy?.itens ?? legacy?.lista ?? null;
  if (!Array.isArray(arr)) return null;
  const now = Date.now();
  /** @type {Item[]} */
  const items = arr
    .map((o, idx) => {
      const name = capitalize(String(o?.name ?? o?.nome ?? o?.produto ?? o?.text ?? ''));
      if (!name) return null;
      const rawPrice = o?.priceCents ?? null;
      const legacyUnit = o?.unitPrice ?? o?.price ?? o?.preco ?? o?.valor ?? null;
      const price = rawPrice !== null ? Number(rawPrice) : parseMoney(legacyUnit);
      const catMap = /** @type {Record<string, Category>} */ ({
        limpeza: 'Limpeza', higiene: 'Higiene', hortifruti: 'Hortifruti', acougue: 'Açougue',
        mercearia: 'Mercearia', frios: 'Frios/Laticínios', padaria: 'Padaria', bebidas: 'Bebidas',
        congelados: 'Congelados', outros: 'Outros',
      });
      const rawCat = o?.category ?? o?.categoria;
      const cat = CATEGORIES.includes(rawCat) ? rawCat : catMap[String(rawCat ?? '').toLowerCase()];
      return /** @type {Item} */ ({
        id: String(o?.id ?? uid()),
        name,
        key: productKey(name),
        qty: Math.max(1, Number(o?.qty ?? o?.quantidade ?? o?.quantity ?? 1) || 1),
        priceCents: price && price > 0 ? price : null,
        category: CATEGORIES.includes(cat) ? cat : categorize(name).category,
        checked: Boolean(o?.checked ?? o?.comprado ?? o?.inCart ?? o?.noCarrinho ?? false),
        createdAt: now + idx,
        updatedAt: now,
      });
    })
    .filter((x) => x !== null);
  const budget = parseMoney(legacy?.budget ?? legacy?.meta ?? legacy?.orcamento ?? null);
  return {
    items,
    meta: { name: 'Lista de compras', budgetCents: budget && budget > 0 ? budget : null, updatedAt: now },
    darkMode: Boolean(legacy?.darkMode),
  };
}

/** @param {Storage} storage @param {boolean} [seedSample] @returns {AppState} */
export function loadState(storage, seedSample = false) {
  const base = createInitialState();
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        ...base,
        ...parsed,
        meta: { ...base.meta, ...parsed.meta },
        sync: { ...base.sync, ...parsed.sync },
        version: STATE_VERSION,
      };
    }
    for (const k of LEGACY_KEYS) {
      const legacyRaw = storage.getItem(k);
      if (!legacyRaw) continue;
      const migrated = migrateLegacy(JSON.parse(legacyRaw));
      if (migrated) return { ...base, ...migrated, meta: { ...base.meta, ...migrated.meta } };
    }
    if (seedSample) {
      const sample = createSampleState();
      return { ...base, ...sample, meta: { ...base.meta, ...sample.meta } };
    }
  } catch (err) {
    console.warn('[MercadoFácil] Falha ao carregar estado, iniciando vazio.', err);
  }
  return base;
}

/**
 * Store central: estado imutável + eventos de mudança + persistência com debounce.
 */
export class Store {
  /** @param {Storage} storage @param {{ seedSample?: boolean }} [opts] */
  constructor(storage, { seedSample = false } = {}) {
    this.storage = storage;
    /** @type {AppState} */
    this.state = loadState(storage, seedSample);
    this.state.items = pruneTombstones(this.state.items);
    /** @type {Set<(e: ChangeEvent) => void>} */
    this.listeners = new Set();
    /** @type {ReturnType<typeof setTimeout> | undefined} */
    this.saveTimer = undefined;
  }

  /** @param {(e: ChangeEvent) => void} fn */
  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /**
   * @param {Partial<AppState>} patch
   * @param {ChangeEvent} event
   */
  commit(patch, event) {
    this.state = { ...this.state, ...patch };
    this.scheduleSave();
    for (const fn of this.listeners) fn(event);
  }

  scheduleSave() {
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.flush(), 200);
  }

  flush() {
    clearTimeout(this.saveTimer);
    try {
      this.storage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch (err) {
      console.error('[MercadoFácil] Não foi possível salvar (armazenamento cheio?)', err);
    }
  }

  // ---------- Seletores ----------
  get liveItems() {
    return this.state.items.filter((i) => !i.deleted);
  }

  /** @param {string} id */
  getItem(id) {
    return this.state.items.find((i) => i.id === id && !i.deleted);
  }

  // ---------- Ações de itens ----------
  /**
   * Adiciona itens (vindos do campo rápido ou da colagem). Itens já presentes têm a quantidade somada.
   * @param {ParsedLine[]} parsed
   * @returns {string[]} ids afetados
   */
  addItems(parsed) {
    const now = Date.now();
    const items = [...this.state.items];
    let frequency = this.state.frequency;
    const dirty = new Set(this.state.dirty);
    /** @type {string[]} */
    const ids = [];

    parsed.forEach((p, idx) => {
      const key = productKey(p.name);
      if (!key) return;
      const existingIdx = items.findIndex((i) => !i.deleted && i.key === key);
      if (existingIdx >= 0) {
        const ex = items[existingIdx];
        items[existingIdx] = {
          ...ex,
          qty: Math.min(ex.qty + p.qty, 999),
          priceCents: p.priceCents ?? ex.priceCents,
          checked: false,
          updatedAt: now,
        };
        ids.push(ex.id);
        dirty.add(ex.id);
      } else {
        const category = p.category && CATEGORIES.includes(p.category)
          ? p.category
          : categorize(p.name, this.state.userDict).category;
        /** @type {Item} */
        const item = {
          id: uid(), name: p.name, key, qty: p.qty, priceCents: p.priceCents, category,
          checked: false, createdAt: now + idx, updatedAt: now,
        };
        items.push(item);
        ids.push(item.id);
        dirty.add(item.id);
        frequency = bumpFrequency(frequency, item, now);
      }
    });

    this.commit({ items, frequency, dirty: [...dirty] }, { scope: 'items', source: 'local', structural: true, ids });
    return ids;
  }

  /**
   * @param {string} id
   * @param {Partial<Item>} patch
   * @param {boolean} [structural]
   */
  updateItem(id, patch, structural = true) {
    const now = Date.now();
    let found = false;
    const items = this.state.items.map((i) => {
      if (i.id !== id) return i;
      found = true;
      return { ...i, ...patch, updatedAt: now };
    });
    if (!found) return;
    const dirty = this.state.dirty.includes(id) ? this.state.dirty : [...this.state.dirty, id];
    this.commit({ items, dirty }, { scope: 'items', source: 'local', structural, ids: [id] });
  }

  /** @param {string} id */
  toggleChecked(id) {
    const it = this.getItem(id);
    if (it) this.updateItem(id, { checked: !it.checked });
  }

  /** @param {string} id @param {number} delta */
  changeQty(id, delta) {
    const it = this.getItem(id);
    if (!it) return;
    const qty = Math.max(1, Math.min(999, it.qty + delta));
    if (qty !== it.qty) this.updateItem(id, { qty }, false);
  }

  /** @param {string} id @param {number|null} priceCents */
  setPrice(id, priceCents) {
    this.updateItem(id, { priceCents: priceCents && priceCents > 0 ? priceCents : null }, false);
  }

  /** @param {string} id @param {string} name */
  rename(id, name) {
    const clean = capitalize(name);
    if (!clean) return;
    this.updateItem(id, { name: clean, key: productKey(clean) });
  }

  /** @param {string} id */
  removeItem(id) {
    this.updateItem(id, { deleted: true });
  }

  /**
   * Reclassificação manual + APRENDIZADO: salva a preferência no dicionário do usuário e
   * aplica a todos os itens da lista com o mesmo produto.
   * @param {string} id
   * @param {Category} category
   */
  reclassify(id, category) {
    const it = this.getItem(id);
    if (!it || !CATEGORIES.includes(category)) return;
    const userDict = learn(this.state.userDict, it.name, category);
    const now = Date.now();
    const dirty = new Set(this.state.dirty);
    const items = this.state.items.map((i) => {
      if (i.deleted || i.key !== it.key) return i;
      dirty.add(i.id);
      return { ...i, category, updatedAt: now };
    });
    const freq = this.state.frequency[it.key];
    const frequency = freq ? { ...this.state.frequency, [it.key]: { ...freq, category } } : this.state.frequency;
    this.commit({ items, userDict, frequency, dirty: [...dirty] }, { scope: 'items', source: 'local', structural: true, ids: [id] });
  }

  /** @param {string} key */
  forgetLearned(key) {
    const userDict = { ...this.state.userDict };
    delete userDict[key];
    this.commit({ userDict }, { scope: 'dict', source: 'local' });
  }

  /** Re-aplica o dicionário (base + usuário) a todos os itens. */
  recategorizeAll() {
    const now = Date.now();
    const dirty = new Set(this.state.dirty);
    const items = this.state.items.map((i) => {
      if (i.deleted) return i;
      const { category } = categorize(i.name, this.state.userDict);
      if (category === i.category) return i;
      dirty.add(i.id);
      return { ...i, category, updatedAt: now };
    });
    this.commit({ items, dirty: [...dirty] }, { scope: 'items', source: 'local', structural: true });
  }

  /**
   * Finaliza a compra: grava preços no histórico e remove da lista o que já está no carrinho.
   * Itens pendentes permanecem para a próxima ida ao mercado.
   */
  finishShopping() {
    const now = Date.now();
    const priceHistory = recordPurchase(this.state.priceHistory, this.state.items, now);
    const dirty = new Set(this.state.dirty);
    let removed = 0;
    const items = this.state.items.map((i) => {
      if (i.deleted || !i.checked) return i;
      removed++;
      dirty.add(i.id);
      return { ...i, deleted: true, updatedAt: now };
    });
    this.commit({ items, priceHistory, dirty: [...dirty] }, { scope: 'all', source: 'local', structural: true });
    return removed;
  }

  clearAll() {
    const now = Date.now();
    const dirty = new Set(this.state.dirty);
    const items = this.state.items.map((i) => {
      if (i.deleted) return i;
      dirty.add(i.id);
      return { ...i, deleted: true, updatedAt: now };
    });
    this.commit({ items, dirty: [...dirty] }, { scope: 'items', source: 'local', structural: true });
  }

  clearExamples() {
    const now = Date.now();
    const dirty = new Set(this.state.dirty);
    const items = this.state.items.map((i) => {
      if (i.deleted || !i.id.startsWith('ex-')) return i;
      dirty.add(i.id);
      return { ...i, deleted: true, updatedAt: now };
    });
    this.commit({ items, dirty: [...dirty] }, { scope: 'items', source: 'local', structural: true });
  }

  /** Nova compra: mantém os itens favoritos, desmarca todos e zera os preços. */
  resetForNextTrip() {
    const now = Date.now();
    const dirty = new Set(this.state.dirty);
    const items = this.state.items.map((i) => {
      if (i.deleted) return i;
      dirty.add(i.id);
      return { ...i, checked: false, priceCents: null, updatedAt: now };
    });
    this.commit({ items, dirty: [...dirty] }, { scope: 'items', source: 'local', structural: true });
  }

  /** @param {boolean} darkMode */
  setDarkMode(darkMode) {
    this.commit({ darkMode }, { scope: 'meta', source: 'local' });
  }

  // ---------- Meta da lista ----------
  /** @param {Partial<ListMeta>} patch */
  updateMeta(patch) {
    const meta = { ...this.state.meta, ...patch, updatedAt: Date.now() };
    const dirty = this.state.dirty.includes('__meta') ? this.state.dirty : [...this.state.dirty, '__meta'];
    this.commit({ meta, dirty }, { scope: 'meta', source: 'local' });
  }

  // ---------- Sincronização ----------
  /** @param {Partial<import('../types.js').SyncSettings>} patch */
  updateSync(patch) {
    this.commit({ sync: { ...this.state.sync, ...patch } }, { scope: 'sync', source: 'local' });
  }

  /**
   * Aplica alterações vindas da nuvem (merge LWW).
   * @param {Item[]} remoteItems
   * @param {ListMeta|null} [remoteMeta]
   */
  applyRemote(remoteItems, remoteMeta = null) {
    const { items, changed } = mergeItems(this.state.items, remoteItems);
    const metaChanged = !!remoteMeta && remoteMeta.updatedAt > this.state.meta.updatedAt;
    if (!changed && !metaChanged) return false;
    // itens que vieram da nuvem e venceram o merge não precisam ser reenviados
    const winners = new Set(remoteItems.filter((r) => items.some((i) => i === r)).map((r) => r.id));
    const dirty = this.state.dirty.filter((id) => !winners.has(id) && !(id === '__meta' && metaChanged));
    this.commit(
      { items, meta: metaChanged && remoteMeta ? remoteMeta : this.state.meta, dirty },
      { scope: 'all', source: 'remote', structural: true },
    );
    return true;
  }

  /** @param {string[]} ids */
  markClean(ids) {
    const done = new Set(ids);
    const dirty = this.state.dirty.filter((id) => !done.has(id));
    this.state = { ...this.state, dirty };
    this.scheduleSave();
  }

  /** Marca tudo como pendente de envio (ao entrar numa lista compartilhada). */
  markAllDirty() {
    const dirty = [...new Set([...this.state.dirty, '__meta', ...this.state.items.map((i) => i.id)])];
    this.state = { ...this.state, dirty };
    this.scheduleSave();
  }

  // ---------- Backup ----------
  exportBackup() {
    const { sync, dirty, ...rest } = this.state;
    return JSON.stringify({ ...rest, exportedAt: new Date().toISOString() }, null, 2);
  }

  /** @param {string} json */
  importBackup(json) {
    const data = JSON.parse(json);
    if (!data || typeof data !== 'object' || !Array.isArray(data.items)) throw new Error('Arquivo de backup inválido');
    const base = createInitialState();
    this.commit(
      {
        meta: { ...base.meta, ...data.meta },
        items: data.items,
        userDict: data.userDict ?? {},
        priceHistory: data.priceHistory ?? {},
        frequency: data.frequency ?? {},
        dirty: data.items.map((/** @type {Item} */ i) => i.id),
      },
      { scope: 'all', source: 'local', structural: true },
    );
  }

  /**
   * Importa uma lista recebida via link comprimido (#lista=...), preservando histórico e dicionário locais.
   * @param {{ meta: Partial<ListMeta>, items: Array<{ name: string, key: string, qty: number, priceCents: number|null, category: Category, checked: boolean }> }} payload
   * @param {'replace'|'merge'} mode
   */
  importSharedList(payload, mode = 'replace') {
    const now = Date.now();
    const dirty = new Set(this.state.dirty);
    let frequency = this.state.frequency;
    /** @type {Item[]} */
    let items = mode === 'replace'
      ? this.state.items.map((i) => {
          if (i.deleted) return i;
          dirty.add(i.id);
          return { ...i, deleted: true, updatedAt: now };
        })
      : [...this.state.items];

    payload.items.forEach((src, idx) => {
      const existingIdx = items.findIndex((i) => !i.deleted && i.key === src.key);
      if (existingIdx >= 0) {
        const ex = items[existingIdx];
        items[existingIdx] = {
          ...ex,
          qty: mode === 'merge' ? Math.min(ex.qty + src.qty, 999) : src.qty,
          priceCents: src.priceCents ?? ex.priceCents,
          category: src.category,
          checked: mode === 'merge' ? (ex.checked || src.checked) : src.checked,
          updatedAt: now,
        };
        dirty.add(ex.id);
      } else {
        /** @type {Item} */
        const item = {
          id: uid(),
          name: src.name,
          key: src.key,
          qty: src.qty,
          priceCents: src.priceCents,
          category: src.category,
          checked: src.checked,
          createdAt: now + idx,
          updatedAt: now,
        };
        items.push(item);
        dirty.add(item.id);
        frequency = bumpFrequency(frequency, item, now);
      }
    });

    const meta = mode === 'replace'
      ? { ...this.state.meta, ...payload.meta, updatedAt: now }
      : this.state.meta;
    if (mode === 'replace') dirty.add('__meta');

    this.commit({ items, meta, frequency, dirty: [...dirty] }, { scope: 'all', source: 'local', structural: true });
  }
}
