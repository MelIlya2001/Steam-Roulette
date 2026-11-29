import { $ } from '../core/dom.js';
import { t } from '../core/i18n.js';

export function createConfirmDialog() {
  const dialog = $('#confirmDialog');
  const title = $('#confirmTitle');
  const message = $('#confirmMessage');
  const yes = $('#btnConfirmYes');
  const no = $('#btnConfirmNo');
  const close = $('#btnConfirmClose');
  let resolveCurrent = null;

  function finish(value) {
    if (!resolveCurrent) return;
    const resolve = resolveCurrent;
    resolveCurrent = null;
    dialog.close();
    resolve(value);
  }

  yes.addEventListener('click', () => finish(true));
  no.addEventListener('click', () => finish(false));
  close.addEventListener('click', () => finish(false));
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    finish(false);
  });
  dialog.addEventListener('close', () => {
    if (resolveCurrent) {
      const resolve = resolveCurrent;
      resolveCurrent = null;
      resolve(false);
    }
  });

  return {
    ask({
      title: heading = t('confirm.eyebrow'),
      message: text = '',
      confirmText = t('common.confirm'),
      cancelText = t('common.cancel'),
      danger = true,
    } = {}) {
      if (resolveCurrent) finish(false);
      title.textContent = heading;
      message.textContent = text;
      yes.textContent = confirmText;
      no.textContent = cancelText;
      yes.className = 'btn ' + (danger ? 'btn--danger' : '');
      dialog.showModal();
      return new Promise((resolve) => {
        resolveCurrent = resolve;
      });
    },
  };
}
