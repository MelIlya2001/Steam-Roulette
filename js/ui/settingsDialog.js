import { $, el, image, initials, safeImageUrl } from '../core/dom.js';
import { STEAM } from '../config.js';

const SOURCE_LABELS = {
  steam: 'Steam OpenID',
  manual: 'SteamID вручную',
  demo: 'Демо-режим',
};

export function createSettingsDialog({
  onClose,
  onExport,
  onImport,
  onWipe,
  onLogout,
  onChangeKey,
  onForgetKey,
}) {
  const dialog = $('#settingsDialog');
  const close = $('#btnCloseSettings');
  const avatar = $('#settingsAvatar');
  const persona = $('#settingsPersona');
  const steamId = $('#settingsSteamId');
  const loginType = $('#settingsLoginType');
  const steamLink = $('#settingsSteamLink');
  const keyStatus = $('#settingsKeyStatus');
  const changeKey = $('#btnChangeKey');
  const forgetKey = $('#btnForgetKey');
  const exportButton = $('#btnSettingsExport');
  const importButton = $('#btnSettingsImport');
  const wipeButton = $('#btnWipeData');
  const logoutButton = $('#btnLogout');

  function closeDialog() {
    if (dialog.open) dialog.close();
  }

  close.addEventListener('click', closeDialog);
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    closeDialog();
  });
  dialog.addEventListener('close', () => onClose?.());

  changeKey.addEventListener('click', () => {
    closeDialog();
    onChangeKey?.();
  });
  forgetKey.addEventListener('click', () => onForgetKey?.());
  exportButton.addEventListener('click', () => onExport?.());
  importButton.addEventListener('click', () => onImport?.());
  wipeButton.addEventListener('click', () => onWipe?.());
  logoutButton.addEventListener('click', () => onLogout?.());

  function renderAvatar(profile) {
    avatar.replaceChildren();
    const url = safeImageUrl(profile?.avatar);
    if (url) {
      const img = image(url, '', '', { lazy: false });
      img.addEventListener('error', () => {
        img.remove();
        avatar.textContent = initials(profile?.personaName || '?');
      });
      avatar.append(img);
    } else {
      avatar.textContent = initials(profile?.personaName || '?');
    }
  }

  return {
    open({ profile, session, hasKey, rememberKey, demo }) {
      renderAvatar(profile || session);

      persona.textContent = profile?.personaName || session?.personaName || 'Steam-профиль';
      steamId.textContent =
        session?.steamid ||
        (demo ? 'Локальный демо-профиль' : 'SteamID недоступен');
      loginType.textContent = SOURCE_LABELS[session?.source] || SOURCE_LABELS.steam;

      if (session?.steamid) {
        steamLink.href = STEAM.profileBase + session.steamid;
        steamLink.hidden = false;
      } else {
        steamLink.hidden = true;
      }

      if (demo) {
        keyStatus.textContent = 'Демо-режим: Steam Web API не используется.';
      } else if (hasKey) {
        keyStatus.textContent = rememberKey
          ? 'Ключ подключён и хранится в localStorage этого браузера.'
          : 'Ключ подключён и хранится только до закрытия вкладки (sessionStorage).';
      } else {
        keyStatus.textContent = 'Ключ не подключён. Библиотека и достижения Steam недоступны.';
      }

      changeKey.hidden = demo;
      forgetKey.hidden = demo || !hasKey;
      importButton.disabled = demo;
      importButton.title = demo ? 'Импорт недоступен в демо-режиме' : '';
      wipeButton.hidden = false;
      logoutButton.textContent = demo ? 'Выйти из демо' : 'Выйти из профиля';

      if (!dialog.open) dialog.showModal();
    },
    close: closeDialog,
    get isOpen() {
      return dialog.open;
    },
  };
}
