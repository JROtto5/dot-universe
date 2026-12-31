# Lessons from Dot Universe

Dot Universe (DotSlayer + Dot Clicker) was built through 2026 and wrapped up in December 2026. These notes cover what it taught us, both the code and the game design. Most of them came out of the final polish pass, when we played it as a brand-new visitor would.

## Game design

1. **The first 30 seconds matter more than the 40th system.** By December the game had 150 floors, prestige, NG+, crafting, companions, a casino, a codex and weekly challenges. Yet a new player clicked Play, hit a sign-in form, and then started a floor where every enemy stood still at the edge of the screen. Fixing that opening (guest play, then enemies that come to you) did more for "is this fun?" than any system added that year. Prove the core loop first, then widen it.

2. **Don't make people sign up before they've played.** Requiring an account to see any gameplay is a wall, not a funnel. Guest mode was cheap once two ideas were kept apart: who owns the save slots (`saveOwnerId`, which can be a local guest) and who is signed in to the cloud (`currentUserId`). Sign-in is then the reward: cloud saves, the leaderboard and cross-device play.

3. **Silent failure states lose players.** With an empty magazine, holding fire did nothing until you found R. It wasn't hard, just invisible. Every "nothing happens" moment needs either feedback ("RELOADING") or an automatic default. Keep the expert shortcut (instant R, the Auto Reload upgrade) as a bonus, not a requirement.

4. **Pacing needs an owner.** Enemies only chased inside their attack range and spawned outside it, so floors had no tension until the player went looking. A tiny "director" that keeps 1-5 enemies engaged, scaled by floor depth, fixed it without touching enemy stats. Encounter pacing should be explicit code with one knob, not an emergent side effect of spawn rules.

5. **Design for the phone from day one or it won't happen.** DotSlayer had no touch input at all, and the menu and class picker overflowed a 390px screen. Touch controls arrived in the final week. They work, but they were bolted onto a layout built for 1280px with a keyboard. Check 390px early and often.

## Technical

6. **Never tie game rules to the frame rate.** Contact damage used `time.now % 500 < 50`, which passes on every frame inside a 50ms window: about 3 hits per half second at 60 fps and 7 at 144 Hz. Use per-entity timestamps (`now - lastHitAt >= 500`) for any cooldown.

7. **One owner per piece of UI.** The React HUD overlay and the Phaser in-canvas HUD both grew panels: health, mission, weapon, minimap, activity feed, enemy tracker, ability bar. They duplicated information and overlapped, especially on phones, and the React HUD even showed on the start menu. Pick which layer owns the HUD and send everything through it.

8. **Fragile engine assumptions break quietly.** The minimap read its label with `container.getAt(6)`. When a legend was added, index 6 pointed at another child and every floor load logged an error that nobody noticed. Separately, scroll-factor-0 containers still scale with camera zoom, which pushed the minimap off-screen. Keep named references to children, and test UI at the zoom levels the game really uses.

9. **Green CI is not "playable".** Type-check and build passed the whole time. The problems above were found by a headless Chromium harness that played the game and recorded numbers: time to first contact, distance to the nearest enemy, kills and HP over 30 seconds, and Supabase write counts for guests. Metrics like these beat screenshots for game feel, and they should exist from the first prototype.

10. **Small hygiene debts add up in public.** The site said "100 floors" for a 150-floor game. An agent memory file was served at `/CLAUDE.md`. Every page load 404'd on favicons that were never generated. The leaderboard inserted rows as `anonymous` for signed-out players. Keep one source of truth for headline numbers, ignore tool-generated files, and remember that anything the client can write, anyone can write.
