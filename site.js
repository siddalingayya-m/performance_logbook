(function () {
  var D = SAMPLE_DATA, SHEET = 'https://docs.google.com/spreadsheets/d/1QeNobBQf9dG_kRF0U2MAUgWHAvOUx6UvZgAiei-HbkA/edit?usp=sharing';
  var FEED = lbFeedIndex(lbFeedRows(D));
  var START = D.demoToday, DAYS = [0, 1, 2, 3, 4].map(function (i) { return lbIso(lbDay(START) + i); });

  function fresh() {
    var entries = D.entries.map(function (r, i) {
      return { row: i + 3, id: r[0], liveSince: r[2], channel: r[3], campaign: r[5], adset: r[6], ad: r[7], category: r[8],
        what: r[9], why: r[10], judgeBy: r[11], before: r[12], owner: r[13], reviewer: r[14], status: r[15] };
    });
    var byId = {}; entries.forEach(function (e) { byId[e.id] = e; });
    var cps = D.checkpoints.map(function (r) {
      return { entryId: r[0], name: r[1], step: lbStep(r[1]), days: r[2], metricNow: r[3], trend: r[4], reviewedOn: r[5],
        reminderSent: r[6], followUpSent: '', changeAfter: r[7], due: r[8] };
    });
    return { entries: entries, cps: cps };
  }

  // run the bot on every weekday from the demo start up to `day`; return what it posted on `day`
  function replay(day) {
    var s = fresh(), posts = [];
    DAYS.filter(function (d) { return d <= day; }).forEach(function (d) {
      var out = [];
      lbPlanReminders(s.entries, s.cps, d).forEach(function (p) {
        var now = lbMetricNow(FEED, p.entry, p.cp.due);
        out.push({ kind: 'reminder', text: lbBuildMessage(p, now, { style: 'discord', link: SHEET }) });
        p.cp.reminderSent = d + ' 12:30';
        if (!p.cp.metricNow && now) p.cp.metricNow = now.text;
        if (LOGBOOK.openStatuses.indexOf(p.entry.status) >= 0) p.entry.status = 'Check due';
      });
      lbPlanFollowUps(s.entries, s.cps, d, 2).forEach(function (p) {
        var now = lbMetricNow(FEED, p.entry, p.cp.due);
        out.push({ kind: 'follow', text: lbBuildMessage(p, now, { style: 'discord', link: SHEET }) });
        p.cp.followUpSent = d + ' 12:30';
        if (!p.cp.metricNow && now) p.cp.metricNow = now.text;
      });
      if (new Date(lbDay(d) * 86400000).getUTCDay() === 1) {
        out.push({ kind: 'digest', text: lbBuildDigest(lbStats(s.entries, s.cps, d), { style: 'discord', link: SHEET }) });
      }
      if (d === day) posts = out;
    });
    return { posts: posts, stats: lbStats(s.entries, s.cps, day) };
  }

  function esc(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function md(t) {
    var parts = String(t).split('```'), html = '';
    parts.forEach(function (p, i) {
      if (i % 2) { html += '<pre>' + esc(p.replace(/^\n|\n$/g, '')) + '</pre>'; return; }
      html += esc(p)
        .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/\[([^\]]+)\]\((https:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
        .replace(/@(Exec \d|Lead \d)/g, '<span class="mention">@$1</span>');
    });
    return html.replace(/<\/pre>\n+/g, '<\/pre>').replace(/\n{3,}/g, '\n\n');
  }
  var TAG = { reminder: ['reminder', 'Due today'], follow: ['follow', 'Follow-up'], digest: ['digest', 'Monday digest'] };
  var AV = { reminder: '📒', follow: '⏰', digest: '🗓️' };

  function short(iso) { return lbWeekdayShort(iso) + ' ' + lbNiceDate(iso).slice(0, 6); }
  function pct(x) { return x == null ? '–' : Math.round(x * 100) + '%'; }
  function bars(rows) {
    return rows.filter(function (r) { return r.closed; }).map(function (r) {
      return '<div class="bar"><div>' + esc(r.name) + '<div class="meta">' + r.Win + ' of ' + r.closed + ' closed</div></div>' +
        '<div class="track"><div class="fill" style="width:' + Math.round((r.winRate || 0) * 100) + '%"></div></div><div class="n">' + pct(r.winRate) + '</div></div>';
    }).join('');
  }

  function render(day) {
    var r = replay(day), st = r.stats, k = st.kpi;
    document.querySelectorAll('.day').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.day === day)); });
    document.getElementById('feedcount').textContent = short(day) + ' 2026 · ' + r.posts.length + ' post' + (r.posts.length === 1 ? '' : 's');
    document.getElementById('feed').innerHTML = r.posts.length ? r.posts.map(function (p) {
      return '<article class="post"><div class="avatar">' + AV[p.kind] + '</div><div><div class="who">Performance Logbook<em>BOT · 12:30</em>' +
        '<span class="tag ' + TAG[p.kind][0] + '">' + TAG[p.kind][1] + '</span></div><div class="body">' + md(p.text) + '</div></div></article>';
    }).join('') : '<div class="empty">Nothing to post today. Every checkpoint that came due has been reminded or followed up already.</div>';

    var tiles = [['Changes logged', k.logged, ''], ['Win rate', pct(k.winRate), 'good'], ['Closed', k.closed, ''], ['Waiting', k.waiting, k.waiting ? 'warn' : ''],
      ['Due today', k.dueToday, k.dueToday ? 'warn' : ''], ['Due this week', k.dueWeek, ''], ['Overdue', k.overdue, k.overdue ? 'bad' : '']];
    document.getElementById('tiles').innerHTML = tiles.map(function (t) { return '<div class="tile ' + t[2] + '"><b>' + t[1] + '</b><span>' + t[0] + '</span></div>'; }).join('');
    document.getElementById('bycat').innerHTML = bars(st.byCategory);
    document.getElementById('byowner').innerHTML = bars(st.byOwner);

    document.getElementById('weeksub').textContent = 'Week of ' + short(st.week.start) + ' – ' + short(st.week.end) + ' 2026, as it stands on ' + short(day) + '. Late items from earlier weeks are included.';
    var owners = [], html = '<tr><th>When</th><th>Entry</th><th>Checkpoint</th><th>Campaign</th><th>Change</th><th>Judge by</th><th>Before</th><th>Now</th></tr>';
    st.weekRows.forEach(function (w) { if (owners.indexOf(w.owner) < 0) owners.push(w.owner); });
    owners.forEach(function (o) {
      html += '<tr><td class="owner" colspan="8">👤 ' + esc(o) + '</td></tr>';
      st.weekRows.filter(function (w) { return w.owner === o; }).forEach(function (w) {
        var cls = w.state === 'Overdue' ? 'late' : w.state === 'Due today' ? 'today' : w.state === 'Reviewed' ? 'done' : '';
        var label = w.state === 'Overdue' ? 'Late ' + w.lateDays + ' working day' + (w.lateDays === 1 ? '' : 's') : w.state === 'Due today' ? 'Today' : w.state === 'Reviewed' ? '✓ Reviewed' : short(w.cp.due);
        html += '<tr><td class="state ' + cls + '">' + label + '</td><td><b>' + esc(w.entry.id) + '</b></td><td>' + esc(w.cp.name) + '</td><td>' + esc(w.entry.campaign) +
          '</td><td>' + esc(w.entry.what) + '</td><td>' + esc(w.entry.judgeBy) + '</td><td>' + esc(w.entry.before) + '</td><td>' + esc(w.cp.metricNow || '–') + '</td></tr>';
      });
    });
    document.getElementById('week').innerHTML = html;

    document.getElementById('wins').innerHTML = '<tr><th>Entry</th><th>Campaign</th><th>What changed</th><th>Judge by</th><th>Before</th><th>Final</th><th>Better by</th></tr>' +
      st.wins.map(function (w) {
        return '<tr><td><b>' + esc(w.entry.id) + '</b></td><td>' + esc(w.entry.campaign) + '</td><td>' + esc(w.entry.what) + '</td><td>' + esc(w.entry.judgeBy) +
          '</td><td>' + esc(w.before) + '</td><td>' + esc(w.final) + '</td><td class="better">+' + Math.round(w.better * 100) + '%</td></tr>';
      }).join('');
  }

  document.getElementById('days').innerHTML = DAYS.map(function (d) {
    return '<button class="day" type="button" data-day="' + d + '">' + lbWeekdayShort(d) + ' ' + lbNiceDate(d).slice(0, 6) + '<small>' + (d === START ? 'demo "today"' : 'next day') + '</small></button>';
  }).join('');
  document.querySelectorAll('.day').forEach(function (b) { b.addEventListener('click', function () { render(b.dataset.day); }); });
  render(START);
  if (typeof window !== 'undefined') window.LB_PAGE = { replay: replay, md: md };
})();