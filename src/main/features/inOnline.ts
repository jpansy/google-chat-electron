import {app, BrowserWindow, ipcMain, nativeImage, net, Notification} from 'electron';
import path from 'path';
import {pathToFileURL} from 'url';
import log from 'electron-log';
import environment from '../../environment';

// Chromium net errors that mean the page could not be reached (see net_error_list.h).
// ERR_ABORTED (-3) is left out on purpose: redirects and cancelled navigations cause it.
const NETWORK_ERRORS = new Map<number, string>([
  [-7, 'ERR_TIMED_OUT'],
  [-21, 'ERR_NETWORK_CHANGED'],
  [-100, 'ERR_CONNECTION_CLOSED'],
  [-101, 'ERR_CONNECTION_RESET'],
  [-102, 'ERR_CONNECTION_REFUSED'],
  [-105, 'ERR_NAME_NOT_RESOLVED'],
  [-106, 'ERR_INTERNET_DISCONNECTED'],
  [-109, 'ERR_ADDRESS_UNREACHABLE'],
  [-118, 'ERR_CONNECTION_TIMED_OUT'],
  [-130, 'ERR_PROXY_CONNECTION_FAILED'],
  [-137, 'ERR_NAME_RESOLUTION_FAILED'],
]);

// True from showing the offline page until Google Chat loads again.
// Keeps the notification to one per offline period.
let isOffline = false;

const isLocalPage = (url: string) => url.startsWith('file:');

// loadURL() rejects when the load fails. That failure is handled by the
// did-fail-load listener below, so it must not become an unhandled rejection.
export const loadWithoutRejection = (window: BrowserWindow, url: string) => {
  window.loadURL(url).catch((error) => {
    log.debug('[offline] load failed', url, error?.code ?? error);
  });
};

const showOfflinePage = (window: BrowserWindow) => {
  const offlinePageUrl = pathToFileURL(path.join(app.getAppPath(), 'src/offline/index.html')).href;
  loadWithoutRejection(window, offlinePageUrl);

  if (!isOffline) {
    isOffline = true;
    showOfflineNotification(window);
  }
};

export default (window: BrowserWindow) => {
  window.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    if (!isMainFrame || isLocalPage(validatedURL) || !NETWORK_ERRORS.has(errorCode)) {
      return;
    }

    log.info(`[offline] ${NETWORK_ERRORS.get(errorCode)} (${errorDescription}) while loading ${validatedURL}`);
    // Load the offline page after the failed navigation has finished.
    setImmediate(() => showOfflinePage(window));
  });

  // A page from the web has loaded. did-finish-load is no use here:
  // it also fires for Chromium's error page after a failed load.
  window.webContents.on('did-navigate', (_event, url, httpResponseCode) => {
    if (!isLocalPage(url) && httpResponseCode > 0) {
      isOffline = false;
    }
  });

  // Retry from the offline page: load Google Chat if there is a connection.
  // If that load fails as well, did-fail-load shows the offline page again.
  ipcMain.on('checkIfOnline', (event) => {
    if (!net.isOnline()) {
      event.reply('onlineStatus', false);
      return;
    }

    loadWithoutRejection(window, environment.appUrl);
  });
};

const showOfflineNotification = (window: BrowserWindow) => {
  const notification = new Notification({
    title: 'Google Chat',
    body: `You are offline.\nCheck your internet connection.`,
    silent: true,
    timeoutType: 'default',
    icon: nativeImage.createFromPath(path.join(app.getAppPath(), 'resources/icons/normal/256.png'))
  });

  notification.on('click', () => {
    window.show();
    notification.close();
  });

  notification.show();
};
