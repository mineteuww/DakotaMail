/* DakotaMail — persistent local account store (survives reloads / closing the tab) */
(function (global) {
  'use strict';

  var ACCOUNTS_KEY = 'dakotamail.accounts';
  var ACTIVE_KEY = 'dakotamail.active';
  var THEME_KEY = 'dakotamail.theme';

  function safeParse(raw, fallback) {
    if (!raw) return fallback;
    try { return JSON.parse(raw); } catch (e) { return fallback; }
  }

  function persist(accounts) {
    try { localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts)); } catch (e) { /* storage full/blocked */ }
  }

  var Store = {
    all: function () {
      var list = safeParse(localStorage.getItem(ACCOUNTS_KEY), []);
      if (!Array.isArray(list)) list = [];
      return list.filter(function (a) { return a && a.address; });
    },

    saveAll: function (list) {
      persist(list || []);
    },

    get: function (address) {
      var norm = Store.normalize(address);
      return Store.all().find(function (a) { return Store.normalize(a.address) === norm; }) || null;
    },

    add: function (account) {
      var list = Store.all();
      var norm = Store.normalize(account.address);
      var existing = list.findIndex(function (a) { return Store.normalize(a.address) === norm; });
      var entry = {
        address: account.address,
        password: account.password,
        token: account.token,
        accountId: account.accountId || '',
        label: (account.label || '').toString().trim() || Store.defaultLabel(account.address),
        createdAt: account.createdAt || new Date().toISOString()
      };
      if (existing >= 0) list[existing] = Object.assign({}, list[existing], entry);
      else list.unshift(entry);
      Store.saveAll(list);
      Store.setActive(entry.address);
      return entry;
    },

    update: function (address, patch) {
      var list = Store.all();
      var norm = Store.normalize(address);
      var i = list.findIndex(function (a) { return Store.normalize(a.address) === norm; });
      if (i < 0) return null;
      list[i] = Object.assign({}, list[i], patch);
      Store.saveAll(list);
      return list[i];
    },

    remove: function (address) {
      var norm = Store.normalize(address);
      var list = Store.all().filter(function (a) { return Store.normalize(a.address) !== norm; });
      Store.saveAll(list);
      if (Store.normalize(Store.activeAddress() || '') === norm) {
        if (list.length) Store.setActive(list[0].address);
        else try { localStorage.removeItem(ACTIVE_KEY); } catch (e) {}
      }
    },

    activeAddress: function () {
      return localStorage.getItem(ACTIVE_KEY) || '';
    },

    setActive: function (address) {
      try { localStorage.setItem(ACTIVE_KEY, address || ''); } catch (e) {}
    },

    active: function () {
      var addr = Store.activeAddress();
      var acc = addr ? Store.get(addr) : null;
      if (!acc) {
        var all = Store.all();
        acc = all[0] || null;
        if (acc) Store.setActive(acc.address);
      }
      return acc;
    },

    normalize: function (address) {
      return (address || '').trim().toLowerCase();
    },

    defaultLabel: function (address) {
      var local = String(address || '').split('@')[0];
      return local ? local.charAt(0).toUpperCase() + local.slice(1) : 'Inbox';
    },

    theme: function () {
      return localStorage.getItem(THEME_KEY) || 'dark';
    },

    setTheme: function (theme) {
      try { localStorage.setItem(THEME_KEY, theme); } catch (e) {}
      document.documentElement.setAttribute('data-theme', theme);
    },

    initTheme: function () {
      document.documentElement.setAttribute('data-theme', Store.theme());
    }
  };

  global.Store = Store;
})(window);
