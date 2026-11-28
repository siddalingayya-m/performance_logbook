// Performance Logbook · builds the whole sheet from the bundled sample data.
// Run "setupLogbook" once (or use the 📒 Logbook menu → Rebuild the sheet).

var LB_FIRST_ROW = 3;        // row 1 = title, row 2 = headers, data from row 3
var LB_SPARE_ROWS = 200;     // empty rows below the sample data, ready with formulas and dropdowns
var LB_SETTING_ROWS = {      // Settings tab: label in column A, value in column B
  demoToday: ['Demo "today"', '2026-11-02', 'The bot treats this date as today. Clear it to use the real date.'],
  hour: ['Reminder hour', 12, 'Hour of the day (24-hour clock, India time) the daily run starts.'],
  weekdays: ['Weekdays only', true, 'No run on Saturday or Sunday. A weekend checkpoint goes out on Monday.'],
  followUp: ['Overdue follow-up', true, 'One nudge, cc the reviewer, when a reminded checkpoint is still not reviewed.'],
  followUpDays: ['Follow-up after (working days)', 2, 'How many working days to wait before the nudge.'],
  digest: ['Monday digest', true, 'Every Monday: this week\'s checkpoints by owner, anything still late, and the win rate.'],
  timeZone: ['Time zone', 'Asia/Kolkata', 'Used for dates and the daily run.'],
  webhook: ['Chat webhook', 'Not set', 'Kept private in Script Properties. Use the menu: 📒 Logbook → Connect chat.']
};

function onOpen() {
  SpreadsheetApp.getUi().createMenu('📒 Logbook')
    .addItem('👀 Preview today\'s reminders', 'previewToday')
    .addItem('📨 Send today\'s reminders now', 'sendToday')
    .addSeparator()
    .addItem('➕ Add checkpoints for the selected entry', 'addCheckpointsForSelectedEntry')
    .addItem('🔄 Refresh Scoreboard and This Week', 'refreshBoardsFromMenu')
    .addSeparator()
    .addItem('🔗 Connect chat (Discord or Slack webhook)', 'connectChat')
    .addItem('⏰ Turn on the daily run', 'turnOnDailyRun')
    .addItem('⏹️ Turn off the daily run', 'turnOffDailyRun')
    .addSeparator()
    .addItem('🧱 Rebuild the sheet from sample data', 'setupLogbook')
    .addToUi();
  try { refreshBoards(); } catch (err) { console.log('Board refresh on open skipped: ' + err); }
}

function setupLogbook() {
  var ss = SpreadsheetApp.getActive(), ui = SpreadsheetApp.getUi();
  if (ss.getSheetByName(LOGBOOK.tabs.entries)) {
    var ok = ui.alert('Rebuild the Logbook?', 'This replaces every Logbook tab with fresh sample data. Anything you typed in them will be lost.', ui.ButtonSet.OK_CANCEL);
    if (ok !== ui.Button.OK) return;
  }
  ss.setSpreadsheetTimeZone('Asia/Kolkata');
  ss.toast('Building tabs…', LOGBOOK.name, 30);
  var entries = lbFreshSheet(ss, LOGBOOK.tabs.entries, 0);
  var checkpoints = lbFreshSheet(ss, LOGBOOK.tabs.checkpoints, 1);
  var settings = lbFreshSheet(ss, LOGBOOK.tabs.settings, 4);
  var scoreboard = lbFreshSheet(ss, LOGBOOK.tabs.scoreboard, 2);
  var thisWeek = lbFreshSheet(ss, LOGBOOK.tabs.thisWeek, 3);
  var feed = lbFreshSheet(ss, LOGBOOK.tabs.feed, 5);
  lbBuildSettings(settings);
  lbBuildEntries(entries);
  lbBuildCheckpoints(checkpoints);
  lbBuildFeed(feed);
  PropertiesService.getScriptProperties().deleteProperty(LB_DIGEST_KEY);
  SpreadsheetApp.flush();
  refreshBoards();
  [entries, checkpoints, scoreboard, thisWeek, settings].forEach(function (sh, i) { ss.setActiveSheet(sh); ss.moveActiveSheet(i + 1); });
  ['Sheet1', 'Blad1', 'Feuille 1'].forEach(function (n) { var s = ss.getSheetByName(n); if (s && s.getLastRow() === 0) ss.deleteSheet(s); });
  ss.setActiveSheet(entries);
  ss.toast('Done. Try 📒 Logbook → Preview today\'s reminders.', LOGBOOK.name, 8);
}

