// @ts-check
import { parseMoney } from './money.js';
import { capitalize } from './text.js';

/** @typedef {import('../types.js').ParsedLine} ParsedLine */

const COUNT_UNITS = 'x|un|und|unid|unidade|unidades|uni|pct|pcts|pacote|pacotes|cx|cxs|caixa|caixas|lata|latas|dz|duzia|duzias|garrafa|garrafas|fardo|fardos|bandeja|bandejas|vidro|vidros|saco|sacos|rolo|rolos';
const MEASURE_UNITS = 'kg|kgs|g|gr|grs|gramas|l|lt|lts|litro|litros|ml';
const NUMBER_WORDS = /** @type {Record<string, number>} */ ({
  um: 1, uma: 1, dois: 2, duas: 2, tres: 3, 'três': 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10,
  'meia duzia': 6, 'meia dúzia': 6, 'uma duzia': 12, 'uma dúzia': 12,
});

const RE_WHATSAPP_PREFIX = /^\[?(?:\d{1,2}\/\d{1,2}(?:\/\d{2,4})?,?\s+\d{1,2}:\d{2}(?::\d{2})?|\d{1,2}:\d{2}(?::\d{2})?,?\s+\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\]?\s*(?:-\s*)?[^:]{1,40}:\s*/;
const RE_BULLET = /^\s*(?:[-*•·▪►✓✔☐☑✅⬜🔲🛒]+|\d{1,3}\s*[.)]\s+|\(\s*\)|\[\s*[xX ]?\s*\])\s*/u;
const RE_PRICE = /(?:r\$\s*)(\d{1,5}(?:[.,]\d{1,2})?)|(?:^|\s)(\d{1,5}[.,]\d{2})(?=\s|$)/i;

/**
 * Faz o parse de uma única linha ("2x leite", "leite 2", "arroz 5kg", "café - R$ 18,90", "duas cebolas").
 * @param {string} raw
 * @returns {ParsedLine | null}
 */
export function parseLine(raw) {
  let s = String(raw ?? '')
    .replace(RE_WHATSAPP_PREFIX, '')
    .replace(RE_BULLET, '')
    .replace(/[~_*]/g, ' ') // formatação do WhatsApp (*negrito*, _itálico_, ~riscado~)
    .replace(/\s+/g, ' ')
    .trim();
  if (!s) return null;
  // linhas de sistema / títulos óbvios
  if (/^(lista( de compras)?|compras|mercado|<m[ií]dia oculta>|mensagem apagada)[:!.]*$/i.test(s)) return null;

  /** @type {number|null} */
  let priceCents = null;
  const pm = RE_PRICE.exec(s);
  if (pm) {
    priceCents = parseMoney(pm[1] ?? pm[2]);
    s = (s.slice(0, pm.index) + ' ' + s.slice(pm.index + pm[0].length)).replace(/\s+/g, ' ').trim();
  }

  let qty = 1;
  let m;
  const countUnit = `(?:\\s*(?:${COUNT_UNITS})\\b\\.?)?`;

  if ((m = new RegExp(`^(\\d+(?:[.,]\\d+)?)\\s*(${MEASURE_UNITS})\\b\\.?\\s+(?:de\\s+)?(.+)$`, 'i').exec(s))) {
    // "1kg de carne" -> "Carne 1kg"
    s = `${m[3]} ${m[1]}${m[2].length > 3 ? ' ' : ''}${m[2].toLowerCase()}`;
  } else if ((m = new RegExp(`^(\\d{1,3})${countUnit}\\s*(?:de\\s+|[-:]\\s*)?(\\D.*)$`, 'i').exec(s))) {
    // "2 leite", "2x leite", "3 pct de macarrão", "2 - leite"
    qty = Number(m[1]);
    s = m[2];
  } else if ((m = /^x\s*(\d{1,3})\s+(.+)$/i.exec(s))) {
    qty = Number(m[1]);
    s = m[2];
  } else if ((m = new RegExp(`^(.+?)\\s*(?:[-:=]\\s*|\\(\\s*)?(?:x\\s*)?(\\d{1,3})${countUnit}\\s*\\)?$`, 'i').exec(s))
    && !new RegExp(`(?:${MEASURE_UNITS})$`, 'i').test(m[1]) && /\D/.test(m[1])) {
    // "leite 2", "leite x2", "leite (2)", "leite - 2un"
    qty = Number(m[2]);
    s = m[1];
  } else {
    const lower = s.toLowerCase();
    for (const [word, n] of Object.entries(NUMBER_WORDS).sort((a, b) => b[0].length - a[0].length)) {
      if (lower.startsWith(word + ' ')) {
        qty = n;
        s = s.slice(word.length).replace(new RegExp(`^\\s*(?:(?:${COUNT_UNITS})\\b\\.?\\s*)?(?:de\\s+)?`, 'i'), '');
        break;
      }
    }
  }

  s = s.replace(/^[\s\-:,.]+|[\s\-:,.]+$/g, '').trim();
  if (!s || !/[a-zà-ú]/i.test(s)) return null;
  if (!Number.isFinite(qty) || qty <= 0) qty = 1;
  return { name: capitalize(s), qty: Math.min(Math.round(qty), 999), priceCents };
}

/**
 * Faz o parse de um texto colado (lista do WhatsApp). Divide por linha e por vírgula/ponto-e-vírgula
 * (vírgula decimal entre dígitos é preservada). Itens repetidos são somados.
 * @param {string} text
 * @returns {ParsedLine[]}
 */
export function parseList(text) {
  const segments = String(text ?? '')
    .split(/\r?\n/)
    .flatMap((line) => line.replace(RE_WHATSAPP_PREFIX, '').split(/;|,(?!\d)|(?<!\d),/));

  /** @type {Map<string, ParsedLine>} */
  const merged = new Map();
  for (const seg of segments) {
    const p = parseLine(seg);
    if (!p) continue;
    const k = p.name.toLowerCase();
    const prev = merged.get(k);
    if (prev) {
      prev.qty += p.qty;
      prev.priceCents ??= p.priceCents;
    } else merged.set(k, p);
  }
  return [...merged.values()];
}
