# Flappy Bob (CamHack 2026)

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
- Two modes, chosen on the title with 1 and 2. Solo is `src/game/game.ts` drawn by `src/ui/render.ts` (side view). Wings is `src/game/wings.ts` drawn by `src/ui/renderWings.ts` (view from behind, hoops).
- Three looks, cycled on the title with N and saved in localStorage. Pixel is the default. Neon (`src/ui/renderNeon.ts`) restyles Wings and the title, and Solo keeps the notebook look. Pixel (`src/ui/renderPixel.ts`) restyles the title, Wings and Solo: it draws into a 240 pixel tall buffer, scales it up without smoothing, and has its own 5 by 7 bitmap font. Its title and Solo are a flat side view arcade style (spires skyline, grass and soil strip, pill buttons, Bob as a pixel sprite that noses up on a flap and dives as he falls, a sliding result card). Solo draws the world at 0.84 of the buffer height so the ground strip fits under the floor; game rules are unchanged. The neon renderer only watches the game state, so game rules never depend on the look. Keep the classic renderers working when changing neon.
- `src/input/bus.ts` is the seam. Sources (keyboard, two `SimPendulum`s, `Tracker`) call `bus.flap(wing, source)`. `src/main.ts` routes flaps to the current mode and owns the screens.
- Tuning is all in `src/game/config.ts`: `config` for flight and the Solo course, `wingsConfig` for sideways motion and hoops. Hover tempo is gravity divided by kick.
- The tracker works on a mirrored 640 by 360 frame and follows two weights by colour: slot 0 is the left wing (green), slot 1 the right wing (pink). A click in the left half of the camera check samples the left weight, the right half the right weight. In Solo only the left weight flies Bob. `SyntheticCamera` (key V on the camera screen) is a fake picture with both weights, for testing without a camera.
- `WingsGame.sync` (1 together, 0 apart) needs matched tempos and flaps that land together. Renderers and sound read it, flight rules do not. `src/audio/sound.ts` synthesises all sound (no assets), M mutes.
- Flight physics runs in fixed 1/120 s steps (`advance` in `src/main.ts`), so tuning does not change with the frame rate.
- Wings is the default mode. The pixel Wings HUD has a weight panel in each top corner, and a sync bar and label under the score.
- The game is still tuned for 12 to 50 cm strings. The tabletop rig uses 6 to 18 cm: see the retune note in PLAN.md section 5.
- `game`, `wings`, `bus`, `simL`, `simR`, `tracker`, `sound`, `config` and `wingsConfig` are on `window` for tuning in the console.
- Keys are listed in README.md.

## Team and kit

- Team of 3: two engineers (Part IA) and one natural scientist.
- Kit: laptops, two 2 litre bottles, a flat stick, binder clips, dental floss, coin weights wrapped in green and pink tape. No electronics. The rig is the tabletop goalpost in PLAN.md section 3.

## Skills

- /hack-scaffold: get a running, committed skeleton fast.
- /hack-demo: demo script, submission text and the AI usage statement.
