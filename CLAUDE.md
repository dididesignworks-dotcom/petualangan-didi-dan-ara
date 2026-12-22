# CLAUDE.md

Guidance for Claude / Claude Code when editing **Petualangan Didi dan Ara**.

## Project Snapshot
- **Language:** All user-facing UI text, labels, lore, and GM prompts are in **Bahasa Indonesia**.
- **Design System:** Dark-fantasy **"Arang + Emas"** (`#0D0B09` charcoal background, gold accents `#C9A45C` / `#E8CF8E`, `Cinzel` display font, `Cormorant Garamond` lore/narration font). Keep all changes cohesive in `src/styles/theme.css`.
- **Roles:**
  - **PC (Admin / K1):** Controls Build World, Character Editor, Stage Encounter/VFX, and the GM chat dispatch queue.
  - **HP (Player / K2):** Streamlined mobile layout with 4 tabs (`Main`, `Karakter`, `Tas`, `Cerita`), no admin controls, no slot switcher, and hardware Back button integration via `src/utils/backNavigation.ts`.
- **Live Stack:**
  - React 19 + TypeScript + Vite frontend (`src/`)
  - Express + Firebase Admin SDK backend (`server.js`)
  - Firestore database (`dnd-gm-db`) with rules in `firestore.rules`
  - Gemini Flash GM integration (fast non-thinking mode) using rules in `campaigns/gmRules.js`
  - Private GM whispers use `[BISIKAN: K1|K2 | ...]` and `type: 'whisper'`, strictly visible only to the intended `recipientSlot`.

## Dice & Combat Rules
- **Dice are GM-driven.** A player may only roll when `requestFor(room, slot)` returns a request. Notation, mode, and DC always come from the stored request, never from the client. While a request is open, that player's chat and all GM dispatches are blocked.
- `[MINTA_ROLL: slot | uji | notasi | dc | mode | tujuan]` carries the purpose of the roll; the result prompt must narrate that purpose only. A GM reply that narrates a roll result may not request another roll.
- `[ENCOUNTER: monster | Nama x2]` starts turn-based combat. State lives in `room.combat` and is only changed through `withCombatState` + `engine/combat.js`. Gemini never decides hits, damage, movement, or HP.
- **Turn economy:** each turn has 1 action, 1 bonus action, and movement in cells (`combat.turn`). Attacking does not end the turn; only `end` does. New player actions go in `takeAction`.
- **Board:** 16×9 cells per location (1 cell = 5 ft), walls and water in `engine/terrain.js`, distance/sight/path in `engine/grid.js`. When a local map image changes, update its terrain too; the tests check that all floor cells are connected. Unknown locations are fully open.
- **Skills:** built-in rules (range, cost, mastery) are keyed by skill `id` in `engine/skills.js`, so display names can change freely. Custom skills are read from their text.
- **Monsters:** stats, speed, skills, and temperament come from `engine/bestiary.js` and are never stored in Firestore. A monster skill of type `save` makes the players roll their own save (`combat.saveRequests`).
- **Persuasion:** a free action that reads as persuasion (`engine/persuasion.js`) carries `persuade` on its roll request. The GM proposes the DC, the server clamps it to the monster's range, and success sets `attitude` (`damai`, `kawan`, `kabur`). Peaceful monsters stop acting and do not start combat again unless attacked. GM tags without a roll: `[DAMAI: X]`, `[KAWAN: X]`, `[USIR: X]`.
- Never show a monster's max HP in the player UI; use `foeCondition()` labels.
- `notation`, `skills`, `grid`, `terrain`, `bestiary`, and `persuasion` in `engine/` are shared with the browser, so keep them free of Node imports (`dice.js` and `combat.js` are server-only). Update the matching `.d.ts` when exports change.

## Voice Notes
- `src/utils/voiceRecorder.ts` records a small clip for playback and a 16 kHz WAV for transcription. `/api/voice/transcribe` turns the WAV into text with Gemini; the player reviews the text before sending. Clips live in the `voiceNotes` subcollection and are only served through `/api/voice/get`.

## Key Commands
- Rule tests (dice & combat): `npm test`
- Check frontend & TypeScript: `npm run build` (`tsc --noEmit && vite build`)
- Check backend syntax: `node --check server.js`
- Check campaign modules: `node --check campaigns/lembahSenja.js && node --check campaigns/gmRules.js`

## Important Conventions
- Never commit `.env*`, API keys, or service-account JSON credentials.
- Bump `CONTENT_VERSION` in `campaigns/lembahSenja.js` (and the check in `src/App.tsx`) when built-in skills, items, or monsters change, so existing rooms are upgraded once without touching player-made content.
- Full-body heroes must stay transparent PNGs; do not put hard-edged shapes behind them.
- Do not break `resolveHeroPortraitUrl`, `resolveNpcImageUrl`, or `resolveItemImageUrl` in `src/campaignAssets.ts`.
- Preserve `useBackHandler` calls when adding/modifying modals or views so phone Back navigation continues working smoothly.
- Keep `src/components/CharacterSpeciesGuide.tsx` scroll restoration intact when editing the guide.
- Keep `server.js` `index.html` cache headers set to `no-store, no-cache, must-revalidate`.
