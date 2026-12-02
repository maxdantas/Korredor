// @ts-check
import { categorize, learn } from '../js/core/categorizer.js';
import { buildWhatsAppSummary, groupByCategory, subtotal, totals } from '../js/core/listing.js';
import { formatMoney, formatMoneyInput, parseMoney, percentChange } from '../js/core/money.js';
import { parseLine, parseList } from '../js/core/parser.js';
import { comparePrice, lastPrice, priceStats, recordPurchase } from '../js/core/priceHistory.js';
import { buildShareUrl, decodeShareHash, encodeShareHash, HASH_PREFIX } from '../js/core/shareLink.js';
import { createInitialState, migrateLegacy, Store } from '../js/core/store.js';
import { bumpFrequency, suggest } from '../js/core/suggestions.js';
import { mergeItems, pruneTombstones } from '../js/core/sync-merge.js';
import { capitalize, escapeHtml, normalize, productKey } from '../js/core/text.js';

/** @type {Array<{ name: string, fn: () => void }>} */
const tests = [];
/** @param {string} name @param {() => void} fn */
function test(name, fn) {
  tests.push({ name, fn });
}

/** @param {unknown} actual @param {unknown} expected @param {string} [msg] */
function eq(actual, expected, msg = '') {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${msg ? msg + ': ' : ''}esperado ${e}, obtido ${a}`);
}

/** @param {unknown} cond @param {string} [msg] */
function ok(cond, msg = 'asserção falhou') {
  if (!cond) throw new Error(msg);
}

/** Mock de localStorage em memória */
function memoryStorage() {
  /** @type {Map<string, string>} */
  const map = new Map();
  return /** @type {Storage} */ ({
    get length() { return map.size; },
    clear() { map.clear(); },
    getItem(k) { return map.get(k) ?? null; },
    key(i) { return [...map.keys()][i] ?? null; },
    removeItem(k) { map.delete(k); },
    setItem(k, v) { map.set(k, String(v)); },
  });
}

// ---------- text.js ----------
test('text: normalize e productKey removem acentos e stopwords', () => {
  eq(normalize('Pão de Queijo!'), 'pao de queijo');
  eq(productKey('Pão de Queijo'), 'pao queijo');
  eq(productKey('Molho de Tomate'), 'molho tomate');
  eq(capitalize('leite integral'), 'Leite integral');
  eq(escapeHtml('<script>"a"'), '&lt;script&gt;&quot;a&quot;');
});

// ---------- money.js ----------
test('money: parseMoney e formatação BRL', () => {
  eq(parseMoney('4,99'), 499);
  eq(parseMoney('4.99'), 499);
  eq(parseMoney('R$ 1.234,56'), 123456);
  eq(parseMoney('1.234'), 123400);
  eq(parseMoney('5'), 500);
  eq(parseMoney(''), null);
  eq(parseMoney('abc'), null);
  eq(formatMoneyInput(499), '4,99');
  eq(percentChange(1000, 1250), 25);
  eq(percentChange(1000, 800), -20);
  ok(formatMoney(499).includes('4,99'));
});

// ---------- parser.js ----------
test('parser: parseLine com formatos variados do WhatsApp', () => {
  eq(parseLine('2 leite'), { name: 'Leite', qty: 2, priceCents: null });
  eq(parseLine('2x leite'), { name: 'Leite', qty: 2, priceCents: null });
  eq(parseLine('Pão francês x10'), { name: 'Pão francês', qty: 10, priceCents: null });
  eq(parseLine('- Detergente (3)'), { name: 'Detergente', qty: 3, priceCents: null });
  eq(parseLine('1kg de carne'), { name: 'Carne 1kg', qty: 1, priceCents: null });
  eq(parseLine('Café - R$ 18,90'), { name: 'Café', qty: 1, priceCents: 1890 });
  eq(parseLine('duas cebolas'), { name: 'Cebolas', qty: 2, priceCents: null });
  eq(parseLine('[10:15, 02/12/2026] Maria: *3* _ovos_'), { name: 'Ovos', qty: 3, priceCents: null });
  eq(parseLine('02/12/2026 10:15 - João: 2 pães'), { name: 'Pães', qty: 2, priceCents: null });
  eq(parseLine('Lista de compras:'), null);
});

test('parser: parseList soma duplicados e preserva vírgula decimal', () => {
  const list = parseList('2 leite, café R$ 18,90\nleite 1; pão');
  eq(list.length, 3);
  eq(list[0], { name: 'Leite', qty: 3, priceCents: null });
  eq(list[1], { name: 'Café', qty: 1, priceCents: 1890 });
  eq(list[2], { name: 'Pão', qty: 1, priceCents: null });
});

// ---------- categorizer.js ----------
test('categorizer: base, contexto e núcleo em PT-BR', () => {
  eq(categorize('Suco de laranja').category, 'Bebidas');
  eq(categorize('Pão de queijo').category, 'Padaria');
  eq(categorize('Frango congelado').category, 'Congelados');
  eq(categorize('Água sanitária').category, 'Limpeza');
  eq(categorize('Creme dental').category, 'Higiene');
  eq(categorize('Produto desconhecido xyz').category, 'Outros');
});

test('categorizer: aprendizado do usuário sobrescreve e limpa quando volta ao padrão', () => {
  let dict = learn({}, 'Leite de aveia', 'Bebidas');
  eq(dict['leite aveia'], 'Bebidas');
  eq(categorize('Leite de aveia', dict), { category: 'Bebidas', source: 'user' });
  // Voltando para a categoria base (Frios/Laticínios), remove do dicionário
  dict = learn(dict, 'Leite de aveia', 'Frios/Laticínios');
  eq(dict['leite aveia'], undefined);
});

// ---------- priceHistory.js ----------
test('priceHistory: registro, substituição no mesmo dia e comparativo', () => {
  const day1 = 1_700_000_000_000;
  const day2 = day1 + 7 * 86_400_000;
  /** @type {any[]} */
  const items = [
    { id: '1', name: 'Café', key: 'cafe', qty: 1, priceCents: 1500, category: 'Mercearia', checked: true, createdAt: day1, updatedAt: day1 },
    { id: '2', name: 'Sem preço', key: 'sem preco', qty: 1, priceCents: null, category: 'Outros', checked: true, createdAt: day1, updatedAt: day1 },
  ];
  let hist = recordPurchase({}, items, day1);
  // Mesmo dia substitui
  hist = recordPurchase(hist, [{ ...items[0], priceCents: 1600 }], day1 + 1000);
  eq(hist.cafe.length, 1);
  eq(lastPrice(hist, 'cafe')?.priceCents, 1600);

  const cmpUp = comparePrice(hist, 'cafe', 2000);
  eq(cmpUp?.trend, 'up');
  eq(cmpUp?.pct, 25);

  const cmpDown = comparePrice(hist, 'cafe', 1200);
  eq(cmpDown?.trend, 'down');
  eq(cmpDown?.pct, -25);

  hist = recordPurchase(hist, [{ ...items[0], priceCents: 2000 }], day2);
  const st = priceStats(hist, 'cafe');
  eq(st?.min, 1600);
  eq(st?.max, 2000);
  eq(st?.avg, 1800);
});

// ---------- suggestions.js ----------
test('suggestions: frecency e exclusão de itens já na lista', () => {
  const now = 1_700_000_000_000;
  let freq = bumpFrequency({}, { name: 'Leite', category: 'Frios/Laticínios' }, now);
  freq = bumpFrequency(freq, { name: 'Leite', category: 'Frios/Laticínios' }, now + 1000);
  freq = bumpFrequency(freq, { name: 'Limão', category: 'Hortifruti' }, now);

  const res = suggest(freq, 'l', { exclude: new Set(['limao']), now: now + 2000 });
  eq(res.map((r) => r.name), ['Leite']);
});

// ---------- listing.js ----------
test('listing: totais, agrupamento e resumo WhatsApp', () => {
  const items = [
    /** @type {any} */ ({ id: '1', name: 'Banana', key: 'banana', qty: 2, priceCents: 500, category: 'Hortifruti', checked: true, createdAt: 1, updatedAt: 1 }),
    /** @type {any} */ ({ id: '2', name: 'Arroz', key: 'arroz', qty: 1, priceCents: 2500, category: 'Mercearia', checked: false, createdAt: 2, updatedAt: 2 }),
  ];
  eq(subtotal(items[0]), 1000);
  eq(totals(items), { cart: 1000, forecast: 3500, count: 2, checkedCount: 1, missingPrice: 0 });
  const groups = groupByCategory(items);
  eq(groups.map(([c]) => c), ['Hortifruti', 'Mercearia']);
  const txt = buildWhatsAppSummary({ name: 'Mercado', budgetCents: 3000 }, items);
  ok(txt.includes('Banana'));
  ok(txt.includes('excede'));
});

// ---------- sync-merge.js ----------
test('sync-merge: LWW resolve conflitos e limpa tombstones antigos', () => {
  const local = [/** @type {any} */ ({ id: 'a', name: 'Leite', updatedAt: 100 })];
  const remote = [
    /** @type {any} */ ({ id: 'a', name: 'Leite Integral', updatedAt: 200 }),
    /** @type {any} */ ({ id: 'b', name: 'Pão', updatedAt: 50, deleted: true }),
  ];
  const merged = mergeItems(local, remote);
  ok(merged.changed);
  eq(merged.items.find((i) => i.id === 'a')?.name, 'Leite Integral');
  const pruned = pruneTombstones(merged.items, 1000, 2000);
  eq(pruned.length, 1);
});

// ---------- store.js ----------
test('store: fluxo completo, reclassificação e finalização', () => {
  const store = new Store(memoryStorage());
  const ids = store.addItems([{ name: 'Detergente', qty: 2, priceCents: 300 }]);
  eq(store.liveItems.length, 1);
  // Adicionar o mesmo item soma quantidade
  store.addItems([{ name: 'Detergente', qty: 1, priceCents: null }]);
  eq(store.getItem(ids[0])?.qty, 3);
  eq(store.getItem(ids[0])?.priceCents, 300);

  // Reclassificar aprende no dicionário
  store.reclassify(ids[0], 'Outros');
  eq(store.state.userDict['detergente'], 'Outros');

  // Finalizar compra grava histórico e remove item marcado
  store.toggleChecked(ids[0]);
  const removed = store.finishShopping();
  eq(removed, 1);
  eq(store.liveItems.length, 0);
  eq(lastPrice(store.state.priceHistory, 'detergente')?.priceCents, 300);

  // Backup roundtrip
  const json = store.exportBackup();
  const store2 = new Store(memoryStorage());
  store2.importBackup(json);
  eq(lastPrice(store2.state.priceHistory, 'detergente')?.priceCents, 300);
});

test('store: migração de dados legados do MVP v1', () => {
  const mig = migrateLegacy({
    orcamento: '250,00',
    itens: [{ nome: 'arroz', quantidade: 2, preco: '24,90', noCarrinho: true }],
  });
  ok(mig !== null);
  eq(mig?.meta?.budgetCents, 25000);
  eq(mig?.items?.[0].name, 'Arroz');
  eq(mig?.items?.[0].priceCents, 2490);
  eq(mig?.items?.[0].checked, true);
  eq(createInitialState().version, 2);
});

// ---------- shareLink.js ----------
test('shareLink: codifica/decodifica hash comprimido e preserva subdiretório', async () => {
  const items = [
    /** @type {any} */ ({ id: '1', name: 'Café', key: 'cafe', qty: 2, priceCents: 1890, category: 'Mercearia', checked: false }),
    /** @type {any} */ ({ id: '2', name: 'Sabonete', key: 'sabonete', qty: 4, priceCents: null, category: 'Higiene', checked: true }),
    /** @type {any} */ ({ id: '3', name: 'Apagado', key: 'apagado', qty: 1, priceCents: null, category: 'Outros', checked: false, deleted: true }),
  ];
  const hash = await encodeShareHash({ name: 'Compra do Mês', budgetCents: 45000 }, items);
  ok(hash.startsWith(HASH_PREFIX));
  const url = buildShareUrl('https://usuario.github.io/mercado-facil/index.html', hash);
  ok(url.startsWith('https://usuario.github.io/mercado-facil/index.html#lista='));

  const decoded = await decodeShareHash(hash);
  ok(decoded !== null);
  eq(decoded?.meta.name, 'Compra do Mês');
  eq(decoded?.meta.budgetCents, 45000);
  eq(decoded?.items.length, 2); // tombstone não vai no link
  eq(decoded?.items[0].name, 'Café');
  eq(decoded?.items[0].priceCents, 1890);
  eq(decoded?.items[1].checked, true);

  const store = new Store(memoryStorage());
  store.addItems([{ name: 'Café', qty: 1, priceCents: null }]);
  if (decoded) store.importSharedList(decoded, 'merge');
  eq(store.liveItems.length, 2);
  eq(store.liveItems.find((i) => i.key === 'cafe')?.qty, 3);
});

export async function runAll() {
  let passed = 0;
  /** @type {Array<{ name: string, error: string }>} */
  const failures = [];
  for (const t of tests) {
    try {
      await t.fn();
      passed++;
    } catch (err) {
      failures.push({ name: t.name, error: /** @type {Error} */ (err).message });
    }
  }
  return { total: tests.length, passed, failed: failures.length, failures };
}
