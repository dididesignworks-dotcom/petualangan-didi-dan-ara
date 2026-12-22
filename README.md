# Petualangan Didi dan Ara

Aplikasi web D&D 5e untuk 2 pemain (PC Admin/K1 & HP Player/K2) berbahasa Indonesia dengan tema dark-fantasy **"Arang + Emas"**, terhubung ke **Firestore** dan **Gemini Flash** sebagai Game Master.

- **Live URL:** https://dnd-gemini-gm-740195566246.asia-southeast1.run.app
- **Kampanye utama:** *Misteri Lentera Lembah Senja*
- **Karakter awal:**
  - `K1`: **Kepala Prajurit Pleton Sukiharjo** (Paladin Lv 1 · Half-Goliath Cloud / Half-Tiefling Infernal)
  - `K2`: **Shadow of Rongawi** (Rogue Lv 1 · High Elf Peri Cahaya)

## Struktur Folder

- `src/` — Frontend React + TypeScript + Vite
  - `src/App.tsx` — Routing layar, autentikasi Google, sinkronisasi Firestore realtime
  - `src/components/GameRoom.tsx` — Ruang petualangan PC (tas · peta · chat) & HP (4 tab)
  - `src/components/BattleMap.tsx` — Papan kotak 16×9, token petarung, dan jangkauan
  - `src/components/CombatPanel.tsx` — Urutan giliran serta panel aksi, aksi bonus, reaksi, dan gerak
  - `src/components/CharacterCreator.tsx`, `SheetImport.tsx` — Pembuatan karakter (12 kelas, 9 spesies) dan unggah character sheet
  - `src/components/BagPanel.tsx` — Tas per karakter
  - `src/components/SheetRules.tsx` — 18 keahlian, dadu bertahan, ciri khas, dan kamus aturan
  - `src/components/CreatureModal.tsx` — Detail monster (stat & skill) dan NPC
  - `src/components/VoiceNote.tsx` — Rekam dan putar voice note
  - `src/components/WorldSetup.tsx` — Studio Admin (Build World, NPC/Monster, Quest, Gemini Key, Reset)
  - `src/components/CharacterDetailModal.tsx` — Detail karakter full-body + slot item
  - `src/components/CharacterSpeciesGuide.tsx` — Galeri & detail 12 Kelas + 9 Spesies
  - `src/components/BeginnerTutorial.tsx` — Panduan D&D pemula 4 bab
  - `src/campaignAssets.ts` — Resolver URL peta, item, NPC, dan portrait/avatar karakter
  - `src/utils/backNavigation.ts` — Manajemen tombol Back HP / browser
  - `src/styles/theme.css` — Design system *Arang + Emas*
- `public/` — Aset gambar (peta, 28 item, 6 NPC, 7 monster, hero PNG transparan & avatar, 12 kelas, 9 spesies)
- `campaigns/` — Data kampanye (`lembahSenja.js`) & aturan GM (`gmRules.js`)
- `engine/` — Aturan dadu & pertarungan: giliran (`combat.js`), papan & dinding (`grid.js`, `terrain.js`), skill (`skills.js`), monster (`bestiary.js`), bujukan (`persuasion.js`), keahlian & kondisi (`rules.js`), karakter baru (`heroes.js`), tas (`items.js`), Inspirasi Heroik (`rolls.js`), beserta tesnya
- `server.js` — Backend Express + Firebase Admin + integrasi Gemini Flash

## Cara Mengedit dari Claude / Claude Code

1. Sambungkan repository GitHub ini ke **Claude.ai Project** (fitur GitHub) atau clone untuk **Claude Code**:
   ```bash
   git clone https://github.com/dididesignworks-dotcom/petualangan-didi-dan-ara.git
   ```
2. Lakukan perubahan bersama Claude.
3. Uji build sebelum push:
   ```bash
   npm install
   npm test
   npm run build
   node --check server.js
   ```
4. Simpan perubahan (`commit` & `push`) ke branch `main`.
5. Update yang masuk ke branch `main` otomatis diuji dan dipasang ke versi live oleh `.github/workflows/deploy.yml`. Hasilnya terlihat di tab **Actions** di GitHub.

> **Keamanan:** Jangan pernah menaruh `GEMINI_API_KEY` atau credential rahasia di dalam kode repository ini.
