# rooftop-rivals-soccer

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/nimonandang15/rooftop-rivals-soccer/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/nimonandang15/rooftop-rivals-soccer/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

ROOFTOP RIVALS — a 5-a-side street soccer game under the floodlights: the Rooftop Foxes against the Harbour Gulls, two minutes on a rooftop pitch, first to the final whistle wins. Keyboard and mouse, no build step, no network: open game/index.html from any static server and play. Passing, pressing, charged shots that climb, sprint stamina that runs out, a keeper who dives at shots, a crowd that erupts on every goal, and a match that ends with a full-time result and a scorers list.

## Run it

```sh
node serve.ts
# open http://localhost:8080/game/index.html in desktop Chrome
```

WASD / arrows — move · SHIFT — sprint · X / click — pass toward the cursor · hold SPACE — charge a shot, let go to strike · C — tackle · Q — switch player · P — pause · M — mute · R — restart.

## Shots

The screenshots in screenshots/ are real renders of the game, staged deterministically: `?shot=start|play|end&seed=1` plays the rules forward from a fresh world and paints the frame twice before flagging `window.__shotReady`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=0h2zmzc4&utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
