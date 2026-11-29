import { $, debounce, el, image, initials, show, svgIcon } from '../core/dom.js';
import { formatPlaytime } from '../core/format.js';
import { getLocale, t } from '../core/i18n.js';
import { LIMITS } from '../config.js';

export function createLibraryView({
  onSelect,
  onSortChange,
  onTogglePool,
  onPoolSelectVisible,
  onPoolClear,
  onCollectionFilter,
}) {
  const list = $('#gamesList');
  const count = $('#libraryCount');
  const more = $('#btnShowMore');
  const search = $('#gameSearch');
  const sort = $('#gameSort');
  const collectionSelect = $('#libraryCollection');
  const poolActions = $('#libraryPoolActions');
  const poolCount = $('#libraryPoolCount');
  const poolSelectVisible = $('#btnPoolSelectVisible');
  const poolClear = $('#btnPoolClear');

  let games = [];
  let collections = [];
  let collectionFilter = '';
  let poolSelected = new Set();
  let selectedAppid = 0;
  let query = '';
  let sortMode = 'recent';
  let shown = LIMITS.libraryPage;
  let rowNodes = new Map();
  let checkNodes = new Map();
  let state = 'idle';
  let stateMessage = '';
  let retryHandler = null;

  function compareGames(a, b) {
    if (sortMode === 'name') return a.name.localeCompare(b.name, getLocale());
    if (sortMode === 'playtime') {
      return b.playtime - a.playtime || a.name.localeCompare(b.name, getLocale());
    }
    return (
      b.playtime2Weeks - a.playtime2Weeks ||
      b.playtime - a.playtime ||
      a.name.localeCompare(b.name, getLocale())
    );
  }

  function filteredGames() {
    const needle = query.trim().toLocaleLowerCase(getLocale());
    let source = needle
      ? games.filter((game) => game.name.toLocaleLowerCase(getLocale()).includes(needle))
      : games;
    if (collectionFilter) {
      const collection = collections.find((item) => item.id === collectionFilter);
      const ids = new Set(collection?.appids || []);
      source = source.filter((game) => ids.has(game.appid));
    }
    return [...source].sort(compareGames);
  }

  function renderCollections() {
    const options = [el('option', { value: '', text: t('libraryView.allGames') })];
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
    collectionSelect.value = collections.some((item) => item.id === collectionFilter)
      ? collectionFilter
      : '';
  }

  function syncPoolActions() {
    poolCount.textContent = String(poolSelected.size);
    poolActions.hidden = state !== 'idle' || games.length === 0;
  }

  function gameIcon(game) {
    const node = el('span', { class: 'game-row__icon', 'aria-hidden': 'true' });
    if (game.icon) {
      const img = image(game.icon, '', '', { lazy: true });
      if (!img.hidden) {
        img.addEventListener('error', () => {
          img.remove();
          node.textContent = initials(game.name, 1);
        });
        node.append(img);
        return node;
      }
    }
    node.textContent = initials(game.name, 1);
    return node;
  }

  function row(game) {
    const checkbox = el('input', {
      type: 'checkbox',
      checked: poolSelected.has(game.appid),
      'aria-label': t('libraryView.includeGame', { name: game.name }),
    });
    checkbox.addEventListener('change', () => {
      onTogglePool?.(game.appid, checkbox.checked);
    });
    const checkWrap = el(
      'label',
      { class: 'game-row__check', title: t('libraryView.addToPool') },
      [checkbox],
    );

    const button = el(
      'button',
      {
        class: 'game-row' + (game.appid === selectedAppid ? ' is-selected' : ''),
        type: 'button',
        title: game.name,
        dataset: { appid: game.appid },
        'aria-pressed': game.appid === selectedAppid ? 'true' : 'false',
      },
      [
        gameIcon(game),
        el('span', { class: 'game-row__body' }, [
          el('span', { class: 'game-row__name', text: game.name }),
          el('span', { class: 'game-row__meta' }, [
            el('span', { text: formatPlaytime(game.playtime) }),
            game.playtime2Weeks > 0
              ? el('span', {
                  text: t('libraryView.lastTwoWeeks', { time: formatPlaytime(game.playtime2Weeks) }),
                })
              : null,
          ]),
        ]),
        svgIcon('chevron', 'game-row__chevron'),
      ],
    );
    button.addEventListener('click', () => onSelect?.(game));
    rowNodes.set(game.appid, button);
    checkNodes.set(game.appid, checkbox);
    return el('div', { class: 'game-row-wrap' }, [checkWrap, button]);
  }

  function renderState(message, type) {
    count.textContent = '—';
    more.hidden = true;
    list.replaceChildren(
      el('div', { class: 'library-state' }, [
        type === 'loading' ? el('div', { class: 'spinner', 'aria-hidden': 'true' }) : el('span', { 'aria-hidden': 'true', text: type === 'error' ? '⚠️' : '📚' }),
        el('p', { text: message }),
        type === 'error' && retryHandler
          ? el('button', {
              class: 'btn btn--ghost btn--small',
              type: 'button',
              text: t('common.retry'),
              onclick: () => retryHandler?.(),
            })
          : null,
      ]),
    );
  }

  function render() {
    rowNodes = new Map();
    checkNodes = new Map();
    syncPoolActions();
    if (state === 'loading') {
      renderState(stateMessage || t('library.loading'), 'loading');
      return;
    }
    if (state === 'error') {
      renderState(stateMessage || t('libraryView.loadError'), 'error');
      return;
    }
    if (games.length === 0) {
      renderState(stateMessage || t('library.empty'), 'empty');
      return;
    }

    const filtered = filteredGames();
    if (filtered.length === 0) {
      const message = query.trim()
        ? t('libraryView.nothingFoundQuery', { query: query.trim() })
        : collectionFilter
          ? t('libraryView.nothingFoundCollection')
          : t('libraryView.nothingFound');
      renderState(message, 'empty');
      return;
    }

    show(more, filtered.length > shown);
    if (filtered.length > shown) {
      more.textContent = t('libraryView.showMoreCount', { n: filtered.length - shown });
    }
    count.textContent =
      query.trim() || collectionFilter
        ? t('libraryView.filteredCount', { shown: filtered.length, total: games.length })
        : String(games.length);

    const fragment = document.createDocumentFragment();
    for (const game of filtered.slice(0, shown)) fragment.append(row(game));
    list.replaceChildren(fragment);
  }

  function setSelected(appid) {
    selectedAppid = Number(appid) || 0;
    for (const [id, node] of rowNodes) {
      const active = id === selectedAppid;
      node.classList.toggle('is-selected', active);
      node.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
    if (selectedAppid) {
      rowNodes.get(selectedAppid)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }

  search.addEventListener(
    'input',
    debounce(() => {
      query = search.value;
      shown = LIMITS.libraryPage;
      render();
    }, 120),
  );

  sort.addEventListener('change', () => {
    sortMode = sort.value;
    shown = LIMITS.libraryPage;
    onSortChange?.(sortMode);
    render();
  });

  more.addEventListener('click', () => {
    shown += LIMITS.libraryPage;
    render();
  });

  collectionSelect.addEventListener('change', () => {
    collectionFilter = collectionSelect.value;
    shown = LIMITS.libraryPage;
    onCollectionFilter?.(collectionFilter);
    render();
  });

  poolSelectVisible.addEventListener('click', () => onPoolSelectVisible?.());
  poolClear.addEventListener('click', () => onPoolClear?.());

  return {
    setLoading(message = t('library.loading')) {
      state = 'loading';
      stateMessage = message;
      retryHandler = null;
      render();
    },
    setError(message, onRetry) {
      state = 'error';
      stateMessage = message;
      retryHandler = onRetry || null;
      render();
    },
    setMessage(message) {
      state = 'idle';
      stateMessage = message;
      games = [];
      selectedAppid = 0;
      render();
    },
    setGames(nextGames) {
      games = Array.isArray(nextGames) ? nextGames : [];
      state = 'idle';
      stateMessage = '';
      retryHandler = null;
      shown = LIMITS.libraryPage;
      render();
    },
    setSelected,
    setPoolSelected(next) {
      poolSelected = new Set(Array.isArray(next) ? next : [...(next || [])]);
      for (const [appid, node] of checkNodes) {
        node.checked = poolSelected.has(appid);
      }
      syncPoolActions();
    },
    getPoolSelected() {
      return [...poolSelected];
    },
    setCollections(nextCollections) {
      collections = Array.isArray(nextCollections) ? nextCollections : [];
      if (collectionFilter && !collections.some((item) => item.id === collectionFilter)) {
        collectionFilter = '';
      }
      renderCollections();
      render();
    },
    getCollectionFilter() {
      return collectionFilter;
    },
    getVisibleGames() {
      return filteredGames();
    },
    setSort(value) {
      sortMode = ['recent', 'name', 'playtime'].includes(value) ? value : 'recent';
      sort.value = sortMode;
    },
    getSort() {
      return sortMode;
    },
    clear() {
      games = [];
      collections = [];
      collectionFilter = '';
      poolSelected = new Set();
      selectedAppid = 0;
      query = '';
      search.value = '';
      state = 'idle';
      stateMessage = '';
      retryHandler = null;
      rowNodes = new Map();
      checkNodes = new Map();
      list.replaceChildren();
      collectionSelect.replaceChildren();
      collectionSelect.hidden = true;
      count.textContent = '—';
      more.hidden = true;
      poolActions.hidden = true;
      poolCount.textContent = '0';
    },
  };
}
