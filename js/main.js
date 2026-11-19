/*
 * Точка входа. Класс no-js снимается сразу, чтобы показать boot-screen.
 * Если модули не загрузились, пользователь увидит сообщение вместо пустой страницы.
 */
document.documentElement.classList.remove('no-js');

import('./app.js')
  .then(({ startApp }) => startApp())
  .catch((error) => {
    console.error('Steam Roulette boot failed:', error);
    const boot = document.getElementById('bootScreen');
    const spinner = boot?.querySelector('.spinner');
    spinner?.remove();
    const text = boot?.querySelector('p');
    if (text) {
      text.textContent = 'Не удалось запустить приложение. Обновите страницу и проверьте консоль.';
    }
  });