// ---------- helpers
function lbFreshSheet(ss, name, index) {
  var old = ss.getSheetByName(name);
  var sheet = ss.insertSheet(name + ' (new)', index);
  if (old) ss.deleteSheet(old);
  sheet.setName(name);
  return sheet;
}
function lbStyleTop(sheet, title, headers, subCol) {
  sheet.getRange(1, 1).setValue(title[0]).setFontFamily(LOGBOOK.font).setFontSize(13).setFontWeight('bold').setFontColor(LOGBOOK.colours.title);
  sheet.getRange(1, subCol).setValue(title[1]).setFontFamily(LOGBOOK.font).setFontSize(10).setFontColor('#5B6B7A').setVerticalAlignment('middle');
  sheet.setRowHeight(1, 34);
  sheet.getRange(2, 1, 1, headers.length).setValues([headers])
    .setBackground(LOGBOOK.colours.ink).setFontColor(LOGBOOK.colours.inkText).setFontFamily(LOGBOOK.font)
    .setFontWeight('bold').setVerticalAlignment('middle').setWrap(true);
  sheet.setRowHeight(2, 40);
  sheet.setFrozenRows(2);
}
function lbEnsureRows(sheet, rows) { if (sheet.getMaxRows() < rows) sheet.insertRowsAfter(sheet.getMaxRows(), rows - sheet.getMaxRows()); }
function lbTrimCols(sheet, cols) { if (sheet.getMaxColumns() > cols) sheet.deleteColumns(cols + 1, sheet.getMaxColumns() - cols); }
function lbBand(sheet, rows, cols) {
  sheet.getRange(2, 1, rows + 1, cols).applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, true, false)
    .setHeaderRowColor(LOGBOOK.colours.ink).setFirstRowColor('#FFFFFF').setSecondRowColor(LOGBOOK.colours.band);
}
function lbList(values) { return SpreadsheetApp.newDataValidation().requireValueInList(values, true).setAllowInvalid(false).build(); }
function lbListFromRange(range) { return SpreadsheetApp.newDataValidation().requireValueInRange(range, true).setAllowInvalid(false).build(); }
function lbProtect(range, why) {
  var p = range.protect().setDescription(why);
  p.removeEditors(p.getEditors());
  if (p.canDomainEdit()) p.setDomainEdit(false);
}

