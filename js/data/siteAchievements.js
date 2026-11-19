const gamesCount = (stats) => Object.keys(stats.byGame || {}).length;

export const SITE_ACHIEVEMENTS = [
  {
    id: 'first_spin',
    emoji: '🎰',
    category: 'Прокрутки',
    title: 'Первая прокрутка',
    desc: 'Запустить рулетку впервые.',
    check: (s) => s.spins >= 1,
    progress: (s) => ({ current: Math.min(s.spins, 1), target: 1 }),
  },
  {
    id: 'ten_spins',
    emoji: '🔟',
    category: 'Прокрутки',
    title: 'Разогрев',
    desc: 'Сделать 10 прокруток.',
    check: (s) => s.spins >= 10,
    progress: (s) => ({ current: Math.min(s.spins, 10), target: 10 }),
  },
  {
    id: 'fifty_spins',
    emoji: '💥',
    category: 'Прокрутки',
    title: 'Маньяк рулетки',
    desc: 'Сделать 50 прокруток.',
    check: (s) => s.spins >= 50,
    progress: (s) => ({ current: Math.min(s.spins, 50), target: 50 }),
  },
  {
    id: 'first_accept',
    emoji: '🤝',
    category: 'Вызовы',
    title: 'Слово дано',
    desc: 'Принять первый вызов.',
    check: (s) => s.accepted >= 1,
    progress: (s) => ({ current: Math.min(s.accepted, 1), target: 1 }),
  },
  {
    id: 'first_complete',
    emoji: '🏆',
    category: 'Вызовы',
    title: 'Первое закрытие',
    desc: 'Выполнить первый вызов.',
    check: (s) => s.completed >= 1,
    progress: (s) => ({ current: Math.min(s.completed, 1), target: 1 }),
  },
  {
    id: 'ten_complete',
    emoji: '👑',
    category: 'Вызовы',
    title: 'Охотник за ачивками',
    desc: 'Выполнить 10 вызовов.',
    check: (s) => s.completed >= 10,
    progress: (s) => ({ current: Math.min(s.completed, 10), target: 10 }),
  },
  {
    id: 'twenty_five_complete',
    emoji: '🌟',
    category: 'Вызовы',
    title: 'Легенда рулетки',
    desc: 'Выполнить 25 вызовов.',
    check: (s) => s.completed >= 25,
    progress: (s) => ({ current: Math.min(s.completed, 25), target: 25 }),
  },
  {
    id: 'pack_all',
    emoji: '📦',
    category: 'Режимы',
    title: 'Всё или ничего',
    desc: 'Прокрутить режим «Пачка: закрыть все».',
    check: (s) => (s.byMode?.['pack-all'] || 0) >= 1,
    progress: (s) => ({ current: Math.min(s.byMode?.['pack-all'] || 0, 1), target: 1 }),
  },
  {
    id: 'pack_one',
    emoji: '🎲',
    category: 'Режимы',
    title: 'Одно из многих',
    desc: 'Прокрутить режим «Пачка: закрыть одно».',
    check: (s) => (s.byMode?.['pack-one'] || 0) >= 1,
    progress: (s) => ({ current: Math.min(s.byMode?.['pack-one'] || 0, 1), target: 1 }),
  },
  {
    id: 'hardcore',
    emoji: '💀',
    category: 'Режимы',
    title: 'Хардкорщик',
    desc: 'Принять вызов с условием «Хардкор».',
    check: (s) => s.hardcoreCount >= 1,
    progress: (s) => ({ current: Math.min(s.hardcoreCount, 1), target: 1 }),
  },
  {
    id: 'five_games',
    emoji: '🎮',
    category: 'Разное',
    title: 'Разнообразие',
    desc: 'Покрутить рулетку в 5 разных играх.',
    check: (s) => gamesCount(s) >= 5,
    progress: (s) => ({ current: Math.min(gamesCount(s), 5), target: 5 }),
  },
  {
    id: 'ten_games',
    emoji: '🗂️',
    category: 'Разное',
    title: 'Коллекционер',
    desc: 'Покрутить рулетку в 10 разных играх.',
    check: (s) => gamesCount(s) >= 10,
    progress: (s) => ({ current: Math.min(gamesCount(s), 10), target: 10 }),
  },
  {
    id: 'hour_timer',
    emoji: '⏱️',
    category: 'Разное',
    title: 'Час испытаний',
    desc: 'Суммарно 60 минут на таймерах.',
    check: (s) => s.totalMinutes >= 60,
    progress: (s) => ({ current: Math.min(s.totalMinutes, 60), target: 60 }),
  },
  {
    id: 'five_hours',
    emoji: '⌛',
    category: 'Разное',
    title: 'Пять часов',
    desc: 'Суммарно 300 минут на таймерах.',
    check: (s) => s.totalMinutes >= 300,
    progress: (s) => ({ current: Math.min(s.totalMinutes, 300), target: 300 }),
  },
  {
    id: 'night_owl',
    emoji: '🦉',
    category: 'Разное',
    title: 'Ночная смена',
    desc: 'Прокрутить рулетку после полуночи.',
    check: (s) => s.nightSpins >= 1,
    progress: (s) => ({ current: Math.min(s.nightSpins, 1), target: 1 }),
  },
  {
    id: 'no_guides',
    emoji: '🚫',
    category: 'Челленджи',
    title: 'Без подсказок',
    desc: 'Выполнить вызов с условием «Без гайдов».',
    check: (s) => s.noGuideCompleted >= 1,
    progress: (s) => ({ current: Math.min(s.noGuideCompleted, 1), target: 1 }),
  },
  {
    id: 'screenshot',
    emoji: '📸',
    category: 'Челленджи',
    title: 'Доказательство',
    desc: 'Выполнить вызов с условием «Скриншот».',
    check: (s) => s.screenshotCompleted >= 1,
    progress: (s) => ({ current: Math.min(s.screenshotCompleted, 1), target: 1 }),
  },
  {
    id: 'timed',
    emoji: '⏳',
    category: 'Челленджи',
    title: 'В срок',
    desc: 'Выполнить вызов с таймером.',
    check: (s) => s.timedCompleted >= 1,
    progress: (s) => ({ current: Math.min(s.timedCompleted, 1), target: 1 }),
  },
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
