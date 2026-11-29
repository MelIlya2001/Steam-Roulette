import { t } from '../core/i18n.js';

const gamesCount = (stats) => Object.keys(stats.byGame || {}).length;

function achievement(id, emoji, check, progress) {
  return {
    id,
    emoji,
    get category() {
      return t(`siteAch.${id}.category`);
    },
    get title() {
      return t(`siteAch.${id}.title`);
    },
    get desc() {
      return t(`siteAch.${id}.desc`);
    },
    check,
    progress,
  };
}

export const SITE_ACHIEVEMENTS = [
  achievement(
    'first_spin',
    '🎰',
    (s) => s.spins >= 1,
    (s) => ({ current: Math.min(s.spins, 1), target: 1 }),
  ),
  achievement(
    'ten_spins',
    '🔟',
    (s) => s.spins >= 10,
    (s) => ({ current: Math.min(s.spins, 10), target: 10 }),
  ),
  achievement(
    'fifty_spins',
    '💥',
    (s) => s.spins >= 50,
    (s) => ({ current: Math.min(s.spins, 50), target: 50 }),
  ),
  achievement(
    'first_accept',
    '🤝',
    (s) => s.accepted >= 1,
    (s) => ({ current: Math.min(s.accepted, 1), target: 1 }),
  ),
  achievement(
    'first_complete',
    '🏆',
    (s) => s.completed >= 1,
    (s) => ({ current: Math.min(s.completed, 1), target: 1 }),
  ),
  achievement(
    'ten_complete',
    '👑',
    (s) => s.completed >= 10,
    (s) => ({ current: Math.min(s.completed, 10), target: 10 }),
  ),
  achievement(
    'twenty_five_complete',
    '🌟',
    (s) => s.completed >= 25,
    (s) => ({ current: Math.min(s.completed, 25), target: 25 }),
  ),
  achievement(
    'pack_all',
    '📦',
    (s) => (s.byMode?.['pack-all'] || 0) >= 1,
    (s) => ({ current: Math.min(s.byMode?.['pack-all'] || 0, 1), target: 1 }),
  ),
  achievement(
    'pack_one',
    '🎲',
    (s) => (s.byMode?.['pack-one'] || 0) >= 1,
    (s) => ({ current: Math.min(s.byMode?.['pack-one'] || 0, 1), target: 1 }),
  ),
  achievement(
    'hardcore',
    '💀',
    (s) => s.hardcoreCount >= 1,
    (s) => ({ current: Math.min(s.hardcoreCount, 1), target: 1 }),
  ),
  achievement(
    'five_games',
    '🎮',
    (s) => gamesCount(s) >= 5,
    (s) => ({ current: Math.min(gamesCount(s), 5), target: 5 }),
  ),
  achievement(
    'ten_games',
    '🗂️',
    (s) => gamesCount(s) >= 10,
    (s) => ({ current: Math.min(gamesCount(s), 10), target: 10 }),
  ),
  achievement(
    'hour_timer',
    '⏱️',
    (s) => s.totalMinutes >= 60,
    (s) => ({ current: Math.min(s.totalMinutes, 60), target: 60 }),
  ),
  achievement(
    'five_hours',
    '⌛',
    (s) => s.totalMinutes >= 300,
    (s) => ({ current: Math.min(s.totalMinutes, 300), target: 300 }),
  ),
  achievement(
    'night_owl',
    '🦉',
    (s) => s.nightSpins >= 1,
    (s) => ({ current: Math.min(s.nightSpins, 1), target: 1 }),
  ),
  achievement(
    'no_guides',
    '🚫',
    (s) => s.noGuideCompleted >= 1,
    (s) => ({ current: Math.min(s.noGuideCompleted, 1), target: 1 }),
  ),
  achievement(
    'screenshot',
    '📸',
    (s) => s.screenshotCompleted >= 1,
    (s) => ({ current: Math.min(s.screenshotCompleted, 1), target: 1 }),
  ),
  achievement(
    'timed',
    '⏳',
    (s) => s.timedCompleted >= 1,
    (s) => ({ current: Math.min(s.timedCompleted, 1), target: 1 }),
  ),
];

export const SITE_ACHIEVEMENT_MAP = new Map(SITE_ACHIEVEMENTS.map((item) => [item.id, item]));

export function evaluateSiteAchievements(stats, earned) {
  const next = { ...(earned || {}) };
  const newlyEarned = [];
  for (const achievement of SITE_ACHIEVEMENTS) {
    if (!next[achievement.id] && achievement.check(stats)) {
      next[achievement.id] = Date.now();
      newlyEarned.push(achievement);
    }
  }
  return { earned: next, newlyEarned };
}

export function siteAchievementProgress(stats) {
  const earned = SITE_ACHIEVEMENTS.filter((achievement) => achievement.check(stats)).length;
  return { earned, total: SITE_ACHIEVEMENTS.length };
}
