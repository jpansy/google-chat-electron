import {BrowserWindow, shell} from 'electron';
import log from 'electron-log';
import {findSelectionFrame} from './selectionFrame';

/**
 * Things integration (macOS only).
 *
 * Opens the Things Quick Entry window, pre-filled with the text that is
 * currently selected in Google Chat and a backlink to the message:
 *
 * - title: "Chat: <space> / <sender> - <text>" in spaces,
 *          "Chat: <sender> - <text>" in direct messages,
 *          cut after 70 characters
 * - notes: the full selected text, followed by the backlink
 *
 * Things' own "Quick Entry with Autofill" helper only supports a few apps
 * (Mail, Safari, Finder). We therefore use the official Things URL scheme
 * (things:///add with show-quick-entry=true), which opens the same Quick Entry
 * window with the given values.
 * See https://culturedcode.com/things/support/articles/2803573/
 */

const TITLE_MAX_LENGTH = 70;
const TITLE_ELLIPSIS = '...';
// Things truncates notes at 10,000 characters.
const NOTES_MAX_LENGTH = 10000;

export const isThingsSupported = process.platform === 'darwin';

type MessageIds = {
  groupId: string | null,   // "space/<id>" or "dm/<id>"
  topicId: string | null,   // thread id
  messageId: string | null,
};

type MessageContext = {
  groupName: string | null,  // name of the space; not used for direct messages
  senderName: string | null,
};

type FrameSelection = MessageIds & MessageContext & {
  text: string,
};

export type QuickEntryData = {
  title: string,
  notes: string,
};

/**
 * Runs inside a page frame (serialized via toString), so it must be
 * self-contained and must not reference anything from this module.
 *
 * Google Chat does not offer an API for message permalinks, so the ids are
 * read from data attributes on the message's ancestors (checked against
 * chat.google.com in December 2026):
 *
 *   [data-group-id="space/AAAA"][aria-label="Space name"]   space or DM ("dm/BBBB");
 *                                                          the sidebar entry has the name in a <bdi>
 *     [data-topic-id="TTTT"]                                 thread
 *       [data-message-multiplat-item-id][data-id="MMMM"]     message
 *         [data-message-id][data-name="Sender name"]         sender
 *
 * These selectors depend on Google's markup and may need adjusting when it changes.
 */
function readSelectionInFrame(): FrameSelection {
  const selection = window.getSelection();
  const text = selection ? selection.toString() : '';
  let groupId: string | null = null;
  let topicId: string | null = null;
  let messageId: string | null = null;
  let groupName: string | null = null;
  let senderName: string | null = null;

  if (selection && selection.rangeCount > 0) {
    const node = selection.getRangeAt(0).commonAncestorContainer;
    const element = node.nodeType === Node.ELEMENT_NODE ? node as Element : node.parentElement;

    if (element) {
      groupId = element.closest('[data-group-id]')?.getAttribute('data-group-id') || null;
      topicId = element.closest('[data-topic-id]')?.getAttribute('data-topic-id') || null;
      // Messages in the Home feed have no labelled ancestor: look the space up by its id
      // (open conversation container, then the sidebar entry).
      const byId = groupId ? `[data-group-id="${CSS.escape(groupId)}"]` : null;
      groupName = element.closest('[data-group-id][aria-label]')?.getAttribute('aria-label')
        || (byId && document.querySelector(`${byId}[aria-label]`)?.getAttribute('aria-label'))
        || (byId && document.querySelector(`${byId} bdi`)?.textContent?.trim())
        || null;

      // When the selection spans several messages this finds none: the link then
      // points to the thread and the title has no sender.
      const message = element.closest('[data-message-multiplat-item-id]');
      messageId = message?.getAttribute('data-id') || null;
      senderName = message?.querySelector('[data-message-id][data-name]')?.getAttribute('data-name') || null;
    }
  }

  return {text, groupId, topicId, messageId, groupName, senderName};
}

