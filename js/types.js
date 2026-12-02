// @ts-check
/**
 * Tipos de domínio do MercadoFácil (JSDoc — validados por `tsc --noEmit` via jsconfig.json).
 * Valores monetários são SEMPRE inteiros em centavos para evitar erros de ponto flutuante.
 */

/**
 * @typedef {'Hortifruti'|'Açougue'|'Frios/Laticínios'|'Padaria'|'Mercearia'|'Bebidas'|'Congelados'|'Limpeza'|'Higiene'|'Outros'} Category
 */

/**
 * @typedef {Object} Item
 * @property {string} id
 * @property {string} name          Nome exibido
 * @property {string} key           Nome normalizado (chave de produto p/ histórico, dicionário e frequência)
 * @property {number} qty
 * @property {number|null} priceCents  Preço unitário em centavos
 * @property {Category} category
 * @property {boolean} checked      Já está no carrinho
 * @property {number} createdAt
 * @property {number} updatedAt     Usado para merge LWW na sincronização
 * @property {boolean} [deleted]    Tombstone (necessário p/ propagar exclusões na sincronização)
 */

/**
 * @typedef {Object} ListMeta
 * @property {string} name
 * @property {number|null} budgetCents
 * @property {number} updatedAt
 */

/**
 * @typedef {Object} PriceEntry
 * @property {number} priceCents
 * @property {number} at   timestamp (ms)
 */

/**
 * @typedef {Object} FrequencyEntry
 * @property {string} name
 * @property {number} count
 * @property {number} lastAt
 * @property {Category} category
 */

/**
 * @typedef {Object} SyncSettings
 * @property {boolean} enabled
 * @property {string} url
 * @property {string} anonKey
 * @property {string} code   Código da lista compartilhada (funciona como "senha" de acesso)
 * @property {string} deviceId
 */

/**
 * @typedef {Object} AppState
 * @property {number} version
 * @property {ListMeta} meta
 * @property {Item[]} items
 * @property {Record<string, Category>} userDict        Aprendizado: frase normalizada -> categoria
 * @property {Record<string, PriceEntry[]>} priceHistory  chave do produto -> compras (mais recente por último)
 * @property {Record<string, FrequencyEntry>} frequency
 * @property {SyncSettings} sync
 * @property {string[]} dirty   IDs de itens alterados ainda não enviados à nuvem ('__meta' p/ meta)
 * @property {boolean} [darkMode]
 */

/**
 * @typedef {Object} ParsedLine
 * @property {string} name
 * @property {number} qty
 * @property {number|null} priceCents
 * @property {Category} [category]
 */

export {};
