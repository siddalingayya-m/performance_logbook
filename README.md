# Performance Logbook

**Every campaign change logged with a hypothesis and one metric to judge it by. A bot then makes sure each one gets reviewed on time and ends as a win, a loss or no change.**

Live demo: **[performance-logbook.vercel.app](https://performance-logbook.vercel.app)** · Try it: **[View the sheet](https://docs.google.com/spreadsheets/d/1QeNobBQf9dG_kRF0U2MAUgWHAvOUx6UvZgAiei-HbkA/edit?usp=sharing)** · **[Make your own copy](https://docs.google.com/spreadsheets/d/1QeNobBQf9dG_kRF0U2MAUgWHAvOUx6UvZgAiei-HbkA/copy)** · Works without login · All data is made up

![Scoreboard: win rate, due and overdue checkpoints, win rate by category, biggest wins](docs/scoreboard.png)

## The problem
A paid-media team makes dozens of changes a week: budgets, bids, keywords, creatives, audiences. Most are never checked again.
- Nobody writes down **why** a change was made, so there is nothing to judge it against.
- Review dates live in people's heads, so checks slip and **losing changes keep spending**.
- Learnings are lost when people move on, and the team can't say **how often its changes actually work**.

## What it does
- **📘 Entries:** one row per change, all channels (Google, Meta, Bing) in one table. Each row has what changed, the hypothesis, the one **judge-by metric** (CPL, hook rate, spend per day…), the "before" value, the owner and the final verdict.
- **⏱️ Checkpoints:** up to three reviews per change (Checkpoint 1, Checkpoint 2, Final Check). Due dates **chain forward** from the go-live date by formula, with a default length for each change type (budget 7 days, keywords 14, structure 21…).
- **📨 Reminder bot:** every weekday at midday it posts to Discord or Slack when a checkpoint is due. It tags the owner, copies the reviewer, and **pre-fills "metric now" from the data**. For example: CPL ₹762 → ₹919 (▲21%), suggested trend ▼ Slipping. The owner still makes the call.
- **⏰ Overdue follow-up:** one nudge if a checkpoint is still not reviewed 2 working days later, with the reviewer looped in.
- **🗓️ Monday digest:** the week's checkpoints by owner, anything still late, and the running win rate.
- **🏁 Scoreboard:** win rate overall and by category, owner and channel; due today, this week and overdue; the biggest wins.
- **🗓️ This Week:** each owner's checkpoints, with a tick box that records the review.

| Reminder, follow-up and Monday digest in Discord | This Week |
|---|---|
| ![Reminder, follow-up and digest posted in Discord](docs/discord.png) | ![This Week tab](docs/this-week.png) |

### A reminder, as the bot sends it
```text
📒 Performance Logbook · Checkpoint due today
PL-0037 · Meta Ads · Checkpoint 2 of 3

@Exec 2, time to check this change. cc @Lead 1
Campaign  Meta_Leadgen_P2_C16
Change    Daily budget ₹16,500 → ₹19,800 (Budget)
Why       More budget should bring more leads at a similar CPL
Judge by  CPL
Before    ₹762   Now ₹919 (▲21%)   Suggested trend: ▼ Slipping

Live since 19 Oct 2026 · Checkpoint due 02 Nov 2026
➜ Open entry PL-0037
```

## How it works (simple version)
1. **Log a change** on Entries, then use **📒 Logbook → ➕ Add checkpoints**. The review dates appear, based on the change type.
2. **Every weekday the bot looks at each open change.** It takes only the latest checkpoint whose date has arrived. It skips it if it was already reviewed or reminded. Otherwise it posts once and stamps the sheet, so the message never repeats.
3. **For the "metric now" figure, it reads the daily numbers** for that campaign from the change date up to the day before the checkpoint, and compares them with the "before" value. A move of less than ±5% counts as "Steady".
4. **The owner reviews** the change, picks a trend and, at the Final Check, records the verdict (Win, Loss, No change or Reverted) and the next action. The Scoreboard updates by itself.

**Win rate** = wins ÷ changes closed with a verdict. On the sample data: 13 wins out of 33 closed = **39%**.

### Demo data
39 made-up changes from Feb to Oct 2026 for a made-up brand ("Brand Z"): budget moves, creative swaps, a campaign-budget to ad-set-budget switch, a new ad set in its learning phase, a delivery fix and search changes. The demo's "today" is **Mon 2 Nov 2026** (editable in Settings). On that date there is one checkpoint due, one overdue follow-up and the Monday digest.

## Try it yourself
1. Open **[Make your own copy](https://docs.google.com/spreadsheets/d/1QeNobBQf9dG_kRF0U2MAUgWHAvOUx6UvZgAiei-HbkA/copy)**. The script comes with the copy.
2. In your copy: **📒 Logbook → 👀 Preview today's reminders**. Google asks for permission the first time.
3. Optional: **🔗 Connect chat** with a webhook link from your own Discord or Slack channel, then **📨 Send today's reminders now**.

To set it up from scratch instead, paste the files in `apps_script/` into a new sheet's Apps Script editor and run `setupLogbook` (see [INSTALL.md](INSTALL.md)).

## What's in this repo
| Path | What |
|---|---|
| `apps_script/` | The Google Apps Script: `Config.gs` (all wording, lists, colours), `Logic.gs` (rules, no Google services, tested off-line), `Setup.gs` (builds the tabs), `Bot.gs` (reminders, follow-ups, digest), `Board.gs` (Scoreboard and This Week), `Data.gs` (bundled sample data) |
| `build/build_data.pl` | Rebuilds `Data.gs` from the shared made-up dataset |
| `tests/` | 42 logic tests and a dry run of the sheet code. Run `sh tests/run_tests.sh` on a Mac (no installs needed) |

## Built with Claude
I'm a performance marketer, not a developer. I designed this tool (the rules, the review flow, the metrics and the messages) and built it with Claude, testing every step against the data. It is a from-scratch rebuild, with made-up data, of a kind of tool I built for my team at work to keep our testing honest.
