/* DakotaMail — login flow */
(function () {
  'use strict';

  Store.initTheme();

  var form = document.getElementById('loginForm');
  var address = document.getElementById('address');
  var password = document.getElementById('password');
  var labelInput = document.getElementById('label');
  var btn = document.getElementById('loginBtn');
  var eyeBtn = document.getElementById('eyeBtn');

  document.getElementById('themeBtn').addEventListener('click', function () {
    Store.setTheme(Store.theme() === 'dark' ? 'light' : 'dark');
  });

  eyeBtn.addEventListener('click', function () {
    var show = password.type === 'password';
    password.type = show ? 'text' : 'password';
    eyeBtn.textContent = show ? '🙈' : '👁';
  });

  /* prefill from ?address= */
  try {
    var params = new URLSearchParams(window.location.search);
    if (params.get('address')) address.value = params.get('address');
    if (params.get('expired')) UI.toast('Session expired — sign in again', 'err');
  } catch (e) {}

  form.addEventListener('submit', async function (e) {
    e.preventDefault();
    var addr = address.value.trim();
    var pass = password.value;
    if (!addr || !pass) return;

    btn.disabled = true;
    btn.innerHTML = '<span class="spin"></span> Signing in…';

    try {
      var session = await Api.getToken(addr, pass);
      var accountId = session.id || '';
      try {
        var me = await Api.me(session.token);
        accountId = me.id || accountId;
      } catch (e) { /* optional */ }

      var existing = Store.get(addr);
      Store.add({
        address: addr,
        password: pass,
        token: session.token,
        accountId: accountId,
        label: labelInput.value.trim() || (existing && existing.label) || Store.defaultLabel(addr),
        createdAt: (existing && existing.createdAt) || new Date().toISOString()
      });

      UI.toast('Signed in');
      setTimeout(function () { window.location.href = 'inbox.html'; }, 350);
    } catch (err) {
      btn.disabled = false;
      btn.textContent = 'Sign in →';
      UI.toast(Api.friendly(err), 'err');
    }
  });
})();
