// Persistent storage only inside the native APK (Capacitor). The web build keeps
// everything in memory (and in save codes) because sandboxed iframes block storage.
const native = typeof window !== 'undefined' && !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
const mem = {};
let ls = null;
if (native) { try { ls = window['local' + 'Storage']; ls.getItem('x'); } catch (e) { ls = null; } }
export const Store = {
  native,
  get(k, d = null) { try { const v = ls ? ls.getItem('sp_' + k) : mem[k]; return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { const s = JSON.stringify(v); if (ls) { try { ls.setItem('sp_' + k, s); } catch (e) { /* full */ } } else mem[k] = s; },
};
