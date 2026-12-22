import { BUILT_IN_OPTIONS, OPTION_GROUPS } from './options.js';

const STORAGE_KEY = 'headache-log.v1';

function emptyLog() {
  return {
    entries: [],
    settings: {
      periodStart: null,
      customOptions: Object.fromEntries(OPTION_GROUPS.map((group) => [group, []])),
    },
  };
}

function withDefaults(saved) {
  const defaults = emptyLog();
  return {
    entries: saved.entries ?? [],
    settings: {
      ...defaults.settings,
      ...saved.settings,
      customOptions: { ...defaults.settings.customOptions, ...saved.settings?.customOptions },
    },
  };
}

function readLog() {
  const saved = localStorage.getItem(STORAGE_KEY);
  return saved ? withDefaults(JSON.parse(saved)) : emptyLog();
}

function writeLog(log) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(log));
}

const changeListeners = [];

export function onLogChanged(listener) {
  changeListeners.push(listener);
}

function changeLog(change) {
  const log = readLog();
  change(log);
  writeLog(log);
  changeListeners.forEach((listener) => listener());
}

const newestFirst = (first, second) => second.startedAt.localeCompare(first.startedAt);

export function allEntries() {
  return readLog().entries.sort(newestFirst);
}

export function findEntry(id) {
  return readLog().entries.find((entry) => entry.id === id);
}

export function saveEntry(entry) {
  changeLog((log) => {
    log.entries = [...log.entries.filter((saved) => saved.id !== entry.id), entry];
  });
}

export function deleteEntry(id) {
  changeLog((log) => {
    log.entries = log.entries.filter((entry) => entry.id !== id);
  });
}

export function periodStart() {
  return readLog().settings.periodStart;
}

export function rememberPeriodStart(dateValue) {
  changeLog((log) => {
    log.settings.periodStart = dateValue;
  });
}

export function optionsFor(group) {
  return [...BUILT_IN_OPTIONS[group], ...readLog().settings.customOptions[group]];
}

export function rememberCustomOption(group, label) {
  if (optionsFor(group).includes(label)) return;
  changeLog((log) => {
    log.settings.customOptions[group].push(label);
  });
}

export function backupAsJson() {
  return JSON.stringify(readLog(), null, 2);
}

export function restoreBackup(json) {
  const parsed = JSON.parse(json);
  if (!Array.isArray(parsed?.entries) || parsed.entries.some((entry) => !entry.id || !entry.startedAt)) {
    throw new Error('Not a Headache Log backup');
  }
  const backup = withDefaults(parsed);
  changeLog((log) => {
    const restoredIds = new Set(backup.entries.map((entry) => entry.id));
    log.entries = [...log.entries.filter((entry) => !restoredIds.has(entry.id)), ...backup.entries];
    log.settings.periodStart ??= backup.settings.periodStart;
    for (const group of OPTION_GROUPS) {
      const merged = new Set([...log.settings.customOptions[group], ...backup.settings.customOptions[group]]);
      log.settings.customOptions[group] = [...merged];
    }
  });
  return backup.entries.length;
}

export function askBrowserToKeepData() {
  return navigator.storage?.persist?.();
}
