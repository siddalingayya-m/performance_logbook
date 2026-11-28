// Performance Logbook · the reminder bot (reads the sheet, posts to chat, stamps the sheet).

var LB_WEBHOOK_KEY = 'LOGBOOK_WEBHOOK';
var LB_DIGEST_KEY = 'LOGBOOK_DIGEST_SENT_FOR';   // the 'today' a Monday digest was last sent for

// ---------- read the sheet
function lbTz() { return SpreadsheetApp.getActive().getSpreadsheetTimeZone(); }
function lbCellIso(v) {
  if (v instanceof Date) return Utilities.formatDate(v, lbTz(), 'yyyy-MM-dd');
  var s = String(v == null ? '' : v).trim();
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : '';
}
function lbRows(name, width) {
  var sh = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sh) throw new Error('Tab "' + name + '" is missing. Run 📒 Logbook → Rebuild the sheet.');
  var n = sh.getLastRow() - LB_FIRST_ROW + 1;
  return { sheet: sh, values: n > 0 ? sh.getRange(LB_FIRST_ROW, 1, n, width).getValues() : [] };
}
function lbReadEntries() {
  var t = lbRows(LOGBOOK.tabs.entries, LOGBOOK.entryColumns.length);
  return t.values.map(function (r, i) {
    return { row: LB_FIRST_ROW + i, id: String(r[0]).trim(), loggedOn: lbCellIso(r[1]), liveSince: lbCellIso(r[2]), channel: r[3],
      campaign: String(r[4]).trim(), adset: r[5], ad: r[6], category: r[7], what: r[8], why: r[9], judgeBy: r[10],
      before: r[11], owner: r[12], reviewer: r[13], status: String(r[14]).trim() };
  }).filter(function (e) { return e.id; });
}
function lbReadCheckpoints() {
  var t = lbRows(LOGBOOK.tabs.checkpoints, LOGBOOK.checkpointColumns.length);
  return t.values.map(function (r, i) {
    return { row: LB_FIRST_ROW + i, entryId: String(r[0]).trim(), name: r[1], step: +r[2] || lbStep(r[1]), days: r[3],
      due: lbCellIso(r[4]), metricNow: r[5], trend: r[6], reviewedOn: r[7], reminderSent: r[8], followUpSent: r[9], changeAfter: r[10] };
  }).filter(function (c) { return c.entryId; });
}
function lbReadFeed() {
  var t = lbRows(LOGBOOK.tabs.feed, LOGBOOK.feedColumns.length);
  return lbFeedIndex(t.values.map(function (r) { r[0] = lbCellIso(r[0]); return r; }));
}
function lbReadSettings() {
  var sh = SpreadsheetApp.getActive().getSheetByName(LOGBOOK.tabs.settings);
  var vals = sh.getRange(4, 1, Object.keys(LB_SETTING_ROWS).length, 2).getValues(), byLabel = {}, s = {};
  vals.forEach(function (r) { byLabel[r[0]] = r[1]; });
  Object.keys(LB_SETTING_ROWS).forEach(function (k) { s[k] = byLabel[LB_SETTING_ROWS[k][0]]; });
  s.demoToday = lbCellIso(s.demoToday);
  s.hour = Math.max(0, Math.min(23, parseInt(s.hour, 10) || 12));
  s.timeZone = String(s.timeZone || 'Asia/Kolkata');
  s.handles = {};
  sh.getRange(4, 5, 20, 4).getValues().forEach(function (r) {
    var h = String(r[3]).trim();
    if (r[0] && h) s.handles[r[0]] = /^\d+$/.test(h) ? '<@' + h + '>' : h; // a bare Discord user id becomes a mention
  });
  s.defaults = {};
  sh.getRange(4, 10, 40, 3).getValues().forEach(function (r) { if (r[0]) s.defaults[r[0]] = [+r[1] || 14, Math.max(1, Math.min(3, +r[2] || 2))]; });
  return s;
}
function lbToday(s) { return s.demoToday || Utilities.formatDate(new Date(), lbTz(), 'yyyy-MM-dd'); }

