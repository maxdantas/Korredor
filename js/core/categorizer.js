// @ts-check
import { BASE_DICTIONARY, CONTEXT_MODIFIERS, CATEGORIES } from './dictionary.js';
import { productKey } from './text.js';

/** @typedef {import('../types.js').Category} Category */

/**
 * @typedef {Object} CompiledTerm
 * @property {RegExp} re
 * @property {number} words
 * @property {Category} category
 */

/**
 * Compila um termo do dicionário em regex de palavra inteira, aceitando plural (s/es) em cada palavra.
 * @param {string} term
 */
function compileTerm(term) {
  const isPrefix = term.endsWith('*');
  const key = productKey(term.replace(/\*$/, ''));
  const parts = key.split(' ').filter(Boolean);
  const body = parts
    .map((p, i) => (isPrefix && i === parts.length - 1 ? `${p}\\w*` : `${p}(?:s|es)?`))
    .join(' ');
  return { re: new RegExp(`(?:^| )${body}(?= |$)`), words: parts.length };
}

/** @param {Record<string, string[]>} dict @returns {CompiledTerm[]} */
function compileDictionary(dict) {
  /** @type {CompiledTerm[]} */
  const out = [];
  for (const [category, terms] of Object.entries(dict)) {
    for (const t of terms) out.push({ ...compileTerm(t), category: /** @type {Category} */ (category) });
  }
  return out;
}

const BASE = compileDictionary(BASE_DICTIONARY);
const MODIFIERS = CONTEXT_MODIFIERS.map(([t, category]) => ({ ...compileTerm(t), category }));

/**
 * Categoriza um nome de produto.
 *
 * Prioridade (maior pontuação vence):
 *  1. Dicionário do usuário — chave exata (10000) ou frase contida (1000 + palavras*100).
 *  2. Frases de 2+ palavras do dicionário base (ex.: "agua sanitaria", "creme dental").
 *  3. Modificadores de contexto (ex.: "congelado") — 150.
 *  4. Termos de 1 palavra — empate resolvido pelo "núcleo" do nome: em PT-BR o substantivo
 *     principal costuma vir primeiro ("suco de laranja" -> Bebidas, "pão de queijo" -> Padaria).
 *
 * @param {string} name
 * @param {Record<string, Category>} [userDict]
 * @returns {{ category: Category, source: 'user'|'base'|'none' }}
 */
export function categorize(name, userDict = {}) {
  const key = productKey(name);
  if (!key) return { category: 'Outros', source: 'none' };

  if (userDict[key] && CATEGORIES.includes(userDict[key])) {
    return { category: userDict[key], source: 'user' };
  }

  /** @type {{score:number, category:Category, source:'user'|'base'} | null} */
  let best = null;
  /** @param {number} score @param {Category} category @param {'user'|'base'} source */
  const consider = (score, category, source) => {
    if (!best || score > best.score) best = { score, category, source };
  };

  for (const [phrase, category] of Object.entries(userDict)) {
    if (!CATEGORIES.includes(category)) continue;
    const { re, words } = compileTerm(phrase);
    if (re.test(key)) consider(1000 + words * 100, category, 'user');
  }

  for (const t of BASE) {
    const m = t.re.exec(key);
    if (!m) continue;
    // posição penaliza levemente: termos mais à esquerda (núcleo do nome) vencem empates
    consider(t.words * 100 - Math.min(m.index, 99) * 0.1, t.category, 'base');
  }

  for (const t of MODIFIERS) {
    if (t.re.test(key)) consider(150, t.category, 'base');
  }

  const b = /** @type {{score:number, category:Category, source:'user'|'base'} | null} */ (best);
  return b ? { category: b.category, source: b.source } : { category: 'Outros', source: 'none' };
}

/**
 * Aprendizado: registra a reclassificação manual no dicionário do usuário (retorna novo objeto).
 * Se a nova categoria coincidir com a do dicionário base, a entrada é removida (evita "lixo" no dicionário).
 * @param {Record<string, Category>} userDict
 * @param {string} name
 * @param {Category} category
 */
export function learn(userDict, name, category) {
  const key = productKey(name);
  const next = { ...userDict };
  if (!key) return next;
  delete next[key];
  const baseline = categorize(name, next).category;
  if (baseline !== category) next[key] = category;
  return next;
}