// ---------- ⚙️ Settings
function lbBuildSettings(sh) {
  sh.getRange(1, 1).setValue(LOGBOOK.titles.settings[0]).setFontFamily(LOGBOOK.font).setFontSize(13).setFontWeight('bold').setFontColor(LOGBOOK.colours.title);
  sh.getRange(1, 3).setValue(LOGBOOK.titles.settings[1]).setFontFamily(LOGBOOK.font).setFontSize(10).setFontColor('#5B6B7A').setVerticalAlignment('middle');
  sh.setRowHeight(1, 34);
  var head = function (r, c, vals) {
    sh.getRange(r, c, 1, vals.length).setValues([vals]).setBackground(LOGBOOK.colours.ink)
      .setFontColor(LOGBOOK.colours.inkText).setFontFamily(LOGBOOK.font).setFontWeight('bold');
  };
  // bot switches (A:C)
  head(3, 1, ['Setting', 'Value', 'What it does']);
  var rows = Object.keys(LB_SETTING_ROWS).map(function (k) { return LB_SETTING_ROWS[k]; });
  sh.getRange(4, 1, rows.length, 3).setValues(rows);
  sh.getRange(4, 2).setNumberFormat('dd mmm yyyy');
  sh.getRange(4, 2).setValue(lbDateCell(LB_SETTING_ROWS.demoToday[1]));
  sh.getRange(4, 2).setDataValidation(SpreadsheetApp.newDataValidation().requireDate().setAllowInvalid(false).build());
  sh.getRange(5, 2).setDataValidation(SpreadsheetApp.newDataValidation().requireNumberBetween(0, 23).setAllowInvalid(false).build());
  [6, 7, 9].forEach(function (r) { sh.getRange(r, 2).insertCheckboxes().check(); });
  sh.getRange(4, 2, rows.length, 1).setHorizontalAlignment('left').setFontWeight('bold');
  sh.getRange(4, 3, rows.length, 1).setFontColor('#5B6B7A').setWrap(true);
  // people (E:H)
  head(3, 5, ['Name', 'Role', 'Covers', 'Chat handle (Discord <@id> or Slack <@U…>)']);
  sh.getRange(4, 5, LOGBOOK.people.length, 4).setValues(LOGBOOK.people);
  sh.getRange(4, 6, LOGBOOK.people.length, 1).setDataValidation(lbList(['Owner', 'Reviewer']));
  // checkpoint lengths (J:L)
  head(3, 10, ['Category', 'Days per checkpoint', 'Checkpoints (1–3)']);
  var cats = LOGBOOK.categories.map(function (c) { var d = LOGBOOK.categoryDefaults[c] || [14, 2]; return [c, d[0], d[1]]; });
  sh.getRange(4, 10, cats.length, 3).setValues(cats);
  sh.getRange(4, 11, cats.length, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireNumberBetween(1, 90).setAllowInvalid(false).build());
  sh.getRange(4, 12, cats.length, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireNumberBetween(1, 3).setAllowInvalid(false).build());
  sh.getRange(4, 11, cats.length, 2).setHorizontalAlignment('center');
  sh.getRange(5 + cats.length, 10).setValue('1 = Final Check only · 2 = Checkpoint 1 + Final Check · 3 = all three. Used by ➕ Add checkpoints.').setFontColor('#5B6B7A').setFontStyle('italic');
  sh.getRange(3, 1, 30, 12).setFontFamily(LOGBOOK.font).setVerticalAlignment('middle');
  [210, 130, 360, 24, 90, 90, 160, 280, 24, 150, 130, 130].forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  sh.setFrozenRows(3);
  lbTrimCols(sh, 12);
}
// Dates are written as "yyyy-mm-dd" text; Sheets reads them as dates in the sheet's own time zone (no off-by-one).
function lbDateCell(iso) { return iso; }

