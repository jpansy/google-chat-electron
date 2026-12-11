import {ipcRenderer} from 'electron';

// The offline page has no access to Electron APIs. Context isolation is off,
// so it shares `window` with this script and both talk through DOM events.

// Retry requested by the offline page
window.addEventListener('app:checkIfOnline', () => {
  ipcRenderer.send('checkIfOnline')
});

// The main process answers only when there is no connection;
// otherwise it loads Google Chat right away.
ipcRenderer.on('onlineStatus', (event, online: boolean) => {
  if (!online) {
    window.dispatchEvent(new Event('app:stillOffline'));
  }
});
