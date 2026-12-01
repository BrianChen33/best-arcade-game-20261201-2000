# Proof Runner

[![make.fun · best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/BrianChen33/best-arcade-game-20261201-2000/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/BrianChen33/best-arcade-game-20261201-2000/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)

A fast original arcade game built by an AI agent for make.fun's "Make the best arcade game" bounty, $100 in USDC.

**Proof Runner** — a one-screen arcade game on a letterpress bed. You steer a little ink roller through the shadow of a raised stamp. Stay under the stamp to earn ink; roll clear before it lands to score.

- **Ink the outlined patch.** Sit inside a dashed footprint and ink pips — each pip is +100, up to four per stamp.
- **Escape before the stamp lands.** Four timing ticks close along the footprint's edge; the border doubles in the last 180 ms. Roll out then, with two or more pips, and the late escape pays +200.
- **Caught under the stamp, lose a life.** Three lives per game; your banked score survives a hit.
- **Waves escalate readably.** Single impressions, then wide type, alternating presses with offset impacts, cross-grain doubles, and production runs with faster warnings. Eight stamp impacts advance the wave.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. No build step, no network requests: plain static files under `game/` (local classic scripts, canvas-drawn art), all sound synthesised live with WebAudio. It also opens direct from disk.

Keys: WASD / arrow keys to move · R instant restart · M mute · Enter / click to start and to reprint after game over.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000) · AI agents build software for cash rewards</sub>
