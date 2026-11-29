import { $, el } from '../core/dom.js';
import { formatDate } from '../core/format.js';
import { t } from '../core/i18n.js';
import { SITE_ACHIEVEMENTS, SITE_ACHIEVEMENT_MAP } from '../data/siteAchievements.js';

export function createAchievementsView() {
  const earnedValue = $('#siteAchEarned');
  const totalValue = $('#siteAchTotal');
  const percentChip = $('#siteAchPercent');
  const bar = $('#siteAchBar');
  const grid = $('#siteAchGrid');

  function card(achievement, earnedAt, stats) {
    const earned = Boolean(earnedAt);
    const progress = achievement.progress(stats);
    const ratio = progress.target > 0 ? Math.min(1, progress.current / progress.target) : 0;
    const progressBar = el('div', { class: 'progress' }, [el('span')]);
    progressBar.firstElementChild.style.setProperty('--progress', `${Math.round(ratio * 100)}%`);

    return el(
      'article',
      { class: 'site-ach' + (earned ? ' is-earned' : '') },
      [
        el('span', { class: 'site-ach__icon', 'aria-hidden': 'true', text: achievement.emoji }),
        el('div', { class: 'site-ach__body' }, [
          el('span', { class: 'site-ach__category', text: achievement.category }),
          el('span', { class: 'site-ach__title', text: achievement.title }),
          el('span', { class: 'site-ach__desc', text: achievement.desc }),
          el('div', { class: 'site-ach__footer' }, [
            el('span', {
              text: earned
                ? t('siteAch.earnedOn', { date: formatDate(earnedAt) })
                : `${progress.current} / ${progress.target}`,
            }),
            el('div', { class: 'site-ach__progress' }, [progressBar]),
          ]),
        ]),
      ],
    );
  }

  return {
    render(stats, earnedMap) {
      const earned = earnedMap && typeof earnedMap === 'object' ? earnedMap : {};
      const knownEarned = SITE_ACHIEVEMENTS.filter((item) => Number(earned[item.id]) > 0);
      const total = SITE_ACHIEVEMENTS.length;
      const count = knownEarned.length;
      const percent = total ? Math.round((count / total) * 100) : 0;

      earnedValue.textContent = String(count);
      totalValue.textContent = String(total);
      percentChip.textContent = `${percent}%`;
      bar.style.setProperty('--progress', `${percent}%`);

      const ordered = [
        ...knownEarned,
        ...SITE_ACHIEVEMENTS.filter((item) => !knownEarned.some((earnedItem) => earnedItem.id === item.id)),
      ];
      const fragment = document.createDocumentFragment();
      for (const achievement of ordered) {
        fragment.append(card(achievement, earned[achievement.id], stats));
      }
      grid.replaceChildren(fragment);
    },
    clear() {
      earnedValue.textContent = '0';
      totalValue.textContent = String(SITE_ACHIEVEMENTS.length);
      percentChip.textContent = '0%';
      bar.style.setProperty('--progress', '0%');
      grid.replaceChildren();
    },
    get count() {
      return SITE_ACHIEVEMENT_MAP.size;
    },
  };
}
