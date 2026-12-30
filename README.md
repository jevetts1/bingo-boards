# Bingo Boards

Multiplayer bingo for phones. Everyone makes a board, and all the boards lie on one table. See `SPEC.md` for what it does.

Built with React, TypeScript, Canvas 2D and Firebase.

Play it at https://bingo-boards.web.app

| Draw your stamp | Write your squares | Everyone's boards | Leave a note |
| :---: | :---: | :---: | :---: |
| <img src="docs/screenshots/stamp.png" width="200" alt="Drawing a cocktail glass on a pixel grid, with colours to pick from"> | <img src="docs/screenshots/squares.png" width="200" alt="A 4x4 board being filled in, with everyone else's progress below"> | <img src="docs/screenshots/table.png" width="200" alt="Four boards lying at different angles on one table"> | <img src="docs/screenshots/board.png" width="200" alt="A board with two sticky notes on it, one written and one drawn"> |

| Get bingo | See who's ahead | First full house | The podium |
| :---: | :---: | :---: | :---: |
| <img src="docs/screenshots/bingo.png" width="200" alt="Confetti over a board with a finished diagonal"> | <img src="docs/screenshots/leaderboard.png" width="200" alt="A leaderboard with each player's bingos and stamps"> | <img src="docs/screenshots/burn.png" width="200" alt="A board burning away after another player's full house"> | <img src="docs/screenshots/podium.png" width="200" alt="The top three players' stamps on towers of bingo squares, with a crown on the winner"> |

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
