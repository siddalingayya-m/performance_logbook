// Performance Logbook · pure logic (no Google services here, so it can be tested off-line).

// ---------- dates (ISO 'yyyy-mm-dd' strings and whole day numbers, no time zones involved)
function lbDay(iso) {
  var p = String(iso).slice(0, 10).split('-');
  return Math.round(Date.UTC(+p[0], +p[1] - 1, +p[2]) / 86400000);
}
function lbIso(day) {
  var d = new Date(day * 86400000);
  return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2);
}
function lbNiceDate(iso) {
  var m = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var p = String(iso).split('-');
  return p[2] + ' ' + m[+p[1] - 1] + ' ' + p[0];
}
function lbIsWeekday(iso) { var w = new Date(lbDay(iso) * 86400000).getUTCDay(); return w >= 1 && w <= 5; }

// ---------- numbers
function lbInr(n) {
  var s = String(Math.round(Math.abs(n)));
  var last3 = s.slice(-3), rest = s.slice(0, -3);
  if (rest) last3 = ',' + last3;
  rest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return (n < 0 ? '-' : '') + '₹' + rest + last3;
}
function lbNumber(text) {
  var t = String(text == null ? '' : text).replace(/[^0-9.\-]/g, '');
  return t === '' || isNaN(+t) ? null : +t;
}
function lbLowerIsBetter(metric) { return LOGBOOK.lowerIsBetter.indexOf(metric) >= 0; }
function lbFormatMetric(metric, v) {
  if (metric === 'Hook rate' || metric === 'CTR' || metric === 'Qualified %') return v.toFixed(1) + '%';
  if (metric === 'Spend per day') return lbInr(v) + '/day';
  if (metric === 'ROI') return v.toFixed(0) + '%';
  return lbInr(v);
}

// ---------- daily feed: rows [date, campaignId, ad, spend, leads, impressions, views3s] → quick look-up
function lbFeedIndex(rows) {
  var f = { c: {}, a: {}, endDay: 0 };
  rows.forEach(function (r) {
    if (!r[0]) return;
    var d = lbDay(r[0]);
    if (d > f.endDay) f.endDay = d;
    if (r[2]) { (f.a[r[2]] = f.a[r[2]] || {})[d] = [+r[5] || 0, +r[6] || 0]; }
    else if (r[1]) { (f.c[r[1]] = f.c[r[1]] || {})[d] = [+r[3] || 0, +r[4] || 0]; }
  });
  return f;
}
// bundled compact series → long rows (used by setup to fill the Daily Feed tab)
function lbFeedRows(data) {
  var out = [];
  Object.keys(data.campaignFeed).forEach(function (c) {
    var s = data.campaignFeed[c], sp = s.spend.split(','), ld = s.leads.split(','), d0 = lbDay(s.start);
    for (var i = 0; i < sp.length; i++) out.push([lbIso(d0 + i), c, '', +sp[i], +ld[i], '', '']);
  });
  Object.keys(data.adFeed).forEach(function (a) {
    var s = data.adFeed[a], im = s.impressions.split(','), v3 = s.views3s.split(','), d0 = lbDay(s.start);
    var c = (a.match(/^(C\d+)_/) || [])[1] || '';
    for (var i = 0; i < im.length; i++) if (+im[i] > 0) out.push([lbIso(d0 + i), c, a, '', '', +im[i], +v3[i]]);
  });
  return out;
}
function lbCampaignId(entry) { var m = String(entry.campaign).match(/_(C\d+)$/); return m ? m[1] : ''; }

