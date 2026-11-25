import {
  APP,
  LIMITS,
  ROUTES,
  STEAM,
} from './config.js';
import { $, $$, el } from './core/dom.js';
import {
  cacheClear,
  deleteCacheDatabase,
} from './core/cache.js';
import { JsonpBridge } from './core/jsonpBridge.js';
import {
  clearAllLocalData,
  clearApiKey,
  createDefaultUserData,
  exportUserData,
  getApiKey,
  hasApiKey,
  loadSettings,
  loadUserData,
  makeId,
  sanitizeUserData,
  saveSettings,
  saveUserData,
  setApiKey,
} from './core/storage.js';
import { createSteamApi, describeSteamError } from './services/steamApi.js';
import { createDemoApi } from './services/demoApi.js';
import {
  cleanAuthQuery,
  goToSteamLogin,
  logoutLocalState,
  parseSteamLoginReturn,
} from './services/steamAuth.js';
import { DEMO_COLLECTIONS, DEMO_PROFILE } from './data/demoData.js';
import { evaluateSiteAchievements } from './data/siteAchievements.js';
import {
  challengeGames,
  evaluateChallengeProgress,
  addChallengeToHistory,
  abandonChallenge,
  completeChallenge,
  createChallenge,
  findActiveChallenge,
  updateChallengeInHistory,
} from './domain/challenges.js';
import { pickRandom, pickWinners, winnersGames } from './domain/roulette.js';
import { createToast } from './ui/toast.js';
import { createConfirmDialog } from './ui/confirmDialog.js';
import { createHeader } from './ui/header.js';
import { createLoginView } from './ui/loginView.js';
import { createLibraryView } from './ui/libraryView.js';
import { createWheel } from './ui/wheel.js';
import { createRouletteView } from './ui/rouletteView.js';
import { createApiKeyCard } from './ui/apiKeyCard.js';
import { createChallengeView } from './ui/challengeView.js';
import { createResultDialog } from './ui/resultDialog.js';
import { createSettingsDialog } from './ui/settingsDialog.js';
import { createAchievementsView } from './ui/achievementsView.js';
import { createStatsView } from './ui/statsView.js';
import { createHistoryView } from './ui/historyView.js';
import { createCollectionsDialog } from './ui/collectionsDialog.js';
import { createGamesView } from './ui/gamesView.js';

const AUTH_ERRORS = {
  state: 'Не удалось проверить вход: защитное состояние не совпало. Попробуйте войти снова.',
  expired: 'Ссылка входа устарела. Начните вход заново.',
  endpoint: 'Steam вернул неожиданный адрес подтверждения. Вход отменён.',
  'claimed-id': 'Steam не вернул корректный SteamID64. Попробуйте ещё раз.',
  mode: 'Steam вернул неизвестный ответ. Попробуйте войти снова.',
};

const TITLES = {
  roulette: 'Рулетка достижений',
  games: 'Рулетка игр',
  achievements: 'Достижения сайта',
  stats: 'Статистика',
  history: 'История',
};

const initialData = loadUserData();
const initialSettings = loadSettings();

const state = {
  userData: initialData,
  settings: initialSettings,
  session: initialData.session,
  profile: initialData.session,
  isDemo: initialData.session?.source === 'demo',
  api: null,
  games: [],
  selectedAppid: 0,
  selectedGame: null,
  achievements: null,
  achievementsLoading: false,
  gameData: new Map(),
  achievementsToken: 0,
  libraryToken: 0,
  poolToken: 0,
  poolLoading: false,
  poolLimit: 0,
  activeChallenge: null,
  challengeProgress: null,
  route: 'roulette',
  spinning: false,
  libraryBusy: false,
  poolSource: initialSettings.poolSource,
  poolSelected: new Set(initialSettings.poolSelected),
  gamesWheelSource: initialSettings.gamesSource,
  gamesWheelFilter: initialSettings.gamesFilter,
  gamesWheelResult: null,
  gamesWheelSpinning: false,
  lastAchievementsError: '',
  pendingAchievementToasts: [],
  storageWarningShown: false,
};

let ui = null;
let poolRefreshTimer = 0;

/* ------------------------------------------------------------------ */
/* small helpers                                                       */
/* ------------------------------------------------------------------ */

function isDemo() {
  return state.isDemo || state.session?.source === 'demo';
}

function currentProfile() {
  return state.profile || state.session || null;
}

function persist() {
  if (isDemo()) return true;
  state.userData.session = state.session;
  const ok = saveUserData(state.userData);
  if (!ok && !state.storageWarningShown) {
    state.storageWarningShown = true;
    ui?.toast.warning('Браузер не смог сохранить данные: возможно, закончилось место в localStorage.');
  }
  return ok;
}

function persistSettings() {
  saveSettings(state.settings);
}

/* ------------------------------------------------------------------ */
/* game pool and local collections                                     */
/* ------------------------------------------------------------------ */

function userCollections() {
  return Array.isArray(state.userData.collections) ? state.userData.collections : [];
}

function findCollection(id) {
  return userCollections().find((item) => item.id === id) || null;
}

function selectedPoolIds() {
  if (!state.games.length) return [];
  const known = new Set(state.games.map((game) => game.appid));
  return [...state.poolSelected].filter((appid) => known.has(appid));
}

function poolCollectionId() {
  return state.poolSource.startsWith('collection:')
    ? state.poolSource.slice('collection:'.length)
    : '';
}

function gamePool() {
  if (!state.games.length) return [];
  if (state.poolSource === 'all') return [...state.games];
  if (state.poolSource === 'selected') {
    const ids = new Set(selectedPoolIds());
    return state.games.filter((game) => ids.has(game.appid));
  }
  const collectionId = poolCollectionId();
  if (collectionId) {
    const collection = findCollection(collectionId);
    const ids = new Set(collection?.appids || []);
    return state.games.filter((game) => ids.has(game.appid));
  }
  return state.selectedGame ? [state.selectedGame] : [];
}

/** Игры без видимых достижений пробуем в последнюю очередь. */
function poolCandidates(pool) {
  const withStats = pool.filter((game) => game.hasStats);
  return withStats.length ? withStats : pool;
}

function savePoolState() {
  if (isDemo()) return;
  state.settings.poolSource = state.poolSource;
  state.settings.poolSelected = [...state.poolSelected];
  persistSettings();
}

/** Отменяет текущую массовую загрузку и сбрасывает лимит игр в пуле. */
function invalidatePool() {
  state.poolToken += 1;
  state.poolLoading = false;
  state.poolLimit = 0;
}

