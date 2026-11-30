# Flappy Bob

**A flying game you play with real pendulums.** Third place at CamHack 2026 (Cambridge, 28 to 29 November 2026), theme "Out of Sync".

Two weights swing on strings in front of a laptop camera. Every swing flaps one of Bob's wings: left weight, left wing; right weight, right wing. Pull a string shorter and that weight swings faster, so that wing flaps faster and Bob veers away from it. Keep the two swings matched and he flies straight. Going out of sync is how you steer.

There are no sensors and no electronics in the controller. The laptop's built-in camera finds the two weights by colour and counts their swings. Everything runs in the browser, offline.

[![Watch the 90 second demo: the real weights beside the game they are flying](docs/demo-thumbnail.jpg)](https://reyesliong.github.io/flappy-bob/demo.mp4)

**[Watch the 90 second demo](https://reyesliong.github.io/flappy-bob/demo.mp4)** (with game sound). Full quality download on the [v1.0 release](https://github.com/ReyesLiong/flappy-bob/releases/tag/v1.0).

## Play it

**Online:** https://reyesliong.github.io/flappy-bob/ (Chrome, allow the camera). Without a rig, press P for simulated pendulums or tap F and J.

**Locally:** needs Node (version in `.nvmrc`, `fnm use`) and pnpm.

```
pnpm install
pnpm dev
```

Open http://localhost:5173 in Chrome and allow the camera.

Each visit runs one flow:

1. **Play** opens the camera step. Swing both weights until each is marked FOUND and the box turns green.
2. **Demo:** a playground where nothing can crash Bob. Fly through 3 hoops to finish it.
3. **Now for real:** the hoops count. Each stage opens with a 3, 2, 1 countdown.

The game starts gently and gets harder up to hoop 12: smaller hoops, bigger moves between them, more speed. A light steering assist helps for the first 6 hoops and is gone by hoop 12.

No rig to hand? Press **P** for simulated pendulums (W/S and the up and down arrows pull the two strings), or tap **F** and **J** to flap each wing.

## The rig

- Two small, heavy weights wrapped in green tape (the plan was fifteen 2p coins each).
- Dental floss for string, hung from a bar or a stick taped across two bottles, about 19 cm apart.
- The player holds the free end of each string and pulls it to shorten the pendulum.
- The laptop sits about 40 cm away with its camera facing the weights.

Keep the left weight in the left half of the camera picture and the right weight in the right half: both are the same green, so the tracker tells them apart by side. Even, bright light helps. A plain background behind the weights helps more.

To start or restart without touching the laptop, stop both weights, pull one out to the side and let it go.

## Controls

| Input | Does |
| --- | --- |
| Mouse | Title: PLAY, MODE (demo or normal), CAMERA (on or off). In flight: the pause button opens resume, restart, sound and main menu |
| Space | Flap both wings, or start |
| F / J | Flap the left / right wing |
| Esc | Pause |
| Enter | Skip the camera step or the demo |
| C | Camera check. Click a weight to re-measure its colour, Backspace restores the built-in colour, H switches to hands mode, V shows a synthetic test picture |
| P | Simulated pendulums on or off (W/S left string, up/down right string) |
| T | Start the demo |
| M | Mute |
| R | Back to the title |
| D | Debug overlay |

**Hands mode** (H on the camera check) is the fallback if the rig fails: hold one green object in each hand and flap them up and down.

## How it works

- **Vite and TypeScript, no runtime libraries.** Canvas 2D for drawing, Web Audio for sound (every effect is synthesised), `getUserMedia` for the camera.
- **Tracking** (`src/tracker/`): each 640 by 360 camera frame is matched against the weights' colour in hue and saturation, not brightness. Matching pixels are grouped into patches, and the patch that is the right size, moving and near where the weight last was wins. Pixels that match without moving for 1.5 seconds are treated as background, so walls and clothing of a similar colour drop out.
- **Swings to flaps** (`src/tracker/swing.ts`): a flap is the weight crossing the centre of its swing. The centre is the midpoint of the last 2.5 seconds, so a nudged camera recovers by itself.
- **Flight** (`src/game/wings.ts`): each flap lifts Bob and pushes him away from that wing. Physics runs in fixed 1/120 s steps, so it plays the same at any frame rate. All tuning is in `src/game/config.ts`.
- **Solo mode** (one weight, side view) was the first version and is kept at git tag `solo-draft-1`.

## Where the idea came from

Reyes wanted a physical device at the centre of the demo, something that would work live at a noisy judging table. The starting point was taking familiar games and making them go out of sync. Pendulums came next, with each weight as its own input, and then the question of how to control them in real time, which led to changing the string length by hand. Two of the team study mechanics, where the pendulum is the first thing you meet.

Once one pendulum was flying Bob, Reyes proposed giving each pendulum its own wing, so that two weights steer in two directions and the game becomes a flight into the screen. Going out of sync is then how you turn.

## Team

Built by Reyes Liong, Vatsal and Anant: two Part IA engineers and one natural scientist.

## AI use

CamHack allowed AI tools without limit, provided their use was described. Most of the code was written with Claude Code under the team's direction; the team designed the game, built the rig and tested it on the real weights. AI-USAGE.md logs every AI-assisted change with what was asked and what was checked.

## Project files

- `PLAN.md`: the design plan written during the event. Kept as a record; parts are out of date.
- `CLAUDE.md`: working notes for the AI assistant, which also document how each part of the code behaves.
- `AI-USAGE.md`: the AI usage log submitted with the project.

## Licence

MIT, see LICENSE.

## Status

Finished. Built over the CamHack 2026 weekend and not maintained since.
