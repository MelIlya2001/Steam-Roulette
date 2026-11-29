import { $, el } from '../core/dom.js';
import { formatCount } from '../core/format.js';
import { countForms, t } from '../core/i18n.js';

export function createCollectionsDialog({ onUse, onDelete, onCreate }) {
  const dialog = $('#collectionsDialog');
  const closeButton = $('#btnCloseCollections');
  const list = $('#collectionsList');
  const form = $('#collectionForm');
  const nameInput = $('#collectionName');
  const createButton = $('#btnCreateCollection');
  const selectedCount = $('#collectionSelectedCount');
  const status = $('#collectionStatus');

  let data = { collections: [], selectedCount: 0, activeSource: '' };

  function setStatus(message = '') {
    status.hidden = !message;
    status.textContent = message;
    status.className = message ? 'form-status form-status--error' : 'form-status';
  }

  function close() {
    if (dialog.open) dialog.close();
  }

  function collectionItem(collection) {
    const active = data.activeSource === 'collection:' + collection.id;
    const count = collection.appids.length;
    const useButton = el('button', {
      class: 'btn btn--ghost',
      type: 'button',
      text: active ? t('collectionsView.inPool') : t('collectionsView.toPool'),
    });
    useButton.disabled = active || count === 0;
    useButton.addEventListener('click', () => {
      onUse?.(collection.id);
    });

    const deleteButton = el('button', {
      class: 'btn btn--danger',
      type: 'button',
      text: t('common.delete'),
    });
    deleteButton.addEventListener('click', () => {
      onDelete?.(collection.id);
    });

    return el(
      'div',
      { class: 'collection-item' + (active ? ' is-active' : '') },
      [
        el('div', { class: 'collection-item__body' }, [
          el('span', { class: 'collection-item__name', text: collection.name }),
          el('span', {
            class: 'collection-item__meta',
            text:
              count === 0
                ? t('collectionsView.emptyCollection')
                : t('collectionsView.gamesLocal', {
                    games: formatCount(count, ...countForms('count.game')),
                  }),
          }),
        ]),
        el('div', { class: 'collection-item__actions' }, [useButton, deleteButton]),
      ],
    );
  }

  function render() {
    selectedCount.textContent = String(data.selectedCount);
    createButton.disabled = data.selectedCount === 0;
    createButton.title = data.selectedCount
      ? ''
      : t('collectionsView.selectFirst');

    if (!data.collections.length) {
      list.replaceChildren(
        el('div', { class: 'library-state' }, [
          el('span', { 'aria-hidden': 'true', text: '🗂️' }),
          el('p', { text: t('collectionsView.empty') }),
        ]),
      );
      return;
    }

    list.replaceChildren(...data.collections.map(collectionItem));
  }

  function open(next) {
    data = {
      collections: Array.isArray(next?.collections) ? next.collections : [],
      selectedCount: Number(next?.selectedCount) || 0,
      activeSource: next?.activeSource || '',
    };
    setStatus('');
    render();
    if (!dialog.open) dialog.showModal();
  }

  function refresh(next) {
    data = { ...data, ...next };
    setStatus('');
    render();
  }

  closeButton.addEventListener('click', close);
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  });

  nameInput.addEventListener('input', () => {
    if (!status.hidden) setStatus('');
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const name = nameInput.value.trim();
    if (!name) {
      setStatus(t('collectionsView.nameRequired'));
      nameInput.focus();
      return;
    }
    if (data.selectedCount === 0) {
      setStatus(t('collectionsView.selectGames'));
      return;
    }
    const error = onCreate?.(name, data.selectedCount);
    if (error) {
      setStatus(error);
      return;
    }
    nameInput.value = '';
    setStatus('');
  });

  return {
    open,
    refresh,
    close,
    get isOpen() {
      return dialog.open;
    },
  };
}