function syncPoolUi() {
  if (!ui) return;
  const bar = $('#poolBar');
  if (!bar) return;

  const collections = userCollections();
  bar.hidden = !state.session || state.games.length === 0;

  if (poolCollectionId() && !findCollection(poolCollectionId())) {
    state.poolSource = state.games.length ? 'all' : 'current';
    invalidatePool();
    savePoolState();
  }

  const selectedIds = selectedPoolIds();
  const sourceButtons = $$('#poolSourceGroup button');
  for (const button of sourceButtons) {
    const active = button.dataset.source === state.poolSource;
    button.setAttribute('aria-pressed', active ? 'true' : 'false');
  }

  const allCount = $('#poolAllCount');
  if (allCount) allCount.textContent = String(state.games.length);
  const selectedCount = $('#poolSelectedCount');
  if (selectedCount) selectedCount.textContent = String(selectedIds.length);
  const collectionsCount = $('#collectionsCount');
  if (collectionsCount) collectionsCount.textContent = String(collections.length);

  const collectionSelect = $('#poolCollectionSelect');
  if (collectionSelect) {
    const options = [el('option', { value: '', text: 'Коллекция…' })];
    for (const collection of collections) {
      options.push(
        el('option', {
          value: collection.id,
          text: `${collection.name} (${collection.appids.length})`,
        }),
      );
    }
    collectionSelect.replaceChildren(...options);
    collectionSelect.hidden = collections.length === 0;
    const activeCollection = poolCollectionId();
    collectionSelect.value = collections.some((item) => item.id === activeCollection)
      ? activeCollection
      : '';
    collectionSelect.classList.toggle('is-active', Boolean(collectionSelect.value));
  }

  const summary = $('#poolBarSummary');
  const hint = $('#poolHint');
  const loadInfo = poolGamesForLoading();
  let summaryText = 'Выберите, какие игры участвуют в прокрутке.';
  let hintText = 'Достижения выбранных игр собираются в один общий пул.';

  if (state.poolSource === 'all') {
    summaryText = `Пул: вся библиотека (${state.games.length}).`;
    hintText = loadInfo.truncated
      ? `Достижения всех игр сразу в одном пуле. Сейчас загружаем ${loadInfo.games.length} из ${loadInfo.totalGames} игр.`
      : 'Достижения всех игр сразу в одном общем пуле.';
  } else if (state.poolSource === 'selected') {
    summaryText = `Пул: выбранные игры (${selectedIds.length}).`;
    hintText = selectedIds.length
      ? 'Достижения всех отмеченных игр сразу в одном общем пуле.'
      : 'Отметьте игры в библиотеке, чтобы добавить их достижения в пул.';
  } else if (poolCollectionId()) {
    const collection = findCollection(poolCollectionId());
    if (collection) {
      const available = gamePool().length;
      summaryText = `Пул: коллекция «${collection.name}» (${available} из ${collection.appids.length}).`;
      hintText = available
        ? 'Достижения всех игр коллекции сразу в одном общем пуле.'
        : 'В загруженной библиотеке нет игр из этой коллекции.';
    }
  } else if (state.selectedGame) {
    summaryText = `Пул: «${state.selectedGame.name}».`;
    hintText = 'Рулетка использует достижения только этой игры.';
  }

  if (summary) summary.textContent = summaryText;
  if (hint) hint.textContent = hintText;

  ui.libraryView.setPoolSelected([...state.poolSelected]);

  if (ui.collectionsDialog?.isOpen) {
    ui.collectionsDialog.refresh({
      collections,
      selectedCount: selectedIds.length,
      activeSource: state.poolSource,
    });
  }
}

function syncCollections() {
  if (!ui) return;
  ui.libraryView.setCollections(userCollections());
  syncPoolUi();
}

function setPoolSource(source, { preview = true } = {}) {
  const validCollection =
    source.startsWith('collection:') && findCollection(poolCollectionIdFrom(source));
  if (!['current', 'all', 'selected'].includes(source) && !validCollection) return;
  state.poolSource = source;
  invalidatePool();
  savePoolState();
  syncPoolUi();
  if (preview) void ensurePool();
}

function poolCollectionIdFrom(source) {
  return source.startsWith('collection:') ? source.slice('collection:'.length) : '';
}

function handleTogglePool(appid, checked) {
  const id = Number(appid);
  if (!id) return;
  if (checked) {
    if (state.poolSelected.size >= LIMITS.maxGames) {
      ui.toast.warning('Слишком много отмеченных игр.');
      syncPoolUi();
      return;
    }
    state.poolSelected.add(id);
    if (state.poolSource === 'current') {
      state.poolSource = 'selected';
      invalidatePool();
    }
  } else {
    state.poolSelected.delete(id);
    if (state.poolSource === 'selected' && selectedPoolIds().length === 0) {
      state.poolSource = 'all';
      invalidatePool();
    }
  }
  savePoolState();
  syncPoolUi();
  if (state.poolSource === 'selected') {
    state.poolLimit = 0;
    schedulePoolRefresh();
  }
}

function handlePoolSelectVisible() {
  const visible = ui.libraryView.getVisibleGames();
  if (!visible.length) {
    ui.toast.warning('В библиотеке нет игр для выбора.');
    return;
  }
  let added = 0;
  for (const game of visible) {
    if (state.poolSelected.size >= LIMITS.maxGames) break;
    if (state.poolSelected.has(game.appid)) continue;
    state.poolSelected.add(game.appid);
    added += 1;
  }
  if (added) {
    state.poolSource = 'selected';
    invalidatePool();
    savePoolState();
    syncPoolUi();
    schedulePoolRefresh();
    ui.toast.success(`Добавлено в пул: ${added}.`);
  } else {
    ui.toast.info('Все видимые игры уже отмечены.');
  }
}

function handlePoolClear() {
  if (state.poolSelected.size === 0) return;
  state.poolSelected.clear();
  if (state.poolSource === 'selected') {
    state.poolSource = 'all';
    invalidatePool();
  }
  savePoolState();
  syncPoolUi();
  schedulePoolRefresh();
  ui.toast.info('Отметки игр сняты.');
}

function openCollectionsDialog() {
  if (!state.games.length) {
    ui.toast.warning('Сначала загрузите библиотеку Steam.');
    return;
  }
  ui.collectionsDialog.open({
    collections: userCollections(),
    selectedCount: selectedPoolIds().length,
    activeSource: state.poolSource,
  });
}

function handleCreateCollection(name) {
  const cleanName = String(name || '').trim().slice(0, LIMITS.collectionNameLength);
  if (!cleanName) return 'Введите название коллекции.';
  if (userCollections().length >= LIMITS.maxCollections) {
    return `Можно создать не больше ${LIMITS.maxCollections} коллекций.`;
  }
  if (
    userCollections().some(
      (item) => item.name.toLocaleLowerCase('ru') === cleanName.toLocaleLowerCase('ru'),
    )
  ) {
    return 'Коллекция с таким названием уже есть.';
  }
  const appids = selectedPoolIds();
  if (!appids.length) return 'Сначала отметьте игры в библиотеке.';

  state.userData.collections = [
    ...userCollections(),
    { id: makeId(), name: cleanName, appids, createdAt: Date.now() },
  ];
  persist();
  syncCollections();
  ui.toast.success(`Коллекция «${cleanName}» создана.`);
  return '';
}

function handleUseCollection(id) {
  const collection = findCollection(id);
  if (!collection) return;
  const available = state.games.filter((game) => collection.appids.includes(game.appid)).length;
  if (!collection.appids.length) {
    ui.toast.warning('В этой коллекции нет игр.');
    return;
  }
  if (!available) {
    ui.toast.warning('В загруженной библиотеке нет игр из этой коллекции.');
    return;
  }
  setPoolSource('collection:' + collection.id, { preview: false });
  ui.collectionsDialog.close();
  void ensurePool();
  ui.toast.info(`Пул: коллекция «${collection.name}».`);
}

async function handleDeleteCollection(id) {
  const collection = findCollection(id);
  if (!collection) return;
  const ok = await ui.confirmDialog.ask({
    title: 'Удалить коллекцию?',
    message: `Коллекция «${collection.name}» будет удалена. Игры и отметки в библиотеке останутся.`,
    confirmText: 'Удалить',
    danger: true,
  });
  if (!ok) return;

  state.userData.collections = userCollections().filter((item) => item.id !== id);
  if (state.poolSource === 'collection:' + id) {
    state.poolSource = state.games.length ? 'all' : 'current';
    invalidatePool();
    savePoolState();
  }
  persist();
  syncCollections();
  if (state.poolSource !== 'current') void ensurePool();
  ui.toast.info('Коллекция удалена.');
}

function poolGamesForLoading() {
  const all = poolCandidates(gamePool());
  const defaultLimit = state.poolSource === 'all' ? LIMITS.poolAllLoad : LIMITS.poolLoadGames;
  const maxLimit = Math.min(all.length, LIMITS.poolMaxGames);
  const requested = state.poolLimit || defaultLimit;
  const limit = Math.max(1, Math.min(requested, maxLimit || 1));
  return {
    games: all.slice(0, limit),
    totalGames: all.length,
    truncated: all.length > limit,
  };
}

function schedulePoolRefresh() {
  if (poolRefreshTimer) window.clearTimeout(poolRefreshTimer);
  poolRefreshTimer = window.setTimeout(() => {
    poolRefreshTimer = 0;
    void ensurePool();
  }, 280);
}

async function runPoolQueue(games, worker, concurrency = LIMITS.poolConcurrency) {
  let cursor = 0;
  const runners = Array.from({ length: Math.min(concurrency, games.length) }, async () => {
    while (cursor < games.length) {
      const index = cursor;
      cursor += 1;
      await worker(games[index], index);
    }
  });
  await Promise.all(runners);
}

