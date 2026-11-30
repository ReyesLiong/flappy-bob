> **Historical record.** This is the plan written during CamHack 2026. It is kept as it was and parts are out of date: the weights ended up both green, red and pink were dropped, and the difficulty, demo and start flow changed on Sunday. README.md describes the finished game, and the rig page link below is a private Claude artifact.

# Flappy Bob: build plan

Status (Sat 28 Nov, 23:40): Wings is the hero mode and the default. The tracker follows two weights by colour (green left, pink right), tested on a synthetic picture only. The game has sound, a timing aware sync measure, a sync bar, live weight panels and two easy hoops at the start. Solo is the fallback (git tag `solo-draft-1`). Nothing has been tried on a real weight or a real camera picture yet.
**The rig is built on Sunday morning.** It is now a small tabletop rig (section 3). The game is still tuned for long strings, so the retune in section 5 is the first job once the rig exists.

## 1. What it is

A flying game you play with real pendulums. The laptop camera watches two swinging weights. Each swing through the centre is one flap. The player changes the string length by hand to climb or dive. Each pendulum is one wing, and Bob only flies level while the two stay in sync.

Theme link ("Out of Sync"): the two wings drift out of sync on their own, and the whole game is the fight to keep them together.

This is not a rhythm game. Nothing is scored on hitting or missing a beat. The score is distance flown.

## 2. Demo moment (everything is built backwards from this)

1. A judge takes a handle in each hand. Two weights swing in front of the laptop camera.
2. They pull the strings, the swings speed up, and Bob climbs through a gap.
3. The swings drift apart. Bob rocks, loses lift and veers. The judge fights to match them again.
4. Crash. The distance goes on the leaderboard. The next judge tries to beat it.

The demo is 3 minutes, so one attempt must fit in about 40 seconds including handing over the strings.

## 3. The rig

Decided Sat evening: a small **tabletop goalpost** that stands in front of the laptop. Two pendulums, one string each, one weight per wing. Drawings to scale, the parts list and how to make the weights and string are on the rig page: https://claude.ai/artifact/U45qwPTJxNrcPPWTYYUgMa

### Layout (top view)

```
              [ laptop, lid near upright, camera facing the player ]
                               ^
                               |  about 40 cm from the camera
                               v
   (bottle)=====[clip]=================[clip]=====(bottle)    flat stick, 50 cm, across the caps
                GREEN                  PINK                   weights, 19 cm apart, swing left and right
                  |                     |
                [pen]                 [pen]                   slide a pen along the table to pull
                          PLAYER
```

### Parts

| Part | What to use |
| --- | --- |
| Supports | Two full 2 litre water bottles, labels off, about 45 cm apart |
| Crossbar | A flat stick about 50 cm long taped across the caps, 33 cm up (metre rule, or two 30 cm rulers overlapped 10 cm and taped tight) |
| Pivots | Two binder clips on the stick, 19 cm apart, handles taped still. The string runs over the handle wire, between two wraps of tape 2 mm apart so it cannot slide sideways |
| String | Waxed dental floss, about 70 cm each |
| Weights | 15 2p coins each (107 g), string harness crossed underneath, wrapped tight in tape. **Green on the left, hot pink on the right**. Blue is the spare colour. Not orange or yellow |
| Handles | A pen tied to each free end, slid along the table. Tape marks on the table show the hover position |
| Stoppers | A lump of tape on each string so the weight cannot get closer than 6 cm to the clip |
| Laptop | On the table, lid near upright, camera about 40 cm from the stick |

### How it is played

- The player sits or stands behind the goalpost, facing the laptop, one pen in each hand. Two players can take one pen each.
- Slide the pen towards you: the string shortens, the swing speeds up, that wing flaps faster.
- String range: 6 to 18 cm below the clip, which is 4.1 down to 2.35 flaps per second. Hover is 11 cm, 3.0 flaps per second.
- Swings are small, about 2 cm either side.

### Unknowns to settle first

