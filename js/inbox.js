/* DakotaMail — inbox app (diff-rendered list, big switcher cards) */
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
    lastAuthError: false,
    sig: '',
    seenIds: {}
  };

  var els = {
    accountList: document.getElementById('accountList'),
    inboxCount: document.getElementById('inboxCount'),
    addrText: document.getElementById('addrText'),
    addrPill: document.getElementById('addrPill'),
    msgList: document.getElementById('msgList'),
    search: document.getElementById('searchInput'),
    pager: document.getElementById('pager'),
    pageInfo: document.getElementById('pageInfo'),
    prev: document.getElementById('prevPage'),
    next: document.getElementById('nextPage'),
    refresh: document.getElementById('refreshBtn'),
    livePill: document.getElementById('livePill'),
    liveLabel: document.getElementById('liveLabel'),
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

  function initials(label, address) {
    var src = String(label || address || '?').trim();
    var words = src.split(/[\s._-]+/).filter(Boolean);
    if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
    return src.slice(0, 2).toUpperCase();
  }

  function setLive(text) {
    if (els.liveLabel) els.liveLabel.textContent = text;
  }

  /* ---------- accounts sidebar ---------- */
  function renderAccounts() {
    var list = Store.all();
    els.accountList.innerHTML = '';
    if (els.inboxCount) els.inboxCount.textContent = String(list.length);

    list.forEach(function (acc) {
      var item = UI.el('div', 'account-item' + (acc.address === account.address ? ' active' : ''));

      var avatar = UI.el('div', 'acc-avatar', initials(acc.label, acc.address));
      var body = UI.el('div', 'acc-body');

      var labelRow = UI.el('div', 'label');
      labelRow.appendChild(document.createTextNode(acc.label || Store.defaultLabel(acc.address)));
      var edit = UI.el('button', 'edit-label', '✎');
      edit.title = 'Rename this inbox';
      edit.addEventListener('click', async function (e) {
        e.stopPropagation();
        var name = await UI.prompt({
          title: 'Name this inbox',
          message: 'This text appears in your inbox list so you can tell them apart.',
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

      body.appendChild(labelRow);
      body.appendChild(UI.el('div', 'addr', acc.address));

      var arrow = UI.el('div', 'acc-arrow', '›');

      item.appendChild(avatar);
      item.appendChild(body);
      item.appendChild(arrow);
      item.addEventListener('click', function () { switchAccount(acc.address); });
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
    state.sig = '';
    state.seenIds = {};
    els.search.value = '';
    els.msgList.scrollTop = 0;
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
    state.sig = '';
    state.seenIds = {};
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
      state.sig = '';
      state.seenIds = {};
      renderAccounts();
      renderHeader();
      loadMessages(true);
    } catch (err) {
      UI.toast(Api.friendly(err), 'err');
    }
  });

  els.addrPill.addEventListener('click', function () { UI.copy(account.address, 'Address'); });

  /* ---------- auth ---------- */
  function authFailed() {
    state.lastAuthError = true;
    els.authBanner.classList.add('show');
    document.getElementById('authBannerText').textContent =
      'Could not authenticate ' + account.address + ' — sign in again to keep reading.';
    setLive('Error');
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

  /* ---------- message list (diff render — no flicker) ---------- */
  function filtered() {
    var q = state.filter.trim().toLowerCase();
    if (!q) return state.messages;
    return state.messages.filter(function (m) {
      var from = (m.from && (m.from.name || m.from.address)) || '';
      return (m.subject || '').toLowerCase().indexOf(q) >= 0 ||
             from.toLowerCase().indexOf(q) >= 0 ||
             ((m.from && m.from.address) || '').toLowerCase().indexOf(q) >= 0;
    });
  }

  function signature(msgs) {
    var parts = [];
    for (var i = 0; i < msgs.length; i++) parts.push(msgs[i].id + (msgs[i].seen ? 'r' : 'u'));
    return parts.join(',') + '#' + state.total + '#' + state.page;
  }

  function updateTimes() {
    var rows = els.msgList.querySelectorAll('.msg-row');
    for (var i = 0; i < rows.length; i++) {
      var id = rows[i].dataset.id;
      var m = null;
      for (var j = 0; j < state.messages.length; j++) {
        if (state.messages[j].id === id) { m = state.messages[j]; break; }
      }
      var t = m && rows[i].querySelector('.time');
      if (t && m) t.textContent = UI.timeAgo(m.createdAt);
    }
  }

  function renderList() {
    var msgs = filtered();
    var scrollTop = els.msgList.scrollTop;
    els.msgList.innerHTML = '';

    if (!msgs.length) {
      var empty = UI.el('div', 'empty');
      var box = UI.el('div');

      var rings = UI.el('div', 'radar-rings');
      rings.appendChild(UI.el('span'));
      rings.appendChild(UI.el('span'));
      rings.appendChild(UI.el('span'));
      var core = UI.el('span', 'core', state.filter ? '⌕' : '✉');
      rings.appendChild(core);
      box.appendChild(rings);

      if (state.filter) {
        box.appendChild(UI.el('h3', null, 'No matches'));
        box.appendChild(UI.el('p', null, 'No messages match "' + state.filter + '". Try a different word.'));
      } else {
        box.appendChild(UI.el('h3', null, 'Listening for mail'));
        box.appendChild(UI.el('p', null, 'New messages will appear here automatically — usually within seconds of arriving.'));
        var wait = UI.el('div', 'waiting');
        wait.appendChild(UI.el('span', 'pulse-dot'));
        wait.appendChild(document.createTextNode('Checking every 3 seconds'));
        box.appendChild(wait);
      }
      empty.appendChild(box);
      els.msgList.appendChild(empty);
    } else {
      msgs.forEach(function (m) {
        var isNew = !state.seenIds[m.id];
        state.seenIds[m.id] = true;

        var row = UI.el('div', 'msg-row' +
          (m.seen ? '' : ' unread') +
          (m.id === state.selectedId ? ' selected' : '') +
          (isNew ? ' enter' : ''));
        row.dataset.id = m.id;

        var fromName = (m.from && (m.from.name || m.from.address)) || 'Unknown sender';
        row.appendChild(UI.el('div', 'msg-avatar', initials(fromName, '')));

        var mid = UI.el('div');
        var fromRow = UI.el('div', 'from');
        if (!m.seen) fromRow.appendChild(UI.el('span', 'dot'));
        fromRow.appendChild(document.createTextNode(fromName));
        mid.appendChild(fromRow);
        mid.appendChild(UI.el('div', 'subj', m.subject || '(no subject)'));
        var to = (m.to && m.to[0] && m.to[0].address) || account.address;
        mid.appendChild(UI.el('div', 'meta', '→ ' + to));
        row.appendChild(mid);

        row.appendChild(UI.el('div', 'time', UI.timeAgo(m.createdAt)));
        row.addEventListener('click', function () { openMessage(m.id); });
        els.msgList.appendChild(row);
      });
    }

    els.msgList.scrollTop = scrollTop;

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
    if (showSpinner) setLive('Syncing…');
    try {
      var data = await withAuth(function (token) { return Api.listMessages(token, state.page); });
      authOk();
      var msgs = (data && data['hydra:member']) || [];
      var total = (data && data['hydra:totalItems']) || msgs.length;

      state.messages = msgs;
      state.total = total;
      setLive('Live');

      var sig = signature(msgs);
      if (sig !== state.sig) {
        state.sig = sig;
        renderList();
      } else {
        updateTimes();
      }
    } catch (err) {
      if (err && err.status !== 401) setLive('Retrying…');
    } finally {
      state.busy = false;
    }
  }

  /* polling — only while the tab is visible, never overlapping */
  setInterval(function () {
    if (document.visibilityState === 'visible') loadMessages(false);
  }, 3000);

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') loadMessages(false);
  });

  els.refresh.addEventListener('click', function () { loadMessages(true); UI.toast('Inbox refreshed'); });
  els.prev.addEventListener('click', function () {
    if (state.page > 1) { state.page--; state.sig = ''; els.msgList.scrollTop = 0; loadMessages(true); }
  });
  els.next.addEventListener('click', function () {
    state.page++; state.sig = ''; els.msgList.scrollTop = 0; loadMessages(true);
  });

  var searchTimer = null;
  els.search.addEventListener('input', function () {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(function () {
      state.filter = els.search.value;
      renderList();
    }, 120);
  });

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
        state.sig = signature(state.messages);
        renderList();
        Api.markSeen(account.token, id).catch(function () {});
      }
    } catch (err) {
      if (err && (err.status === 404 || err.status === 410)) {
        els.vSubject.textContent = 'Message unavailable';
        els.vBody.appendChild(UI.el('pre', null, 'This message was removed upstream.'));
        state.sig = '';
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
      state.sig = '';
      closeViewer();
      loadMessages(true);
    } catch (err) {
      UI.toast(Api.friendly(err), 'err');
    }
  });

  /* ---------- new inbox modal (create without leaving the inbox) ---------- */
  var newModal = document.getElementById('newInboxModal');
  var newForm = document.getElementById('newInboxForm');
  var nUser = document.getElementById('nUser');
  var nPass = document.getElementById('nPass');
  var nDomain = document.getElementById('nDomain');
  var nLabel = document.getElementById('nLabel');
  var nCreate = document.getElementById('nCreate');
  var nDomainsReady = false;

  function openNewInbox() {
    newModal.classList.add('show');
    if (!nDomainsReady) loadModalDomains();
    setTimeout(function () { nUser.focus(); }, 140);
  }

  function closeNewInbox() {
    newModal.classList.remove('show');
    newForm.reset();
    nPass.type = 'password';
    document.getElementById('nEye').textContent = '👁';
    nCreate.disabled = false;
    nCreate.innerHTML = 'Create inbox →';
  }

  async function loadModalDomains() {
    try {
      var data = await Api.listDomains();
      var members = ((data && data['hydra:member']) || []).filter(function (d) {
        return d && d.domain && d.isVerified !== false;
      });
      if (!members.length) throw new Error('No domains returned');
      nDomain.innerHTML = '';
      members.forEach(function (d) {
        var o = document.createElement('option');
        o.value = d.domain;
        o.textContent = '@' + d.domain;
        nDomain.appendChild(o);
      });
      var hasMain = members.some(function (d) { return d.domain === 'duckmail.sbs'; });
      if (hasMain) nDomain.value = 'duckmail.sbs';
      nDomainsReady = true;
    } catch (e) {
      nDomain.innerHTML = '<option value="">Failed — close and retry</option>';
      nDomainsReady = false;
    }
  }

  document.getElementById('newBtn').addEventListener('click', openNewInbox);
  document.getElementById('newBtn2').addEventListener('click', openNewInbox);
  document.getElementById('nCancel').addEventListener('click', closeNewInbox);
  newModal.addEventListener('click', function (e) { if (e.target === newModal) closeNewInbox(); });

  document.getElementById('nEye').addEventListener('click', function () {
    var show = nPass.type === 'password';
    nPass.type = show ? 'text' : 'password';
    document.getElementById('nEye').textContent = show ? '🙈' : '👁';
  });

  nUser.addEventListener('input', function () {
    nUser.value = nUser.value.replace(/[^A-Za-z0-9._-]/g, '').toLowerCase();
  });

  newForm.addEventListener('submit', async function (e) {
    e.preventDefault();
    var user = nUser.value.trim();
    var domain = nDomain.value;
    var pass = nPass.value;
    var label = nLabel.value.trim();

    if (user.length < 3) { UI.toast('Username needs at least 3 characters', 'err'); return; }
    if (pass.length < 6) { UI.toast('Password needs at least 6 characters', 'err'); return; }
    if (!domain) { UI.toast('Pick a domain', 'err'); return; }

    var address = user + '@' + domain;
    nCreate.disabled = true;
    nCreate.innerHTML = '<span class="spin"></span> Creating…';

    try {
      await Api.createAccount(address, pass, 0);
      var session = await Api.getToken(address, pass);
      var accountId = session.id || '';
      try {
        var me = await Api.me(session.token);
        accountId = me.id || accountId;
      } catch (ignored) { /* optional */ }

      Store.add({
        address: address,
        password: pass,
        token: session.token,
        accountId: accountId,
        label: label || Store.defaultLabel(address)
      });

      account = Store.active();
      state.page = 1;
      state.filter = '';
      state.sig = '';
      state.seenIds = {};
      state.selectedId = null;
      state.currentDetail = null;
      els.search.value = '';
      els.msgList.scrollTop = 0;
      closeViewer();
      closeNewInbox();
      renderAccounts();
      renderHeader();
      loadMessages(true);
      UI.toast('Created ' + address);
    } catch (err) {
      nCreate.disabled = false;
      nCreate.innerHTML = 'Create inbox →';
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