async function loadPoolData({ force = false } = {}) {
  if (!ui || !state.api || state.spinning) return false;
  const session = state.session;
  const token = ++state.poolToken;
  state.poolLoading = true;

  const { games, totalGames, truncated } = poolGamesForLoading();
  if (games.length === 0) {
    state.poolLoading = false;
    ui.rouletteView.setPool([], { loading: false, total: 0, totalGames: 0 });
    ui.rouletteView.showPoolEmpty(
      state.poolSource === 'selected' ? 'Нет выбранных игр' : 'В пуле нет игр',
      state.poolSource === 'selected'
        ? 'Отметьте игры в библиотеке — их достижения появятся здесь сразу.'
        : 'Выберите другой источник игр или обновите библиотеку.',
    );
    return false;
  }

  const results = [];
  const pending = [];
  for (const game of games) {
    const cached = state.gameData.get(game.appid);
    if (!force && cached?.data) results.push(cached);
    else pending.push(game);
  }

  let loaded = results.length;
  let errors = 0;
  let lastError = null;
  let stopped = false;
  let lastRender = 0;
  const update = (isLoading = true) => {
    if (token !== state.poolToken) return;
    const now = Date.now();
    if (isLoading && now - lastRender < 220 && loaded < games.length) return;
    lastRender = now;
    ui.rouletteView.setPool([...results], {
      loading: isLoading,
      loaded,
      total: games.length,
      errors,
      truncated,
      totalGames,
    });
  };

  update(true);

  await runPoolQueue(pending, async (game) => {
    if (stopped) return;
    if (token !== state.poolToken || state.session !== session) return;
    try {
      const data = await state.api.getGameAchievements(session.steamid || '', game.appid, { force });
      if (token !== state.poolToken || state.session !== session) return;
      const entry = { game, data };
      state.gameData.set(game.appid, entry);
      results.push(entry);
      loaded += 1;
      update(true);
    } catch (error) {
      if (token !== state.poolToken || state.session !== session) return;
      errors += 1;
      lastError = error;
      loaded += 1;
      if (['key-or-privacy', 'network', 'timeout', 'bridge', 'no-key'].includes(error?.code)) {
        // Дальше будет только больше одинаковых ошибок — не тратим запросы.
        stopped = true;
      }
      update(true);
    }
  });

  if (token !== state.poolToken || state.session !== session) return false;
  state.poolLoading = false;
  ui.rouletteView.setPool(results, {
    loading: false,
    loaded,
    total: games.length,
    errors,
    truncated,
    totalGames,
  });
  renderActiveChallenge();

  if (results.length === 0 && lastError) {
    const message = describeSteamError(lastError);
    if (lastError.code === 'key-or-privacy') {
      showKeyCard();
      ui.apiKeyCard.setStatus('Steam отклонил запрос достижений. Проверьте ключ и приватность.', 'error');
    }
    ui.rouletteView.showError(message, () => void loadPoolData({ force: true }));
    ui.toast.error(message);
    return false;
  }
  if (errors > 0) {
    ui.toast.warning(`Не удалось загрузить достижения ${errors} игр(ы). Остальные в пуле.`);
  }
  return results.length > 0;
}

async function ensurePool({ force = false } = {}) {
  if (!ui || state.spinning) return;
  if (!state.api) {
    ui.rouletteView.showEmpty();
    return;
  }
  if (state.poolSource === 'current') {
    if (!state.selectedGame) {
      ui.rouletteView.showPoolEmpty(
        'Выберите игру',
        'Нажмите на игру в библиотеке — её достижения появятся в пуле.',
      );
      return;
    }
    if (state.selectedGame && state.achievements && !force) {
      ui.rouletteView.setGame(state.selectedGame, state.achievements);
      return;
    }
    if (state.achievementsLoading) return;
    await loadGameAchievements(state.selectedGame, { force, silent: true });
    return;
  }
  if (state.poolLoading && !force) return;
  await loadPoolData({ force });
}

/** Перерисовывает пул из уже загруженного кэша, без сетевых запросов. */
function renderPoolFromCache() {
  if (!ui || !state.api) return;
  const { games, totalGames, truncated } = poolGamesForLoading();
  const results = games
    .map((game) => state.gameData.get(game.appid))
    .filter((entry) => entry?.data);
  ui.rouletteView.setPool(results, {
    loading: false,
    loaded: results.length,
    total: games.length,
    truncated,
    totalGames,
  });
}

function loadMorePool() {
  const info = poolGamesForLoading();
  if (!info.truncated) return;
  state.poolLimit = Math.min(info.games.length + LIMITS.poolLoadStep, LIMITS.poolMaxGames);
  void loadPoolData();
}

/* ------------------------------------------------------------------ */
/* games roulette                                                      */
/* ------------------------------------------------------------------ */

function gamesWheelPool() {
  if (!state.games.length) return [];
  let list = [...state.games];
  const source = state.gamesWheelSource;
  if (source === 'selected') {
    const ids = new Set(selectedPoolIds());
    list = list.filter((game) => ids.has(game.appid));
  } else if (source.startsWith('collection:')) {
    const collection = findCollection(source.slice('collection:'.length));
    const ids = new Set(collection?.appids || []);
    list = list.filter((game) => ids.has(game.appid));
  }
  if (state.gamesWheelFilter === 'new') {
    list = list.filter((game) => (Number(game.playtime) || 0) === 0);
  } else if (state.gamesWheelFilter === 'playing') {
    list = list.filter((game) => (Number(game.playtime2Weeks) || 0) > 0);
  }
  return list;
}

function syncGamesWheel() {
  if (!ui) return;
  if (state.gamesWheelSource.startsWith('collection:')) {
    const id = state.gamesWheelSource.slice('collection:'.length);
    if (!findCollection(id)) {
      state.gamesWheelSource = 'all';
      state.settings.gamesSource = 'all';
      persistSettings();
    }
  }
  ui.gamesView.setPool({
    games: gamesWheelPool(),
    collections: userCollections(),
    source: state.gamesWheelSource,
    filter: state.gamesWheelFilter,
  });
}

async function handleGamesSpin() {
  if (state.gamesWheelSpinning || !state.session) return;
  const pool = gamesWheelPool();
  if (!pool.length) {
    ui.toast.warning('В пуле нет игр. Измените источник или фильтр.');
    return;
  }
  const winner = pickRandom(pool);
  if (!winner) return;
  state.gamesWheelSpinning = true;
  try {
    const ok = await ui.gamesView.playSpin(pool, winner);
    if (!ok) return;
    state.gamesWheelResult = winner;
    ui.gamesView.showResult(winner);
  } finally {
    state.gamesWheelSpinning = false;
  }
}