// ---------- build today's messages (no changes to the sheet)
function lbPrepare() {
  var ss = SpreadsheetApp.getActive(), s = lbReadSettings(), today = lbToday(s);
  var webhook = PropertiesService.getScriptProperties().getProperty(LB_WEBHOOK_KEY) || '';
  var style = /hooks\.slack\.com/.test(webhook) ? 'slack' : webhook ? 'discord' : 'plain';
  var entriesSheet = ss.getSheetByName(LOGBOOK.tabs.entries);
  var entries = lbReadEntries(), checkpoints = lbReadCheckpoints();
  var plan = lbPlanReminders(entries, checkpoints, today);
  var followUps = s.followUp === true ? lbPlanFollowUps(entries, checkpoints, today, Math.max(1, parseInt(s.followUpDays, 10) || 2)) : [];
  var feed = (plan.length || followUps.length) ? lbReadFeed() : null;
  plan.concat(followUps).forEach(function (p) {
    p.now = lbMetricNow(feed, p.entry, p.cp.due);
    p.link = ss.getUrl() + '#gid=' + entriesSheet.getSheetId() + '&range=A' + p.entry.row;
    p.text = lbBuildMessage(p, p.now, { handles: s.handles, link: p.link, style: style });
    p.preview = lbBuildMessage(p, p.now, { handles: s.handles, link: '', style: 'plain' });
  });
  var digest = null;
  var isMonday = new Date(lbDay(today) * 86400000).getUTCDay() === 1;
  if (s.digest === true && isMonday) {
    var stats = lbStats(entries, checkpoints, today), weekSheet = ss.getSheetByName(LOGBOOK.tabs.thisWeek);
    var link = weekSheet ? ss.getUrl() + '#gid=' + weekSheet.getSheetId() : '';
    digest = { text: lbBuildDigest(stats, { handles: s.handles, link: link, style: style }),
      preview: lbBuildDigest(stats, { handles: s.handles, link: '', style: 'plain' }),
      alreadySent: PropertiesService.getScriptProperties().getProperty(LB_DIGEST_KEY) === today };
  }
  return { settings: s, today: today, webhook: webhook, style: style, plan: plan, followUps: followUps, digest: digest,
    skipDay: s.weekdays === true && !lbIsWeekday(today) };
}
function lbCountToSend(x) { return x.plan.length + x.followUps.length + (x.digest && !x.digest.alreadySent ? 1 : 0); }

// ---------- menu: preview
function previewToday() {
  var x = lbPrepare();
  var n = lbCountToSend(x);
  var head = 'Today = ' + lbNiceDate(x.today) + (x.settings.demoToday ? ' (demo date from Settings)' : '') +
    ' · ' + n + ' message' + (n === 1 ? '' : 's') + ' would go out (' + x.plan.length + ' reminder' + (x.plan.length === 1 ? '' : 's') +
    ', ' + x.followUps.length + ' follow-up' + (x.followUps.length === 1 ? '' : 's') + ', ' + (x.digest && !x.digest.alreadySent ? '1' : 'no') + ' Monday digest)' +
    (x.skipDay ? ' · but today is a weekend, so the daily run would wait for Monday' : '') +
    ' · chat: ' + (x.webhook ? (x.style === 'slack' ? 'Slack' : 'Discord') + ' connected' : 'not connected yet');
  var parts = x.plan.map(function (p) { return p.preview; })
    .concat(x.followUps.map(function (p) { return p.preview; }))
    .concat(x.digest && !x.digest.alreadySent ? [x.digest.preview] : []);
  var body = parts.length ? parts.join('\n\n────────────\n\n')
    : 'Nothing to send. Every checkpoint up to today is reviewed, reminded or already followed up.';
  var html = '<div style="font-family:Lexend,Arial,sans-serif;font-size:12px;color:#1B2B3A">' + lbEsc(head) + '</div>' +
    '<pre style="font-family:Menlo,Consolas,monospace;font-size:12px;line-height:1.5;background:#F4F1EA;border-left:4px solid #0F766E;padding:12px;white-space:pre-wrap">' +
    lbEsc(body) + '</pre><div style="font-family:Arial;font-size:11px;color:#5B6B7A">Preview only: nothing was sent and the sheet was not changed.</div>';
  SpreadsheetApp.getUi().showModalDialog(HtmlService.createHtmlOutput(html).setWidth(720).setHeight(520), '👀 Today\'s reminders');
}
function lbEsc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

// ---------- menu: send now
function sendToday() {
  var ui = SpreadsheetApp.getUi(), x = lbPrepare();
  if (!x.webhook) { ui.alert('Chat is not connected', 'Use 📒 Logbook → Connect chat first. Until then, Preview shows what would be sent.', ui.ButtonSet.OK); return; }
  if (!lbCountToSend(x)) { ui.alert('Nothing to send', 'Nothing is waiting on ' + lbNiceDate(x.today) + ': every checkpoint up to today is reviewed, reminded or already followed up.', ui.ButtonSet.OK); return; }
  var r = lbSend(x);
  ui.alert('Messages sent', r.sent + ' sent' + (r.failed.length ? ', ' + r.failed.length + ' failed: ' + r.failed.join('; ') : '') + '.', ui.ButtonSet.OK);
}