- **Camera view.** A laptop camera points at faces. The weights hang 14 to 26 cm above the table, 40 cm away. Test on the camera screen (C) with any bright object. If the low position is cut off, tilt the lid forward or stand the bottles on books.
- **Damping.** Short pendulums die out about 1.5 times sooner. Dense weights, a rigid stick and a smooth pivot are what matter. Decay test: 5 cm out at full length, time to half width. Over 30 s is good, under 15 s means fix the pivot.

### Fallbacks

1. Table edge rig: two rulers taped flat on a table, 10 cm past the edge, laptop on a chair 80 cm in front (rig page, option C). Long strings, so no retune needed.
2. Hold the strings by hand with no rig. The hand is the pivot.
3. **Hands, no strings at all:** hold the green weight in the left hand and the pink one in the right, and flap them up and down like wings. Press H on the camera check to switch the tracker to this. Each hand is one wing, so flapping out of step still veers Bob. One up and down is one flap. About 1.3 strokes per second per hand hovers, faster climbs (`handsPower` in `src/game/config.ts` tunes this). Built and tested on a synthetic picture.
4. Keys and simulated pendulums.

## 4. Technical shape

One web page, served from the laptop, fully offline. This repo contains only Flappy Bob. (The earlier project, Desync, is the fallback and lives in `~/dev/projects/camhack-2026`. Do not touch it from here.)

- Vite + TypeScript, a single canvas, no UI framework.
- The laptop's built-in camera through the browser (works on localhost with no network).
- No trained model. Tracking is "find the patch of this colour in this zone".
- No backend, no accounts, no cloud services. Leaderboard in localStorage.
- All assets bundled locally (no fonts or scripts loaded from the internet).

### Modules

| Folder | Job |
| --- | --- |
| `src/tracker/` | Camera frames in, weight positions and flap events out |
| `src/input/` | One input bus that the game listens to, fed by the tracker, the keyboard, or a simulated pendulum |
| `src/game/` | Flight physics, obstacles, collisions, scoring, modes |
| `src/ui/` | Title, mode select, HUD, sync meter, leaderboard, calibration screen, debug overlay |
| `src/audio/` | Flap and crash sounds (optional, the game must work silent) |

The input bus is the key seam. The game only ever sees events like `flap(bobId)`, so the game can be built and played on a keyboard before the rig exists.

### Tracker

- Process a small frame (about 640 wide) at the camera's frame rate.
- Each weight has a target colour. Calibration: click the left weight in the left half of the preview and the right weight in the right half. (Built Sat night: two colours, whole frame, no zones.)
- Per frame, in each zone, find pixels close to the target colour (compare hue and saturation, not brightness) and take their centre. Too few matching pixels means the weight is hidden or held, and it sends nothing.
- A flap is the weight crossing its centre line in either direction. Find the centre line automatically as the midpoint of recent swings, so a nudged camera or chair does not break it.
- Use a small dead band around the line and a minimum gap between flaps (about 150 ms) so jitter cannot double count.
- A swing of only a couple of centimetres must still count, so damping does not end the game.
- Also report, per weight: swing period, swing size, time of last crossing, and height in the image (which shows the string length). The sync meter uses these.
- Mirror the image like a selfie view, so the player's left weight is on the left and drives the left wing.
- Calibration screen: live preview, click to sample each colour, drag the zones, a tolerance slider, and a readout of flaps counted. Save settings so a page reload keeps them.
- The background is the player's body and the hall, so the tracker must ignore everything that is not the target colour.

### Input sources

| Source | Purpose |
| --- | --- |
| Tracker | The real thing |
| Keyboard | Space flaps both wings, F is the left wing, J is the right wing. Always active, as the demo fallback |
| Simulated pendulum | Fake weights with adjustable string length, for building and testing without the rig. P turns them on. W/S pull or let out the left string, arrow up/down the right |

## 5. Game design

Bob flies to the right at constant speed through gaps. Distance is the score.

### Flight feel (targets to tune by playtesting, not fixed constants)

