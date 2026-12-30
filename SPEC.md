# Bingo Boards spec

For New Year's Eve, 31 December 2026. 5 to 10 people in one place, on their phones, for one evening. Core features first, extras later.

## Playing

- A host creates a room, can give it a name, and picks 3x3, 4x4 or 5x5 for everyone. Default 4x4. On 3x3 and 5x5 the centre square is free.
- People join by link, QR code or 4-letter room code, then type a name. No accounts. The phone remembers who you are.
- Everyone writes their own squares, up to about 60 characters each.
- Boards stay hidden while people write. Others only see progress, such as 14/16. The database blocks early reads as well as the screen.
- The host can start at any time. All finished boards are revealed and locked.
- Anyone unfinished or late fills in their board first. It then locks and they can start ticking.
- The host can rename the room in the lobby, up to 24 characters. People still join with the 4-letter code.
- The host can remove anyone else, in the lobby or from "Players" in the leaderboard. Their board, notes and colour go too. They are told, and can join again as a new player.
- You tick and untick your own squares only. Everyone else can look. No dispute feature.

## Winning

- First line is bingo. Play carries on to a full house.
- Leaderboard order: lines, then squares ticked, then who got there first. The free centre counts towards lines, not squares.
- Only the host can end the game, after a confirmation, and can reopen it. Ending shows everyone the podium. A full house does not end the game.
- The podium: towers of bingo squares for the top three, third place first, then a pause before the winner. Each stamp drops onto its tower, which takes that player's colour and shows their name and what they got: full house, bingos, or squares if they had no bingo. The winner gets a crown and confetti. Everyone else is listed underneath.
- A full house burn that has not played yet comes before the podium.
- A new game means a new room.

## Stamps and colours

- When making a board, each player draws a stamp on a 16x16 pixel grid and picks a colour. They can start from a ready-made shape. Tools: mirror, fill, undo, clear. Strokes only draw, they never erase.
- Two people cannot have the same colour. There are 12 colours, so 12 players at most. Taken colours show the owner's stamp and cannot be picked.
- Ticking a square stamps it: the stamp drops, the board jolts, the print stays behind the words.

## Sticky notes

- Anyone can leave a note on someone else's board, written (up to 40 characters) or drawn, with a Clear button. It is in their colour and signed with their stamp.
- Notes never affect the score. A note can cover squares, and has to be moved before the square under it can be ticked.
- The board's owner can drag a note anywhere or throw it off the board, which removes it. The author can also move it.
- One note per person per board. A new one replaces the old one.
- "My board" shows a count of notes you have not seen.
- Notes sit in the same place on every phone and stay there after a reload.

## Bingo and full house

- Bingo: a banner for everyone, and confetti.
- First full house: a banner, then everyone else's board burns away on every screen. The view moves to the winner's board, with confetti. The boards then come back and play carries on.
- Later full houses get a banner and confetti, with no burn.
- Anyone who was away sees the burn when they next open the game, once. It looks the same on every phone.

## Notifications

- Nothing for a single tick.
- Bingo and full house also send a lock screen notification. Build this last.
- Needs Firebase's pay-as-you-go plan, because sending runs in a Cloud Function.
- iPhones only receive them once the app has been added to the home screen and notifications allowed. Everyone else still gets the in-app banner.

## Look

- Clean and minimal. Flat colours, no gradients, no all-capitals text, hard corners on boxes and buttons. Jersey 15 throughout.
- The main screen is a table you pinch, zoom and swipe around like a map. Boards lie at random angles from 0 to 360 degrees, and the view turns to face a board as you zoom in on it. A button returns you to your own board.
- Name tag and stamp under each board. Markers at the screen edge show where the other boards are.
- Cream table, `#c9c3b8`.
- Reference: `prototypes/stamps`, and the tiles version of `prototypes/podium`. The first round is in `prototypes/table`.

## Build

- React, TypeScript, Vite, Firestore, Firebase Hosting, anonymous sign-in.
- "Main menu" is in the lobby and the leaderboard. The main menu then offers a way back to the room.
- Losing signal does not lose ticks. They send when the connection is back.
- A private link moves a player to another phone.

## Later

Photo proof, square suggestions, reactions, rematches.
