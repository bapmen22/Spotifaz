const { contextBridge, ipcRenderer } = require('electron');
const names = ['init', 'save', 'home', 'genre', 'search', 'playlist', 'artist', 'stream', 'lyrics', 'findLyrics', 'account', 'hear', 'watch', 'notify', 'zoom', 'keys', 'spotify', 'open', 'download', 'checkUpdate', 'restart'];
const api = {};
for (const n of names) api[n] = async (...a) => { const r = await ipcRenderer.invoke(n, ...a); if (r.error) throw new Error(r.error); return r.ok; };
for (const n of ['playing', 'find', 'update']) api['on_' + n] = f => ipcRenderer.on(n, (e, d) => f(d));
api.onLook = f => ipcRenderer.on('look', (e, l) => f(l));
contextBridge.exposeInMainWorld('ritm', api);
