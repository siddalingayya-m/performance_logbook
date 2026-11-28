// Off-line tests for Logic.gs. Run: sh tests/run_tests.sh
var EXTRA_OUT = "";
var results = [], fails = 0;
function check(name, ok, detail) { results.push((ok ? 'PASS ' : 'FAIL ') + name + (detail ? '  · ' + detail : '')); if (!ok) fails++; }

var D = SAMPLE_DATA;
var entries = D.entries.map(function (r, i) {
  return { row: i + 3, id: r[0], loggedOn: r[1], liveSince: r[2], channel: r[3], campaign: r[5], adset: r[6], ad: r[7],
    category: r[8], what: r[9], why: r[10], judgeBy: r[11], before: r[12], owner: r[13], reviewer: r[14], status: r[15] };
});
var entryById = {}; entries.forEach(function (e) { entryById[e.id] = e; });
var cps = D.checkpoints.map(function (r, i) {
  return { row: i + 3, entryId: r[0], name: r[1], step: lbStep(r[1]), days: r[2], metricNow: r[3], trend: r[4],
    reviewedOn: r[5], reminderSent: r[6], changeAfter: r[7], csvDue: r[8] };
});

// 1. chained due dates match the shared data
var groups = lbGroup(cps), dueOk = 0;
Object.keys(groups).forEach(function (id) {
  var due = lbChainDue(entryById[id].liveSince, groups[id]);
  groups[id].forEach(function (c, i) { c.due = due[i]; if (c.due === c.csvDue) dueOk++; });
});
check('Chained due dates = shared data', dueOk === cps.length, dueOk + ' / ' + cps.length);
var noStep = cps.filter(function (c) { return c.step < 1; }).length;
check('Every checkpoint name is known', noStep === 0, noStep + ' unknown');

// 2. metric look-up reproduces every "metric now" in the shared data
var feed = lbFeedIndex(lbFeedRows(D)), mOk = 0, mAll = 0, mBad = [];
cps.forEach(function (c) {
  if (!c.metricNow) return; mAll++;
  var r = lbMetricNow(feed, entryById[c.entryId], c.due);
  if (r && r.text === c.metricNow) mOk++; else mBad.push(c.entryId + ' ' + c.name + ' want ' + c.metricNow + ' got ' + (r && r.text));
});
check('Metric look-up = shared data', mOk === mAll, mOk + ' / ' + mAll + (mBad.length ? ' · ' + mBad.slice(0, 5).join(' | ') : ''));
var tOk = 0, tAll = 0, tBad = [];
cps.forEach(function (c) {
  if (!c.trend) return; tAll++;
  var r = lbMetricNow(feed, entryById[c.entryId], c.due);
  if (r && r.trend === c.trend) tOk++; else tBad.push(c.entryId + ' ' + c.name);
});
check('Suggested trend = shared data trend', tOk === tAll, tOk + ' / ' + tAll + (tBad.length ? ' · differs: ' + tBad.join(', ') : ''));

// 3. demo today (Mon 2 Nov 2026): exactly one reminder, PL-0037 Checkpoint 2
var plan = lbPlanReminders(entries, cps, D.demoToday);
check('Demo today sends exactly 1 reminder', plan.length === 1, plan.map(function (p) { return p.entry.id + ' ' + p.cp.name; }).join(', '));
check('…and it is PL-0037 Checkpoint 2 of 3, due today', plan[0] && plan[0].entry.id === 'PL-0037' && plan[0].cp.name === 'Checkpoint 2' && plan[0].n === 2 && plan[0].total === 3 && !plan[0].late);
var plan3 = lbPlanReminders(entries, cps, '2026-11-03');
check('3 Nov sends PL-0034 Final + PL-0036 Final (PL-0037 still unstamped in this test)',
  plan3.map(function (p) { return p.entry.id + ' ' + p.cp.name; }).sort().join(', ') === 'PL-0034 Final Check, PL-0036 Final Check, PL-0037 Checkpoint 2',
  plan3.map(function (p) { return p.entry.id + ' ' + p.cp.name; }).join(', '));

