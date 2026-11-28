// Performance Logbook · all wording, emojis, lists and colours in one place.
// Change a word here and every tab, dropdown and chat message follows.

var LOGBOOK = {
  name: 'Performance Logbook',

  tabs: {
    entries: '📘 Entries',
    checkpoints: '⏱️ Checkpoints',
    scoreboard: '🏁 Scoreboard',
    thisWeek: '🗓️ This Week',
    settings: '⚙️ Settings',
    feed: '📊 Daily Feed'
  },

  entryColumns: ['Entry ID', 'Logged on', 'Live since', 'Channel', 'Campaign', 'Ad set / ad group', 'Ad',
    'Category', 'What changed', 'Why (hypothesis)', 'Judge-by metric', 'Before', 'Owner', 'Reviewer',
    'Status', 'Next action', 'Learning'],
  checkpointColumns: ['Entry ID', 'Checkpoint', 'Step', 'Days after previous', 'Due date', 'Metric now',
    'Trend', 'Reviewed on', 'Reminder sent', 'Follow-up sent', 'Change made after this check'],
  feedColumns: ['Date', 'Campaign ID', 'Ad (blank = whole campaign)', 'Spend (₹)', 'Leads', 'Impressions', '3-sec views'],

  // [title in column A, short line beside it]
  titles: {
    entries: ['📘 Entries', 'One row per change. Every channel in one table.'],
    checkpoints: ['⏱️ Checkpoints', 'Up to three reviews per entry. Due dates chain forward and fill in by themselves.'],
    scoreboard: ['🏁 Scoreboard', 'Refreshes when the sheet opens, after every bot run and when a status or review date changes.'],
    thisWeek: ['🗓️ This Week', 'Tick ✅ when you have reviewed a checkpoint. It fills in "Reviewed on" for you.'],
    settings: ['⚙️ Settings', 'People, checkpoint lengths and bot switches.'],
    feed: ['📊 Daily Feed', 'Made-up daily numbers the bot reads to pre-fill "Metric now".']
  },
  thisWeekColumns: ['✅ Reviewed', 'When', 'Entry ID', 'Checkpoint', 'Due date', 'Channel', 'Campaign', 'What changed', 'Judge by', 'Before', 'Metric now'],

  channels: ['Google', 'Meta', 'Bing'],
  channelLabel: { Google: 'Google Ads', Meta: 'Meta Ads', Bing: 'Bing Ads' },
  categories: ['Bid', 'Budget', 'Keyword add', 'Keyword pause', 'Negative keyword', 'Match type', 'Ad copy',
    'Creative swap', 'Audience add', 'Audience exclude', 'Bid strategy', 'Landing page', 'Targeting', 'Structure',
    'Tracking / goal', 'Other'],
  // default days per checkpoint and how many checkpoints (1 = Final Check only)
  categoryDefaults: {
    'Bid': [7, 3], 'Budget': [7, 3], 'Keyword add': [14, 2], 'Keyword pause': [14, 2], 'Negative keyword': [14, 2],
    'Match type': [14, 2], 'Ad copy': [7, 2], 'Creative swap': [7, 2], 'Audience add': [14, 2],
    'Audience exclude': [14, 2], 'Bid strategy': [14, 2], 'Landing page': [14, 2], 'Targeting': [14, 1],
    'Structure': [21, 2], 'Tracking / goal': [21, 1], 'Other': [14, 2]
  },
  judgeByMetrics: ['CPL', 'CPQL', 'Qualified %', 'ROI', 'CTR', 'CPC', 'Hook rate', 'Spend per day'],
  lowerIsBetter: ['CPL', 'CPQL', 'CPC', 'CPM'],
  checkpointNames: ['Checkpoint 1', 'Checkpoint 2', 'Final Check'],
  trends: ['▲ Improving', '▬ Steady', '▼ Slipping'],
  steadyBand: 0.05, // a move smaller than ±5% suggests "Steady"
  statuses: ['Logged', 'Live', 'Check due', 'Win', 'Loss', 'No change', 'Reverted'],
  closedStatuses: ['Win', 'Loss', 'No change', 'Reverted'],
  openStatuses: ['', 'Logged', 'Live'], // the bot moves these to "Check due" when it sends a reminder
  nextActions: ['Scale up', 'Try a variant', 'Keep watching', 'Revert', 'Save the learning'],

  people: [
    ['Exec 1', 'Owner', 'Google Ads', ''],
    ['Exec 2', 'Owner', 'Meta Ads', ''],
    ['Exec 3', 'Owner', 'Bing Ads / support', ''],
    ['Lead 1', 'Reviewer', 'Cc on every reminder', '']
  ],

  // chat message wording. {placeholders} are filled in by the bot.
  msg: {
    icon: '📒',
    titleDueToday: 'Checkpoint due today',
    titleWasDue: 'Checkpoint was due {due}',
    titleOverdue: 'Checkpoint overdue by {n} working day{s}',
    iconFollowUp: '⏰',
    calloutFollowUp: '{owner}, this check is still open. {reviewer}, looping you in.',
    subline: '{id} · {channel} · {step}',
    stepInterim: '{name} of {total}',
    stepFinal: 'Final Check ({n} of {total})',
    callout: '{owner}, time to check this change. cc {reviewer}',
    fieldCampaign: 'Campaign',
    fieldChange: 'Change',
    fieldWhy: 'Why',
    fieldJudge: 'Judge by',
    fieldBefore: 'Before',
    nowPart: 'Now {now} ({arrow}{pct}%)',
    nowMissing: 'Now: fill in at the check',
    trendPart: 'Suggested trend: {trend}',
    changesSince: 'Changes since: {list}',
    footer: 'Live since {live} · Checkpoint due {due}',
    link: '➜ Open entry {id}'
  },

  // Monday digest wording
  digest: {
    icon: '🗓️',
    title: 'Logbook week ahead · {count} checkpoint{s} · win rate {winRate}',
    weekLine: 'Week of {from} – {to}',
    nothing: 'No checkpoints this week. A good week to log new tests.',
    ownerLine: '{owner} · {count} this week',
    itemLine: '  • {when}  {id} {checkpoint} · {campaign} · {category}',
    overdueHead: '⏰ Still open from before ({count})',
    overdueLine: '  • {id} {checkpoint} · was due {due} · {owner} · {days} working day{s} late',
    scoreLine: '🏁 So far: {win} wins · {loss} losses · {none} no change · {reverted} reverted · win rate {winRate}',
    link: 'Open This Week'
  },

  colours: {
    ink: '#1B2B3A',        // header band
    inkText: '#FFFFFF',
    title: '#0F766E',      // title row text
    band: '#F4F1EA',       // zebra rows
    formula: '#E8EEF3',    // auto-filled columns
    status: {
      'Logged': ['#EEF2F6', '#334155'], 'Live': ['#DBEAFE', '#1E40AF'], 'Check due': ['#FEF3C7', '#92400E'],
      'Win': ['#DCFCE7', '#166534'], 'Loss': ['#FEE2E2', '#991B1B'], 'No change': ['#E5E7EB', '#374151'],
      'Reverted': ['#EDE9FE', '#5B21B6']
    },
    trend: { '▲ Improving': '#166534', '▬ Steady': '#475569', '▼ Slipping': '#991B1B' }
  },
  font: 'Lexend'
};
