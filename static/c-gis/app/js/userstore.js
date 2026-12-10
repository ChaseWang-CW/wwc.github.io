/* userstore.js — 用户自定义规范的本地存储（IndexedDB）
 *
 * 为什么要单独存：内置知识库是只读的 JSON；用户上传的规范要能长期保留、
 * 重开 App 仍在，所以放进 IndexedDB（WebView 里同样持久化，不需要任何权限）。
 */
(function (root) {
  'use strict';

  var DB_NAME = 'specai';
  var DB_VER = 2;   // 必须与 ocr.js 保持一致：同一数据库只能有一个版本号
  var STORE = 'userdocs';

  var _db = null;

  function open() {
    if (_db) return Promise.resolve(_db);
    return new Promise(function (resolve, reject) {
      var req = indexedDB.open(DB_NAME, DB_VER);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('ocrpages')) {
          db.createObjectStore('ocrpages', { keyPath: 'k' });
        }
      };
      req.onblocked = function () {
        console.warn('[store] IndexedDB 升级被其它连接阻塞');
      };
      req.onsuccess = function () { _db = req.result; resolve(_db); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function tx(mode) {
    return open().then(function (db) {
      return db.transaction(STORE, mode).objectStore(STORE);
    });
  }

  function put(doc) {
    return tx('readwrite').then(function (st) {
      return new Promise(function (resolve, reject) {
        var r = st.put(doc);
        r.onsuccess = function () { resolve(true); };
        r.onerror = function () { reject(r.error); };
      });
    });
  }

  function all() {
    return tx('readonly').then(function (st) {
      return new Promise(function (resolve, reject) {
        var r = st.getAll();
        r.onsuccess = function () { resolve(r.result || []); };
        r.onerror = function () { reject(r.error); };
      });
    });
  }

  function remove(key) {
    return tx('readwrite').then(function (st) {
      return new Promise(function (resolve, reject) {
        var r = st.delete(key);
        r.onsuccess = function () { resolve(true); };
        r.onerror = function () { reject(r.error); };
      });
    });
  }

  /** 大致占用（用于界面提示） */
  function usage() {
    return all().then(function (list) {
      var n = 0;
      list.forEach(function (d) {
        n += (d.sizeBytes || 0);
      });
      return { docs: list.length, bytes: n };
    });
  }

  root.SpecUserStore = {
    put: put,
    all: all,
    remove: remove,
    usage: usage,
    supported: function () { return typeof indexedDB !== 'undefined'; }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
