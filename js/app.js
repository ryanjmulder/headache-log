import { askBrowserToKeepData } from './store.js';
import { showEntryForm } from './views/entry-form.js';
import { showHome } from './views/home.js';
import { showReport } from './views/report.js';

const ROUTES = {
  new: (screen) => showEntryForm(screen, 'new'),
  end: (screen, id) => showEntryForm(screen, 'followUp', id),
  edit: (screen, id) => showEntryForm(screen, 'edit', id),
  report: showReport,
};

function showCurrentRoute() {
  const [, name, id] = location.hash.split('/');
  const show = ROUTES[name] ?? showHome;
  show(document.getElementById('screen'), id);
  window.scrollTo(0, 0);
}

function followRoutesSentByServiceWorker() {
  navigator.serviceWorker.addEventListener('message', (event) => {
    if (event.data?.route) location.hash = event.data.route;
  });
}

window.addEventListener('hashchange', showCurrentRoute);
showCurrentRoute();
askBrowserToKeepData();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js');
  followRoutesSentByServiceWorker();
}
