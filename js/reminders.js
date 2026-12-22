import { formatDateAndTime } from './format.js';

export function reminderPermission() {
  const supported = 'Notification' in window && 'serviceWorker' in navigator;
  return supported ? Notification.permission : 'unsupported';
}

export function askToAllowReminders() {
  return Notification.requestPermission();
}

export async function remindAboutOngoing(entry) {
  if (reminderPermission() !== 'granted') return;
  const registration = await navigator.serviceWorker.getRegistration();
  await registration?.showNotification('Is your headache gone?', {
    body: `It started ${formatDateAndTime(new Date(entry.startedAt))}. Tap here when it is over.`,
    tag: entry.id,
    requireInteraction: true,
    icon: 'icons/icon-192.png',
    badge: 'icons/badge-96.png',
    data: { route: `#/end/${entry.id}` },
  });
}

export async function clearReminder(entryId) {
  if (reminderPermission() === 'unsupported') return;
  const registration = await navigator.serviceWorker.getRegistration();
  const shown = (await registration?.getNotifications({ tag: entryId })) ?? [];
  shown.forEach((notification) => notification.close());
}
