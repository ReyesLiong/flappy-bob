# Flappy Bob

A flying game you play with real pendulums. Built at CamHack 2026 for the theme "Out of Sync".

Two weights swing on strings in front of the laptop camera. Each swing is a flap. Pull a string to shorten it and that wing flaps faster. Bob only flies level while the two swings stay in sync.

## Run it

```
pnpm install
pnpm dev
```

Then open http://localhost:5173 in Chrome. Node version is in `.nvmrc` (`fnm use`).

| Key | Does |
| --- | --- |
| Space | Start, flap both wings, fly again after a crash |
| F / J | Left wing / right wing |
| S | Simulated pendulum on or off |
| Up / Down | Pull or let out the simulated string |
| C | Camera check: click the weight to pick its colour, `[` and `]` change the tolerance, V shows a synthetic test picture |
| R | Back to the title |
| D | Debug overlay |

State: milestone 1 (Solo mode, keyboard, simulated pendulum, one-weight colour tracker). See PLAN.md for what comes next.

## Where the idea came from

Reyes wanted a physical device at the centre of the demo and something that would work live at a noisy table. He liked the idea of familiar games made to go out of sync, chose pendulums with each bob as its own input, and then asked for the bobs to be controllable in real time, which led to changing the string length by hand. Two of the team study mechanics, where the pendulum is the first thing you meet.

The team to add its own words here.

## How AI was used

See AI-USAGE.md.