// 4. skip rules on made-up rows
function E(id, extra) { var e = { id: id, campaign: 'Google_Generic_P1_C05', liveSince: '2026-10-01', status: 'Live', channel: 'Google', owner: 'Exec 1', reviewer: 'Lead 1', what: 'x', why: 'y', judgeBy: 'CPL', category: 'Bid', before: '₹1,000' }; for (var k in extra) e[k] = extra[k]; return e; }
function C(id, name, due, extra) { var c = { entryId: id, name: name, step: lbStep(name), due: due, reviewedOn: '', reminderSent: '', changeAfter: '' }; for (var k in extra) c[k] = extra[k]; return c; }
var T = '2026-11-02';
var cases = [
  ['Reviewed checkpoint is skipped', [E('A')], [C('A', 'Checkpoint 1', T, { reviewedOn: T })], 0],
  ['Already reminded is skipped', [E('A')], [C('A', 'Checkpoint 1', T, { reminderSent: T + ' 12:30' })], 0],
  ['Entry with a verdict is skipped', [E('A', { status: 'Win' })], [C('A', 'Checkpoint 1', T)], 0],
  ['Entry with no checkpoints is skipped', [E('A')], [], 0],
  ['Checkpoint with no due date is skipped', [E('A')], [C('A', 'Checkpoint 1', '')], 0],
  ['Entry with no campaign is skipped', [E('A', { campaign: '' })], [C('A', 'Checkpoint 1', T)], 0],
  ['Future checkpoint waits', [E('A')], [C('A', 'Checkpoint 1', '2026-11-05')], 0],
  ['Due today is sent', [E('A')], [C('A', 'Checkpoint 1', T)], 1]
];
cases.forEach(function (t) { var p = lbPlanReminders(t[1], t[2], T); check(t[0], p.length === t[3], p.length + ' sent'); });
var latest = lbPlanReminders([E('A')], [C('A', 'Checkpoint 1', '2026-10-20'), C('A', 'Checkpoint 2', T)], T);
check('Only the latest due checkpoint is reminded', latest.length === 1 && latest[0].cp.name === 'Checkpoint 2');
var latestDone = lbPlanReminders([E('A')], [C('A', 'Checkpoint 1', '2026-10-20'), C('A', 'Checkpoint 2', T, { reminderSent: 'x' })], T);
check('…and an older unreviewed one is not re-sent', latestDone.length === 0);
var wk = lbPlanReminders([E('A')], [C('A', 'Checkpoint 1', '2026-10-31')], T);
check('Saturday checkpoint goes out Monday as "was due"', wk.length === 1 && wk[0].late);
check('Weekday check', lbIsWeekday('2026-11-02') && !lbIsWeekday('2026-10-31') && !lbIsWeekday('2026-11-01'));

// 5. number formats
check('Indian rupee format', lbInr(762) === '₹762' && lbInr(1662) === '₹1,662' && lbInr(1234567) === '₹12,34,567' && lbInr(100000) === '₹1,00,000');
check('Read numbers from text', lbNumber('₹1,662') === 1662 && lbNumber('14.4%') === 14.4 && lbNumber('₹5,302/day') === 5302 && lbNumber('') === null);

// 6. the sample message
var now = lbMetricNow(feed, plan[0].entry, plan[0].cp.due);
var msg = lbBuildMessage(plan[0], now, { style: 'plain', link: '' });
var banned = (typeof BANNED_WORDS !== 'undefined') ? BANNED_WORDS : []; // private list kept off GitHub (tests/private_banned_words.js)
var hit = banned.filter(function (w) { return msg.indexOf(w) >= 0; });
check('Message has none of the original words', hit.length === 0, hit.join(', '));

// ---------- Build 2
// 7. working days and weeks
check('Working days: Fri 30 Oct → Mon 2 Nov = 1', lbWorkingDaysBetween('2026-10-30', '2026-11-02') === 1);
check('Working days: Tue 27 Oct → Mon 2 Nov = 4', lbWorkingDaysBetween('2026-10-27', '2026-11-02') === 4);
var wk2 = lbWeekOf('2026-11-02'), wk3 = lbWeekOf('2026-11-08');
check('Week runs Mon–Sun', wk2.start === '2026-11-02' && wk2.end === '2026-11-08' && wk3.start === '2026-11-02', JSON.stringify(wk2));

// 8. follow-ups
var fu = lbPlanFollowUps(entries, cps, D.demoToday, 2);
check('Demo today: 1 follow-up, PL-0036 Checkpoint 2 (4 working days late)', fu.length === 1 && fu[0].entry.id === 'PL-0036' && fu[0].cp.name === 'Checkpoint 2' && fu[0].lateDays === 4,
  fu.map(function (f) { return f.entry.id + ' ' + f.cp.name + ' ' + f.lateDays; }).join(', '));
