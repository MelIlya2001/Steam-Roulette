import { el, svgIcon } from '../core/dom.js';

const ICONS = {
  success: 'check',
  error: 'x',
  warning: 'alert',
  info: 'info',
};

export function createToast(container) {
  let counter = 0;

  function show(message, type = 'info', { duration = 3500 } = {}) {
    if (!container) return;
    const id = ++counter;
    const node = el(
      'div',
      {
        class: `toast toast--${type}`,
        role: type === 'error' ? 'alert' : 'status',
        dataset: { toastId: id },
      },
      [
        el('span', { class: 'toast__icon', 'aria-hidden': 'true' }, [
          svgIcon(ICONS[type] || 'info', 'icon'),
        ]),
        el('span', { class: 'toast__text', text: String(message) }),
      ],
    );
    container.append(node);
    requestAnimationFrame(() => node.classList.add('is-visible'));

    const hide = () => {
      node.classList.remove('is-visible');
      window.setTimeout(() => node.remove(), 250);
    };
    window.setTimeout(hide, duration);
    node.addEventListener('click', hide);
    return id;
  }

  return {
    success: (message, options) => show(message, 'success', options),
    error: (message, options) => show(message, 'error', options),
    warning: (message, options) => show(message, 'warning', options),
    info: (message, options) => show(message, 'info', options),
    show,
  };
}
