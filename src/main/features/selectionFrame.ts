import {BrowserWindow, WebFrameMain} from 'electron';
import log from 'electron-log';

type Probe = {
  hasText: boolean,
  hasFocus: boolean,
};

const PROBE_SCRIPT = `(() => ({
  hasText: (window.getSelection()?.toString().trim().length ?? 0) > 0,
  hasFocus: document.hasFocus(),
}))()`;

/**
 * Returns the frame that holds the user's text selection.
 *
 * Google Chat may render a conversation inside an iframe, so every frame is asked.
 * A stale selection can survive in a frame that lost focus: the focused one wins.
 */
export const findSelectionFrame = async (window: BrowserWindow): Promise<WebFrameMain | null> => {
  const frames: WebFrameMain[] = window.webContents.mainFrame.framesInSubtree;

  const results = await Promise.all(frames.map(async (frame) => {
    try {
      return {frame, ...await frame.executeJavaScript(PROBE_SCRIPT) as Probe};
    } catch (error) {
      log.debug('[selection] could not probe frame', frame.url, error);
      return null;
    }
  }));

  const withText = results.filter((result): result is Probe & { frame: WebFrameMain } => !!result?.hasText);

  return (withText.find(result => result.hasFocus) ?? withText[0])?.frame ?? null;
};