// ---------- the daily trigger
function dailyRun() {
  var x = lbPrepare();
  if (x.skipDay) { console.log('Weekend: skipped.'); return; }
  if (!x.webhook) { console.log('No webhook saved: nothing sent.'); refreshBoards(); return; }
  var r = lbSend(x);
  console.log(r.sent + ' sent, ' + r.failed.length + ' failed ' + r.failed.join('; '));
}

// post each message, then stamp the sheet so it never repeats
function lbSend(x) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('Another run is in progress. Try again in a minute.');
  try {
    var ss = SpreadsheetApp.getActive(), cpSheet = ss.getSheetByName(LOGBOOK.tabs.checkpoints), enSheet = ss.getSheetByName(LOGBOOK.tabs.entries);
    var sent = 0, failed = [], first = true;
    var stamp = function () { return x.today + ' ' + Utilities.formatDate(new Date(), lbTz(), 'HH:mm'); };
    var post = function (text, label) {
      if (!first) Utilities.sleep(700); // stay well inside chat rate limits
      first = false;
      var res = lbPost(x.webhook, x.style, text);
      if (!res.ok) failed.push(label + ' (' + res.code + ')'); else sent++;
      return res.ok;
    };
    x.plan.forEach(function (p) {
      if (!post(p.text, p.entry.id)) return;
      cpSheet.getRange(p.cp.row, 9).setValue(stamp());
      if (!p.cp.metricNow && p.now) cpSheet.getRange(p.cp.row, 6).setValue(p.now.text);
      if (LOGBOOK.openStatuses.indexOf(p.entry.status) >= 0) enSheet.getRange(p.entry.row, 15).setValue('Check due');
      SpreadsheetApp.flush();
    });
    x.followUps.forEach(function (p) {
      if (!post(p.text, p.entry.id + ' follow-up')) return;
      cpSheet.getRange(p.cp.row, 10).setValue(stamp());
      if (!p.cp.metricNow && p.now) cpSheet.getRange(p.cp.row, 6).setValue(p.now.text);
      SpreadsheetApp.flush();
    });
    if (x.digest && !x.digest.alreadySent && post(x.digest.text, 'Monday digest')) {
      PropertiesService.getScriptProperties().setProperty(LB_DIGEST_KEY, x.today);
    }
    try { refreshBoards(); } catch (err) { console.log('Board refresh failed: ' + err); }
    return { sent: sent, failed: failed };
  } finally { lock.releaseLock(); }
}

// ---------- simple triggers: refresh the boards when something they show changes
function onEdit(e) {
  try {
    if (!e || !e.range) return;
    var name = e.range.getSheet().getName(), col = e.range.getColumn(), lastCol = e.range.getLastColumn(), row = e.range.getRow();
    var touches = function (c) { return col <= c && lastCol >= c; };
    if (name === LOGBOOK.tabs.thisWeek && col === 1 && lastCol === 1 && row >= LB_FIRST_ROW) {
      if (lbOnThisWeekTick(e)) refreshBoards();
    } else if ((name === LOGBOOK.tabs.entries && row >= LB_FIRST_ROW && (touches(15) || touches(13) || touches(8) || touches(4))) ||
               (name === LOGBOOK.tabs.checkpoints && row >= LB_FIRST_ROW && (touches(1) || touches(2) || touches(4) || touches(8)))) {
      refreshBoards();
    }
  } catch (err) { console.log('onEdit: ' + err); }
}
function lbPost(url, style, text) {
  var body = style === 'slack' ? { text: text } : { content: text, allowed_mentions: { parse: ['users'] } };
  try {
    var r = UrlFetchApp.fetch(url, { method: 'post', contentType: 'application/json', payload: JSON.stringify(body), muteHttpExceptions: true });
    var code = r.getResponseCode();
    return { ok: code >= 200 && code < 300, code: code };
  } catch (err) { return { ok: false, code: String(err.message || err).slice(0, 60) }; }
}

