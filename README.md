# Hushwater

Hushwater is a turn-based deck-building race for 2 to 4 thieves, played in a web browser. A ruin is sinking. You go in, explore it one six-sided room at a time, grab a relic and get back out before the water, the Listener or the other thieves spoil it. Play against bots, or online with friends.

It is an original game. Its rules, code, words and pictures were made from scratch for this project.


The ruin is drawn in 3D with models built in code (`client/ruin3d.js`), using [Three.js](https://threejs.org) under its MIT licence (`client/three-LICENSE.txt`). Every sound is made in code too (`client/sound.js`), with no recordings. The Menu has sound and brightness sliders, and switches to a flat map, which is also used on devices that can't draw 3D.

## How to play, in brief

- **Goal:** have the most points. Relics, pearls and good cards score, and getting out early earns a bonus.
- **Your turn:** play cards for steps, pearls and quiet. Spend steps to move and pearls to buy better cards from the Market.
- **New rooms:** walking into the dark opens a room, and you choose which way it faces. That is slower and noisier than using a room that is already open.
- **The Listener** hunts by sound. After every round it moves towards the noisiest thief, and it takes air from anyone it catches.
- **Rattles** are noise traps you leave for rivals. Everyone gets two.
- **Flooded rooms** hide you from the Listener and float chests open, if you can spare the air.
- **The water** rises from the outer rooms inwards, and starts sooner once someone escapes. Ending your turn in a flooded room costs air.
- **Getting out:** carry a relic back to the Landing, where you started. You can take up to three, but extra ones make you louder. Run out of air and you lose them and half your pearls.

"How to play" and "Rules" in the game have the steps, the exact numbers and every card.

## Run it on your computer

You need [Node.js](https://nodejs.org) 20 or newer (22 is what the automatic tests use). In this folder:

```
npm i
npm start
```

Then open <http://localhost:8790>. Press Ctrl+C in the terminal to stop.

Two optional settings go in front of the command on Mac and Linux:

- `PORT=9000 npm start` uses another port.
- `TURN_MINUTES=10 npm start` changes how long a turn may take while others wait. The normal limit is 5 minutes, and 0 means no limit.

## Play with friends over the internet

1. Start the game with `npm start` and leave it running.
2. Install [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/), Cloudflare's free tunnel program.
3. In a second terminal, run `cloudflared tunnel --url http://localhost:8790`
4. It prints a web address ending in `trycloudflare.com`. Send that to your friends.
5. Open the same address yourself, choose **Open a table**, and tell your friends the 4-letter code.

Anyone with the address can reach your game while the tunnel runs, so share it only with people you want there. Stop both programs when you finish. The address changes each time.

Good to know:

- Reloading the page, or losing signal for a moment, puts you back in your seat.
- If someone drops out of a race, a bot plays for them after a short wait until they come back.
- If someone takes too long while others wait, a bot finishes that turn.
- Tap **Chat** to talk with everyone at your table. Lines are kept until the table closes.
- Opening your seat in a second tab moves it there. The first tab stops.
- Stopping `npm start` ends every table. Races are not saved yet.


### On Windows, the short way

Double-click **Play Hushwater online.bat**. It sets the game up the first time, installs the tunnel if needed, and shows a link to send to friends.

### Keep it online with Render

`render.yaml` tells [Render](https://render.com) how to run the online version. Sign in there with GitHub, choose New, then Blueprint, and pick this repository. On the free plan the game sleeps after 15 quiet minutes, takes about a minute to wake, and forgets open tables when it sleeps.

## What is in this folder

| Path | What it is |
| --- | --- |
| `src/engine.js` | All the rules. The browser and the host both use it. |
| `src/cards.js` | Every card, as plain data. |
| `src/bot.js` | How bots choose their moves. They see only what a player in that seat would see. |
| `client/` | The page: layout, looks, drawings and taps. |
| `client/ruin3d.js` | The 3D ruin and its camera, from above or in first person. |
| `client/inside3d.js` | How rooms look from inside. |
| `client/minimap.js` | The mini map and buttons for first person. |
| `server/host.js` | Serves the page and runs the online tables. |
| `server/chat.js` | Table chat helpers, from [Ember Isle](https://github.com/jarrodjohnson-gif/emberisle) by Jarrod Johnson. |
| `test/` | Automatic tests for the rules and the host. |
| `scripts/sim.js` | Plays many bot races and prints statistics. |
| `docs/ROADMAP.md` | What might come next. |

## Helping out

People and AI agents both start with [AGENTS.md](AGENTS.md): how to pick a job, get a separate worktree and send it in.

## Tests and the simulator

`npm test` runs every test. GitHub also runs them on each push and pull request.

`npm run sim` plays bot races with 2, 3 and 4 thieves and prints things like race length, how many escape and how often each seat wins. Run it before and after changing a card or a number. `npm run sim -- 1000` plays more races, for steadier figures. Bots are not people, so treat the results as hints.

## Not built yet

- Seasons for online tables: seasons are only for races against bots so far.
- Saved online tables: restarting the host ends them. A race against bots is remembered by your browser.
- Accounts, friend lists, rankings and matchmaking: you join by code only.
- Permanent hosting: it runs while your computer does.
- Balance proven by real players: so far it has been tuned with bots.

## Licence

The owner has not chosen a licence yet.
