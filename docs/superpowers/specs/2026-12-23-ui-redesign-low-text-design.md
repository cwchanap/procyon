# UI redesign: less text, board first

**Status:** Proposed; awaiting approval. No code written.
**Date:** 2026-12-23
**Scope:** `apps/web` only, delivered as one PR.

## Intent

Redesign the layout and UX in the current "Nocturne" theme and cut text density. Today a page shows 80 to 150 words before anyone plays: the opponent is described two or three times, instructions sit permanently beside the board, and the board itself starts below the fold.

**Rule for the whole redesign:** the board is the page. If a picture, icon or position can say it, the words go. What a player needs once goes behind the "?" button.

## Goals

- Every game page fits a 1440x900 desktop and a 390x844 phone without scrolling, with the whole board visible.
- Visible text drops to roughly the mockup's level: home about 12 words, game setup about 17, in play about 10 to 15.
- One game-page layout shared by all five games, before and after Start, on desktop and phone.
- Fix the phone bug where the chess and xiangqi boards are cut off, because squares have a fixed size.

## Non-goals

- No change to game rules, engines, AI prompts, API, database, auth or saved-match format.
- No new theme, fonts or colours, except brighter board squares and outlined pieces for contrast.
- No new art or sound. Home cards reuse the existing board and piece drawings.
- No new languages, settings pages or onboarding.

## Approaches considered

| Approach | Trade-off |
| --- | --- |
| **Setup card on the board (picked by Hapadona, 2026-12-23)** | One layout for desktop and phone. The card covers the board until Start, and Aeroplane's custom rules make it tall. |
| Setup panel beside the board | Board always visible, but phones need a second layout and chess leaves an empty column in play. |
| Trim text in the current layout | Cheapest, but the board stays small, phones stay broken and the page still scrolls. |

## Design

### App frame

- **Desktop:** a slim icon-and-label rail: Play, Puzzles, History, Profile, with the theme toggle at the bottom. Guests see Login in place of History and Profile.
- **Phone:** the same items as bottom tabs. Game pages hide the tabs and use the back arrow instead.
- Sign out moves to Profile. AI configuration leaves the rail and the phone header.

### Home

"Pick a board" and five cards filled with board art. The whole card is the link, with only the game's name on it.

### Game pages

One shared shell with four parts:

1. **Top bar:** back, game badge, name, then icon buttons. Before Start, games with tutorials show a Play / Learn switch. In play: new game, help, and "more" for debug and export, which appears only when it has something in it. Aeroplane has sound, event log, new game and help on every screen size.
2. **Opponent strip** above the board: who you play, strength, thinking state, and pieces in hand for shogi. Captured pieces are not shown, as today. If the AI fails, the error and Retry appear here.
3. **Board:** sized to the space left over, never by a fixed square size.
4. **"You" strip** below the board: "Your move" or "Check", and your pieces in hand for shogi.

Your side is always at the bottom. Chess already turns the board; xiangqi, shogi and jungle get the same display-only turn when you play the second side.

**Setup card.** Sits on the dimmed board; on phones it is a sheet at the bottom.

| Game | Choices on the card |
| --- | --- |
| Chess | Computer or AI model; Casual, Normal, Strong (computer only); side |
| Xiangqi, Shogi, Jungle | Side only. The AI model is named in the opponent strip |
| Aeroplane | Classic or Sky Tycoon; plane colour; skin; Quick, Full or Custom. Custom opens the rule switches |

- When an AI model is needed but not set up, Start is replaced by one button: "Sign in" or "Add AI key", which leads to login or Profile. Loading and unavailable states show one short line above Start.
- Start keeps every gate it has today. The one addition is the missing-key case above.
- Aeroplane shows the card when the match has no moves yet. A restored match with moves goes straight to play.
- Quick is today's "Quick & Chill" preset and Full is today's "Classic" preset. Changing plane colour no longer switches the preset to Custom.
- Guests do not see the skin row, as today.

