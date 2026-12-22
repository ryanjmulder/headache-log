import { downloadFile, elementFrom, showToast } from '../dom.js';
import {
  backUpToDrive,
  backUpToDriveInBackground,
  connectDriveBackup,
  disconnectDriveBackup,
  driveBackupIsOffered,
  driveBackupState,
} from '../drive-backup.js';
import { durationOf, isOngoing, medicationSummary, painLevelLabel } from '../entry.js';
import { escapeHtml, formatDateAndTime, formatDuration, formatRelativeDayAndTime, toDateInputValue } from '../format.js';
import { askToAllowReminders, remindAboutOngoing, reminderPermission } from '../reminders.js';
import * as store from '../store.js';

const REMINDER_STATUS = {
  granted: '<p class="hint">Reminders are on. A notification stays on your phone until you mark the headache as gone.</p>',
  denied: '<p class="hint">Notifications are blocked for this app. You can allow them in your phone’s settings for this app.</p>',
  default: `<p class="hint">Get a notification that stays on your phone until you mark the headache as gone.</p>
    <button type="button" class="quiet" data-action="allow-reminders">Turn on reminders</button>`,
  unsupported: '',
};

function ongoingCard(entry) {
  const startedAt = new Date(entry.startedAt);
  return `<article class="ongoing">
    <p class="ongoing-title">Headache since ${escapeHtml(formatRelativeDayAndTime(startedAt))}</p>
    <p class="hint">${formatDuration(durationOf(entry))} so far</p>
    <a class="primary" href="#/end/${entry.id}">It’s gone</a>
    <a class="text-link" href="#/edit/${entry.id}">Add or change details</a>
  </article>`;
}

function historyItem(entry) {
  const length = isOngoing(entry) ? 'Still going' : `Lasted ${formatDuration(durationOf(entry))}`;
  const details = [length, painLevelLabel(entry), entry.locations.join(', '), medicationSummary(entry)].filter(Boolean);
  return `<li>
    <a class="history-item" href="#/edit/${entry.id}">
      <span class="history-date">${escapeHtml(formatDateAndTime(new Date(entry.startedAt)))}</span>
      <span class="history-details">${escapeHtml(details.join(' · '))}</span>
    </a>
  </li>`;
}

function history(entries) {
  if (entries.length === 0) {
    return '<p class="empty">Nothing logged yet. Tap the button above when a headache starts.</p>';
  }
  return `<ul class="history">${entries.map(historyItem).join('')}</ul>`;
}

function reminderSettings() {
  const status = REMINDER_STATUS[reminderPermission()];
  return status ? `<section><h2>Reminders</h2>${status}</section>` : '';
}

function driveBackupStatus(state) {
  return [
    `Every change is saved to Google Drive (${state.email}).`,
    state.lastBackupAt ? `Last saved ${formatRelativeDayAndTime(new Date(state.lastBackupAt))}.` : '',
    state.hasChangesToBackUp ? 'Your latest changes are not in Drive yet.' : '',
  ]
    .filter(Boolean)
    .join(' ');
}

function driveBackupSettings() {
  if (!driveBackupIsOffered()) return '';
  const state = driveBackupState();
  if (!state) {
    return `<p class="hint">Have every change saved to your Google Drive automatically.</p>
      <button type="button" class="quiet" data-action="connect-drive">Back up to Google Drive</button>`;
  }
  return `<p class="hint">${escapeHtml(driveBackupStatus(state))}</p>
    <div class="chips">
      ${state.hasChangesToBackUp ? '<button type="button" class="quiet" data-action="back-up-now">Back up now</button>' : ''}
      <button type="button" class="quiet" data-action="disconnect-drive">Stop backing up to Drive</button>
    </div>`;
}

async function connectDrive() {
  try {
    await connectDriveBackup();
    showToast('Connected. Every change is now saved to your Google Drive.');
  } catch {
    showToast('Could not connect to Google Drive. Please try again.');
  }
}

async function backUpNow() {
  try {
    await backUpToDrive();
    showToast('Saved to Google Drive.');
  } catch {
    showToast('Could not reach Google Drive. Please try again.');
  }
}

function disconnectDrive() {
  disconnectDriveBackup();
  showToast('Stopped. The backup file stays in your Drive.');
}

const DRIVE_ACTIONS = {
  'connect-drive': connectDrive,
  'back-up-now': backUpNow,
  'disconnect-drive': disconnectDrive,
};

function saveBackupFile() {
  const name = `headache-log-backup-${toDateInputValue(new Date())}.json`;
  downloadFile(new File([store.backupAsJson()], name, { type: 'application/json' }));
}

async function restoreFrom(file, redraw) {
  try {
    const restoredCount = store.restoreBackup(await file.text());
    showToast(`Restored ${restoredCount} ${restoredCount === 1 ? 'headache' : 'headaches'}.`);
    backUpToDriveInBackground();
    redraw();
  } catch {
    showToast('That file is not a Headache Log backup.');
  }
}

async function allowReminders(redraw) {
  const permission = await askToAllowReminders();
  if (permission === 'granted') store.allEntries().filter(isOngoing).forEach(remindAboutOngoing);
  redraw();
}

export function showHome(screen) {
  const redraw = () => showHome(screen);
  const entries = store.allEntries();
  const view = elementFrom(`
    <div class="home">
      <header class="app-header"><h1>Headache Log</h1></header>
      ${entries.filter(isOngoing).map(ongoingCard).join('')}
      <a class="primary huge" href="#/new">I have a headache</a>
      <a class="quiet wide" href="#/report">Send to my doctor</a>
      <section>
        <h2>History</h2>
        ${history(entries)}
      </section>
      ${reminderSettings()}
      <section>
        <h2>Backup</h2>
        ${driveBackupSettings()}
        <p class="hint">${
          driveBackupState()
            ? 'You can also save a backup file yourself.'
            : 'Your log is kept only on this phone. Save a backup file now and then so it cannot be lost.'
        }</p>
        <div class="chips">
          <button type="button" class="quiet" data-action="save-backup">Save a backup file</button>
          <label class="quiet file-picker">Restore from a backup
            <input type="file" accept="application/json,.json" data-restore>
          </label>
        </div>
      </section>
    </div>`);

  view.addEventListener('click', (event) => {
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (action === 'save-backup') saveBackupFile();
    if (action === 'allow-reminders') allowReminders(redraw);
    DRIVE_ACTIONS[action]?.();
  });

  view.addEventListener('change', (event) => {
    if (event.target.matches('[data-restore]') && event.target.files[0]) restoreFrom(event.target.files[0], redraw);
  });

  screen.replaceChildren(view);
}
