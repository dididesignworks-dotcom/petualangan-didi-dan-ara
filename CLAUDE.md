# CLAUDE.md

Guidance for Claude / Claude Code when editing **Petualangan Didi dan Ara**.

## Project Snapshot
- **Language:** All user-facing UI text, labels, lore, and GM prompts are in **Bahasa Indonesia**.
- **Design System:** Dark-fantasy **"Arang + Emas"** (`#0D0B09` charcoal background, gold accents `#C9A45C` / `#E8CF8E`, `Cinzel` display font, `Cormorant Garamond` lore/narration font). Keep all changes cohesive in `src/styles/theme.css`.
- **Roles:**
  - **PC (Admin / K1):** Controls Build World, Character Editor, Stage Encounter/VFX, and the GM chat dispatch queue.
  - **HP (Player / K2 / K3):** Streamlined mobile layout with 4 tabs (`Main`, `Karakter`, `Tas`, `Cerita`), no admin controls, no slot switcher, and hardware Back button integration via `src/utils/backNavigation.ts`.
- **Live Stack:**
  - React 19 + TypeScript + Vite frontend (`src/`)
  - Express + Firebase Admin SDK backend (`server.js`)
  - Firestore database (`dnd-gm-db`) with rules in `firestore.rules`
  - Gemini Flash GM integration using rules in `campaigns/gmRules.js`. GM replies use thinking (`think: true`, `GM_THINKING_BUDGET` 1024, Gemini 3 `thinkingLevel: LOW`) on full Flash models first (`gmModelOrder`); lite models are only a last fallback and are never kept as the preferred GM model. Other calls (voice, tests) stay fast without thinking. `GM_LOCK_MS` is 90 s to cover a thinking reply plus one retry.
  - Private GM whispers use `[BISIKAN: K1|K2 | ...]` and `type: 'whisper'`, strictly visible only to the intended `recipientSlot`.

## Room Layout (PC)
- Three columns in `.room-pc-grid`: party, bag, and skills | full 16:9 map with chapter, quest, and enemy panels below it | full-height chat.
- The map width is derived from the screen height so `--below` is always left for the panels. Never crop the map; change `--below` instead.
- During combat the panels below the map become the turn order and the action panel. On short screens (`max-height: 779px`) the action panel moves above the chat.

## Rules Engine (SRD 5.2, "Playing the Game")
- `engine/rules.js` holds the 18 skills, proficiency, saves, damage types, conditions, and the player glossary. **Bonuses always come from the character sheet**; numbers written by the GM are ignored.
- **DC ladder:** 5, 10 (default), 15, 20. `snapDc` rounds whatever the GM writes, leaning easier because the players are beginners.
- A natural 20 or 1 only decides **attacks**, never checks or saves.
- `engine/rolls.js` (`playRequest`) is the single entry point for every player roll. It also handles **Heroic Inspiration**: a failed D20 is stored in `request.held` until the player sends `decision: 'reroll' | 'accept'`.
- House rules chosen by the owner: a short rest restores half HP automatically (no Hit Dice), and three failed death saves only take a hero out until the fight ends (no permanent death).

## Dice & Combat Rules
- **Dice are GM-driven.** A player may only roll when `requestFor(room, slot)` returns a request. Notation, mode, and DC always come from the stored request, never from the client. While a request is open, that player's chat and all GM dispatches are blocked.
- `[MINTA_ROLL: slot | uji | 1d20 | dc | mode | tujuan]` carries the purpose of the roll; the result prompt must narrate that purpose only. A GM reply that narrates a roll result may not request another roll.
- `engine/riskyAction.js` is the safety net for forgotten rolls: `findRiskyAction` reads the players' actions before the GM replies, `narratedRisk` checks the reply. If Gemini skips the roll, the server asks once more and then issues the request itself. Keep its patterns narrow so chatting and walking never trigger dice.
- `[ENCOUNTER: monster | Nama x2]` starts turn-based combat; add `| sergap` when the players are surprised or `| lengah` when the monsters are. State lives in `room.combat` (`rules: 3`) and is only changed through `withCombatState` + `engine/combat.js`. Gemini never decides hits, damage, movement, or HP.
- **Turn economy:** 1 action, 1 bonus action, movement in cells, and 1 reaction that returns at the start of the player's turn. Attacking does not end the turn; only `end` does. New player actions go in `takeAction`.
- **Interrupts:** a monster turn is stored in `combat.script` so it can pause for a player reaction (`phase: 'react'`), a readied attack, or a save, and then resume.
- **Board:** 16×9 cells per location (1 cell = 5 ft). Tiles in `engine/terrain.js`: `.` floor, `:` difficult, `%` thicket (difficult, can hide), `o` low object (half cover), `#` wall, `~` water. Distance, sight, cover, and path live in `engine/grid.js`. When a local map image changes, update its terrain too; the tests check that all floor cells are connected.
- **Skills:** built-in rules (range, cost, mastery, damage type, shared spell slots) are keyed by skill `id` in `engine/skills.js`, so display names can change freely. Custom skills are read from their text.
- **Monsters:** stats, speed, skills, temperament, and damage defenses come from `engine/bestiary.js` and are never stored in Firestore. A monster skill of type `save` makes the players roll their own save (`combat.saveRequests`).
- **Persuasion** follows the official Influence action in `engine/persuasion.js`: DC 15 or the monster's Intelligence, Disadvantage against a hostile monster, cancelled by the partner's Help. The server asks for the roll directly; the GM only narrates. Success sets `attitude` (`damai`, `kawan`, `kabur`); `lumpuh` means knocked out. GM tags without a roll: `[DAMAI: X]`, `[KAWAN: X]`, `[USIR: X]`.
- Never show a monster's max HP in the player UI; use `foeCondition()` labels.
- Everything in `engine/` is shared with the browser except `dice.js`, `combat.js`, and `rolls.js` (server-only). Keep the shared files free of Node imports, and update the matching `.d.ts` when exports change.

