// @ts-check
import { CATEGORIES } from './dictionary.js';
import { capitalize, productKey } from './text.js';

/** @typedef {import('../types.js').Item} Item */
/** @typedef {import('../types.js').Category} Category */
/** @typedef {import('../types.js').ListMeta} ListMeta */

export const HASH_PREFIX = '#lista=';

/** @param {Uint8Array} bytes */
function toBase64Url(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** @param {string} str */
function fromBase64Url(str) {
  const b64 = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

/**
 * Compacta bytes via deflate-raw nativo (Web Streams API).
 * @param {Uint8Array} bytes
 */
async function deflate(bytes) {
  const cs = new CompressionStream('deflate-raw');
  const writer = cs.writable.getWriter();
  writer.write(/** @type {BufferSource} */ (bytes));
  writer.close();
  return new Uint8Array(await new Response(cs.readable).arrayBuffer());
}

/**
 * Descompacta bytes deflate-raw.
 * @param {Uint8Array} bytes
 */
async function inflate(bytes) {
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  writer.write(/** @type {BufferSource} */ (bytes));
  writer.close();
  return new Uint8Array(await new Response(ds.readable).arrayBuffer());
}

/**
 * Codifica lista + meta em hash comprimido (`#lista=z:...` ou fallback `#lista=j:...`).
 * Usa tuplas compactas para manter a URL curta mesmo em listas grandes.
 * @param {{ name: string, budgetCents: number|null }} meta
 * @param {Item[]} items
 * @returns {Promise<string>}
 */
export async function encodeShareHash(meta, items) {
  const live = items.filter((i) => !i.deleted);
  const payload = {
    v: 1,
    n: meta.name || 'Lista de compras',
    b: meta.budgetCents ?? null,
    // [nome, qtd, precoCentavos, indiceCategoria, noCarrinho(0|1)]
    i: live.map((it) => [
      it.name,
      it.qty,
      it.priceCents ?? null,
      Math.max(0, CATEGORIES.indexOf(it.category)),
      it.checked ? 1 : 0,
    ]),
  };
  const raw = new TextEncoder().encode(JSON.stringify(payload));
  if (typeof CompressionStream !== 'undefined') {
    const compressed = await deflate(raw);
    if (compressed.length < raw.length) {
      return `${HASH_PREFIX}z:${toBase64Url(compressed)}`;
    }
  }
  return `${HASH_PREFIX}j:${toBase64Url(raw)}`;
}

/**
 * Decodifica hash compartilhado em meta + itens prontos para importar/mesclar.
 * @param {string} hash
 * @returns {Promise<{ meta: Partial<ListMeta>, items: Array<{ name: string, key: string, qty: number, priceCents: number|null, category: Category, checked: boolean }> } | null>}
 */
export async function decodeShareHash(hash) {
  if (!hash || !hash.startsWith(HASH_PREFIX)) return null;
  const body = hash.slice(HASH_PREFIX.length);
  const colon = body.indexOf(':');
  if (colon <= 0) return null;
  const mode = body.slice(0, colon);
  const data = body.slice(colon + 1);

  const bytes = fromBase64Url(data);
  let jsonBytes;
  if (mode === 'z') {
    if (typeof DecompressionStream === 'undefined') throw new Error('Navegador sem suporte a descompressão');
    jsonBytes = await inflate(bytes);
  } else if (mode === 'j') {
    jsonBytes = bytes;
  } else {
    return null;
  }

  const parsed = JSON.parse(new TextDecoder().decode(jsonBytes));
  if (!parsed || !Array.isArray(parsed.i)) return null;

  /** @type {Array<{ name: string, key: string, qty: number, priceCents: number|null, category: Category, checked: boolean }>} */
  const items = [];
  for (const row of parsed.i) {
    if (!Array.isArray(row)) continue;
    const name = capitalize(String(row[0] ?? ''));
    const key = productKey(name);
    if (!name || !key) continue;
    const qty = Math.max(1, Math.min(999, Math.round(Number(row[1]) || 1)));
    const price = row[2] !== null && row[2] !== undefined ? Math.max(1, Math.round(Number(row[2]))) : null;
    const catIdx = Number(row[3]);
    const category = CATEGORIES[catIdx] ?? 'Outros';
    const checked = Boolean(row[4]);
    items.push({ name, key, qty, priceCents: Number.isFinite(price) ? price : null, category, checked });
  }

  return {
    meta: {
      name: typeof parsed.n === 'string' && parsed.n.trim() ? parsed.n.trim().slice(0, 60) : 'Lista compartilhada',
      budgetCents: typeof parsed.b === 'number' && parsed.b > 0 ? Math.round(parsed.b) : null,
    },
    items,
  };
}

/**
 * Monta a URL completa compartilhável preservando o subdiretório atual (ex.: GitHub Pages).
 * @param {string} baseHref
 * @param {string} hash
 */
export function buildShareUrl(baseHref, hash) {
  const url = new URL(baseHref);
  url.hash = hash;
  return url.toString();
}