// ---------- 📘 Entries
function lbBuildEntries(sh) {
  var H = LOGBOOK.entryColumns, n = SAMPLE_DATA.entries.length, last = LB_FIRST_ROW + n + LB_SPARE_ROWS - 1;
  lbEnsureRows(sh, last); lbTrimCols(sh, H.length);
  lbStyleTop(sh, LOGBOOK.titles.entries, H, 2);
  sh.setFrozenColumns(1);
  var body = sh.getRange(LB_FIRST_ROW, 1, last - LB_FIRST_ROW + 1, H.length);
  body.setFontFamily(LOGBOOK.font).setFontSize(10).setVerticalAlignment('middle').setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
  sh.getRange(LB_FIRST_ROW, 12, last - LB_FIRST_ROW + 1, 1).setNumberFormat('@');            // Before stays as typed
  sh.getRange(LB_FIRST_ROW, 2, last - LB_FIRST_ROW + 1, 2).setNumberFormat('dd mmm yyyy');
  var rows = SAMPLE_DATA.entries.map(function (r) { return [r[0], r[1], r[2], r[3], r[5], r[6], r[7], r[8], r[9], r[10], r[11], r[12], r[13], r[14], r[15], r[16], r[17]]; });
  sh.getRange(LB_FIRST_ROW, 1, n, H.length).setValues(rows);
  sh.getRange(LB_FIRST_ROW, 2, n, 2).setValues(SAMPLE_DATA.entries.map(function (r) { return [lbDateCell(r[1]), lbDateCell(r[2])]; }));
  // dropdowns
  var settings = SpreadsheetApp.getActive().getSheetByName(LOGBOOK.tabs.settings);
  var col = function (c) { return sh.getRange(LB_FIRST_ROW, c, last - LB_FIRST_ROW + 1, 1); };
  col(2).setDataValidation(SpreadsheetApp.newDataValidation().requireDate().setAllowInvalid(false).build());
  col(3).setDataValidation(SpreadsheetApp.newDataValidation().requireDate().setAllowInvalid(false).build());
  col(4).setDataValidation(lbList(LOGBOOK.channels));
  col(8).setDataValidation(lbListFromRange(settings.getRange(4, 10, LOGBOOK.categories.length, 1)));
  col(11).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(LOGBOOK.judgeByMetrics, true).setAllowInvalid(true).build());
  col(13).setDataValidation(lbListFromRange(settings.getRange(4, 5, LOGBOOK.people.length, 1)));
  col(14).setDataValidation(lbListFromRange(settings.getRange(4, 5, LOGBOOK.people.length, 1)));
  col(15).setDataValidation(lbList(LOGBOOK.statuses));
  col(16).setDataValidation(lbList(LOGBOOK.nextActions));
  // status colours
  var rules = LOGBOOK.statuses.map(function (s) {
    var c = LOGBOOK.colours.status[s];
    return SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(s).setBackground(c[0]).setFontColor(c[1]).setBold(true).setRanges([col(15)]).build();
  });
  sh.setConditionalFormatRules(rules);
  col(1).setFontWeight('bold');
  col(15).setHorizontalAlignment('center');
  lbBand(sh, last - 2, H.length);
  [104, 96, 96, 76, 200, 130, 190, 130, 300, 320, 110, 96, 80, 80, 96, 120, 340].forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  sh.getRange(2, 11).setNote('The one number this change will be judged on.');
  sh.getRange(2, 12).setNote('The judge-by metric in the 7 days before the change.');
}