// ---------- menu: connect chat
function connectChat() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('🔗 Connect chat', 'Paste a Discord or Slack incoming-webhook link for your own test channel. It is stored privately in this script, never in the sheet.', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var url = r.getResponseText().trim();
  if (!/^https:\/\/(discord\.com|discordapp\.com|ptb\.discord\.com|canary\.discord\.com)\/api\/webhooks\/|^https:\/\/hooks\.slack\.com\/services\//.test(url)) {
    ui.alert('That does not look like a Discord or Slack webhook link. Nothing was saved.'); return;
  }
  var style = /hooks\.slack\.com/.test(url) ? 'slack' : 'discord';
  var test = lbPost(url, style, LOGBOOK.msg.icon + ' ' + LOGBOOK.name + ' is connected. Checkpoint reminders will appear here.');
  if (!test.ok) { ui.alert('The test message failed (' + test.code + '). Check the link and try again. Nothing was saved.'); return; }
  PropertiesService.getScriptProperties().setProperty(LB_WEBHOOK_KEY, url);
  lbSettingCell('webhook').setValue('Connected ✓ (' + (style === 'slack' ? 'Slack' : 'Discord') + ')');
  ui.alert('Connected. A test message was posted to your channel.');
}
function lbSettingCell(key) {
  var sh = SpreadsheetApp.getActive().getSheetByName(LOGBOOK.tabs.settings);
  var labels = sh.getRange(4, 1, Object.keys(LB_SETTING_ROWS).length, 1).getValues();
  for (var i = 0; i < labels.length; i++) if (labels[i][0] === LB_SETTING_ROWS[key][0]) return sh.getRange(4 + i, 2);
  throw new Error('Setting "' + LB_SETTING_ROWS[key][0] + '" not found on the Settings tab.');
}

// ---------- menu: daily trigger on / off
function turnOnDailyRun() {
  var s = lbReadSettings();
  lbRemoveTriggers();
  ScriptApp.newTrigger('dailyRun').timeBased().everyDays(1).atHour(s.hour).nearMinute(0).inTimezone(s.timeZone).create();
  SpreadsheetApp.getUi().alert('⏰ Daily run is on: every day around ' + s.hour + ':00 (' + s.timeZone + ')' + (s.weekdays === true ? ', weekdays only.' : '.') +
    (s.demoToday ? '\n\nNote: Settings has a demo "today" (' + lbNiceDate(s.demoToday) + '), so each run uses that date. Clear it to use the real date.' : ''));
}
function turnOffDailyRun() {
  var n = lbRemoveTriggers();
  SpreadsheetApp.getUi().alert(n ? '⏹️ Daily run is off.' : 'The daily run was not on.');
}
function lbRemoveTriggers() {
  var n = 0;
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'dailyRun') { ScriptApp.deleteTrigger(t); n++; } });
  return n;
}

// ---------- menu: add checkpoints for the selected entry
function addCheckpointsForSelectedEntry() {
  var ui = SpreadsheetApp.getUi(), ss = SpreadsheetApp.getActive(), sh = ss.getActiveSheet();
  if (sh.getName() !== LOGBOOK.tabs.entries) { ui.alert('Click any cell in an entry\'s row on the 📘 Entries tab first.'); return; }
  var row = ss.getActiveRange().getRow();
  var e = lbReadEntries().filter(function (x) { return x.row === row; })[0];
  if (!e) { ui.alert('That row has no Entry ID.'); return; }
  if (!e.liveSince) { ui.alert(e.id + ' needs a "Live since" date first.'); return; }
  var existing = lbReadCheckpoints().filter(function (c) { return c.entryId === e.id; });
  if (existing.length) { ui.alert(e.id + ' already has ' + existing.length + ' checkpoint(s). Edit them on the ⏱️ Checkpoints tab.'); return; }
  var s = lbReadSettings(), d = s.defaults[e.category] || [14, 2];
  var names = d[1] === 3 ? LOGBOOK.checkpointNames : d[1] === 2 ? ['Checkpoint 1', 'Final Check'] : ['Final Check'];
  var cp = ss.getSheetByName(LOGBOOK.tabs.checkpoints);
  var ids = cp.getRange(LB_FIRST_ROW, 1, Math.max(1, cp.getMaxRows() - LB_FIRST_ROW + 1), 1).getValues();
  var at = LB_FIRST_ROW;
  for (var i = ids.length - 1; i >= 0; i--) if (String(ids[i][0]).trim()) { at = LB_FIRST_ROW + i + 1; break; }
  lbEnsureRows(cp, at + names.length);
  cp.getRange(at, 1, names.length, 2).setValues(names.map(function (n) { return [e.id, n]; }));
  cp.getRange(at, 4, names.length, 1).setValues(names.map(function () { return [d[0]]; }));
  if (!cp.getRange(at, 5).getFormula()) lbCheckpointFormulas(cp, at, names.length);
  SpreadsheetApp.flush();
  var dues = cp.getRange(at, 5, names.length, 1).getValues().map(function (r, k) { return names[k] + ': ' + lbNiceDate(lbCellIso(r[0])); });
  ss.setActiveSheet(cp); cp.setActiveRange(cp.getRange(at, 1, names.length, 4));
  ui.alert('➕ Added ' + names.length + ' checkpoint(s) for ' + e.id, dues.join('\n') + '\n\n' + d[0] + ' days each, from Settings (' + (e.category || 'no category') + '). Change "Days after previous" to move a date.', ui.ButtonSet.OK);
}