// metric from the change date up to the day before the checkpoint (capped at the last day of data)
function lbMetricNow(feed, entry, dueIso) {
  var from = lbDay(entry.liveSince), to = Math.min(lbDay(dueIso) - 1, feed.endDay);
  if (to < from) return null;
  var m = entry.judgeBy, v = null, i, x;
  if (m === 'CPL' || m === 'Spend per day') {
    var cs = feed.c[lbCampaignId(entry)]; if (!cs) return null;
    var spend = 0, leads = 0;
    for (i = from; i <= to; i++) { x = cs[i]; if (x) { spend += x[0]; leads += x[1]; } }
    v = m === 'CPL' ? (leads ? spend / leads : null) : spend / (to - from + 1);
  } else if (m === 'Hook rate') {
    var as = feed.a[entry.ad]; if (!as) return null;
    var imp = 0, v3 = 0;
    for (i = from; i <= to; i++) { x = as[i]; if (x) { imp += x[0]; v3 += x[1]; } }
    v = imp ? v3 / imp * 100 : null;
  }
  if (v == null) return null;
  var before = lbNumber(entry.before);
  var res = { value: v, text: lbFormatMetric(m, v), dataTo: lbIso(to) };
  if (before) {
    var ch = v / before - 1, good = lbLowerIsBetter(m) ? -ch : ch;
    res.changePct = Math.round(Math.abs(ch) * 100);
    res.arrow = res.changePct === 0 ? '▬' : ch > 0 ? '▲' : '▼';
    res.trend = good > LOGBOOK.steadyBand ? LOGBOOK.trends[0] : good < -LOGBOOK.steadyBand ? LOGBOOK.trends[2] : LOGBOOK.trends[1];
  }
  return res;
}

// ---------- checkpoints
function lbStep(name) { return LOGBOOK.checkpointNames.indexOf(name) + 1; }
// same rule as the sheet formula: due = live since + every "days after previous" up to and including this step
function lbChainDue(liveSinceIso, cps) {
  return cps.map(function (cp) {
    var sum = 0;
    cps.forEach(function (o) { if (o.step <= cp.step && o.days !== '' && o.days != null) sum += +o.days; });
    return lbIso(lbDay(liveSinceIso) + sum);
  });
}
function lbGroup(checkpoints) {
  var g = {};
  checkpoints.forEach(function (cp) { if (cp.entryId) (g[cp.entryId] = g[cp.entryId] || []).push(cp); });
  Object.keys(g).forEach(function (k) { g[k].sort(function (a, b) { return a.step - b.step; }); });
  return g;
}

// Which reminders go out today?
// Per entry: look only at the latest checkpoint whose due date has arrived. Skip it if it was
// reviewed or already reminded. Entries with no checkpoints, no campaign, or a final verdict are skipped.
function lbPlanReminders(entries, checkpoints, todayIso) {
  var today = lbDay(todayIso), byEntry = lbGroup(checkpoints), out = [];
  entries.forEach(function (e) {
    if (!e.id || !e.campaign || LOGBOOK.closedStatuses.indexOf(e.status) >= 0) return;
    var cps = (byEntry[e.id] || []).filter(function (c) { return c.due; });
    var target = null, idx = -1;
    cps.forEach(function (c, i) { if (lbDay(c.due) <= today) { target = c; idx = i; } });
    if (!target || target.reviewedOn || target.reminderSent) return;
    var changes = cps.slice(0, idx).filter(function (c) { return c.changeAfter; })
      .map(function (c) { return c.name + ' → ' + c.changeAfter; });
    out.push({ entry: e, cp: target, n: idx + 1, total: cps.length, late: lbDay(target.due) < today, changesSince: changes });
  });
  return out;
}

// ---------- message
function lbFill(t, v) { return t.replace(/\{(\w+)\}/g, function (_, k) { return v[k] == null ? '' : v[k]; }); }
function lbPad(s) { s = String(s); while (s.length < 10) s += ' '; return s; }

