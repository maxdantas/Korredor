// @ts-check
/**
 * Dicionário base PT-BR para categorização por corredores.
 * Termos são normalizados (sem acento) e comparados como palavras inteiras sobre a chave do produto
 * (stopwords removidas: "molho de tomate" -> "molho tomate"). Sufixo "*" = prefixo (ex.: "congelad*").
 * Plurais simples (s/es) são aceitos automaticamente.
 */

/** @type {import('../types.js').Category[]} Ordem dos corredores (fluxo típico do mercado). */
export const CATEGORIES = [
  'Hortifruti', 'Padaria', 'Açougue', 'Frios/Laticínios', 'Mercearia',
  'Bebidas', 'Congelados', 'Limpeza', 'Higiene', 'Outros',
];

/** @type {Record<import('../types.js').Category, string>} */
export const CATEGORY_ICONS = {
  Hortifruti: '🥬', Padaria: '🥖', 'Açougue': '🥩', 'Frios/Laticínios': '🧀', Mercearia: '🥫',
  Bebidas: '🥤', Congelados: '🧊', Limpeza: '🧽', Higiene: '🧴', Outros: '🛒',
};

/** Metadados visuais (Lucide + Tailwind) alinhados ao layout original do MercadoFácil. @type {Record<import('../types.js').Category, { full: string, lucide: string, badgeBg: string }>} */
export const CATEGORY_META = {
  Limpeza: { full: 'Limpeza & Utilidades', lucide: 'sparkles', badgeBg: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300' },
  Higiene: { full: 'Higiene Pessoal', lucide: 'bath', badgeBg: 'bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300' },
  Hortifruti: { full: 'Hortifruti & Feira', lucide: 'apple', badgeBg: 'bg-lime-100 text-lime-800 dark:bg-lime-950 dark:text-lime-300' },
  'Açougue': { full: 'Açougue & Peixaria', lucide: 'beef', badgeBg: 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300' },
  Mercearia: { full: 'Mercearia & Insumos', lucide: 'wheat', badgeBg: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' },
  'Frios/Laticínios': { full: 'Frios, Laticínios & Ovos', lucide: 'milk', badgeBg: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300' },
  Padaria: { full: 'Padaria & Matinais', lucide: 'croissant', badgeBg: 'bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300' },
  Bebidas: { full: 'Bebidas', lucide: 'cup-soda', badgeBg: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-300' },
  Congelados: { full: 'Congelados', lucide: 'snowflake', badgeBg: 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300' },
  Outros: { full: 'Outros / Utilidades', lucide: 'package', badgeBg: 'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-300' },
};

/** @type {Record<Exclude<import('../types.js').Category,'Outros'>, string[]>} */
export const BASE_DICTIONARY = {
  Hortifruti: [
    'alface', 'tomate', 'cebola', 'alho', 'batata', 'batata doce', 'cenoura', 'beterraba', 'abobrinha', 'abobora',
    'pepino', 'pimentao', 'brocolis', 'couve', 'couve flor', 'repolho', 'espinafre', 'rucula', 'agriao', 'cheiro verde',
    'salsinha', 'cebolinha', 'coentro', 'manjericao', 'hortela', 'gengibre', 'mandioca', 'aipim', 'macaxeira', 'inhame',
    'chuchu', 'quiabo', 'jilo', 'berinjela', 'vagem', 'milho espiga', 'espiga milho', 'banana', 'maca', 'laranja', 'limao',
    'mamao', 'melancia', 'melao', 'abacaxi', 'uva', 'morango', 'manga', 'pera', 'kiwi', 'abacate', 'goiaba', 'maracuja',
    'tangerina', 'mexerica', 'ponkan', 'caqui', 'ameixa', 'pessego', 'coco verde', 'verdura', 'legume', 'fruta', 'ovo',
    'cogumelo', 'champignon fresco',
  ],
  Padaria: [
    'pao', 'paes', 'pao frances', 'pao forma', 'pao integral', 'pao doce', 'pao queijo', 'bisnaguinha', 'baguete', 'bolo',
    'rosca', 'sonho', 'croissant', 'torrada', 'broa', 'cuca', 'salgado', 'coxinha', 'esfiha', 'sanduiche',
  ],
  'Açougue': [
    'carne', 'carne moida', 'patinho', 'acem', 'alcatra', 'picanha', 'fraldinha', 'maminha', 'contra file', 'file mignon',
    'costela', 'cupim', 'musculo', 'lagarto', 'coxao mole', 'coxao duro', 'paleta', 'bife', 'frango', 'peito frango',
    'coxa', 'sobrecoxa', 'asa', 'coracao', 'figado', 'linguica', 'linguica toscana', 'calabresa', 'bacon', 'pernil',
    'lombo', 'bisteca', 'porco', 'suino', 'carne porco', 'peixe', 'tilapia', 'salmao', 'merluza', 'camarao', 'sardinha fresca',
    'carne seca', 'charque', 'cordeiro',
  ],
  'Frios/Laticínios': [
    'leite', 'queijo', 'mussarela', 'muçarela', 'mucarela', 'prato', 'queijo prato', 'parmesao', 'queijo ralado', 'requeijao',
    'iogurte', 'manteiga', 'margarina', 'presunto', 'peito peru', 'mortadela', 'salame', 'blanquet', 'nata', 'coalhada',
    'ricota', 'cream cheese', 'queijo minas', 'cottage', 'provolone', 'gorgonzola', 'leite fermentado', 'yakult',
    'danone', 'petit suisse', 'salsicha',
  ],
  Mercearia: [
    'arroz', 'feijao', 'macarrao', 'espaguete', 'lasanha massa', 'farinha', 'farinha trigo', 'farinha mandioca', 'farofa',
    'fuba', 'aveia', 'granola', 'acucar', 'adocante', 'sal', 'oleo', 'azeite', 'vinagre', 'cafe', 'cha', 'achocolatado',
    'nescau', 'toddy', 'leite condensado', 'creme leite', 'leite coco', 'leite po', 'molho', 'molho tomate', 'extrato tomate',
    'catchup', 'ketchup', 'maionese', 'mostarda', 'tempero', 'sazon', 'caldo', 'caldo galinha', 'pimenta do reino',
    'oregano', 'colorau', 'canela', 'cominho', 'louro', 'biscoito', 'bolacha', 'cream cracker', 'wafer', 'salgadinho',
    'pipoca', 'milho pipoca', 'amendoim', 'castanha', 'chocolate', 'bombom', 'bala', 'chiclete', 'gelatina', 'pudim',
    'fermento', 'amido milho', 'maizena', 'milho verde', 'ervilha', 'seleta legumes', 'atum', 'sardinha', 'sardinha lata',
    'azeitona', 'palmito', 'champignon', 'cereal', 'sucrilhos', 'mel', 'geleia', 'doce leite', 'goiabada', 'pacoca',
    'lentilha', 'grao bico', 'tapioca', 'goma tapioca', 'cuscuz', 'flocao', 'miojo', 'macarrao instantaneo', 'polenta',
    'pure batata', 'batata palha', 'coco ralado', 'leite em po', 'racao',
  ],
  Bebidas: [
    'agua', 'agua mineral', 'agua gas', 'refrigerante', 'refri', 'coca', 'coca cola', 'guarana', 'fanta', 'sprite', 'pepsi',
    'suco', 'suco caixinha', 'cerveja', 'vinho', 'cachaca', 'vodka', 'whisky', 'gin', 'energetico', 'isotonico',
    'gatorade', 'cha gelado', 'agua coco', 'kombucha', 'tonica', 'espumante', 'licor',
  ],
  Congelados: [
    'congelad*', 'sorvete', 'picole', 'acai', 'polpa', 'polpa fruta', 'lasanha', 'pizza', 'nuggets', 'empanado',
    'hamburguer', 'batata frita', 'batata pre frita', 'gelo', 'pao queijo congelado', 'legumes congelados',
  ],
  Limpeza: [
    'detergente', 'sabao', 'sabao po', 'sabao liquido', 'sabao barra', 'sabao coco', 'lava roupa', 'amaciante',
    'agua sanitaria', 'cloro', 'alvejante', 'desinfetante', 'multiuso', 'limpa vidro', 'lustra movel', 'esponja',
    'esponja aco', 'bombril', 'palha aco', 'pano chao', 'pano prato', 'flanela', 'vassoura', 'rodo', 'balde',
    'saco lixo', 'papel toalha', 'guardanapo', 'papel aluminio', 'filme pvc', 'alcool', 'veja', 'pinho sol', 'tira manchas',
    'inseticida', 'repelente', 'luva', 'limpador', 'cera', 'odorizador', 'bom ar', 'pastilha sanitaria', 'filtro cafe',
    'fosforo', 'vela', 'pilha', 'lampada',
  ],
  Higiene: [
    'sabonete', 'sabonete liquido', 'shampoo', 'xampu', 'condicionador', 'creme dental', 'pasta dente', 'escova dente',
    'fio dental', 'enxaguante', 'enxaguante bucal', 'desodorante', 'papel higienico', 'absorvente', 'fralda',
    'lenco umedecido', 'cotonete', 'algodao', 'aparelho barbear', 'gilete', 'lamina', 'espuma barbear', 'hidratante',
    'protetor solar', 'creme cabelo', 'creme pentear', 'alcool gel', 'curativo', 'band aid', 'lenco papel', 'talco',
  ],
};

/**
 * Modificadores contextuais: quando presentes, sobrepõem termos de 1 palavra
 * (ex.: "frango congelado" -> Congelados), mas perdem para frases explícitas de 2+ palavras.
 * @type {Array<[string, import('../types.js').Category]>}
 */
export const CONTEXT_MODIFIERS = [
  ['congelad*', 'Congelados'],
  ['zero lactose', 'Frios/Laticínios'],
];
