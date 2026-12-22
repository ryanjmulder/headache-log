import { GOOGLE_CLIENT_ID } from './config.js';

const SIGN_IN_SCRIPT_URL = 'https://accounts.google.com/gsi/client';
const DRIVE_FILE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const EXPIRY_MARGIN_MS = 60_000;
const ASK_ONLY_THE_FIRST_TIME = '';
const LET_HER_CHOOSE_THE_ACCOUNT = 'select_account';

let signInScript = null;
let token = null;

export class SignInError extends Error {}

export function loadGoogleSignIn() {
  signInScript ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SIGN_IN_SCRIPT_URL;
    script.onload = resolve;
    script.onerror = () => {
      signInScript = null;
      script.remove();
      reject(new SignInError('Google sign-in could not be loaded'));
    };
    document.head.append(script);
  });
  return signInScript;
}

function tokenIsStillValid() {
  return token !== null && Date.now() < token.expiresAt - EXPIRY_MARGIN_MS;
}

function requestToken(accountEmail) {
  return new Promise((resolve, reject) => {
    const client = google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: DRIVE_FILE_SCOPE,
      prompt: accountEmail ? ASK_ONLY_THE_FIRST_TIME : LET_HER_CHOOSE_THE_ACCOUNT,
      login_hint: accountEmail ?? undefined,
      callback: (response) => {
        const granted = !response.error && google.accounts.oauth2.hasGrantedAllScopes(response, DRIVE_FILE_SCOPE);
        if (!granted) {
          reject(new SignInError(response.error ?? 'Drive access was not granted'));
          return;
        }
        resolve({ value: response.access_token, expiresAt: Date.now() + response.expires_in * 1000 });
      },
      error_callback: (error) => reject(new SignInError(error.type)),
    });
    client.requestAccessToken();
  });
}

export async function accessToken(accountEmail) {
  if (tokenIsStillValid()) return token.value;
  await loadGoogleSignIn();
  token = await requestToken(accountEmail);
  return token.value;
}

export function forgetToken() {
  token = null;
}
