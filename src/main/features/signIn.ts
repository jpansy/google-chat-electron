import {BrowserWindow} from 'electron';
import log from 'electron-log';
import environment from '../../environment';
import {loadWithoutRejection} from '../loadUrl';

// Google sends signed-out users who have cookies from an earlier visit
// to this site instead of the sign-in page.
const MARKETING_HOST = 'workspace.google.com';

// True from opening the sign-in page until Google Chat loads or a new attempt starts.
// Prevents a loop for accounts that end up on the marketing site even after sign-in.
let signInOpened = false;

export const isGoogleChat = (url: string) => {
  const {hostname, pathname} = new URL(url);

  return hostname === 'chat.google.com' ||
    (hostname === 'mail.google.com' && /^\/chat(\/|$)/.test(pathname));
};

/**
 * Loads the Google Chat or the sign-out URL as a new attempt:
 * the sign-in page may be opened again if Google redirects to the marketing site.
 */
export const startAttempt = (window: BrowserWindow, url: string) => {
  signInOpened = false;
  loadWithoutRejection(window, url);
};

export default (window: BrowserWindow) => {
  // Only redirects are caught. A link to the marketing site that the user clicks still works.
  window.webContents.on('will-redirect', (details) => {
    if (!details.isMainFrame || signInOpened || new URL(details.url).hostname !== MARKETING_HOST) {
      return;
    }

    details.preventDefault();
    signInOpened = true;
    log.info('[sign-in] redirected to the marketing site, opening the sign-in page');
    // Load the sign-in page after the cancelled navigation has finished.
    setImmediate(() => loadWithoutRejection(window, environment.signInUrl));
  });

  window.webContents.on('did-navigate', (_event, url, httpResponseCode) => {
    if (httpResponseCode > 0 && isGoogleChat(url)) {
      signInOpened = false;
    }
  });
};
