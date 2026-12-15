import {app, BrowserWindow, ipcMain, net, Notification, Session} from 'electron';
import log from 'electron-log';
import environment from '../../environment';
import {decideIcon} from './badgeIcon';
import {isGoogleChat} from './signIn';

// How long Google Chat has to be disconnected before the first check, and the time between checks
const FIRST_CHECK_DELAY = 1000 * 30;
const REPEAT_INTERVAL = 1000 * 60;

// Time between checks while the user is not looking at Google Chat
const BACKGROUND_INTERVAL = 1000 * 60 * 5;

const CHECK_TIMEOUT = 1000 * 15;

// How long the sign-in page has to stay open before it counts: Google may only pass through it
const SIGN_IN_PAGE_DELAY = 1000 * 5;

// Where Google sends users who are not signed in: the sign-in page or its marketing site
const SIGNED_OUT_HOSTS = ['accounts.google.com', 'workspace.google.com'];

type SessionState = 'signed in' | 'signed out' | 'unclear';

const decideState = (url: URL, statusCode: number): SessionState => {
  if (statusCode < 200 || statusCode > 299) {
    return 'unclear';
  }

  if (SIGNED_OUT_HOSTS.includes(url.hostname)) {
    return 'signed out';
  }

  // Signed-in users end up on either host
  return isGoogleChat(url.href) ? 'signed in' : 'unclear';
};

/**
 * Finds out in the background whether the user is still signed in, by requesting
 * Google Chat with the cookies of the given session. Only the final page counts:
 * signed-in users may pass through accounts.google.com on the way.
 */
const checkSession = (session: Session): Promise<SessionState> => {
  return new Promise((resolve) => {
    // net.fetch() is no option: the url of its response is incorrect after redirects
    const request = net.request({url: environment.appUrl, session, useSessionCookies: true, cache: 'no-store'});
    // Ask like a page load does. Otherwise Google's sign-in service answers with status 401,
    // which says nothing about whether the user is signed in.
    request.setHeader('Sec-Fetch-Mode', 'navigate');
    request.setHeader('Sec-Fetch-Dest', 'document');

    let finalUrl = new URL(environment.appUrl);
    let isDone = false;

    const finish = (state: SessionState, detail: string) => {
      if (isDone) {
        return;
      }

      isDone = true;
      clearTimeout(timeout);
      // Log the host only: sign-in URLs can contain account details
      log.info(`[session] ${state} (${finalUrl.hostname}, ${detail})`);
      resolve(state);
      request.abort();
    };

    const timeout = setTimeout(() => finish('unclear', 'timeout'), CHECK_TIMEOUT);

    request.on('redirect', (_statusCode, _method, redirectUrl) => {
      finalUrl = new URL(redirectUrl, finalUrl);
    });
    request.on('response', (response) => {
      // Aborting the request also ends the response, which must not raise an unhandled error
      response.on('error', () => {});
      finish(decideState(finalUrl, response.statusCode), `status ${response.statusCode}`);
    });
    request.on('error', (error) => finish('unclear', error.message));
    request.end();
  });
};

// Google Chat shows a gray icon while it has no connection to its server
const isDisconnectedIcon = (href: string) => /chat_2026_logo_favicon_gray/.test(href);

// Keep a reference, otherwise the click handler can be garbage collected
let notification: Notification | null = null;

const showSignedOutNotification = (window: BrowserWindow) => {
  notification = new Notification({
    title: 'Google Chat',
    body: `You've been signed out. Sign in to receive messages again.`,
  });

  notification.on('click', () => window.show());
  notification.on('close', () => {
    notification = null;
  });

  notification.show();
};

/**
 * When Google ends the session while Google Chat is open, one of these things happens:
 * - The page loses its connection but stays open. Check, reload to the sign-in page
 *   and tell the user.
 * - Google Chat goes to the sign-in page by itself. Tell the user if they are not looking.
 * - Nothing, as long as the window is in the background. Check regularly and continue
 *   as in the first case.
 */
export default (window: BrowserWindow) => {
  let timer: NodeJS.Timeout | undefined;
  // Changes whenever the disconnected phase ends, so a check that is still running can tell
  let phase = 0;
  let isDisconnected = false;
  // Only one automatic reload until Google Chat has been connected again
  let hasReloaded = false;
  // Only one notification until Google Chat has been connected again
  let hasNotified = false;
  // Whether the last page from the web was Google Chat
  let wasGoogleChat = false;
  let signInPageTimer: NodeJS.Timeout | undefined;

  const notifyOnce = () => {
    if (!hasNotified) {
      hasNotified = true;
      showSignedOutNotification(window);
      // For users who have turned off notifications. Cleared by the next normal icon (badgeIcon.ts)
      app.setBadgeCount();
    }
  };

  const isUserLooking = () => window.isVisible() && !window.isMinimized() && window.isFocused();

  // False on the offline page, which does not change wasGoogleChat
  const isGoogleChatOpen = () => wasGoogleChat && isGoogleChat(window.webContents.getURL());

  const endPhase = () => {
    clearTimeout(timer);
    isDisconnected = false;
    phase++;
  };

  const reloadOnce = () => {
    if (hasReloaded) {
      return;
    }

    hasReloaded = true;
    endPhase();
    log.info('[session] expired, reloading the page');
    window.webContents.reload();
    notifyOnce();
  };

  const runCheck = async () => {
    const currentPhase = phase;
    timer = setTimeout(runCheck, REPEAT_INTERVAL);

    const state = await checkSession(window.webContents.session);

    if (state === 'signed out' && currentPhase === phase) {
      reloadOnce();
    }
  };

  const runBackgroundCheck = async () => {
    // While disconnected, runCheck() already checks more often
    if (isUserLooking() || !isGoogleChatOpen() || isDisconnected) {
      return;
    }

    const state = await checkSession(window.webContents.session);

    // The user may have come back or signed in again in the meantime
    if (state === 'signed out' && !isUserLooking() && isGoogleChatOpen()) {
      reloadOnce();
    }
  };

  const onSignInPage = () => {
    // Users who are looking see the sign-in page, or opened it themselves, for example with Sign Out
    if (isUserLooking()) {
      return;
    }

    log.info('[session] Google Chat went to the sign-in page');
    notifyOnce();
  };

  setInterval(runBackgroundCheck, BACKGROUND_INTERVAL);

  ipcMain.on('faviconChanged', (event, href) => {
    // Windows opened from the main window run the same preload script
    if (event.sender !== window.webContents) {
      return;
    }

    if (isDisconnectedIcon(String(href))) {
      if (!isDisconnected) {
        isDisconnected = true;
        timer = setTimeout(runCheck, FIRST_CHECK_DELAY);
      }
      return;
    }

    endPhase();

    if (decideIcon(String(href)) !== 'offline') {
      hasReloaded = false;
      hasNotified = false;
    }
  });

  // The new page reports its own icon. The offline page has none, so no check runs there.
  window.webContents.on('did-navigate', endPhase);

  window.webContents.on('did-navigate', (_event, url, httpResponseCode) => {
    const isFromWeb = httpResponseCode > 0;

    if (isFromWeb && SIGNED_OUT_HOSTS.includes(new URL(url).hostname)) {
      // Further pages of the sign-in neither start nor restart the timer
      if (wasGoogleChat) {
        signInPageTimer = setTimeout(onSignInPage, SIGN_IN_PAGE_DELAY);
      }
      wasGoogleChat = false;
      return;
    }

    clearTimeout(signInPageTimer);

    // The offline page comes in between and does not change where the user was
    if (isFromWeb) {
      wasGoogleChat = isGoogleChat(url);
    }
  });
};
