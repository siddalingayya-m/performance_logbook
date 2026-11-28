// Performance Logbook · draws the 🏁 Scoreboard and 🗓️ This Week tabs from the Entries + Checkpoints.

function refreshBoards() {
  var s = lbReadSettings(), today = lbToday(s);
  var st = lbStats(lbReadEntries(), lbReadCheckpoints(), today);
  lbDrawScoreboard(st, s);
  lbDrawThisWeek(st);
  return st;
}
function refreshBoardsFromMenu() {
  refreshBoards();
  SpreadsheetApp.getActive().toast('Scoreboard and This Week are up to date.', LOGBOOK.name, 4);
}

function lbBoardSheet(key) {
  var ss = SpreadsheetApp.getActive(), name = LOGBOOK.tabs[key], sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name, key === 'scoreboard' ? 2 : 3);
  sh.getBandings().forEach(function (b) { b.remove(); });
  sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).breakApart();
  sh.clear(); sh.clearConditionalFormatRules();
  sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).clearDataValidations();
  sh.setFrozenRows(0); sh.setFrozenColumns(0);
  return sh;
}
function lbTitle(sh, key, subCol, extra) {
  var t = LOGBOOK.titles[key];
  sh.getRange(1, 1).setValue(t[0]).setFontFamily(LOGBOOK.font).setFontSize(13).setFontWeight('bold').setFontColor(LOGBOOK.colours.title);
  sh.getRange(1, subCol).setValue(t[1] + (extra ? '  ·  ' + extra : '')).setFontFamily(LOGBOOK.font).setFontSize(10).setFontColor('#5B6B7A').setVerticalAlignment('middle');
  sh.setRowHeight(1, 34);
}
function lbSection(sh, row, text, cols) {
  sh.getRange(row, 1).setValue(text).setFontFamily(LOGBOOK.font).setFontSize(12).setFontWeight('bold').setFontColor(LOGBOOK.colours.ink);
  sh.getRange(row, 1, 1, cols).setBorder(null, null, true, null, null, null, LOGBOOK.colours.title, SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
  sh.setRowHeight(row, 30);
}
function lbHeaderRow(sh, row, vals) {
  sh.getRange(row, 1, 1, vals.length).setValues([vals]).setBackground(LOGBOOK.colours.ink).setFontColor(LOGBOOK.colours.inkText)
    .setFontFamily(LOGBOOK.font).setFontWeight('bold').setFontSize(10);
}
function lbFit(sh, rows, cols) {
  if (sh.getMaxRows() < rows) sh.insertRowsAfter(sh.getMaxRows(), rows - sh.getMaxRows());
  if (sh.getMaxRows() > rows + 5) sh.deleteRows(rows + 6, sh.getMaxRows() - rows - 5);
  if (sh.getMaxColumns() < cols) sh.insertColumnsAfter(sh.getMaxColumns(), cols - sh.getMaxColumns());
  if (sh.getMaxColumns() > cols) sh.deleteColumns(cols + 1, sh.getMaxColumns() - cols);
}

// ---------- 🏁 Scoreboard
function lbDrawScoreboard(st, s) {
  var sh = lbBoardSheet('scoreboard'), C = LOGBOOK.colours, W = 9;
  var groups = [['📈 Win rate by category', st.byCategory, 'Category'], ['👤 By owner', st.byOwner, 'Owner'], ['📡 By channel', st.byChannel, 'Channel']];
  var rowsNeeded = 8 + groups.reduce(function (n, g) { return n + g[1].length + 3; }, 0) + Math.max(1, st.wins.length) + 3 + Math.max(1, st.overdue.length) + 3;
  lbFit(sh, rowsNeeded, W);
  lbTitle(sh, 'scoreboard', 3, 'as of ' + lbNiceDate(st.today) + (s.demoToday ? ' (demo date)' : ''));

  // KPI tiles (rows 3–5)
  var k = st.kpi;
  var tiles = [['Changes logged', k.logged, 'all channels'], ['Closed with a verdict', k.closed, 'win, loss, no change or reverted'],
    ['Win rate', lbPct(k.winRate), 'wins ÷ closed'], ['Waiting on a review', k.waiting, 'entries with a check due or late'],
    ['Due today', k.dueToday, lbNiceDate(st.today)], ['Due this week', k.dueWeek, 'Mon–Sun, not yet reviewed'], ['Overdue', k.overdue, 'past due, not reviewed']];
  tiles.forEach(function (t, i) {
    var c = i + 1;
    sh.getRange(3, c).setValue(t[0]).setFontSize(9).setFontColor('#5B6B7A').setFontWeight('bold').setWrap(true);
    sh.getRange(4, c).setValue(t[1]).setFontSize(22).setFontWeight('bold').setHorizontalAlignment('left')
      .setFontColor(i === 2 ? C.title : (i === 6 && k.overdue) ? C.status.Loss[1] : (i === 4 && k.dueToday) ? C.status['Check due'][1] : C.ink);
    sh.getRange(5, c).setNumberFormat('@');
    sh.getRange(5, c).setValue(t[2]).setFontSize(8).setFontColor('#7A8794').setWrap(true);
  });
  sh.getRange(3, 1, 3, 7).setBackground(C.band).setFontFamily(LOGBOOK.font).setVerticalAlignment('middle')
    .setBorder(true, true, true, true, true, false, '#FFFFFF', SpreadsheetApp.BorderStyle.SOLID_THICK);
  sh.setRowHeight(3, 34); sh.setRowHeight(4, 44); sh.setRowHeight(5, 30);

  // win-rate tables
  var row = 7;
  groups.forEach(function (g) {
    lbSection(sh, row, g[0], W); row++;
    lbHeaderRow(sh, row, [g[2], 'Logged', 'Closed', 'Win', 'Loss', 'No change', 'Reverted', 'Win rate', '']); row++;
    var vals = g[1].map(function (r) { return [r.name, r.logged, r.closed, r.Win, r.Loss, r['No change'], r.Reverted, r.winRate == null ? '' : r.winRate]; });
    sh.getRange(row, 1, vals.length, 8).setValues(vals).setFontFamily(LOGBOOK.font).setFontSize(10);
    sh.getRange(row, 8, vals.length, 1).setNumberFormat('0%').setFontWeight('bold');
    sh.getRange(row, 2, vals.length, 7).setHorizontalAlignment('center');
    sh.getRange(row, 9, vals.length, 1).setFormulas(vals.map(function (v, i) {
      return [v[7] === '' ? '' : '=SPARKLINE(H' + (row + i) + ',{"charttype","bar";"max",1;"color1","' + C.title + '";"empty","zero"})'];
    }));
    for (var i = 0; i < vals.length; i += 2) sh.getRange(row + i, 1, 1, W).setBackground(C.band);
    row += vals.length + 1;
  });

  // biggest wins
  lbSection(sh, row, '🏆 Biggest wins', W); row++;
  lbHeaderRow(sh, row, ['Entry', 'Judge by', 'Before', 'Final', 'Better by', 'What changed', '', '', '']); row++;
  if (!st.wins.length) { sh.getRange(row, 1).setValue('No wins yet.').setFontColor('#7A8794'); row++; }
  st.wins.forEach(function (w, i) {
    sh.getRange(row, 3, 1, 2).setNumberFormat('@');
    sh.getRange(row, 1, 1, 6).setValues([[w.entry.id + ' · ' + w.entry.campaign, w.entry.judgeBy, w.before, w.final, w.better, w.entry.what]]);
    sh.getRange(row, 5).setNumberFormat('+0%').setFontColor(C.status.Win[1]).setFontWeight('bold');
    sh.getRange(row, 6, 1, 4).merge();
    if (i % 2 === 0) sh.getRange(row, 1, 1, W).setBackground(C.band);
    row++;
  });
  row++;

  // waiting on a review
  lbSection(sh, row, '⏳ Waiting on a review', W); row++;
  lbHeaderRow(sh, row, ['Entry', 'Checkpoint', 'Owner', 'Was due', 'Late by', 'Campaign', '', '', '']); row++;
  if (!st.overdue.length) { sh.getRange(row, 1).setValue('Nothing is late. 🎉').setFontColor('#7A8794'); row++; }
  st.overdue.forEach(function (o, i) {
    sh.getRange(row, 4).setNumberFormat('@');
    sh.getRange(row, 1, 1, 6).setValues([[o.entry.id, o.cp.name, o.entry.owner, lbNiceDate(o.cp.due),
      o.lateDays + ' working day' + (o.lateDays === 1 ? '' : 's'), o.entry.campaign]]);
    sh.getRange(row, 5).setFontColor(C.status.Loss[1]).setFontWeight('bold');
    sh.getRange(row, 6, 1, 4).merge();
    if (i % 2 === 0) sh.getRange(row, 1, 1, W).setBackground(C.band);
    row++;
  });

  sh.getRange(6, 1, row, W).setFontFamily(LOGBOOK.font).setVerticalAlignment('middle');
  [230, 120, 110, 110, 110, 120, 120, 90, 170].forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  sh.setHiddenGridlines(true);
}

// ---------- 🗓️ This Week
function lbDrawThisWeek(st) {
  var sh = lbBoardSheet('thisWeek'), C = LOGBOOK.colours, H = LOGBOOK.thisWeekColumns, W = H.length;
  var owners = [];
  st.weekRows.forEach(function (r) { if (owners.indexOf(r.owner) < 0) owners.push(r.owner); });
  lbFit(sh, 3 + st.weekRows.length + owners.length + 2, W);
  lbTitle(sh, 'thisWeek', 3, lbWeekdayShort(st.week.start) + ' ' + lbNiceDate(st.week.start) + ' – Sun ' + lbNiceDate(st.week.end));
  lbHeaderRow(sh, 2, H);
  sh.setRowHeight(2, 32);
  sh.setFrozenRows(2);
  var row = 3;
  if (!st.weekRows.length) {
    sh.getRange(row, 1).setValue('Nothing due this week. 🎉').setFontColor('#7A8794').setFontFamily(LOGBOOK.font);
  }
  owners.forEach(function (o) {
    var mine = st.weekRows.filter(function (r) { return r.owner === o; });
    var open = mine.filter(function (r) { return r.state !== 'Reviewed'; }).length;
    sh.getRange(row, 1, 1, W).merge().setValue('👤 ' + o + ' · ' + mine.length + ' checkpoint' + (mine.length === 1 ? '' : 's') + (open ? ' · ' + open + ' still to review' : ' · all reviewed ✓'))
      .setBackground(C.band).setFontWeight('bold').setFontColor(C.ink).setFontFamily(LOGBOOK.font);
    sh.setRowHeight(row, 28);
    row++;
    var vals = mine.map(function (r) {
      var when = r.state === 'Reviewed' ? '✓ Reviewed' : r.state === 'Due today' ? '● Today'
        : r.state === 'Overdue' ? '⏰ Late ' + r.lateDays + ' working day' + (r.lateDays === 1 ? '' : 's') : lbWeekdayShort(r.cp.due);
      return [r.state === 'Reviewed', when, r.entry.id, r.cp.name, lbNiceDate(r.cp.due), LOGBOOK.channelLabel[r.entry.channel] || r.entry.channel,
        r.entry.campaign, r.entry.what, r.entry.judgeBy, r.entry.before, r.cp.metricNow || ''];
    });
    var rng = sh.getRange(row, 1, vals.length, W);
    sh.getRange(row, 1, vals.length, 1).insertCheckboxes().setHorizontalAlignment('center');   // before values: inserting resets them
    sh.getRange(row, 5, vals.length, 1).setNumberFormat('@');
    sh.getRange(row, 10, vals.length, 2).setNumberFormat('@');
    rng.setValues(vals).setFontFamily(LOGBOOK.font).setFontSize(10).setVerticalAlignment('middle');
    mine.forEach(function (r, i) {
      var cell = sh.getRange(row + i, 2).setFontWeight('bold');
      if (r.state === 'Overdue') cell.setFontColor(C.status.Loss[1]);
      else if (r.state === 'Due today') cell.setFontColor(C.status['Check due'][1]);
      else if (r.state === 'Reviewed') { cell.setFontColor(C.status.Win[1]); sh.getRange(row + i, 2, 1, W - 1).setFontColor('#7A8794'); }
    });
    sh.getRange(row, 3, vals.length, 1).setFontWeight('bold');
    row += vals.length;
  });
  [92, 200, 86, 110, 104, 90, 190, 300, 90, 90, 100].forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  sh.setHiddenGridlines(true);
}

// ---------- tick a box on This Week → fill or clear "Reviewed on" on Checkpoints
function lbOnThisWeekTick(e) {
  var sh = e.range.getSheet(), row = e.range.getRow();
  var vals = sh.getRange(row, 1, 1, 4).getValues()[0], id = String(vals[2]).trim(), name = vals[3];
  if (!id || LOGBOOK.checkpointNames.indexOf(name) < 0) return false;
  var cp = lbReadCheckpoints().filter(function (c) { return c.entryId === id && c.name === name; })[0];
  if (!cp) return false;
  var cps = SpreadsheetApp.getActive().getSheetByName(LOGBOOK.tabs.checkpoints);
  cps.getRange(cp.row, 8).setValue(vals[0] === true ? lbToday(lbReadSettings()) : '');
  return true;
}
