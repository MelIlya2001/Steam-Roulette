import { $, el, gameBadge, safeImageUrl, show } from '../core/dom.js';
import { formatPercent } from '../core/format.js';
import { t } from '../core/i18n.js';
import { DEFAULT_FILTERS, LIMITS, MODE_LABELS, WHEEL_STYLES } from '../config.js';
import {
  achievementDescription,
  achievementName,
  buildAchievementPool,
  filterAchievements,
  poolGames,
  poolSummary,
  sortPoolByRarity,
} from '../domain/achievements.js';
import { buildRibbon, WINNER_INDEX } from '../domain/roulette.js';
import { createGacha } from './gacha.js';
import { createRoundWheel } from './roundWheel.js';

const POOL_PREVIEW = 12;

export function createRouletteView({
  wheel,
  onSpin,
  onRefresh,
  onWheelStyleChange,
  onLoadMore,
  onNotice,
}) {
  const stageEmpty = $('#stageEmpty');
  const stageContent = $('#stageContent');
  const stageTitle = $('#stageTitle');
  const stageText = stageEmpty.querySelector('p');
  const stageHint = stageEmpty.querySelector('.stage-empty__hint');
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
  const poolStatus = $('#poolStatus');
  const poolStatusText = $('#poolStatusText');
  const poolStatusBar = $('#poolStatusBar');
  const poolLoadMore = $('#btnPoolLoadMore');
  const ribbonWrap = $('#rouletteRibbon');
  const wheelWrap = $('#rouletteWheel');
  const gachaWrap = $('#rouletteGacha');
  const gachaCanvas = $('#gachaCanvas');
  const gachaStatus = $('#gachaStatus');
  const wheelStyleGroup = $('#wheelStyleGroup');
  const roundWheel = createRoundWheel({
    disc: $('#roundWheelDisc'),
    segmentsGroup: $('#roundWheelSegments'),
    labels: $('#roundWheelLabels'),
    hubIcon: $('#roundWheelHubIcon'),
    getIcon: (achievement) => (achievement?.unlocked ? achievement.icon : achievement?.iconLocked || achievement?.icon),
    getName: (achievement) => achievementName(achievement),
    getTitle: (achievement) =>
      [achievement?.gameName, achievementName(achievement)].filter(Boolean).join(' · '),
    segmentCount: 12,
  });

  let gamesData = [];
  let currentPool = [];
  let filters = { ...DEFAULT_FILTERS };
  let mode = 'single';
  let packSize = 5;
  let poolExpanded = false;
  let spinning = false;
  let loading = false;
  let currentStatus = null;
  let retryButton = null;
  let wheelStyle = 'gacha';
  let gacha = null;
  let gachaFailed = false;
  let gachaItems = [];
  let gachaSignature = '';
  const placeholderDefault = placeholder.textContent;

  const emptyDefaults = {
    title: stageTitle.textContent,
    text: stageText.textContent,
  };

  function gachaKey(achievement) {
    return `${Number(achievement?.appid) || 0}:${achievement?.apiName || achievement?.name || ''}`;
  }

  function gachaIcon(achievement) {
    return safeImageUrl(
      achievement?.unlocked ? achievement.icon : achievement?.iconLocked || achievement?.icon,
    );
  }

  function buildGachaItems(pool) {
    return (pool || []).map((achievement) => ({
      key: gachaKey(achievement),
      title: achievementName(achievement),
      game: achievement?.gameName || '',
      icon: gachaIcon(achievement),
      gameIcon: safeImageUrl(achievement?.gameIcon),
    }));
  }

  function syncGachaItems() {
    if (!gacha) return;
    const next = buildGachaItems(currentPool);
    const signature = next.map((item) => item.key).join('|');
    if (signature === gachaSignature && gacha.state === 'idle') return;
    gachaSignature = signature;
    gachaItems = next;
    gacha.setItems(next);
  }

  function clearGachaItems() {
    gachaSignature = '';
    gachaItems = [];
    gacha?.setItems([]);
  }

  function failGacha(error) {
    if (gachaFailed) return;
    gachaFailed = true;
    try {
      gacha?.destroy();
    } catch {
      /* сцена могла не успеть создаться */
    }
    gacha = null;
    gachaWrap.classList.add('is-failed');
    gachaStatus.hidden = false;
    gachaStatus.textContent = t('roulette.gachaFailed');
    if (wheelStyle === 'gacha') {
      wheelStyle = 'wheel';
      syncWheelStyleControls();
      onWheelStyleChange?.(wheelStyle);
    }
    onNotice?.(t('roulette.gachaFailedNotice'));
    if (error) console.warn('Gacha unavailable', error);
  }

  function ensureGacha() {
    if (gacha) return gacha;
    if (gachaFailed) return null;
    try {
      const instance = createGacha({
        container: gachaWrap,
        canvas: gachaCanvas,
        onCrank: () => {
          if (!spinning && !loading && currentPool.length > 0) onSpin?.();
        },
        onError: failGacha,
        onStateChange: (state) => {
          gachaWrap.dataset.state = state;
        },
      });
      if (!instance) {
        failGacha();
        return null;
      }
      gacha = instance;
      gachaWrap.classList.add('is-ready');
      gachaStatus.hidden = true;
      gachaSignature = '';
      instance.resize();
      syncGachaItems();
      return instance;
    } catch (error) {
      failGacha(error);
      return null;
    }
  }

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
        text: t('common.retry'),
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

  function poolItem(achievement) {
    const iconBox = el('span', { class: 'pool-item__icon', 'aria-hidden': 'true' });
    const iconUrl = safeImageUrl(achievement.unlocked ? achievement.icon : achievement.iconLocked || achievement.icon);
    if (iconUrl) {
      const img = el('img', {
        src: iconUrl,
        alt: '',
        loading: 'lazy',
        decoding: 'async',
        referrerpolicy: 'no-referrer',
      });
      img.addEventListener('error', () => {
        img.remove();
        iconBox.textContent = '🏆';
      });
      iconBox.append(img);
    } else {
      iconBox.textContent = '🏆';
    }
    if (achievement.appid) {
      iconBox.append(gameBadge(achievement.gameIcon, achievement.gameName, 'pool-item__game-badge'));
    }

    const meta = [];
    if (achievement.gameName) meta.push(achievement.gameName);
    if (Number.isFinite(achievement.percent)) {
      meta.push(t('roulette.players', { percent: formatPercent(achievement.percent) }));
    } else {
      meta.push(t('roulette.unknownRarity'));
    }
    if (achievement.hidden) meta.push(t('roulette.hidden'));
    if (achievement.unlocked) meta.push(t('roulette.unlocked'));

    return el(
      'div',
      {
        class: 'pool-item' + (achievement.unlocked ? ' is-unlocked' : ''),
        title: [achievement.gameName, achievementDescription(achievement)].filter(Boolean).join(' · '),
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
          loading
            ? el('div', { class: 'spinner', 'aria-hidden': 'true' })
            : el('span', { 'aria-hidden': 'true', text: '🕳️' }),
          el('p', {
            text: loading ? t('roulette.loadingSteam') : t('roulette.emptyPreview'),
          }),
        ]),
      );
    }
    poolList.replaceChildren(fragment);
    poolList.classList.toggle('is-expanded', poolExpanded);
    poolCount.textContent = t('roulette.poolCount', { n: sorted.length });
    show(poolMore, sorted.length > POOL_PREVIEW);
    poolMore.textContent = poolExpanded
      ? t('roulette.collapse')
      : t('roulette.showAll', { n: sorted.length });
  }

  function clampPackSize(value = packSize) {
    const max = Math.max(2, Math.min(LIMITS.maxPackSize, currentPool.length || 2));
    packSizeInput.max = String(max);
    packSize = Math.max(2, Math.min(Number(value) || 5, max));
    packSizeInput.value = String(packSize);
  }

  function updateSpinAvailability() {
    spinButton.disabled = spinning || loading || currentPool.length === 0;
    spinButton.setAttribute('aria-disabled', spinButton.disabled ? 'true' : 'false');
  }

  function updatePlaceholder() {
    placeholder.hidden = currentPool.length > 0;
    placeholder.textContent = loading ? t('roulette.placeholderLoading') : placeholderDefault;
  }

  function renderStatus() {
    const status = currentStatus;
    if (!status || (!status.loading && !status.errors && !status.truncated)) {
      poolStatus.hidden = true;
      return;
    }
    poolStatus.hidden = false;
    const parts = [];
    if (status.loading) {
      parts.push(t('roulette.statusLoading', { loaded: status.loaded, total: status.total }));
    } else if (status.truncated) {
      parts.push(t('roulette.statusTruncated', { total: status.total, totalGames: status.totalGames }));
    }
    if (status.errors) parts.push(t('roulette.statusErrors', { n: status.errors }));
    if (status.truncated && !status.loading) {
      parts.push(t('roulette.statusTruncatedHint'));
    }
    poolStatusText.textContent = parts.join(' ');
    const percent = status.total ? Math.round((status.loaded / status.total) * 100) : 0;
    poolStatusBar.style.setProperty('width', `${percent}%`);
    show(poolLoadMore, Boolean(status.truncated) && !status.loading);
    poolStatus.classList.toggle('is-loading', Boolean(status.loading));
  }

  function refreshPool({ resetWheel = true } = {}) {
    const allAchievements = buildAchievementPool(gamesData);
    currentPool = filterAchievements(allAchievements, filters);
    const summary = poolSummary(allAchievements, currentPool);
    poolInfo.replaceChildren(
      el('span', { text: t('roulette.poolIn') + ' ' }),
      el('b', { text: String(summary.pool) }),
      el('span', { text: ' ' + t('roulette.poolOf', { total: summary.total }) }),
      el('span', { text: ' ' + t('roulette.poolGames', { n: summary.games }) }),
      el('span', { text: ' ' + t('roulette.poolUnlocked', { n: summary.unlocked }) }),
    );
    updatePlaceholder();
    clampPackSize();
    renderPoolPreview(currentPool);
    if (gacha && wheelStyle === 'gacha') syncGachaItems();
    if (resetWheel && !spinning) {
      if (wheelStyle === 'gacha') {
        if (!stageContent.hidden) ensureGacha();
      } else if (wheelStyle === 'wheel') {
        roundWheel.renderIdle(currentPool);
      } else {
        wheel.renderIdle(currentPool);
      }
    }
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

  function syncWheelStyleControls() {
    setPressed(wheelStyleGroup.querySelectorAll('button'), wheelStyle, 'data-style');
    gachaWrap.hidden = wheelStyle !== 'gacha';
    ribbonWrap.hidden = wheelStyle !== 'ribbon';
    wheelWrap.hidden = wheelStyle !== 'wheel';
    if (wheelStyle === 'gacha') {
      if (!stageContent.hidden) {
        ensureGacha();
        syncGachaItems();
      }
    } else if (wheelStyle === 'wheel') {
      roundWheel.renderIdle(currentPool);
    } else {
      wheel.renderIdle(currentPool);
    }
  }

  function setInteractiveDisabled(disabled) {
    for (const button of filterStatus.querySelectorAll('button')) button.disabled = disabled;
    for (const button of modeGroup.querySelectorAll('button')) button.disabled = disabled;
    for (const button of wheelStyleGroup.querySelectorAll('button')) button.disabled = disabled;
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

  wheelStyleGroup.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-style]');
    if (!button || button.disabled || button.dataset.style === wheelStyle) return;
    wheelStyle = button.dataset.style;
    syncWheelStyleControls();
    onWheelStyleChange?.(wheelStyle);
  });

  packSizeInput.addEventListener('change', () => {
    clampPackSize(packSizeInput.value);
  });

  spinButton.addEventListener('click', () => {
    if (!spinning && !loading && currentPool.length > 0) onSpin?.();
  });

  refreshButton.addEventListener('click', () => onRefresh?.());

  poolMore.addEventListener('click', () => {
    poolExpanded = !poolExpanded;
    renderPoolPreview(currentPool);
  });

  poolLoadMore.addEventListener('click', () => onLoadMore?.());

  function applyPool(nextGamesData, status = {}) {
    gamesData = Array.isArray(nextGamesData) ? nextGamesData : [];
    loading = Boolean(status.loading);
    currentStatus = {
      loading,
      loaded: Number(status.loaded) || gamesData.length,
      total: Number(status.total) || gamesData.length,
      errors: Number(status.errors) || 0,
      truncated: Boolean(status.truncated),
      totalGames: Number(status.totalGames) || gamesData.length,
    };
    clearRetry();
    stageEmpty.hidden = true;
    stageContent.hidden = false;
    syncFilterControls();
    renderStatus();
    refreshPool({ resetWheel: true });
    syncModeControls();
    syncWheelStyleControls();
  }

  return {
    setPool(nextGamesData, status = {}) {
      applyPool(nextGamesData, status);
    },
    setGame(nextGame, nextData) {
      applyPool([{ game: nextGame, data: nextData }], { loading: false });
    },
    showPoolEmpty(title = t('roulette.emptyPoolTitle'), text = t('roulette.emptyPoolText')) {
      gamesData = [];
      currentPool = [];
      loading = false;
      currentStatus = null;
      wheel.clear();
      roundWheel.clear();
      clearGachaItems();
      stageContent.hidden = true;
      stageEmpty.hidden = false;
      setEmpty(title, text, { hint: false });
      poolStatus.hidden = true;
      spinButton.disabled = true;
    },
    showLoading(title = t('roulette.loadingTitle'), text = t('roulette.loadingText')) {
      gamesData = [];
      currentPool = [];
      loading = false;
      currentStatus = null;
      wheel.clear();
      roundWheel.clear();
      clearGachaItems();
      stageContent.hidden = true;
      stageEmpty.hidden = false;
      setEmpty(title, text, { hint: false });
      poolStatus.hidden = true;
      spinButton.disabled = true;
    },
    showError(message, onRetry) {
      gamesData = [];
      currentPool = [];
      loading = false;
      currentStatus = null;
      wheel.clear();
      roundWheel.clear();
      clearGachaItems();
      stageContent.hidden = true;
      stageEmpty.hidden = false;
      setEmpty(t('roulette.errorTitle'), message, { hint: false, retry: onRetry });
      poolStatus.hidden = true;
      spinButton.disabled = true;
    },
    showEmpty() {
      gamesData = [];
      currentPool = [];
      spinning = false;
      loading = false;
      currentStatus = null;
      wheel.clear();
      roundWheel.clear();
      clearGachaItems();
      stageContent.hidden = true;
      stageEmpty.hidden = false;
      setEmpty();
      poolStatus.hidden = true;
      spinButton.disabled = true;
    },
    setSpinning,
    setRefreshing(value) {
      refreshButton.disabled = value;
      refreshButton.classList.toggle('is-spinning', value);
    },
    setWheelStyle(style, { notify = false } = {}) {
      wheelStyle = WHEEL_STYLES[style] ? style : 'gacha';
      if (wheelStyle === 'gacha' && gachaFailed) wheelStyle = 'wheel';
      syncWheelStyleControls();
      if (notify) onWheelStyleChange?.(wheelStyle);
    },
    dismissGacha() {
      gacha?.dismiss();
    },
    async playSpin(winners) {
      if (!winners?.length || currentPool.length === 0) return false;
      setSpinning(true);
      let ok = false;
      if (wheelStyle === 'gacha') {
        const instance = ensureGacha();
        if (instance) {
          if (!(await instance.waitForIdle(5000))) {
            instance.dismiss();
            await instance.waitForIdle(2500);
          }
          syncGachaItems();
          const winnerKey = gachaKey(winners[0]);
          const item =
            gachaItems.find((entry) => entry.key === winnerKey) || buildGachaItems([winners[0]])[0];
          const result = await instance.spin(item);
          ok = Boolean(result);
        }
        if (!ok) {
          wheelStyle = 'wheel';
          syncWheelStyleControls();
          onWheelStyleChange?.(wheelStyle);
          ok = await roundWheel.animate(winners[0], currentPool);
          if (ok) onNotice?.(t('roulette.gachaSpinFailed'));
        }
      } else if (wheelStyle === 'wheel') {
        ok = await roundWheel.animate(winners[0], currentPool);
      } else {
        const ribbon = buildRibbon(currentPool, winners[0], Math.random, undefined, WINNER_INDEX);
        ok = await wheel.animate(ribbon, WINNER_INDEX);
      }
      setSpinning(false);
      return ok;
    },
    getPool() {
      return [...currentPool];
    },
    getGames() {
      return gamesData.map((entry) => entry.game);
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
      return gamesData.length === 1 ? gamesData[0].game : null;
    },
    getData() {
      return gamesData.length === 1 ? gamesData[0].data : null;
    },
    getFilters() {
      return { ...filters };
    },
    getWheelStyle() {
      return wheelStyle;
    },
    isLoading() {
      return loading;
    },
    getWheelStyleLabel() {
      return WHEEL_STYLES[wheelStyle] || WHEEL_STYLES.gacha;
    },
    setData(nextData) {
      if (gamesData.length === 1) {
        gamesData = [{ ...gamesData[0], data: nextData }];
        refreshPool({ resetWheel: true });
      }
    },
  };
}
