/* DakotaMail — shared UI helpers: toasts, modal, clipboard, code extraction, time */
(function (global) {
  'use strict';

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  var UI = {
    el: el,

    ensureToasts: function () {
      var t = document.querySelector('.toasts');
      if (!t) { t = el('div', 'toasts'); document.body.appendChild(t); }
      return t;
    },

    toast: function (message, type) {
      var host = UI.ensureToasts();
      var node = el('div', 'toast ' + (type || 'ok'), message);
      host.appendChild(node);
      setTimeout(function () {
        node.classList.add('out');
        setTimeout(function () { node.remove(); }, 260);
      }, 2600);
    },

    copy: async function (text, what) {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text);
        } else {
          var ta = document.createElement('textarea');
          ta.value = text;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          ta.remove();
        }
        UI.toast((what || 'Copied') + ' copied');
      } catch (e) {
        UI.toast('Could not copy', 'err');
      }
    },

    /* simple confirm modal */
    confirm: function (opts) {
      return new Promise(function (resolve) {
        var overlay = document.createElement('div');
        overlay.className = 'modal';
        var dialog = el('div', 'dialog');
        dialog.appendChild(el('h3', null, opts.title || 'Are you sure?'));
        dialog.appendChild(el('p', null, opts.message || ''));
        var actions = el('div', 'actions');
        var cancel = el('button', 'btn btn-ghost', opts.cancelText || 'Cancel');
        var ok = el('button', 'btn ' + (opts.danger ? 'btn-danger' : 'btn-primary'), opts.okText || 'Confirm');
        actions.appendChild(cancel);
        actions.appendChild(ok);
        dialog.appendChild(actions);
        overlay.appendChild(dialog);
        document.body.appendChild(overlay);
        requestAnimationFrame(function () { overlay.classList.add('show'); });

        function close(result) {
          overlay.classList.remove('show');
          setTimeout(function () { overlay.remove(); }, 240);
          resolve(result);
        }
        cancel.addEventListener('click', function () { close(false); });
        ok.addEventListener('click', function () { close(true); });
        overlay.addEventListener('click', function (e) { if (e.target === overlay) close(false); });
      });
    },

    /* prompt modal with an input */
    prompt: function (opts) {
      return new Promise(function (resolve) {
        var overlay = document.createElement('div');
        overlay.className = 'modal';
        var dialog = el('div', 'dialog');
        dialog.appendChild(el('h3', null, opts.title || 'Edit'));
        if (opts.message) dialog.appendChild(el('p', null, opts.message));
        var input = el('input', 'input');
        input.type = 'text';
        input.placeholder = opts.placeholder || '';
        input.value = opts.value || '';
        var hint = el('div', 'hint', opts.hint || '');
        dialog.appendChild(input);
        dialog.appendChild(hint);
        var actions = el('div', 'actions');
        var cancel = el('button', 'btn btn-ghost', 'Cancel');
        var ok = el('button', 'btn btn-primary', opts.okText || 'Save');
        actions.appendChild(cancel);
        actions.appendChild(ok);
        dialog.appendChild(actions);
        overlay.appendChild(dialog);
        document.body.appendChild(overlay);
        requestAnimationFrame(function () {
          overlay.classList.add('show');
          input.focus();
          input.select();
        });

        function submit() {
          var v = input.value.trim();
          if (opts.required && !v) { hint.textContent = 'This field is required'; hint.classList.add('err'); return; }
          close(v || null);
        }
        function close(result) {
          overlay.classList.remove('show');
          setTimeout(function () { overlay.remove(); }, 240);
          resolve(result);
        }
        cancel.addEventListener('click', function () { close(null); });
        ok.addEventListener('click', submit);
        input.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); });
        overlay.addEventListener('click', function (e) { if (e.target === overlay) close(null); });
      });
    },

    timeAgo: function (iso) {
      var d = new Date(iso);
      if (isNaN(d)) return '';
      var diff = Math.max(0, (Date.now() - d.getTime()) / 1000);
      if (diff < 60) return 'just now';
      if (diff < 3600) return Math.floor(diff / 60) + 'm ago';
      if (diff < 86400) return Math.floor(diff / 3600) + 'h ago';
      if (diff < 604800) return Math.floor(diff / 86400) + 'd ago';
      return d.toLocaleDateString();
    },

    stripHtml: function (html) {
      var s = String(html || '').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<script[\s\S]*?<\/script>/gi, ' ');
      var div = document.createElement('div');
      div.innerHTML = s;
      return (div.textContent || '').replace(/\s+/g, ' ').trim();
    },

    /* find the most likely verification code in a message */
    extractCode: function (msg) {
      var parts = [];
      if (msg.subject) parts.push(msg.subject);
      if (msg.text) parts.push(msg.text);
      var htmlArr = Array.isArray(msg.html) ? msg.html : (msg.html ? [msg.html] : []);
      for (var i = 0; i < htmlArr.length; i++) parts.push(UI.stripHtml(htmlArr[i]));
      var blob = parts.join('\n');

      var patterns = [
        /\b(?:code|otp|pin|token|password|verification|verify|confirmation|confirm|security|login|2fa|mfa|one[-\s]?time)\b[\s\S]{0,30}?(\d{4,8})\b/i,
        /\b(\d{3})[-\s](\d{3})\b/,
        /\b(\d{6})\b/,
        /\b(\d{4,8})\b/
      ];

      for (var p = 0; p < patterns.length; p++) {
        var m = blob.match(patterns[p]);
        if (m) {
          if (m.length > 2 && m[2]) return (m[1] + m[2]);
          return m[1];
        }
      }
      return null;
    },

    sanitizeSrcdoc: function (html) {
      return String(html || '')
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/\son\w+\s*=\s*"[^"]*"/gi, '')
        .replace(/\son\w+\s*=\s*'[^']*'/gi, '')
        .replace(/\son\w+\s*=\s*[^\s>]+/gi, '');
    },

    /* swipe-to-close for the viewer panel */
    attachSwipeClose: function (panel, onClosed) {
      var startX = 0, startY = 0, dx = 0, active = false, horizontal = false;

      panel.addEventListener('touchstart', function (e) {
        if (e.touches.length !== 1) return;
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
        dx = 0;
        active = true;
        horizontal = false;
      }, { passive: true });

      panel.addEventListener('touchmove', function (e) {
        if (!active || e.touches.length !== 1) return;
        var x = e.touches[0].clientX;
        var y = e.touches[0].clientY;
        var ddx = x - startX;
        var ddy = y - startY;
        if (!horizontal) {
          if (Math.abs(ddx) > Math.abs(ddy) + 6) horizontal = true;
          else if (Math.abs(ddy) > 10) { active = false; return; }
        }
        if (!horizontal) return;
        dx = ddx > 0 ? ddx : ddx * .3;
        panel.classList.add('dragging');
        panel.style.transform = 'translateX(' + Math.max(0, dx) + 'px)';
      }, { passive: true });

      panel.addEventListener('touchend', function () {
        if (!active) return;
        active = false;
        panel.classList.remove('dragging');
        panel.style.transform = '';
        if (horizontal && dx > 90 && onClosed) onClosed();
      });
    }
  };

  global.UI = UI;
})(window);