var fu3 = lbPlanFollowUps(entries, cps, '2026-11-03', 2);
check('3 Nov: follow-up for PL-0035 Final; PL-0036 moves on to its Final Check', fu3.length === 1 && fu3[0].entry.id === 'PL-0035',
  fu3.map(function (f) { return f.entry.id + ' ' + f.cp.name; }).join(', '));
check('Follow-up goes once only', lbPlanFollowUps([E('A')], [C('A', 'Checkpoint 1', '2026-10-27', { reminderSent: 'x', followUpSent: 'y' })], T, 2).length === 0);
check('No follow-up before the wait is over', lbPlanFollowUps([E('A')], [C('A', 'Checkpoint 1', '2026-10-30', { reminderSent: 'x' })], T, 2).length === 0);
check('No follow-up if never reminded', lbPlanFollowUps([E('A')], [C('A', 'Checkpoint 1', '2026-10-27')], T, 2).length === 0);
check('No follow-up once reviewed', lbPlanFollowUps([E('A')], [C('A', 'Checkpoint 1', '2026-10-27', { reminderSent: 'x', reviewedOn: '2026-10-29' })], T, 2).length === 0);
check('Reminder and follow-up never hit the same checkpoint', !plan.some(function (p) { return fu.some(function (f) { return f.cp === p.cp; }); }));

// 9. scoreboard numbers on demo today
var st = lbStats(entries, cps, D.demoToday), k = st.kpi;
var cnt = {}; entries.forEach(function (e) { cnt[e.status] = (cnt[e.status] || 0) + 1; });
check('Status mix = shared data (13 Win, 12 Loss, 4 Reverted, 4 No change, 3 Check due, 3 Live)', cnt.Win === 13 && cnt.Loss === 12 && cnt.Reverted === 4 && cnt['No change'] === 4 && cnt['Check due'] === 3 && cnt.Live === 3, JSON.stringify(cnt));
check('KPIs: 39 logged, 33 closed, win rate 39%', k.logged === 39 && k.closed === 33 && lbPct(k.winRate) === '39%', JSON.stringify(k));
check('KPIs: 1 due today, 4 due this week, 2 overdue, 3 entries waiting', k.dueToday === 1 && k.dueWeek === 4 && k.overdue === 2 && k.waiting === 3, JSON.stringify(k));
var sumCat = st.byCategory.reduce(function (s, r) { return s + r.logged; }, 0), sumOwn = st.byOwner.reduce(function (s, r) { return s + r.Win; }, 0), sumCh = st.byChannel.reduce(function (s, r) { return s + r.closed; }, 0);
check('Category, owner and channel tables add up to the totals', sumCat === 39 && sumOwn === 13 && sumCh === 33, sumCat + ' / ' + sumOwn + ' / ' + sumCh);
check('Biggest wins: 5, best first, all improvements', st.wins.length === 5 && st.wins.every(function (w, i) { return w.better > 0 && (!i || st.wins[i - 1].better >= w.better); }),
  st.wins.map(function (w) { return w.entry.id + ' +' + Math.round(w.better * 100) + '%'; }).join(', '));
var wr = st.weekRows.map(function (r) { return r.entry.id + ' ' + r.cp.name + ' ' + r.state; });
check('This Week: 6 rows (4 this week + 2 overdue)', st.weekRows.length === 6, wr.join(' | '));

// 10. digest + follow-up text
var dg = lbBuildDigest(st, { style: 'plain' });
check('Digest title counts 4 checkpoints and win rate 39%', dg.indexOf('4 checkpoints · win rate 39%') >= 0);
check('Digest fits in one Discord message', dg.length < 2000, dg.length + ' chars');
var fmsg = lbBuildMessage(fu[0], null, { style: 'plain' });
check('Follow-up says overdue by 4 working days and loops in Lead 1', fmsg.indexOf('overdue by 4 working days') >= 0 && fmsg.indexOf(' 1, looping you in') >= 0);
var allText = dg + fmsg;
check('Digest + follow-up have none of the original words', banned.every(function (w) { return allText.indexOf(w) < 0; }));
EXTRA_OUT = '\n\n----- Monday digest (plain) -----\n' + dg + '\n\n----- follow-up (plain) -----\n' + fmsg;

results.join('\n') + '\n\n' + (fails ? fails + ' FAILED' : 'All ' + results.length + ' tests passed') +
  '\n\n----- sample reminder (plain text) -----\n' + msg +
  '\n\n----- as Discord sends it -----\n' + lbBuildMessage(plan[0], now, { style: 'discord', link: 'https://example.com/sheet#gid=0&range=A40' }) + EXTRA_OUT;
