import { $, el, safeImageUrl, show, svgIcon } from '../core/dom.js';
import { formatCount, formatPlaytime } from '../core/format.js';
import { countForms, t } from '../core/i18n.js';
import { GAME_FILTERS, WHEEL_STYLES } from '../config.js';
import { createGacha } from './gacha.js';
import { createRoundWheel } from './roundWheel.js';

const SOURCE_LABELS = {
  get all() {
    return t('games.all');
  },
  get selected() {
    return t('games.selected');
  },
  get current() {
    return t('games.all');
  },
};

const POOL_PREVIEW = 40;

export function createGamesView({
  onSourceChange,
  onFilterChange,
  onSpin,
  onOpenGame,
  onNotice,
  onStyleChange,
}) {
  const view = $('#view-games');
  const sourceGroup = $('#gamesSourceGroup');
  const collectionField = $('#gamesCollectionField');
  const collectionSelect = $('#gamesCollectionSelect');
  const filterGroup = $('#gamesFilterGroup');
  const spinButton = $('#btnSpinGame');
  const styleGroup = $('#gamesStyleGroup');
  const poolLabel = $('#gamesPoolLabel');
  const poolList = $('#gamesPoolList');
  const poolCount = $('#gamesPoolCount');
  const resultBox = $('#gamesResult');
  const wheelBox = $('#gamesWheel');
  const emptyState = $('#gamesEmpty');
  const gachaWrap = $('#gamesGacha');
  const gachaCanvas = $('#gamesGachaCanvas');
  const gachaStatus = $('#gamesGachaStatus');

  const roundWheel = createRoundWheel({
    disc: $('#gamesWheelDisc'),
    segmentsGroup: $('#gamesWheelSegments'),
    labels: $('#gamesWheelLabels'),
    hubIcon: $('#gamesWheelHubIcon'),
    getIcon: (game) => game.header || game.icon,
    getName: (game) => game.name,
    getTitle: (game) => game.name,
    segmentCount: 10,
  });

  let games = [];
  let source = 'all';
  let filter = 'all';
  let collections = [];
  let spinning = false;
  let lastWinner = null;
  let wheelStyle = 'gacha';
  let gacha = null;
  let gachaFailed = false;
  let gachaItems = [];
  let gachaSignature = '';

  const gachaKey = (game) => String(Number(game?.appid) || '');

  function buildGachaItems(list) {
    return (list || []).map((game) => ({
      key: gachaKey(game),
      title: game.name,
      icon: safeImageUrl(game.header || game.icon),
      kind: 'game',
    }));
  }

  function syncGachaItems() {
    if (!gacha) return;
    const next = buildGachaItems(games);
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
    gachaStatus.textContent = t('gamesView.gachaFailed');
    if (wheelStyle === 'gacha') {
      wheelStyle = 'wheel';
      onStyleChange?.(wheelStyle);
    }
    onNotice?.(t('gamesView.gachaFailedNotice'));
    if (error) console.warn('Games gacha unavailable', error);
    syncStyleControls();
    syncControls();
  }

  function ensureGacha() {
    if (gacha) return gacha;
    if (gachaFailed || view.hidden || games.length === 0) return null;
    try {
      const instance = createGacha({
        container: gachaWrap,
        canvas: gachaCanvas,
        onCrank: () => {
          if (!spinning && games.length > 0) onSpin?.();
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

  function setPressed(buttons, active, attribute) {
    for (const button of buttons) {
      button.setAttribute('aria-pressed', button.getAttribute(attribute) === active ? 'true' : 'false');
    }
  }

  function syncControls() {
    setPressed(sourceGroup.querySelectorAll('button[data-source]'), source, 'data-source');
    const collectionId = source.startsWith('collection:') ? source.slice('collection:'.length) : '';
    collectionSelect.value = collectionId;
    collectionSelect.classList.toggle('is-active', Boolean(collectionId));
    collectionField.hidden = collections.length === 0;
    setPressed(filterGroup.querySelectorAll('button[data-filter]'), filter, 'data-filter');
    setPressed(styleGroup.querySelectorAll('button[data-style]'), wheelStyle, 'data-style');
    for (const button of sourceGroup.querySelectorAll('button')) button.disabled = spinning;
    for (const button of filterGroup.querySelectorAll('button')) button.disabled = spinning;
    for (const button of styleGroup.querySelectorAll('button')) {
      const unavailable = button.dataset.style === 'gacha' && gachaFailed;
      button.disabled = spinning || unavailable;
      button.title = unavailable ? t('gamesView.gachaUnavailable') : '';
    }
    collectionSelect.disabled = spinning;
    spinButton.disabled = spinning || games.length === 0;
    spinButton.setAttribute('aria-disabled', spinButton.disabled ? 'true' : 'false');
  }

  function renderCollections() {
    const options = [el('option', { value: '', text: t('gamesView.collection') })];
    for (const collection of collections) {
      options.push(
        el('option', {
          value: collection.id,
          text: `${collection.name} (${collection.appids.length})`,
        }),
      );
    }
    collectionSelect.replaceChildren(...options);
    collectionField.hidden = collections.length === 0;
  }

  function poolItem(game) {
    const iconBox = el('span', { class: 'pool-item__icon', 'aria-hidden': 'true' });
    const iconUrl = safeImageUrl(game.icon || game.header);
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
        iconBox.textContent = '🎮';
      });
      iconBox.append(img);
    } else {
      iconBox.textContent = '🎮';
    }

    const playtime = Number(game.playtime) || 0;
    const meta =
      Number(game.playtime2Weeks) > 0
        ? t('gamesView.recentlyPlayed')
        : playtime > 0
          ? formatPlaytime(playtime)
          : t('gamesView.notStarted');

    return el('div', { class: 'pool-item games-pool__item', title: game.name }, [
      iconBox,
      el('div', { class: 'pool-item__body' }, [
        el('span', { class: 'pool-item__name', text: game.name }),
        el('span', { class: 'pool-item__meta', text: meta }),
      ]),
    ]);
  }

  function renderPoolList() {
    const fragment = document.createDocumentFragment();
    for (const game of games.slice(0, POOL_PREVIEW)) fragment.append(poolItem(game));
    if (games.length > POOL_PREVIEW) {
      fragment.append(
        el('p', {
          class: 'games-pool__more muted',
          text: t('gamesView.andMore', { n: games.length - POOL_PREVIEW }),
        }),
      );
    }
    if (games.length === 0) {
      fragment.append(
        el('div', { class: 'library-state' }, [
          el('span', { 'aria-hidden': 'true', text: '🕳️' }),
          el('p', { text: t('gamesView.emptyPool') }),
        ]),
      );
    }
    poolList.replaceChildren(fragment);
    poolCount.textContent = games.length ? t('gamesView.poolCount', { n: games.length }) : '0';
  }

  function syncStyleControls() {
    const hasGames = games.length > 0;
    gachaWrap.hidden = !hasGames || wheelStyle !== 'gacha';
    wheelBox.hidden = !hasGames || wheelStyle !== 'wheel';
    if (!hasGames) {
      clearGachaItems();
      roundWheel.clear();
      return;
    }
    if (wheelStyle === 'gacha') {
      if (!view.hidden) {
        ensureGacha();
        syncGachaItems();
      }
    } else {
      roundWheel.renderIdle(games);
    }
  }

  function renderPool() {
    show(emptyState, games.length === 0);
    poolLabel.textContent = games.length
      ? t('gamesView.poolLabel', {
          games: formatCount(games.length, ...countForms('count.game')),
        })
      : t('gamesView.noPool');
    renderPoolList();
    syncStyleControls();
    syncControls();
  }

  function resultCard(game) {
    const headerUrl = safeImageUrl(game.header || game.icon);
    const image = headerUrl
      ? el('img', { src: headerUrl, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' })
      : el('span', { class: 'games-result__fallback', 'aria-hidden': 'true', text: '🎮' });

    const status =
      game.playtime === 0
        ? t('gamesView.resultNew')
        : game.playtime2Weeks > 0
          ? t('gamesView.result2Weeks', { time: formatPlaytime(game.playtime2Weeks) })
          : t('gamesView.resultPlaytime', { time: formatPlaytime(game.playtime) });

    const openButton = el('button', { class: 'btn', type: 'button' }, [
      svgIcon('trophy'),
      el('span', { text: t('gamesView.toAchievements') }),
    ]);
    openButton.addEventListener('click', () => onOpenGame?.(game));

    const steamLink = el(
      'a',
      {
        class: 'btn btn--ghost',
        href: `https://store.steampowered.com/app/${game.appid}/`,
        target: '_blank',
        rel: 'noopener noreferrer',
      },
      [el('span', { text: 'Steam' }), svgIcon('external')],
    );

    return el('article', { class: 'games-result__card' }, [
      el('div', { class: 'games-result__media' }, [image]),
      el('div', { class: 'games-result__body' }, [
        el('span', { class: 'eyebrow', text: t('gamesView.resultEyebrow') }),
        el('h2', { text: game.name }),
        el('p', { class: 'games-result__meta', text: status }),
        el('div', { class: 'games-result__actions' }, [openButton, steamLink]),
      ]),
    ]);
  }

  sourceGroup.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-source]');
    if (!button || spinning) return;
    const next = button.dataset.source;
    if (next === 'collection') {
      collectionSelect.focus();
      return;
    }
    onSourceChange?.(next);
  });

  collectionSelect.addEventListener('change', () => {
    const id = collectionSelect.value;
    onSourceChange?.(id ? 'collection:' + id : 'all');
  });

  filterGroup.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-filter]');
    if (!button || spinning) return;
    onFilterChange?.(button.dataset.filter);
  });

  styleGroup.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-style]');
    if (!button || spinning || button.disabled || button.dataset.style === wheelStyle) return;
    if (button.dataset.style === 'gacha' && gachaFailed) {
      onNotice?.(t('gamesView.gachaUnavailable'));
      return;
    }
    wheelStyle = button.dataset.style;
    syncStyleControls();
    syncControls();
    onStyleChange?.(wheelStyle);
  });

  spinButton.addEventListener('click', () => {
    if (!spinning && games.length > 0) onSpin?.();
  });

  return {
    setPool({ games: nextGames, collections: nextCollections, source: nextSource, filter: nextFilter }) {
      games = Array.isArray(nextGames) ? nextGames : [];
      collections = Array.isArray(nextCollections) ? nextCollections : [];
      source = nextSource || 'all';
      filter = nextFilter || 'all';
      renderCollections();
      syncControls();
      renderPool();
      if (lastWinner && !games.some((game) => game.appid === lastWinner.appid)) {
        lastWinner = null;
      }
      if (!lastWinner) show(resultBox, false);
    },
    async playSpin(pool, winner) {
      if (spinning || !winner) return false;
      spinning = true;
      lastWinner = winner;
      syncControls();
      show(resultBox, false);
      let ok = false;
      if (wheelStyle === 'gacha') {
        const instance = ensureGacha();
        if (instance) {
          if (!(await instance.waitForIdle(5000))) {
            instance.dismiss();
            await instance.waitForIdle(2500);
          }
          syncGachaItems();
          const winnerKey = gachaKey(winner);
          const item =
            gachaItems.find((entry) => entry.key === winnerKey) || buildGachaItems([winner])[0];
          const result = await instance.spin(item);
          ok = Boolean(result);
        }
        if (!ok) {
          wheelStyle = 'wheel';
          syncStyleControls();
          syncControls();
          onStyleChange?.(wheelStyle);
          ok = await roundWheel.animate(winner, pool);
          if (ok) onNotice?.(t('gamesView.gachaSpinFailed'));
        }
      } else {
        ok = await roundWheel.animate(winner, pool);
      }
      spinning = false;
      syncControls();
      return ok;
    },
    showResult(game) {
      lastWinner = game;
      resultBox.replaceChildren(resultCard(game));
      show(resultBox, true);
    },
    setSpinning(value) {
      spinning = value;
      syncControls();
    },
    setWheelStyle(style, { notify = false } = {}) {
      wheelStyle = style === 'wheel' || style === 'gacha' ? style : 'gacha';
      if (wheelStyle === 'gacha' && gachaFailed) wheelStyle = 'wheel';
      syncStyleControls();
      syncControls();
      if (notify) onStyleChange?.(wheelStyle);
    },
    clear() {
      games = [];
      collections = [];
      lastWinner = null;
      spinning = false;
      resultBox.replaceChildren();
      show(resultBox, false);
      roundWheel.clear();
      clearGachaItems();
      show(emptyState, false);
      gachaWrap.hidden = true;
      wheelBox.hidden = true;
      poolLabel.textContent = '—';
      poolCount.textContent = '—';
      poolList.replaceChildren();
      renderCollections();
      syncControls();
    },
    getSource() {
      return source;
    },
    getFilter() {
      return filter;
    },
    getFilterLabel() {
      return GAME_FILTERS[filter] || GAME_FILTERS.all;
    },
    getSourceLabel() {
      return SOURCE_LABELS[source] || source;
    },
    getWheelStyle() {
      return wheelStyle;
    },
    getWheelStyleLabel() {
      return WHEEL_STYLES[wheelStyle] || WHEEL_STYLES.gacha;
    },
  };
}
