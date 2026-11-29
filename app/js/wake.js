// Keep the DM's screen from sleeping while it matters: phones connected to the room, or the
// run sheet in use. Browsers drop the lock when the tab is hidden, so it's taken again on return.
const reasons = new Set();
const listeners = new Set();
let lock = null;

const changed = () => listeners.forEach((fn) => fn());
export const onWakeChange = (fn) => listeners.add(fn);
export const wakeSupported = () => 'wakeLock' in navigator;
export const screenStaysOn = () => Boolean(lock);

async function acquire() {
  if (lock || !wakeSupported() || document.visibilityState !== 'visible') return;
  try {
    lock = await navigator.wakeLock.request('screen');
    lock.addEventListener('release', () => {
      lock = null;
      changed();
    });
  } catch {
    lock = null; // low battery mode or a browser that says no
  }
  changed();
}

export function keepScreenOn(reason, on) {
  if (on) reasons.add(reason);
  else reasons.delete(reason);
  if (reasons.size) acquire();
  else if (lock) {
    lock.release().catch(() => {});
    lock = null;
    changed();
  }
}

document.addEventListener('visibilitychange', () => {
  if (reasons.size && document.visibilityState === 'visible') acquire();
});