function routeFromHash() {
  return location.hash.replace(/^#\/?/, '') || 'roulette';
}

function navigate(route) {
  if (location.hash === '#/' + route) return;
  location.hash = '#/' + route;
}

function titleForRoute(route) {
  return TITLES[route] || TITLES.roulette;
}

function announceSiteAchievements(list) {
  if (!list?.length) return;
  if (list.length === 1) {
    ui.toast.success(`Новое достижение сайта: ${list[0].emoji} ${list[0].title}`, { duration: 5200 });
  } else {
    ui.toast.success(`Получено новых достижений сайта: ${list.length}. Загляни в раздел «Ачивки».`, {
      duration: 5600,
    });
  }
}

function flushPendingAchievements() {
  if (!state.pendingAchievementToasts.length) return;
  const unique = [];
  const seen = new Set();
  for (const item of state.pendingAchievementToasts) {
    if (!item?.id || seen.has(item.id)) continue;
    seen.add(item.id);
    unique.push(item);
  }
  state.pendingAchievementToasts = [];
  announceSiteAchievements(unique);
}

function evaluateAchievements({ announce = true } = {}) {
  const result = evaluateSiteAchievements(state.userData.stats, state.userData.siteAchievements);
  state.userData.siteAchievements = result.earned;
  if (result.newlyEarned.length) {
    if (announce) announceSiteAchievements(result.newlyEarned);
    else state.pendingAchievementToasts.push(...result.newlyEarned);
  }
  persist();
  renderSecondaryViews();
  return result.newlyEarned;
}

function renderSecondaryViews() {
  if (!ui || !state.session) return;
  if (state.route === 'achievements') {
    ui.achievementsView.render(state.userData.stats, state.userData.siteAchievements);
  } else if (state.route === 'stats') {
    ui.statsView.render(state.userData.stats);
  } else if (state.route === 'history') {
    ui.historyView.render(state.userData.history);
  }
}

function progressFromCache(challenge) {
  const progressByGame = {};
  let found = false;
  for (const game of challengeGames(challenge)) {
    const entry = state.gameData.get(game.appid);
    if (!entry?.data) continue;
    const map = {};
    for (const achievement of entry.data.achievements) {
      map[achievement.apiName] = achievement.unlocked;
    }
    progressByGame[game.appid] = map;
    found = true;
  }
  if (!found) return null;
  return progressByGame;
}

function renderActiveChallenge() {
  if (!ui || !state.session) return;
  const active = findActiveChallenge(state.userData.history);
  state.activeChallenge = active || null;
  if (!active) {
    ui.challengeView.clear();
    return;
  }

  const progressMap =
    state.challengeProgress?.id === active.id
      ? state.challengeProgress.progress
      : progressFromCache(active);
  let progress = null;
  if (progressMap) {
    const evaluated = evaluateChallengeProgress(active, progressMap);
    progress = {
      achieved: evaluated.achieved,
      total: evaluated.total,
      unlockedKeys: evaluated.unlockedKeys,
    };
  }

  ui.challengeView.render(active, { progress, demo: isDemo() });
}

function refreshPoolAfterProgress() {
  if (!ui) return;
  if (state.poolSource === 'current') {
    if (state.selectedGame && state.achievements) {
      ui.rouletteView.setGame(state.selectedGame, state.achievements);
    }
    return;
  }
  if (state.route === 'roulette') renderPoolFromCache();
}

/* ------------------------------------------------------------------ */
/* progress accounting                                                 */
/* ------------------------------------------------------------------ */

function registerAccepted(challenge) {
  const stats = state.userData.stats;
  stats.accepted += 1;
  if (challenge.options.hardcore) stats.hardcoreCount += 1;
}

function registerCompleted(challenge) {
  const stats = state.userData.stats;
  stats.completed += 1;
  if (challenge.options.timer) {
    stats.totalMinutes += challenge.options.timer;
    stats.timedCompleted += 1;
  }
  if (challenge.options.noGuide) stats.noGuideCompleted += 1;
  if (challenge.options.screenshot) stats.screenshotCompleted += 1;
}

function registerSpin(games, mode) {
  const stats = state.userData.stats;
  stats.spins += 1;
  stats.byMode[mode] = (stats.byMode[mode] || 0) + 1;
  for (const game of games || []) {
    if (!game?.appid) continue;
    const entry = stats.byGame[String(game.appid)] || { name: game.name, spins: 0 };
    entry.name = game.name;
    entry.spins += 1;
    stats.byGame[String(game.appid)] = entry;
  }
  stats.lastSpinAt = Date.now();
  if (!stats.firstSpinAt) stats.firstSpinAt = stats.lastSpinAt;
  const hour = new Date().getHours();
  if (hour < 5) stats.nightSpins += 1;
}

/* ------------------------------------------------------------------ */
/* routing and chrome                                                  */
/* ------------------------------------------------------------------ */

function applyRoute() {
  if (!state.session) {
    showLogin();
    return;
  }

  let route = routeFromHash();
  if (!ROUTES.includes(route)) {
    route = 'roulette';
    history.replaceState(null, '', '#/roulette');
  }
  state.route = route;

  for (const view of $$('.view')) {
    view.hidden = view.id !== 'view-' + route;
  }

  ui.header.setVisible(true);
  ui.header.render(currentProfile(), state.session.source);
  ui.header.setRoute(route);
  document.title = `${titleForRoute(route)} — ${APP.name}`;

  if (route === 'roulette') {
    if (state.api && !state.poolLoading && ui.rouletteView.getGames().length === 0) {
      void ensurePool();
    }
  } else if (route === 'games') {
    syncGamesWheel();
  } else if (route === 'achievements') {
    ui.achievementsView.render(state.userData.stats, state.userData.siteAchievements);
  } else if (route === 'stats') {
    ui.statsView.render(state.userData.stats);
  } else if (route === 'history') {
    ui.historyView.render(state.userData.history);
  }
}

function updateHeader() {
  if (!state.session) return;
  ui.header.render(currentProfile(), state.session.source);
}

/* ------------------------------------------------------------------ */
/* session lifecycle                                                   */
/* ------------------------------------------------------------------ */

function enterApp() {
  ui.header.setVisible(true);
  updateHeader();
  applyRoute();
}

function resetSessionUi() {
  state.games = [];
  state.selectedAppid = 0;
  state.selectedGame = null;
  state.achievements = null;
  state.achievementsLoading = false;
  state.gameData.clear();
  state.achievementsToken += 1;
  state.libraryToken += 1;
  invalidatePool();
  state.challengeProgress = null;
  state.activeChallenge = null;
  state.spinning = false;
  state.libraryBusy = false;
  state.gamesWheelResult = null;
  state.gamesWheelSpinning = false;
  state.pendingAchievementToasts = [];
  ui.resultDialog.close();
  ui.settingsDialog.close();
  ui.collectionsDialog.close();
  ui.libraryView.clear();
  ui.rouletteView.showEmpty();
  ui.gamesView.clear();
  ui.challengeView.clear();
  ui.apiKeyCard.clear();
  ui.achievementsView.clear();
  ui.statsView.clear();
  ui.historyView.clear();
  syncPoolUi();
}

function showLogin() {
  state.session = null;
  state.profile = null;
  state.api = null;
  state.isDemo = false;
  state.route = 'roulette';
  state.poolSource = state.settings.poolSource;
  state.poolSelected = new Set(state.settings.poolSelected);
  state.gamesWheelSource = state.settings.gamesSource;
  state.gamesWheelFilter = state.settings.gamesFilter;
  resetSessionUi();
  ui.header.setVisible(false);
  ui.header.clear();
  for (const view of $$('.view')) view.hidden = view.id !== 'view-login';
  ui.loginView.reset();
  // Не оставляем адрес защищённого раздела в строке браузера:
  // после следующего входа пользователь попадёт на рулетку, а не на старую вкладку.
  if (location.hash && location.hash !== '#/roulette') {
    history.replaceState(null, '', '#/roulette');
  }
  document.title = `Вход — ${APP.name}`;
}

function beginRealSession(session, { forceProfile = false } = {}) {
  const previous = state.session;
  if (previous?.steamid && previous.steamid !== session.steamid && getApiKey()) {
    clearApiKey();
    cacheClear('').catch(() => {});
    ui.toast.info('SteamID изменился — старый API-ключ удалён.');
  }

  state.isDemo = false;
  state.session = session;
  state.profile = { ...session };
  state.userData.session = session;

  if (previous?.steamid && previous.steamid !== session.steamid) {
    state.poolSelected.clear();
    state.poolSource = 'all';
    invalidatePool();
    savePoolState();
  }

  persist();
  resetSessionUi();
  updateHeader();
  enterApp();

  if (getApiKey()) {
    state.api = createSteamApi({ bridge: ui.bridge, getKey: getApiKey });
    ui.apiKeyCard.show(false);
    void loadProfile({ force: forceProfile });
    void loadLibrary();
  } else {
    state.api = null;
    showKeyCard();
    ui.libraryView.setMessage('Подключите Steam Web API ключ, чтобы загрузить библиотеку.');
    ui.rouletteView.showEmpty();
    ui.toast.info('Осталось подключить бесплатный Steam Web API ключ.');
  }

  renderActiveChallenge();
}

function startDemo() {
  const session = {
    steamid: '',
    source: 'demo',
    personaName: 'Demo Player',
    avatar: '',
    profileUrl: '',
    loginAt: Date.now(),
  };
  state.isDemo = true;
  state.session = session;
  state.profile = { ...DEMO_PROFILE };
  state.userData = createDefaultUserData();
  state.userData.session = session;
  state.userData.collections = structuredClone(DEMO_COLLECTIONS);
  state.poolSource = 'all';
  state.poolSelected = new Set();
  state.gamesWheelSource = 'all';
  state.gamesWheelFilter = 'all';
  state.api = createDemoApi();
  resetSessionUi();
  enterApp();
  ui.apiKeyCard.show(false);
  updateHeader();
  renderActiveChallenge();
  void loadLibrary();
  ui.toast.info('Демо-режим: изменения не сохраняются после выхода.', { duration: 5000 });
}

/* ------------------------------------------------------------------ */
/* Steam data                                                          */
/* ------------------------------------------------------------------ */

function showKeyCard() {
  ui.apiKeyCard.show(true);
  ui.apiKeyCard.setRemember(state.settings.rememberApiKey);
}

async function loadProfile({ force = false } = {}) {
  if (!state.api || isDemo() || !state.session?.steamid) return null;
  const session = state.session;
  try {
    const profile = await state.api.getProfile(session.steamid, { force });
    if (state.session !== session) return null;
    state.profile = { ...state.profile, ...profile };
    state.session.personaName = profile.personaName || state.session.personaName;
    state.session.avatar = profile.avatar || '';
    state.session.profileUrl = profile.profileUrl || STEAM.profileBase + state.session.steamid;
    state.userData.session = state.session;
    persist();
    updateHeader();
    return profile;
  } catch (error) {
    if (state.session !== session) return null;
    if (error?.code === 'key-or-privacy') {
      showKeyCard();
      ui.apiKeyCard.setStatus(
        'Steam отклонил ключ при проверке профиля. Вставьте действующий ключ или проверьте приватность.',
        'error',
      );
    }
    return null;
  }
}

async function loadLibrary({ force = false } = {}) {
  if (!state.session || state.libraryBusy) return false;
  if (!state.api) {
    ui.libraryView.setMessage('Подключите Steam Web API ключ, чтобы загрузить библиотеку.');
    return false;
  }

  const token = ++state.libraryToken;
  const session = state.session;
  state.libraryBusy = true;
  ui.libraryView.setLoading(force ? 'Обновляем библиотеку…' : 'Загружаем библиотеку…');
  try {
    const result = await state.api.getOwnedGames(session.steamid || '', { force });
    if (token !== state.libraryToken || state.session !== session) return false;
    state.games = result.games;
    ui.libraryView.setGames(state.games);
    ui.libraryView.setSort(state.settings.sort);

    if (state.games.length) {
      const known = new Set(state.games.map((game) => game.appid));
      for (const appid of [...state.poolSelected]) {
        if (!known.has(appid)) state.poolSelected.delete(appid);
      }
      savePoolState();
    }

    for (const game of state.games) {
      const entry = state.gameData.get(game.appid);
      if (entry) entry.game = game;
    }

    if (state.selectedAppid) {
      const selected = state.games.find((game) => game.appid === state.selectedAppid);
      if (!selected) {
        state.selectedAppid = 0;
        state.selectedGame = null;
        state.achievements = null;
      } else {
        state.selectedGame = selected;
        if (state.achievements && state.poolSource === 'current') {
          ui.rouletteView.setGame(selected, state.achievements);
        }
      }
    }

    syncCollections();
    syncGamesWheel();
    renderActiveChallenge();
    if (state.route === 'roulette') void ensurePool();

    if (state.games.length === 0) {
      ui.toast.info('Библиотека пуста. Проверьте «Детали игр» в настройках приватности Steam.');
    }
    return true;
  } catch (error) {
    if (token !== state.libraryToken || state.session !== session) return false;
    const message = describeSteamError(error);
    ui.libraryView.setError(message, () => loadLibrary({ force: true }));
    if (error?.code === 'key-or-privacy') {
      showKeyCard();
      ui.apiKeyCard.setStatus('Steam отклонил API-ключ. Проверьте ключ и приватность профиля.', 'error');
    }
    ui.toast.error(message);
    return false;
  } finally {
    if (token === state.libraryToken) state.libraryBusy = false;
  }
}

function applyGameData(game, data) {
  state.selectedAppid = game.appid;
  state.selectedGame = game;
  state.achievements = data;
  if (data) state.gameData.set(game.appid, { game, data });
  ui.libraryView.setSelected(game.appid);
  if (state.poolSource === 'current') ui.rouletteView.setGame(game, data);
  renderActiveChallenge();
  syncPoolUi();
}

async function loadGameAchievements(game, { force = false, silent = false } = {}) {
  if (!state.api) {
    showKeyCard();
    ui.toast.warning('Для загрузки достижений нужен Steam Web API ключ.');
    return null;
  }

  const token = ++state.achievementsToken;
  state.achievementsLoading = true;
  state.selectedAppid = game.appid;
  state.selectedGame = game;
  state.achievements = null;
  ui.libraryView.setSelected(game.appid);
  syncPoolUi();

  if (!silent) {
    ui.rouletteView.showLoading(
      `Загружаем достижения «${game.name}»…`,
      'Steam отдаёт список достижений и ваш прогресс.',
    );
  } else {
    ui.rouletteView.setRefreshing(true);
  }

  try {
    const data = await state.api.getGameAchievements(state.session.steamid || '', game.appid, { force });
    if (token !== state.achievementsToken) return null;
    applyGameData(game, data);
    if (data.achievements.length === 0) {
      ui.toast.warning('В этой игре нет доступных достижений Steam.');
    }
    if (window.matchMedia?.('(max-width: 1080px)').matches && !silent) {
      $('#stage')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    return data;
  } catch (error) {
    if (token !== state.achievementsToken) return null;
    const message = describeSteamError(error);
    state.achievements = null;
    ui.rouletteView.showError(message, () => loadGameAchievements(game, { force: true }));
    if (error?.code === 'key-or-privacy') {
      showKeyCard();
      ui.apiKeyCard.setStatus('Steam отклонил запрос достижений. Проверьте ключ и приватность.', 'error');
    }
    if (error?.code === 'no-stats') ui.toast.warning(message);
    else ui.toast.error(message);
    return null;
  } finally {
    if (token === state.achievementsToken) {
      state.achievementsLoading = false;
      ui.rouletteView.setRefreshing(false);
    }
  }
}

function selectGame(game) {
  if (!game) return;
  if (state.spinning || ui.wheel.animating) {
    ui.toast.warning('Дождитесь остановки рулетки.');
    return;
  }
  if (state.poolSource !== 'current') {
    state.poolSource = 'current';
    invalidatePool();
    savePoolState();
    syncPoolUi();
  }
  if (state.selectedAppid === game.appid && state.achievements) {
    ui.libraryView.setSelected(game.appid);
    ui.rouletteView.setGame(game, state.achievements);
    $('#stage')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }
  state.challengeProgress = null;
  void loadGameAchievements(game);
}

/* ------------------------------------------------------------------ */
/* spin and result                                                     */
/* ------------------------------------------------------------------ */

async function resolveSpinContext() {
  const session = state.session;

  if (state.poolSource === 'current') {
    if (!state.selectedGame || !state.achievements) {
      return { error: 'Выберите игру в библиотеке.' };
    }
    const pool = ui.rouletteView.getPool();
    if (!pool.length) {
      return { error: 'В пуле нет достижений. Измените фильтры.' };
    }
    return { pool };
  }

  if (!state.games.length) {
    return { error: 'Библиотека ещё не загружена. Подключите API-ключ и обновите библиотеку.' };
  }

  if (ui.rouletteView.isLoading()) {
    return { error: 'Достижения ещё загружаются. Подождите немного и нажмите «Крутить».' };
  }

  let pool = ui.rouletteView.getPool();
  if (!pool.length) {
    await ensurePool();
    if (!state.session || state.session !== session) return { cancelled: true };
    pool = ui.rouletteView.getPool();
  }
  if (!pool.length) {
    return {
      error:
        state.poolSource === 'selected'
          ? 'В пуле нет достижений выбранных игр. Отметьте другие игры или измените фильтры.'
          : 'В пуле нет достижений. Измените фильтры или выберите другой источник.',
    };
  }
  return { pool };
}

async function handleSpin() {
  if (state.spinning) return;
  if (!state.api) {
    showKeyCard();
    ui.toast.warning('Сначала подключите Steam Web API ключ.');
    return;
  }
  if (state.activeChallenge) {
    ui.toast.warning('Сначала завершите или снимите активный вызов.');
    $('#activeChallenge')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }

  state.spinning = true;
  ui.rouletteView.setSpinning(true);
  let resultOpened = false;

  try {
    const context = await resolveSpinContext();
    if (!context || context.cancelled) return;
    if (context.error) {
      ui.toast.warning(context.error);
      return;
    }

    const { pool } = context;
    const mode = ui.rouletteView.getMode();
    const packSize = ui.rouletteView.getPackSize();
    const winners = pickWinners(pool, mode, packSize);
    if (winners.length === 0) {
      ui.toast.warning('Не удалось выбрать достижение. Попробуйте ещё раз.');
      return;
    }

    const games = winnersGames(winners);
    registerSpin(games, mode);
    evaluateAchievements({ announce: false });

    const ok = await ui.rouletteView.playSpin(winners);
    if (!ok) return;
    if (!state.session) {
      state.pendingAchievementToasts = [];
      return;
    }
    resultOpened = true;
    ui.resultDialog.open({
      gameName: games.length === 1 ? games[0].name : `${games.length} игры`,
      games,
      mode,
      winners,
      demo: isDemo(),
    });
  } catch {
    ui.toast.error('Не удалось прокрутить рулетку. Попробуйте ещё раз.');
  } finally {
    state.spinning = false;
    ui.rouletteView.setSpinning(false);
    if (!resultOpened) flushPendingAchievements();
  }
}

function handleResultAction(action, options, result) {
  if (!result?.winners?.length) return;

  if (action === 'reroll') {
    window.setTimeout(() => {
      void handleSpin();
    }, 120);
    return;
  }

  const challenge = createChallenge({
    mode: result.mode,
    winners: result.winners,
    options,
  });
  state.challengeProgress = null;

  if (action === 'accept') {
    state.userData.history = addChallengeToHistory(state.userData.history, challenge);
    registerAccepted(challenge);
    evaluateAchievements({ announce: false });
    renderActiveChallenge();
    persist();
    ui.toast.success('Вызов принят. Удачи!');
    return;
  }

  if (action === 'complete') {
    const completed = completeChallenge(challenge);
    state.userData.history = addChallengeToHistory(state.userData.history, completed);
    registerAccepted(completed);
    registerCompleted(completed);
    evaluateAchievements({ announce: false });
    renderActiveChallenge();
    persist();
    ui.toast.success('Вызов сразу отмечен выполненным. Красиво!');
  }
}

/* ------------------------------------------------------------------ */
/* active challenge actions                                            */
/* ------------------------------------------------------------------ */

async function handleCheckChallenge(challenge) {
  if (!challenge || challenge.status !== 'active') return;
  if (!state.api) {
    showKeyCard();
    ui.toast.warning('Для проверки нужен Steam Web API ключ.');
    return;
  }

  const session = state.session;
  const games = challengeGames(challenge);
  if (!games.length) {
    ui.toast.warning('В вызове нет игр для проверки.');
    return;
  }

  ui.challengeView.setBusy(true);
  try {
    const progressByGame = {};
    const failures = [];
    let fatalError = null;

    for (const game of games) {
      if (state.session !== session) return;
      try {
        const result = await state.api.getFreshPlayerProgress(session.steamid || '', game.appid);
        if (state.session !== session) return;
        progressByGame[game.appid] = result.progress;
      } catch (error) {
        if (state.session !== session) return;
        if (['key-or-privacy', 'network', 'timeout', 'bridge', 'no-key'].includes(error?.code)) {
          fatalError = error;
          break;
        }
        failures.push(error);
      }
    }

    if (Object.keys(progressByGame).length === 0) {
      throw fatalError || failures[0] || new Error('progress-unavailable');
    }

    const evaluated = evaluateChallengeProgress(challenge, progressByGame);
    state.challengeProgress = { id: challenge.id, progress: progressByGame };

    for (const [appid, progress] of Object.entries(progressByGame)) {
      const entry = state.gameData.get(Number(appid));
      if (!entry?.data) continue;
      for (const achievement of entry.data.achievements) {
        if (Object.prototype.hasOwnProperty.call(progress, achievement.apiName)) {
          achievement.unlocked = progress[achievement.apiName] === true;
        }
      }
      entry.data.fetchedAt = Date.now();
    }

    if (evaluated.complete) {
      const completed = completeChallenge(challenge);
      state.userData.history = updateChallengeInHistory(state.userData.history, completed);
      state.activeChallenge = null;
      state.challengeProgress = null;
      registerCompleted(completed);
      evaluateAchievements();
      persist();
      renderActiveChallenge();
      refreshPoolAfterProgress();
      ui.toast.success('Steam подтвердил выполнение вызова!');
      return;
    }

    renderActiveChallenge();
    refreshPoolAfterProgress();
    const failedNote = failures.length
      ? ` Не удалось проверить игр: ${failures.length}.`
      : '';
    ui.toast.info(`Закрыто ${evaluated.achieved} из ${evaluated.total}.${failedNote}`);
  } catch (error) {
    if (state.session !== session) return;
    const message = describeSteamError(error);
    if (error?.code === 'key-or-privacy') {
      showKeyCard();
      ui.apiKeyCard.setStatus('Steam отклонил запрос проверки. Проверьте ключ и приватность.', 'error');
    }
    ui.toast.error(message);
  } finally {
    ui.challengeView.setBusy(false);
  }
}

async function handleCompleteChallenge(challenge) {
  if (!challenge || challenge.status !== 'active') return;
  const ok = await ui.confirmDialog.ask({
    title: 'Отметить вызов выполненным?',
    message: 'Steam не проверяет это автоматически. Отмечайте только реально закрытые достижения.',
    confirmText: 'Да, выполнено',
    danger: false,
  });
  if (!ok) return;

  const completed = completeChallenge(challenge);
  state.userData.history = updateChallengeInHistory(state.userData.history, completed);
  state.activeChallenge = null;
  state.challengeProgress = null;
  registerCompleted(completed);
  evaluateAchievements();
  persist();
  renderActiveChallenge();
  ui.toast.success('Вызов выполнен. Так держать!');
}

async function handleAbandonChallenge(challenge) {
  if (!challenge || challenge.status !== 'active') return;
  const ok = await ui.confirmDialog.ask({
    title: 'Снять активный вызов?',
    message: 'Вызов останется в истории со статусом «Снят».',
    confirmText: 'Снять вызов',
    danger: true,
  });
  if (!ok) return;

  const abandoned = abandonChallenge(challenge);
  state.userData.history = updateChallengeInHistory(state.userData.history, abandoned);
  state.activeChallenge = null;
  state.challengeProgress = null;
  state.userData.stats.abandoned += 1;
  evaluateAchievements();
  persist();
  renderActiveChallenge();
  ui.toast.info('Вызов снят.');
}

function handleOpenGame(target) {
  if (!target) return;
  const isChallenge = Array.isArray(target.achievements);
  const appid = Number(
    isChallenge ? target.achievements[0]?.appid || target.appid : target.appid,
  );
  if (!appid) return;
  if (!state.api) {
    showKeyCard();
    ui.toast.warning('Сначала подключите Steam Web API ключ.');
    return;
  }
  const game = state.games.find((item) => item.appid === appid);
  navigate('roulette');
  if (!game) {
    ui.toast.warning('Этой игры нет в загруженной библиотеке Steam.');
    return;
  }
  selectGame(game);
}

/* ------------------------------------------------------------------ */
/* key management                                                      */
/* ------------------------------------------------------------------ */

async function handleKeySubmit({ key, remember }) {
  if (!state.session?.steamid) {
    ui.toast.error('Сначала войдите в Steam.');
    return;
  }
  ui.apiKeyCard.clearStatus();
  ui.apiKeyCard.setBusy(true);

  if (!setApiKey(key, remember)) {
    ui.apiKeyCard.setStatus('Не удалось сохранить ключ в браузере. Проверьте настройки хранилища.', 'error');
    ui.apiKeyCard.setBusy(false);
    return;
  }

  state.settings.rememberApiKey = Boolean(remember);
  persistSettings();

  const api = createSteamApi({ bridge: ui.bridge, getKey: getApiKey });
  const session = state.session;
  try {
    const profile = await api.getProfile(session.steamid, { force: true });
    if (state.session !== session) return;
    state.api = api;
    state.profile = { ...state.profile, ...profile };
    state.session.personaName = profile.personaName || state.session.personaName;
    state.session.avatar = profile.avatar || '';
    state.session.profileUrl = profile.profileUrl || STEAM.profileBase + state.session.steamid;
    state.userData.session = state.session;
    persist();
    updateHeader();
    ui.apiKeyCard.reset();
    ui.apiKeyCard.show(false);
    ui.toast.success(`Ключ подключён. Привет, ${profile.personaName}!`);
    void loadLibrary({ force: true });
  } catch (error) {
    if (state.session !== session) return;
    if (error?.code === 'key-or-privacy') {
      clearApiKey();
      state.api = null;
      ui.apiKeyCard.setStatus(
        'Steam отклонил ключ. Проверьте, что скопировали его целиком и что профиль открыт.',
        'error',
      );
      ui.toast.error('Steam отклонил API-ключ.');
    } else {
      const message = describeSteamError(error);
      state.api = api;
      ui.apiKeyCard.setStatus(
        `${message} Ключ сохранён, но ещё не проверен — попробуйте подключить его снова.`,
        'error',
      );
      ui.toast.error(message);
    }
  } finally {
    ui.apiKeyCard.setBusy(false);
  }
}

async function handleForgetKey() {
  ui.settingsDialog.close();
  const ok = await ui.confirmDialog.ask({
    title: 'Забыть API-ключ?',
    message: 'Библиотека и достижения перестанут загружаться, пока вы не введёте новый ключ. Кэш Steam останется на устройстве.',
    confirmText: 'Забыть ключ',
    danger: true,
  });
  if (!ok) return;

  clearApiKey();
  state.settings.rememberApiKey = false;
  persistSettings();
  state.api = null;
  state.games = [];
  state.selectedAppid = 0;
  state.selectedGame = null;
  state.achievements = null;
  state.achievementsLoading = false;
  state.gameData.clear();
  state.achievementsToken += 1;
  invalidatePool();
  state.challengeProgress = null;
  state.gamesWheelResult = null;
  ui.libraryView.setMessage('API-ключ удалён. Введите новый ключ, чтобы снова загрузить библиотеку.');
  ui.rouletteView.showEmpty();
  ui.gamesView.clear();
  ui.apiKeyCard.reset();
  showKeyCard();
  ui.apiKeyCard.focus();
  renderActiveChallenge();
  ui.toast.info('API-ключ забыт.');
}

function handleChangeKey() {
  navigate('roulette');
  ui.apiKeyCard.reset();
  showKeyCard();
  window.setTimeout(() => ui.apiKeyCard.focus(), 280);
}

/* ------------------------------------------------------------------ */
/* export / import / wipe / logout                                     */
/* ------------------------------------------------------------------ */

function handleExport() {
  const payload = exportUserData(state.userData);
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const stamp = new Date().toISOString().slice(0, 10);
  const link = el('a', {
    href: url,
    download: `steam-roulette-${stamp}.json`,
    style: { display: 'none' },
  });
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  ui.toast.success('Экспорт готов: JSON-файл скачан на устройство.');
}

function openImportPicker() {
  if (isDemo()) {
    ui.toast.warning('В демо-режиме импорт отключён.');
    return;
  }
  if (ui.settingsDialog.isOpen) ui.settingsDialog.close();
  $('#importFileInput').click();
}

async function handleImportFile(file) {
  if (!file) return;
  if (isDemo()) {
    ui.toast.warning('В демо-режиме импорт отключён.');
    return;
  }
  if (file.size > LIMITS.importBytes) {
    ui.toast.error('Файл слишком большой: максимум 2 МБ.');
    return;
  }

  let parsed;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    ui.toast.error('Не удалось прочитать JSON-файл.');
    return;
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    ui.toast.error('Файл не похож на экспорт Steam Roulette.');
    return;
  }
  if (!parsed.stats && !parsed.history && !parsed.siteAchievements && !parsed.collections) {
    ui.toast.error('В файле нет статистики, истории, достижений сайта или коллекций.');
    return;
  }

  const ok = await ui.confirmDialog.ask({
    title: 'Импортировать данные?',
    message:
      'Текущие статистика, история, достижения сайта и коллекции будут заменены. Сессия и API-ключ останутся прежними.',
    confirmText: 'Импортировать',
    danger: false,
  });
  if (!ok) return;

  const safe = sanitizeUserData(parsed);
  state.userData.stats = safe.stats;
  state.userData.history = safe.history;
  state.userData.siteAchievements = safe.siteAchievements;
  state.userData.collections = safe.collections;
  state.activeChallenge = findActiveChallenge(state.userData.history);
  state.challengeProgress = null;
  persist();
  renderActiveChallenge();
  renderSecondaryViews();
  if (state.poolSource.startsWith('collection:') && !findCollection(poolCollectionId())) {
    state.poolSource = state.games.length ? 'all' : 'current';
    invalidatePool();
    savePoolState();
  }
  syncCollections();
  syncGamesWheel();
  ui.toast.success('Данные импортированы.');
}

async function handleWipe() {
  ui.settingsDialog.close();
  const ok = await ui.confirmDialog.ask({
    title: 'Удалить все локальные данные?',
    message:
      'Будут удалены статистика, история, достижения сайта, коллекции, сессия, API-ключ и кэш Steam. Это необратимо.',
    confirmText: 'Удалить всё',
    danger: true,
  });
  if (!ok) return;

  clearAllLocalData();
  logoutLocalState();
  state.settings = loadSettings();
  state.poolSource = state.settings.poolSource;
  state.poolSelected = new Set(state.settings.poolSelected);
  state.gamesWheelSource = state.settings.gamesSource;
  state.gamesWheelFilter = state.settings.gamesFilter;
  state.userData = createDefaultUserData();
  state.pendingAchievementToasts = [];
  await deleteCacheDatabase().catch(() => {});
  showLogin();
  ui.toast.success('Все локальные данные удалены.');
}

async function handleLogout() {
  ui.settingsDialog.close();
  const demo = isDemo();
  const ok = await ui.confirmDialog.ask({
    title: demo ? 'Выйти из демо-режима?' : 'Выйти из профиля?',
    message: demo
      ? 'Демо-данные не сохранялись. Вы вернётесь на экран входа.'
      : 'Сессия, API-ключ и кэш Steam будут удалены. Статистика и история останутся на устройстве.',
    confirmText: demo ? 'Выйти' : 'Выйти из профиля',
    danger: true,
  });
  if (!ok) return;

  clearApiKey();
  logoutLocalState();
  await cacheClear('').catch(() => {});

  if (demo) {
    state.userData = loadUserData();
  } else {
    state.userData.session = null;
    saveUserData(state.userData);
  }

  showLogin();
  ui.toast.info(demo ? 'Демо-режим закрыт.' : 'Вы вышли из профиля. Локальная статистика сохранена.');
}

/* ------------------------------------------------------------------ */
/* settings and reloads                                                */
/* ------------------------------------------------------------------ */

function openSettings() {
  if (!state.session) return;
  ui.settingsDialog.open({
    profile: currentProfile(),
    session: state.session,
    hasKey: hasApiKey() && !isDemo(),
    rememberKey: state.settings.rememberApiKey,
    demo: isDemo(),
  });
}

async function handleRefreshLibrary() {
  if (!state.api) {
    showKeyCard();
    ui.apiKeyCard.focus();
    ui.toast.warning('Сначала подключите Steam Web API ключ.');
    return;
  }
  const ok = await loadLibrary({ force: true });
  if (ok) ui.toast.success('Библиотека обновлена.');
}

async function handleRefreshAchievements() {
  if (!state.api) {
    showKeyCard();
    ui.toast.warning('Сначала подключите Steam Web API ключ.');
    return;
  }
  if (state.poolSource === 'current') {
    if (!state.selectedGame) {
      ui.toast.warning('Сначала выберите игру.');
      return;
    }
    const data = await loadGameAchievements(state.selectedGame, { force: true, silent: true });
    if (data) ui.toast.success('Достижения обновлены.');
    return;
  }

  ui.rouletteView.setRefreshing(true);
  try {
    const ok = await loadPoolData({ force: true });
    if (ok) ui.toast.success('Достижения в пуле обновлены.');
  } finally {
    ui.rouletteView.setRefreshing(false);
  }
}

/* ------------------------------------------------------------------ */
/* auth entry                                                          */
/* ------------------------------------------------------------------ */

function handleAuthReturn() {
  const result = parseSteamLoginReturn();
  if (!result) return false;
  cleanAuthQuery();

  if (result.status === 'cancelled') {
    ui.toast.info('Вход через Steam отменён.');
    showLogin();
    return true;
  }
  if (result.status === 'error') {
    ui.toast.error(AUTH_ERRORS[result.reason] || 'Не удалось войти через Steam. Попробуйте снова.');
    showLogin();
    return true;
  }

  const previous = state.userData.session;
  const same = previous?.steamid === result.steamid;
  beginRealSession(
    {
      steamid: result.steamid,
      source: 'steam',
      personaName: same ? previous.personaName : 'Steam-профиль',
      avatar: same ? previous.avatar : '',
      profileUrl: STEAM.profileBase + result.steamid,
      loginAt: Date.now(),
    },
    { forceProfile: true },
  );
  ui.toast.success('Вход через Steam завершён.');
  return true;
}

function handleManualLogin(steamid) {
  const previous = state.userData.session;
  const same = previous?.steamid === steamid;
  beginRealSession(
    {
      steamid,
      source: 'manual',
      personaName: same ? previous.personaName : 'Steam-профиль',
      avatar: same ? previous.avatar : '',
      profileUrl: STEAM.profileBase + steamid,
      loginAt: Date.now(),
    },
    { forceProfile: true },
  );
  ui.toast.warning('Вход по SteamID выполнен вручную. Steam не подтверждал этот идентификатор.');
}

/* ------------------------------------------------------------------ */
/* bootstrap                                                           */
/* ------------------------------------------------------------------ */

function initUi() {
  const toast = createToast($('#toastStack'));
  const bridge = new JsonpBridge($('#steamBridge'));
  const wheel = createWheel({
    track: $('#rouletteTrack'),
    viewport: $('#rouletteViewport'),
  });

  const rouletteView = createRouletteView({
    wheel,
    onSpin: () => void handleSpin(),
    onRefresh: () => void handleRefreshAchievements(),
    onLoadMore: () => loadMorePool(),
    onWheelStyleChange: (style) => {
      state.settings.wheelStyle = style;
      persistSettings();
    },
    onNotice: (message) => toast.warning(message),
  });
  rouletteView.setWheelStyle(state.settings.wheelStyle);

  const apiKeyCard = createApiKeyCard({
    onSubmit: (payload) => void handleKeySubmit(payload),
  });

  const challengeView = createChallengeView({
    onCheck: (challenge) => void handleCheckChallenge(challenge),
    onComplete: (challenge) => void handleCompleteChallenge(challenge),
    onAbandon: (challenge) => void handleAbandonChallenge(challenge),
    onOpenGame: handleOpenGame,
  });

  const resultDialog = createResultDialog({
    onAction: handleResultAction,
    onClosed: () => {
      flushPendingAchievements();
      ui?.rouletteView?.dismissGacha?.();
    },
  });

  const settingsDialog = createSettingsDialog({
    onExport: handleExport,
    onImport: openImportPicker,
    onWipe: () => void handleWipe(),
    onLogout: () => void handleLogout(),
    onChangeKey: handleChangeKey,
    onForgetKey: () => void handleForgetKey(),
  });

  const achievementsView = createAchievementsView();
  const statsView = createStatsView();
  const historyView = createHistoryView({
    onComplete: (challenge) => void handleCompleteChallenge(challenge),
    onAbandon: (challenge) => void handleAbandonChallenge(challenge),
    onOpenGame: handleOpenGame,
  });

  const header = createHeader({ onOpenSettings: openSettings });

  const libraryView = createLibraryView({
    onSelect: selectGame,
    onSortChange: (sort) => {
      state.settings.sort = sort;
      persistSettings();
    },
    onTogglePool: handleTogglePool,
    onPoolSelectVisible: handlePoolSelectVisible,
    onPoolClear: handlePoolClear,
    onCollectionFilter: () => {},
  });
  libraryView.setSort(state.settings.sort);

  const gamesView = createGamesView({
    onSourceChange: (source) => {
      if (!['all', 'selected'].includes(source) && !source.startsWith('collection:')) return;
      state.gamesWheelSource = source;
      state.settings.gamesSource = source;
      persistSettings();
      syncGamesWheel();
    },
    onFilterChange: (filter) => {
      if (!['all', 'new', 'playing'].includes(filter)) return;
      state.gamesWheelFilter = filter;
      state.settings.gamesFilter = filter;
      persistSettings();
      syncGamesWheel();
    },
    onSpin: () => void handleGamesSpin(),
    onOpenGame: (game) => handleOpenGame(game),
    onNotice: (message) => toast.warning(message),
    onStyleChange: (style) => {
      state.settings.gamesStyle = style;
      persistSettings();
    },
  });
  gamesView.setWheelStyle(state.settings.gamesStyle);

  const collectionsDialog = createCollectionsDialog({
    onUse: handleUseCollection,
    onDelete: (id) => void handleDeleteCollection(id),
    onCreate: handleCreateCollection,
  });

  const loginView = createLoginView({
    onSteamLogin: goToSteamLogin,
    onManualLogin: handleManualLogin,
    onDemo: startDemo,
    toast,
  });

  const confirmDialog = createConfirmDialog();

  ui = {
    toast,
    bridge,
    wheel,
    header,
    loginView,
    libraryView,
    rouletteView,
    gamesView,
    apiKeyCard,
    challengeView,
    resultDialog,
    settingsDialog,
    collectionsDialog,
    confirmDialog,
    achievementsView,
    statsView,
    historyView,
  };

  $('#footerVersion').textContent = 'v' + APP.version;

  $('#btnRefreshLibrary').addEventListener('click', () => void handleRefreshLibrary());
  $('#btnExportStats').addEventListener('click', handleExport);
  $('#btnImportStats').addEventListener('click', openImportPicker);
  $('#importFileInput').addEventListener('change', (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    void handleImportFile(file);
  });

  $('#poolSourceGroup').addEventListener('click', (event) => {
    const button = event.target.closest('button[data-source]');
    if (!button) return;
    setPoolSource(button.dataset.source);
  });

  $('#poolCollectionSelect').addEventListener('change', (event) => {
    const id = event.target.value;
    if (id) setPoolSource('collection:' + id);
    else setPoolSource('all');
  });

  $('#btnCollections').addEventListener('click', openCollectionsDialog);

  window.addEventListener('hashchange', applyRoute);

  ui.header.setVisible(false);
  ui.rouletteView.showEmpty();
  libraryView.setCollections(userCollections());
  syncPoolUi();
  syncGamesWheel();
}

function boot() {
  document.documentElement.classList.remove('no-js');

  const authHandled = handleAuthReturn();
  if (!authHandled) {
    if (state.session) {
      const session = state.session;
      state.profile = { ...session };
      beginRealSession(session, { forceProfile: false });
    } else {
      showLogin();
    }
  }

  const bootScreen = $('#bootScreen');
  if (bootScreen) {
    requestAnimationFrame(() => bootScreen.classList.add('is-hidden'));
    window.setTimeout(() => {
      bootScreen.hidden = true;
    }, 420);
  }

  if (state.session && routeFromHash() !== state.route) {
    applyRoute();
  }
}

export function startApp() {
  initUi();
  boot();
}
