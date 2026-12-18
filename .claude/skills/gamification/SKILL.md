---
name: gamification
description: Design and tune Taayd's engagement systems – XP, levels, daily streaks, daily goal minutes, hearts, badges, milestone chests, daily and weekly challenges, lesson-complete celebrations (src/engine/gamification.ts, src/store/state.ts, SidePanel, ProfileScreen). Use whenever the task mentions XP, streaks, hearts, rewards, achievements, motivation, challenges, "make it more addictive/fun", or balancing difficulty versus reward.
---

# Gamification & Engagement Designer

Motivate a busy adult to practise a little every day for months. Reward **consistency over perfection** –
a learner who shows up with 60% accuracy is winning.

## Current systems

| System | Where | Rule |
|---|---|---|
| XP | `lessonXp()` | base 10 (scenario 15, checkpoint 20) + up to 5 accuracy + 5 perfect + streak bonus (⌊streak/3⌋, max 5); replays −3, min 5 |
| Level | `level()` | cumulative curve 60·n^1.4 |
| Streak | `touchStreak/liveStreak` | any XP or active seconds on a calendar day; broken if last activity < yesterday |
| Daily goal | settings.dailyGoalMin (default 10) | active lesson seconds, ring in top bar/side panel |
| Hearts | 5 max, refill 1 / 30 min | lost only on wrong answers in lessons/checkpoints; never in practice or speaking; finishing practice returns one |
| Badges | `BADGES` | data-driven tests on state; popup via `pendingBadges` |
| Chests | path, per unit | +20 XP once a unit is complete |
| Challenges | `dailyChallenge()` (rotates), `weeklyChallenge()` | counters in `state.days[YYYY-MM-DD]` |

## Principles

- **Never punish speaking.** Pronunciation needs many attempts; hearts would discourage the most valuable
  practice.
- Provide a path out of every fail state (out of hearts → practice earns a heart).
- Celebrate small wins immediately; save big celebrations for checkpoints and streak milestones.
- Avoid dark patterns (fake urgency, guilt). Streak reminders should be kind.
- Variety beats repetition: rotate challenges, mix exercise types, put scenarios between drill units.

## Adding a badge (example)

```ts
{ id: 'weather', title: 'Weerman', desc: 'Finish the Weather unit', icon: '🌦️', test: (s, c) => unitDone(s, c, 'u-weather') },
```
Badges are evaluated after every state change; keep `test` cheap and pure. Add a unit test in
`src/engine/engine.test.ts` for any new rule that involves dates (use fixed timestamps).
