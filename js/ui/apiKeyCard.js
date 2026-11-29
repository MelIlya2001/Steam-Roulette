import { $, show } from '../core/dom.js';
import { STEAM } from '../config.js';
import { t } from '../core/i18n.js';

export function createApiKeyCard({ onSubmit }) {
  const card = $('#apiKeyCard');
  const form = $('#apiKeyForm');
  const input = $('#apiKeyInput');
  const remember = $('#rememberKey');
  const status = $('#apiKeyStatus');
  const toggle = $('#btnToggleKey');
  const submit = $('#btnConnectKey');

  let busy = false;

  function setStatus(message, type = 'error') {
    status.hidden = false;
    status.className = 'form-status form-status--' + (type === 'success' ? 'success' : 'error');
    status.textContent = message;
  }

  function clearStatus() {
    status.hidden = true;
    status.textContent = '';
    status.className = 'form-status';
  }

  function setBusy(value) {
    busy = value;
    submit.disabled = value;
    input.disabled = value;
    remember.disabled = value;
    submit.setAttribute('aria-busy', value ? 'true' : 'false');
    submit.textContent = value ? t('keycard.checking') : t('keycard.check');
  }

  toggle.addEventListener('click', () => {
    const showing = input.type === 'text';
    input.type = showing ? 'password' : 'text';
    toggle.textContent = showing ? t('common.show') : t('common.hide');
    toggle.setAttribute('aria-pressed', showing ? 'false' : 'true');
    input.focus();
  });

  input.addEventListener('input', () => {
    if (!status.hidden) clearStatus();
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (busy) return;
    const key = input.value.trim();
    if (!STEAM.apiKeyPattern.test(key)) {
      setStatus(t('keycard.invalid'), 'error');
      input.focus();
      return;
    }
    onSubmit?.({ key: key.toLowerCase(), remember: remember.checked });
  });

  return {
    show(visible) {
      card.hidden = !visible;
    },
    isVisible() {
      return !card.hidden;
    },
    setStatus,
    clearStatus,
    setBusy,
    setRemember(value) {
      remember.checked = Boolean(value);
    },
    reset() {
      input.value = '';
      input.type = 'password';
      toggle.textContent = t('common.show');
      toggle.setAttribute('aria-pressed', 'false');
      setBusy(false);
      clearStatus();
    },
    focus() {
      card.scrollIntoView({ behavior: 'smooth', block: 'center' });
      window.setTimeout(() => input.focus({ preventScroll: true }), 250);
    },
    clear() {
      input.value = '';
      input.type = 'password';
      toggle.textContent = t('common.show');
      toggle.setAttribute('aria-pressed', 'false');
      setBusy(false);
      clearStatus();
      card.hidden = true;
    },
  };
}
