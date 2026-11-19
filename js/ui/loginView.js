import { $, show } from '../core/dom.js';
import { APP } from '../config.js';
import { parseManualSteamId } from '../services/steamAuth.js';

const MANUAL_ERRORS = {
  empty: 'Введите SteamID64 или ссылку на профиль.',
  vanity: 'Короткие ссылки /id/… не поддерживаются: скопируйте ссылку вида steamcommunity.com/profiles/765…',
  format: 'Не удалось распознать SteamID64. Нужно 17 цифр, начинающиеся с 7656119, или ссылка /profiles/.',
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
          ? 'Вход через Steam не работает с файла. Откройте сайт по http(s) — например, через GitHub Pages.'
          : 'Не удалось начать вход через Steam. Попробуйте ещё раз.',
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