// r = one item from lbPlanReminders, now = lbMetricNow result (or null),
// ctx = { handles: {name: chat handle}, link: url, style: 'discord' | 'slack' | 'plain' }
function lbBuildMessage(r, now, ctx) {
  var M = LOGBOOK.msg, e = r.entry, cp = r.cp, style = ctx.style || 'plain';
  var who = function (n) { return (ctx.handles && ctx.handles[n]) || '@' + n; };
  var bold = function (s) { return style === 'slack' ? '*' + s + '*' : style === 'discord' ? '**' + s + '**' : s; };
  var step = cp.name === 'Final Check' ? lbFill(M.stepFinal, { n: r.n, total: r.total })
    : lbFill(M.stepInterim, { name: 'Checkpoint ' + r.n, total: r.total });
  var title = r.followUp ? lbFill(M.titleOverdue, { n: r.lateDays, s: r.lateDays === 1 ? '' : 's' })
    : r.late ? lbFill(M.titleWasDue, { due: lbNiceDate(cp.due) }) : M.titleDueToday;
  var campaign = e.campaign + (e.adset ? ' › ' + e.adset : '') + (e.ad ? ' › ' + e.ad : '');
  var beforeLine = lbPad(M.fieldBefore) + (e.before || '–') + '   ';
  if (now && now.arrow) beforeLine += lbFill(M.nowPart, { now: now.text, arrow: now.arrow, pct: now.changePct }) + '   ' + lbFill(M.trendPart, { trend: now.trend });
  else if (now) beforeLine += 'Now ' + now.text;
  else beforeLine += M.nowMissing;
  var fields = [
    lbPad(M.fieldCampaign) + campaign,
    lbPad(M.fieldChange) + e.what + ' (' + e.category + ')',
    lbPad(M.fieldWhy) + e.why,
    lbPad(M.fieldJudge) + e.judgeBy,
    beforeLine
  ].join('\n');
  var linkText = lbFill(M.link, { id: e.id });
  var link = !ctx.link ? linkText
    : style === 'discord' ? '➜ [' + linkText.replace(/^➜\s*/, '') + '](' + ctx.link + ')'
    : style === 'slack' ? '➜ <' + ctx.link + '|' + linkText.replace(/^➜\s*/, '') + '>'
    : linkText + ': ' + ctx.link;
  var lines = [
    (r.followUp ? M.iconFollowUp : M.icon) + ' ' + bold(LOGBOOK.name + ' · ' + title),
    lbFill(M.subline, { id: e.id, channel: LOGBOOK.channelLabel[e.channel] || e.channel, step: step }),
    '',
    lbFill(r.followUp ? M.calloutFollowUp : M.callout, { owner: who(e.owner), reviewer: who(e.reviewer) }),
    style === 'plain' ? fields : '```\n' + fields + '\n```'
  ];
  if (r.changesSince.length) lines.push(lbFill(M.changesSince, { list: r.changesSince.join('; ') }));
  lines.push('', lbFill(M.footer, { live: lbNiceDate(e.liveSince), due: lbNiceDate(cp.due) }), link);
  return lines.join('\n');
}

// ======================================================================
// Build 2: working days, follow-ups, scoreboard numbers, this week, digest
// ======================================================================

// working days after `fromIso` up to and including `toIso` (Mon–Fri only)
function lbWorkingDaysBetween(fromIso, toIso) {
  var n = 0;
  for (var d = lbDay(fromIso) + 1; d <= lbDay(toIso); d++) if (lbIsWeekday(lbIso(d))) n++;
  return n;
}
function lbWeekOf(todayIso) {
  var t = lbDay(todayIso), dow = new Date(t * 86400000).getUTCDay(), start = t - ((dow + 6) % 7);
  return { start: lbIso(start), end: lbIso(start + 6) };
}
function lbWeekdayShort(iso) { return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(lbDay(iso) * 86400000).getUTCDay()]; }

// the latest checkpoint whose due date has arrived, per open entry
function lbTargets(entries, checkpoints, todayIso) {
  var today = lbDay(todayIso), byEntry = lbGroup(checkpoints), out = [];
  entries.forEach(function (e) {
    if (!e.id || !e.campaign || LOGBOOK.closedStatuses.indexOf(e.status) >= 0) return;
    var cps = (byEntry[e.id] || []).filter(function (c) { return c.due; }), target = null, idx = -1;
    cps.forEach(function (c, i) { if (lbDay(c.due) <= today) { target = c; idx = i; } });
    if (target) out.push({ entry: e, cp: target, cps: cps, idx: idx });
  });
  return out;
}

