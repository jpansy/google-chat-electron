import {BrowserWindow} from 'electron';
import log from 'electron-log';

// loadURL() rejects when a load fails or is cancelled. Both cases are handled by
// listeners (features/inOnline.ts, features/signIn.ts), so they must not become
// an unhandled rejection.
export const loadWithoutRejection = (window: BrowserWindow, url: string) => {
  window.loadURL(url).catch((error) => {
    log.debug('[load] load failed', url, error?.code ?? error);
  });
};
