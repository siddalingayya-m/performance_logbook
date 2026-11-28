// Off-line check of the demo page (site.js) with a fake page, run by tests/run_tests.sh
var nodes = {};
function node(id) { return nodes[id] = nodes[id] || { id: id, innerHTML: '', textContent: '', setAttribute: function () {}, addEventListener: function () {} }; }
var document = { getElementById: node, querySelectorAll: function () { return []; } };
var window = {};
//SITE//
var P = window.LB_PAGE, out = [], ok = function (name, cond, info) { out.push((cond ? 'PASS ' : 'FAIL ') + name + (info ? '  · ' + info : '')); };
var days = ['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06'];
var kinds = days.map(function (d) { return d.slice(8) + ':' + P.replay(d).posts.map(function (p) { return p.kind; }).join('+'); });
ok('Mon 2 Nov posts reminder + follow-up + digest', kinds[0] === '02:reminder+follow+digest', kinds.join(' '));
var tue = P.replay('2026-11-03').posts.map(function (p) { return p.text.split('\n')[1]; });
ok('Tue 3 Nov: PL-0034 and PL-0036 Final Checks due, PL-0035 follow-up', tue.length === 3 && /PL-0034/.test(tue.join()) && /PL-0036/.test(tue.join()) && /PL-0035/.test(tue.join()), tue.join(' | '));
ok('Nothing is posted twice across the week', (function () { var all = []; days.forEach(function (d) { P.replay(d).posts.forEach(function (p) { all.push(p.text.split('\n').slice(0, 2).join(' ')); }); }); return all.length === new Set(all).size; })());
ok('Page shows the scoreboard win rate 39%', /39%/.test(nodes.tiles.innerHTML));
ok('Feed renders bold, code block, link and mentions', /<strong>/.test(nodes.feed.innerHTML) && /<pre>/.test(nodes.feed.innerHTML) && /<a href="https:\/\/docs.google.com/.test(nodes.feed.innerHTML) && /class="mention"/.test(nodes.feed.innerHTML));
ok('This Week table lists 6 checkpoints on 2 Nov', (nodes.week.innerHTML.match(/class="state/g) || []).length === 6);
ok('Biggest wins table has 5 rows', (nodes.wins.innerHTML.match(/class="better"/g) || []).length === 5);
ok('Text is escaped (no raw < from data)', P.md('a <b> **c**') === 'a &lt;b&gt; <strong>c</strong>');
out.join(String.fromCharCode(10));
