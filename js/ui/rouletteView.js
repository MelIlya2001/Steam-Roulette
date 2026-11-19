import { $, el, safeImageUrl, show } from '../core/dom.js';
import { formatCount, formatPercent, formatPlaytime } from '../core/format.js';
import { DEFAULT_FILTERS, LIMITS, MODE_LABELS } from '../config.js';
import { achievementDescription, achievementName, filterAchievements, poolSummary, sortPoolByRarity } from '../domain/achievements.js';
import { buildRibbon, WINNER_INDEX } from '../domain/roulette.js';

const POOL_PREVIEW = 12;

export function createRouletteView({ wheel, onSpin, onRefresh }) {
  const stageEmpty = $('#stageEmpty');
  const stageContent = $('#stageContent');
  const stageTitle = $('#stageTitle');
  const stageText = stageEmpty.querySelector('p');
  const stageHint = stageEmpty.querySelector('.stage-empty__hint');
  const heroImg = $('#gameHeroImg');
  const heroFallback = $('#gameHeroFallback');
  const heroEyebrow = $('#gameHeroEyebrow');
  const gameTitle = $('#gameTitle');
  const gameMeta = $('#gameMeta');
  const refreshButton = $('#btnRefreshAchievements');
  const filterStatus = $('#filterStatus');
  const filterHidden = $('#filterHidden');
  const filterRarity = $('#filterRarity');
  const poolInfo = $('#poolInfo');
  const placeholder = $('#roulettePlaceholder');
  const modeGroup = $('#modeGroup');
  const packSizeWrap = $('#packSizeWrap');
  const packSizeInput = $('#packSize');
  const spinButton = $('#btnSpin');
  const poolList = $('#poolList');
  const poolCount = $('#poolPreviewCount');
  const poolMore = $('#btnTogglePool');

  let game = null;
  let data = null;
  let filters = { ...DEFAULT_FILTERS };
  let mode = 'single';
  let packSize = 5;
  let poolExpanded = false;
  let spinning = false;
  let currentPool = [];
  let retryButton = null;
  let externalPool = false;
  let externalPoolLabel = '';
  const placeholderDefault = placeholder.textContent;

  const emptyDefaults = {
    title: stageTitle.textContent,
    text: stageText.textContent,
  };

  heroImg.addEventListener('error', () => {
    heroImg.hidden = true;
    heroFallback.hidden = false;
  });

  function clearRetry() {
    retryButton?.remove();
    retryButton = null;
  }

  function setEmpty(title = emptyDefaults.title, text = emptyDefaults.text, { hint = true, retry = null } = {}) {
    stageTitle.textContent = title;
    stageText.textContent = text;
    show(stageHint, hint);
    clearRetry();
    if (retry) {
      retryButton = el('button', {
        class: 'btn btn--ghost',
        type: 'button',
        text: 'Повторить',
        style: { 'margin-top': '14px' },
        onclick: retry,
      });
      stageEmpty.append(retryButton);
    }
  }

  function setPressed(buttons, activeValue, attribute) {
    for (const button of buttons) {
      const active = button.getAttribute(attribute) === activeValue;
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
  }

  function renderHero() {
    const imageUrl = safeImageUrl(game?.header);
    if (imageUrl) {
      heroImg.src = imageUrl;
      heroImg.alt = game.name;
      heroImg.hidden = false;
      heroFallback.hidden = true;
    } else {
      heroImg.removeAttribute('src');
      heroImg.hidden = true;
      heroFallback.hidden = false;
    }
    heroEyebrow.textContent = 'AppID ' + game.appid;
    gameTitle.textContent = game.name;
    gameTitle.title = game.name;

    const achievements = data?.achievements || [];
    const unlocked = achievements.filter((item) => item.unlocked).length;
    const percent = achievements.length ? Math.round((unlocked / achievements.length) * 100) : 0;
    const parts = [formatPlaytime(game.playtime), '·'];
    if (achievements.length) {
      parts.push(
        `${formatCount(achievements.length, 'достижение', 'достижения', 'достижений')} · закрыто ${unlocked} (${percent}%)`,
      );
    } else {
      parts.push('достижения не найдены');
    }
    if (data && !data.percentsAvailable) parts.push('· проценты игроков недоступны');
    gameMeta.replaceChildren(...parts.map((part) => el('span', { text: part })));
  }

  function poolItem(achievement) {
    const iconBox = el('span', { class: 'pool-item__icon', 'aria-hidden': 'true' });
    const iconUrl = safeImageUrl(achievement.unlocked ? achievement.icon : achievement.iconLocked || achievement.icon);
    if (iconUrl) {
      const img = document.createElement('img');
      img.src = iconUrl;
      img.alt = '';
      img.loading = 'lazy';
      img.decoding = 'async';
      img.referrerPolicy = 'no-referrer';
      img.addEventListener('error', () => {
        img.remove();
        iconBox.textContent = '🏆';
      });
      iconBox.append(img);
    } else {
      iconBox.textContent = '🏆';
    }

    const meta = [];
    if (Number.isFinite(achievement.percent)) meta.push(`${formatPercent(achievement.percent)} игроков`);
    else meta.push('редкость неизвестна');
    if (achievement.hidden) meta.push('скрытое');
    if (achievement.unlocked) meta.push('закрыто');

    return el(
      'div',
      {
        class: 'pool-item' + (achievement.unlocked ? ' is-unlocked' : ''),
        title: achievementDescription(achievement),
      },
      [
        iconBox,
        el('div', { class: 'pool-item__body' }, [
          el('span', { class: 'pool-item__name', text: achievementName(achievement) }),
          el('span', { class: 'pool-item__meta', text: meta.join(' · ') }),
        ]),
      ],
    );
  }

  function renderPoolPreview(pool) {
    const sorted = sortPoolByRarity(pool);
    const visible = poolExpanded ? sorted : sorted.slice(0, POOL_PREVIEW);
    const fragment = document.createDocumentFragment();
    for (const achievement of visible) fragment.append(poolItem(achievement));
    if (visible.length === 0) {
      fragment.append(
        el('div', { class: 'library-state' }, [
          el('span', { 'aria-hidden': 'true', text: '🕳️' }),
          el('p', { text: 'В пуле нет достижений. Измени фильтры.' }),
        ]),
      );
    }
    poolList.replaceChildren(fragment);
    poolList.classList.toggle('is-expanded', poolExpanded);
    poolCount.textContent = `${sorted.length} в пуле`;
    show(poolMore, sorted.length > POOL_PREVIEW);
    poolMore.textContent = poolExpanded ? 'Свернуть' : `Показать все (${sorted.length})`;
  }

  function clampPackSize(value = packSize) {
    const max = Math.max(2, Math.min(LIMITS.maxPackSize, currentPool.length || 2));
    packSizeInput.max = String(max);
    packSize = Math.max(2, Math.min(Number(value) || 5, max));
    packSizeInput.value = String(packSize);
  }

  function updateSpinAvailability() {
    spinButton.disabled = spinning || (currentPool.length === 0 && !externalPool);
    spinButton.setAttribute('aria-disabled', spinButton.disabled ? 'true' : 'false');
  }

  function updatePlaceholder() {
    placeholder.hidden = currentPool.length > 0;
    placeholder.textContent =
      externalPool && externalPoolLabel ? externalPoolLabel : placeholderDefault;
  }

  function refreshPool({ resetWheel = true } = {}) {
    if (!data) return;
    currentPool = filterAchievements(data.achievements, filters);
    const summary = poolSummary(data.achievements, currentPool);
    poolInfo.replaceChildren(
      el('span', { text: 'В пуле ' }),
      el('b', { text: String(summary.pool) }),
      el('span', { text: ` из ${summary.total} · закрыто ${summary.unlocked}` }),
    );
    updatePlaceholder();
    clampPackSize();
    renderPoolPreview(currentPool);
    if (resetWheel && !spinning) wheel.renderIdle(currentPool);
    updateSpinAvailability();
  }

  function syncFilterControls() {
    setPressed(filterStatus.querySelectorAll('button'), filters.status, 'data-value');
    filterHidden.value = filters.hidden;
    filterRarity.value = filters.rarity;
  }

  function syncModeControls() {
    setPressed(modeGroup.querySelectorAll('button'), mode, 'data-mode');
    packSizeWrap.hidden = mode === 'single';
    clampPackSize();
  }

  function setInteractiveDisabled(disabled) {
    for (const button of filterStatus.querySelectorAll('button')) button.disabled = disabled;
    for (const button of modeGroup.querySelectorAll('button')) button.disabled = disabled;
    filterHidden.disabled = disabled;
    filterRarity.disabled = disabled;
    packSizeInput.disabled = disabled;
    refreshButton.disabled = disabled;
    poolMore.disabled = disabled;
  }

  function setSpinning(value) {
    spinning = value;
    spinButton.classList.toggle('is-spinning', value);
    spinButton.setAttribute('aria-busy', value ? 'true' : 'false');
    updateSpinAvailability();
    setInteractiveDisabled(value);
  }

  filterStatus.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-value]');
    if (!button || button.disabled) return;
    filters = { ...filters, status: button.dataset.value };
    setPressed(filterStatus.querySelectorAll('button'), filters.status, 'data-value');
    refreshPool();
  });

  filterHidden.addEventListener('change', () => {
    filters = { ...filters, hidden: filterHidden.value };
    refreshPool();
  });

  filterRarity.addEventListener('change', () => {
    filters = { ...filters, rarity: filterRarity.value };
    refreshPool();
  });

  modeGroup.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-mode]');
    if (!button || button.disabled) return;
    mode = button.dataset.mode;
    syncModeControls();
  });

  packSizeInput.addEventListener('change', () => {
    clampPackSize(packSizeInput.value);
  });

  spinButton.addEventListener('click', () => {
    if (!spinning && (currentPool.length > 0 || externalPool)) onSpin?.();
  });

  refreshButton.addEventListener('click', () => onRefresh?.());

  poolMore.addEventListener('click', () => {
    poolExpanded = !poolExpanded;
    renderPoolPreview(currentPool);
  });

  return {
    setGame(nextGame, nextData) {
      game = nextGame;
      data = nextData;
      clearRetry();
      stageEmpty.hidden = true;
      stageContent.hidden = false;
      syncFilterControls();
      renderHero();
      refreshPool({ resetWheel: true });
      // Путь пула уже известен: не даём clampPackSize сжать размер пачки
      // до 2 из-за пустого currentPool при первом выборе игры.
      syncModeControls();
    },
    showLoading(title = 'Загружаем достижения…', text = 'Steam отдаёт список достижений и прогресс.') {
      data = null;
      currentPool = [];
      wheel.clear();
      stageContent.hidden = true;
      stageEmpty.hidden = false;
      setEmpty(title, text, { hint: false });
    },
    showError(message, onRetry) {
      data = null;
      currentPool = [];
      wheel.clear();
      stageContent.hidden = true;
      stageEmpty.hidden = false;
      setEmpty('Не удалось загрузить достижения', message, { hint: false, retry: onRetry });
      spinButton.disabled = true;
    },
    showEmpty() {
      game = null;
      data = null;
      currentPool = [];
      spinning = false;
      wheel.clear();
      stageContent.hidden = true;
      stageEmpty.hidden = false;
      setEmpty();
      spinButton.disabled = true;
    },
    setSpinning,
    setExternalPool(available, label = '') {
      externalPool = Boolean(available);
      externalPoolLabel = label;
      updatePlaceholder();
      updateSpinAvailability();
    },
    setRefreshing(value) {
      refreshButton.disabled = value;
      refreshButton.classList.toggle('is-spinning', value);
    },
    async playSpin(winners) {
      if (!winners?.length || currentPool.length === 0) return false;
      setSpinning(true);
      const ribbon = buildRibbon(currentPool, winners[0], Math.random, undefined, WINNER_INDEX);
      await wheel.animate(ribbon, WINNER_INDEX);
      setSpinning(false);
      return true;
    },
    getPool() {
      return [...currentPool];
    },
    getMode() {
      return mode;
    },
    getModeLabel() {
      return MODE_LABELS[mode] || MODE_LABELS.single;
    },
    getPackSize() {
      return packSize;
    },
    getGame() {
      return game;
    },
    getData() {
      return data;
    },
    getFilters() {
      return { ...filters };
    },
    setData(nextData) {
      data = nextData;
      if (game) {
        renderHero();
        refreshPool({ resetWheel: true });
      }
    },
  };
}
