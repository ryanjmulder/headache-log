const API_URL = 'https://www.googleapis.com/drive/v3';
const UPLOAD_URL = 'https://www.googleapis.com/upload/drive/v3';
const BACKUP_FILE_NAME = 'Headache Log backup.json';
const JSON_TYPE = 'application/json';

export class DriveError extends Error {
  constructor(status) {
    super(`Google Drive answered ${status}`);
    this.status = status;
  }

  get tokenWasRejected() {
    return this.status === 401;
  }
}

export class BackupFileMissing extends Error {}

async function driveRequest(token, url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { ...options.headers, Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new DriveError(response.status);
  return response;
}

export async function accountEmail(token) {
  const response = await driveRequest(token, `${API_URL}/about?fields=user(emailAddress)`);
  return (await response.json()).user.emailAddress;
}

export async function findBackupFileId(token) {
  const search = new URLSearchParams({
    q: `name = '${BACKUP_FILE_NAME}' and trashed = false`,
    orderBy: 'modifiedTime desc',
    pageSize: '1',
    fields: 'files(id)',
  });
  const response = await driveRequest(token, `${API_URL}/files?${search}`);
  return (await response.json()).files[0]?.id ?? null;
}

export async function createBackupFile(token) {
  const response = await driveRequest(token, `${API_URL}/files?fields=id`, {
    method: 'POST',
    headers: { 'Content-Type': JSON_TYPE },
    body: JSON.stringify({ name: BACKUP_FILE_NAME, mimeType: JSON_TYPE }),
  });
  return (await response.json()).id;
}

export async function readBackupFile(token, fileId) {
  const response = await driveRequest(token, `${API_URL}/files/${fileId}?alt=media`);
  return response.text();
}

export async function writeBackupFile(token, fileId, json) {
  const response = await driveRequest(token, `${UPLOAD_URL}/files/${fileId}?uploadType=media&fields=trashed`, {
    method: 'PATCH',
    headers: { 'Content-Type': JSON_TYPE },
    body: json,
  }).catch((error) => {
    throw error.status === 404 ? new BackupFileMissing() : error;
  });
  if ((await response.json()).trashed) throw new BackupFileMissing();
}
