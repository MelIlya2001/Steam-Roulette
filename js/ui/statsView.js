import { $, el } from '../core/dom.js';
import {
  formatCount,
  formatDate,
  formatPlaytime,
} from '../core/format.js';
import { countForms, t } from '../core/i18n.js';
import { MODE_LABELS } from '../config.js';
import { SITE_ACHIEVEMENTS } from '../data/siteAchievements.js';

function statCard(label, value, sub) {
  return el('article', { class: 'stat-card' }, [
    el('span', { class: 'stat-card__label', text: label }),
    el('span', { class: 'stat-card__value', text: value }),
    el('span', { class: 'stat-card__sub', text: sub || '' }),
  ]);
}

function rate(part, whole) {
  if (!whole) return 0;
  return Math.round((part / whole) * 100);
}

export function createStatsView() {
  const grid = $('#statsGrid');
  const modeBars = $('#modeBars');
  const topGames = $('#topGames');

  function render(stats) {
    const gameEntries = Object.entries(stats.byGame || {});
    const earnedSite = SITE_ACHIEVEMENTS.filter((item) => item.check(stats)).length;
    const conversion = rate(stats.accepted, stats.spins);
    const winrate = rate(stats.completed, stats.accepted);
    const abandonRate = rate(stats.abandoned, stats.accepted);

    grid.replaceChildren(
      statCard(
        t('statsView.spins'),
        String(stats.spins),
        stats.firstSpinAt ? t('statsView.since', { date: formatDate(stats.firstSpinAt) }) : t('statsView.noneYet'),
      ),
      statCard(t('statsView.accepted'), String(stats.accepted), t('statsView.ofSpins', { n: conversion })),
      statCard(t('statsView.completed'), String(stats.completed), t('statsView.winrate', { n: winrate })),
      statCard(t('statsView.abandoned'), String(stats.abandoned), t('statsView.ofAccepted', { n: abandonRate })),
      statCard(
        t('statsView.timerMinutes'),
        String(stats.totalMinutes),
        stats.totalMinutes >= 60
          ? t('statsView.approx', { time: formatPlaytime(stats.totalMinutes) })
          : t('statsView.noTimers'),
      ),
      statCard(
        t('statsView.gamesInRoulette'),
        String(gameEntries.length),
        gameEntries.length
          ? formatCount(gameEntries.length, ...countForms('count.game'))
          : t('statsView.chooseFirstGame'),
      ),
      statCard(
        t('statsView.hardcore'),
        String(stats.hardcoreCount),
        stats.hardcoreCount ? t('statsView.hardcoreAccepted') : t('statsView.never'),
      ),
      statCard(
        t('statsView.siteAch'),
        `${earnedSite}/${SITE_ACHIEVEMENTS.length}`,
        t('statsView.progress', { n: rate(earnedSite, SITE_ACHIEVEMENTS.length) }),
      ),
    );

    const modes = ['single', 'pack-all', 'pack-one'];
    const maxMode = Math.max(1, ...modes.map((mode) => stats.byMode?.[mode] || 0));
    const modeFragment = document.createDocumentFragment();
    for (const mode of modes) {
      const value = stats.byMode?.[mode] || 0;
      const fill = el('span', { class: 'bar-row__fill' });
      fill.style.setProperty('--bar', `${Math.round((value / maxMode) * 100)}%`);
      modeFragment.append(
        el('div', { class: 'bar-row' }, [
          el('span', { class: 'bar-row__label', text: MODE_LABELS[mode] }),
          el('div', { class: 'bar-row__track' }, [fill]),
          el('span', { class: 'bar-row__value', text: String(value) }),
        ]),
      );
    }
    modeBars.replaceChildren(modeFragment);

    const top = gameEntries
      .map(([appid, value]) => ({
        appid,
        name: value?.name || t('common.game'),
        spins: Number(value?.spins) || 0,
      }))
      .filter((item) => item.spins > 0)
      .sort((a, b) => b.spins - a.spins)
      .slice(0, 6);

    if (top.length === 0) {
      topGames.replaceChildren(
        el('div', { class: 'empty-state' }, [
          el('div', { class: 'empty-state__icon', 'aria-hidden': 'true', text: '🎮' }),
          el('h3', { text: t('statsView.topEmptyTitle') }),
          el('p', { text: t('statsView.topEmptyText') }),
        ]),
      );
    } else {
      const fragment = document.createDocumentFragment();
      top.forEach((item, index) => {
        fragment.append(
          el('div', { class: 'top-game' }, [
            el('span', { class: 'top-game__rank', text: '#' + (index + 1) }),
            el('span', { class: 'top-game__name', text: item.name, title: item.name }),
            el('span', {
              class: 'top-game__value',
              text: formatCount(item.spins, ...countForms('count.spin')),
            }),
          ]),
        );
      });
      topGames.replaceChildren(fragment);
    }
  }

  return {
    render,
    clear() {
      grid.replaceChildren();
      modeBars.replaceChildren();
      topGames.replaceChildren();
    },
  };
}
