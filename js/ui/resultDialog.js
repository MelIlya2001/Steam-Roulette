import { $, el, gameBadge, safeImageUrl } from '../core/dom.js';
import { formatCount, formatPercent } from '../core/format.js';
import { countForms, t } from '../core/i18n.js';
import {
  achievementDescription,
  achievementName,
  achievementSearchUrl,
} from '../domain/achievements.js';

function achievementLink(achievement, className = '') {
  return el('a', {
    class: className,
    href: achievementSearchUrl(achievement),
    target: '_blank',
    rel: 'noopener noreferrer',
    title: t('resultView.googleTitle'),
    text: achievementName(achievement),
  });
}

function optionValue(input) {
  return Boolean(input?.checked);
}

function clampMinutes(value) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return 30;
  return Math.max(1, Math.min(720, n));
}

function resultItem(achievement) {
  const iconBox = el('div', { class: 'result-ach__icon', 'aria-hidden': 'true' });
  const iconUrl = safeImageUrl(achievement.unlocked ? achievement.icon : achievement.iconLocked || achievement.icon);
  if (iconUrl) {
    const img = el('img', { src: iconUrl, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' });
    img.addEventListener('error', () => {
      img.remove();
      iconBox.textContent = '🏆';
    });
    iconBox.append(img);
  } else {
    iconBox.textContent = '🏆';
  }
  if (achievement.appid) {
    iconBox.append(gameBadge(achievement.gameIcon, achievement.gameName, 'result-ach__game-badge'));
  }

  const tags = [];
  if (achievement.hidden) tags.push(el('span', { class: 'tag tag--hidden', text: t('common.hidden') }));
  if (Number.isFinite(achievement.percent) && achievement.percent < 10) {
    tags.push(el('span', { class: 'tag tag--rare', text: t('resultView.rare') }));
  }
  if (achievement.unlocked) {
    tags.push(el('span', { class: 'tag tag--unlocked', text: t('resultView.alreadyUnlocked') }));
  }

  return el('div', { class: 'result-ach' }, [
    iconBox,
    el('div', { class: 'result-ach__body' }, [
      el('div', { class: 'result-ach__title' }, [
        achievementLink(achievement, 'result-ach__link'),
        ...tags,
      ]),
      el('p', { class: 'result-ach__desc', text: achievementDescription(achievement) }),
      el('p', {
        class: 'result-ach__stat',
        text: [
          achievement.gameName,
          Number.isFinite(achievement.percent)
            ? t('resultView.unlockedBy', { percent: formatPercent(achievement.percent) })
            : t('resultView.percentUnknown'),
        ]
          .filter(Boolean)
          .join(' · '),
      }),
    ]),
  ]);
}

export function createResultDialog({ onAction, onClosed }) {
  const dialog = $('#resultDialog');
  const eyebrow = $('#resultEyebrow');
  const title = $('#resultTitle');
  const sub = $('#resultSub');
  const list = $('#resultList');
  const notice = $('#resultNotice');
  const accept = $('#btnAcceptChallenge');
  const complete = $('#btnCompleteNow');
  const reroll = $('#btnReroll');
  const close = $('#btnCloseResult');
  const timerToggle = $('#optTimer');
  const timerMinutes = $('#optTimerMinutes');
  const options = {
    timer: timerToggle,
    noGuide: $('#optNoGuide'),
    stream: $('#optStream'),
    screenshot: $('#optScreenshot'),
    hardcore: $('#optHardcore'),
    noSave: $('#optNoSave'),
  };

  let lastResult = null;

  function collectOptions() {
    const timer = optionValue(options.timer);
    return {
      timer: timer ? clampMinutes(timerMinutes.value) : 0,
      noGuide: optionValue(options.noGuide),
      stream: optionValue(options.stream),
      screenshot: optionValue(options.screenshot),
      hardcore: optionValue(options.hardcore),
      noSave: optionValue(options.noSave),
    };
  }

  function resetForm() {
    for (const input of Object.values(options)) input.checked = false;
    timerMinutes.value = '30';
    timerMinutes.disabled = true;
    notice.hidden = true;
    notice.textContent = '';
  }

  function closeDialog(action = '') {
    const payload = action ? { action, options: collectOptions(), result: lastResult } : null;
    dialog.close();
    if (payload) onAction?.(payload.action, payload.options, payload.result);
    onClosed?.();
  }

  timerToggle.addEventListener('change', () => {
    timerMinutes.disabled = !timerToggle.checked;
    if (timerToggle.checked) timerMinutes.focus();
  });

  accept.addEventListener('click', () => closeDialog('accept'));
  complete.addEventListener('click', () => closeDialog('complete'));
  reroll.addEventListener('click', () => closeDialog('reroll'));
  close.addEventListener('click', () => closeDialog(''));

  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    closeDialog('');
  });



  return {
    open(result) {
      if (dialog.open) return;
      lastResult = result;
      resetForm();

      const games = [];
      const seen = new Set();
      for (const winner of result.winners) {
        if (!winner?.appid || seen.has(winner.appid)) continue;
        seen.add(winner.appid);
        games.push(winner.gameName || t('common.game'));
      }

      eyebrow.textContent = result.mode === 'single'
        ? t('resultView.eyebrowSingle')
        : t('resultView.eyebrowPack');
      if (result.winners.length === 1) {
        title.replaceChildren(achievementLink(result.winners[0], 'result-title-link'));
      } else {
        title.textContent = formatCount(
          result.winners.length,
          ...countForms('count.achievement'),
        );
      }
      sub.textContent =
        games.length > 1
          ? t('resultView.subPack', {
              games: formatCount(games.length, ...countForms('count.game')),
              names: games.slice(0, 3).join(', ') + (games.length > 3 ? '…' : ''),
            })
          : t('resultView.subSingle', { game: games[0] || result.gameName || t('common.game') });

      const fragment = document.createDocumentFragment();
      for (const achievement of result.winners) fragment.append(resultItem(achievement));
      list.replaceChildren(fragment);

      const unlockedCount = result.winners.filter((item) => item.unlocked).length;
      const notices = [];
      if (unlockedCount > 0) notices.push(t('resultView.noticeUnlocked', { n: unlockedCount }));
      if (result.mode === 'pack-one') notices.push(t('resultView.noticePackOne'));
      if (result.demo) notices.push(t('resultView.noticeDemo'));
      if (notices.length) {
        notice.textContent = notices.join(' ');
        notice.hidden = false;
      }

      accept.disabled = false;
      complete.disabled = false;
      reroll.disabled = false;
      dialog.showModal();
    },
    close() {
      if (!dialog.open) return;
      dialog.close();
      onClosed?.();
    },
    get isOpen() {
      return dialog.open;
    },
  };
}
