/*
 * Точка входа. Класс no-js снимается сразу, чтобы показать boot-screen.
 * Если модули не загрузились, пользователь увидит сообщение вместо пустой страницы.
 */
import { initI18n, t } from './core/i18n.js';

document.documentElement.classList.remove('no-js');
initI18n();

import('./app.js')
  .then(({ startApp }) => startApp())
  .catch((error) => {
    console.error('Steam Roulette boot failed:', error);
    const boot = document.getElementById('bootScreen');
    const spinner = boot?.querySelector('.spinner');
    spinner?.remove();
    const text = boot?.querySelector('p');
    if (text) {
      text.textContent = t('app.bootFailed');
    }
  });
