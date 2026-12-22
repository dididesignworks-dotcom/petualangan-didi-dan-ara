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
- `[ENCOUNTER: monster | Nama x2]` starts turn-based combat. State lives in `room.combat` and is only changed through `withCombatState` + `engine/combat.js` (initiative → D20 vs AC → damage → next turn). Gemini never decides hits, damage, or HP.
- Never show a monster's max HP in the player UI; use `foeCondition()` labels.
- `engine/skills.js` and `engine/notation.js` are shared with the browser, so keep them free of Node imports.

## Key Commands
- Rule tests (dice & combat): `npm test`
- Check frontend & TypeScript: `npm run build` (`tsc --noEmit && vite build`)
- Check backend syntax: `node --check server.js`
- Check campaign modules: `node --check campaigns/lembahSenja.js && node --check campaigns/gmRules.js`

## Important Conventions
- Never commit `.env*`, API keys, or service-account JSON credentials.
- Do not break `resolveHeroPortraitUrl`, `resolveNpcImageUrl`, or `resolveItemImageUrl` in `src/campaignAssets.ts`.
- Preserve `useBackHandler` calls when adding/modifying modals or views so phone Back navigation continues working smoothly.
- Keep `src/components/CharacterSpeciesGuide.tsx` scroll restoration intact when editing the guide.
- Keep `server.js` `index.html` cache headers set to `no-store, no-cache, must-revalidate`.
