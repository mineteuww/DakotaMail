/* DakotaMail — API client, talks to the local /api proxy which forwards to api.duckmail.sbs */
(function (global) {
  'use strict';

  function ApiError(message, status, data) {
    this.name = 'ApiError';
    this.message = message || 'Request failed';
    this.status = status || 0;
    this.data = data || null;
  }
  ApiError.prototype = Object.create(Error.prototype);

  function friendly(err) {
    if (!err) return 'Unknown error';
    if (err.status === 0) return 'Network error — check your connection';
    if (err.status === 401) return 'Invalid address or password';
    if (err.status === 422) return err.message || 'Validation failed (username ≥ 3 chars, password ≥ 6 chars)';
    if (err.status === 429) return 'Rate limited by DuckMail — wait a moment and retry';
    if (err.status === 409) return 'That address already exists — try logging in or pick another name';
    return err.message || ('Error ' + err.status);
  }

  /* Proxy URL builder: /api/mail?path=<path>&<query> (server = api/mail.js) */
  function buildUrl(path) {
    var p = String(path || '').replace(/^\/+/, '');
    var qs = '';
    var qi = p.indexOf('?');
    if (qi >= 0) {
      qs = p.slice(qi + 1);
      p = p.slice(0, qi);
    }
    var url = '/api/mail?path=' + encodeURIComponent(p);
    if (qs) url += '&' + qs;
    return url;
  }

  async function request(path, opts) {
    opts = opts || {};
    var method = (opts.method || 'GET').toUpperCase();
    var headers = { 'Accept': 'application/json' };
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
    if (opts.token) headers['Authorization'] = 'Bearer ' + opts.token;

    var url = buildUrl(path);
    var res;
    try {
      res = await fetch(url, {
        method: method,
        headers: headers,
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined
      });
    } catch (e) {
      throw new ApiError('Network error', 0, null);
    }

    var text = '';
    try { text = await res.text(); } catch (e) { /* empty */ }
    var data = null;
    if (text) {
      try { data = JSON.parse(text); } catch (e) { data = text; }
    }

    if (!res.ok) {
      var msg = (data && (data.message || data.error)) || ('Request failed (' + res.status + ')');
      throw new ApiError(msg, res.status, data);
    }
    return data;
  }

  var Api = {
    request: request,
    friendly: friendly,

    listDomains: function () {
      return request('domains?page=1');
    },

    createAccount: function (address, password, expiresIn) {
      return request('accounts', {
        method: 'POST',
        body: {
          address: address,
          password: password,
          expiresIn: expiresIn === undefined ? 0 : expiresIn
        }
      });
    },

    getToken: function (address, password) {
      return request('token', { method: 'POST', body: { address: address, password: password } });
    },

    me: function (token) {
      return request('me', { token: token });
    },

    listMessages: function (token, page) {
      return request('messages?page=' + (page || 1), { token: token });
    },

    getMessage: function (token, id) {
      return request('messages/' + encodeURIComponent(id), { token: token });
    },

    markSeen: function (token, id) {
      return request('messages/' + encodeURIComponent(id), { method: 'PATCH', body: { seen: true }, token: token });
    },

    deleteMessage: function (token, id) {
      return request('messages/' + encodeURIComponent(id), { method: 'DELETE', token: token });
    },

    getSource: function (token, id) {
      return request('sources/' + encodeURIComponent(id), { token: token });
    },

    deleteAccount: function (token, accountId) {
      return request('accounts/' + encodeURIComponent(accountId), { method: 'DELETE', token: token });
    },

    /* binary download through the proxy (attachments / raw source) */
    download: async function (path, token, filename) {
      var headers = {};
      if (token) headers['Authorization'] = 'Bearer ' + token;
      var res = await fetch(buildUrl(path), { headers: headers });
      if (!res.ok) throw new ApiError('Download failed (' + res.status + ')', res.status, null);
      var blob = await res.blob();
      var a = document.createElement('a');
      var objectUrl = URL.createObjectURL(blob);
      a.href = objectUrl;
      a.download = filename || 'attachment';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(objectUrl); }, 4000);
    }
  };

  global.Api = Api;
  global.ApiError = ApiError;
})(window);
