import { getLocale, t } from './i18n.js';

let dateFormat = null;
let timeFormat = null;
let numberFormat = null;

function dateFormatter() {
  if (!dateFormat) {
    dateFormat = new Intl.DateTimeFormat(getLocale(), {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }
  return dateFormat;
}

function timeFormatter() {
  if (!timeFormat) {
    timeFormat = new Intl.DateTimeFormat(getLocale(), {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return timeFormat;
}

function decimalFormatter() {
  if (!numberFormat) {
    numberFormat = new Intl.NumberFormat(getLocale(), { maximumFractionDigits: 1 });
  }
  return numberFormat;
}

export function formatDate(timestamp) {
  if (!timestamp) return '—';
  try {
    return dateFormatter().format(new Date(timestamp));
  } catch {
    return '—';
  }
}

export function formatDateTime(timestamp) {
  if (!timestamp) return '—';
  try {
    return timeFormatter().format(new Date(timestamp));
  } catch {
    return '—';
  }
}

export function formatPlaytime(minutes) {
  const value = Number(minutes) || 0;
  if (value < 60) return `${value} ${t('unit.min')}`;
  const hours = value / 60;
  if (hours < 10) return `${decimalFormatter().format(hours)} ${t('unit.hour')}`;
  return `${Math.round(hours)} ${t('unit.hour')}`;
}

export function formatPercent(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  if (n > 0 && n < 1) return '<1%';
  if (n > 0 && n < 10) return decimalFormatter().format(n) + '%';
  return Math.round(n) + '%';
}

export function plural(n, one, few, many) {
  const value = Math.abs(Number(n)) || 0;
  if (many === undefined) return value === 1 ? one : few;
  const mod10 = value % 10;
  const mod100 = value % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

export function formatCount(n, one, few, many) {
  return `${n} ${plural(n, one, few, many)}`;
}

export function formatDuration(ms) {
  const total = Math.max(0, Math.round(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (v) => String(v).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

export function timeAgo(timestamp) {
  if (!timestamp) return '—';
  const diff = Date.now() - timestamp;
  if (diff < 60_000) return t('time.justNow');
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 60) return t('time.minutesAgo', { n: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t('time.hoursAgo', { n: hours });
  const days = Math.floor(hours / 24);
  if (days < 7) return t('time.daysAgo', { n: days });
  return formatDate(timestamp);
}

export function truncate(value, max = 120) {
  const text = String(value || '');
  return text.length > max ? text.slice(0, max - 1) + '…' : text;
}
