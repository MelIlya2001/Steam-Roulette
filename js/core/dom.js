import { IMAGE_HOSTS, LIMITS } from '../config.js';
import { t } from './i18n.js';

export function $(selector, root = document) {
  return root.querySelector(selector);
}

export function $$(selector, root = document) {
  return Array.from(root.querySelectorAll(selector));
}

export function clear(node) {
  if (node) node.replaceChildren();
}

/** Безопасное создание элемента. Текст всегда добавляется через textContent. */
export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = String(value);
    else if (key === 'dataset') {
      for (const [dataKey, dataValue] of Object.entries(value)) {
        if (dataValue !== null && dataValue !== undefined) node.dataset[dataKey] = String(dataValue);
      }
    } else if (key === 'style') {
      // CSSOM, а не inline-атрибут: совместимо со строгим CSP.
      for (const [prop, propValue] of Object.entries(value)) {
        if (propValue !== null && propValue !== undefined) node.style.setProperty(prop, String(propValue));
      }
    } else if (key.startsWith('on') && typeof value === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (value === true) {
      node.setAttribute(key, '');
    } else {
      node.setAttribute(key, String(value));
    }
  }
  const list = Array.isArray(children) ? children : [children];
  for (const child of list) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

export function svgIcon(name, className = 'icon') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', className);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', '#i-' + name);
  svg.append(use);
  return svg;
}

export function safeImageUrl(value) {
  if (typeof value !== 'string' || !value) return '';
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || !IMAGE_HOSTS.has(url.hostname)) return '';
    return url.href;
  } catch {
    return '';
  }
}

export function image(src, alt, className, { lazy = true } = {}) {
  const url = safeImageUrl(src);
  const img = document.createElement('img');
  img.className = className || '';
  img.alt = typeof alt === 'string' ? alt.slice(0, LIMITS.nameLength) : '';
  img.loading = lazy ? 'lazy' : 'eager';
  img.decoding = 'async';
  img.referrerPolicy = 'no-referrer';
  if (url) img.src = url;
  else img.hidden = true;
  img.addEventListener('error', () => {
    img.hidden = true;
  });
  return img;
}

/** Маленький бейдж игры: иконка Steam или инициалы, если картинки нет. */
export function gameBadge(url, name, className = 'game-badge') {
  const box = el('span', {
    class: className,
    title: name || t('common.game'),
    'aria-hidden': 'true',
  });
  const safe = safeImageUrl(url);
  if (safe) {
    const img = el('img', {
      src: safe,
      alt: '',
      loading: 'lazy',
      decoding: 'async',
      referrerpolicy: 'no-referrer',
    });
    img.addEventListener('error', () => {
      img.remove();
      box.textContent = initials(name || t('common.game'), 1);
    });
    box.append(img);
  } else {
    box.textContent = initials(name || t('common.game'), 1);
  }
  return box;
}

export function initials(name, max = 2) {
  const parts = String(name || '?')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, max);
  return parts.map((part) => part[0]?.toUpperCase() || '').join('') || '?';
}

export function setPressed(node, pressed) {
  if (!node) return;
  node.setAttribute('aria-pressed', pressed ? 'true' : 'false');
  node.classList.toggle('is-active', Boolean(pressed));
}

export function show(node, visible = true) {
  if (node) node.hidden = !visible;
}

export function debounce(fn, delay = 150) {
  let timer = 0;
  return (...args) => {
    clearTimeout(timer);
    timer = window.setTimeout(() => fn(...args), delay);
  };
}
