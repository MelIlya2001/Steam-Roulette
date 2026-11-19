const DATE_FORMAT = new Intl.DateTimeFormat('ru-RU', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

const TIME_FORMAT = new Intl.DateTimeFormat('ru-RU', {
  day: '2-digit',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

export function formatDate(timestamp) {
  if (!timestamp) return '—';
  try {
    return DATE_FORMAT.format(new Date(timestamp));
  } catch {
    return '—';
  }
}

export function formatDateTime(timestamp) {
  if (!timestamp) return '—';
  try {
    return TIME_FORMAT.format(new Date(timestamp));
  } catch {
    return '—';
  }
}

export function formatPlaytime(minutes) {
  const value = Number(minutes) || 0;
  if (value < 60) return `${value} мин`;
  const hours = value / 60;
  if (hours < 10) return `${hours.toFixed(1).replace('.', ',')} ч`;
  return `${Math.round(hours)} ч`;
}

export function formatPercent(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  if (n > 0 && n < 1) return '<1%';
  if (n > 0 && n < 10) return n.toFixed(1).replace('.', ',') + '%';
  return Math.round(n) + '%';
}

export function plural(n, one, few, many) {
  const value = Math.abs(Number(n)) || 0;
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
  if (diff < 60_000) return 'только что';
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 60) return `${minutes} ${plural(minutes, 'минуту', 'минуты', 'минут')} назад`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} ${plural(hours, 'час', 'часа', 'часов')} назад`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} ${plural(days, 'день', 'дня', 'дней')} назад`;
  return formatDate(timestamp);
}

export function truncate(value, max = 120) {
  const text = String(value || '');
  return text.length > max ? text.slice(0, max - 1) + '…' : text;
}
