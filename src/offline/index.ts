((window: Window) => {
  const btn = window.document.getElementById('retry-btn') as HTMLButtonElement
  const status = window.document.getElementById('status') as HTMLElement
  const RETRY_INTERVAL = 1000 * 60;

  const checkIsOnline = () => {
    // A check is already running
    if (btn.disabled) {
      return;
    }

    btn.disabled = true;
    btn.innerText = 'Checking...';
    status.textContent = '';

    // The preload script forwards this to the main process. If there is a
    // connection, the main process loads Google Chat and this page goes away.
    window.dispatchEvent(new Event('app:checkIfOnline'));
  }

  window.addEventListener('app:stillOffline', () => {
    btn.disabled = false;
    btn.innerText = 'Retry';
    status.textContent = 'Still offline';
  });

  btn.addEventListener('click', checkIsOnline);
  // The operating system reports a connection again
  window.addEventListener('online', checkIsOnline);
  setInterval(checkIsOnline, RETRY_INTERVAL);
})(window)
