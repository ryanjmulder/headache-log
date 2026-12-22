import { GOOGLE_CLIENT_ID } from './config.js';
import * as drive from './drive.js';
import { accessToken, forgetToken } from './google-auth.js';
import * as store from './store.js';

const STATE_KEY = 'headache-log.drive.v1';
const STATE_CHANGED = 'drivebackupstatechange';

let latestBackup = Promise.resolve();

export function driveBackupIsOffered() {
  return Boolean(GOOGLE_CLIENT_ID);
}

export function driveBackupState() {
  return JSON.parse(localStorage.getItem(STATE_KEY));
}

export function onDriveBackupStateChanged(listener) {
  window.addEventListener(STATE_CHANGED, listener);
}

function saveState(state) {
  if (state) localStorage.setItem(STATE_KEY, JSON.stringify(state));
  else localStorage.removeItem(STATE_KEY);
  window.dispatchEvent(new Event(STATE_CHANGED));
}

function updateState(changes) {
  saveState({ ...driveBackupState(), ...changes });
}

export function noteChangesToBackUp() {
  if (driveBackupState()) updateState({ hasChangesToBackUp: true });
}

async function upload(token, fileId) {
  const json = store.backupAsJson();
  await drive.writeBackupFile(token, fileId, json);
  updateState({
    fileId,
    lastBackupAt: new Date().toISOString(),
    hasChangesToBackUp: store.backupAsJson() !== json,
  });
}

async function uploadReplacingMissingFile(token) {
  try {
    await upload(token, driveBackupState().fileId);
  } catch (error) {
    if (!(error instanceof drive.BackupFileMissing)) throw error;
    await upload(token, await drive.createBackupFile(token));
  }
}

async function backUpChanges() {
  const state = driveBackupState();
  if (!state?.hasChangesToBackUp) return;
  try {
    await uploadReplacingMissingFile(await accessToken(state.email));
  } catch (error) {
    if (error.tokenWasRejected) forgetToken();
    throw error;
  }
}

export function backUpToDrive() {
  latestBackup = latestBackup.catch(() => {}).then(backUpChanges);
  return latestBackup;
}

export function backUpToDriveInBackground() {
  backUpToDrive().catch(() => {});
}

async function mergeInWhatDriveAlreadyHas(token, fileId) {
  const json = await drive.readBackupFile(token, fileId);
  if (json) store.restoreBackup(json);
}

export async function connectDriveBackup() {
  const token = await accessToken(null);
  const email = await drive.accountEmail(token);
  const existingFileId = await drive.findBackupFileId(token);
  if (existingFileId) await mergeInWhatDriveAlreadyHas(token, existingFileId);
  const fileId = existingFileId ?? (await drive.createBackupFile(token));
  saveState({ email, fileId, lastBackupAt: null, hasChangesToBackUp: true });
  await upload(token, fileId);
}

export function disconnectDriveBackup() {
  forgetToken();
  saveState(null);
}
