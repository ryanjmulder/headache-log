import { driveBackupIsOffered, noteChangesToBackUp, onDriveBackupStateChanged } from './drive-backup.js';
import { loadGoogleSignIn } from './google-auth.js';
import { askBrowserToKeepData, onLogChanged } from './store.js';
import { showEntryForm } from './views/entry-form.js';
import { showHome } from './views/home.js';
import { showReport } from './views/report.js';

const ROUTES = {
  new: (screen) => showEntryForm(screen, 'new'),
  end: (screen, id) => showEntryForm(screen, 'followUp', id),
  edit: (screen, id) => showEntryForm(screen, 'edit', id),
  report: showReport,
};

function currentRoute() {
  const [, name, id] = location.hash.split('/');
  return { show: ROUTES[name] ?? showHome, id };
}

function drawCurrentRoute() {
  const { show, id } = currentRoute();
  show(document.getElementById('screen'), id);
}

function showCurrentRoute() {
  drawCurrentRoute();
  window.scrollTo(0, 0);
}

function redrawHomeIfShowing() {
  if (currentRoute().show === showHome) drawCurrentRoute();
}

function setUpDriveBackup() {
  onLogChanged(noteChangesToBackUp);
  onDriveBackupStateChanged(redrawHomeIfShowing);
  loadGoogleSignIn().catch(() => {});
}

function followRoutesSentByServiceWorker() {
  navigator.serviceWorker.addEventListener('message', (event) => {
    if (event.data?.route) location.hash = event.data.route;
  });
}

window.addEventListener('hashchange', showCurrentRoute);
showCurrentRoute();
askBrowserToKeepData();
if (driveBackupIsOffered()) setUpDriveBackup();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js');
  followRoutesSentByServiceWorker();
}
