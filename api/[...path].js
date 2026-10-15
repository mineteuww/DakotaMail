/**
 * DakotaMail — compatibility route so /api/<path> also works
 * (the app calls /api/mail?path=..., see mail.js).
 */
module.exports = require('./mail.js');