// One follow-up per checkpoint: reminded, still not reviewed, and `afterDays` working days past due.
function lbPlanFollowUps(entries, checkpoints, todayIso, afterDays) {
  return lbTargets(entries, checkpoints, todayIso).filter(function (t) {
    var c = t.cp;
    return c.reminderSent && !c.reviewedOn && !c.followUpSent && lbWorkingDaysBetween(c.due, todayIso) >= afterDays;
  }).map(function (t) {
    return { entry: t.entry, cp: t.cp, n: t.idx + 1, total: t.cps.length, late: true, followUp: true,
      lateDays: lbWorkingDaysBetween(t.cp.due, todayIso),
      changesSince: t.cps.slice(0, t.idx).filter(function (c) { return c.changeAfter; }).map(function (c) { return c.name + ' → ' + c.changeAfter; }) };
  });
}

// Every number on the Scoreboard and every row on This Week
function lbStats(entries, checkpoints, todayIso) {
  var T = lbDay(todayIso), week = lbWeekOf(todayIso), ws = lbDay(week.start), we = lbDay(week.end);
  var closedSet = LOGBOOK.closedStatuses, byId = {};
  entries.forEach(function (e) { byId[e.id] = e; });
  function tally(keyFn) {
    var g = {};
    entries.forEach(function (e) {
      var k = keyFn(e) || '(blank)', r = g[k] = g[k] || { name: k, logged: 0, closed: 0, Win: 0, Loss: 0, 'No change': 0, Reverted: 0 };
      r.logged++;
      if (closedSet.indexOf(e.status) >= 0) { r.closed++; r[e.status]++; }
    });
    return Object.keys(g).map(function (k) { var r = g[k]; r.winRate = r.closed ? r.Win / r.closed : null; return r; })
      .sort(function (a, b) { return b.logged - a.logged || (a.name < b.name ? -1 : 1); });
  }
  var all = tally(function () { return 'All'; })[0] || { logged: 0, closed: 0, Win: 0, Loss: 0, 'No change': 0, Reverted: 0, winRate: null };

  // open checkpoints (not reviewed, entry still open)
  var open = checkpoints.filter(function (c) {
    var e = byId[c.entryId];
    return c.due && !c.reviewedOn && e && closedSet.indexOf(e.status) < 0;
  });
  var dueToday = open.filter(function (c) { return lbDay(c.due) === T; });
  var dueWeek = open.filter(function (c) { var d = lbDay(c.due); return d >= ws && d <= we; });
  var overdue = open.filter(function (c) { return lbDay(c.due) < T; })
    .sort(function (a, b) { return lbDay(a.due) - lbDay(b.due); });
  var waitingEntries = {};
  open.forEach(function (c) { if (lbDay(c.due) <= T) waitingEntries[c.entryId] = 1; });

  // biggest wins: Win entries ranked by how far the judge-by metric moved the right way
  var byEntry = lbGroup(checkpoints), wins = [];
  entries.forEach(function (e) {
    if (e.status !== 'Win') return;
    var before = lbNumber(e.before), cps = (byEntry[e.id] || []).filter(function (c) { return lbNumber(c.metricNow) != null; });
    if (!before || !cps.length) return;
    var last = cps[cps.length - 1], fin = lbNumber(last.metricNow), ch = fin / before - 1;
    wins.push({ entry: e, before: e.before, final: last.metricNow, better: lbLowerIsBetter(e.judgeBy) ? -ch : ch });
  });
  wins.sort(function (a, b) { return b.better - a.better; });

  // this week: everything due Mon–Sun plus anything still overdue from before
  var weekRows = checkpoints.filter(function (c) {
    var e = byId[c.entryId]; if (!c.due || !e) return false;
    var d = lbDay(c.due);
    return (d >= ws && d <= we) || (d < ws && !c.reviewedOn && closedSet.indexOf(e.status) < 0);
  }).map(function (c) {
    var d = lbDay(c.due), e = byId[c.entryId], state;
    if (c.reviewedOn) state = 'Reviewed';
    else if (d === T) state = 'Due today';
    else if (d < T) state = 'Overdue';
    else state = 'Coming up';
    return { owner: e.owner || '(no owner)', entry: e, cp: c, state: state, lateDays: d < T ? lbWorkingDaysBetween(c.due, todayIso) : 0 };
  }).sort(function (a, b) { return (a.owner < b.owner ? -1 : a.owner > b.owner ? 1 : 0) || lbDay(a.cp.due) - lbDay(b.cp.due) || (a.entry.id < b.entry.id ? -1 : 1); });

  return {
    today: todayIso, week: week, all: all,
    kpi: { logged: all.logged, closed: all.closed, winRate: all.winRate, waiting: Object.keys(waitingEntries).length,
      dueToday: dueToday.length, dueWeek: dueWeek.length, overdue: overdue.length },
    byCategory: tally(function (e) { return e.category; }),
    byOwner: tally(function (e) { return e.owner; }),
    byChannel: tally(function (e) { return LOGBOOK.channelLabel[e.channel] || e.channel; }),
    wins: wins.slice(0, 5),
    overdue: overdue.map(function (c) { return { entry: byId[c.entryId], cp: c, lateDays: lbWorkingDaysBetween(c.due, todayIso) }; }),
    weekRows: weekRows
  };
}
function lbPct(x) { return x == null ? '–' : Math.round(x * 100) + '%'; }

