// Dry run of the sheet-drawing code with a fake Google Sheets (catches code errors, not layout).
var calls = 0, writes = [];
function fake(path) {
  return new Proxy(function () {}, {
    get: function (t, k) {
      if (k === 'getValues') return function () { return [[]]; };
      if (k === 'getMaxRows') return function () { return 1000; };
      if (k === 'getMaxColumns') return function () { return 26; };
      if (k === 'getBandings') return function () { return []; };
      if (k === 'getSheetId') return function () { return 1; };
      if (k === 'getUrl') return function () { return 'https://example.com/s'; };
      if (k === 'getSheetByName') return function () { return fake('sheet'); };
      if (k === 'setValues') return function (v) { writes.push(v); calls++; return fake(path); };
      if (k === 'setValue') return function (v) { writes.push([[v]]); calls++; return fake(path); };
      return function () { calls++; return fake(path + '.' + String(k)); };
    },
    apply: function () { return fake(path); }
  });
}
var SpreadsheetApp = { getActive: function () { return fake('ss'); }, BorderStyle: {}, BandingTheme: {}, WrapStrategy: {} };
var D = SAMPLE_DATA;
lbReadEntries = function () { return D.entries.map(function (r, i) { return { row: i + 3, id: r[0], liveSince: r[2], channel: r[3], campaign: r[5], adset: r[6], ad: r[7], category: r[8], what: r[9], why: r[10], judgeBy: r[11], before: r[12], owner: r[13], reviewer: r[14], status: r[15] }; }); };
lbReadCheckpoints = function () { var by = {}; return D.checkpoints.map(function (r, i) { var c = { row: i + 3, entryId: r[0], name: r[1], step: lbStep(r[1]), days: r[2], metricNow: r[3], trend: r[4], reviewedOn: r[5], reminderSent: r[6], followUpSent: '', changeAfter: r[7], due: r[8] }; return c; }); };
lbReadSettings = function () { return { demoToday: '2026-11-02', handles: {}, defaults: {} }; };
var st = refreshBoards();
var flat = JSON.stringify(writes);
var boardOut = ['Changes logged', '39%', 'Biggest wins', 'Waiting on a review', 'PL-0036', '👤 Exec 2 · 3 checkpoints', '● Today', '⏰ Late 4 working days'].map(function (w) {
  return (flat.indexOf(w) >= 0 ? 'PASS ' : 'FAIL ') + 'board shows "' + w + '"';
});
var shown = '', posted = [], props = {};
SpreadsheetApp.getUi = function () { return { alert: function () { return 'OK'; }, Button: { OK: 'OK' }, ButtonSet: {}, showModalDialog: function (h) { shown = h.html; } }; };
SpreadsheetApp.newDataValidation = function () { return fake('dv'); };
SpreadsheetApp.newConditionalFormatRule = function () { return fake('cf'); };
SpreadsheetApp.flush = function () {};
var PropertiesService = { getScriptProperties: function () { return { getProperty: function (k) { return props[k] || null; }, setProperty: function (k, v) { props[k] = v; }, deleteProperty: function (k) { delete props[k]; } }; } };
var HtmlService = { createHtmlOutput: function (h) { return { html: h, setWidth: function () { return this; }, setHeight: function () { return this; } }; } };
var Utilities = { formatDate: function () { return '12:30'; }, sleep: function () {} };
var LockService = { getScriptLock: function () { return { tryLock: function () { return true; }, releaseLock: function () {} }; } };
var UrlFetchApp = { fetch: function (u, o) { posted.push(JSON.parse(o.payload).content); return { getResponseCode: function () { return 204; } }; } };
lbReadFeed = function () { return lbFeedIndex(lbFeedRows(SAMPLE_DATA)); };
lbReadSettings = function () { return { demoToday: '2026-11-02', handles: {}, defaults: {}, followUp: true, followUpDays: 2, digest: true, weekdays: true }; };
var out = [];
setupLogbook(); out.push('PASS setupLogbook ran');
previewToday();
out.push((shown.indexOf('3 messages would go out (1 reminder, 1 follow-up, 1 Monday digest)') >= 0 ? 'PASS' : 'FAIL') + ' preview counts 3 messages');
props[LB_WEBHOOK_KEY] = 'https://discord.com/api/webhooks/x/y';
sendToday();
out.push((posted.length === 3 ? 'PASS' : 'FAIL') + ' send posts 3 messages: ' + posted.map(function (p) { return p.split('\n')[0]; }).join(' | '));
out.push((props[LB_DIGEST_KEY] === '2026-11-02' ? 'PASS' : 'FAIL') + ' digest marked as sent');
posted = []; previewToday();
out.push((shown.indexOf('no Monday digest') >= 0 ? 'PASS' : 'FAIL') + ' digest not offered twice');
boardOut.concat(out).join(String.fromCharCode(10));