- Bob hovers at about 2 flaps per second (a 25 cm string).
- Moving the string across its full range takes Bob across one screen height in about 3 seconds.
- Bob's bobbing between flaps is no more than about 10 percent of screen height.
- Gaps are generous at first (about 40 percent of screen height) and narrow slowly with distance.
- Model: gravity pulls down, each wing flap adds an upward kick, and air drag stops the speed running away. Keep gravity, kick and drag in one config file.

### Retune for the tabletop rig (do this first on Sunday, once the camera test passes)

The game is tuned for 12 to 50 cm strings and a hover of 2 flaps per second. The tabletop rig uses 6 to 18 cm and hovers at 3.

- `src/input/sim.ts`: `MIN_LENGTH_CM` 6, `MAX_LENGTH_CM` 18. `src/main.ts` `fresh()`: reset length 11.
- `src/game/config.ts`: `kick` about 0.53, so gravity divided by kick is 3. Scale `slideKick` down by about two thirds to match.
- Then fly it on the simulated pendulums (P) and re-run the steering test before touching anything else.

### What sync means in the game (built Sat night)

- `WingsGame.sync` runs from 1 (together) to 0 (apart). It needs matched tempos and flaps that land at the same moment. It is drawn, heard and reported only. Flight rules do not read it.
- Steering is unchanged: the tempo difference slides Bob sideways.
- On screen: a sync bar and a large IN SYNC or OUT OF SYNC label under the score, and the share of the flight spent in sync on the result card.
- A steady sync tone was tried and removed (irritating). Sound is wing beats, a hoop chime and a crash.

### Modes, in build order

| Mode | Weights | Rule |
| --- | --- | --- |
| Solo | 1 | Each crossing flaps both wings. A complete game on its own |
| Wings (the hero) | 2, one per hand, or one per player | Seen from behind, flying into the screen through hoops. The left weight flaps the left wing, the right weight the right wing. Each flap lifts, and also shoves Bob towards the other side. Matched tempos cancel and Bob flies straight. A tempo difference slides Bob sideways: left faster slides right. Both faster climbs |
| Flock (stretch) | 1 per player, up to 4 | Each player flies their own Bob. Everyone must fit through the same gap, so players have to keep their swings matched |

### Wings direction and its test (decided Sat 15:00)

Reyes proposed one wing per pendulum, so two weights give movement in two axes, shown as a 3D style flight. It replaces the earlier rule where a mismatch only cost lift, because that rule could not be seen in a side view and could only be fixed by changing height. Theme reading: in sync flies straight, out of sync veers.

- The view is fake perspective on the same canvas. Bob moves left, right, up and down. Forward motion is automatic.
- The tempo difference sets a sideways position, not a heading. There is a gentle pull back to the centre.
- A dashed circle on Bob's plane shows where the next hoop will arrive. A floor shadow shows height.
- Timing mismatch at equal tempo is only a wobble.
- Demo it with two players where possible, one string each on the same Bob.

Steering test: with the simulated pendulums (P, then W/S and the arrow keys) or F and J, can a teammate thread five hoops within three tries? If yes, Wings is the hero mode. If no, make the hoops bigger or slower once, and if it still fails fall back to Solo plus two players.

### Sync meter (Wings and Flock)

A simple dial showing how far apart the two swings are in timing, plus each one's tempo. It makes the theme visible to judges who are watching rather than playing.

### Screens

Title and mode select, calibration, play (HUD with distance, sync meter, per-weight tempo), crash and leaderboard (enter three initials). Keys: R resets to the title instantly, D toggles the debug overlay, C opens calibration. Graphics must be large, because the laptop sits on a chair about 1.2 m from the player's eyes.

## 6. Look and name

