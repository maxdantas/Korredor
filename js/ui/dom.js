// @ts-check

/**
 * @template {HTMLElement} T
 * @param {string} sel
 * @param {ParentNode} [root]
 * @returns {T}
 */
export function $(sel, root = document) {
  const el = root.querySelector(sel);
  if (!el) throw new Error(`Elemento não encontrado: ${sel}`);
  return /** @type {T} */ (el);
}

/** Atualiza ícones Lucide sem quebrar caso a CDN esteja offline. */
export function refreshIcons() {
  try {
    /** @type {any} */ (globalThis).lucide?.createIcons();
  } catch { /* noop */ }
}

/** @param {string} id */
export function openModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.remove('hidden');
  el.classList.add('flex');
  refreshIcons();
}

/** @param {string} id */
export function closeModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.add('hidden');
  el.classList.remove('flex');
}

/** Conecta fechar por backdrop e botão `[data-close]` em todos `[data-modal]`. */
export function wireAllModals() {
  document.querySelectorAll('[data-modal]').forEach((modal) => {
    modal.addEventListener('click', (e) => {
      const target = /** @type {HTMLElement} */ (e.target);
      if (target === modal || target.closest('[data-close]')) closeModal(modal.id);
    });
  });
}

/** Formatação estilo caixa eletrônico (ex.: "499" -> "4,99") igual ao MVP original. @param {HTMLInputElement} input */
export function formatCurrencyInput(input) {
  const digits = input.value.replace(/\D/g, '');
  if (!digits) {
    input.value = '';
    return;
  }
  const num = parseInt(digits, 10) / 100;
  input.value = num.toFixed(2).replace('.', ',');
}

/** @type {ReturnType<typeof setTimeout> | undefined} */
let toastTimer;

/**
 * Toast flutuante com ação opcional (ex.: "Desfazer", "Atualizar").
 * @param {string} message
 * @param {{ action?: string, onAction?: () => void, duration?: number }} [opts]
 */
export function toast(message, { action, onAction, duration = 2800 } = {}) {
  const el = $('#toast');
  const msg = $('#toast-message');
  const btn = /** @type {HTMLButtonElement} */ ($('#toast-action'));

  msg.textContent = message;
  if (action && onAction) {
    btn.textContent = action;
    btn.hidden = false;
    btn.onclick = () => {
      hideToast();
      onAction();
    };
  } else {
    btn.hidden = true;
    btn.onclick = null;
  }

  el.classList.remove('opacity-0', '-translate-y-2', 'pointer-events-none');
  el.classList.add('opacity-100', 'translate-y-0');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, duration);
}

function hideToast() {
  const el = $('#toast');
  el.classList.remove('opacity-100', 'translate-y-0');
  el.classList.add('opacity-0', '-translate-y-2', 'pointer-events-none');
}

/**
 * Preserva foco e seleção de um campo durante re-render.
 * @param {HTMLElement} container
 * @param {() => void} render
 */
export function preservingFocus(container, render) {
  const active = /** @type {HTMLInputElement|null} */ (document.activeElement);
  const inside = active && container.contains(active);
  const id = inside ? active.closest('[data-id]')?.getAttribute('data-id') : null;
  const field = inside ? active.dataset.field : null;
  const selStart = inside ? active.selectionStart : null;
  const selEnd = inside ? active.selectionEnd : null;
  const value = inside ? active.value : null;
  const scrollY = window.scrollY;

  render();

  if (id && field) {
    const next = /** @type {HTMLInputElement|null} */ (container.querySelector(`[data-id="${CSS.escape(id)}"] [data-field="${field}"]`));
    if (next) {
      if (value !== null) next.value = value;
      next.focus({ preventScroll: true });
      try { next.setSelectionRange(selStart, selEnd); } catch { /* noop */ }
    }
  }
  window.scrollTo({ top: scrollY });
}

/** Formata data curta pt-BR. @param {number} ts */
export const shortDate = (ts) => new Date(ts).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

/** Vibração leve (feedback tátil), quando suportado. */
export const haptic = (ms = 10) => { try { navigator.vibrate?.(ms); } catch { /* noop */ } };
