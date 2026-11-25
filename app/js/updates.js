// When a new version is published, offer a refresh instead of forcing one: the DM may be
// mid-fight. Fights, show plans and the party are saved, so refreshing loses nothing.
import { $ } from './util.js';

const CHECK_EVERY = 5 * 60 * 1000;
let current = null;
let dismissed = null;
let latest = null;

async function publishedVersion() {
  const response = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' });
  if (!response.ok) throw new Error(response.statusText);
  return (await response.json()).version;
}

async function check() {
  try {
    const version = await publishedVersion();
    current ??= version;
    if (version !== current && version !== dismissed) $('#update-banner').hidden = false;
    latest = version;
  } catch {
    /* offline or no version file: try again later */
  }
}

export function watchForUpdates() {
  // The offline file has nothing to compare against.
  if (!/^https?:$/.test(location.protocol)) return;
  $('#update-refresh').addEventListener('click', () => location.reload());
  $('#update-dismiss').addEventListener('click', () => {
    dismissed = latest; // ask again only when something newer comes out
    $('#update-banner').hidden = true;
  });
  check();
  setInterval(check, CHECK_EVERY);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check());
  addEventListener('online', check);
}