// Monday digest. ctx = { handles, link, style }
function lbBuildDigest(stats, ctx) {
  var D = LOGBOOK.digest, style = ctx.style || 'plain';
  var who = function (n) { return (ctx.handles && ctx.handles[n]) || '@' + n; };
  var bold = function (s) { return style === 'slack' ? '*' + s + '*' : style === 'discord' ? '**' + s + '**' : s; };
  var short = function (iso) { var p = lbNiceDate(iso).split(' '); return lbWeekdayShort(iso) + ' ' + p[0] + ' ' + p[1]; };
  var coming = stats.weekRows.filter(function (r) { return r.state === 'Due today' || r.state === 'Coming up'; });
  var lines = [
    D.icon + ' ' + bold(lbFill(D.title, { count: coming.length, s: coming.length === 1 ? '' : 's', winRate: lbPct(stats.kpi.winRate) })),
    lbFill(D.weekLine, { from: short(stats.week.start), to: lbNiceDate(stats.week.end) })
  ];
  var owners = [];
  coming.forEach(function (r) { if (owners.indexOf(r.owner) < 0) owners.push(r.owner); });
  if (!coming.length) lines.push('', D.nothing);
  owners.forEach(function (o) {
    var mine = coming.filter(function (r) { return r.owner === o; });
    lines.push('', lbFill(D.ownerLine, { owner: who(o), count: mine.length }));
    mine.forEach(function (r) {
      lines.push(lbFill(D.itemLine, { when: short(r.cp.due), id: r.entry.id, checkpoint: r.cp.name, campaign: r.entry.campaign, category: r.entry.category }));
    });
  });
  var late = stats.weekRows.filter(function (r) { return r.state === 'Overdue'; });
  if (late.length) {
    lines.push('', lbFill(D.overdueHead, { count: late.length }));
    late.forEach(function (r) {
      lines.push(lbFill(D.overdueLine, { id: r.entry.id, checkpoint: r.cp.name, due: short(r.cp.due), owner: who(r.owner), days: r.lateDays, s: r.lateDays === 1 ? '' : 's' }));
    });
  }
  var a = stats.all;
  lines.push('', lbFill(D.scoreLine, { win: a.Win, loss: a.Loss, none: a['No change'], reverted: a.Reverted, winRate: lbPct(a.winRate) }));
  var linkText = D.link;
  lines.push(!ctx.link ? '➜ ' + linkText : style === 'discord' ? '➜ [' + linkText + '](' + ctx.link + ')' : style === 'slack' ? '➜ <' + ctx.link + '|' + linkText + '>' : '➜ ' + linkText + ': ' + ctx.link);
  var text = lines.join('\n');
  return text.length > 1900 ? text.slice(0, 1880) + '\n… (more on the sheet)' : text;
}
