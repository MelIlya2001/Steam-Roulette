import { $, el, gameBadge, safeImageUrl, svgIcon } from '../core/dom.js';
import { formatDateTime, timeAgo } from '../core/format.js';
import { getLocale, t } from '../core/i18n.js';
import { CHALLENGE_STATUS_LABELS, MODE_LABELS } from '../config.js';
import { challengeGames, optionLabels, timerRemaining } from '../domain/challenges.js';

const STATUS_CLASSES = {
  active: 'chip--gold',
  completed: 'chip--green',
  abandoned: 'chip--danger',
};

function iconNode(challenge) {
  const achievement = challenge.achievements[0];
  const url = safeImageUrl(achievement?.icon);
  const box = el('span', { class: 'history-item__icon', 'aria-hidden': 'true' });
  if (url) {
    const img = el('img', { src: url, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' });
    img.addEventListener('error', () => {
      img.remove();
      box.textContent = '🏆';
    });
    box.append(img);
  } else {
    box.textContent = '🏆';
  }
  if (achievement?.appid) {
    box.append(gameBadge(achievement.gameIcon, achievement.gameName, 'history-item__game-badge'));
  }
  return box;
}

export function createHistoryView({ onComplete, onAbandon, onOpenGame }) {
  const list = $('#historyList');

  function actions(challenge) {
    const wrap = el('div', { class: 'history-item__actions' });
    if (onOpenGame) {
      const open = el('button', { class: 'btn btn--ghost', type: 'button', text: t('challengeView.toGame') });
      open.addEventListener('click', () => onOpenGame(challenge));
      wrap.append(open);
    }
    if (challenge.status === 'active') {
      const complete = el('button', { class: 'btn', type: 'button', text: t('challengeView.complete') });
      complete.addEventListener('click', () => onComplete?.(challenge));
      const abandon = el('button', { class: 'btn btn--ghost', type: 'button', text: t('challengeView.abandon') });
      abandon.addEventListener('click', () => onAbandon?.(challenge));
      wrap.append(complete, abandon);
    }
    return wrap;
  }

  function item(challenge) {
    const names = challenge.achievements.map((item) => item.name);
    const shownNames = names.slice(0, 5);
    const hiddenCount = names.length - shownNames.length;
    const options = optionLabels(challenge.options);
    const games = challengeGames(challenge);
    const expired = challenge.status === 'active' && timerRemaining(challenge) === 0 && challenge.timerEndsAt > 0;

    const chips = shownNames.map((name, index) => {
      const gameName = challenge.achievements[index]?.gameName;
      return el('span', {
        class: 'history-ach',
        text: name,
        title: [gameName, name].filter(Boolean).join(' · '),
      });
    });
    if (hiddenCount > 0) chips.push(el('span', { class: 'history-ach', text: `+${hiddenCount}` }));

    const meta = [
      el('span', {
        text: formatDateTime(challenge.createdAt),
        title: new Date(challenge.createdAt).toLocaleString(getLocale()),
      }),
      challenge.completedAt
        ? el('span', { text: t('historyView.completed', { when: timeAgo(challenge.completedAt) }) })
        : null,
      options.length ? el('span', { text: '· ' + options.join(', ') }) : null,
      expired ? el('span', { class: 'tag tag--hidden', text: t('historyView.timerExpired') }) : null,
    ].filter(Boolean);

    return el(
      'article',
      { class: 'history-item' + (challenge.status === 'active' ? ' history-item--active' : '') },
      [
        iconNode(challenge),
        el('div', { class: 'history-item__body' }, [
          el('div', { class: 'history-item__top' }, [
            el('span', { class: 'history-item__game', text: challenge.gameName }),
            games.length > 1
              ? el('span', {
                  class: 'history-item__games',
                  text: games.map((game) => game.name).join(' · '),
                  title: games.map((game) => game.name).join(', '),
                })
              : null,
            el('span', { class: 'history-item__mode', text: MODE_LABELS[challenge.mode] || MODE_LABELS.single }),
          ]),
          el('div', { class: 'history-item__achs' }, chips),
          el('div', { class: 'history-item__meta' }, meta),
        ]),
        el('div', { class: 'history-item__side' }, [
          el('span', {
            class: 'chip chip--small ' + (STATUS_CLASSES[challenge.status] || ''),
            text: CHALLENGE_STATUS_LABELS[challenge.status] || challenge.status,
          }),
          actions(challenge),
        ]),
      ],
    );
  }

  return {
    render(history) {
      if (!Array.isArray(history) || history.length === 0) {
        list.replaceChildren(
          el('div', { class: 'empty-state' }, [
            el('div', { class: 'empty-state__icon', 'aria-hidden': 'true', text: '📜' }),
            el('h3', { text: t('historyView.emptyTitle') }),
            el('p', { text: t('historyView.emptyText') }),
          ]),
        );
        return;
      }
      const fragment = document.createDocumentFragment();
      for (const challenge of history) fragment.append(item(challenge));
      list.replaceChildren(fragment);
    },
    clear() {
      list.replaceChildren();
    },
  };
}