**New game during play.** The four strategy games reset at once and show the card, as today. In Aeroplane the card opens over the running match and can be closed; the match is replaced only on Start and is not paused meanwhile.

**Game over.** The card shows the result and Play again, and can be closed to look at the final position. Play again returns to the setup card with your last choices. Aeroplane's card also holds today's star rewards panel, trimmed to icons and numbers. Rating changes stay on the History page.

**Help.** "?" opens a short panel per game with the rules text that is on the page today, shortened. Sky Tycoon's tile rules live here.

**Learn.** Lesson chips above the board and one line below it. The generic instructions and quoted tips are removed.

**Shogi.** Hands move into the two strips, so the separate hand boxes go away.

**Aeroplane.** Beside the board on desktop, and above and below it on phones: four standings rows (planes home, coins), the die with one prompt, and on desktop the last few events as icons.

- The die is the roll button. When you must choose, up to four small plane tiles appear beside it. They are today's move buttons restyled, with the same preview, confirm and keyboard behaviour. The board drawing itself stays non-interactive.
- Shield and "skips next roll" show as icons on the standings rows, because they affect decisions.
- The full event log opens from the top bar and holds the chatter lines and Skip animations. Big moments still flash briefly over the board.

Hangars move to the board's corners so they stop covering the track.

### Other pages

- **Puzzles:** grouped by difficulty, with solved ticks and one progress bar. The solver uses the game shell: title in the top bar, one status line in the "You" strip, attempts as dots, Hint as a button.
- **History:** win rate with a win/draw/loss bar, then one row per game: result, game, opponent icon (desktop only), rating change, date. No sideways scrolling on phones.
- **Profile:** avatar and name, four rating tiles, and one "AI opponent" row for provider, model and key. Edit and sign out are icons.
- **Login:** logo, the Google button and a back link. The other sentences go.

## Behaviour that changes

- Players pick the AI provider and model on Profile, not on game pages. Choosing a provider with a saved key and pressing Save makes it active, as Profile does today.
- Xiangqi, shogi and jungle can no longer be started without a signed-in account and an AI key. Today they start and then stall on the AI's first turn.
- Those three boards turn around when you play the second side.
- Debug and export move into "more", shown under the same conditions as today.

Everything else is layout and wording.

## Accessibility

Fewer visible words must not mean fewer words for screen readers. Every icon button, side tile and strength choice has an accessible name and a tooltip. Existing live announcements for turns, dice, errors and results stay. Buttons are at least 44px on phones; board squares are exempt, since nine columns cannot reach that on a 390px screen. Keyboard play keeps working in all five games.

## Architecture

- One shared game shell replaces the current page layout, title header, side panel, board column, start overlay and controls components. Each game supplies its board, strip contents, setup choices and help text.
- One shared setup card and a small set of choice tiles serve all five games.
- Game state stays in the existing game components and hooks. The shell only displays.
- Boards take their size from their container, so one change covers every screen size.
- Components that lose their last user are deleted in the same PR. There is no old-layout switch.

## Delivery and checks

One draft PR, built in this order so each step can be reviewed by commit: app frame and home, shared shell with chess, the other three strategy games, Aeroplane, then the remaining pages.

- Update unit and end-to-end tests that pin old wording or the old side panel. Tests of rules, AI, persistence and history must keep checking the same things; the strategy-game tests gain a mocked sign-in and key where Start now needs them.
- Add end-to-end checks that each board fits fully at 390px and 1440px, and that no page scrolls sideways.
- Play each game by hand on desktop and phone sizes, in dark and light themes, as a guest and signed in, and attach screenshots to the PR.

## Main risk

It is a wide PR: about five game components, the frame and four pages, plus many tests that match on text. Keeping game logic untouched and splitting by commit keeps it reviewable.

## Left to the builder

Where this document and the mockup differ, this document wins. Component names and file layout, exact spacing, animation, icon drawings, and the final wording of help panels within the limits above.
