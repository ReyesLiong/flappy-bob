# Flappy Bob (CamHack 2026)

**Status: finished.** Won third place at CamHack 2026 (Sun 29 Nov 2026). Treat the repo as closed: no new features unless Reyes reopens it. The working rules below were for the event.

The team's hackathon project. **Read PLAN.md before writing any code.** It holds the design, the rig, the modules and the milestones.
Conventions in ~/dev/projects/CLAUDE.md also apply (they load automatically).

The earlier project, Desync, is the fallback. It lives in `~/dev/projects/camhack-2026` with its own repo. Do not edit it from here.

## Event (read from camhack.org on 28 Nov 2026)

- Cambridge Guildhall. Sat 28 Nov 10:00 to Sun 29 Nov 18:30. Venue closes 18:30 on Saturday (hacking can continue elsewhere) and reopens 10:00 Sunday.
- **Submissions close Sun 14:30.** Judging 14:45 to 16:45, shortlist presentations 17:00, winners 18:00.
- **The demo to judges is 3 minutes long.** One team member must demo live. A trivial fix to a breaking bug during the demo is allowed.
- Theme: **"Out of Sync"**.
- Submit from the team page on camhack.org. The team name is the project name: Flappy Bob.

## Rules that affect how we work

- Open source code and libraries are fine, but the project must be substantially new.
- AI tools are allowed without limit, but the submission must describe how AI was used. Keep AI-USAGE.md current: append one line after each meaningful chunk of AI assisted work.

## Judging

Judges look for projects that are clever, surprising and delightful, not for effort. An idea anyone could get from a single prompt will not go far, and the team should be able to explain where the idea came from. README.md holds the origin story.

## Priorities (Reyes's top rules)

1. Work backwards from the demo moment in PLAN.md. Build only what it needs.
2. A visible, physical wow moment: real pendulums flying something on screen.
3. Fake everything off the demo path.
4. It must work live at the judges' table: one laptop, its built-in camera, no network, no microphone, no cloud service. The keyboard fallback must always work.
5. Not a rhythm game. Reyes ruled out anything scored on hitting or missing a beat.

## Working mode

- Get something running end to end first, then keep it working. Never end a session on a broken build.
- Commit small and often. Push to a private GitHub repo unless told to make it public.
- No refactors, test suites or abstractions unless they unblock the demo.
- Feature freeze Sun 12:30. After that only fix bugs, rehearse and write the submission.
- Tools: fnm for Node (put the version in `.nvmrc`), Vite + TypeScript. pnpm is installed.

## Code state

