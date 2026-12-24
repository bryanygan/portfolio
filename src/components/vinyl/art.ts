// Pictures and models are cached for a year, so their address carries a stamp
// that changes when any of them do. It is made in astro.config.mjs.
declare const __ART__: string | undefined;
const stamp = typeof __ART__ === 'string' ? __ART__ : '';
export const art = (path: string) => stamp ? path + '?v=' + stamp : path;
