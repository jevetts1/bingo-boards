# Bingo Boards

Multiplayer bingo for phones. Everyone makes a board, and all the boards lie on one table. See `SPEC.md` for what it does.

Built with React, TypeScript, Canvas 2D and Firebase.

Play it at https://bingo-boards.web.app

| Draw your stamp | Write your squares | Everyone's boards |
| :---: | :---: | :---: |
| <img src="docs/screenshots/stamp.png" width="240" alt="Drawing a cocktail glass on a pixel grid, with colours to pick from"> | <img src="docs/screenshots/squares.png" width="240" alt="A 4x4 board being filled in, with everyone else's progress below"> | <img src="docs/screenshots/table.png" width="240" alt="Four boards lying at different angles on one table"> |

| Leave a note | Get bingo | Someone gets a full house |
| :---: | :---: | :---: |
| <img src="docs/screenshots/board.png" width="240" alt="A board with two sticky notes on it, one written and one drawn"> | <img src="docs/screenshots/bingo.png" width="240" alt="Confetti over a board with a finished diagonal"> | <img src="docs/screenshots/burn.png" width="240" alt="A board burning away after another player's full house"> |

## Run it

```sh
npm install
npm run emulators   # local database and sign-in, needs openjdk@17 from Homebrew
npm run dev         # http://127.0.0.1:5190
```

Open it in two browsers, or one normal and one private window, to play against yourself.

## Test it

```sh
npm run typecheck
npm test            # scoring, seating, stamps
npm run test:rules  # who can read and change what, needs the emulators
npm run test:e2e    # whole games with several phones, needs the emulators
```

`WEBKIT=/path/to/pw_run.sh npm run test:e2e` plays the games in Safari's engine. The "another phone" test needs Chromium, because it reads the clipboard.

## Put it online

```sh
sh scripts/firebase.sh login   # once
npm run deploy                 # builds, then sends the site and firestore.rules
```

It goes to the Firebase project `bingo-boards`. To use another one, change the ID in `package.json`. That project needs anonymous sign-in turned on, a Firestore database and a registered web app.

## Where things are

- `src/table`: the table itself, drawn on a canvas. Boards, stamps, notes, burning, confetti, pinch and zoom.
- `src/screens`: every other screen, in React.
- `src/data`: saving and live updates.
- `src/model`: scoring, seating, colours, stamps.
- `firestore.rules`: what each player is allowed to do.
- `prototypes`: the two rounds of prototypes.