## Characters & Bags
- `engine/heroes.js` holds the 12 classes and 9 species. `buildHero` computes a full level 1 sheet; the creator previews it and `/api/characters/create` recomputes it on the server.
- Class and species art lives in `public/guide/heroes/` as transparent PNGs plus `_avatar.webp` faces; asset ids look like `kelas-wizard` and `spesies-elf`.
- `item.equippedBy` is the owner: `K1`, `K2`, or `''` for campaign items nobody has found yet. Always list items through `bagOf(items, slot)`; undiscovered items must never reach the player UI.
- The GM moves items with `[ITEM: K1|K2 | +1 Nama]` / `-1`, and gives inspiration with `[INSPIRASI: K1|K2]`. The server applies and announces the change.

## Story Campaigns, Items & EXP
- `campaigns/index.js` registers campaigns by `room.campaignId` (`abu-merapi` = "Bara di Kerajaan Abu Merapi", `campaigns/abuMerapi.js`). Rooms without `campaignId` are Lembah Senja or player-made worlds and keep the old behaviour.
- A campaign has 4 chapters; each chapter has `gmNotes` (only the current chapter goes into the GM prompt) and ordered **beats** `{ id, done: { gm | defeat | item | at }, xp, optional, needs }`. `engine/story.js` keeps `room.story` (`chapterIndex`, `beatsDone`, `skipped`, `npcMemory`, `finished`). Beats of later chapters can never complete early, and locations of later chapters are closed (`allowedLocations`).
- `campaigns/storyTurn.js` (`applyStoryTurn`) runs inside `withCombatState` after every GM reply: it vets item changes, advances beats, opens quests (`QUEST_BEATS`), moves to the next chapter, hands out EXP, and marks the end. New GM tags: `[ADEGAN: id]`, `[INGAT: NPC | catatan]`, `[EXP: K1|K2|SEMUA | n | alasan]` (max 50, once per reply).
- **Limited items** (`engine/loot.js`): campaign items carry `foundAt` (location id), `qty` (stock) and `unique`. The GM may only give items that are at the party's location and still in stock; a unique item can never be given twice; coins are capped per reply; at most one invented item per reply.
- **Guardians**: `guardian: true` (bestiary or room monster) cannot be persuaded, bribed or calmed by tags; `negotiable: true` marks bandits. `respawn: true` lets common minions appear again after defeat; bosses never do.
- **EXP & levels** (`engine/leveling.js`): SRD thresholds 300/900/2700/6500, max Lv 5. EXP comes from monsters (`monster.xp`), beats and the EXP tag. A ready level is applied only through `/api/characters/level-up` with the player's choice from the Naik Level card (`src/components/StoryUi.tsx`); never level a character on the server by itself.
- `/api/rooms/start-campaign` starts a sequel with the same characters (EXP 300 = ready for Lv 2), keeps gear and coins, drops old key items, and sets `adventureStartAt` so old chat is hidden from the UI and the GM. Reset on a campaign room restarts it from Bab I with levels kept.
- Without a Gemini reply the server never invents story: it posts a short "kirim lagi" notice and leaves the queued actions unsent.
- **Solo demo** (`campaigns/demoSolo.js`, "Lonceng Danau Cermin"): one session, one player, 2 short chapters in Lembah Senja using the existing art. Created with `/api/rooms/create-demo`; the picker offers three Lv 3 heroes from `campaigns/heroPresets.js` (Diduw the Paladin, Ara the Rogue, Nimbus the Wizard), and the monsters and `DEFAULT_DC` 15 are tuned for one Lv 3 hero. `room.solo` means only the K1 character exists: the hero is always K1 so the GM queue works on PC and phone, turns stay on K1, roll requests and item changes for K2 are moved to K1, and the UI hides K2. A beat with `xp: 'naik'` gives just enough EXP for one level, whatever level the hero started at.
- **Shared demo (1–3 players):** the demo dialog asks for 1, 2, or 3 players. `demoSolo.buildWorldPatch(players)` sets `slots` (`K1`…`K3`), `solo` (1 player only), `partyScale`, `anyoneSends`, and `heroPick`, and scales monsters with `scaleMonsters` (boss +70% HP, minions +25% HP, attack and damage +1 per extra player). `parseMonsterEncounters` adds one minion per extra player to group encounters (max 6). The host picks a hero on creation (K1); friends join with code + PIN, get the next free slot (join order), and pick an unused preset through `/api/rooms/pick-demo-hero` (`room.demoHeroes`). A slot doc without `name` is a seat with no hero yet: skip it everywhere (`readHeroes`, `withCombatState`, `restParty`, client listener). With `anyoneSends`, every player may dispatch the GM queue from their own slot; stage/VFX controls stay with K1.
- **Slots:** `engine/slots.js` (`ALL_SLOTS`, `parseSlot`, `slotsOf`, `nextSlot`) is the only source of slot lists. Never write `['K1', 'K2']` or `slot === 'K2' ? 'K2' : 'K1'`; combat partners come from `pickMate(state, slot, targetKey)`, and items can be given to a chosen teammate (`giveItem(..., toSlot)`). Party moves go through `/api/rooms/move-party` (3-member rooms exceed the old client rule).
- **Player count:** the create-room dialog asks for 1 or 2 players. `players: 1` makes `room.solo` with only a K1 character (same solo handling as the demo).
- **Travel:** `engine/travel.js` moves the party. `findTravel` reads the players' own words: a place name (full, or a distinctive single word such as "hutan" that belongs to one place) counts only right after a direction word (`menuju`, `ke`, `masuk`, …), and questions, conditions, or negations (`?`, `sebelum`, `kalau`, `jangan`, …) never move the party. `findPlace` reads the GM's `[LOKASI]`/`[TITIK]` loosely; a lone `[TITIK]` moves to the location that owns it. The GM prompt then sees the new location.
- **Spotlight:** the GM asks a player to narrate the final blow only for strong foes (`boss`, `leader`, or HP ≥ 30; `isStrongFoe` in `server.js`).
- `cleanForeignScript` strips Chinese/Japanese/Korean characters that Gemini sometimes slips into Indonesian text (with a small word list for common ones).
- Tutorial Bab V (`src/components/FeatureTour.tsx`) tours the website features; the combat "?" button (`src/components/CombatHelp.tsx`) in the turn order bar explains the combat rules.
- Campaign rooms use `gmRulesFor({ campaign: true })`: the shared GM rules without Lembah Senja NPCs, locations, and level-up text. `DEFAULT_DC` per campaign sets the DC when the GM writes none.
- Finale overlay and chapter banner live in `StoryUi.tsx`; the finale shows once per device (`localStorage` key `finale-seen:<room>:<finishedAt>`).

## Chat Modes & Typing
- The chat box has two modes (`src/components/ChatMode.tsx`): `ngobrol` sends `ooc: true`, which skips the GM queue and is filtered out of the Gemini history; `aksi` enters the queue. During combat the box is always `ngobrol`.
- The typing sign goes through `/api/rooms/typing` into `assets/typing`, never the room document, so it cannot collide with combat transactions. It needs no change to `firestore.rules`. Keep it throttled (`usePartnerTyping.ts`).

## Database Quota
- The free Firestore quota is small (about 50,000 read units a day, reset at midnight Pacific) and may be counted per 4 KB, while a room document is over 40 KB. Never read the room in anything that repeats, such as typing signs or polling.
- Use `assertMemberCached` when a route does not need the room data or rereads it in a transaction. The room list listener only runs outside a room.
- Database quota errors go through `src/utils/quota.ts`, so players see when they can continue.

## Chat on the Phone
- `useKeyboardHeight` hides the header, map, and bottom nav while the keyboard is open so the chat stays readable. The latest message must stay visible after a tab change.
- Room listeners go through `keepListening`, because Firestore stops a listener for good after one error.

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