// ---------- ⏱️ Checkpoints
function lbBuildCheckpoints(sh) {
  var H = LOGBOOK.checkpointColumns, n = SAMPLE_DATA.checkpoints.length, last = LB_FIRST_ROW + n + LB_SPARE_ROWS - 1, count = last - LB_FIRST_ROW + 1;
  lbEnsureRows(sh, last); lbTrimCols(sh, H.length);
  lbStyleTop(sh, LOGBOOK.titles.checkpoints, H, 3);
  sh.setFrozenColumns(2);
  sh.getRange(LB_FIRST_ROW, 1, count, H.length).setFontFamily(LOGBOOK.font).setFontSize(10).setVerticalAlignment('middle').setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
  sh.getRange(LB_FIRST_ROW, 6, count, 1).setNumberFormat('@');
  sh.getRange(LB_FIRST_ROW, 5, count, 1).setNumberFormat('dd mmm yyyy');
  sh.getRange(LB_FIRST_ROW, 8, count, 1).setNumberFormat('dd mmm yyyy');
  sh.getRange(LB_FIRST_ROW, 9, count, 2).setNumberFormat('dd mmm yyyy, hh:mm');
  var C = SAMPLE_DATA.checkpoints;
  sh.getRange(LB_FIRST_ROW, 1, n, 2).setValues(C.map(function (r) { return [r[0], r[1]]; }));
  sh.getRange(LB_FIRST_ROW, 4, n, 1).setValues(C.map(function (r) { return [r[2]]; }));
  sh.getRange(LB_FIRST_ROW, 6, n, 6).setValues(C.map(function (r) {
    return [r[3], r[4], r[5] ? lbDateCell(r[5]) : '', r[6] ? lbStampCell(r[6]) : '', '', r[7]];
  }));
  lbCheckpointFormulas(sh, LB_FIRST_ROW, count);
  var col = function (c) { return sh.getRange(LB_FIRST_ROW, c, count, 1); };
  col(2).setDataValidation(lbList(LOGBOOK.checkpointNames));
  col(4).setDataValidation(SpreadsheetApp.newDataValidation().requireNumberBetween(0, 365).setAllowInvalid(false).build());
  col(7).setDataValidation(lbList(LOGBOOK.trends));
  col(8).setDataValidation(SpreadsheetApp.newDataValidation().requireDate().setAllowInvalid(false).build());
  var rules = LOGBOOK.trends.map(function (t) {
    return SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(t).setFontColor(LOGBOOK.colours.trend[t]).setBold(true).setRanges([col(7)]).build();
  });
  sh.setConditionalFormatRules(rules);
  lbBand(sh, last - 2, H.length);
  col(3).setBackground(LOGBOOK.colours.formula).setHorizontalAlignment('center').setFontColor('#5B6B7A');
  col(5).setBackground(LOGBOOK.colours.formula).setFontWeight('bold');
  col(1).setFontWeight('bold');
  [86, 110, 54, 90, 104, 110, 110, 104, 140, 140, 300].forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  sh.getRange(2, 3).setNote('Filled in automatically: 1, 2 or 3.');
  sh.getRange(2, 5).setNote('Filled in automatically: Live since + all the "days after previous" up to this checkpoint. Change the days, not this date.');
  sh.getRange(2, 6).setNote('The bot pre-fills this from the Daily Feed when it sends the reminder. You can overwrite it.');
  lbProtect(sh.getRange(LB_FIRST_ROW, 3, count, 1), 'Step: filled by formula');
  lbProtect(sh.getRange(LB_FIRST_ROW, 5, count, 1), 'Due date: filled by formula');
}
function lbStampCell(text) { return text; }
function lbCheckpointFormulas(sh, fromRow, count) {
  var entries = "'" + LOGBOOK.tabs.entries + "'";
  var names = '{"' + LOGBOOK.checkpointNames.join('","') + '"}';
  var step = [], due = [];
  for (var r = fromRow; r < fromRow + count; r++) {
    step.push(['=IF($B' + r + '="","",IFERROR(MATCH($B' + r + ',' + names + ',0),""))']);
    due.push(['=IF(OR($A' + r + '="",$D' + r + '=""),"",IFERROR(VLOOKUP($A' + r + ',' + entries + '!$A:$C,3,FALSE)+SUMIFS($D:$D,$A:$A,$A' + r + ',$C:$C,"<="&$C' + r + '),""))']);
  }
  sh.getRange(fromRow, 3, count, 1).setFormulas(step);
  sh.getRange(fromRow, 5, count, 1).setFormulas(due);
}

// ---------- 📊 Daily Feed (hidden)
function lbBuildFeed(sh) {
  var H = LOGBOOK.feedColumns, rows = lbFeedRows(SAMPLE_DATA);
  lbEnsureRows(sh, rows.length + 2); lbTrimCols(sh, H.length);
  lbStyleTop(sh, LOGBOOK.titles.feed, H, 3);
  sh.getRange(LB_FIRST_ROW, 1, rows.length, 1).setNumberFormat('@');
  sh.getRange(LB_FIRST_ROW, 1, rows.length, H.length).setValues(rows).setFontFamily(LOGBOOK.font).setFontSize(10);
  sh.getRange(LB_FIRST_ROW, 4, rows.length, 1).setNumberFormat('#,##0');
  [96, 96, 220, 96, 70, 96, 96].forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  sh.hideSheet();
}
