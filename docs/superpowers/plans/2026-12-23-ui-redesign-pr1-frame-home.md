# UI redesign PR 1: app frame and home

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the wide sidebar and wordy homepage with a slim icon rail, phone tabs and a home page made of board art.

**Architecture:** `AppShell` stays the only navigation component and loses everything that is not navigation. AI provider setup lives only on Profile, which already saves and activates a provider. The home cards draw boards with one small static SVG component per game.

**Tech Stack:** Astro 7, React 19, Tailwind v4, Bun tests, Playwright.

**Spec:** [UI redesign: less text, board first](../specs/2026-12-23-ui-redesign-low-text-design.md)

## Global Constraints

- `apps/web` only. No change to game logic, AI store logic, API, auth or saved data.
- Existing Nocturne and Vellum tokens only; every screen works in both themes.
- Icon buttons have an accessible name and a `title`. Buttons and tabs are at least 44px on phones.
- No sideways page scroll at 390px or 1440px.
- Until a game moves to the new shell (PRs 2 to 4), its page keeps the rail and tabs.
- Do not remove `setProvider` / `setModel` from the AI store here. They lose their last user in this PR and go in PR 5, where Profile is reworked.

## Review Focus

- Signed-out visitor on a phone: Login is reachable, and there is no empty gap while auth loads.
- Signed-in user on a phone: can still sign out, now from Profile.
- User with keys for two providers: can switch the active one on Profile, and the next game uses it.
- Light theme: board art and rail labels stay readable.
- Keyboard user: the whole home card is one focusable link with a visible focus ring.

---

### Task 1: Slim rail and phone tabs

**Files:** modify `src/components/AppShell.tsx`, `src/layouts/Layout.astro`, `src/components/ThemeToggle.tsx`, `src/components/ProfilePage.tsx`; delete `src/components/game/SidebarAIConfig.tsx` and its test; create `src/components/ui/Icon.tsx`, `src/components/AppShell.test.tsx`; update the end-to-end specs and `e2e/utils/auth-helpers.ts` that look for the user chip, Sign Out or AI selects in the shell.

**Produces:** `Icon({ name, size? })`, a decorative (`aria-hidden`) stroke icon with a typed `IconName`. Later PRs add names to it.

- [ ] Tests first: rail shows Play and Puzzles for everyone, Login only for guests, History and Profile only when signed in; no Sign Out button or AI selects in the shell; the active link has `aria-current="page"`.
- [ ] Rail: 84px wide, brass crown home link, icon over label, theme toggle at the bottom. Phone: the same items as bottom tabs, with theme toggle in the slim top bar. The top bar has no wordmark text and no AI button.
- [ ] Keep AI store hydration on strategy pages and the auth hydration classes exactly as they are.
- [ ] Profile gets a Sign out icon button with the accessible name "Sign Out", using the same logout and failure handling the shell has today.
- [ ] Layout offsets follow the new rail width. The server-rendered fallback bar keeps its height so nothing jumps.
- [ ] Move end-to-end checks of provider choice from the game sidebar to Profile. Keep what each AI test proves about moves and requests.

### Task 2: Home

**Files:** modify `src/pages/index.astro`, `src/components/ChessGameSelector.tsx`, `src/components/GameCard.tsx`, their tests and the home and journey end-to-end specs; create `src/components/BoardArt.tsx`; delete `ChessBoardPreview.tsx` and `aeroplane/AeroplaneBoardPreview.tsx`.

**Produces:** `BoardArt({ game: GameId })`, a static decorative SVG of that game's board with pieces.

- [ ] Tests first: five links in the order Chess, Aeroplane, Xiangqi, Shogi, Jungle, each named by the game and pointing at `GAME_ROUTES`; the page heading is "Pick a board"; no descriptions or "Play ..." buttons remain.
- [ ] Desktop: Chess and Aeroplane on a wide first row, the other three below, filling one 1440x900 screen. Phone: Chess full width, then two by two, filling one 390x844 screen above the tabs.
- [ ] Art is cropped and slightly rotated as in the mockup. It uses existing plane and tile assets for Aeroplane.
- [ ] Add end-to-end checks at 390px and 1440px: no sideways scroll, all five cards inside the first screen.

### Verification

- [ ] `bun run lint`, `bun run typecheck`, `bun run build`, web unit tests, and the end-to-end specs that can run without a live Supabase.
- [ ] Human pass in a browser: guest and signed in, desktop and phone, dark and light, with screenshots in the PR.
