import contextMenu from 'electron-context-menu';
import {BrowserWindow} from 'electron';
import {addSelectionToThings, isThingsSupported} from './thingsQuickEntry';

export default () => {
  return contextMenu({
    showSaveImage: true,
    showCopyImageAddress: true,
    prepend: (_defaultActions, parameters, browserWindow) => [
      {
        label: 'Add Selection to Things',
        visible: isThingsSupported && parameters.selectionText.trim().length > 0,
        click: () => {
          if (browserWindow instanceof BrowserWindow) {
            addSelectionToThings(browserWindow, parameters.selectionText);
          }
        }
      }
    ],
  });
}
