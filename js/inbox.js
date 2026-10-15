/* DakotaMail — inbox app */
(function () {
  'use strict';

  Store.initTheme();

  var account = Store.active();
  if (!account) { window.location.replace('index.html'); return; }

  var state = {
    page: 1,
    total: 0,
    messages: [],
    filter: '',
    selectedId: null,
    currentDetail: null,
    busy: false,
    lastAuthError: false
  };

  var els = {
    accountList: document.getElementById('accountList'),
    addrText: document.getElementById('addrText'),
    addrPill: document.getElementById('addrPill'),
    msgList: document.getElementById('msgList'),
    search: document.getElementById('searchInput'),
    pager: document.getElementById('pager'),
    pageInfo: document.getElementById('pageInfo'),
    prev: document.getElementById('prevPage'),
    next: document.getElementById('nextPage'),
    refresh: document.getElementById('refreshBtn'),
    pollInfo: document.getElementById('pollInfo'),
    sidebar: document.getElementById('sidebar'),
    menuBtn: document.getElementById('menuBtn'),
    overlay: document.getElementById('overlay'),
    viewer: document.getElementById('viewer'),
    vSubject: document.getElementById('vSubject'),
    vSub: document.getElementById('vSub'),
    vBody: document.getElementById('vBody'),
    codeBanner: document.getElementById('codeBanner'),
    codeText: document.getElementById('codeText'),
    authBanner: document.getElementById('authBanner'),
    acctBtn: document.getElementById('acctBtn'),
    acctMenu: document.getElementById('acctMenu')
  };

  /* ---------- theme ---------- */
  document.getElementById('themeBtn').addEventListener('click', function () {
    Store.setTheme(Store.theme() === 'dark' ? 'light' : 'dark');
  });

  /* ---------- accounts sidebar ---------- */
  function renderAccounts() {
    var list = Store.all();
    els.accountList.innerHTML = '';
    list.forEach(function (acc) {
      var item = UI.el('div', 'account-item' + (acc.address === account.address ? ' active' : ''));
      var labelRow = UI.el('div', 'label');
      labelRow.appendChild(document.createTextNode(acc.label || Store.defaultLabel(acc.address)));
      var edit = UI.el('button', 'edit-label', '✎');
      edit.title = 'Rename this inbox';
      edit.addEventListener('click', async function (e) {
        e.stopPropagation();
        var name = await UI.prompt({
          title: 'Name this inbox',
          message: 'This text appears under each address so you can tell them apart.',
          value: acc.label || '',
          placeholder: 'e.g. Steam signups',
          okText: 'Save name'
        });
        if (name !== null) {
          Store.update(acc.address, { label: name || Store.defaultLabel(acc.address) });
          if (acc.address === account.address) account = Store.active();
          renderAccounts();
          UI.toast('Inbox renamed');
        }
      });
      labelRow.appendChild(edit);
      var addr = UI.el('div', 'addr', acc.address);
      item.appendChild(labelRow);
      item.appendChild(addr);
      item.addEventListener('click', function () {
        switchAccount(acc.address);
      });
      els.accountList.appendChild(item);
    });
  }

  function switchAccount(address) {
    if (address === account.address) {
      els.sidebar.classList.remove('open');
      els.overlay.classList.remove('show');
      return;
    }
    Store.setActive(address);
    account = Store.active();
    state.page = 1;
    state.selectedId = null;
    state.currentDetail = null;
    state.filter = '';
    els.search.value = '';
    closeViewer();
    els.sidebar.classList.remove('open');
    els.overlay.classList.remove('show');
    renderAccounts();
    renderHeader();
    UI.toast('Switched to ' + (account.label || account.address));
    loadMessages(true);
  }

  function renderHeader() {
    els.addrText.textContent = account.address;
    document.title = (account.label || 'Inbox') + ' — DakotaMail';
  }

  /* ---------- account menu ---------- */
  function toggleMenu(show) {
    els.acctMenu.hidden = show === undefined ? !els.acctMenu.hidden : !show;
    if (!els.acctMenu.hidden && !els.acctMenu.dataset.animated) {
      els.acctMenu.dataset.animated = '1';
    }
  }

  els.acctBtn.addEventListener('click', function (e) {
    e.stopPropagation();
    toggleMenu();
  });
  document.addEventListener('click', function () { toggleMenu(false); });
  els.acctMenu.addEventListener('click', function (e) { e.stopPropagation(); });

  document.getElementById('mCopyAddr').addEventListener('click', function () { UI.copy(account.address, 'Address'); toggleMenu(false); });
  document.getElementById('mCopyPass').addEventListener('click', function () { UI.copy(account.password, 'Password'); toggleMenu(false); });
  document.getElementById('mShowPass').addEventListener('click', function () {
    toggleMenu(false);
    UI.prompt({
      title: 'Your password',
      message: 'Password for ' + account.address + ' — write it down somewhere safe.',
      value: account.password,
      placeholder: '',
      okText: 'Close'
    });
  });
  document.getElementById('mRename').addEventListener('click', async function () {
    toggleMenu(false);
    var name = await UI.prompt({
      title: 'Name this inbox',
      value: account.label || '',
      placeholder: 'e.g. Work',
      okText: 'Save name'
    });
    if (name !== null) {
      Store.update(account.address, { label: name || Store.defaultLabel(account.address) });
      account = Store.active();
      renderAccounts();
      renderHeader();
      UI.toast('Inbox renamed');
    }
  });
  document.getElementById('mSignIn').addEventListener('click', function () {
    toggleMenu(false);
    window.location.href = 'login.html';
  });
  document.getElementById('mLogout').addEventListener('click', async function () {
    toggleMenu(false);
    var ok = await UI.confirm({
      title: 'Remove from this device?',
      message: 'The mailbox stays alive on DuckMail — you can sign in again anytime with your address and password. Only the saved login is removed here.',
      okText: 'Remove',
      danger: true
    });
    if (!ok) return;
    Store.remove(account.address);
    var next = Store.active();
    if (!next) { window.location.replace('login.html'); return; }
    account = next;
    renderAccounts();
    renderHeader();
    loadMessages(true);
    UI.toast('Removed from this device');
  });
  document.getElementById('mDelete').addEventListener('click', async function () {
    toggleMenu(false);
    var ok = await UI.confirm({
      title: 'Delete mailbox permanently?',
      message: account.address + ' will be deleted on DuckMail along with its messages. This cannot be undone.',
      okText: 'Delete forever',
      danger: true
    });
    if (!ok) return;
    try {
      var id = account.accountId;
      if (!id) {
        var me = await Api.me(account.token);
        id = me.id;
      }
      await Api.deleteAccount(account.token, id);
      Store.remove(account.address);
      var next = Store.active();
      UI.toast('Mailbox deleted');
      if (!next) { window.location.replace('index.html'); return; }
      account = next;
      renderAccounts();
      renderHeader();
      loadMessages(true);
    } catch (err) {
      UI.toast(Api.friendly(err), 'err');
    }
  });

  els.addrPill.addEventListener('click', function () { UI.copy(account.address, 'Address'); });

  /* ---------- messages ---------- */
  function authFailed() {
    state.lastAuthError = true;
    els.authBanner.classList.add('show');
    document.getElementById('authBannerText').textContent =
      'Could not authenticate ' + account.address + ' — sign in again to keep reading.';
  }

  function authOk() {
    if (state.lastAuthError) {
      state.lastAuthError = false;
      els.authBanner.classList.remove('show');
    }
  }

  async function relogin() {
    try {
      var session = await Api.getToken(account.address, account.password);
      Store.update(account.address, { token: session.token, accountId: session.id || account.accountId });
      account = Store.active();
      return account.token;
    } catch (e) {
      return null;
    }
  }

  async function withAuth(fn) {
    var token = account.token;
    try {
      return await fn(token);
    } catch (err) {
      if (err && err.status === 401) {
        var fresh = await relogin();
        if (fresh) { authOk(); return await fn(fresh); }
        authFailed();
      }
      throw err;
    }
  }

  function filtered() {
    var q = state.filter.trim().toLowerCase();
    if (!q) return state.messages;
    return state.messages.filter(function (m) {
      var from = (m.from && (m.from.name || m.from.address)) || '';
      return (m.subject || '').toLowerCase().indexOf(q) >= 0 ||
             from.toLowerCase().indexOf(q) >= 0 ||
             (m.from && m.from.address || '').toLowerCase().indexOf(q) >= 0;
    });
  }

  function renderList() {
    var msgs = filtered();
    els.msgList.innerHTML = '';

    if (!msgs.length) {
      var empty = UI.el('div', 'empty');
      var box = UI.el('div');
      box.appendChild(UI.el('div', 'big', state.filter ? '🔍' : '📭'));
      box.appendChild(UI.el('div', null, state.filter ? 'No messages match your search.' : 'Inbox is empty'));
      var wait = UI.el('div', 'waiting');
      if (!state.filter) {
        wait.appendChild(UI.el('span', 'pulse-dot'));
        wait.appendChild(document.createTextNode('Listening for new mail…'));
        box.appendChild(wait);
      }
      empty.appendChild(box);
      els.msgList.appendChild(empty);
    } else {
      msgs.forEach(function (m) {
        var row = UI.el('div', 'msg-row' + (m.seen ? '' : ' unread') + (m.id === state.selectedId ? ' selected' : ''));
        row.appendChild(UI.el('div', 'dot'));
        var mid = UI.el('div');
        mid.appendChild(UI.el('div', 'from', (m.from && (m.from.name || m.from.address)) || 'Unknown sender'));
        mid.appendChild(UI.el('div', 'subj', m.subject || '(no subject)'));
        var to = (m.to && m.to[0] && m.to[0].address) || account.address;
        mid.appendChild(UI.el('div', 'meta', 'to ' + to));
        row.appendChild(mid);
        row.appendChild(UI.el('div', 'time', UI.timeAgo(m.createdAt)));
        row.addEventListener('click', function () { openMessage(m.id); });
        els.msgList.appendChild(row);
      });
    }

    var perPage = 30;
    if (state.total > perPage) {
      els.pager.hidden = false;
      els.pageInfo.textContent = 'Page ' + state.page + ' · ' + state.total + ' messages';
      els.prev.disabled = state.page <= 1;
      els.next.disabled = state.page * perPage >= state.total;
    } else {
      els.pager.hidden = true;
    }
  }

  async function loadMessages(showSpinner) {
    if (state.busy) return;
    state.busy = true;
    if (showSpinner) els.pollInfo.textContent = 'Loading…';
    try {
      var data = await withAuth(function (token) { return Api.listMessages(token, state.page); });
      authOk();
      state.messages = (data && data['hydra:member']) || [];
      state.total = (data && data['hydra:totalItems']) || state.messages.length;
      els.pollInfo.textContent = 'updated ' + UI.timeAgo(new Date().toISOString());
      renderList();
    } catch (err) {
      if (err && err.status !== 401) {
        els.pollInfo.textContent = '';
        if (err.status === 429) { /* silent */ }
      }
    } finally {
      state.busy = false;
    }
  }

  /* polling — only while the tab is visible */
  setInterval(function () {
    if (document.visibilityState === 'visible') loadMessages(false);
  }, 3000);

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') loadMessages(false);
  });

  els.refresh.addEventListener('click', function () { loadMessages(true); UI.toast('Inbox refreshed'); });
  els.prev.addEventListener('click', function () { if (state.page > 1) { state.page--; loadMessages(true); } });
  els.next.addEventListener('click', function () { state.page++; loadMessages(true); });
  els.search.addEventListener('input', function () { state.filter = els.search.value; renderList(); });

  /* ---------- viewer ---------- */
  function openViewer() {
    els.viewer.classList.add('open');
    els.viewer.setAttribute('aria-hidden', 'false');
    els.overlay.classList.add('show');
  }

  function closeViewer() {
    els.viewer.classList.remove('open');
    els.viewer.setAttribute('aria-hidden', 'true');
    els.overlay.classList.remove('show');
    state.selectedId = null;
    state.currentDetail = null;
    renderList();
  }

  document.getElementById('closeViewer').addEventListener('click', closeViewer);
  els.overlay.addEventListener('click', function () {
    closeViewer();
    els.sidebar.classList.remove('open');
  });
  UI.attachSwipeClose(els.viewer, closeViewer);

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (els.viewer.classList.contains('open')) closeViewer();
      els.sidebar.classList.remove('open');
    }
  });

  function renderDetail(msg) {
    state.currentDetail = msg;
    els.vSubject.textContent = msg.subject || '(no subject)';
    var from = (msg.from && (msg.from.name ? msg.from.name + ' <' + msg.from.address + '>' : msg.from.address)) || 'Unknown';
    els.vSub.textContent = from + ' · ' + new Date(msg.createdAt).toLocaleString();

    var code = UI.extractCode(msg);
    if (code) {
      els.codeText.textContent = code;
      els.codeBanner.hidden = false;
      els.codeBanner.dataset.code = code;
    } else {
      els.codeBanner.hidden = true;
      els.codeBanner.dataset.code = '';
    }

    els.vBody.innerHTML = '';
    var htmlArr = Array.isArray(msg.html) ? msg.html : (msg.html ? [msg.html] : []);
    var htmlStr = htmlArr.join('\n');
    if (htmlStr && htmlStr.trim()) {
      var frame = document.createElement('iframe');
      frame.setAttribute('sandbox', 'allow-popups allow-popups-to-escape-sandbox');
      frame.setAttribute('referrerpolicy', 'no-referrer');
      var head = '<base target="_blank"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">';
      frame.srcdoc = '<!DOCTYPE html><html><head>' + head + '</head><body style="margin:12px;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;color:#111;line-height:1.5">' +
        UI.sanitizeSrcdoc(htmlStr) + '</body></html>';
      els.vBody.appendChild(frame);
      if (msg.text && msg.text.trim()) {
        var toggle = UI.el('button', 'btn btn-sm btn-ghost', 'Show plain text');
        toggle.style.marginTop = '10px';
        var pre = UI.el('pre', null, msg.text);
        pre.hidden = true;
        toggle.addEventListener('click', function () {
          pre.hidden = !pre.hidden;
          toggle.textContent = pre.hidden ? 'Show plain text' : 'Hide plain text';
        });
        els.vBody.appendChild(toggle);
        els.vBody.appendChild(pre);
      }
    } else {
      els.vBody.appendChild(UI.el('pre', null, msg.text || 'This message has no readable body.'));
    }

    if (msg.hasAttachments && msg.attachments && msg.attachments.length) {
      var wrap = UI.el('div', 'attach');
      wrap.appendChild(UI.el('div', 'hint', 'Attachments'));
      msg.attachments.forEach(function (att) {
        var item = UI.el('div', 'attach-item');
        item.appendChild(document.createTextNode('📎 ' + (att.filename || 'file') + ' (' + formatSize(att.size) + ')'));
        var spacer = UI.el('span');
        spacer.style.flex = '1';
        item.appendChild(spacer);
        var dl = UI.el('button', 'btn btn-sm', 'Download');
        dl.addEventListener('click', function () {
          var path = String(att.downloadUrl || '').replace(/^\/+/, '');
          Api.download(path, account.token, att.filename || 'attachment')
            .catch(function (e) { UI.toast(Api.friendly(e), 'err'); });
        });
        item.appendChild(dl);
        wrap.appendChild(item);
      });
      els.vBody.appendChild(wrap);
    }
  }

  function formatSize(bytes) {
    var n = Number(bytes) || 0;
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1048576).toFixed(1) + ' MB';
  }

  async function openMessage(id) {
    state.selectedId = id;
    renderList();
    openViewer();
    els.vSubject.textContent = 'Loading…';
    els.vSub.textContent = '';
    els.vBody.innerHTML = '';
    els.codeBanner.hidden = true;

    try {
      var msg = await withAuth(function (token) { return Api.getMessage(token, id); });
      renderDetail(msg);
      var m = state.messages.find(function (x) { return x.id === id; });
      if (m && !m.seen) {
        m.seen = true;
        renderList();
        Api.markSeen(account.token, id).catch(function () {});
      }
    } catch (err) {
      if (err && (err.status === 404 || err.status === 410)) {
        els.vSubject.textContent = 'Message unavailable';
        els.vBody.appendChild(UI.el('pre', null, 'This message was removed upstream.'));
        loadMessages(true);
      } else {
        els.vSubject.textContent = 'Error';
        els.vBody.appendChild(UI.el('pre', null, Api.friendly(err)));
      }
    }
  }

  document.getElementById('copyCode').addEventListener('click', function () {
    var code = els.codeBanner.dataset.code;
    if (code) UI.copy(code, 'Code');
  });

  document.getElementById('copyBody').addEventListener('click', function () {
    var msg = state.currentDetail;
    if (!msg) return;
    UI.copy(msg.text || UI.stripHtml((Array.isArray(msg.html) ? msg.html.join('\n') : msg.html) || ''), 'Body');
  });

  document.getElementById('viewSource').addEventListener('click', async function () {
    if (!state.currentDetail) return;
    try {
      var src = await withAuth(function (token) { return Api.getSource(token, state.currentDetail.id); });
      els.vBody.innerHTML = '';
      els.vBody.appendChild(UI.el('pre', null, (src && src.data) || 'No source available'));
    } catch (err) {
      UI.toast(Api.friendly(err), 'err');
    }
  });

  document.getElementById('delMsg').addEventListener('click', async function () {
    if (!state.currentDetail) return;
    try {
      await withAuth(function (token) { return Api.deleteMessage(token, state.currentDetail.id); });
      UI.toast('Message deleted');
      closeViewer();
      loadMessages(true);
    } catch (err) {
      UI.toast(Api.friendly(err), 'err');
    }
  });

  /* ---------- mobile sidebar ---------- */
  els.menuBtn.addEventListener('click', function (e) {
    e.stopPropagation();
    var open = els.sidebar.classList.toggle('open');
    els.overlay.classList.toggle('show', open);
  });

  /* ---------- boot ---------- */
  renderAccounts();
  renderHeader();
  loadMessages(true);
})();
