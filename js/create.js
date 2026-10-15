/* DakotaMail — create flow */
(function () {
  'use strict';

  Store.initTheme();

  /* this browser already has mailboxes — go straight to the inbox */
  if (Store.all().length) {
    window.location.replace('inbox.html');
    return;
  }

  var form = document.getElementById('createForm');
  var domainSel = document.getElementById('domain');
  var username = document.getElementById('username');
  var password = document.getElementById('password');
  var labelInput = document.getElementById('label');
  var btn = document.getElementById('createBtn');
  var addrHint = document.getElementById('addrHint');
  var eyeBtn = document.getElementById('eyeBtn');
  var savedLine = document.getElementById('savedLine');

  document.getElementById('themeBtn').addEventListener('click', function () {
    Store.setTheme(Store.theme() === 'dark' ? 'light' : 'dark');
  });

  eyeBtn.addEventListener('click', function () {
    var show = password.type === 'password';
    password.type = show ? 'text' : 'password';
    eyeBtn.textContent = show ? '🙈' : '👁';
  });

  var all = Store.all();
  if (all.length) {
    savedLine.hidden = false;
    savedLine.innerHTML =
      '<span class="saved-num">' + all.length + '</span>' +
      '<span class="saved-text">saved inbox' + (all.length > 1 ? 'es' : '') + ' on this device</span>' +
      '<span class="saved-cta">Open inbox →</span>';
  }

  function setLoading(on, text) {
    btn.disabled = on;
    btn.innerHTML = on ? '<span class="spin"></span> ' + (text || 'Creating…') : 'Create permanent email →';
  }

  /* load domains */
  (async function loadDomains() {
    try {
      var data = await Api.listDomains();
      var members = (data && data['hydra:member']) || [];
      members = members.filter(function (d) { return d && d.domain && d.isVerified !== false; });
      domainSel.innerHTML = '';
      if (!members.length) {
        domainSel.innerHTML = '<option value="">No domains — retry</option>';
        return;
      }
      members.forEach(function (d) {
        var o = document.createElement('option');
        o.value = d.domain;
        o.textContent = '@' + d.domain;
        domainSel.appendChild(o);
      });
      /* default to duckmail.sbs if present */
      var hasMain = members.some(function (d) { return d.domain === 'duckmail.sbs'; });
      if (hasMain) domainSel.value = 'duckmail.sbs';
    } catch (e) {
      domainSel.innerHTML = '<option value="">Failed to load</option>';
      UI.toast('Could not load domains — reload page', 'err');
    }
  })();

  username.addEventListener('input', function () {
    username.value = username.value.replace(/[^A-Za-z0-9._-]/g, '').toLowerCase();
  });

  form.addEventListener('submit', async function (e) {
    e.preventDefault();
    addrHint.classList.remove('err');

    var user = username.value.trim();
    var domain = domainSel.value;
    var pass = password.value;
    var label = labelInput.value.trim();

    if (user.length < 3) { addrHint.textContent = 'Username must be at least 3 characters.'; addrHint.classList.add('err'); return; }
    if (pass.length < 6) { UI.toast('Password must be at least 6 characters', 'err'); return; }
    if (!domain) { UI.toast('Pick a domain', 'err'); return; }

    var address = user + '@' + domain;
    setLoading(true, 'Creating mailbox…');

    try {
      var acc = await Api.createAccount(address, pass, 0); /* 0 = never expires */
      setLoading(true, 'Signing in…');
      var session = await Api.getToken(address, pass);

      Store.add({
        address: address,
        password: pass,
        token: session.token,
        accountId: session.id || (acc && acc.id) || '',
        label: label || Store.defaultLabel(address),
        createdAt: (acc && acc.createdAt) || new Date().toISOString()
      });

      UI.toast('Mailbox created — welcome to DakotaMail!');
      form.reset();
      setTimeout(function () { window.location.href = 'inbox.html'; }, 500);
    } catch (err) {
      setLoading(false);
      var msg = Api.friendly(err);
      if (err && err.status === 422 && /exist/i.test(err.message || '')) {
        msg = 'That address already exists — try another name or sign in.';
      }
      UI.toast(msg, 'err');
    }
  });
})();
