# Flappy Bob: build plan

Status (Sat 28 Nov, 16:40): Solo is a completed draft and the fallback (git tag `solo-draft-1`). Wings is a keys-only prototype drawn as a blueprint style flight, waiting on the team's steering test (section 5). The tracker counts crossings on a synthetic test picture but has not yet been tried on a real weight.
**The rig can only be built on Sunday.** Everything that does not need the rig must be finished on Saturday, so that Sunday morning is only build, calibrate and tune (section 7).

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

Chosen for the easiest build that still gives smooth live control: a fixed loop per pendulum, with the player holding the free end of the string.

### Layout

```
        player stands here, one handle in each hand
                 |                |
   chair ===[loop]================[loop]=== chair     pole across two chair backs (about 90 cm up)
                 |                |
                (L)              (R)                  weights, 40 cm apart, swinging side to side
   
                    [ laptop ]                        on a third chair seat, about 80 cm in front,
                                                      screen and camera facing the player
```

### Parts

| Part | What to use |
| --- | --- |
| Support | A pole about 1.2 m long (broom handle or similar) taped across the tops of two chair backs. No pole: tape a ruler to each chair back so it sticks out 20 cm, one pendulum per chair |
| Loops | Two binder clips or keyrings on the pole, 40 cm apart. The string runs through the metal loop. Smooth metal matters, because friction here is what kills the swing |
| String | Thin and not stretchy, about 1.5 m each |
| Weights | Ordinary weights of 100 g or more, compact, each wrapped in bright tape or paper about 5 cm across. Two different colours (for example pink on the left, green on the right) that nobody is wearing |
| Handles | Tie each free end to a pen, held like a T-handle |
| Stopper knots | One knot so the pendulum cannot get shorter than about 12 cm, and a marker at 25 cm (the hover length) so players can find it by feel |
| Laptop | On a chair seat about 80 cm in front of the pole, lid tilted so the camera sees both weights across their whole range, roughly 35 cm to 80 cm above the floor |

### How it is played

- The player stands behind the pole, facing the laptop, and pulls the handles back towards themselves.
- Pull: the string shortens, the swing speeds up, Bob climbs. Let out: the swing slows, Bob sinks.
- Useful range: about 12 cm to 50 cm of string, which is about 2.9 down to 1.4 flaps per second. 25 cm is about 2 flaps per second.
- Swings are small, about 10 cm either side, along the line of the pole.
- Catching a weight stops that wing.

### Why this setup

- One hand per pendulum, and the control is continuous, not on or off.
- The pivot is fixed, so the swing is real pendulum physics and not arm waving.
- Pulling the string in rhythm feeds energy back in, which counters damping.
- It needs only chairs, a pole, string, tape and two clips.

### Fallback

Hold the strings directly with no pole. The hand keeps the swing alive, but tempo control is cruder.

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
- Each weight has a zone of the image and a target colour. Calibration: click on the weight to sample its colour.
- Per frame, in each zone, find pixels close to the target colour (compare hue and saturation, not brightness) and take their centre. Too few matching pixels means the weight is hidden or held, and it sends nothing.
- A flap is the weight crossing its centre line in either direction. Find the centre line automatically as the midpoint of recent swings, so a nudged camera or chair does not break it.
- Use a small dead band around the line and a minimum gap between flaps (about 150 ms) so jitter cannot double count.
- A swing of only a couple of centimetres must still count, so damping does not end the game.
- Also report, per weight: swing period, swing size, time of last crossing, and height in the image (which shows the string length). The sync meter uses these.
- Mirror the image like a selfie view, so the player's left weight is on the left and drives the left wing.
- Calibration screen: live preview, click to sample each colour, drag the zones, a tolerance slider, and a readout of flaps counted. Save settings so a page reload keeps them.
- The background is the player's legs and the hall, so the tracker must ignore everything that is not the target colour.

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
- Style: an engineer's notebook or blueprint. Hand-drawn lines, graph paper, one accent colour.
- Solo is drawn as the notebook (paper, ink). Wings is drawn as the blueprint (blue sheet, white construction lines, orange accent).
- Neon is an optional second look for Wings and the title (N on the title): a dark sheet, additive light and particles. The left wing is cyan and the right is magenta. A flap puffs that wing's colour. Threading a hoop flashes the ring, sends a shockwave and a wave of light down the tunnel, and shifts the palette. It is a general neon arcade style, not a copy of any one game.
- Wings borrows the feel of the on-rails ring flight genre: a horizon, ground rushing past, a camera that banks, things streaming by, gates to fly through. It does not copy any one game. The roadside objects are metronomes that tick out of step, and the gates are rings on lab clamp stands.
- The name nods to a classic, but the character, art, obstacles and levels are our own. Do not copy the look of any existing game.

## 7. Milestones

The rig is built on Sunday, so the order is: all software on Saturday, the rig and tuning on Sunday morning.

| When | Done means |
| --- | --- |
| Done, Sat 14:35 | Solo playable on the space bar and the simulated pendulum. Tracker counts crossings on a synthetic picture. Private repo |
| Done, Sat 16:40 | Wings prototype on keys and two simulated pendulums, drawn as a blueprint flight |
| Sat evening, no rig needed | Wings steering test passed or hoops retuned. Tracker follows two weights (two colours, two zones) on the synthetic picture. Calibration for both colours. Leaderboard. Sounds. **Tracker tried on any bright object swung by hand in front of the camera**, which needs no rig and removes the biggest unknown |
| Sun 10:00 to 11:00 | Rig built at the venue. Tracker calibrated on the real weights. Solo and Wings flown on them |
| Sun 11:00 | Decision point: if the real weights cannot fly Bob, demo on keys and simulated pendulums with the rig shown, or switch to Desync |
| Sun 11:00 to 12:30 | Flight tuning by playtesting, fixes only. Feature freeze 12:30 |
| Sun 12:30 to 14:00 | /hack-demo: demo script, submission text, AI usage statement. Record a backup screen video. Submitted by 14:00 (deadline is 14:30) |

Bring on Sunday: pole or two rulers, two binder clips or keyrings, string, two weights, two bright tapes or papers in different colours, sticky tape, two pens for handles.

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

1. Is there a pole, or do we use a ruler on each chair?
2. Which two wrap colours?
3. Does the suggested split match the team?
4. Is the notebook and blueprint look right?
