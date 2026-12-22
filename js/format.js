const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

const HTML_ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const dateFormat = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});
const shortDateFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => HTML_ENTITIES[character]);
}

function shiftedToLocalClock(date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * MINUTE_MS).toISOString();
}

export function toDateTimeInputValue(date) {
  return shiftedToLocalClock(date).slice(0, 16);
}

export function toDateInputValue(date) {
  return shiftedToLocalClock(date).slice(0, 10);
}

export function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function daysBefore(date, days) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - days);
}

export function isSameDay(first, second) {
  return startOfDay(first).getTime() === startOfDay(second).getTime();
}

export function formatTime(date) {
  return timeFormat.format(date);
}

export function formatDate(date) {
  return dateFormat.format(date);
}

export function formatDateAndTime(date) {
  return `${shortDateFormat.format(date)} at ${formatTime(date)}`;
}

export function formatRelativeDayAndTime(date, now = new Date()) {
  if (isSameDay(date, now)) return `today at ${formatTime(date)}`;
  if (isSameDay(date, daysBefore(now, 1))) return `yesterday at ${formatTime(date)}`;
  return formatDateAndTime(date);
}

export function formatDuration(milliseconds) {
  const totalMinutes = Math.max(0, Math.round(milliseconds / MINUTE_MS));
  const days = Math.floor(totalMinutes / (24 * 60));
  const hours = Math.floor(totalMinutes / 60) % 24;
  const minutes = totalMinutes % 60;
  if (days > 0) return hours > 0 ? `${days} d ${hours} h` : `${days} d`;
  if (hours > 0) return minutes > 0 ? `${hours} h ${minutes} min` : `${hours} h`;
  return `${minutes} min`;
}

export function cycleDayOn(periodStartValue, date) {
  const periodStart = new Date(`${periodStartValue}T00:00`);
  return Math.round((startOfDay(date) - periodStart) / DAY_MS) + 1;
}
