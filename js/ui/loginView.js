import { $, show } from '../core/dom.js';
import { APP } from '../config.js';
import { t } from '../core/i18n.js';
import { parseManualSteamId } from '../services/steamAuth.js';

const MANUAL_ERRORS = {
  get empty() {
    return t('login.error.empty');
  },
  get vanity() {
    return t('login.error.vanity');
  },
  get format() {
    return t('login.error.format');
  },
};

export function createLoginView({ onSteamLogin, onManualLogin, onDemo, toast }) {
  const steamButton = $('#btnSteamLogin');
  const demoButton = $('#btnDemo');
  const manualForm = $('#manualLoginForm');
  const manualInput = $('#manualSteamId');

  show(demoButton, APP.demoEnabled);

  steamButton.addEventListener('click', () => {
    try {
      onSteamLogin?.();
    } catch (error) {
      toast.error(
        error?.message === 'file-protocol'
          ? t('login.error.fileProtocol')
          : t('login.error.start'),
      );
    }
  });

  if (APP.demoEnabled) {
    demoButton.addEventListener('click', () => onDemo?.());
  }

  manualForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const parsed = parseManualSteamId(manualInput.value);
    if (parsed.error) {
      toast.warning(MANUAL_ERRORS[parsed.error] || MANUAL_ERRORS.format);
      manualInput.focus();
      return;
    }
    manualInput.value = '';
    onManualLogin?.(parsed.steamid);
  });

  return {
    reset() {
      manualInput.value = '';
    },
  };
}
