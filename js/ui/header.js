import { $, $$, el, image, initials, svgIcon } from '../core/dom.js';
import { t } from '../core/i18n.js';

const SOURCE_LABELS = {
  get steam() {
    return t('source.steam');
  },
  get manual() {
    return t('source.manual');
  },
  get demo() {
    return t('source.demo');
  },
};

export function createHeader({ onOpenSettings }) {
  const nav = $('#mainNav');
  const actions = $('#headerActions');
  const settingsButton = el(
    'button',
    {
      class: 'icon-btn',
      type: 'button',
      title: t('header.settings'),
      'aria-label': t('header.settings'),
    },
    [svgIcon('settings')],
  );
  settingsButton.addEventListener('click', () => onOpenSettings?.());

  function avatarNode(profile, name) {
    const node = el('span', { class: 'user-chip__avatar', 'aria-hidden': 'true' });
    if (profile?.avatar) {
      const img = image(profile.avatar, '', '', { lazy: false });
      img.addEventListener('error', () => {
        img.remove();
        node.textContent = initials(name);
      });
      node.append(img);
      if (img.hidden) {
        img.remove();
        node.textContent = initials(name);
      }
    } else {
      node.textContent = initials(name);
    }
    return node;
  }

  function render(profile, source = 'steam') {
    if (!profile) {
      clear();
      return;
    }
    const name = profile.personaName || t('common.steamProfile');
    const chip = el('div', { class: 'user-chip', title: name }, [
      avatarNode(profile, name),
      el('span', { class: 'user-chip__body' }, [
        el('span', { class: 'user-chip__name', text: name }),
        el('span', { class: 'user-chip__sub' }, [
          el('span', { class: 'user-chip__dot', 'aria-hidden': 'true' }),
          SOURCE_LABELS[source] || SOURCE_LABELS.steam,
        ]),
      ]),
    ]);
    actions.replaceChildren(chip, settingsButton);
    actions.hidden = false;
  }

  function clear() {
    actions.replaceChildren();
    actions.hidden = true;
  }

  function setVisible(visible) {
    nav.hidden = !visible;
    actions.hidden = !visible;
    if (!visible) clear();
  }

  function setRoute(route) {
    for (const link of $$('[data-route]', nav)) {
      if (link.dataset.route === route) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
  }

  return { render, clear, setVisible, setRoute };
}