- The character is Bob: a pendulum bob (a small weight on a string) with wings. Not a bird.
- Obstacles are things that swing or tick: hanging weights, clock pendulums, metronome arms. No pipes.
- Style: one pixel look, a bright daytime arcade style drawn at low resolution (decided Sat night). The notebook, blueprint and neon looks were removed.
- Wings borrows the feel of the on-rails ring flight genre: a horizon, ground rushing past, a camera that banks, things streaming by, gates to fly through. It does not copy any one game. The roadside objects are metronomes that tick out of step, and the gates are rings on lab clamp stands.
- The name nods to a classic, but the character, art, obstacles and levels are our own. Do not copy the look of any existing game.

## 7. Milestones

The rig is built on Sunday, so the order is: all software on Saturday, the rig and tuning on Sunday morning.

| When | Done means |
| --- | --- |
| Done, Sat 14:35 | Solo playable on the space bar and the simulated pendulum. Tracker counts crossings on a synthetic picture. Private repo |
| Done, Sat 16:40 | Wings prototype on keys and two simulated pendulums, drawn as a blueprint flight |
| Done, Sat 23:40 | Tracker follows two weights by colour on the synthetic picture, with calibration for both. Sounds. Timing aware sync, sync bar, live weight panels, sync share on the result card. Two easy hoops at the start. Wings is the default. Wing colours match the weights |
| Still to do, no rig needed | **Camera view test with any bright object** (section 3). Wings steering test by a teammate. Leaderboard (stretch) |
| Sun, first job with the rig | Retune for short strings (section 5), then re-run the steering test |
| Sun 10:00 to 11:00 | Rig built at the venue. Tracker calibrated on the real weights. Solo and Wings flown on them |
| Sun 11:00 | Decision point: if the real weights cannot fly Bob, demo on keys and simulated pendulums with the rig shown, or switch to Desync |
| Sun 11:00 to 12:30 | Flight tuning by playtesting, fixes only. Feature freeze 12:30 |
| Sun 12:30 to 14:00 | /hack-demo: demo script, submission text, AI usage statement. Record a backup screen video. Submitted by 14:00 (deadline is 14:30) |

Bring on Sunday: two full 2 litre bottles, a flat stick about 50 cm long (or two 30 cm rulers), two binder clips plus spares, waxed dental floss, 30 2p coins, green and hot pink tape plus blue as a spare, strong tape, two pens.

## 8. Who does what (suggested)

| Person | Owns |
| --- | --- |
| Engineer 1 | Tracker and calibration screen |
| Engineer 2 | Game, modes and screens, starting on keyboard and simulated input |
| Natural scientist | Rig, flight tuning by playtesting, art direction, demo script |

## 9. Risks and fallbacks

| Risk | Fallback |
| --- | --- |
| Swing dies down too fast | Heavier weight, smoother loop, count tiny swings, or hold the string by hand |
| Colour tracking picks up clothes or the hall | Change the wrap colour, hang a plain jacket behind, tighten the tolerance slider |
| Two strings are too hard for a judge | Solo mode, or Wings with a wider tolerance setting |
| The rig only exists from Sunday 10:00 | Try the tracker on Saturday with any bright object swung by hand. Have both colours calibrated within minutes on Sunday. Keep the keys and simulated pendulum demo ready |
| Rig breaks on the day | Keyboard and simulated pendulum still give a playable demo, plus a screen recording |
| Flight feels wrong at 2 flaps per second | Tune kick, gravity and drag in the config file |
| Flappy Bob is not demoable by Sunday 11:00 | Switch to Desync, which already works |

## 10. Not doing

Online play, accounts, mobile layout, a trained vision model, test suites, more than one level, metronomes, anything that needs the internet at demo time.

## 11. Rules to keep (from CLAUDE.md)

- Log AI use in AI-USAGE.md after each chunk of work.
- Commit after every slice that works. Private repo unless Reyes says otherwise.
- Keep the origin of the idea in README.md current.

## 12. Still open

1. Does the laptop camera see the weights on the tabletop rig? (section 3)
2. Does a short pendulum swing long enough? (section 3)
3. Does the suggested split match the team?
4. Which fallback do we rehearse: hands flapping, or keys?
