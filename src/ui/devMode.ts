// Developer mode: cheat buttons and switches in Settings for testing.
// Always on in the dev server. In the built game (and the installed app) it is switched on
// by tapping the "About" title in Settings 7 times; it is remembered on this device only.

const KEY = 'seedling-dev';

function stored(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export const DEV: boolean = import.meta.env.DEV || stored();

/** Whether it can be switched off (it can't on the dev server). */
export const DEV_SWITCHABLE = !import.meta.env.DEV;

export function storeDevMode(on: boolean) {
  try {
    if (on) localStorage.setItem(KEY, '1');
    else localStorage.removeItem(KEY);
  } catch {
    // Storage unavailable: nothing to remember.
  }
}
