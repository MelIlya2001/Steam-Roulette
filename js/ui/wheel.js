import { el, gameBadge, image, safeImageUrl } from '../core/dom.js';
import { formatPercent } from '../core/format.js';
import { t } from '../core/i18n.js';
import { achievementName } from '../domain/achievements.js';

function cell(achievement) {
  const unlocked = Boolean(achievement?.unlocked);
  const iconBox = el('span', { class: 'roulette-cell__icon', 'aria-hidden': 'true' });
  const iconUrl = safeImageUrl(unlocked ? achievement.icon : achievement?.iconLocked || achievement?.icon);
  if (iconUrl) {
    const img = image(iconUrl, '', '', { lazy: true });
    img.addEventListener('error', () => {
      img.remove();
      iconBox.textContent = '🏆';
    });
    iconBox.append(img);
  } else {
    iconBox.textContent = '🏆';
  }
  if (achievement?.appid) {
    iconBox.append(gameBadge(achievement.gameIcon, achievement.gameName, 'roulette-cell__game-badge'));
  }

  const meta = [];
  if (achievement?.gameName) meta.push(achievement.gameName);
  if (Number.isFinite(achievement?.percent)) meta.push(formatPercent(achievement.percent));
  if (achievement?.hidden) meta.push(t('common.hidden'));
  if (unlocked) meta.push(t('common.unlocked'));

  const node = el(
    'div',
    {
      class: 'roulette-cell ' + (unlocked ? 'is-unlocked' : 'is-locked'),
      title: [achievement?.gameName, achievementName(achievement)].filter(Boolean).join(' · '),
    },
    [
      iconBox,
      el('div', { class: 'roulette-cell__body' }, [
        el('span', { class: 'roulette-cell__name', text: achievementName(achievement) }),
        el('span', { class: 'roulette-cell__meta', text: meta.join(' · ') || 'Steam' }),
      ]),
    ],
  );
  return node;
}

export function createWheel({ track, viewport }) {
  let animating = false;

  function resetTransform() {
    track.style.setProperty('transition', 'none');
    track.style.setProperty('transform', 'translate3d(0, 0, 0)');
  }

  function renderIdle(pool) {
    if (animating) return;
    track.replaceChildren();
    if (!Array.isArray(pool) || pool.length === 0) {
      resetTransform();
      return;
    }
    const fragment = document.createDocumentFragment();
    const length = Math.min(18, Math.max(9, pool.length));
    for (let i = 0; i < length; i++) {
      fragment.append(cell(pool[i % pool.length]));
    }
    track.append(fragment);
    resetTransform();
    // Принудительный reflow, чтобы следующий transform анимировался с нуля.
    void track.offsetWidth;
  }

  function renderRibbon(ribbon) {
    track.replaceChildren();
    const fragment = document.createDocumentFragment();
    for (const achievement of ribbon) fragment.append(cell(achievement));
    track.append(fragment);
    resetTransform();
    void track.offsetWidth;
  }

  function wait(ms) {
    return new Promise((resolve) => window.setTimeout(resolve, ms));
  }

  function nextFrame() {
    return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }

  async function animate(ribbon, winnerIndex, { duration = 5200 } = {}) {
    if (animating) return false;
    if (!Array.isArray(ribbon) || ribbon.length === 0) return false;
    animating = true;

    renderRibbon(ribbon);
    const targetCell = track.children[winnerIndex];
    if (!targetCell) {
      animating = false;
      return false;
    }

    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const actualDuration = reduced ? 450 : duration;

    await nextFrame();
    const viewportWidth = viewport.clientWidth || 1;
    const cellCenter = targetCell.offsetLeft + targetCell.offsetWidth / 2;
    const targetX = Math.round(viewportWidth / 2 - cellCenter);

    track.style.setProperty('transition', `transform ${actualDuration}ms cubic-bezier(0.08, 0.82, 0.17, 1)`);
    track.style.setProperty('transform', `translate3d(${targetX}px, 0, 0)`);

    await wait(actualDuration + 120);
    animating = false;
    return true;
  }

  function clear() {
    track.replaceChildren();
    resetTransform();
  }

  return {
    renderIdle,
    animate,
    clear,
    get animating() {
      return animating;
    },
  };
}
