# Wild Chess

Classic 8×8 chess where each player arranges their own back rank, and you may capture your own pieces by the same rules as your opponent’s.

The interface calls the game «Дикие шахматы».

## Rules

- The back rank is one king, one queen, two rooks, two bishops, and two knights, in any order. Pawns stay on the second and seventh ranks.
- A piece may capture a friendly piece with the same move it would use against an enemy. A piece can never land on either king.
- There is no castling. Check, checkmate, stalemate, and the usual chess draws still apply.
- White moves first and confirms their setup first.

The full rules are in Russian: [public/llms-full.txt](public/llms-full.txt).

## Modes

- **Versus the computer.** The human arranges first, even when playing Black. As Black, the board is flipped.
- **Hotseat.** Both players share one screen. White sits at the bottom.
- **Online.** A room holds exactly two players, with no accounts, clock, or chat. The creator chooses White, Black, or a random color. Join with `/room/CODE` or a 6-character code. A third visitor does not see the board. Rooms live in the process memory and disappear after a restart, or after a day without activity.

The interface is available in Russian, English, Chinese, Hindi, Spanish, French, Arabic, Bengali, and Portuguese.

## Running locally

Node.js 22.12 or newer is required.

```bash
npm install
npm run dev
```

The page opens at http://localhost:5173. The room server listens on port 8787.

```bash
npm test
npm run build
npm start
```

`npm start` serves the built site and the WebSocket from one port. Set `PORT` to change it; the default is 8787.

## Deploying

The `Dockerfile` builds the app on Node 22 and starts it on port 80. Coolify needs a single service: the page and the rooms run in one process.

Repository: https://github.com/vsergeev88/wildchess