const readSelection = async (window: BrowserWindow): Promise<FrameSelection | null> => {
  const frame = await findSelectionFrame(window);

  return frame ? await frame.executeJavaScript(`(${readSelectionInFrame.toString()})()`) as FrameSelection : null;
};

// "space/AAAA" -> {kind: 'room', id: 'AAAA'}, "dm/BBBB" -> {kind: 'dm', id: 'BBBB'}
const parseGroup = (groupId: string | null): { kind: 'room' | 'dm', id: string } | null => {
  const match = groupId?.match(/^(space|dm)\/([^/]+)$/);
  if (!match) {
    return null;
  }

  return {kind: match[1] === 'dm' ? 'dm' : 'room', id: match[2]};
};

export const buildBacklink = (currentUrl: string, ids: MessageIds | null): string => {
  const group = parseGroup(ids?.groupId ?? null);

  if (!group || !ids?.topicId) {
    // Best effort: link to whatever is open in the window.
    return currentUrl;
  }

  // Same format as Google Chat's "Copy link" action.
  const parts = [group.kind, group.id, ids.topicId];
  if (ids.messageId) {
    parts.push(ids.messageId);
  }

  return `https://chat.google.com/${parts.map(encodeURIComponent).join('/')}`;
};

const singleLine = (value: string) => value.replace(/\s+/g, ' ').trim();

/**
 * "Chat: Space / Sender - Text" for spaces, "Chat: Sender - Text" for direct messages.
 * Unknown parts are left out. Titles longer than 70 characters are cut and end in "...".
 */
export const buildTitle = (text: string, ids: Pick<MessageIds, 'groupId'> | null, context: MessageContext | null): string => {
  const isSpace = ids?.groupId?.startsWith('space/') ?? false;
  const origin = [isSpace ? context?.groupName : null, context?.senderName]
    .map(part => singleLine(part ?? ''))
    .filter(Boolean)
    .join(' / ');

  const title = 'Chat: ' + [origin, singleLine(text)].filter(Boolean).join(' - ');

  // Array.from() counts emoji and other surrogate pairs as one character and keeps them intact.
  const characters = Array.from(title);
  if (characters.length <= TITLE_MAX_LENGTH) {
    return title;
  }

  return characters.slice(0, TITLE_MAX_LENGTH).join('').trimEnd() + TITLE_ELLIPSIS;
};

export const buildQuickEntryData = (text: string, backlink: string, title: string): QuickEntryData => {
  const body = text.trim();
  const suffix = `\n\n${backlink}`;
  const notes = body.length + suffix.length > NOTES_MAX_LENGTH
    ? body.slice(0, NOTES_MAX_LENGTH - suffix.length - 1) + '…' + suffix
    : (body ? body + suffix : backlink);

  return {title, notes};
};

export const buildThingsUrl = ({title, notes}: QuickEntryData): string => {
  // Things expects %20 for spaces, so build the query with encodeURIComponent
  // instead of URLSearchParams (which would encode spaces as "+").
  const params: Record<string, string> = {
    title,
    notes,
    'show-quick-entry': 'true',
  };

  const query = Object.entries(params)
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join('&');

  return `things:///add?${query}`;
};

/**
 * @param fallbackText selected text known to the caller (e.g. from the context menu),
 *                     used when the selection could not be read from the page.
 */
export const addSelectionToThings = async (window: BrowserWindow, fallbackText = ''): Promise<void> => {
  if (!isThingsSupported) {
    return;
  }

  try {
    const selection = await readSelection(window);
    const text = selection?.text ?? fallbackText;
    const backlink = buildBacklink(window.webContents.getURL(), selection);
    const title = buildTitle(text, selection, selection);
    const url = buildThingsUrl(buildQuickEntryData(text, backlink, title));

    log.debug('[things] opening Quick Entry', {hasText: text.length > 0, backlink});
    await shell.openExternal(url);
  } catch (error) {
    // openExternal rejects when no app handles things:// (Things is not installed).
    log.error('[things] could not open Things Quick Entry', error);
  }
};
