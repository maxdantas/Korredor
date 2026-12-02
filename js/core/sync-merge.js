// @ts-check
/** @typedef {import('../types.js').Item} Item */

/** ID único (UUID quando disponível). */
export function uid() {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Código curto e legível para compartilhar lista (sem caracteres ambíguos). */
export function shareCode(len = 10) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(len);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => alphabet[b % alphabet.length]).join('');
}

/**
 * Merge Last-Write-Wins por item (incluindo tombstones de exclusão).
 * Retorna a lista resultante e se houve alteração local.
 * @param {Item[]} local
 * @param {Item[]} remote
 */
export function mergeItems(local, remote) {
  /** @type {Map<string, Item>} */
  const byId = new Map(local.map((i) => [i.id, i]));
  let changed = false;
  for (const r of remote) {
    const l = byId.get(r.id);
    if (!l || r.updatedAt > l.updatedAt) {
      byId.set(r.id, r);
      changed = true;
    }
  }
  return { items: [...byId.values()], changed };
}

/**
 * Remove tombstones antigos (exclusões já propagadas) para não crescer indefinidamente.
 * @param {Item[]} items
 * @param {number} [maxAgeMs] padrão: 30 dias
 */
export function pruneTombstones(items, maxAgeMs = 30 * 86_400_000, now = Date.now()) {
  return items.filter((i) => !i.deleted || now - i.updatedAt < maxAgeMs);
}
