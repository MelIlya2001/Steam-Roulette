import { $, el, safeImageUrl } from '../core/dom.js';
import { formatCount } from '../core/format.js';
import { achievementDescription, achievementName } from '../domain/achievements.js';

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

  const tags = [];
  if (achievement.hidden) tags.push(el('span', { class: 'tag tag--hidden', text: 'скрытое' }));
  if (Number.isFinite(achievement.percent) && achievement.percent < 10) {
    tags.push(el('span', { class: 'tag tag--rare', text: 'редкое' }));
  }
  if (achievement.unlocked) tags.push(el('span', { class: 'tag tag--unlocked', text: 'уже закрыто' }));

  return el('div', { class: 'result-ach' }, [
    iconBox,
    el('div', { class: 'result-ach__body' }, [
      el('div', { class: 'result-ach__title' }, [
        el('span', { text: achievementName(achievement) }),
        ...tags,
      ]),
      el('p', { class: 'result-ach__desc', text: achievementDescription(achievement) }),
      el('p', {
        class: 'result-ach__stat',
        text: Number.isFinite(achievement.percent)
          ? `Закрыли ${achievement.percent.toFixed(1).replace('.', ',')}% игроков`
          : 'Глобальный процент недоступен',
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

  let pending = null;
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
    pending = action ? { action, options: collectOptions(), result: lastResult } : null;
    dialog.close();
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

  dialog.addEventListener('close', () => {
    const action = pending;
    pending = null;
    if (action) onAction?.(action.action, action.options, action.result);
    onClosed?.();
  });

  return {
    open(result) {
      if (dialog.open) return;
      lastResult = result;
      resetForm();

      eyebrow.textContent = result.mode === 'single' ? 'Выпало достижение' : 'Выпала пачка';
      title.textContent =
        result.winners.length === 1
          ? achievementName(result.winners[0])
          : formatCount(result.winners.length, 'достижение', 'достижения', 'достижений');
      sub.textContent = `${result.gameName} · прими вызов и закрой его в Steam.`;

      const fragment = document.createDocumentFragment();
      for (const achievement of result.winners) fragment.append(resultItem(achievement));
      list.replaceChildren(fragment);

      const unlockedCount = result.winners.filter((item) => item.unlocked).length;
      const notices = [];
      if (unlockedCount > 0) notices.push(`Среди выбранных уже закрыто: ${unlockedCount}.`);
      if (result.mode === 'pack-one') notices.push('Для выполнения достаточно закрыть любое одно достижение.');
      if (result.demo) notices.push('Демо-режим: прогресс не сохраняется на диск.');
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
      if (dialog.open) dialog.close();
    },
    get isOpen() {
      return dialog.open;
    },
  };
}
