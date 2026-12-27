import type { StoragePort } from '../storage/index.ts';

export function browserPlatform() {
  const storage: StoragePort = {
    getItem: key => window.localStorage.getItem(key),
    setItem: (key, value) => window.localStorage.setItem(key, value),
  };
  const desktop = /\bElectron\//.test(navigator.userAgent);
  return {
    storage,
    autoPlayAudio: desktop && new URLSearchParams(location.search).get('desktop') === '1',
    vibrate: () => navigator.vibrate?.(25),
  };
}
