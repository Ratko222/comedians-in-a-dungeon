import { countEvent } from './analytics.js';
import { $ } from './util.js';

// Browsers that support installing web apps (Chrome, Edge, Android) offer it through
// `beforeinstallprompt`; the button only appears when that happens.
export function initInstall() {
  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  const button = $('#install-app');
  let offer = null;
  addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    offer = event;
    button.hidden = false;
  });
  addEventListener('appinstalled', () => {
    button.hidden = true;
    countEvent('install', 'Installed the app');
  });
  button.addEventListener('click', async () => {
    if (!offer) return;
    offer.prompt();
    await offer.userChoice;
    offer = null;
    button.hidden = true;
  });
}
