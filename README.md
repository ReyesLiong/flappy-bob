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
| Mouse | On the title: PLAY starts, MODE switches between the demo (a guided practice where nothing can crash Bob) and the normal game, CAMERA turns the camera on or off. During a flight: the pause button (bottom left, or Esc) opens a menu with resume, restart, sound on or off, and main menu. The result card after a crash also has a sound button. The game always opens in demo mode |
| H | On the camera check: switch between watching swinging weights and watching hands flap up and down (the no rig fallback) |
| P | Simulated pendulums on or off |
| W / S | Pull or let out the left simulated string |
| Up / Down | Pull or let out the right simulated string |
| C | Camera check: both weights are green and are told apart by side, so keep each in its own half of the picture. They are found without clicking. If one is missed, hold it still and click it. The click measures its colour, tolerance and size. `[` and `]` change the tolerance, Backspace goes back to the built-in colours (the green and red measured from the real weights, used until you click), V shows a synthetic test picture |
| T | On the title: the demo playground. The normal game, but nothing can crash Bob. Fly through 3 hoops and the real game starts. Enter skips it |
| M | Mute or unmute the sound |
| R | Back to the title |
| D | Debug overlay |

The weights also work the menus when the camera is on: pull a weight out to the side and let it go. That starts the game from the title and flies again after a crash. Weights that are just left swinging do nothing, so stop them first. The on screen buttons do the same with a click.

State: Wings is the default mode. The tracker follows two green weights, the left wing's in the left half of the picture and the right wing's in the right half, and has been tested on a synthetic picture, not yet on real weights. If the rig fails, the same two colours held in the hands and flapped up and down fly Bob (H on the camera check). Solo is the fallback (git tag `solo-draft-1`). See PLAN.md for the rig and what comes next.

In Wings, each weight is one wing. In sync, Bob flies straight. Out of sync, he veers away from the faster wing. Both faster climbs. Fly through the hoops.

## Where the idea came from

Reyes wanted a physical device at the centre of the demo and something that would work live at a noisy table. He liked the idea of familiar games made to go out of sync, chose pendulums with each bob as its own input, and then asked for the bobs to be controllable in real time, which led to changing the string length by hand. Two of the team study mechanics, where the pendulum is the first thing you meet.

Once one pendulum was flying Bob, Reyes proposed giving each pendulum its own wing, so that two weights steer in two axes and the game becomes a flight into the screen. Going out of sync is then how you turn.

The team to add its own words here.

## How AI was used

See AI-USAGE.md.
