/* Visit and download counts with GoatCounter (https://www.goatcounter.com): no cookies, no personal data.
   Counts only come from the published site, never from local copies, tests or the offline file.
   Anyone can switch counting off for their device in Settings. */

const SITE = 'comedians-in-a-dungeon'; // the GoatCounter code: https://comedians-in-a-dungeon.goatcounter.com
const HOSTS = ['ratko222.github.io'];
const OFF_KEY = 'cid:no-counting';

export const countingAvailable = () => HOSTS.includes(location.hostname);
export const countingOn = () => countingAvailable() && localStorage.getItem(OFF_KEY) !== 'true';
export function setCounting(on) {
  try { localStorage.setItem(OFF_KEY, on ? 'false' : 'true'); } catch { /* private mode */ }
}

function send(params) {
  if (!countingOn()) return;
  const query = new URLSearchParams({ ...params, rnd: Math.random().toString(36).slice(2) });
  const url = `https://${SITE}.goatcounter.com/count?${query}`;
  // A beacon survives the page closing or a download starting; an image is the fallback.
  if (!navigator.sendBeacon?.(url)) new Image().src = url;
}

const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

/** One visit per page load. Installed apps are counted under their own path so installs show up. */
export function countVisit(page) {
  send({
    p: installed() ? `${page} (installed app)` : page,
    t: document.title,
    r: document.referrer,
    s: `${screen.width},${screen.height},${devicePixelRatio || 1}`,
  });
}

/** An event, e.g. a download: shows in GoatCounter as its own row. */
export function countEvent(name, title = name) {
  send({ p: name, t: title, e: 'true' });
}
