import { $, el, safeImageUrl, svgIcon } from '../core/dom.js';
import { formatDate, formatDuration } from '../core/format.js';
import { CHALLENGE_STATUS_LABELS, MODE_LABELS } from '../config.js';
import { modeSummary } from '../domain/roulette.js';
import { optionLabels, timerRemaining } from '../domain/challenges.js';

export function createChallengeView({ onCheck, onComplete, onAbandon, onOpenGame }) {
  const container = $('#activeChallenge');
  let timerId = 0;
  let activeButtons = [];
  let currentChallenge = null;

  function stopTimer() {
    if (timerId) {
      window.clearInterval(timerId);
      timerId = 0;
    }
  }

  function achievementChip(achievement, progress) {
    const done = Boolean(progress?.unlockedNames?.has(achievement.apiName));
    const iconUrl = safeImageUrl(achievement.icon);
    const iconNode = iconUrl
      ? el('img', { src: iconUrl, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' })
      : el('span', { class: 'challenge-ach__fallback', 'aria-hidden': 'true', text: '🏆' });
    return el(
      'span',
      {
        class: 'challenge-ach' + (done ? ' is-done' : ''),
        title: done ? achievement.name + ' — закрыто' : achievement.name,
      },
      [iconNode, el('span', { text: achievement.name }), done ? el('span', { 'aria-hidden': 'true', text: '✓' }) : null],
    );
  }

  function timerChip() {
    if (!currentChallenge?.timerEndsAt) return null;
    const chip = el('span', { class: 'timer-chip' }, [
      svgIcon('clock'),
      el('span', { text: formatDuration(timerRemaining(currentChallenge)) }),
    ]);
    return chip;
  }

  function tickTimer(chip) {
    if (!chip || !currentChallenge?.timerEndsAt) return;
    const remaining = timerRemaining(currentChallenge);
    const label = chip.querySelector('span:last-child');
    if (remaining <= 0) {
      chip.classList.add('is-expired');
      if (label) label.textContent = 'Время вышло';
      stopTimer();
      return;
    }
    if (label) label.textContent = formatDuration(remaining);
  }

  function setBusy(value) {
    for (const button of activeButtons) button.disabled = value;
  }

  function clear() {
    stopTimer();
    currentChallenge = null;
    activeButtons = [];
    container.replaceChildren();
  }

  function render(challenge, { progress = null, demo = false } = {}) {
    stopTimer();
    currentChallenge = challenge;
    activeButtons = [];
    container.replaceChildren();
    if (!challenge) return;

    const options = optionLabels(challenge.options);
    const chips = [
      el('span', { class: 'chip chip--gold', text: CHALLENGE_STATUS_LABELS.active }),
      el('span', { class: 'chip chip--small', text: MODE_LABELS[challenge.mode] || MODE_LABELS.single }),
      ...options.map((label) => el('span', { class: 'tag', text: label })),
      demo ? el('span', { class: 'chip chip--small chip--magenta', text: 'демо' }) : null,
    ].filter(Boolean);

    const achievements = el(
      'div',
      { class: 'challenge-card__achs' },
      challenge.achievements.map((achievement) => achievementChip(achievement, progress)),
    );

    let progressLine = null;
    if (progress) {
      const text =
        challenge.mode === 'pack-one'
          ? `Закрыто ${progress.achieved} из ${progress.total} — достаточно одного.`
          : `Закрыто ${progress.achieved} из ${progress.total}.`;
      progressLine = el('p', { class: 'challenge-progress', text });
    }

    const timer = timerChip();

    const checkButton = el(
      'button',
      { class: 'btn btn--small', type: 'button', title: 'Спросить Steam, закрыты ли достижения' },
      [svgIcon('refresh'), el('span', { text: 'Проверить' })],
    );
    checkButton.addEventListener('click', () => onCheck?.(challenge));

    const completeButton = el('button', {
      class: 'btn btn--ghost btn--small',
      type: 'button',
      text: 'Выполнить',
    });
    completeButton.addEventListener('click', () => onComplete?.(challenge));

    const abandonButton = el('button', {
      class: 'btn btn--ghost btn--small',
      type: 'button',
      text: 'Снять',
    });
    abandonButton.addEventListener('click', () => onAbandon?.(challenge));

    const openButton = onOpenGame
      ? el('button', { class: 'btn btn--ghost btn--small', type: 'button', text: 'К игре' })
      : null;
    openButton?.addEventListener('click', () => onOpenGame?.(challenge));

    activeButtons = [checkButton, completeButton, abandonButton, openButton].filter(Boolean);

    const card = el('article', { class: 'challenge-card', dataset: { challengeId: challenge.id } }, [
      el('div', { class: 'challenge-card__main' }, [
        el('div', { class: 'challenge-card__top' }, chips),
        el('h2', { text: challenge.gameName }),
        el('p', {
          class: 'challenge-card__sub',
          text: `${modeSummary(challenge.mode, challenge.achievements)} · принят ${formatDate(challenge.createdAt)}`,
        }),
        achievements,
        progressLine,
      ]),
      el('div', { class: 'challenge-card__side' }, [
        timer,
        el('div', { class: 'challenge-card__actions' }, activeButtons),
      ]),
    ]);

    container.append(card);

    if (timer) {
      tickTimer(timer);
      timerId = window.setInterval(() => tickTimer(timer), 1000);
    }
  }

  return { render, clear, setBusy };
}
