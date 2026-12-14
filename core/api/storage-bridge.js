// Storage bridge: keeps every module's localStorage data in the server's SQLite database.
//
// Load this as a classic (non-module) script, first in <head>, so it runs before any module code:
//   <script src="/core/api/storage-bridge.js"></script>
//
// 1. On page load it fetches all saved data from GET /api/kv (synchronously) and writes it into
//    localStorage, so modules read server data exactly as they read browser data today.
// 2. Every localStorage.setItem / removeItem / clear is also sent to the server.
// 3. If the server is not reachable (e.g. the plain static server is used), it does nothing and the
//    app keeps working on browser storage only.
// A page shown inside Admin's module viewer applies the viewer's style before it draws anything, so
// the module's own sidebar and header never flash next to Admin's. The viewer puts that style on its
// frame (data-embed-style, modules/admin/module/module.js); this is the first script on every page.
(function () {
  try {
    var frame = window.frameElement;
    var css = frame && frame.getAttribute('data-embed-style');
    if (!css) return;
    var style = document.createElement('style');
    style.setAttribute('data-admin-module-shell', 'true');
    style.textContent = css;
    (document.head || document.documentElement).appendChild(style);
  } catch (error) { /* no access to the frame: the viewer adds the style when the page loads */ }
})();

(function () {
  'use strict';

  var API = '/api/kv';
  var EPOCH_KEY = '__pdg_erp_epoch';
  var store;
  try { store = window.localStorage; } catch (error) { return; }
  if (!store || typeof XMLHttpRequest === 'undefined') return;

  var proto = Storage.prototype;
  var originalSet = proto.setItem;
  var originalRemove = proto.removeItem;
  var originalClear = proto.clear;

  function request(method, url, body) {
    var xhr = new XMLHttpRequest();
    xhr.open(method, url, false); // synchronous: data is in place before module scripts run
    if (body != null) xhr.setRequestHeader('Content-Type', 'text/plain;charset=UTF-8');
    xhr.send(body == null ? null : body);
    return xhr;
  }
  function keyUrl(key) { return API + '/' + encodeURIComponent(key); }
  function push(key, value) {
    try { request('PUT', keyUrl(key), value); } catch (error) { warn(error); }
  }
  function drop(key) {
    try { request('DELETE', keyUrl(key)); } catch (error) { warn(error); }
  }
  var warned = false;
  function warn(error) {
    if (warned) return;
    warned = true;
    console.warn('[storage-bridge] Could not save to the server; changes are kept in this browser only.', error);
  }

  var snapshot;
  try {
    var response = request('GET', API);
    if (response.status !== 200) return; // no backend: plain static server
    snapshot = JSON.parse(response.responseText);
  } catch (error) {
    return;
  }
  if (!snapshot || typeof snapshot.items !== 'object' || typeof snapshot.epoch !== 'string') return;

  var localEpoch = store.getItem(EPOCH_KEY);
  var serverItems = snapshot.items;
  var key, index;

  if (localEpoch === null) {
    // First visit with the backend: upload anything this browser saved before the migration.
    for (index = 0; index < store.length; index += 1) {
      key = store.key(index);
      if (key !== EPOCH_KEY && !Object.prototype.hasOwnProperty.call(serverItems, key)) {
        serverItems[key] = store.getItem(key);
        push(key, serverItems[key]);
      }
    }
  } else if (localEpoch !== snapshot.epoch) {
    // The database was reset: forget this browser's old copy.
    originalClear.call(store);
  }

  // The server is the source of truth: drop local keys it does not have, then load its values.
  var localKeys = [];
  for (index = 0; index < store.length; index += 1) localKeys.push(store.key(index));
  localKeys.forEach(function (localKey) {
    if (localKey !== EPOCH_KEY && !Object.prototype.hasOwnProperty.call(serverItems, localKey)) originalRemove.call(store, localKey);
  });
  Object.keys(serverItems).forEach(function (serverKey) {
    try { originalSet.call(store, serverKey, serverItems[serverKey]); } catch (error) { warn(error); }
  });
  originalSet.call(store, EPOCH_KEY, snapshot.epoch);

  // Mirror every later write to the server.
  proto.setItem = function (name, value) {
    originalSet.call(this, name, value);
    if (this === store && String(name) !== EPOCH_KEY) push(String(name), String(value));
  };
  proto.removeItem = function (name) {
    originalRemove.call(this, name);
    if (this === store && String(name) !== EPOCH_KEY) drop(String(name));
  };
  proto.clear = function () {
    if (this !== store) return originalClear.call(this);
    var keys = [];
    for (var i = 0; i < store.length; i += 1) if (store.key(i) !== EPOCH_KEY) keys.push(store.key(i));
    originalClear.call(this);
    originalSet.call(store, EPOCH_KEY, snapshot.epoch);
    keys.forEach(drop);
  };

  window.__pdgStorageBridge = { connected: true, epoch: snapshot.epoch };
})();
