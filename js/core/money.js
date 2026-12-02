// @ts-check

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/**
 * Converte texto digitado em centavos. Aceita "4,99", "4.99", "R$ 1.234,56", "1234.5", "5".
 * Retorna null para vazio/inválido.
 * @param {string|number|null|undefined} input
 * @returns {number|null}
 */
export function parseMoney(input) {
  if (input === null || input === undefined) return null;
  if (typeof input === 'number') return Number.isFinite(input) ? Math.round(input * 100) : null;
  let s = String(input).replace(/r\$\s*/i, '').replace(/\s/g, '').trim();
  if (!s) return null;
  if (!/^\d[\d.,]*$/.test(s)) return null;

  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  const sepIdx = Math.max(lastComma, lastDot);

  if (sepIdx === -1) return Number(s) * 100;

  const decimals = s.slice(sepIdx + 1);
  const intPart = s.slice(0, sepIdx).replace(/[.,]/g, '');
  // "1.234" / "1.234.567" (grupos de 3 dígitos, sem vírgula) = milhar no padrão BR
  if (lastComma === -1 && /^\d{1,3}(\.\d{3})+$/.test(s)) {
    return Number(s.replace(/\./g, '')) * 100;
  }
  if (decimals.length > 2) return null;
  const cents = Number(intPart || '0') * 100 + Number(decimals.padEnd(2, '0') || '0');
  return Number.isFinite(cents) ? cents : null;
}

/** @param {number|null|undefined} cents */
export function formatMoney(cents) {
  return BRL.format((cents ?? 0) / 100);
}

/** Formato para campo de edição: "4,99" (sem R$). @param {number|null|undefined} cents */
export function formatMoneyInput(cents) {
  if (cents === null || cents === undefined) return '';
  return (cents / 100).toFixed(2).replace('.', ',');
}

/**
 * Variação percentual entre dois preços (inteiro arredondado).
 * @param {number} before
 * @param {number} now
 */
export function percentChange(before, now) {
  if (!before) return 0;
  return Math.round(((now - before) / before) * 100);
}