- Run: `pnpm dev`, then http://localhost:5173. Check: `pnpm build` (type check plus bundle).
- **Fallback draft:** git tag `solo-draft-1` is the completed Solo version. Do not break Solo mode on main either. To run the draft: `git checkout solo-draft-1`, then `pnpm install` and `pnpm dev`.
- Two modes, chosen on the title with 1 and 2. Solo is `src/game/game.ts` (side view). Wings is `src/game/wings.ts` (view from behind, hoops). Wings is the default.
- One look: pixel (`src/ui/renderPixel.ts`) draws the title, Wings and Solo into a 240 pixel tall buffer, scaled up without smoothing, with its own 5 by 7 bitmap font (capitals, digits and a few marks only: add a glyph before using a new character). The classic and neon looks were removed on Sat night. `src/ui/render.ts` only holds the graph paper and debug box used by the camera check. Crash headlines and lines come from `src/game/quips.ts`. Crash animations are drawn only (the "Crash theatre" section of `renderPixel.ts`): floor is a wobbling pancake with dust, feathers and circling stars, a hoop passed clean on the outside (`hoop`) flings Bob into the sky where he twinkles out, and flying into the ring itself (`rim`) or a Solo stack (`obstacle`) flattens him against it before he drops. In Wings a crash at a hoop is `rim` when Bob's centre is within his own radius of the ring, and `hoop` beyond that. `CARD_DELAY` holds the result card back until the show is over, and `sound.crash(kind)` is timed to match, so change the timings together.
- `src/input/bus.ts` is the seam. Sources (keyboard, two `SimPendulum`s, `Tracker`) call `bus.flap(wing, source)`. `src/main.ts` routes flaps to the current mode and owns the screens.
- Tuning is all in `src/game/config.ts`: `config` for flight and the Solo course, `wingsConfig` for sideways motion and hoops. Hover tempo is gravity divided by kick.
- The tracker works on a mirrored 640 by 360 frame and follows two weights. **Both weights are green (decided Sun 13:05, red kept losing to the hall's walls and to faces).** They are told apart by side: slot 0 is the left wing and is only looked for in the left half of the picture, slot 1 the right wing in the right half, split down the middle with no overlap (`applyControl`), so each weight must stay on its own side. On screen the wings keep separate colours so they read apart: left green, right gold (`C.left`, `C.right` in `renderPixel.ts`, `SLOT_RGB` on the camera check). A click in the left half of the camera check samples the left weight, the right half the right weight. In Solo only the left weight flies Bob. `SyntheticCamera` (key V on the camera screen) is a fake picture with both weights, for testing without a camera.
- Built-in colour (`PRESETS` in `src/tracker/colour.ts`): both slots start with the green measured from photos of the real weight at the venue, so the tracker works before anyone clicks. Backspace on the camera check goes back to it. Saved colours are under `flappybob.tracker.v4`: older saves (which had red on the right) are dropped.
- Tracking guards: each colour is only searched in a band around where it was clicked (`homeX`, `applyControl` in `src/tracker/tracker.ts`), a leap of more than 150 px is ignored unless it stays, the swing detector takes the middle of three readings and ignores swings under 6 px. The camera check warns when something else in view matches a colour.
- Picking the weight out of the background (`src/tracker/colour.ts`): a click runs `sampleObject`, which spreads over the clicked object and stores its average colour, a hue tolerance fitted to how much its colour varies (8 to 20 degrees), its size in pixels, and `satMin`, a colourfulness floor fitted to the room: it rises from 0.7 of the weight's own saturation until same-hue clutter in the picture is under half the weight's size, without costing the weight more than a fifth of its pixels. Each frame `findBlob` keeps only solid matching pixels (5 of 8 neighbours must match, so wallpaper speckle and noise drop out), groups them into patches (8 px cells) and scores each one: close to the stored size, moving since the last frame (a real change in the picture of more than 60 across red, green and blue, not a pixel flickering in and out of the match), and near where the weight was last seen. A patch over 6 times the stored size is dropped. A still lookalike can never flap anyway, because flaps need a swing. The tracker skips repeated camera pictures (the page draws at 60, the camera sends 30 or fewer), so `tracker.fps` is the true camera rate (the camera check warns under 20): if it falls well under 30 the room is too dark and the weight will blur.
- Measured at the Guildhall on Sun 29 Nov: the pink damask wallpaper and skin put 37 percent of the picture inside red's hue band, at saturation 0.2 to 0.6. Orange (skin, wood) and blue (the chairs) are also taken. Green, hot pink, magenta and purple are empty. Colours saved before this change keep the old fixed floor until the weight is clicked again.
- Background rejection added Sun 13:00, after the tracker kept picking the hall's red wall panels and the player's face. (1) Still things are ignored: each pixel counts how steadily it matches (`stay`, `STILL` in `colour.ts`) and drops out after about 1.5 s, so walls and chairs vanish by themselves. A weight hanging still vanishes too and shows as `not seen: swing it` on the camera check: swing it and it comes back. (2) Only a moving patch can be picked up (`MOVING`), and a followed patch that sits still for 1.5 s is let go, so a face of the right colour is not taken for the weight. (3) A click that measures under 60 px (`MIN_SAMPLE`) is refused with a message, and saved colours that small are dropped on load: a 44 px mis-click was matching half the room.
- Starting without the keyboard (changed Sun 15:50, the swing-to-start and stop-and-swing rules and `menuStep` are gone): the PLAY, FLY AGAIN and pause menu buttons, or one gesture, pull a weight out to the side and let it go. The camera sees that as a weight that made no flaps for `QUIET` (1 s) and then swings `RELEASE_PX` (28 tracker pixels each side) or wider on its first flap (`released` in the flap handler in `src/main.ts`). It starts from the title and flies again from the result card once it has been up for `CARD_UP` (2.5 s). Weights left swinging do nothing on a menu, so the screen says to stop them first. After a start the flight waits for both wings, or `WAIT_BOTH` (2.5 s), so one released weight does not drag Bob sideways. In hands mode any first flap after a quiet second counts. Keys still work.
- Cursor: the system pointer is hidden on the player's screens and a large yellow pixel arrow is drawn instead (end of `frame` in `src/main.ts`). The camera check keeps the system pointer.
- Demo mode is a playground, not a lesson (changed Sun 14:05, the five guided steps are gone): the normal game with `wings.practice` on, so nothing can crash Bob (a missed hoop costs nothing, he skims the ground). It ends when the player has flown through 3 hoops (`HOOPS_TO_PASS` in `src/main.ts`) or after 75 s, then the real game starts by itself. T on the title starts it, Enter or Esc skips it. A slim strip at the bottom (the `Coach` argument of `drawWingsPixel`) shows the hoop count.
- One normal game, no difficulty levels. It has gravity and gets harder as it goes. One number, `ramp(n)` in `src/game/config.ts`, runs from 0 to 1 with the hoops passed: gently to 0.32 at hoop 6 (`rampKnee`), then steeply to 1 at hoop 12 (`rampFull`). Stages every 3 hoops since Sun 17:00 (before that the knee was 8 and the end 16, and before Sun 16:50 a single slope ending at hoop 25). The nudge no longer follows this ramp: since Sun 18:30 it holds at `assist` 0.9 (it was 2 at first) until 6 hoops have been passed (`assistHold`), then falls in a straight line to nothing at hoop 12 (`assistHoops`). It sets the hoop radius (`hoopRadius` 0.30 down to `hoopRadiusMin` 0.16), the size of the moves between hoops (`easeStart` 0.35 of the full step and range up to all of it, `fillHoops` in `src/game/wings.ts`), the speed (`speed` 1.6 up to `speedMax` 2.1). One best score (`flappybob.best.wings.v2`).
- Real pendulums (changed Mon 30 Nov): when the latest flap came from the camera reading swinging weights (`tracker.control === 'weights'`), `wings.pendulums` is set in the flap handler in `src/main.ts` and the nudge holds at `assistPendulum` (0.2) for the whole flight instead of following the schedule below. Keyboard, simulated pendulums and hands keep the schedule. The latest flap decides, so a weight briefly out of view does not switch it.
- Nudge towards the hoops (`assist` in `wingsConfig`, added Sun 14:10): Bob is pulled towards the middle of the next hoop like a spring, sideways and in height, at full strength at the start and fading to nothing over `rampHoops`. At 2, a test pilot that never steers gets about 17 hoops where it got 13 with no nudge. Raise it to make the start easier.
- One flow on every page load (Sun 16:40, `startPlay` in `src/main.ts`): PLAY opens the camera step first (`setup`, drawn by the camera check with a `SetupFlow`: title 'Step 1: find the weights'). A weight is FOUND once the camera has counted 6 flaps from it (`FOUND_FLAPS`). When both are found the box on the right turns green, and after 3 s (`HANDOVER`) the demo starts by itself. Clicking the box or Enter skips the step (for keyboard play or a failed camera). Then a gold DEMO MODE card with a 3, 2, 1, GO countdown (`intro`, the `Banner` argument of `drawWingsPixel`), the demo until 3 hoops, an orange NOW FOR REAL card with the same countdown, and the real game. Nothing flies and flaps are ignored while a card is up. FLY AGAIN after a crash restarts at once with no card. The camera step is done once per page load (`setupDone`). C still opens the plain camera check.
- Left weight on a dark background (Sun 16:20): the camera brightens the teal weight and its hue reads 175 to 183, which the first built-in green (166 +-10) mostly missed. The built-in green is now 172 +-14, and no match is tighter than +-12 (`MIN_HUE_TOL`), clicked or not. A colour saved by an earlier click still wins over the built-in one: Backspace on the camera check goes back to it.
- Style rule (review on Sun 15:10): no key names on the player's screens, actions are buttons (yellow for the main action, white for the rest), and each panel says one thing. The start panel is one instruction and the one rule, the result card has only FLY AGAIN and MAIN MENU buttons, and the pause button is hidden on the result card. The camera check keeps its own plain setup look: it is the team's tool, not a player screen. It was simplified on Sun 29 Nov (`src/ui/calibrate.ts`): the picture with the matched pixels and a ring on each weight that flashes on a flap, then per weight a big flaps-per-second number and one status line, warnings only when they need action (hands mode, under 20 fps, a lookalike, a click message), and one help line. The keys V, [, ] and Backspace still work but are no longer listed there.
- Pause: one small pause button in the bottom left during a Wings flight, or Esc. It freezes the flight (`paused` in `src/main.ts`) and opens a pause menu with RESUME, RESTART, SOUND (on or off) and MAIN MENU. The buttons share the title's hit test (`titleHit`). Esc no longer skips the demo, Enter does.
- Two modes, switched by the MODE button on the title: DEMO (the guided practice below) and NORMAL. Every page load starts on DEMO (changed Sun 29 Nov, no longer remembered between loads), and finishing or skipping it switches to NORMAL until the next reload.
- Title screen: one PLAY button (click, Space, Enter or swinging the weights) and two small buttons, MODE and CAMERA (on or off, `tracker.turnOff`). Buttons are hit tested in buffer pixels by `titleHit` in `renderPixel.ts`. Solo is no longer offered (its code and the `solo-draft-1` tag remain). The keys still work but are not shown: C camera check, T demo, M mute, R title, P simulated pendulums, D debug.
- Hands fallback: H on the camera check switches `tracker.control` to `hands`. The same colours are then read up and down, each in its own half of the picture, so two coloured objects flapped by hand fly Bob with no rig. Hands count whole strokes: one flap per downstroke of at least 30 px (`stroke` in `src/tracker/swing.ts`), not centre crossings. Each stroke lifts `config.handsPower` times a normal flap (1.5, so each hand hovers at about 1.33 strokes per second).
- `WingsGame.sync` (1 together, 0 apart) needs matched tempos and flaps that land together. Renderers and sound read it, flight rules do not. `src/audio/sound.ts` synthesises wing beats, the hoop chime and the crash (no assets, no background tone: Reyes found it irritating). M mutes, and so does the SOUND button in the pause menu (not on the result card, which keeps only FLY AGAIN and MAIN MENU). The mute is saved (`flappybob.muted`) and nothing on the title shows it. Any key or any click on the canvas unlocks audio.
- Flight physics runs in fixed 1/120 s steps (`advance` in `src/main.ts`), so tuning does not change with the frame rate.
- Wings is the default mode. The pixel Wings HUD has a weight panel in each top corner, and a sync bar and label under the score.
- The game is still tuned for 12 to 50 cm strings. The tabletop rig uses 6 to 18 cm: see the retune note in PLAN.md section 5.
- `game`, `wings`, `bus`, `simL`, `simR`, `tracker`, `sound`, `config` and `wingsConfig` are on `window` for tuning in the console.
- Keys are listed in README.md.

## Team and kit

- Team of 3: two engineers (Part IA) and one natural scientist.
- Kit: laptops, two 2 litre bottles, a flat stick, binder clips, dental floss, both weights wrapped in green tape (left and right are told apart by position). No electronics. The rig is the tabletop goalpost in PLAN.md section 3.

## Skills

- /hack-scaffold: get a running, committed skeleton fast.
- /hack-demo: demo script, submission text and the AI usage statement.
