# Dot Universe

Two browser games that share one account and feed into each other: **DotSlayer**, a top-down roguelike shooter with 150 procedurally generated floors, and **Dot Clicker**, an idle/incremental game. Built with Next.js, Phaser 3 and Supabase, deployed on Vercel.

[![▶ Play](https://img.shields.io/badge/%E2%96%B6%20Play-dotslayer.live-00d9ff?style=for-the-badge)](https://www.dotslayer.live)

[![CI](https://github.com/JROtto5/dot-universe/actions/workflows/ci.yml/badge.svg)](https://github.com/JROtto5/dot-universe/actions/workflows/ci.yml)
![Next.js 14](https://img.shields.io/badge/Next.js-14-black?style=flat-square&logo=next.js)
![Phaser 3](https://img.shields.io/badge/Phaser-3-8a2be2?style=flat-square)
![Supabase](https://img.shields.io/badge/Supabase-Auth%20%7C%20Postgres-3ecf8e?style=flat-square&logo=supabase)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?style=flat-square&logo=typescript)

![DotSlayer gameplay](docs/gameplay.png)

---

## Status: finished (Dec 2026)

Dot Universe is done. The last polish pass ended on 31 December 2026, and both games are live and playable at [dotslayer.live](https://www.dotslayer.live) on desktop and phone. No new features are planned. [LESSONS.md](LESSONS.md) covers what building it taught us.

**What it is:** a top-down roguelike shooter (DotSlayer) and an idle clicker (Dot Clicker) that share one account and boost each other.

**How to play:**
1. Open [dotslayer.live](https://www.dotslayer.live) and press **Play Now**. You don't need an account. Guest progress is saved in your browser.
2. Pick a class and press **Start**.
3. Desktop: move with WASD, then aim and hold the left mouse button to fire. An empty magazine reloads on its own (R reloads instantly). Phone: the left thumb moves, and the right thumb aims and fires (a still thumb targets the nearest enemy). DASH and reload buttons sit beside it.
4. Clear every enemy to finish a floor. A boss guards every 10th floor. Spend money in the shop (B, or the cart button on phones) and skill points in the skill tree (T, or ⚡).
5. Sign in any time to get cloud saves, the global leaderboard and cross-device progress.

**What's in it:** 150 campaign floors plus endless mode, 6 classes, bosses, a shop, a skill tree, gear and item sets, prestige / NG+, challenge modes, daily and weekly challenges, and the Dot Clicker idle game with prestige layers. The two games feed each other bonuses.

**Final polish pass (Dec 2026):** guest play without sign-up; phone support (menu layout, twin-stick touch controls, compact HUD); enemies that come to you at the start of a floor; contact damage that no longer depends on frame rate; auto-reload; minimap and copy fixes. See PRs #4 to #11.

---

## Features

### DotSlayer: roguelike shooter
- **150 procedurally generated floors** with themed environments, floor modifiers, elite and treasure floors, and a boss every 10th floor
- **6 player classes** (Soldier, Gunslinger, Tank, Assassin, Berserker, Vampire), each with its own starting weapon and stat profile
- Skill tree, shop, inventory with item sets, weapon mastery, crafting and companions
- Prestige / NG+ meta-progression with a talent tree
- Endless mode and unlockable challenge modes (Boss Rush, Survival, Speed Run, Hardcore)
- Daily and weekly challenges, a rotating weekly modifier, and achievements
- **3 save slots**: in the cloud when signed in, in the browser for guests. Plus a **global leaderboard** for signed-in players
- **Touch controls** on phones: a floating move stick, an aim/fire stick with light aim assist, DASH and reload buttons

### Dot Clicker: idle / incremental
- Buildings, upgrades, prestige and ascension layers
- Offline progress
- Cloud-synced saves

### Platform
- Hub page, player profiles, news page
- Guest play (no account, progress saved in the browser, no cloud writes), plus Google OAuth and email/password sign-in
- SEO metadata, JSON-LD structured data, sitemap, generated Open Graph images, PWA manifest

![DotSlayer start menu](docs/menu.png)

<img src="docs/phone.png" alt="DotSlayer on a phone with touch controls" width="260">

---

## Architecture

```
Next.js App Router (React)            Phaser 3 (client-only)
 ├─ app/page.tsx      landing          lib/game/GameWrapper.tsx  mounts the Phaser.Game
 ├─ app/slayer/       DotSlayer page   lib/game/MenuScene.ts     start menu, saves, leaderboard
 ├─ app/clicker/      Dot Clicker      lib/game/GameSceneV3.ts   main gameplay scene
 ├─ app/hub, profile, news, login      lib/game/*System.ts       gameplay systems (singletons)
 └─ app/auth/callback OAuth code exchange
                │
                ▼
        lib/supabase/*  ── Supabase (Postgres + Auth, row-level security)
```

- **React / Phaser bridge.** Phaser is loaded with `next/dynamic` (`ssr: false`) so it never runs on the server. React owns routing, auth and the HUD overlay; Phaser owns the canvas. The game emits events through `window.dispatchEvent(new CustomEvent('gameEvent', ...))` and the React page listens for them to update the HUD. The signed-in user is passed into Phaser via the game registry.
- **Auth.** Supabase Auth (Google OAuth plus email/password). `AuthContext` exposes the session to the app; `/auth/callback` exchanges the OAuth code for a session. The game pages also accept a guest (`isGuest` in `AuthContext`, a localStorage flag cleared on sign-in). For guests, `SaveManager` keeps save slots in localStorage, and nothing is written to Supabase. Hub and profile require a signed-in user.
- **Cloud saves.** `SaveManager` stores DotSlayer runs in three slots per user (player state, floor, alive/dead flag); `ClickerSyncService` syncs Dot Clicker state. Tables are protected with row-level security so users can only read and write their own rows.
- **Leaderboards and stats.** `LeaderboardService` reads and writes the global score table; `SlayerStatsService`, `SlayerProgressService`, `AchievementService` and `DailyChallengeService` persist long-term progress.
- **Cross-game synergy.** `CrossGameSynergy.ts` reads both games' stats and computes bonuses in each direction, for example:
  - Dot Clicker prestiges give DotSlayer +5% damage each (capped at 100%), extra starting cash and an XP boost
  - DotSlayer floors cleared give Dot Clicker +1% DPS each (capped at 100%); kills add click damage and boss kills raise the golden-dot chance
  - Combined progress rolls up into a shared "cross-game level"
- **Game systems** (prestige, settings, companions, cosmetics, mastery and so on) are singletons that persist to `localStorage`, guarded for SSR.

---

## Tech stack

| Layer | Technology |
|-------|------------|
| Framework | Next.js 14 (App Router), React 18 |
| Game engine | Phaser 3 (Arcade physics, WebGL) |
| Backend | Supabase: Postgres, Auth, row-level security |
| Language | TypeScript |
| Hosting | Vercel (auto-deploys from `main`) |

---

## Local development

**Prerequisites:** Node.js 18+ and a Supabase project (the free tier is fine).

```bash
git clone https://github.com/JROtto5/dot-universe.git
cd dot-universe
npm install

cp .env.example .env.local
# then fill in NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY
# (Supabase dashboard -> Project Settings -> API)

npm run dev          # http://localhost:3000
```

**Database:** in the Supabase SQL editor, run `supabase_schema.sql`, then the `supabase_migration_*.sql` files. To use Google sign-in, enable the Google provider in Supabase Auth and add `http://localhost:3000/auth/callback` as a redirect URL.

Other scripts:

```bash
npm run build        # production build
npm run start        # serve the production build
npx tsc --noEmit     # type-check
```

---

## DotSlayer controls

| Input | Action |
|-------|--------|
| WASD | Move |
| Mouse / left click | Aim / shoot (hold to auto-fire) |
| R | Reload (an empty magazine also reloads on its own) |
| 1-3 | Switch weapon |
| Space / Q / F | Abilities |
| T | Skill tree |
| B | Shop |
| I | Inventory / gear |
| E | Casino |
| Esc | Pause menu |

On phones (touch screens) the run shows on-screen controls instead: a left stick to move, a right stick to aim and fire, DASH and reload buttons, and a top-right row for shop, skill tree, inventory and pause.

---

## License

MIT. See [LICENSE](LICENSE).
