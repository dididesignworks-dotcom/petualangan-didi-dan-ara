import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import {
  buildLembahSenjaCharacters,
  buildLembahSenjaItems,
  buildLembahSenjaOpeningMessage,
  buildLembahSenjaWorldPatch,
  CONTENT_VERSION,
  STARTER_GEAR,
  upgradeRoomContent,
} from './campaigns/lembahSenja.js';
import { gmRulesFor, STORY_GM_RULES } from './campaigns/gmRules.js';
import { CAMPAIGNS, campaignOf, chaptersOf } from './campaigns/index.js';
import { buildPresetFor, HERO_PRESETS } from './campaigns/heroPresets.js';
import { ALL_SLOTS, nextSlot, parseSlot, slotsOf } from './engine/slots.js';
import { findPlace, findTravel } from './engine/travel.js';
import { applyStoryTurn, stripStoryTags } from './campaigns/storyTurn.js';
import { allowedLocations, newStory, storyPrompt } from './engine/story.js';
import { applyLevelUp, LevelError } from './engine/leveling.js';
import { lootHere } from './engine/loot.js';
import { rollDice } from './engine/dice.js';
import { parseRollRequestTag, stripRollProse } from './engine/rollRequest.js';
import {
  beginFreeAction,
  beginPersuasion,
  CombatError,
  conditionsOf,
  endFreeAction,
  newState,
  pacify,
  startCombat,
  takeAction,
  talkTarget,
  requestFor,
} from './engine/combat.js';
import { buildHero, isValidBase, swapGear } from './engine/heroes.js';
import { applyItemChanges, bagOf, giveItem, parseItemChanges } from './engine/items.js';
import { findRiskyAction, narratedRisk, riskyTag } from './engine/riskyAction.js';
import { playRequest } from './engine/rolls.js';
import { checkBonus, CONDITIONS, DAMAGE_TYPES, hasTrait, passivePerception, skillById, SKILLS, skillRank } from './engine/rules.js';
import { classifySkill, healNotation, isHostileSkill, itemHeal, itemTempHp, restSkills, spendSkill } from './engine/skills.js';
import { monsterProfile } from './engine/bestiary.js';
import { cellName, distance } from './engine/grid.js';
import { persuasionCheck, persuasionDc, persuasionGoal } from './engine/persuasion.js';
import { signed } from './engine/notation.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const firebaseConfigPath = path.join(__dirname, 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf8'));

const adminApp =
  getApps().length > 0
    ? getApps()[0]
    : initializeApp({ projectId: firebaseConfig.projectId });

const adminAuth = getAuth(adminApp);
const db = getFirestore(adminApp, firebaseConfig.firestoreDatabaseId);

const app = express();
app.use(express.json({ limit: '4mb' }));

function hashPin(pin, salt) {
  return crypto.scryptSync(String(pin), salt, 32).toString('hex');
}

function verifyPin(pin, salt, expectedHex) {
  const actual = Buffer.from(hashPin(pin, salt), 'hex');
  const expected = Buffer.from(expectedHex, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 4; i++) {
    out += chars[crypto.randomInt(0, chars.length)];
  }
  return out;
}

function buildSeedData(roomId, ownerId, code, worldName, seedDemo) {
  const now = new Date().toISOString();
  const baseTime = Date.now();
  const useLembahSenja =
    Boolean(seedDemo) || /lembah\s*senja/i.test(String(worldName || ''));

  if (useLembahSenja) {
    const patch = buildLembahSenjaWorldPatch(
      worldName && worldName.trim() ? worldName.trim() : 'Misteri Lentera Lembah Senja'
    );
    const roomDoc = {
      ownerId,
      memberUids: [ownerId],
      code,
      ...patch,
      activeTurn: 'K1',
      gmTyping: false,
      createdAt: now,
      updatedAt: now,
    };
    const { k1Doc, k2Doc } = buildLembahSenjaCharacters(roomId, ownerId, now);
    const starterMessages = [buildLembahSenjaOpeningMessage(roomId, baseTime)];
    return { roomDoc, k1Doc, k2Doc, starterMessages };
  }

  const defaultLocations = [
    {
      id: 'desa-kabut',
      name: 'Desa Kabut',
      type: 'desa',
      pin: { x: 0.18, y: 0.72 },
      localMapAssetId: '',
      spots: [
        { name: 'Alun-alun', x: 0.25, y: 0.62 },
        { name: 'Kedai Lentera', x: 0.56, y: 0.44 },
        { name: 'Gerbang Utara', x: 0.78, y: 0.28 },
      ],
    },
    {
      id: 'hutan-kabut',
      name: 'Hutan Kabut',
      type: 'tempat',
      pin: { x: 0.36, y: 0.31 },
      localMapAssetId: '',
      spots: [
        { name: 'Jalan Setapak', x: 0.3, y: 0.65 },
        { name: 'Pohon Kuno', x: 0.64, y: 0.36 },
      ],
    },
    {
      id: 'reruntuhan-utara',
      name: 'Reruntuhan Utara',
      type: 'dungeon',
      pin: { x: 0.57, y: 0.53 },
      localMapAssetId: '',
      spots: [
        { name: 'Gerbang', x: 0.16, y: 0.66 },
        { name: 'Pilar Runtuh', x: 0.42, y: 0.52 },
        { name: 'Aula', x: 0.65, y: 0.28 },
        { name: 'Tangga ke Bawah', x: 0.74, y: 0.72 },
      ],
    },
    {
      id: 'dungeon-es',
      name: 'Dungeon Es',
      type: 'dungeon',
      pin: { x: 0.74, y: 0.22 },
      localMapAssetId: '',
      spots: [
        { name: 'Mulut Gua', x: 0.24, y: 0.65 },
        { name: 'Tahta Beku', x: 0.7, y: 0.34 },
      ],
    },
  ];

  const defaultMonsters = [
    {
      id: 'goblin',
      name: 'Goblin',
      imageAssetId: '',
      hp: 12,
      hpMax: 12,
      ac: 13,
      attack: '1d20+4',
      damage: '1d6+2',
      revealed: seedDemo,
      spot: { x: 0.56, y: 0.44 },
    },
    {
      id: 'serigala',
      name: 'Serigala',
      imageAssetId: '',
      hp: 15,
      hpMax: 15,
      ac: 13,
      attack: '1d20+4',
      damage: '2d4+2',
      revealed: false,
      spot: { x: 0.68, y: 0.36 },
    },
    {
      id: 'golem',
      name: 'Golem',
      imageAssetId: '',
      hp: 38,
      hpMax: 38,
      ac: 16,
      attack: '1d20+6',
      damage: '2d8+3',
      revealed: false,
      spot: { x: 0.62, y: 0.3 },
    },
    {
      id: 'hantu',
      name: 'Hantu',
      imageAssetId: '',
      hp: 24,
      hpMax: 24,
      ac: 12,
      attack: '1d20+5',
      damage: '2d6+2',
      revealed: false,
      spot: { x: 0.72, y: 0.64 },
    },
  ];

  const defaultItems = [
    {
      id: 'busur-elf',
      name: 'Busur Panjang Elf',
      shortName: 'Busur Elf',
      latinName: 'ARCUS · SILVANUS',
      category: 'SENJATA JARAK JAUH',
      equippedBy: 'K1',
      rarity: 'langka',
      stars: 3,
      qty: 1,
      icon: 'bow',
      imageAssetId: '',
      lore: 'Dibuat dari kayu pohon kabut. Talinya berdengung pelan saat makhluk gaib berada di dekatnya.',
      stats: {
        damage: '1d8 + DEX',
        damageShort: '1d8',
        damageBar: 80,
        attackBonus: '+5',
        attackDelta: '+2',
        attackBar: 68,
        range: '45 / 180 m',
        rangeShort: '45 m',
        rangeBar: 92,
        properties: 'Ammunition · Two-handed',
      },
      effect: 'Advantage untuk Perception saat mendeteksi makhluk gaib.',
      effectShort: 'Lebih mudah melihat makhluk gaib',
    },
    {
      id: 'anak-panah',
      name: 'Anak Panah Perak',
      shortName: 'Anak Panah',
      latinName: 'SAGITTA · ARGENTUM',
      category: 'AMUNISI',
      equippedBy: 'K1',
      rarity: 'umum',
      stars: 2,
      qty: 20,
      icon: 'arrows',
      imageAssetId: '',
      lore: 'Ujungnya ditempa dengan perak murni agar mampu melukai makhluk bayangan.',
      stats: {
        damage: '+1 Perak',
        damageShort: '+1',
        damageBar: 45,
        attackBonus: '+1',
        attackDelta: '',
        attackBar: 40,
        range: 'Sesuai Busur',
        rangeShort: '45 m',
        rangeBar: 70,
        properties: 'Silvered · Bundle ×20',
      },
      effect: 'Mengabaikan ketahanan fisik monster roh dan makhluk malam.',
      effectShort: 'Efektif melawan makhluk bayangan',
    },
    {
      id: 'ramuan-sembuh',
      name: 'Ramuan Penyembuh',
      shortName: 'Ramuan HP',
      latinName: 'ELIXIR · VITAE',
      category: 'KONSUMSI',
      equippedBy: 'K2',
      rarity: 'jarang',
      stars: 3,
      qty: 2,
      icon: 'potion',
      imageAssetId: '',
      lore: 'Cairan ungu berkilau dari sari bunga bulan. Hangat seketika saat diminum.',
      stats: {
        damage: 'Pulih 2d4+2 HP',
        damageShort: '+2d4+2',
        damageBar: 72,
        attackBonus: 'Instan',
        attackDelta: '',
        attackBar: 88,
        range: 'Diri / Teman',
        rangeShort: 'Sentuh',
        rangeBar: 30,
        properties: 'Bonus Action · Sekali Pakai',
      },
      effect: 'Memulihkan 2d4 + 2 HP dan menghilangkan rasa lelah ringan.',
      effectShort: 'Memulihkan HP dengan cepat',
    },
    {
      id: 'cincin-kabut',
      name: 'Cincin Penjaga Kabut',
      shortName: 'Cincin Kabut',
      latinName: 'ANULUS · NEBULAE',
      category: 'AKSESORI SIHIR',
      equippedBy: 'K2',
      rarity: 'umum',
      stars: 2,
      qty: 1,
      icon: 'ring',
      imageAssetId: '',
      lore: 'Peninggalan tetua Desa Kabut yang memancarkan hawa dingin bila bahaya mendekat.',
      stats: {
        damage: 'AC +1',
        damageShort: '+1 AC',
        damageBar: 55,
        attackBonus: '+1 Save',
        attackDelta: '',
        attackBar: 52,
        range: 'Pasif',
        rangeShort: 'Diri',
        rangeBar: 100,
        properties: 'Attunement · Cincin',
      },
      effect: 'Memberikan +1 Armor Class saat berada di area berkabut atau gelap.',
      effectShort: 'Menambah perlindungan di tempat gelap',
    },
  ];

  const defaultQuests = [
    {
      id: 'q1',
      title: 'Selidiki reruntuhan utara',
      status: 'active',
      progress: seedDemo ? 45 : 0,
      unlocked: Boolean(seedDemo),
    },
    {
      id: 'q2',
      title: 'Temukan kepala desa yang hilang',
      status: 'active',
      progress: 0,
      unlocked: false,
    },
  ];

  const defaultChapters = [
    {
      num: 'I',
      title: 'Desa Kabut',
      summary: 'Kalian menerima tugas dari tetua desa untuk menyelidiki hilangnya kepala desa.',
      active: false,
    },
    {
      num: 'II',
      title: 'Gerbang Reruntuhan',
      summary: 'Party menembus Hutan Kabut dan tiba di gerbang reruntuhan saat senja.',
      active: true,
    },
  ];

  const roomDoc = {
    ownerId,
    memberUids: [ownerId],
    code,
    worldName: worldName || 'Lembah Kabut',
    chapter: seedDemo ? 2 : 1,
    chapterTitle: seedDemo ? 'Gerbang Reruntuhan' : 'Awal Petualangan',
    chapterTime: seedDemo ? 'Senja' : 'Fajar',
    summary: seedDemo
      ? 'Party menembus Hutan Kabut dan tiba di gerbang reruntuhan saat senja.'
      : 'Petualangan baru kalian berdua segera dimulai.',
    chapters: defaultChapters,
    worldMapAssetId: '',
    loreNotes: seedDemo
      ? 'Dunia fantasi klasik bernuansa kabut senja. Kepala Desa Kabut hilang setelah menelusuri Reruntuhan Utara.'
      : '',
    partyLocationId: seedDemo ? 'reruntuhan-utara' : 'desa-kabut',
    partySpotName: seedDemo ? 'Pilar Runtuh' : 'Alun-alun',
    activeTurn: 'K1',
    locations: defaultLocations,
    monsters: defaultMonsters,
    npcs: [],
    items: defaultItems,
    quests: defaultQuests,
    claimedSlots: {},
    activeEncounter: null,
    lastVfx: null,
    geminiConnected: Boolean(process.env.GEMINI_API_KEY),
    rongawiHeroesApplied: true,
    gmTyping: false,
    pendingRollRequest: seedDemo
      ? {
          id: 'req-demo-1',
          player: 'K2',
          check: 'Menghindar',
          notation: '1d20+2',
          dc: 12,
          mode: 'normal',
          prompt: 'Goblin melompat dari balik pilar! Lempar d20 untuk menghindar.',
        }
      : null,
    createdAt: now,
    updatedAt: now,
  };

  const { k1Doc, k2Doc } = buildLembahSenjaCharacters(roomId, ownerId, now);

  const starterMessages = seedDemo
    ? [
        {
          roomId,
          sender: 'GM',
          senderUid: 'gm-system',
          senderName: 'Game Master',
          type: 'chat',
          text: 'Kabut tipis menyelimuti gerbang reruntuhan. Dari balik pilar, terdengar geraman pelan, dan bau besi tua menusuk hidung. Apa yang kalian lakukan?',
          createdAt: baseTime - 40000,
        },
        {
          roomId,
          sender: 'K1',
          senderUid: ownerId,
          senderName: k1Doc.name,
          type: 'chat',
          text: 'Aku mengendap ke balik pilar dan menyiapkan busur.',
          createdAt: baseTime - 30000,
        },
        {
          roomId,
          sender: 'K1',
          senderUid: ownerId,
          senderName: k1Doc.name,
          type: 'roll',
          text: 'Berhasil mengendap tanpa suara.',
          roll: {
            check: 'Stealth',
            notation: '1d20+3',
            dice: [14],
            kept: 14,
            mod: 3,
            total: 17,
            mode: 'normal',
            visibility: 'public',
            outcome: 'Berhasil',
            isCrit: false,
            isFumble: false,
          },
          createdAt: baseTime - 25000,
        },
        {
          roomId,
          sender: 'K2',
          senderUid: ownerId,
          senderName: k2Doc.name,
          type: 'chat',
          text: 'Aku menyalakan cahaya kecil di ujung tongkat.',
          createdAt: baseTime - 15000,
        },
        {
          roomId,
          sender: 'GM',
          senderUid: 'gm-system',
          senderName: 'Game Master',
          type: 'secret_roll',
          text: 'GM melempar dadu secara rahasia…',
          createdAt: baseTime - 8000,
        },
      ]
    : [
        {
          roomId,
          sender: 'GM',
          senderUid: 'gm-system',
          senderName: 'Game Master',
          type: 'chat',
          text: 'Lentera senja bergoyang pelan di gerbang Desa Kabut. Petualangan kalian dimulai di sini — lengkapi karakter dan peta dunia, lalu beri tahu aku: Apa yang kalian lakukan?',
          createdAt: baseTime,
        },
      ];

  return { roomDoc, k1Doc, k2Doc, starterMessages };
}

async function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return res.status(401).json({ error: 'Token autentikasi diperlukan.' });
  }
  try {
    const decoded = await adminAuth.verifyIdToken(match[1]);
    req.user = decoded;
    return next();
  } catch (err) {
    return res.status(401).json({ error: 'Sesi login tidak valid atau kedaluwarsa.' });
  }
}

async function assertRoomMember(roomId, uid) {
  const ref = db.collection('rooms').doc(roomId);
  const snap = await ref.get();
  if (!snap.exists) {
    const err = new Error('Room tidak ditemukan.');
    err.status = 404;
    throw err;
  }
  const data = snap.data();
  if (!Array.isArray(data.memberUids) || !data.memberUids.includes(uid)) {
    const err = new Error('Kamu bukan anggota room ini.');
    err.status = 403;
    throw err;
  }
  return { ref, data };
}

const MEMBER_CACHE_MS = 10 * 60 * 1000;
const knownMembers = new Map();

/**
 * Sama seperti assertRoomMember, tetapi tanpa membaca ulang room (puluhan KB, menghabiskan kuota harian).
 * Pakai bila isi room tidak dibutuhkan, atau dibaca lagi di dalam transaksi.
 */
async function assertMemberCached(roomId, uid) {
  const key = `${roomId}:${uid}`;
  if ((knownMembers.get(key) || 0) < Date.now()) {
    await assertRoomMember(roomId, uid);
    if (knownMembers.size > 500) knownMembers.clear();
    knownMembers.set(key, Date.now() + MEMBER_CACHE_MS);
  }
  return db.collection('rooms').doc(roomId);
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, geminiReady: Boolean(process.env.GEMINI_API_KEY) });
});

app.post('/api/rooms/create', requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    const rawPin = String(req.body?.pin || '').trim();
    const pin = /^\d{4,6}$/.test(rawPin) ? rawPin : '1234';
    const rawCode = String(req.body?.code || '')
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, '')
      .slice(0, 10);
    const code = rawCode.length >= 3 ? rawCode : generateRoomCode();
    const worldName = String(req.body?.worldName || 'Lembah Kabut').trim().slice(0, 80);
    const seedDemo = Boolean(req.body?.seedDemo);
    // 1 pemain = room solo: hanya karakter K1, giliran dan dadu selalu untuk K1
    const solo = Number(req.body?.players) === 1;

    const existing = await db
      .collection('roomSecrets')
      .where('code', '==', code)
      .limit(1)
      .get();
    const finalCode = existing.empty ? code : `${code.slice(0, 4)}${crypto.randomInt(10, 99)}`;

    const roomRef = db.collection('rooms').doc();
    const roomId = roomRef.id;
    const { roomDoc, k1Doc, k2Doc, starterMessages } = buildSeedData(
      roomId,
      uid,
      finalCode,
      worldName,
      seedDemo
    );

    const salt = crypto.randomBytes(16).toString('hex');
    const pinHash = hashPin(pin, salt);

    const batch = db.batch();
    batch.set(roomRef, solo ? { ...roomDoc, solo: true, items: (roomDoc.items || []).filter((it) => it.equippedBy !== 'K2') } : roomDoc);
    batch.set(db.collection('roomSecrets').doc(roomId), {
      roomId,
      code: finalCode,
      pinHash,
      pinSalt: salt,
      ownerId: uid,
      createdAt: roomDoc.createdAt,
    });
    batch.set(roomRef.collection('characters').doc('K1'), k1Doc);
    if (!solo) batch.set(roomRef.collection('characters').doc('K2'), k2Doc);
    for (const msg of starterMessages) {
      batch.set(roomRef.collection('messages').doc(), msg);
    }
    await batch.commit();

    return res.json({ roomId, code: finalCode, slot: 'K1' });
  } catch (err) {
    console.error('create room error:', err);
    return res.status(500).json({ error: 'Gagal membuat room baru.' });
  }
});

const isCoinItem = (it) => /koin|keping/i.test(it.name);
/** Nama lama pahlawan Lembah Senja diganti: Kepala Prajurit → Diduw, Shadow of Rongawi → Ara. */
/**
 * Panggilan lama (didi = K1, ara = K2) hanya berlaku bila tidak ada pahlawan lain yang memang bernama begitu.
 * Demo bersama bisa berisi Ara di K3, atau Nimbus di K1.
 */
function nicknameOf(slot, party) {
  const nick = { K1: 'didi', K2: 'ara' }[slot];
  if (!nick || party.some((c) => c && c.slot !== slot && String(c.name || '').toLowerCase().includes(nick))) return null;
  return new RegExp(`\\b${nick}\\b`);
}
const heroName = (name) => (/pleton sukiharjo/i.test(name || '') ? 'Diduw' : /shadow of rongawi/i.test(name || '') ? 'Ara' : name);

/** Ganti nama lama pahlawan di room yang sudah ada (sekali, dipanggil browser bila masih ada nama lama). */
app.post('/api/rooms/rename-heroes', requireAuth, async (req, res) => {
  try {
    const roomRef = await assertMemberCached(String(req.body?.roomId || '').trim(), req.user.uid);
    const snaps = await Promise.all(['K1', 'K2'].map((s) => roomRef.collection('characters').doc(s).get()));
    const batch = db.batch();
    let n = 0;
    for (const snap of snaps) {
      if (!snap.exists) continue;
      const name = snap.data().name;
      if (heroName(name) !== name) {
        batch.update(snap.ref, { name: heroName(name) });
        n += 1;
      }
    }
    if (n) await batch.commit();
    return res.json({ ok: true, renamed: n });
  } catch (err) {
    return res.status(err.status || 400).json({ error: err.message || 'Gagal mengganti nama.' });
  }
});
const isGearItem = (it) => STARTER_GEAR.includes(it.id) || /SENJATA|ZIRAH|PERISAI|ALAT|AMUNISI/i.test(it.category || '');

/**
 * Demo satu sesi untuk satu pemain (room.solo). Pahlawan selalu di slot K1 supaya bisa mengirim aksi ke GM
 * dari PC maupun HP. Pahlawan bisa karakter lama Lembah Senja, karakter dari room lain milik pemain, atau dibuat baru.
 */
app.post('/api/rooms/create-demo', requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    const campaign = CAMPAIGNS['demo-solo'];
    const hero = req.body?.hero || {};
    const players = campaign.clampPlayers(req.body?.players);
    if (players > 1 && (hero.from !== 'preset' || !HERO_PRESETS[hero.which])) {
      return res.status(400).json({ error: 'Demo bersama memakai pahlawan siap pakai: Diduw, Ara, atau Nimbus.' });
    }
    const rawPin = String(req.body?.pin || '').trim();
    const pin = /^\d{4,6}$/.test(rawPin) ? rawPin : '1234';
    const code = generateRoomCode();
    const existing = await db.collection('roomSecrets').where('code', '==', code).limit(1).get();
    const finalCode = existing.empty ? code : `${code.slice(0, 4)}${crypto.randomInt(10, 99)}`;

    const roomRef = db.collection('rooms').doc();
    const roomId = roomRef.id;
    const now = new Date().toISOString();
    const startAt = Date.now();
    const { roomDoc } = buildSeedData(roomId, uid, finalCode, campaign.WORLD_NAME, false);
    const { k1Doc, k2Doc } = buildLembahSenjaCharacters(roomId, uid, now);
    const toK1 = (items, from) => items.filter((it) => it.equippedBy === from).map((it) => ({ ...it, equippedBy: 'K1' }));

    let char;
    let gear;
    if (hero.from === 'room') {
      const sourceId = String(hero.roomId || '').trim();
      const sourceSlot = hero.slot === 'K2' ? 'K2' : 'K1';
      const { ref: sourceRef, data: source } = await assertRoomMember(sourceId, uid);
      const snap = await sourceRef.collection('characters').doc(sourceSlot).get();
      if (!snap.exists) return res.status(400).json({ error: 'Karakter itu belum ada di room asalnya.' });
      const c = snap.data();
      char = {
        ...c, name: heroName(c.name), slot: 'K1', roomId, ownerId: uid, hp: Number(c.hpMax) || Number(c.hp) || 1, tempHp: 0, status: '',
        inspiration: hasTrait(c, 'penuh-tekad'), skills: restSkills(c.skills, true), xp: Number(c.xp) || 0, updatedAt: now,
      };
      gear = toK1((source.items || []).filter((it) => Number(it.qty) > 0 && (isGearItem(it) || isCoinItem(it)) && !it.unique), sourceSlot);
    } else if (hero.from === 'preset' && HERO_PRESETS[hero.which]) {
      ({ char, items: gear } = HERO_PRESETS[hero.which].build(roomId, uid, now));
    } else if (hero.from === 'preset' && hero.which === 'rogue') {
      char = { ...k2Doc, slot: 'K1', xp: 0 };
      gear = toK1(buildLembahSenjaItems(), 'K2').filter(isGearItem);
    } else {
      char = { ...k1Doc, xp: 0 };
      gear = toK1(buildLembahSenjaItems(), 'K1').filter(isGearItem);
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const secret = { roomId, code: finalCode, pinHash: hashPin(pin, salt), pinSalt: salt, ownerId: uid, createdAt: now };
    // Kunci Gemini boleh disalin dari room lain milik pemain yang sama (tidak pernah dikirim ke browser)
    const keyFrom = String(req.body?.keyFromRoomId || '').trim();
    if (keyFrom) {
      const keySnap = await db.collection('roomSecrets').doc(keyFrom).get();
      const k = keySnap.exists ? keySnap.data() : null;
      if (k && k.ownerId === uid && k.geminiApiKey) Object.assign(secret, { geminiApiKey: k.geminiApiKey, geminiModel: k.geminiModel || '' });
    }

    const batch = db.batch();
    batch.set(roomRef, {
      ...roomDoc,
      ...campaign.buildWorldPatch(players),
      items: [...gear, ...campaign.buildItems()],
      ...(players > 1 ? { demoHeroes: { [hero.which]: 'K1' } } : {}),
      story: newStory(campaign.CAMPAIGN_ID, startAt),
      adventureStartAt: startAt,
      contentVersion: CONTENT_VERSION,
      rongawiHeroesApplied: true,
      geminiConnected: Boolean(secret.geminiApiKey || process.env.GEMINI_API_KEY),
      lastVfx: buildVfxEvent('magic', 'quest', `DEMO · ${campaign.TITLE.toUpperCase()}`),
    });
    batch.set(db.collection('roomSecrets').doc(roomId), secret);
    batch.set(roomRef.collection('characters').doc('K1'), char);
    batch.set(roomRef.collection('messages').doc(), campaign.buildOpeningMessage(roomId, startAt + 10));
    await batch.commit();
    return res.json({ roomId, code: finalCode, slot: 'K1', players, needsHero: hero.from === 'new', geminiCopied: Boolean(secret.geminiApiKey) });
  } catch (err) {
    console.error('create-demo error:', err);
    return res.status(err.status || 500).json({ error: err.message || 'Gagal membuat room demo.' });
  }
});

/** Demo bersama: pemain yang baru masuk memilih pahlawan yang belum dipakai untuk slotnya. */
app.post('/api/rooms/pick-demo-hero', requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    const which = String(req.body?.which || '');
    const roomRef = db.collection('rooms').doc(String(req.body?.roomId || '').trim());
    if (!HERO_PRESETS[which]) return res.status(400).json({ error: 'Pilih Diduw, Ara, atau Nimbus.' });
    const result = await db.runTransaction(async (tx) => {
      const snap = await tx.get(roomRef);
      const room = snap.data();
      if (!room || !(room.memberUids || []).includes(uid)) {
        const e = new Error('Kamu bukan anggota room ini.');
        e.status = 403;
        throw e;
      }
      if (!room.heroPick) throw new CombatError('Room ini tidak memakai pilihan pahlawan.');
      const slots = slotsOf(room);
      const slot = room.ownerId === uid ? 'K1' : slots[room.memberUids.indexOf(uid)];
      if (!slot) throw new CombatError('Room sudah penuh.');
      const charRef = roomRef.collection('characters').doc(slot);
      const charSnap = await tx.get(charRef);
      if (charSnap.exists && charSnap.data()?.name) return { slot, already: true };
      const taken = room.demoHeroes || {};
      if (taken[which]) throw new CombatError(`${HERO_PRESETS[which].title} sudah dipakai pemain lain.`);
      const now = new Date().toISOString();
      const { char, items } = buildPresetFor(which, slot, roomRef.id, uid, now);
      tx.set(charRef, { ...char, ownerId: uid });
      tx.update(roomRef, { items: [...(room.items || []), ...items], demoHeroes: { ...taken, [which]: slot }, updatedAt: now });
      tx.set(roomRef.collection('messages').doc(), {
        roomId: roomRef.id, sender: 'SYSTEM', senderUid: 'combat', senderName: 'Party', type: 'combat', tone: 'item',
        text: `✦ ${char.name} bergabung dalam petualangan.`, createdAt: Date.now(),
      });
      return { slot };
    });
    return res.json({ ok: true, ...result });
  } catch (err) {
    return res.status(err.status || 400).json({ error: err.message || 'Gagal memilih pahlawan.' });
  }
});

app.post('/api/rooms/join', requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    const code = String(req.body?.code || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, '');
    const pin = String(req.body?.pin || '').trim();

    if (!code || !pin) {
      return res.status(400).json({ error: 'Masukkan kode room dan PIN.' });
    }

    const secretSnap = await db
      .collection('roomSecrets')
      .where('code', '==', code)
      .limit(1)
      .get();

    if (secretSnap.empty) {
      return res.status(404).json({ error: 'Kode room tidak ditemukan.' });
    }

    const secret = secretSnap.docs[0].data();
    if (!verifyPin(pin, secret.pinSalt, secret.pinHash)) {
      return res.status(403).json({ error: 'PIN room salah.' });
    }

    const roomRef = db.collection('rooms').doc(secret.roomId);
    const roomSnap = await roomRef.get();
    if (!roomSnap.exists) {
      return res.status(404).json({ error: 'Data room tidak ditemukan.' });
    }

    const room = roomSnap.data();
    const members = Array.isArray(room.memberUids) ? [...room.memberUids] : [];
    const slots = slotsOf(room);
    // Pemain ke-n memakai slot ke-n (pemilik selalu K1)
    let slot = room.ownerId === uid ? 'K1' : slots[Math.max(0, members.indexOf(uid))] || 'K2';

    if (!members.includes(uid)) {
      if (members.length >= slots.length) {
        return res.status(403).json({ error: `Room ini sudah penuh (maksimal ${slots.length} pemain).` });
      }
      slot = slots[members.length] || 'K2';
      members.push(uid);
      await roomRef.update({
        memberUids: members,
        updatedAt: new Date().toISOString(),
      });
      // Demo bersama: pahlawan dipilih setelah masuk, jadi lembar karakter belum dibuat
      if (!room.heroPick) {
        await roomRef.collection('characters').doc(slot).set({ ownerId: uid, updatedAt: new Date().toISOString() }, { merge: true });
      }
    }

    return res.json({ roomId: secret.roomId, code: secret.code, slot });
  } catch (err) {
    console.error('join room error:', err);
    return res.status(500).json({ error: 'Gagal masuk ke room.' });
  }
});

function sanitizeLocations(raw) {
  if (!Array.isArray(raw)) return null;
  return raw.slice(0, 40).map((loc, idx) => {
    const id = String(loc?.id || `loc-${idx}`).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 60) || `loc-${idx}`;
    const name = String(loc?.name || 'Lokasi').trim().slice(0, 60);
    const type = ['desa', 'tempat', 'dungeon'].includes(loc?.type) ? loc.type : 'tempat';
    const px = Number.isFinite(Number(loc?.pin?.x)) ? Math.min(0.95, Math.max(0.05, Number(loc.pin.x))) : 0.5;
    const py = Number.isFinite(Number(loc?.pin?.y)) ? Math.min(0.95, Math.max(0.05, Number(loc.pin.y))) : 0.5;
    const localMapAssetId = String(loc?.localMapAssetId || '').slice(0, 120);
    const spots = Array.isArray(loc?.spots)
      ? loc.spots.slice(0, 20).map((sp) => ({
          name: String(sp?.name || 'Titik').trim().slice(0, 48),
          x: Number.isFinite(Number(sp?.x)) ? Math.min(0.95, Math.max(0.05, Number(sp.x))) : 0.5,
          y: Number.isFinite(Number(sp?.y)) ? Math.min(0.95, Math.max(0.05, Number(sp.y))) : 0.5,
        }))
      : [];
    return { id, name, type, pin: { x: px, y: py }, localMapAssetId, spots };
  });
}

const PEACEFUL = ['damai', 'kawan', 'kabur', 'lumpuh'];

function sanitizeMonsters(raw) {
  if (!Array.isArray(raw)) return null;
  return raw.slice(0, 50).map((m, idx) => {
    const hpMax = Math.max(1, Math.min(500, Math.round(Number(m?.hpMax) || 12)));
    const hp = Math.max(0, Math.min(hpMax, Math.round(Number(m?.hp ?? hpMax))));
    const locationId = m?.locationId
      ? String(m.locationId).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 60)
      : '';
    return {
      id: String(m?.id || `m-${idx}`).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 60) || `m-${idx}`,
      name: String(m?.name || 'Monster').trim().slice(0, 48),
      ...(locationId ? { locationId } : {}),
      imageAssetId: String(m?.imageAssetId || '').slice(0, 120),
      hp,
      hpMax,
      ac: Math.max(1, Math.min(35, Math.round(Number(m?.ac) || 13))),
      attack: String(m?.attack || '1d20+4').slice(0, 20),
      damage: String(m?.damage || '1d6+2').slice(0, 20),
      ...(m?.initMod !== undefined && m?.initMod !== null && Number.isFinite(Number(m.initMod))
        ? { initMod: Math.max(-5, Math.min(10, Math.round(Number(m.initMod)))) }
        : {}),
      ...(PEACEFUL.includes(m?.attitude) ? { attitude: m.attitude } : {}),
      revealed: Boolean(m?.revealed),
      spot: {
        x: Number.isFinite(Number(m?.spot?.x)) ? Math.min(0.95, Math.max(0.05, Number(m.spot.x))) : 0.56,
        y: Number.isFinite(Number(m?.spot?.y)) ? Math.min(0.95, Math.max(0.05, Number(m.spot.y))) : 0.44,
      },
    };
  });
}

function sanitizeNpcs(raw) {
  if (!Array.isArray(raw)) return null;
  return raw.slice(0, 60).map((n, idx) => {
    const locationId = n?.locationId
      ? String(n.locationId).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 60)
      : '';
    return {
      id: String(n?.id || `npc-${idx}`).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 60) || `npc-${idx}`,
      name: String(n?.name || 'Tokoh').trim().slice(0, 48),
      role: String(n?.role || 'Warga').trim().slice(0, 60),
      ...(locationId ? { locationId } : {}),
      imageAssetId: String(n?.imageAssetId || '').slice(0, 120),
      notes: String(n?.notes || '').trim().slice(0, 400),
    };
  });
}

function sanitizeSkills(raw) {
  if (!Array.isArray(raw)) return [];
  const validAccents = ['gold', 'purple', 'crimson', 'blue'];
  return raw.slice(0, 20).map((sk, idx) => {
    const usesMax = Math.max(-1, Math.min(20, Math.round(Number(sk?.usesMax ?? -1))));
    const uses =
      usesMax < 0
        ? -1
        : Math.max(0, Math.min(usesMax, Math.round(Number(sk?.uses ?? usesMax))));
    return {
      id: String(sk?.id || `sk-${idx}`).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 60) || `sk-${idx}`,
      name: String(sk?.name || 'Skill').trim().slice(0, 48),
      category: String(sk?.category || 'SKILL').trim().slice(0, 40),
      info: String(sk?.info || '').trim().slice(0, 120),
      description: String(sk?.description || '').trim().slice(0, 300),
      icon: String(sk?.icon || '✦').slice(0, 4),
      damage: String(sk?.damage || '1d8').slice(0, 24),
      range: String(sk?.range || '18 m').slice(0, 24),
      uses,
      usesMax,
      accent: validAccents.includes(sk?.accent) ? sk.accent : 'gold',
      ...(DAMAGE_TYPES[sk?.dtype] ? { dtype: sk.dtype } : {}),
    };
  });
}

/** Bagian lembar karakter yang dihitung aturan resmi: keahlian, dadu bertahan, ketahanan, ciri, HP sementara. */
function sanitizeSheet(c, existing) {
  const pick = (key, allowed) => {
    const list = Array.isArray(c[key]) ? c[key] : existing[key];
    return Array.isArray(list) ? [...new Set(list.map(String))].filter(allowed) : null;
  };
  const isSkill = (id) => Boolean(skillById(id));
  const traits = Array.isArray(c.traits) ? c.traits : existing.traits;
  const fields = {
    skillProfs: pick('skillProfs', isSkill),
    expertise: pick('expertise', isSkill),
    saveProfs: pick('saveProfs', (id) => ['str', 'dex', 'con', 'int', 'wis', 'cha'].includes(id)),
    resist: pick('resist', (id) => Boolean(DAMAGE_TYPES[id])),
    traits: Array.isArray(traits)
      ? traits.slice(0, 12).map((t) => ({
          id: String(t?.id || '').replace(/[^a-z0-9-]/gi, '').slice(0, 40),
          name: String(t?.name || '').slice(0, 48),
          desc: String(t?.desc || '').slice(0, 200),
        }))
      : null,
  };
  return {
    ...Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== null)),
    tempHp: Math.max(0, Math.min(99, Math.round(Number(c.tempHp ?? existing.tempHp) || 0))),
    inspiration: Boolean(c.inspiration ?? existing.inspiration),
  };
}

app.post('/api/rooms/claim-slot', requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    const roomId = String(req.body?.roomId || '').trim();
    const slot = (ALL_SLOTS.includes(req.body?.slot) ? req.body.slot : null);
    const deviceId = String(req.body?.deviceId || '').trim().slice(0, 120);
    const displayName = String(req.user.name || req.user.email || 'Pemain').slice(0, 80);

    if (!slot || !deviceId) {
      return res.status(400).json({ error: 'Slot karakter atau identitas perangkat tidak valid.' });
    }

    const { ref: roomRef } = await assertRoomMember(roomId, uid);
    const now = new Date().toISOString();

    const claimedSlots = await db.runTransaction(async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists) {
        const e = new Error('Room tidak ditemukan.');
        e.status = 404;
        throw e;
      }
      const data = snap.data();
      const claims = { ...(data.claimedSlots || {}) };
      const existing = claims[slot];

      if (existing && (existing.uid !== uid || existing.deviceId !== deviceId)) {
        const e = new Error(
          `Karakter ${slot} sedang dimainkan oleh ${existing.displayName || 'perangkat lain'}. Pilih karakter yang tersedia.`
        );
        e.status = 409;
        throw e;
      }

      if (!slotsOf(data).includes(slot)) {
        const e = new Error(`Room ini tidak memakai slot ${slot}.`);
        e.status = 400;
        throw e;
      }
      // Demo bersama: slot baru bisa dipakai setelah pahlawannya dipilih, dan hanya oleh pemainnya
      if (data.heroPick) {
        const own = data.ownerId === uid ? 'K1' : slotsOf(data)[(data.memberUids || []).indexOf(uid)];
        if (data.ownerId !== uid && slot !== own) {
          const e = new Error('Itu pahlawan pemain lain. Pilih slotmu sendiri.');
          e.status = 403;
          throw e;
        }
        const charSnap = await tx.get(roomRef.collection('characters').doc(slot));
        if (!charSnap.exists || !charSnap.data()?.name) {
          const e = new Error('Pilih pahlawanmu dulu.');
          e.status = 409;
          throw e;
        }
      }

      // Release any other slot previously held by this exact (uid, deviceId)
      for (const other of ALL_SLOTS) {
        if (other !== slot && claims[other] && claims[other].uid === uid && claims[other].deviceId === deviceId) claims[other] = null;
      }

      claims[slot] = {
        uid,
        deviceId,
        displayName,
        claimedAt: now,
      };

      tx.update(roomRef, {
        claimedSlots: claims,
        updatedAt: now,
      });
      tx.set(
        roomRef.collection('characters').doc(slot),
        { ownerId: uid, updatedAt: now },
        { merge: true }
      );
      return claims;
    });

    return res.json({ ok: true, slot, claimedSlots });
  } catch (err) {
    console.error('claim-slot error:', err);
    return res.status(err.status || 500).json({ error: err.message || 'Gagal memilih karakter.' });
  }
});

app.post('/api/rooms/release-slot', requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    const roomId = String(req.body?.roomId || '').trim();
    const slotParam = ALL_SLOTS.includes(req.body?.slot) ? req.body.slot : null;
    const deviceId = String(req.body?.deviceId || '').trim().slice(0, 120);
    const force = Boolean(req.body?.force);

    const { ref: roomRef } = await assertRoomMember(roomId, uid);
    const now = new Date().toISOString();

    const claimedSlots = await db.runTransaction(async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists) return {};
      const data = snap.data();
      const claims = { ...(data.claimedSlots || {}) };
      const isOwner = data.ownerId === uid;

      for (const sl of ALL_SLOTS) {
        if (slotParam && sl !== slotParam) continue;
        const c = claims[sl];
        if (!c) continue;
        if ((force && isOwner) || (c.uid === uid && (!deviceId || c.deviceId === deviceId))) {
          claims[sl] = null;
        }
      }

      tx.update(roomRef, { claimedSlots: claims, updatedAt: now });
      return claims;
    });

    return res.json({ ok: true, claimedSlots });
  } catch (err) {
    console.error('release-slot error:', err);
    return res.status(err.status || 500).json({ error: err.message || 'Gagal melepas karakter.' });
  }
});

const VOICE_MAX_CHARS = 900_000; // di bawah batas 1 MB per dokumen Firestore
const VOICE_MAX_MS = 90_000;

/** Simpan rekaman asli supaya pasangan bisa memutarnya; hanya lewat server, tidak dibaca langsung dari Firestore. */
async function storeVoiceNote(roomRef, slot, uid, raw) {
  const dataUrl = String(raw?.dataUrl || '');
  if (!/^data:audio\/[a-z0-9.+-]+(;codecs=[a-z0-9.,"-]+)?;base64,[A-Za-z0-9+/=]+$/i.test(dataUrl) || dataUrl.length > VOICE_MAX_CHARS) return null;
  const durationMs = Math.max(0, Math.min(VOICE_MAX_MS, Math.round(Number(raw?.durationMs) || 0)));
  const doc = await roomRef.collection('voiceNotes').add({ slot, uid, dataUrl, durationMs, createdAt: Date.now() });
  return { id: doc.id, durationMs };
}

app.post('/api/voice/transcribe', requireAuth, async (req, res) => {
  try {
    const roomId = String(req.body?.roomId || '').trim();
    const { ref: roomRef } = await assertRoomMember(roomId, req.user.uid);
    const wav = String(req.body?.wav || '').match(/^data:audio\/wav;base64,([A-Za-z0-9+/=]+)$/);
    if (!wav) return res.status(400).json({ error: 'Rekaman tidak terbaca. Coba rekam ulang.' });

    const { apiKey, preferredModel } = await getGeminiConfigForRoom(roomId);
    if (!apiKey) {
      return res.status(409).json({ error: 'Voice note butuh Gemini. Hubungkan Gemini API Key dulu di PC.' });
    }
    const chars = (await roomRef.collection('characters').get()).docs.map((d) => d.data());
    const words = chars.flatMap((c) => [c.name, ...(c.skills || []).map((sk) => sk.name)]).filter(Boolean).join(', ');
    const out = await generateGeminiText(apiKey, {
      prompt: `Tulis ulang ucapan di rekaman ini apa adanya dalam Bahasa Indonesia, dengan tanda baca seperlunya. Balas HANYA teks ucapannya, tanpa komentar atau tanda kutip. Bila tidak ada ucapan yang jelas, balas persis: KOSONG. Istilah yang mungkin muncul: Didi, Ara, ${words}.`,
      audio: { mimeType: 'audio/wav', data: wav[1] },
      maxOutputTokens: 800,
      temperature: 0,
      preferredModel,
    });
    const text = out.text.trim().replace(/^["“]|["”]$/g, '').slice(0, 1500);
    if (!text || /^kosong\.?$/i.test(text)) {
      return res.status(422).json({ error: 'Suaranya belum terdengar jelas. Coba rekam ulang lebih dekat ke mikrofon.' });
    }
    return res.json({ text });
  } catch (err) {
    console.error('voice/transcribe error:', err?.message);
    return res.status(err.status || 500).json({ error: err.status === 403 ? err.message : 'Suara gagal diubah jadi teks. Coba lagi atau ketik manual.' });
  }
});

app.post('/api/voice/get', requireAuth, async (req, res) => {
  try {
    const roomRef = await assertMemberCached(String(req.body?.roomId || '').trim(), req.user.uid);
    const snap = await roomRef.collection('voiceNotes').doc(String(req.body?.voiceId || '-')).get();
    if (!snap.exists) return res.status(404).json({ error: 'Voice note tidak ditemukan.' });
    return res.json({ dataUrl: snap.data().dataUrl });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || 'Voice note gagal dimuat.' });
  }
});

app.post('/api/messages/send', requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    const roomId = String(req.body?.roomId || '').trim();
    const slot = parseSlot(req.body?.slot);
    const deviceId = String(req.body?.deviceId || '').trim().slice(0, 120);
    const text = String(req.body?.text || '').trim().slice(0, 3000);
    const skillName = req.body?.skillName ? String(req.body.skillName).trim().slice(0, 60) : '';

    if (!text) {
      return res.status(400).json({ error: 'Pesan tidak boleh kosong.' });
    }

    const { ref: roomRef, data: room } = await assertRoomMember(roomId, uid);
    const claim = room.claimedSlots?.[slot];
    if (claim && (claim.uid !== uid || (deviceId && claim.deviceId !== deviceId))) {
      return res.status(403).json({
        error: `Karakter ${slot} sedang dipakai oleh perangkat/akun lain.`,
      });
    }
    const dueRoll = requestFor(room, slot);
    if (dueRoll) {
      return res.status(409).json({ error: `Lempar dadu ${dueRoll.check} dulu sebelum lanjut.` });
    }

    const charSnap = await roomRef.collection('characters').doc(slot).get();
    const charData = charSnap.exists ? charSnap.data() : { name: slot === 'K1' ? 'Karakter 1' : 'Karakter 2' };

    const voice = await storeVoiceNote(roomRef, slot, uid, req.body?.voice);
    // Ngobrol dengan pasangan, atau obrolan di tengah pertarungan: tidak masuk antrean GM
    const ooc = req.body?.ooc === true || Boolean(room.combat);
    const msgPayload = {
      roomId,
      sender: slot,
      senderUid: uid,
      senderName: charData.name || slot,
      type: 'chat',
      text,
      ...(voice ? { voice } : {}),
      ...(skillName ? { skillName } : {}),
      ...(ooc ? { ooc } : {}),
      sentToGm: ooc,
      createdAt: Date.now(),
    };

    const docRef = await roomRef.collection('messages').add(msgPayload);
    return res.json({ ok: true, messageId: docRef.id });
  } catch (err) {
    console.error('messages/send error:', err);
    return res.status(err.status || 500).json({ error: err.message || 'Gagal mengirim pesan.' });
  }
});

function canDeviceControlGm(room, uid, deviceId, slot) {
  // Demo bersama: tiap pemain boleh mengirim antrean ke GM dari slotnya sendiri
  if (room?.anyoneSends && ALL_SLOTS.includes(slot)) {
    const own = room?.claimedSlots?.[slot] || null;
    if (own) return own.uid === uid && (!deviceId || !own.deviceId || own.deviceId === deviceId);
    return (room.memberUids || []).includes(uid) || room.ownerId === uid;
  }
  const k1Claim = room?.claimedSlots?.K1 || null;
  const k1HeldByThisDevice = Boolean(
    k1Claim && k1Claim.uid === uid && (!deviceId || !k1Claim.deviceId || k1Claim.deviceId === deviceId)
  );
  const k1HeldByOtherDevice = Boolean(k1Claim && !k1HeldByThisDevice);

  if (slot === 'K1') {
    return k1HeldByThisDevice || (!k1Claim && room?.ownerId === uid);
  }
  // If playing K2 (or unspecified slot), only Admin may control GM when K1 is not already active on another device
  return room?.ownerId === uid && !k1HeldByOtherDevice;
}

const TYPING_KINDS = ['ngobrol', 'aksi', 'suara'];

/**
 * Tanda "sedang mengetik". Disimpan di assets/typing, bukan di dokumen room, supaya tidak
 * berebut dengan transaksi pertarungan; anggota room sudah boleh membaca koleksi itu.
 */
/** Pindah titik party lewat server (room demo bisa berisi 3 anggota, di luar batas aturan Firestore klien). */
app.post('/api/rooms/move-party', requireAuth, async (req, res) => {
  try {
    const roomRef = await assertMemberCached(String(req.body?.roomId || '').trim(), req.user.uid);
    const locationId = String(req.body?.locationId || '').trim().slice(0, 80);
    const spotName = String(req.body?.spotName || '').trim().slice(0, 80);
    if (!locationId) return res.status(400).json({ error: 'Lokasi tidak valid.' });
    await roomRef.update({ partyLocationId: locationId, partySpotName: spotName, updatedAt: new Date().toISOString() });
    return res.json({ ok: true });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || 'Gagal memindahkan party.' });
  }
});

app.post('/api/rooms/typing', requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    const slot = parseSlot(req.body?.slot);
    const kind = TYPING_KINDS.includes(req.body?.kind) ? req.body.kind : '';
    const roomRef = await assertMemberCached(String(req.body?.roomId || '').trim(), uid);
    await roomRef.collection('assets').doc('typing').set({ [slot]: { kind, at: Date.now() } }, { merge: true });
    return res.json({ ok: true });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || 'Gagal mengirim tanda mengetik.' });
  }
});

app.post('/api/messages/mark-ooc', requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    const roomId = String(req.body?.roomId || '').trim();
    const deviceId = String(req.body?.deviceId || '').trim().slice(0, 80);
    const slot = (ALL_SLOTS.includes(req.body?.slot) ? req.body.slot : '');
    const messageIds = Array.isArray(req.body?.messageIds)
      ? req.body.messageIds.map((id) => String(id || '').trim()).filter(Boolean).slice(0, 30)
      : [];

    const { ref: roomRef, data: room } = await assertRoomMember(roomId, uid);
    if (!canDeviceControlGm(room, uid, deviceId, slot)) {
      return res.status(403).json({ error: 'Hanya Admin atau K1 yang dapat mengatur antrean chat GM.' });
    }
    if (messageIds.length === 0) return res.json({ ok: true });

    const batch = db.batch();
    for (const id of messageIds) {
      batch.update(roomRef.collection('messages').doc(id), { sentToGm: true, ooc: true });
    }
    await batch.commit();
    return res.json({ ok: true });
  } catch (err) {
    console.error('messages/mark-ooc error:', err);
    return res.status(err.status || 500).json({ error: err.message || 'Gagal memperbarui status chat.' });
  }
});

app.post('/api/rooms/encounter', requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    const roomId = String(req.body?.roomId || '').trim();
    const { ref: roomRef, data: room } = await assertRoomMember(roomId, uid);
    const isK1Claimer = room.claimedSlots?.K1?.uid === uid;
    if (room.ownerId !== uid && !isK1Claimer) {
      return res.status(403).json({ error: 'Hanya K1 / Room Master yang dapat mengatur panggung interaksi & VFX.' });
    }

    const patch = { updatedAt: new Date().toISOString() };
    const validVfx = ['stagger', 'stunned', 'slash', 'magic', 'heal', 'talk', 'alert'];

    // Memilih monster yang masih hidup langsung memulai pertarungan
    if (req.body?.kind === 'monster' && !room.combat) {
      const monster = (room.monsters || []).find((m) => m.id === String(req.body.targetId));
      if (monster && monster.hp > 0) {
        await withCombatState(roomRef, (state) => {
          if (state.room.combat) throw new CombatError('Pertarungan sudah berjalan.');
          if (isGmBusy(state.room)) throw new CombatError('GM sedang menulis. Tunggu sebentar…');
          startCombat(state, [{ monster, count: 1 }], { shieldedIds: shieldedMonsterIds(state.room) });
          state.room.lastVfx = buildVfxEvent('alert', 'alert', 'PERTARUNGAN!');
        });
        return res.json({ ok: true, combat: true });
      }
    }
    if (room.combat && req.body?.kind) {
      return res.status(409).json({ error: 'Selesaikan pertarungan dulu sebelum mengganti panggung.' });
    }

    if (req.body?.clearEncounter) {
      patch.activeEncounter = null;
      if (room.combat) {
        patch.combat = null;
        patch.pendingRollRequest = null;
      }
    } else if (req.body?.kind && req.body?.targetId) {
      const kind = req.body.kind === 'monster' ? 'monster' : 'npc';
      const targetId = String(req.body.targetId);
      if (kind === 'monster') {
        const monsters = [...(room.monsters || [])];
        const idx = monsters.findIndex((m) => m.id === targetId);
        if (idx >= 0) {
          const m = monsters[idx];
          if (!m.revealed) {
            monsters[idx] = { ...m, revealed: true };
            patch.monsters = monsters;
          }
          patch.activeEncounter = {
            kind: 'monster',
            id: m.id,
            name: m.name,
            subtitle: `AC ${m.ac} · Serang ${m.attack} (${m.damage})`,
            imageAssetId: m.imageAssetId || '',
            statusEffect: req.body?.statusEffect || 'normal',
          };
        }
      } else {
        const npc = (room.npcs || []).find((n) => n.id === targetId);
        if (npc) {
          patch.activeEncounter = {
            kind: 'npc',
            id: npc.id,
            name: npc.name,
            subtitle: npc.role || 'Tokoh NPC',
            imageAssetId: npc.imageAssetId || '',
            statusEffect: req.body?.statusEffect || 'normal',
          };
        }
      }
    }

    if (req.body?.vfx && validVfx.includes(req.body.vfx)) {
      const vfxType = req.body.vfx;
      const labelMap = {
        stagger: 'TERHUYUNG · STAGGER!',
        stunned: 'TERPAKU · STUNNED!',
        slash: 'SERANGAN TELAK!',
        magic: 'ENERGI SIHIR & BUFF!',
        heal: 'PEMULIHAN CAHAYA!',
        talk: 'INTERAKSI TOKOH',
        alert: 'BAHAYA MENGINTAI!',
      };
      patch.lastVfx = {
        id: `vfx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: vfxType,
        sfx: String(req.body?.sfx || vfxType),
        label: String(req.body?.label || labelMap[vfxType] || '').slice(0, 60),
        createdAt: Date.now(),
      };
      const baseEnc = patch.activeEncounter !== undefined ? patch.activeEncounter : room.activeEncounter;
      if (baseEnc && (vfxType === 'stagger' || vfxType === 'stunned' || vfxType === 'magic')) {
        patch.activeEncounter = {
          ...baseEnc,
          statusEffect: vfxType === 'magic' ? 'buffed' : vfxType,
        };
      }
    }

    await roomRef.update(patch);
    return res.json({ ok: true });
  } catch (err) {
    console.error('rooms/encounter error:', err);
    return res.status(err.status || 500).json({ error: err.message || 'Gagal memperbarui interaksi.' });
  }
});

async function getGeminiConfigForRoom(roomId) {
  if (roomId) {
    try {
      const secretSnap = await db.collection('roomSecrets').doc(roomId).get();
      if (secretSnap.exists) {
        const d = secretSnap.data() || {};
        const k = String(d.geminiApiKey || '').trim();
        const model = String(d.geminiModel || '').trim();
        if (k) return { apiKey: k, preferredModel: model };
      }
    } catch (err) {
      console.warn('read roomSecrets gemini key failed:', err?.message);
    }
  }
  return { apiKey: String(process.env.GEMINI_API_KEY || '').trim(), preferredModel: '' };
}

async function getGeminiApiKeyForRoom(roomId) {
  const cfg = await getGeminiConfigForRoom(roomId);
  return cfg.apiKey;
}

const geminiModelsCache = new Map();

function scoreGeminiModelName(name) {
  const n = name.toLowerCase();
  if (/tts|audio|image|embedding|aqa|robotics|computer-use|live|veo|imagen|gemma|learnlm|banana|thinking|pro/.test(n)) {
    return -1;
  }
  if (!n.includes('gemini') || !n.includes('flash')) return -1;
  if (/gemini-1\.|gemini-2\.0/.test(n)) return -1; // retired/legacy models
  // Prioritize fast, stable low-latency Flash models over congested experimental models
  if (n === 'gemini-2.5-flash') return 300;
  if (n === 'gemini-2.5-flash-lite') return 280;
  if (n === 'gemini-flash-latest') return 260;
  if (n === 'gemini-flash-lite-latest') return 250;
  let score = 180;
  if (n.includes('lite')) score += 10;
  if (n.includes('preview') || n.includes('exp')) score -= 15;
  return score;
}

async function discoverGeminiFlashModels(apiKey) {
  const cacheKey = apiKey.slice(0, 12);
  const cached = geminiModelsCache.get(cacheKey);
  if (cached && Date.now() - cached.at < 10 * 60 * 1000) {
    return cached.models;
  }
  try {
    const resp = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models?pageSize=100',
      {
        method: 'GET',
        headers: { 'x-goog-api-key': apiKey },
        signal: AbortSignal.timeout(6000),
      }
    );
    if (!resp.ok) return [];
    const data = await resp.json();
    const list = Array.isArray(data?.models) ? data.models : [];
    const ranked = list
      .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
      .map((m) => String(m.name || '').replace(/^models\//, ''))
      .map((name) => ({ name, score: scoreGeminiModelName(name) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.name);
    if (ranked.length > 0) {
      geminiModelsCache.set(cacheKey, { at: Date.now(), models: ranked });
    }
    return ranked;
  } catch (err) {
    console.warn('discoverGeminiFlashModels failed:', err?.message);
    return [];
  }
}

/** Token berpikir GM per balasan (Gemini 2.5). Cukup untuk membaca aksi pemain dengan benar tanpa terlalu lambat. */
const GM_THINKING_BUDGET = 1024;

/**
 * Urutan model untuk GM: Flash penuh lebih dulu (Gemini 3 bila tersedia untuk key ini), versi lite paling akhir.
 * Model lite tidak pernah dijadikan pilihan utama walau pernah dipakai sebagai cadangan.
 */
async function gmModelOrder(apiKey) {
  const discovered = await discoverGeminiFlashModels(apiKey);
  const g3 = discovered.filter((m) => /^gemini-3/i.test(m) && !/lite/i.test(m)).slice(0, 1);
  const full = ['gemini-2.5-flash', 'gemini-flash-latest'];
  const lite = ['gemini-2.5-flash-lite', 'gemini-flash-lite-latest'];
  return [...new Set([...g3, ...full, ...lite])];
}

const FAST_STABLE_FLASH_MODELS = [
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-flash-latest',
];

async function invokeSingleGeminiModel(
  apiKey,
  model,
  { systemInstruction, prompt, audio, maxOutputTokens, temperature, thinkingMode = 'off', timeoutMs = 12000 }
) {
  const generationConfig = {
    temperature,
    maxOutputTokens: Math.max(400, Number(maxOutputTokens) || 720),
  };
  if (thinkingMode === 'off') {
    if (/^gemini-3/i.test(model)) {
      generationConfig.thinkingConfig = { thinkingLevel: 'MINIMAL' };
    } else if (/^gemini-2\.5-/i.test(model) || /flash-latest/i.test(model)) {
      generationConfig.thinkingConfig = { thinkingBudget: 0 };
    }
  } else if (thinkingMode === 'budget0') {
    generationConfig.thinkingConfig = { thinkingBudget: 0 };
  } else if (thinkingMode === 'think') {
    // GM berpikir sebentar sebelum menjawab; token berpikir ikut dihitung di maxOutputTokens
    if (/^gemini-3/i.test(model)) generationConfig.thinkingConfig = { thinkingLevel: 'LOW' };
    else generationConfig.thinkingConfig = { thinkingBudget: GM_THINKING_BUDGET };
    generationConfig.maxOutputTokens += GM_THINKING_BUDGET;
  }

  const startedAt = Date.now();
  let response;
  try {
    response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          ...(systemInstruction ? { system_instruction: { parts: [{ text: systemInstruction }] } } : {}),
          contents: [
            {
              role: 'user',
              parts: [{ text: prompt }, ...(audio ? [{ inline_data: { mime_type: audio.mimeType, data: audio.data } }] : [])],
            },
          ],
          generationConfig,
        }),
        signal: AbortSignal.timeout(timeoutMs),
      }
    );
  } catch (fetchErr) {
    const isTimeout = fetchErr?.name === 'TimeoutError' || fetchErr?.name === 'AbortError';
    return {
      ok: false,
      status: isTimeout ? 504 : 502,
      error: isTimeout ? `Timeout (${Math.round((Date.now() - startedAt) / 1000)}s)` : fetchErr?.message || 'Koneksi gagal',
    };
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const msg = payload?.error?.message || `HTTP ${response.status}`;
    return { ok: false, status: response.status, error: msg };
  }

  const candidate = payload?.candidates?.[0];
  const parts = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];
  // STRICT: Never leak internal thinking/thought scratchpad parts into player chat!
  const visibleText = parts
    .filter((p) => typeof p?.text === 'string' && !p.thought)
    .map((p) => p.text)
    .join('')
    .trim();

  if (!visibleText) {
    const finishReason = candidate?.finishReason || 'EMPTY';
    return { ok: false, status: 200, error: `Balasan kosong (${finishReason})` };
  }
  const elapsedMs = Date.now() - startedAt;
  console.log(`Gemini replied [${model}] in ${elapsedMs}ms (${candidate?.finishReason || 'STOP'})`);
  return { ok: true, text: visibleText, model, elapsedMs };
}

async function generateGeminiText(
  apiKey,
  { systemInstruction, prompt, audio, maxOutputTokens = 720, temperature = 0.82, preferredModel = '', think = false }
) {
  // 1. Try fast, stable Flash models FIRST with zero model-listing overhead
  const primarySet = new Set();
  if (think) {
    // Balasan GM: model penuh + berpikir, lite hanya cadangan terakhir
    (await gmModelOrder(apiKey)).forEach((m) => primarySet.add(m));
  } else {
    const isPreferredFast =
      preferredModel &&
      (/^(gemini-2\.5-flash|gemini-2\.5-flash-lite|gemini-flash-latest|gemini-flash-lite-latest)$/i.test(preferredModel));
    if (isPreferredFast) primarySet.add(preferredModel);
    FAST_STABLE_FLASH_MODELS.forEach((m) => primarySet.add(m));
  }

  const tryModels = async (modelList) => {
    let lastError = 'Gemini tidak merespons.';
    let authFatal = false;
    for (const model of modelList) {
      let attempt = await invokeSingleGeminiModel(apiKey, model, {
        systemInstruction,
        prompt,
        audio,
        maxOutputTokens,
        temperature,
        thinkingMode: think ? 'think' : 'off',
        timeoutMs: think ? 30000 : 12000,
      });
      // Berpikir terlalu lama atau ditolak: ulangi model yang sama tanpa berpikir
      if (think && !attempt.ok && (attempt.status === 504 || (attempt.status === 400 && /thinking|unknown name/i.test(attempt.error)))) {
        attempt = await invokeSingleGeminiModel(apiKey, model, {
          systemInstruction, prompt, audio, maxOutputTokens, temperature, thinkingMode: 'off', timeoutMs: 15000,
        });
      }

      // If model rejects thinkingLevel, try thinkingBudget: 0 or default without thinkingConfig
      if (!attempt.ok && attempt.status === 400 && /thinking|unknown name/i.test(attempt.error)) {
        attempt = await invokeSingleGeminiModel(apiKey, model, {
          systemInstruction,
          prompt,
          audio,
          maxOutputTokens,
          temperature,
          thinkingMode: /^gemini-3/i.test(model) ? 'budget0' : 'none',
          timeoutMs: 12000,
        });
        if (!attempt.ok && attempt.status === 400 && /thinking|unknown name/i.test(attempt.error)) {
          attempt = await invokeSingleGeminiModel(apiKey, model, {
            systemInstruction,
            prompt,
            audio,
            maxOutputTokens,
            temperature,
            thinkingMode: 'none',
            timeoutMs: 12000,
          });
        }
      }

      if (attempt.ok) {
        return { ok: true, text: attempt.text, model: attempt.model };
      }

      lastError = attempt.error;
      console.warn(`Gemini attempt failed [${model}] (${attempt.status}): ${attempt.error}`);

      if (
        attempt.status === 401 ||
        attempt.status === 403 ||
        /api[_\s-]?key.*invalid|api_key_invalid|permission denied/i.test(attempt.error)
      ) {
        authFatal = true;
        break;
      }
    }
    return { ok: false, lastError, authFatal };
  };

  const fastResult = await tryModels(Array.from(primarySet));
  if (fastResult.ok) {
    return { text: fastResult.text, model: fastResult.model };
  }
  if (fastResult.authFatal) {
    const err = new Error(fastResult.lastError);
    err.status = 401;
    throw err;
  }

  // 2. Fallback: dynamically discover available Flash models for this key if primary stable models failed
  const discovered = await discoverGeminiFlashModels(apiKey);
  const extraModels = discovered.filter((m) => !primarySet.has(m)).slice(0, 3);
  if (extraModels.length > 0) {
    const fallbackResult = await tryModels(extraModels);
    if (fallbackResult.ok) {
      return { text: fallbackResult.text, model: fallbackResult.model };
    }
    const err = new Error(fallbackResult.lastError);
    err.status = 502;
    throw err;
  }

  const err = new Error(fastResult.lastError);
  err.status = 502;
  throw err;
}

app.post('/api/rooms/set-gemini-key', requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    const roomId = String(req.body?.roomId || '').trim();
    const apiKey = String(req.body?.apiKey || '').trim();
    const { ref: roomRef, data: room } = await assertRoomMember(roomId, uid);
    if (room.ownerId !== uid) {
      return res.status(403).json({ error: 'Hanya pemilik room yang dapat mengatur kunci API Gemini.' });
    }

    const secretRef = db.collection('roomSecrets').doc(roomId);
    const now = new Date().toISOString();

    if (!apiKey) {
      await secretRef.set({ geminiApiKey: '', geminiModel: '' }, { merge: true });
      await roomRef.update({
        geminiConnected: Boolean(process.env.GEMINI_API_KEY),
        updatedAt: now,
      });
      return res.json({ ok: true, connected: Boolean(process.env.GEMINI_API_KEY) });
    }

    // Clear stale cache for this key before verifying
    geminiModelsCache.delete(apiKey.slice(0, 12));

    // Verify key live with a quick Bahasa Indonesia GM ping before saving
    const testRes = await generateGeminiText(apiKey, {
      systemInstruction: 'Kamu adalah Game Master DnD 5e berbahasa Indonesia.',
      prompt: 'Sapa singkat Didi dan Ara dalam 1 kalimat fantasi bahwa koneksi Gemini GM sudah aktif.',
      maxOutputTokens: 512,
      temperature: 0.7,
    });

    await secretRef.set(
      { geminiApiKey: apiKey, geminiModel: testRes.model, geminiUpdatedAt: now },
      { merge: true }
    );
    await roomRef.update({ geminiConnected: true, updatedAt: now });

    return res.json({ ok: true, connected: true, model: testRes.model, reply: testRes.text });
  } catch (err) {
    console.error('set-gemini-key error:', err);
    return res.status(err.status || 400).json({
      error: `Gagal menghubungkan Gemini: ${err.message || 'Periksa kembali API Key dari Google AI Studio.'}`,
    });
  }
});

app.post('/api/rooms/test-gemini', requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    const roomId = String(req.body?.roomId || '').trim();
    await assertRoomMember(roomId, uid);
    const { apiKey, preferredModel } = await getGeminiConfigForRoom(roomId);
    if (!apiKey) {
      return res.status(400).json({
        error: 'Kunci API Gemini belum terpasang. Masukkan API Key gratis dari Google AI Studio terlebih dahulu.',
      });
    }
    const testRes = await generateGeminiText(apiKey, {
      systemInstruction: 'Kamu adalah Game Master DnD 5e berbahasa Indonesia untuk Petualangan Didi dan Ara.',
      prompt: 'Berikan 1 kalimat pembuka pendek bertema Lembah Senja untuk memastikan Gemini GM siap memandu petualangan.',
      maxOutputTokens: 512,
      temperature: 0.8,
      preferredModel,
    });
    if (testRes.model && testRes.model !== preferredModel) {
      await db.collection('roomSecrets').doc(roomId).set({ geminiModel: testRes.model }, { merge: true }).catch(() => {});
    }
    return res.json({ ok: true, model: testRes.model, reply: testRes.text });
  } catch (err) {
    console.error('test-gemini error:', err);
    return res.status(err.status || 502).json({
      error: `Tes Gemini gagal: ${err.message || 'Cek koneksi atau kuota API Key.'}`,
    });
  }
});

app.post('/api/rooms/update-world', requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    const roomId = String(req.body?.roomId || '');
    const { ref: roomRef, data: room } = await assertRoomMember(roomId, uid);
    if (room.ownerId !== uid) {
      return res.status(403).json({ error: 'Hanya pemilik room yang dapat mengubah persiapan dunia.' });
    }

    const patch = { updatedAt: new Date().toISOString() };
    if (typeof req.body?.worldName === 'string' && req.body.worldName.trim()) {
      patch.worldName = req.body.worldName.trim().slice(0, 80);
    }
    if (typeof req.body?.worldMapAssetId === 'string') {
      patch.worldMapAssetId = req.body.worldMapAssetId.slice(0, 120);
    }
    if (typeof req.body?.loreNotes === 'string') {
      patch.loreNotes = req.body.loreNotes.slice(0, 20000);
    }
    if (req.body?.chapter !== undefined) {
      patch.chapter = Math.max(1, Math.min(99, Math.round(Number(req.body.chapter) || 1)));
    }
    if (typeof req.body?.chapterTitle === 'string' && req.body.chapterTitle.trim()) {
      patch.chapterTitle = req.body.chapterTitle.trim().slice(0, 100);
    }
    if (typeof req.body?.chapterTime === 'string' && req.body.chapterTime.trim()) {
      patch.chapterTime = req.body.chapterTime.trim().slice(0, 40);
    }
    if (typeof req.body?.summary === 'string') {
      patch.summary = req.body.summary.trim().slice(0, 2000);
    }
    if (Array.isArray(req.body?.chapters)) {
      patch.chapters = req.body.chapters.slice(0, 25).map((ch, idx) => ({
        num: String(ch?.num || idx + 1).slice(0, 8),
        title: String(ch?.title || 'Bab').trim().slice(0, 100),
        summary: String(ch?.summary || '').trim().slice(0, 500),
        active: Boolean(ch?.active),
      }));
    }
    if (Array.isArray(req.body?.quests)) {
      patch.quests = req.body.quests.slice(0, 30).map((q, idx) => ({
        id: String(q?.id || `q-${idx}`).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || `q-${idx}`,
        title: String(q?.title || 'Misi').trim().slice(0, 120),
        status: q?.status === 'done' ? 'done' : 'active',
        progress: Math.max(0, Math.min(100, Math.round(Number(q?.progress) || 0))),
        unlocked: typeof q?.unlocked === 'boolean' ? q.unlocked : isQuestUnlockedServer(q),
      }));
    }
    if (req.body?.locations !== undefined) {
      const locs = sanitizeLocations(req.body.locations);
      if (locs) patch.locations = locs;
    }
    if (req.body?.monsters !== undefined) {
      const mons = sanitizeMonsters(req.body.monsters);
      if (mons) patch.monsters = mons;
    }
    if (req.body?.npcs !== undefined) {
      const npcs = sanitizeNpcs(req.body.npcs);
      if (npcs) patch.npcs = npcs;
    }

    await roomRef.update(patch);
    return res.json({ ok: true });
  } catch (err) {
    console.error('update-world error:', err);
    return res.status(err.status || 500).json({ error: err.message || 'Gagal menyimpan persiapan dunia.' });
  }
});

app.post('/api/rooms/apply-campaign', requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    const roomId = String(req.body?.roomId || '').trim();
    const applyStarterCharacters = Boolean(req.body?.applyStarterCharacters);
    const { ref: roomRef, data: room } = await assertRoomMember(roomId, uid);
    if (room.ownerId !== uid) {
      return res.status(403).json({ error: 'Hanya pemilik room yang dapat menerapkan setup dunia ini.' });
    }

    const now = new Date().toISOString();
    const worldPatch = {
      ...buildLembahSenjaWorldPatch(
        /lembah\s*senja/i.test(String(room.worldName || ''))
          ? room.worldName
          : 'Misteri Lentera Lembah Senja'
      ),
      combat: null,
      combatFx: null,
      updatedAt: now,
    };

    const { k1Doc, k2Doc } = buildLembahSenjaCharacters(roomId, uid, now);
    const k1Ref = roomRef.collection('characters').doc('K1');
    const k2Ref = roomRef.collection('characters').doc('K2');
    const [k1Snap, k2Snap, msgsSnap] = await Promise.all([
      k1Ref.get(),
      k2Ref.get(),
      roomRef.collection('messages').orderBy('createdAt', 'asc').limit(5).get(),
    ]);

    const oldPlaceholderIds = new Set(['busur-elf', 'anak-panah', 'ramuan-sembuh', 'cincin-kabut']);
    const batch = db.batch();
    batch.update(roomRef, worldPatch);

    // Upgrade K1 if requested or still default placeholder; otherwise preserve custom hero while upgrading old item IDs
    const existingK1 = k1Snap.exists ? k1Snap.data() : null;
    if (
      !existingK1 ||
      applyStarterCharacters ||
      existingK1.name === 'Karakter 1' ||
      existingK1.name === 'Bima'
    ) {
      batch.set(k1Ref, {
        ...k1Doc,
        ownerId: existingK1?.ownerId || uid,
        portraitAssetId: k1Doc.portraitAssetId || existingK1?.portraitAssetId || '',
      });
      batch.update(roomRef, { rongawiHeroesApplied: true });
    } else if (
      Array.isArray(existingK1.inventoryIds) &&
      existingK1.inventoryIds.every((id) => oldPlaceholderIds.has(id))
    ) {
      batch.update(k1Ref, {
        inventoryIds: k1Doc.inventoryIds,
        updatedAt: now,
      });
    }

    // Upgrade K2 if requested or still default placeholder; otherwise preserve custom hero while upgrading old item IDs
    const existingK2 = k2Snap.exists ? k2Snap.data() : null;
    if (
      !existingK2 ||
      applyStarterCharacters ||
      existingK2.name === 'Karakter 2' ||
      existingK2.name === 'Laras'
    ) {
      batch.set(k2Ref, {
        ...k2Doc,
        ownerId: existingK2?.ownerId || uid,
        portraitAssetId: k2Doc.portraitAssetId || existingK2?.portraitAssetId || '',
      });
      batch.update(roomRef, { rongawiHeroesApplied: true });
    } else if (
      Array.isArray(existingK2.inventoryIds) &&
      existingK2.inventoryIds.every((id) => oldPlaceholderIds.has(id))
    ) {
      batch.update(k2Ref, {
        inventoryIds: k2Doc.inventoryIds,
        updatedAt: now,
      });
    }

    // If room only has the untouched Desa Kabut starter greeting (no player messages yet), replace with Babak I Lembah Senja intro
    if (msgsSnap.size === 0) {
      batch.set(roomRef.collection('messages').doc(), buildLembahSenjaOpeningMessage(roomId, Date.now()));
    } else if (
      msgsSnap.size === 1 &&
      msgsSnap.docs[0].data().sender === 'GM' &&
      /Desa Kabut/i.test(String(msgsSnap.docs[0].data().text || ''))
    ) {
      batch.delete(msgsSnap.docs[0].ref);
      batch.set(roomRef.collection('messages').doc(), buildLembahSenjaOpeningMessage(roomId, Date.now()));
    }

    await batch.commit();
    return res.json({ ok: true, applied: 'misteri-lentera-lembah-senja' });
  } catch (err) {
    console.error('apply-campaign error:', err);
    return res.status(err.status || 500).json({ error: err.message || 'Gagal menerapkan setup Lembah Senja.' });
  }
});

app.post('/api/rooms/apply-rongawi-heroes', requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    const roomId = String(req.body?.roomId || '').trim();
    const force = Boolean(req.body?.force);
    if (!roomId) {
      return res.status(400).json({ error: 'ID room diperlukan.' });
    }
    const { ref: roomRef, data: room } = await assertRoomMember(roomId, uid);
    if (room.rongawiHeroesApplied && !force) {
      return res.json({ ok: true, alreadyApplied: true });
    }

    const now = new Date().toISOString();
    const { k1Doc, k2Doc } = buildLembahSenjaCharacters(roomId, room.ownerId || uid, now);
    const k1Ref = roomRef.collection('characters').doc('K1');
    const k2Ref = roomRef.collection('characters').doc('K2');
    const [k1Snap, k2Snap] = await Promise.all([k1Ref.get(), k2Ref.get()]);
    const existingK1 = k1Snap.exists ? k1Snap.data() : null;
    const existingK2 = k2Snap.exists ? k2Snap.data() : null;

    // Merge the 9 signature Rongawi equipment items into room.items without deleting existing loot/shop items
    const allStarterItems = buildLembahSenjaItems();
    const rongawiItemIds = new Set(STARTER_GEAR);
    const oldStarterEquipIds = new Set([
      'pedang-cahaya',
      'perisai-pajar',
      'zirah-kulit-penjelajah',
      'tongkat-bintang',
      'jubah-bintang',
    ]);
    const existingItems = Array.isArray(room.items) ? room.items : [];
    const existingById = new Set(existingItems.map((it) => it.id));
    const rongawiToPrepend = allStarterItems.filter(
      (it) => rongawiItemIds.has(it.id) && !existingById.has(it.id)
    );
    const updatedItems = [
      ...rongawiToPrepend,
      ...swapGear(swapGear(existingItems, 'K1', []), 'K2', []).map((it) =>
        oldStarterEquipIds.has(it.id) ? { ...it, equippedBy: '' } : it
      ),
    ];

    const batch = db.batch();
    batch.set(k1Ref, {
      ...k1Doc,
      ownerId: existingK1?.ownerId || room.ownerId || uid,
    });
    // Room solo hanya punya K1; perlengkapan K2 tidak dibagikan
    if (!room.solo) {
      batch.set(k2Ref, {
        ...k2Doc,
        ownerId: existingK2?.ownerId || room.ownerId || uid,
      });
    }
    batch.update(roomRef, {
      items: room.solo ? updatedItems.filter((it) => it.equippedBy !== 'K2') : updatedItems,
      rongawiHeroesApplied: true,
      updatedAt: now,
    });
    await batch.commit();

    return res.json({ ok: true, applied: 'rongawi-heroes' });
  } catch (err) {
    console.error('apply-rongawi-heroes error:', err);
    return res.status(err.status || 500).json({ error: err.message || 'Gagal menerapkan karakter baru.' });
  }
});

app.post('/api/rooms/upgrade-content', requireAuth, async (req, res) => {
  try {
    const { ref: roomRef } = await assertRoomMember(String(req.body?.roomId || '').trim(), req.user.uid);
    const upgraded = await db.runTransaction(async (tx) => {
      const refs = { K1: roomRef.collection('characters').doc('K1'), K2: roomRef.collection('characters').doc('K2') };
      const [roomSnap, k1, k2] = await Promise.all([tx.get(roomRef), tx.get(refs.K1), tx.get(refs.K2)]);
      const room = roomSnap.data() || {};
      // Pertarungan dengan aturan lama tidak bisa dilanjutkan, jadi ditutup di sini
      if ((room.contentVersion || 1) >= CONTENT_VERSION || room.campaignId) return false;
      const chars = { ...(k1.exists ? { K1: k1.data() } : {}), ...(k2.exists ? { K2: k2.data() } : {}) };
      const next = upgradeRoomContent(room, chars);
      const now = new Date().toISOString();
      tx.update(roomRef, {
        items: next.items,
        monsters: next.monsters,
        contentVersion: CONTENT_VERSION,
        ...(room.combat ? { combat: null, pendingRollRequest: null, activeEncounter: null } : {}),
        updatedAt: now,
      });
      for (const slot of Object.keys(chars)) tx.update(refs[slot], { skills: next.skills[slot], ...(next.sheets[slot] || {}), updatedAt: now });
      return true;
    });
    return res.json({ ok: true, upgraded });
  } catch (err) {
    console.error('upgrade-content error:', err);
    return res.status(err.status || 500).json({ error: err.message || 'Gagal memperbarui isi room.' });
  }
});

async function deleteCollectionDocs(colRef) {
  while (true) {
    const snap = await colRef.limit(200).get();
    if (snap.empty) break;
    const batch = db.batch();
    snap.docs.forEach((docSnap) => batch.delete(docSnap.ref));
    await batch.commit();
  }
}

app.post('/api/rooms/delete', requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    const roomId = String(req.body?.roomId || '').trim();
    if (!roomId) {
      return res.status(400).json({ error: 'ID room diperlukan.' });
    }
    const { ref: roomRef, data: room } = await assertRoomMember(roomId, uid);
    if (room.ownerId !== uid) {
      return res.status(403).json({ error: 'Hanya pemilik room yang dapat menghapus room ini.' });
    }

    await deleteCollectionDocs(roomRef.collection('messages'));
    await deleteCollectionDocs(roomRef.collection('voiceNotes'));
    await deleteCollectionDocs(roomRef.collection('characters'));
    await deleteCollectionDocs(roomRef.collection('assets'));
    await db.collection('roomSecrets').doc(roomId).delete().catch(() => {});
    await roomRef.delete();

    return res.json({ ok: true, deletedRoomId: roomId });
  } catch (err) {
    console.error('delete room error:', err);
    return res.status(err.status || 500).json({ error: err.message || 'Gagal menghapus room.' });
  }
});

app.post('/api/rooms/reset-adventure', requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    const roomId = String(req.body?.roomId || '').trim();
    if (!roomId) {
      return res.status(400).json({ error: 'ID room diperlukan.' });
    }
    const { ref: roomRef, data: room } = await assertRoomMember(roomId, uid);
    if (room.ownerId !== uid) {
      return res.status(403).json({ error: 'Hanya admin / pemilik room yang dapat mereset petualangan.' });
    }
    // Petualangan bercerita diulang dari Bab I; level dan EXP karakter tetap
    if (campaignOf(room)) {
      await startCampaign(roomRef, uid, campaignOf(room));
      return res.json({ ok: true, reset: true });
    }

    const now = new Date().toISOString();
    const isLembahSenja =
      /lembah\s*senja/i.test(String(room.worldName || '')) ||
      (room.locations || []).some((l) => l.id === 'desa-pajar');

    // 1. Delete all previous chat messages
    await deleteCollectionDocs(roomRef.collection('messages'));
    await deleteCollectionDocs(roomRef.collection('voiceNotes'));

    // 2. Reset party position, chapter, quests (locked again), monsters (full HP & hidden), encounter & VFX
    const firstLoc = isLembahSenja
      ? (room.locations || []).find((l) => l.id === 'desa-pajar') || (room.locations || [])[0]
      : (room.locations || [])[0];
    const firstSpotName = isLembahSenja
      ? 'Kedai Teh Melati'
      : firstLoc?.spots?.[0]?.name || '';

    const resetQuests = (room.quests || []).map((q) => ({
      ...q,
      status: 'active',
      progress: 0,
      unlocked: false,
    }));

    const resetMonsters = (room.monsters || []).map((m) => ({
      ...m,
      hp: Math.max(1, Number(m.hpMax) || Number(m.hp) || 10),
      revealed: false,
      attitude: 'musuh',
    }));

    const resetChapters = isLembahSenja
      ? buildLembahSenjaWorldPatch(room.worldName).chapters
      : Array.isArray(room.chapters) && room.chapters.length > 0
        ? room.chapters.map((ch, idx) => ({ ...ch, active: idx === 0 }))
        : [{ num: 'I', title: room.chapterTitle || 'Bab I', summary: room.summary || '', active: true }];

    const resetChapterTitle = isLembahSenja
      ? 'Malam Tanpa Bintang'
      : resetChapters[0]?.title || room.chapterTitle || 'Bab I';
    const resetChapterTime = isLembahSenja ? 'Senja' : 'Pagi';
    const resetSummary = isLembahSenja
      ? 'Dua hari sebelum Festival Lentera Abadi di Desa Pajar, kristal suci Bintang Fajar hilang secara misterius dari puncak Menara Bintang yang terkunci rapat dari dalam. Kabut keunguan mulai turun dan semua jam pasir berjalan mundur. Pak Bagas meminta kalian berdua menyelidiki misteri ini secara diam-diam.'
      : resetChapters[0]?.summary || room.summary || '';

    const batch = db.batch();
    batch.update(roomRef, {
      chapter: 1,
      chapterTitle: resetChapterTitle,
      chapterTime: resetChapterTime,
      summary: resetSummary,
      chapters: resetChapters,
      partyLocationId: firstLoc?.id || room.partyLocationId || '',
      partySpotName: firstSpotName,
      activeTurn: 'K1',
      activeEncounter: null,
      lastVfx: null,
      pendingRollRequest: null,
      combat: null,
      combatFx: null,
      gmTyping: false,
      quests: resetQuests,
      monsters: resetMonsters,
      updatedAt: now,
    });

    // 3. Restore K1 & K2 HP and skill uses (preserving names, stats, portraits, & inventory)
    const charsSnap = await roomRef.collection('characters').get();
    charsSnap.docs.forEach((docSnap) => {
      const c = docSnap.data() || {};
      const maxHp = Math.max(1, Number(c.hpMax) || Number(c.hp) || 16);
      const resetSkills = Array.isArray(c.skills)
        ? c.skills.map((sk) => ({
            ...sk,
            uses: Number(sk.usesMax) > 0 ? Number(sk.usesMax) : sk.uses,
          }))
        : [];
      batch.update(docSnap.ref, {
        hp: maxHp,
        tempHp: 0,
        inspiration: hasTrait(c, 'penuh-tekad'),
        status: '',
        skills: resetSkills,
        updatedAt: now,
      });
    });

    // 4. Seed fresh opening GM narration
    const openingMsg = isLembahSenja
      ? buildLembahSenjaOpeningMessage(roomId, Date.now())
      : {
          roomId,
          sender: 'GM',
          senderUid: 'gm-system',
          senderName: 'Game Master',
          type: 'chat',
          text: `Petualangan baru dimulai di ${room.worldName || 'dunia ini'}! Kalian berdua berdiri di ${firstSpotName || firstLoc?.name || 'titik awal'}, merasakan angin petualangan berhembus pelan. Apa yang ingin kalian berdua lakukan pertama kali?`,
          createdAt: Date.now(),
        };
    batch.set(roomRef.collection('messages').doc(), openingMsg);

    await batch.commit();
    return res.json({ ok: true, reset: true });
  } catch (err) {
    console.error('reset-adventure error:', err);
    return res.status(err.status || 500).json({ error: err.message || 'Gagal mereset petualangan.' });
  }
});

/**
 * Mulai petualangan baru dengan karakter lama (sekuel). Karakter dibawa dengan EXP awal kampanye (Lv 2):
 * pemain memilih kemampuan level barunya sendiri lewat kartu Naik Level. Perlengkapan dasar dan koin ikut,
 * barang kunci petualangan lama ditinggal. Chat lama tetap tersimpan tapi tidak dibaca GM lagi.
 */
app.post('/api/rooms/start-campaign', requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    const campaign = CAMPAIGNS[String(req.body?.campaignId || '')];
    if (!campaign) return res.status(400).json({ error: 'Petualangan tidak dikenal.' });
    const { ref: roomRef } = await assertRoomMember(String(req.body?.roomId || '').trim(), uid);
    await startCampaign(roomRef, uid, campaign);
    return res.json({ ok: true, campaignId: campaign.CAMPAIGN_ID });
  } catch (err) {
    console.error('start-campaign error:', err);
    return res.status(err.status || 400).json({ error: err.message || 'Gagal memulai petualangan baru.' });
  }
});

async function startCampaign(roomRef, uid, campaign) {
    const startAt = Date.now();
    await db.runTransaction(async (tx) => {
      const { room, refs, snaps } = await readHeroes(tx, roomRef);
      const k1 = snaps.K1;
      const k2 = snaps.K2 || { exists: false };
      if (room.ownerId !== uid) {
        const err = new Error('Hanya admin / pemilik room yang bisa memulai petualangan baru.');
        err.status = 403;
        throw err;
      }
      if (room.combat) throw new CombatError('Selesaikan pertarungan dulu.');
      if (!k1.exists || (!campaign.SOLO && !room.heroPick && !k2.exists)) throw new CombatError('Kedua karakter harus sudah dibuat.');
      const patch = campaign.buildWorldPatch(room.partyScale || 1);
      const isCoin = isCoinItem;
      const isGear = isGearItem;
      const fresh = campaign.buildItems();
      const freshIds = new Set(fresh.map((it) => it.id));
      const kept = (room.items || []).filter((it) => it.equippedBy && Number(it.qty) > 0 && (isGear(it) || isCoin(it)) && !it.unique && !freshIds.has(it.id));
      const now = new Date().toISOString();
      tx.update(roomRef, {
        ...patch,
        items: [...kept, ...fresh],
        story: newStory(campaign.CAMPAIGN_ID, startAt),
        adventureStartAt: startAt,
        contentVersion: CONTENT_VERSION,
        previousAdventures:
          room.campaignId === campaign.CAMPAIGN_ID
            ? room.previousAdventures || []
            : [...(room.previousAdventures || []), { worldName: room.worldName || '', campaignId: room.campaignId || 'lembah-senja', endedAt: startAt }],
        activeTurn: 'K1',
        activeEncounter: null,
        pendingRollRequest: null,
        combat: null,
        combatFx: null,
        gmTyping: false,
        gmLockAt: 0,
        lastVfx: buildVfxEvent('magic', 'quest', `BAB I · ${patch.chapterTitle.toUpperCase()}`),
        updatedAt: now,
      });
      for (const [slot, snap] of Object.entries(snaps)) {
        if (!snap.exists || !snap.data()?.name) continue;
        const c = snap.data();
        tx.update(refs[slot], {
          xp: Math.max(Number(c.xp) || 0, campaign.START_XP),
          hp: Number(c.hpMax) || Number(c.hp) || 1,
          tempHp: 0,
          status: '',
          inspiration: hasTrait(c, 'penuh-tekad'),
          skills: restSkills(c.skills, true),
          updatedAt: now,
        });
      }
      tx.set(roomRef.collection('messages').doc(), campaign.buildOpeningMessage(roomRef.id, startAt + 10));
      tx.set(roomRef.collection('messages').doc(), {
        roomId: roomRef.id, sender: 'SYSTEM', senderUid: 'combat', senderName: 'EXP', type: 'combat', tone: 'item',
        text: campaign.SOLO
          ? `✦ Demo dimulai bersama ${Object.values(snaps).filter((s) => s.exists && s.data()?.name).map((s) => s.data().name).join(', ')}.`
          : `⬆ ${k1.data().name} dan ${k2.data().name} membawa pengalaman petualangan sebelumnya: siap naik ke Lv 2! Buka kartu Naik Level.`,
        createdAt: startAt + 30,
      });
    });
}

/** Naik level: pemain memilih kemampuan barunya di kartu Naik Level, server menghitung lembar barunya. */
app.post('/api/characters/level-up', requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    const slot = parseSlot(req.body?.slot);
    const deviceId = String(req.body?.deviceId || '').trim().slice(0, 120);
    const roomRef = await assertMemberCached(String(req.body?.roomId || ''), uid);
    const pick = {
      choiceId: String(req.body?.choiceId || '').slice(0, 60),
      ...(Array.isArray(req.body?.stats) ? { stats: req.body.stats.slice(0, 2).map(String) } : {}),
      ...(req.body?.skillId ? { skillId: String(req.body.skillId).slice(0, 60) } : {}),
    };
    const result = await db.runTransaction(async (tx) => {
      const charRef = roomRef.collection('characters').doc(slot);
      const [roomSnap, charSnap] = await Promise.all([tx.get(roomRef), tx.get(charRef)]);
      const room = roomSnap.data() || {};
      if (!canActForSlot(room, uid, deviceId, slot)) {
        const err = new Error(`Karakter ${slot} hanya bisa dinaikkan oleh pemainnya.`);
        err.status = 403;
        throw err;
      }
      if (room.combat) throw new LevelError('Naik level setelah pertarungan selesai.');
      const out = applyLevelUp(charSnap.data(), pick);
      const now = new Date().toISOString();
      tx.set(charRef, { ...out.char, updatedAt: now });
      tx.update(roomRef, { lastVfx: buildVfxEvent('magic', 'heal', `${out.char.name.toUpperCase()} · LV ${out.level}!`), updatedAt: now });
      tx.set(roomRef.collection('messages').doc(), {
        roomId: roomRef.id, sender: 'SYSTEM', senderUid: 'combat', senderName: 'Naik Level', type: 'combat', tone: 'heal',
        text: `⬆ ${out.char.name} naik ke Lv ${out.level}! ${out.gained.join(' · ')}`,
        createdAt: Date.now(),
      });
      return { level: out.level };
    });
    return res.json({ ok: true, ...result });
  } catch (err) {
    if (!(err instanceof LevelError) && !err.status) console.error('level-up error:', err);
    return res.status(err.status || 400).json({ error: err.message || 'Gagal naik level.' });
  }
});

app.post('/api/characters/save', requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    const roomId = String(req.body?.roomId || '');
    const c = req.body?.character || {};
    const slot = parseSlot(c.slot);

    const { ref: roomRef, data: room } = await assertRoomMember(roomId, uid);
    const charRef = roomRef.collection('characters').doc(slot);
    const charSnap = await charRef.get();
    if (!charSnap.exists) {
      return res.status(404).json({ error: 'Slot karakter tidak ditemukan.' });
    }
    const existing = charSnap.data();
    const isOwner = room.ownerId === uid;
    if (!isOwner && existing.ownerId !== uid) {
      return res.status(403).json({ error: 'Kamu hanya dapat mengubah karakter milikmu sendiri.' });
    }

    const rawStats = c.stats || existing.stats || {};
    const clampStat = (v, fb) => Math.max(1, Math.min(30, Math.round(Number(v ?? fb) || 10)));
    const hpMax = Math.max(1, Math.min(500, Math.round(Number(c.hpMax ?? c.hp ?? existing.hpMax) || 16)));
    const hp = Math.max(0, Math.min(hpMax, Math.round(Number(c.hp ?? hpMax))));

    const sanitized = {
      slot,
      roomId,
      ownerId: existing.ownerId,
      name: String(c.name || existing.name || slot).trim().slice(0, 60) || slot,
      race: String(c.race || existing.race || 'Manusia').trim().slice(0, 80),
      className: String(c.className || existing.className || 'Wizard').trim().slice(0, 40),
      level: Math.max(1, Math.min(20, Math.round(Number(c.level ?? existing.level) || 1))),
      stats: {
        str: clampStat(rawStats.str, 10),
        dex: clampStat(rawStats.dex, 10),
        con: clampStat(rawStats.con, 10),
        int: clampStat(rawStats.int, 10),
        wis: clampStat(rawStats.wis, 10),
        cha: clampStat(rawStats.cha, 10),
      },
      hp,
      hpMax,
      ac: Math.max(1, Math.min(35, Math.round(Number(c.ac ?? existing.ac) || 12))),
      speed: String(c.speed || existing.speed || '9 m').trim().slice(0, 50),
      status: String(c.status ?? existing.status ?? '').trim().slice(0, 40),
      portraitAssetId: String(c.portraitAssetId ?? existing.portraitAssetId ?? '').slice(0, 120),
      background: String(c.background ?? existing.background ?? '').trim().slice(0, 2000),
      personality: String(c.personality ?? existing.personality ?? '').trim().slice(0, 600),
      equipmentNote: String(c.equipmentNote ?? existing.equipmentNote ?? '').trim().slice(0, 800),
      skills: c.skills !== undefined ? sanitizeSkills(c.skills) : existing.skills || [],
      inventoryIds: Array.isArray(c.inventoryIds)
        ? c.inventoryIds.slice(0, 30).map((id) => String(id).slice(0, 60))
        : existing.inventoryIds || [],
      ...sanitizeSheet(c, existing),
      updatedAt: new Date().toISOString(),
    };

    await charRef.set(sanitized);
    return res.json({ ok: true, character: sanitized });
  } catch (err) {
    console.error('save character error:', err);
    return res.status(err.status || 500).json({ error: err.message || 'Gagal menyimpan karakter.' });
  }
});

/** Buat karakter baru level 1: semua angka dihitung server dari pilihan kelas, spesies, stat, dan keahlian. */
app.post('/api/characters/create', requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    const slot = parseSlot(req.body?.slot);
    const roomRef = await assertMemberCached(String(req.body?.roomId || ''), uid);
    const build = req.body?.build || {};
    const text = (value, max) => String(value || '').trim().slice(0, max);
    const base = Object.fromEntries(
      ['str', 'dex', 'con', 'int', 'wis', 'cha'].map((k) => [k, Math.round(Number(build.baseStats?.[k]) || 0)])
    );
    // Character sheet yang diunggah boleh punya angka sendiri; selain itu wajib mengikuti pembagian 27 poin
    const sheet = req.body?.sheet && typeof req.body.sheet === 'object' ? req.body.sheet : null;
    if (!sheet && !isValidBase(base)) return res.status(400).json({ error: 'Pembagian stat melebihi 27 poin.' });
    const within = (value, min, max) => Math.max(min, Math.min(max, Math.round(Number(value) || min)));
    const hero = buildHero({
      classId: text(build.classId, 40),
      speciesId: text(build.speciesId, 40),
      baseStats: sheet ? Object.fromEntries(Object.keys(base).map((k) => [k, within(base[k], 1, 30)])) : base,
      boost: Array.isArray(build.boost) ? build.boost.map(String).filter((k) => k in base) : undefined,
      skillIds: Array.isArray(build.skillIds) ? build.skillIds.map(String) : undefined,
    });
    if (sheet) {
      const hpMax = within(sheet.hpMax, 1, 500);
      Object.assign(hero, { level: within(sheet.level, 1, 20), hp: hpMax, hpMax, ac: within(sheet.ac, 1, 35), speed: text(sheet.speed, 50) || hero.speed });
    }

    const character = await db.runTransaction(async (tx) => {
      const charRef = roomRef.collection('characters').doc(slot);
      const [roomSnap, charSnap] = await Promise.all([tx.get(roomRef), tx.get(charRef)]);
      const room = roomSnap.data() || {};
      const existing = charSnap.exists ? charSnap.data() : { ownerId: uid };
      if (room.ownerId !== uid && existing.ownerId !== uid) {
        const err = new Error('Kamu hanya dapat mengubah karakter milikmu sendiri.');
        err.status = 403;
        throw err;
      }
      if (room.combat) throw new CombatError('Selesaikan pertarungan dulu sebelum mengganti karakter.');
      const now = new Date().toISOString();
      const items = swapGear(room.items || [], slot, STARTER_GEAR, hero.className);
      const next = {
        slot,
        roomId: roomRef.id,
        ownerId: existing.ownerId || uid,
        name: text(req.body?.name, 60) || hero.className,
        ...hero,
        status: '',
        portraitAssetId: text(req.body?.portraitAssetId, 120),
        background: text(req.body?.background, 2000),
        personality: text(req.body?.personality, 600),
        equipmentNote: text(sheet?.equipmentNote, 800) || items.filter((it) => it.id.startsWith(`bekal-${slot}-`)).map((it) => it.name).join(', '),
        inventoryIds: bagOf(items, slot).map((it) => it.id),
        updatedAt: now,
      };
      tx.set(charRef, next);
      tx.update(roomRef, { items, rongawiHeroesApplied: true, updatedAt: now });
      return next;
    });
    return res.json({ ok: true, character });
  } catch (err) {
    if (!err.status) console.error('create character error:', err);
    return res.status(err.status || 500).json({ error: err.message || 'Gagal membuat karakter.' });
  }
});

/** Beri item dari tas sendiri ke rekan. */
app.post('/api/items/give', requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    const slot = parseSlot(req.body?.slot);
    const deviceId = String(req.body?.deviceId || '').trim().slice(0, 120);
    const roomRef = await assertMemberCached(String(req.body?.roomId || ''), uid);
    await withCombatState(roomRef, (state) => {
      if (!canActForSlot(state.room, uid, deviceId, slot)) {
        const err = new Error(`Tas ${slot} hanya bisa dibuka oleh pemainnya.`);
        err.status = 403;
        throw err;
      }
      if (state.room.combat) throw new CombatError('Tukar barang setelah pertarungan selesai.');
      const out = giveItem(state.room.items, slot, String(req.body?.itemId || ''), Number(req.body?.qty) || 1, parseSlot(req.body?.to, ''));
      state.room.items = out.items;
      state.messages.push({
        sender: 'SYSTEM',
        senderUid: 'combat',
        senderName: 'Tas',
        type: 'combat',
        tone: 'item',
        text: `${state.chars[slot]?.name || slot} memberi ${out.name}${out.qty > 1 ? ` ×${out.qty}` : ''} ke ${state.chars[out.to]?.name || out.to}.`,
      });
    });
    return res.json({ ok: true });
  } catch (err) {
    return res.status(err.status || 400).json({ error: err.message || 'Gagal memberi item.' });
  }
});

const GM_LOCK_MS = 90000; // GM berpikir dulu (sampai ±30 detik), plus satu ulangan

function isGmBusy(room) {
  return Boolean(room?.gmTyping) && Date.now() - (Number(room.gmLockAt) || 0) < GM_LOCK_MS;
}

/** Pemilik slot boleh bertindak; slot yang belum dipakai siapa pun boleh digerakkan K1 / Room Master. */
function canActForSlot(room, uid, deviceId, slot) {
  const claim = room?.claimedSlots?.[slot] || null;
  if (claim) return claim.uid === uid && (!claim.deviceId || claim.deviceId === deviceId);
  return canDeviceControlGm(room, uid, deviceId, 'K1');
}

/** Baca room lalu lembar karakter tiap slot yang dipakai room itu, di dalam transaksi. */
async function readHeroes(tx, roomRef) {
  const roomSnap = await tx.get(roomRef);
  const room = roomSnap.data() || {};
  const refs = Object.fromEntries(slotsOf(room).map((s) => [s, roomRef.collection('characters').doc(s)]));
  const list = await Promise.all(Object.values(refs).map((r) => tx.get(r)));
  const snaps = Object.fromEntries(Object.keys(refs).map((s, i) => [s, list[i]]));
  const chars = {};
  for (const [s, snap] of Object.entries(snaps)) if (snap.exists && snap.data()?.name) chars[s] = snap.data();
  return { roomSnap, room, refs, snaps, chars };
}

/** Jalankan perubahan pertarungan secara atomik: baca room & karakter, ubah, lalu simpan sekaligus. */
async function withCombatState(roomRef, mutate) {
  return db.runTransaction(async (tx) => {
    // Baca room dulu, lalu hanya lembar karakter slot yang dipakai room ini (hemat kuota)
    const roomSnap = await tx.get(roomRef);
    const room = roomSnap.data() || {};
    const refs = Object.fromEntries(slotsOf(room).map((s) => [s, roomRef.collection('characters').doc(s)]));
    const snaps = await Promise.all(Object.values(refs).map((r) => tx.get(r)));
    const chars = {};
    Object.keys(refs).forEach((s, i) => {
      // Lembar setengah jadi (hanya ownerId) belum dihitung sebagai pahlawan
      if (snaps[i].exists && snaps[i].data()?.name) chars[s] = snaps[i].data();
    });

    const state = newState(room, chars);
    const result = mutate(state);

    const patch = { updatedAt: new Date().toISOString() };
    const fields = [
      'combat',
      'pendingRollRequest',
      'monsters',
      'items',
      'activeEncounter',
      'activeTurn',
      'lastVfx',
      'gmTyping',
      'gmLockAt',
      'story',
      'quests',
      'chapter',
      'chapterTitle',
      'chapterTime',
      'chapters',
      'summary',
    ];
    for (const field of fields) {
      if (JSON.stringify(state.room[field]) !== JSON.stringify(room[field])) {
        patch[field] = state.room[field] ?? null;
      }
    }
    if (state.fx.length > 0) patch.combatFx = { id: state.fx[0].id, events: state.fx };
    tx.update(roomRef, patch);

    for (const [slot, ref] of Object.entries(refs)) {
      if (chars[slot] && JSON.stringify(state.chars[slot]) !== JSON.stringify(chars[slot])) {
        const { hp, tempHp, status, skills, inspiration, xp } = state.chars[slot];
        tx.update(ref, {
          ...(xp !== undefined ? { xp: Number(xp) || 0 } : {}),
          hp,
          tempHp: Number(tempHp) || 0,
          inspiration: Boolean(inspiration),
          status: status || '',
          skills: skills || [],
          updatedAt: patch.updatedAt,
        });
      }
    }
    state.messages.forEach((msg, i) => {
      tx.set(roomRef.collection('messages').doc(), { roomId: roomRef.id, ...msg, createdAt: state.now + i * 5 });
    });
    return result;
  });
}

function lockGm(state) {
  state.room.gmTyping = true;
  state.room.gmLockAt = Date.now();
}

/** Kelam terlindung Perisai Kabut sampai quest 3 Kunci Cahaya selesai. */
function shieldedMonsterIds(room) {
  const keysQuest = (room.quests || []).find((q) => q.id === 'q-kunci');
  return keysQuest && keysQuest.status !== 'done' ? ['kelam-bayangan-senja'] : [];
}

function livingMonstersHere(room, locationId) {
  const loc = (room.locations || []).find((l) => l.id === locationId);
  return (room.monsters || []).filter(
    (m) => m.hp > 0 && !isPeaceful(m) && (m.locationId ? m.locationId === locationId : loc?.type !== 'desa')
  );
}

/** Baca semua tag [ENCOUNTER: monster | Nama x2]; monster yang sudah tumbang diabaikan. */
function parseMonsterEncounters(room, gmText, playerText = '') {
  const foes = [];
  for (const m of String(gmText || '').matchAll(/\[ENCOUNTER:\s*monster\s*\|\s*([^\]]+)\]/gi)) {
    const label = m[1].split('|')[0].trim();
    const written = Number(label.match(/[x×]\s*(\d)\s*$/i)?.[1]) || 1;
    const name = label.replace(/[x×]\s*\d\s*$/i, '').trim().toLowerCase();
    if (!name) continue;
    const monster = (room.monsters || []).find((mon) => {
      const n = String(mon.name || '').toLowerCase();
      return n && (n === name || n.includes(name) || name.includes(n));
    });
    if (!monster || foes.some((f) => f.monster.id === monster.id)) continue;
    // Demo bersama: tiap pemain tambahan membawa satu anak buah lagi di kelompok yang sama (maks 6)
    const extra = room.partyScale > 1 && written > 1 && !monster.boss && !monster.guardian ? room.partyScale - 1 : 0;
    const count = Math.min(6, written + extra);
    // Anak buah biasa (respawn) bisa muncul lagi sebagai kelompok baru; bos dan penjaga tidak
    if (monster.hp <= 0 && !monster.respawn) continue;
    if (monster.hp <= 0) {
      foes.push({ monster: { ...monster, hp: monster.hpMax, attitude: 'musuh' }, count });
      continue;
    }
    // Monster yang sudah berdamai hanya bertarung lagi bila pemain sendiri yang menyerangnya
    if (isPeaceful(monster) && !/\b(serang|menyerang|tebas|panah|bunuh|khianat|lawan)/i.test(playerText)) continue;
    foes.push({ monster, count });
  }
  return foes;
}

/** [ENCOUNTER: monster | X | sergap] = pemain disergap, [... | lengah] = monsternya yang lengah. */
function parseSurprise(gmText) {
  const m = String(gmText || '').match(/\[ENCOUNTER:\s*monster\s*\|[^\]|]+\|\s*(sergap|lengah)/i);
  return m ? (m[1].toLowerCase() === 'sergap' ? 'players' : 'foes') : null;
}

const isPeaceful = (monster) => PEACEFUL.includes(monster?.attitude);

/** Monster penjaga (dari bestiary atau data room) tidak bisa dibujuk atau ditaklukkan dengan kata-kata. */
function isGuardianMonster(room, monsterId, hpMax) {
  const monster = (room.monsters || []).find((m) => m.id === monsterId);
  return monsterProfile({ ...(monster || {}), id: monsterId, ...(hpMax ? { hpMax } : {}) }).guardian;
}

/** Tag sikap monster dari GM: [DAMAI: X], [KAWAN: X], [USIR: X]. */
function parseAttitudeTags(gmText, names) {
  const found = [];
  for (const m of String(gmText || '').matchAll(/\[(DAMAI|KAWAN|USIR):\s*([^\]\n]{1,80})\]/gi)) {
    const name = m[2].trim().toLowerCase();
    const target = names.find((n) => n.name.toLowerCase().includes(name) || name.includes(n.name.toLowerCase()));
    if (target) found.push({ key: target.key, attitude: m[1].toUpperCase() === 'USIR' ? 'kabur' : m[1].toLowerCase() });
  }
  return found;
}

function foeCondition(foe) {
  const ratio = foe.hp / Math.max(1, foe.hpMax);
  if (foe.hp <= 0) return 'tumbang';
  if (ratio > 0.99) return 'masih segar';
  if (ratio > 0.6) return 'lecet';
  if (ratio > 0.3) return 'terluka';
  return 'sekarat';
}

/** Nama lama "Laras" bisa masih ada di riwayat chat; GM harus selalu memakai "Ara". */
const useAraName = (text) => String(text || '').replace(/\bLaras\b/g, 'Ara');

function resolveEncounterEntity(room, kindHint, nameQuery) {
  const q = String(nameQuery || '').trim().toLowerCase();
  if (!q) return null;
  const npcs = Array.isArray(room.npcs) ? room.npcs : [];
  const monsters = Array.isArray(room.monsters) ? room.monsters : [];

  if (kindHint !== 'monster') {
    const npc = npcs.find(
      (n) =>
        String(n.name || '').toLowerCase() === q ||
        String(n.name || '').toLowerCase().includes(q) ||
        q.includes(String(n.name || '').toLowerCase())
    );
    if (npc) {
      return {
        encounter: {
          kind: 'npc',
          id: npc.id,
          name: npc.name,
          subtitle: npc.role || 'Tokoh NPC',
          imageAssetId: npc.imageAssetId || '',
          statusEffect: 'normal',
        },
        revealedMonsterId: null,
      };
    }
  }

  if (kindHint !== 'npc') {
    const mon = monsters.find(
      (m) =>
        String(m.name || '').toLowerCase() === q ||
        String(m.name || '').toLowerCase().includes(q) ||
        q.includes(String(m.name || '').toLowerCase())
    );
    if (mon) {
      return {
        encounter: {
          kind: 'monster',
          id: mon.id,
          name: mon.name,
          subtitle: `AC ${mon.ac} · Serang ${mon.attack} (${mon.damage})`,
          imageAssetId: mon.imageAssetId || '',
          statusEffect: 'normal',
        },
        revealedMonsterId: mon.id,
      };
    }
  }
  return null;
}

function buildVfxEvent(type, sfx, label) {
  const valid = ['stagger', 'stunned', 'slash', 'magic', 'heal', 'talk', 'alert'];
  const cleanType = valid.includes(type) ? type : 'magic';
  const defaultLabels = {
    stagger: 'TERHUYUNG · STAGGER!',
    stunned: 'TERPAKU · STUNNED!',
    slash: 'SERANGAN TELAK!',
    magic: 'SIHIR & BUFF!',
    heal: 'PEMULIHAN CAHAYA!',
    talk: 'INTERAKSI TOKOH',
    alert: 'BAHAYA MENGINTAI!',
  };
  return {
    id: `vfx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    type: cleanType,
    sfx: String(sfx || cleanType),
    label: String(label || defaultLabels[cleanType] || '').slice(0, 60),
    createdAt: Date.now(),
  };
}

function isQuestUnlockedServer(q) {
  if (typeof q?.unlocked === 'boolean') return q.unlocked;
  if (q?.status === 'done') return true;
  if (q?.id === 'q-menara') return Number(q?.progress || 0) > 10;
  if (q?.id === 'q-kunci' || q?.id === 'q-mercusuar') return Number(q?.progress || 0) > 0;
  return Number(q?.progress || 0) > 0;
}

function findMatchingQuestIndex(quests, rawTarget) {
  const clean = String(rawTarget || '').trim().toLowerCase();
  if (!clean) return -1;
  let idx = quests.findIndex((q) => String(q.id || '').toLowerCase() === clean);
  if (idx >= 0) return idx;
  idx = quests.findIndex((q) => {
    const t = String(q.title || '').toLowerCase();
    return t === clean || t.includes(clean) || clean.includes(t);
  });
  if (idx >= 0) return idx;
  if (/menara|bintang fajar|bagas/i.test(clean)) {
    idx = quests.findIndex((q) => q.id === 'q-menara');
    if (idx >= 0) return idx;
  }
  if (/kunci cahaya|lensa bulan|prisma senja|cermin fajar/i.test(clean)) {
    idx = quests.findIndex((q) => q.id === 'q-kunci');
    if (idx >= 0) return idx;
  }
  if (/raka|mercusuar|sinar tua|kelam/i.test(clean)) {
    idx = quests.findIndex((q) => q.id === 'q-mercusuar');
    if (idx >= 0) return idx;
  }
  return -1;
}

function applyQuestUpdates(currentQuests, { unlocks = [], progresses = [], dones = [] }) {
  const next = (currentQuests || []).map((q) => ({
    ...q,
    unlocked: isQuestUnlockedServer(q),
  }));
  let changed = false;

  for (const raw of unlocks) {
    const target = String(raw || '').trim();
    if (!target) continue;
    const idx = findMatchingQuestIndex(next, target);
    if (idx >= 0) {
      if (!next[idx].unlocked || (next[idx].progress || 0) === 0) {
        next[idx] = {
          ...next[idx],
          unlocked: true,
          progress: Math.max(10, Number(next[idx].progress) || 0),
        };
        changed = true;
      }
    } else if (target.length >= 4 && !/^q-[a-z0-9-]+$/i.test(target) && next.length < 30) {
      const slug = target
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 24);
      next.push({
        id: `q-${slug || 'misi'}-${Date.now().toString(36).slice(-4)}`,
        title: target.slice(0, 120),
        status: 'active',
        progress: 10,
        unlocked: true,
      });
      changed = true;
    }
  }

  for (const item of progresses) {
    const idx = findMatchingQuestIndex(next, item?.target);
    if (idx >= 0) {
      const pct = Math.max(0, Math.min(100, Math.round(Number(item.progress) || 0)));
      const nextStatus = pct >= 100 ? 'done' : next[idx].status || 'active';
      const nextPct = Math.max(Number(next[idx].progress) || 0, pct);
      if (!next[idx].unlocked || next[idx].progress !== nextPct || next[idx].status !== nextStatus) {
        next[idx] = {
          ...next[idx],
          unlocked: true,
          progress: nextPct,
          status: nextStatus,
        };
        changed = true;
      }
    }
  }

  for (const raw of dones) {
    const idx = findMatchingQuestIndex(next, raw);
    if (idx >= 0) {
      if (!next[idx].unlocked || next[idx].status !== 'done' || next[idx].progress !== 100) {
        next[idx] = {
          ...next[idx],
          unlocked: true,
          status: 'done',
          progress: 100,
        };
        changed = true;
      }
    }
  }

  return { quests: next, changed };
}

function fmtMod(val) {
  const m = Math.floor((Number(val || 10) - 10) / 2);
  return m >= 0 ? `+${m}` : `${m}`;
}

// Gemini kadang menyelipkan kata berhuruf Cina/Jepang/Korea di tengah kalimat Indonesia ("ber漣漪").
const FOREIGN_WORDS = [
  [/ber(?:漣漪|涟漪)/g, 'beriak'],
  [/漣漪|涟漪|波紋|波纹/g, 'riak'],
  [/閃爍|闪烁|閃耀|闪耀/g, 'berkilau'],
  [/光芒|光輝|光辉/g, 'cahaya'],
  [/微笑/g, 'senyum'],
  [/寂靜|寂静|靜謐|静谧/g, 'sunyi'],
  [/霧|雾|薄霧|薄雾/g, 'kabut'],
];
const FOREIGN_SCRIPT = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af\uf900-\ufaff]+/g;
export function cleanForeignScript(text) {
  if (!text || !/[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af\uf900-\ufaff]/.test(text)) return text;
  let out = String(text);
  for (const [re, word] of FOREIGN_WORDS) out = out.replace(re, word);
  return out.replace(FOREIGN_SCRIPT, '').replace(/ {2,}/g, ' ').replace(/ ([,.!?])/g, '$1');
}

async function callGeminiGm(roomId, room, chars, recentMessages, latestTurnPrompt, rollPolicy) {
  const { apiKey, preferredModel } = await getGeminiConfigForRoom(roomId);
  if (!apiKey) return null;

  const locationsSummary = (room.locations || [])
    .map((l) => `${l.name} (${l.type}; titik: ${(l.spots || []).map((s) => s.name).join(', ')})`)
    .join('; ');
  const monstersSummary = (room.monsters || [])
    .map((m) =>
      m.hp <= 0
        ? m.respawn
          ? `${m.name} (kelompok terakhir sudah dikalahkan; anggota lain boleh muncul lagi bila sesuai cerita)`
          : `${m.name} (SUDAH DIKALAHKAN, jangan dimunculkan lagi)`
        : m.attitude === 'kawan'
          ? `${m.name} (KAWAN pemain: tidak menyerang, boleh muncul membantu atau mengobrol)`
          : m.attitude === 'damai'
            ? `${m.name} (SUDAH BERDAMAI: tidak menyerang lagi)`
            : m.attitude === 'kabur'
              ? `${m.name} (SUDAH DIUSIR, menjauh dari pemain)`
              : m.attitude === 'lumpuh'
                ? `${m.name} (PINGSAN karena sengaja dilumpuhkan, masih hidup dan bisa ditanyai nanti)`
                : `${m.name} (HP ${m.hp}/${m.hpMax}, AC ${m.ac}, ${m.locationId ? `di ${m.locationId}, ` : ''}${m.revealed ? 'terlihat' : 'tersembunyi'}; sifat: ${monsterProfile(m).persuasion.nature}; ${monsterProfile(m).guardian ? 'PENJAGA: tidak bisa dibujuk' : `${monsterProfile(m).negotiable ? 'BISA DITAWAR, ' : ''}DC bujuk ${persuasionDc(monsterProfile(m))}`})`
    )
    .join('; ');
  const npcsSummary = (room.npcs || [])
    .map((n) => `${n.name} (${n.role}${n.locationId ? `, di ${n.locationId}` : ''}${n.personality || n.notes ? `; sifat: ${n.personality || n.notes}` : ''})`)
    .join('; ');
  const questsSummary = (room.quests || [])
    .map(
      (q) =>
        `[${q.id}] "${q.title}" (${q.status === 'done' ? 'SELESAI' : isQuestUnlockedServer(q) ? `TERBUKA ${q.progress}%` : 'TERSEMBUNYI - belum terlihat pemain'})`
    )
    .join('; ');
  const partySummary = chars
    .map((c) => {
      const s = c.stats || {};
      const statsStr = `Kuat ${s.str ?? 10}(${fmtMod(s.str)}), Lincah ${s.dex ?? 10}(${fmtMod(s.dex)}), Tahan ${s.con ?? 10}(${fmtMod(s.con)}), Pintar ${s.int ?? 10}(${fmtMod(s.int)}), Bijak ${s.wis ?? 10}(${fmtMod(s.wis)}), Pesona ${s.cha ?? 10}(${fmtMod(s.cha)})`;
      const skillsStr = (c.skills || [])
        .map((sk) => `${sk.name}(${sk.uses < 0 ? '∞' : `${sk.uses}/${sk.usesMax}`})`)
        .join(', ');
      const training = SKILLS.filter((sk) => skillRank(c, sk.id) > 0)
        .map((sk) => `${sk.name} ${signed(checkBonus(c, { skill: sk, stat: sk.stat }))}`)
        .join(', ');
      const traits = (c.traits || []).map((t) => t.name).join(', ');
      return `${c.slot} ${c.name} (${c.race} ${c.className} Lv ${c.level}, HP ${c.hp}/${c.hpMax}${c.tempHp ? ` +${c.tempHp} sementara` : ''}, AC ${c.ac}${c.status ? `, status: ${c.status}` : ''}${c.inspiration ? ', punya Inspirasi Heroik' : ''}; Persepsi pasif ${passivePerception(c)}; Stat: ${statsStr}; Skill: ${skillsStr || '-'}${training ? `; Keahlian terlatih: ${training}` : ''}${traits ? `; Ciri: ${traits}` : ''})`;
    })
    .join('\n  - ');
  const listItems = (items) => items.map((it) => `${it.name}${it.qty > 1 ? ` ×${it.qty}` : ''}`).join(', ') || '-';
  const campaign = campaignOf(room);
  const chapters = campaign ? chaptersOf(room) : null;
  const hiddenItems = campaign
    ? lootHere(room.items, room.partyLocationId)
    : (room.items || []).filter((it) => !it.equippedBy);
  const listLoot = (items) =>
    items
      .map((it) => `${it.name}${it.qty > 1 ? ` (stok ${it.qty})` : ''}${it.foundSpot ? ` di ${it.foundSpot}` : ''}${it.price ? `, dijual ${it.seller || ''} ${it.price >= 10 ? `${it.price / 10} Koin Emas` : `${it.price} Koin Perak`}` : ''}${it.unique ? ', BARANG KUNCI' : ''}`)
      .join('; ') || '-';

  // Petualangan bercerita: ringkasan dunia + catatan bab ini saja, supaya rahasia bab akhir tidak terpotong
  const compactLore = room.loreNotes ? String(room.loreNotes).trim().slice(0, campaign ? 4000 : 6000) : '';
  const storyNotes = campaign && room.story ? storyPrompt(chapters, room.story) : '';
  const travel = campaign && room.story ? allowedLocations(chapters, room.story) : null;

  const systemInstruction = [
    gmRulesFor({ campaign: Boolean(campaign) }),
    campaign ? `\n${STORY_GM_RULES}` : '',
    slotsOf(room).length === 3 && !room.solo
      ? '\n## TIGA PEMAIN\nAda TIGA pahlawan: K1, K2, dan K3. Semua aturan yang menyebut K1|K2 juga berlaku untuk K3 (MINTA_ROLL, ITEM, INSPIRASI, BISIKAN, EXP). Beri tiap pahlawan kesempatan bersinar, dan sebut nama pahlawan yang kamu ajak bicara.'
      : '',
    room.partyScale > 1
      ? `\n## DEMO BERSAMA (${room.partyScale} PEMAIN)\nCatatan bab ditulis untuk satu pahlawan dengan contoh K1. Berikan barang, dadu, dan pertanyaan kepada pahlawan yang sedang beraksi (K1, K2, atau K3). Musuh sudah disetel lebih kuat dan lebih banyak oleh sistem; tulis jumlah monster seperti di catatan bab.`
      : '',
    room.solo ? '\n## MODE SOLO\nHanya ada SATU pahlawan (K1). Abaikan aturan lain yang menyebut dua pemain atau pasangan. Jangan meminta dadu untuk K2, jangan memakai BISIKAN, dan semua barang masuk ke K1.' : '',
    '',
    '## KONTEKS ROOM SAAT INI (DATA REALTIME)',
    `- Dunia: ${room.worldName}. Bab ${room.chapter}: ${room.chapterTitle} (${room.chapterTime || 'Senja'}).`,
    `- Lokasi party saat ini: ${room.partyLocationId} / ${room.partySpotName}.`,
    `- Daftar lokasi & titik: ${locationsSummary}.`,
    `- Tokoh NPC: ${npcsSummary || 'Belum ada'}.`,
    `- Monster: ${monstersSummary || 'Belum ada'}.`,
    `- Daftar quest: ${questsSummary || 'Belum ada'}.`,
    `- Party:\n  - ${partySummary}`,
    `- NAMA PAHLAWAN (wajib dipakai di narasi): ${chars.map((c) => `${c.slot} = ${c.name}`).join(', ')}. Jangan menyebut nama lain untuk mereka.`,
    ...chars.map((c) => `- Tas ${c.slot}: ${listItems(bagOf(room.items, c.slot))}.`),
    campaign
      ? `- Barang di lokasi ini (HANYA ini yang bisa ditemukan atau dibeli di sini; pakai nama persis): ${listLoot(hiddenItems)}.`
      : `- Item kampanye yang BELUM ditemukan (rahasia; pakai nama persis ini saat ditemukan atau dibeli): ${listItems(hiddenItems)}.`,
    travel ? `- Lokasi yang sudah boleh dikunjungi: ${(room.locations || []).filter((l) => travel.includes(l.id)).map((l) => l.name).join(', ')}. Lokasi lain belum terbuka.` : '',
    compactLore ? `- Catatan Dunia & Rahasia GM (ANTI-SPOILER — jangan bocorkan sebelum ditemukan pemain!):\n${compactLore}` : '',
    storyNotes ? `\n${storyNotes}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const since = Number(room.adventureStartAt) || 0;
  const historyLines = recentMessages
    .filter((m) => !m.ooc && (Number(m.createdAt) || 0) >= since)
    .slice(-30)
    .map((m) =>
      m.type === 'whisper'
        ? `(BISIKAN RAHASIA GM KHUSUS ${m.recipientSlot || 'K1'} - BELUM TENTU DIKETAHUI PASANGANNYA): ${m.text}`
        : m.sender === 'GM'
          ? `GM: ${m.text}`
          : m.type === 'combat'
            ? `(Log pertarungan): ${m.text}`
            : `[${m.senderName}]: ${m.type === 'roll' && m.roll ? `(Roll ${m.roll.check} = ${m.roll.total} · ${m.roll.outcome}) ` : ''}${m.text}`
    )
    .join('\n');

  const prompt = useAraName(
    `${historyLines}\n\nAKSI TERBARU YANG HARUS DILANJUTKAN GM:\n${latestTurnPrompt}\n\nATURAN DADU UNTUK BALASAN INI: ${rollPolicy}\n\nCARA MENJAWAB: Baca aksi terbaru kalimat demi kalimat. Bila pemain bertanya atau berbicara kepada NPC, NPC itu menjawab LANGSUNG isi pertanyaannya lebih dulu (dengan suara dan sifatnya, boleh berbisik balik bila pemain berbisik). Jangan memajukan adegan, memindahkan party, atau menceritakan pemain melakukan sesuatu yang belum mereka katakan. Party hanya berpindah tempat bila pemain sendiri berkata pergi ke sana.\n\nTulis balasan Game Master yang utuh, imersif, sensorik (2–4 kalimat narasi + dialog NPC bila relevan + pertanyaan terbuka). Sertakan tag sistem hanya bila memang relevan dengan adegan ini:`
  );

  try {
    const res = await generateGeminiText(apiKey, {
      systemInstruction,
      prompt,
      maxOutputTokens: 720,
      temperature: 0.8,
      preferredModel,
      think: true,
    });
    if (res.model && res.model !== preferredModel && roomId) {
      db.collection('roomSecrets').doc(roomId).set({ geminiModel: res.model }, { merge: true }).catch(() => {});
    }
    return cleanForeignScript(res.text);
  } catch (err) {
    console.warn('callGeminiGm fallback triggered:', err?.message);
    return null;
  }
}

function describeCombat(combat, chars, slot) {
  const at = (key) => (combat.pos[key] ? ` di ${cellName(combat.pos[key])}` : '');
  const afflicted = (key) => Object.keys(conditionsOf(combat, key)).map((id) => `, ${CONDITIONS[id]?.name.toLowerCase() || id}`).join('');
  const foes = combat.foes
    .filter((f) => f.hp > 0)
    .map((f) => {
      if (f.calm) return `${f.name} (sudah ${f.calm}, tidak bermusuhan)`;
      const { persuasion } = monsterProfile({ id: f.monsterId, hpMax: f.hpMax });
      return `${f.name}${at(f.key)}, ${distance(combat.pos[slot], combat.pos[f.key])} kotak dari pemain (${foeCondition(f)}${afflicted(f.key)}; sifat: ${persuasion.nature}; tersentuh oleh: ${persuasion.likes.join(', ')}; tidak suka: ${persuasion.hates})`;
    })
    .join('; ');
  const heroes = chars.map((c) => `${c.name}${at(c.slot)} (HP ${c.hp}/${c.hpMax}${afflicted(c.slot)})`).join(', ');
  return `[MODE PERTARUNGAN AKTIF, ronde ${combat.round}] Musuh: ${foes}. Pemain: ${heroes}. Gerak, serangan, damage, dan giliran musuh dihitung sistem: JANGAN menceritakan serangan musuh, mengurangi HP, atau membuka pertarungan baru.`;
}

const FREE_ACTION_POLICY = [
  'Nilai aksi bebas ini. Monster boleh diajak bicara: perankan suaranya sesuai sifatnya (hewan lewat gerak-gerik).',
  'Bila pemain hanya bicara atau bertanya, jawab sebagai monster itu TANPA dadu.',
  'Bujukan, tipuan, dan gertakan dihitung sistem: JANGAN memutuskan sendiri bahwa monster berdamai kecuali pemain memberi sesuatu yang benar-benar diinginkannya; saat itu sertakan [DAMAI: NamaMonster], [KAWAN: NamaMonster], atau [USIR: NamaMonster] tanpa dadu.',
  'Aksi lain yang hasilnya tidak pasti: minta TEPAT SATU [MINTA_ROLL] yang sesuai dan jangan ceritakan hasilnya dulu. Yang mustahil atau pasti: ceritakan langsung.',
].join(' ');

/** Aksi berisiko: GM berhenti tepat sebelum hasilnya, dadu yang memutuskan. */
const requiredRollPolicy = (risk) =>
  `Aksi ${risk.slot} (${risk.purpose}) WAJIB memakai dadu. Ceritakan suasana dan persiapannya saja, lalu BERHENTI tepat sebelum hasilnya diketahui. JANGAN menceritakan aksi itu berhasil atau gagal, JANGAN memberikan barang atau petunjuknya, dan jangan menulis tag ITEM. Akhiri balasan dengan tag ini persis: ${riskyTag(risk)}`;

const TALK_POLICY =
  'Pemain hanya BERBICARA kepada monster ini. JANGAN meminta dadu dan jangan mengubah sikap monster. Jawab sebagai monster itu sesuai sifatnya (hewan lewat gerak-gerik), dan selipkan satu petunjuk halus tentang apa yang bisa menyentuh hatinya.';

/**
 * Musuh kuat: bos, ketua kelompok, atau monster ber-HP besar. Hanya mengalahkan musuh seperti ini
 * yang memberi pemain panggung untuk menceritakan serangan terakhirnya.
 */
function isStrongFoe(room, blow) {
  const m = (room.monsters || []).find((x) => x.id === blow?.monsterId);
  return Boolean(m?.boss || m?.leader || (Number(blow?.hpMax) || Number(m?.hpMax) || 0) >= 30);
}

function describeCombatEnding({ result, foes, calmed = [], finalBlow, persuasion }) {
  if (result === 'peace') {
    return `${persuasion?.action ? `UCAPAN/AKSI PEMAIN: ${persuasion.action}\n` : ''}Pertarungan SELESAI DENGAN DAMAI${
      persuasion ? ` berkat bujukan ${persuasion.actorName} (hasil dadu ${persuasion.total}, ${persuasion.outcome})` : ''
    }. Sikap monster sekarang: ${calmed.map((f) => `${f.name} = ${f.calm}`).join(', ')}. Kembali ke mode narasi biasa: tunjukkan reaksi monster secara hangat lewat dialog atau gerak-geriknya, sesuaikan cerita dengan sikap barunya (kawan bisa memberi petunjuk, bantuan, atau ikut sebentar; damai membiarkan lewat; kabur menghilang). Monster itu TIDAK menyerang lagi.`;
  }
  if (result === 'victory') {
    return `Pertarungan SELESAI: pemain MENANG${foes.length ? ` melawan ${foes.join(', ')}` : ''}.${
      calmed.length ? ` Yang tidak lagi melawan: ${calmed.map((f) => `${f.name} = ${f.calm}`).join(', ')}.` : ''
    }${
      finalBlow ? ` Serangan terakhir oleh ${finalBlow.name} memakai ${finalBlow.skill}.` : ''
    } Kembali ke mode narasi biasa: gambarkan musuh yang tumbang dan suasana sesudahnya${
      finalBlow?.strong
        ? `, lalu persilakan ${finalBlow.name} menceritakan kerennya serangan terakhir itu (musuh ini kuat)`
        : '. Musuh ini biasa saja: JANGAN meminta pemain menceritakan serangan terakhirnya, cukup lanjutkan cerita'
    }. Musuh berstatus "lumpuh" hanya pingsan, tidak mati. Bila monster ini punya jarahan di Catatan GM, sebutkan dan catat dengan tag [ITEM: ...].`;
  }
  return `Pertarungan SELESAI: kedua pemain KALAH dan pingsan melawan ${foes.join(', ')}. Terapkan Fail Forward: mereka tersadar dengan HP 1 di tempat yang lebih aman, dengan komplikasi ringan. Tidak ada yang mati. Kembali ke mode narasi biasa.`;
}

const escapeRegExp = (text) => String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Pemulihan di luar pertarungan: HP sungguhan bertambah, bukan sekadar narasi. */
async function healOutsideCombat(roomRef, slot, text, { skill = null, item = null }) {
  if (item && !itemHeal(item)) return tempHpOutsideCombat(roomRef, slot, item);
  return db.runTransaction(async (tx) => {
    const { roomSnap, refs, chars } = await readHeroes(tx, roomRef);
    const missing = (s) => (chars[s] ? (Number(chars[s].hpMax) || 0) - (Number(chars[s].hp) || 0) : 0);
    const lowered = String(text || '').toLowerCase();
    const mates = Object.keys(chars).filter((s) => s !== slot);
    const party = Object.values(chars);
    const named =
      mates.find((m) => chars[m]?.name && lowered.includes(chars[m].name.toLowerCase())) ||
      mates.find((m) => nicknameOf(m, party)?.test(lowered));
    // Rekan yang disebut; kalau tidak ada dan diri sendiri sehat, rekan yang paling terluka
    const hurt = [...mates].sort((a, b) => missing(b) - missing(a))[0];
    const mate = named || hurt || slot;
    const selfOnly = /diri/i.test(skill?.range || '');
    const target = selfOnly ? slot : named || missing(slot) <= 0 ? mate : slot;
    if (!chars[slot]) return null;
    if (!chars[target] || missing(target) <= 0) return null;

    const now = new Date().toISOString();
    const notation = skill ? healNotation(skill) : itemHeal(item);
    let cost = 1;
    let roll = null;
    let amount;
    if (notation === 'full') amount = missing(target);
    else if (notation) {
      roll = rollDice(notation);
      amount = roll.total;
    } else {
      amount = Math.min(missing(target), Number(skill.uses) || 0);
      cost = amount;
    }
    const gained = Math.min(missing(target), Math.max(0, amount));
    const before = Number(chars[target].hp) || 0;

    if (item) {
      const items = (roomSnap.data()?.items || [])
        .map((it) => (it.id === item.id ? { ...it, qty: Number(it.qty) - 1 } : it))
        .filter((it) => it.id !== item.id || it.qty > 0);
      tx.update(roomRef, { items });
    }
    const healed = { hp: before + gained, ...(before <= 0 ? { status: 'Siaga' } : {}), updatedAt: now };
    const spent = skill
      ? { skills: spendSkill(chars[slot].skills, skill.id, cost) }
      : {};
    if (target === slot) tx.update(refs[slot], { ...healed, ...spent });
    else {
      tx.update(refs[target], healed);
      if (skill) tx.update(refs[slot], { ...spent, updatedAt: now });
    }
    return {
      roomId: roomRef.id,
      sender: 'SYSTEM',
      senderUid: 'combat',
      senderName: 'Pemulihan',
      type: 'combat',
      tone: 'heal',
      text: `${chars[slot].name} memakai ${(skill || item).name}: ${chars[target].name} pulih +${gained} HP${roll ? ` (${roll.notation})` : ''}.`,
      createdAt: Date.now(),
    };
  });
}

/** Item HP sementara: tidak menumpuk, yang lebih besar yang dipakai. */
async function tempHpOutsideCombat(roomRef, slot, item) {
  const amount = itemTempHp(item);
  return db.runTransaction(async (tx) => {
    const charRef = roomRef.collection('characters').doc(slot);
    const [roomSnap, charSnap] = await Promise.all([tx.get(roomRef), tx.get(charRef)]);
    const char = charSnap.data();
    const { items, applied } = applyItemChanges(roomSnap.data()?.items || [], [{ slot, name: item.name, qty: -1 }]);
    if (!char || applied.length === 0) return null;
    tx.update(roomRef, { items });
    tx.update(charRef, { tempHp: Math.max(Number(char.tempHp) || 0, amount), updatedAt: new Date().toISOString() });
    return {
      roomId: roomRef.id,
      sender: 'SYSTEM',
      senderUid: 'combat',
      senderName: 'Pemulihan',
      type: 'combat',
      tone: 'heal',
      text: `${char.name} memakai ${item.name}: mendapat ${amount} HP sementara.`,
      createdAt: Date.now(),
    };
  });
}

async function restParty(roomRef, isLong) {
  const snap = await roomRef.collection('characters').get();
  const batch = db.batch();
  snap.docs.forEach((d) => {
    const c = d.data();
    if (!c.name) return; // slot demo yang pahlawannya belum dipilih
    const max = Number(c.hpMax) || 1;
    batch.update(d.ref, {
      hp: isLong ? max : Math.min(max, (Number(c.hp) || 0) + Math.ceil(max / 2)),
      ...(Number(c.hp) <= 0 ? { status: 'Siaga' } : {}),
      skills: restSkills(c.skills, isLong),
      ...(isLong ? { tempHp: 0, ...(hasTrait(c, 'penuh-tekad') ? { inspiration: true } : {}) } : {}),
      updatedAt: new Date().toISOString(),
    });
  });
  await batch.commit();
  return {
    roomId: roomRef.id,
    sender: 'SYSTEM',
    senderUid: 'combat',
    senderName: 'Istirahat',
    type: 'combat',
    tone: 'heal',
    text: isLong ? 'Istirahat panjang: HP dan jatah skill kalian pulih penuh.' : 'Istirahat singkat: HP kalian pulih setengah.',
    createdAt: Date.now(),
  };
}

async function runGmTurn({
  roomRef,
  room,
  uid,
  slot,
  bundledMessages = [],
  directText = '',
  skillName = null,
  rollContext = null,
  combatEnding = null,
  freeAction = false,
  justTalk = false,
  talkTo = '',
  messageIdsToMark = [],
}) {
  const roomId = roomRef.id;
  await roomRef.update({ gmTyping: true, gmLockAt: Date.now() });
  const inCombat = Boolean(room.combat) && !combatEnding;

  try {
    const charDocs = await roomRef.collection('characters').get();
    // Hanya lembar yang sudah jadi (slot demo tanpa pahlawan dilewati)
    const chars = charDocs.docs.map((d) => d.data()).filter((c) => c.name && slotsOf(room).includes(c.slot));
    const primarySlot = parseSlot(slot);
    const actor = chars.find((c) => c.slot === primarySlot) || {
      slot: primarySlot,
      name: `Karakter ${primarySlot.slice(1)}`,
      skills: [],
    };
    const ready = chars.map((c) => c.slot);
    const otherSlot = nextSlot({ ...room, slots: slotsOf(room).filter((s) => ready.includes(s) || s === primarySlot) }, primarySlot);

    const msgSnap = await roomRef
      .collection('messages')
      .orderBy('createdAt', 'desc')
      .limit(50)
      .get();
    const recentMessages = msgSnap.docs.map((d) => d.data()).reverse();
    const campaign = campaignOf(room);
    const travel = campaign && room.story ? allowedLocations(chaptersOf(room), room.story) : null;
    const canTravel = (loc) => !travel || travel.includes(loc.id);
    const defaultDc = campaign?.DEFAULT_DC || 10;

    const roomUpdates = {
      gmTyping: false,
      ...(inCombat ? {} : { activeTurn: otherSlot }),
      updatedAt: new Date().toISOString(),
    };
    if (combatEnding) {
      roomUpdates.combat = null;
      roomUpdates.activeEncounter = null;
      roomUpdates.pendingRollRequest = null;
    }
    let foesToFight = [];

    let surprised = null;

    const extraMessages = [];
    /** Item yang sudah dikurangi sistem di giliran ini, supaya tag GM tidak menguranginya dua kali. */
    const spentItems = [];
    let itemChanges = [];
    let inspired = null;
    let storyTagText = '';
    let gmUnavailable = false;
    let usedSkillObj = null;

    // Build combined turn text from bundled player messages, direct text, or dice roll result
    const turnItems =
      bundledMessages.length > 0
        ? bundledMessages
        : directText
          ? [{ sender: primarySlot, senderName: actor.name, text: directText, skillName }]
          : [];

    // Detect @Skill usage across any bundled message
    for (const item of turnItems) {
      const itemSlot = parseSlot(item.sender);
      const itemActor = chars.find((c) => c.slot === itemSlot) || actor;
      const skillMatch = String(item.text || '').match(/@([A-Za-zÀ-ÿ0-9 ]+?)(?=\s|$|[.,!?])/);
      const targetSkillQuery = String(item.skillName || skillMatch?.[1] || '').trim().toLowerCase();
      if (targetSkillQuery && Array.isArray(itemActor.skills)) {
        const idx = itemActor.skills.findIndex(
          (s) =>
            targetSkillQuery.startsWith(s.name.toLowerCase()) ||
            s.name.toLowerCase().includes(targetSkillQuery)
        );
        if (idx >= 0) {
          usedSkillObj = { ...itemActor.skills[idx], actorName: itemActor.name, actorSlot: itemSlot };
          const role = classifySkill(usedSkillObj);
          // Serangan baru memakai jatah skill saat benar-benar dilancarkan di mode giliran
          if (!isHostileSkill(usedSkillObj) && usedSkillObj.uses > 0) {
            const healing = role === 'heal' ? await healOutsideCombat(roomRef, itemSlot, item.text, { skill: usedSkillObj }) : null;
            if (healing) extraMessages.push(healing);
            if (role !== 'heal') {
              await roomRef.collection('characters').doc(itemSlot).update({
                skills: spendSkill(itemActor.skills, usedSkillObj.id),
                updatedAt: new Date().toISOString(),
              });
            }
          }
        }
      }
      const usedItem = bagOf(room.items, itemSlot).find(
        (it) => (itemHeal(it) || itemTempHp(it)) && new RegExp(`(pakai|memakai|minum|gunakan)\\b.*${escapeRegExp(it.name)}`, 'i').test(String(item.text || ''))
      );
      if (usedItem && !inCombat) {
        const healing = await healOutsideCombat(roomRef, itemSlot, item.text, { item: usedItem });
        if (healing) {
          extraMessages.push(healing);
          spentItems.push(usedItem.name);
        }
      }
    }

    let latestTurnPrompt = '';
    if (rollContext) {
      const ruleHint = rollContext.isCrit
        ? 'BERHASIL dengan angka 20! Gambarkan keberhasilan yang istimewa, puji singkat, lalu lanjutkan cerita.'
        : rollContext.outcome === 'Gagal'
          ? 'Hasil GAGAL — terapkan prinsip Fail Forward: cerita wajib tetap maju dengan komplikasi ringan atau lucu (jangan buntu/game over).'
          : 'Hasil BERHASIL — ceritakan dampak positifnya secara sensorik dan visual (jangan sebut angka HP mentah musuh!).';
      latestTurnPrompt = `${rollContext.action ? `AKSI ASAL PEMAIN: ${rollContext.action}\n` : ''}TUJUAN LEMPARAN: ${rollContext.purpose || rollContext.check}.\n[${rollContext.actorName}] baru saja melempar dadu untuk uji "${rollContext.check}" (${rollContext.notation}): hasil dadu ${rollContext.kept}${rollContext.mod !== 0 ? (rollContext.mod > 0 ? `+${rollContext.mod}` : rollContext.mod) : ''} = TOTAL ${rollContext.total}${rollContext.dc === null ? '' : ` vs DC ${rollContext.dc}`} → ${rollContext.outcome.toUpperCase()} (${rollContext.note}). ${ruleHint}${rollContext.effect ? ` HASIL PASTI DARI SISTEM: ${rollContext.effect}` : ''} Ceritakan akibat langsung dari TUJUAN LEMPARAN di atas. DILARANG mengubahnya menjadi kejadian lain (misalnya menghindar dari jebakan) yang tidak sedang dilakukan pemain.`;
    } else if (combatEnding) {
      latestTurnPrompt = describeCombatEnding(combatEnding);
    } else {
      latestTurnPrompt = turnItems
        .map((it) => `[${it.senderName || it.sender}]: ${it.text}`)
        .join('\n');
    }

    if (inCombat) latestTurnPrompt = `${describeCombat(room.combat, chars, primarySlot)}\n${latestTurnPrompt}`;
    const combinedLower = latestTurnPrompt.toLowerCase();

    // Satu balasan GM paling banyak satu permintaan dadu, dan tidak pernah tepat setelah hasil dadu
    const mayRequestRoll = !rollContext && !combatEnding && !justTalk;
    const checksOwnRisk = mayRequestRoll && !inCombat && !(usedSkillObj && isHostileSkill(usedSkillObj));
    const risk = checksOwnRisk ? findRiskyAction(turnItems, chars) : null;
    const rollPolicy = justTalk
      ? TALK_POLICY
      : !mayRequestRoll
      ? 'JANGAN meminta lemparan dadu apa pun di balasan ini. Ceritakan akibatnya, lalu serahkan giliran ke pemain.'
      : freeAction
        ? FREE_ACTION_POLICY
        : risk
          ? requiredRollPolicy(risk)
          : 'Pakai [MINTA_ROLL] bila aksi pemain barusan bisa gagal DAN kegagalannya mengubah cerita, terutama aksi diam-diam, mengambil milik orang lain, menipu, atau membujuk; jangan menceritakan hasilnya sebelum dadu dilempar. Berjalan, mengobrol, melihat hal yang jelas, atau berbelanja harga normal tidak butuh dadu.';

    // Check location / spot movement keywords in player text (skip for pure dice roll turns)
    let movedLabel = '';
    if (!rollContext && !inCombat && !combatEnding) {
      // Hanya kalimat pemain (bukan catatan tarung), dan kata khas seperti "hutan" ikut dihitung bila ada kata pergi
      const playerSaid = turnItems.map((it) => String(it.text || '')).join('\n') || combinedLower;
      const dest = findTravel(playerSaid, (room.locations || []).filter(canTravel), {
        locationId: room.partyLocationId,
        spotName: room.partySpotName,
      });
      if (dest) {
        const loc = (room.locations || []).find((l) => l.id === dest.locationId);
        roomUpdates.partyLocationId = dest.locationId;
        roomUpdates.partySpotName = dest.spotName;
        movedLabel = dest.spotName ? `${dest.spotName} (${loc?.name || dest.locationId})` : loc?.name || dest.locationId;
      }
    }

    const isLembahSenja =
      /lembah\s*senja/i.test(String(room.worldName || '')) ||
      (room.locations || []).some((l) => l.id === 'desa-pajar');

    // GM melihat party sudah di tempat tujuan, supaya narasi, NPC, dan barang di sana cocok
    const roomForGm = movedLabel
      ? { ...room, partyLocationId: roomUpdates.partyLocationId, partySpotName: roomUpdates.partySpotName }
      : room;
    if (movedLabel) latestTurnPrompt += `\n(Sistem: posisi party di peta sekarang ${movedLabel}.)`;
    let gmText = await callGeminiGm(roomId, roomForGm, chars, recentMessages, latestTurnPrompt, rollPolicy);
    const usedGemini = Boolean(gmText);
    let forcedRoll = false;
    if (gmText && checksOwnRisk && !/\[ENCOUNTER:\s*monster/i.test(gmText) && !parseRollRequestTag(gmText, { chars })) {
      const missed = risk || narratedRisk(gmText, chars);
      if (missed) {
        // GM lupa meminta dadu: minta ditulis ulang sekali, lalu sistem yang memintanya
        const retry = await callGeminiGm(roomId, roomForGm, chars, recentMessages, latestTurnPrompt, requiredRollPolicy(missed));
        const doer = chars.find((c) => c.slot === missed.slot)?.name || missed.slot;
        gmText = retry && parseRollRequestTag(retry, { chars })
          ? retry
          : `Suasana mendadak tegang. ${doer} menahan napas dan bersiap ${missed.purpose}…\n${riskyTag(missed)}`;
        forcedRoll = true;
      }
    }
    const latestPlayerAction = turnItems.map((it) => `${it.senderName || it.sender}: ${it.text}`).join(' / ');

    const pushRollRequest = (request) => {
      const target = chars.find((c) => c.slot === request.player) || actor;
      roomUpdates.pendingRollRequest = request;
      extraMessages.push({
        roomId,
        sender: 'GM',
        senderUid: 'gm-system',
        senderName: 'Game Master',
        type: 'roll_request',
        text: `${target.name}, ${request.prompt.charAt(0).toLowerCase()}${request.prompt.slice(1)}`,
        rollRequest: request,
        createdAt: Date.now() + 20,
      });
    };
    /** Bujukan ke monster: siapa yang dibujuk, dadu, dan targetnya ditentukan aturan, bukan GM. */
    const attachPersuasion = (request) => {
      if (!['persuasi', 'menipu', 'intimidasi', 'penanganan-hewan'].includes(request.skillId)) return;
      const said = `${directText || latestPlayerAction} ${request.purpose}`;
      const goal = persuasionGoal(said, request.check);
      const lowered = said.toLowerCase();
      const foe = inCombat
        ? talkTarget(room.combat, request.player, said, talkTo)
        : (room.monsters || []).find((m) => m.hp > 0 && m.name && lowered.includes(m.name.toLowerCase()));
      const char = chars.find((c) => c.slot === request.player);
      if (!goal || !foe || !char) return;
      if (isGuardianMonster(room, foe.monsterId || foe.id, foe.hpMax)) return;
      const plan = persuasionCheck(char, monsterProfile({ id: foe.monsterId || foe.id, hpMax: foe.hpMax }), {
        goal,
        text: said,
        attitude: foe.attitude === 'kawan' ? 'kawan' : foe.attitude === 'damai' ? 'netral' : 'musuh',
        help: request.mode === 'adv',
      });
      Object.assign(request, {
        check: plan.check, skillId: plan.skill.id, stat: plan.skill.stat, notation: plan.notation, dc: plan.dc, mode: plan.mode,
        prompt: `Lempar D20 untuk ${plan.check} — ${request.purpose}.`,
        why: plan.mode === 'dis' ? 'Disadvantage: monsternya bermusuhan' : '',
        persuade: inCombat ? { foeKey: foe.key, goal } : { monsterId: foe.id, goal },
      });
    };
    const calmed = [];
    const askCheck = (check, dc, purpose, mode = 'normal') => {
      const request = parseRollRequestTag(`[MINTA_ROLL: ${primarySlot} | ${check} | auto | ${dc} | ${mode} | ${purpose}]`, {
        chars,
        actionText: latestPlayerAction,
      });
      if (request) attachPersuasion(request);
      if (request) pushRollRequest(request);
    };

    if (gmText) {
      gmText = useAraName(gmText);
      const locTag = gmText.match(/\[LOKASI:\s*([^\]]+)\]/i);
      const spotTag = gmText.match(/\[TITIK:\s*([^\]]+)\]/i);
      if ((locTag || spotTag) && !inCombat) {
        // Nama longgar; [TITIK] tanpa [LOKASI] memindahkan ke lokasi pemilik titik itu
        const here = (room.locations || []).find((l) => l.id === (roomUpdates.partyLocationId || room.partyLocationId));
        const found =
          (!locTag && spotTag && here ? findPlace(here.name, spotTag[1], [here]) : null) ||
          findPlace(locTag?.[1] || '', spotTag?.[1] || '', (room.locations || []).filter(canTravel));
        if (found) {
          roomUpdates.partyLocationId = found.locationId;
          roomUpdates.partySpotName = found.spotName || room.partySpotName;
        }
      }

      // Encounter tags
      const npcTag = gmText.match(/\[ENCOUNTER:\s*npc\s*\|\s*([^\]]+)\]/i);
      const monsterTag = gmText.match(/\[ENCOUNTER:\s*monster\s*\|\s*([^\]|]+?)(?:\s*[x×]\s*\d)?\s*(?:\|[^\]]*)?\]/i);
      const clearEncTag = /\[CLEAR_ENCOUNTER\]/i.test(gmText);
      const endsPeacefully = inCombat && clearEncTag && (!rollContext || rollContext.success);
      if (inCombat) {
        // Selama pertarungan hanya GM yang bisa mengakhirinya dengan damai; panggung diatur mesin giliran
        if (endsPeacefully) {
          roomUpdates.activeEncounter = null;
          roomUpdates.combat = null;
          roomUpdates.pendingRollRequest = null;
        }
      } else if (!combatEnding) {
        foesToFight = clearEncTag ? [] : parseMonsterEncounters(room, gmText, combinedLower);
        surprised = parseSurprise(gmText);
        if (clearEncTag) {
          roomUpdates.activeEncounter = null;
        } else if ((npcTag || monsterTag) && foesToFight.length === 0) {
          // Monster yang sudah bersahabat tampil sebagai teman bicara, tanpa pertarungan
          const resolved = npcTag
            ? resolveEncounterEntity(room, 'npc', npcTag[1].trim())
            : resolveEncounterEntity({ monsters: (room.monsters || []).filter((m) => m.attitude === 'kawan' || m.attitude === 'damai') }, 'monster', monsterTag[1].trim());
          if (resolved) roomUpdates.activeEncounter = resolved.encounter;
        }
      }

      // VFX & SFX tags
      const vfxTag = gmText.match(/\[VFX:\s*([a-zA-Z_-]+)\]/i);
      const sfxTag = gmText.match(/\[SFX:\s*([a-zA-Z_-]+)\]/i);
      if (vfxTag) {
        const vt = vfxTag[1].toLowerCase();
        roomUpdates.lastVfx = buildVfxEvent(vt, sfxTag ? sfxTag[1].toLowerCase() : vt);
        const curEnc = roomUpdates.activeEncounter !== undefined ? roomUpdates.activeEncounter : room.activeEncounter;
        if (curEnc && !inCombat && !combatEnding && (vt === 'stagger' || vt === 'stunned' || vt === 'magic')) {
          roomUpdates.activeEncounter = {
            ...curEnc,
            statusEffect: vt === 'magic' ? 'buffed' : vt,
          };
        }
      }

      // Permintaan dadu: hanya bila balasan ini memang boleh memintanya
      let rollRequest = mayRequestRoll && !endsPeacefully
        ? parseRollRequestTag(gmText, { chars, actionText: latestPlayerAction, defaultDc })
        : null;
      // Dadu milik pemain yang melakukan aksi: bila hanya satu pemain yang beraksi dan tidak menyebut rekannya
      const actors = [...new Set(turnItems.map((it) => parseSlot(it.sender)))];
      if (rollRequest && !inCombat && !freeAction && actors.length === 1 && rollRequest.player !== actors[0]) {
        const mate = chars.find((c) => c.slot === rollRequest.player);
        const said = turnItems.map((it) => String(it.text || '')).join(' ').toLowerCase();
        const nick = mate ? nicknameOf(mate.slot, chars) : null;
        const namesMate = mate && (said.includes(String(mate.name || '').toLowerCase()) || Boolean(nick?.test(said)));
        if (!namesMate) {
          const moved = parseRollRequestTag(gmText.replace(/\[MINTA_ROLL:\s*[^|\]]+/i, `[MINTA_ROLL: ${actors[0]} `), { chars, actionText: latestPlayerAction, defaultDc });
          if (moved) rollRequest = moved;
        }
      }
      if (rollRequest && room.solo && rollRequest.player !== 'K1') {
        rollRequest = parseRollRequestTag(gmText.replace(/\[MINTA_ROLL:\s*[^|\]]+/i, '[MINTA_ROLL: K1 '), { chars, actionText: latestPlayerAction, defaultDc }) || null;
      }
      if (rollRequest) {
        if (freeAction) rollRequest.player = primarySlot;
        attachPersuasion(rollRequest);
      }
      if (rollRequest && !inCombat && foesToFight.length === 0 && /\b(serang|menyerang|serangan|attack|tebas|tebasan)\b/i.test(rollRequest.check)) {
        // GM meminta dadu serangan tanpa membuka pertarungan: alihkan ke mode giliran
        const lowered = gmText.toLowerCase();
        const target = livingMonstersHere(room, roomUpdates.partyLocationId || room.partyLocationId).find((m) =>
          lowered.includes(String(m.name || '').toLowerCase())
        );
        if (target) foesToFight = [{ monster: target, count: 1 }];
      }
      if (foesToFight.length > 0) rollRequest = null;

      // Sikap monster berubah tanpa dadu (atau setelah bujukan di luar pertarungan berhasil)
      if (!rollRequest && !combatEnding && (!rollContext || (rollContext.success && !inCombat))) {
        const names = inCombat ? room.combat.foes : (room.monsters || []).map((m) => ({ key: m.id, name: m.name }));
        calmed.push(
          ...parseAttitudeTags(gmText, names).filter((c) => {
            const foe = inCombat ? room.combat.foes.find((f) => f.key === c.key) : null;
            return !isGuardianMonster(room, foe ? foe.monsterId : c.key, foe?.hpMax);
          })
        );
        if (!inCombat && calmed.length > 0) {
          roomUpdates.monsters = (room.monsters || []).map((m) => {
            const hit = calmed.find((c) => c.key === m.id);
            return hit && m.hp > 0 ? { ...m, revealed: true, attitude: hit.attitude } : m;
          });
        }
      }
      if (rollRequest) pushRollRequest(rollRequest);

      // Private GM Whisper tags ([BISIKAN: K1|K2|NamaKarakter | isi pesan khusus])
      let whisperIdx = 0;
      for (const wm of gmText.matchAll(/\[BISIKAN:\s*([^|\]\n]{1,40})\s*\|\s*([^\]]{3,900})\]/gi)) {
        const rawTarget = wm[1].trim().toLowerCase();
        // Cocokkan kode slot dulu (K1/K2/K3), lalu nama karakter
        let targetSlot =
          chars.find((c) => rawTarget === c.slot.toLowerCase() || rawTarget.startsWith(`${c.slot.toLowerCase()} `))?.slot ||
          chars.find((c) => String(c.name || '').trim() && rawTarget.includes(String(c.name).trim().toLowerCase()))?.slot ||
          null;
        const whisperBody = wm[2].trim();
        if (targetSlot && whisperBody) {
          const targetChar = chars.find((c) => c.slot === targetSlot);
          extraMessages.push({
            roomId,
            sender: 'GM',
            senderUid: 'gm-system',
            senderName: `Bisikan GM · ${targetChar?.name || targetSlot}`,
            type: 'whisper',
            recipientSlot: targetSlot,
            text: whisperBody,
            createdAt: Date.now() + 26 + whisperIdx,
          });
          whisperIdx += 1;
        }
      }

      // Quest tags
      const unlockTargets = [];
      const progressUpdates = [];
      const doneTargets = [];
      for (const m of gmText.matchAll(/\[BUKA_QUEST:\s*([^\]]+)\]/gi)) unlockTargets.push(m[1].trim());
      for (const m of gmText.matchAll(/\[PROGRES_QUEST:\s*([^|\]]+)\|\s*(\d+)\]/gi)) {
        progressUpdates.push({ target: m[1].trim(), progress: Number(m[2]) });
      }
      for (const m of gmText.matchAll(/\[SELESAI_QUEST:\s*([^\]]+)\]/gi)) doneTargets.push(m[1].trim());

      // Barang baru berpindah setelah dadunya dilempar
      itemChanges = rollRequest && (risk || forcedRoll) ? [] : parseItemChanges(gmText, primarySlot);
      inspired = gmText.match(/\[INSPIRASI:\s*(K1|K2|K3)/i)?.[1]?.toUpperCase() || null;

      const restTag = !inCombat && gmText.match(/\[ISTIRAHAT:\s*(singkat|pendek|panjang)\]/i);
      if (restTag) extraMessages.push(await restParty(roomRef, restTag[1].toLowerCase() === 'panjang'));

      storyTagText = gmText;
      gmText = stripStoryTags(stripRollProse(gmText))
        .split('\n')
        // Perubahan tas ditulis ulang oleh sistem; baris GM hanya tampil bila memuat hal lain
        .filter((line) => !/📦/.test(line) || /\bHP\b/i.test(line))
        .join('\n')
        .replace(/\[(ITEM|INSPIRASI):\s*[^\]\n]{1,120}\]/gi, '')
        .replace(/\[ISTIRAHAT:\s*[^\]\n]{1,40}\]/gi, '')
        .replace(/\[LOKASI:\s*[^\]\n]{1,120}\]/gi, '')
        .replace(/\[TITIK:\s*[^\]\n]{1,120}\]/gi, '')
        .replace(/\[ENCOUNTER:\s*[^\]\n]{1,120}\]/gi, '')
        .replace(/\[CLEAR_ENCOUNTER\]/gi, '')
        .replace(/\[(DAMAI|KAWAN|USIR):\s*[^\]\n]{1,80}\]/gi, '')
        .replace(/\[VFX:\s*[^\]\n]{1,60}\]/gi, '')
        .replace(/\[SFX:\s*[^\]\n]{1,60}\]/gi, '')
        .replace(/\[MINTA_ROLL:\s*[^\]\n]{1,400}\]/gi, '')
        .replace(/\[BISIKAN:\s*[^\]]{1,950}\]/gi, '')
        .replace(/\[BUKA_QUEST:\s*[^\]\n]{1,120}\]/gi, '')
        .replace(/\[PROGRES_QUEST:\s*[^\]\n]{1,120}\]/gi, '')
        .replace(/\[SELESAI_QUEST:\s*[^\]\n]{1,120}\]/gi, '')
        .replace(/^\s*\n+/g, '')
        .replace(/\n{3,}/g, '\n\n')
        .trim();

      // Safety-net discovery & encounter triggers when Gemini mentions NPCs/Monsters or Lembah Senja milestones
      if (isLembahSenja) {
        const combined = `${combinedLower} ${gmText.toLowerCase()}`;
        if (
          roomUpdates.partySpotName === 'Menara Bintang' ||
          /menara bintang|terima.*misi|bantu.*bagas|ikut.*bagas|siap.*bantu|selidiki.*bintang fajar/i.test(combinedLower)
        ) {
          unlockTargets.push('q-menara');
        }
        if (/3 kunci cahaya|tiga kunci cahaya|sketsa.*kunci|lensa bulan.*prisma senja/i.test(combined)) {
          unlockTargets.push('q-kunci');
        }
        if (
          roomUpdates.partySpotName === 'Bengkel Jam Raka' ||
          roomUpdates.partyLocationId === 'pulau-mercusuar-tua' ||
          /bengkel jam raka|buku catatan raka|diari penjaga pertama|pulau mercusuar tua/i.test(combined)
        ) {
          unlockTargets.push('q-mercusuar');
        }
      }

      if (roomUpdates.activeEncounter === undefined && !clearEncTag && !inCombat && foesToFight.length === 0) {
        for (const npc of room.npcs || []) {
          if (npc.name && new RegExp(`\\b${npc.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(gmText)) {
            roomUpdates.activeEncounter = {
              kind: 'npc',
              id: npc.id,
              name: npc.name,
              subtitle: npc.role || 'Tokoh NPC',
              imageAssetId: npc.imageAssetId || '',
              statusEffect: 'normal',
            };
            if (!roomUpdates.lastVfx) roomUpdates.lastVfx = buildVfxEvent('talk', 'talk', npc.name.toUpperCase());
            break;
          }
        }
      }

      const qRes = applyQuestUpdates(room.quests || [], {
        unlocks: unlockTargets,
        progresses: progressUpdates,
        dones: doneTargets,
      });
      if (qRes.changed) roomUpdates.quests = qRes.quests;
      if (!gmText) gmText = 'Suasana hening sejenak. Apa yang ingin kalian lakukan?';
    } else if (combatEnding) {
      roomUpdates.lastVfx =
        combatEnding.result === 'defeat'
          ? buildVfxEvent('stagger', 'fumble', 'TUMBANG…')
          : buildVfxEvent('magic', 'quest', combatEnding.result === 'peace' ? 'DAMAI!' : 'MENANG!');
      gmText =
        combatEnding.result === 'peace'
          ? `Ketegangan mencair. ${combatEnding.calmed
              .map((f) =>
                f.calm === 'kawan'
                  ? `${f.name} mendekat perlahan dan memilih berdiri di pihak kalian`
                  : f.calm === 'kabur'
                    ? `${f.name} mundur dan menghilang di balik kabut`
                    : `${f.name} menurunkan kewaspadaannya dan membiarkan kalian lewat`
              )
              .join(', sementara ')}. Suasana kembali tenang. Apa yang ingin kalian lakukan sekarang?`
          : combatEnding.result === 'victory'
          ? `${combatEnding.foes.join(' dan ')} ambruk, dan debu pertarungan perlahan mereda. ${combatEnding.finalBlow?.strong ? `Serangan ${combatEnding.finalBlow.skill} dari ${combatEnding.finalBlow.name} menjadi penentunya! ${combatEnding.finalBlow.name}, ceritakan bagaimana kerennya serangan terakhirmu itu.` : 'Kalian berhasil!'} Setelah itu, apa yang ingin kalian lakukan?`
          : `Pandangan kalian menggelap… lalu perlahan kembali terang. Kalian tersadar di tempat yang lebih aman, tubuh masih nyeri, dan musuh tadi sudah pergi. Entah siapa yang menyeret kalian ke sini. Apa yang ingin kalian lakukan sekarang?`;
    } else if (inCombat) {
      if (rollContext) {
        gmText =
          rollContext.effect ||
          (rollContext.success
            ? `Aksi ${rollContext.actorName} berhasil! Musuh kehilangan keseimbangan dan celah terbuka lebar.`
            : `Aksi ${rollContext.actorName} belum berhasil. Musuh kembali bersiaga dan bersiap membalas.`);
      } else {
        const foe = talkTarget(room.combat, primarySlot, directText, talkTo);
        if (justTalk) {
          const { persuasion } = monsterProfile({ id: foe?.monsterId, hpMax: foe?.hpMax });
          gmText = `${foe?.name || 'Musuh itu'} menahan langkah dan memperhatikan ${actor.name}. Dari sikapnya terlihat ia ${persuasion.nature}. Mungkin ${persuasion.likes[0]} bisa menyentuhnya.`;
        } else {
          gmText = `${actor.name} mencoba cara lain di tengah pertarungan. Musuh menatap curiga, belum jelas bagaimana reaksinya…`;
          askCheck('Lincah (Aksi Bebas)', 10, directText.slice(0, 120) || 'aksi bebas');
        }
      }
    } else if (rollContext) {
      // Gemini tidak menjawab setelah dadu: hasil dadu tetap diumumkan apa adanya
      const rc = rollContext;
      roomUpdates.lastVfx = rc.success
        ? buildVfxEvent('magic', rc.isCrit ? 'crit' : 'magic', `${rc.check.toUpperCase()} BERHASIL (${rc.total})`)
        : buildVfxEvent('stagger', rc.isFumble ? 'fumble' : 'stagger', `${rc.check.toUpperCase()} GAGAL (${rc.total})`);
      gmText = rc.success
        ? `${rc.actorName} berhasil (${rc.check} ${rc.total}${rc.dc === null ? '' : ` vs DC ${rc.dc}`}): ${rc.purpose || 'aksinya'} berjalan sesuai harapan. GM akan menceritakan detailnya di balasan berikutnya. Apa yang kalian lakukan sekarang?`
        : `${rc.actorName} gagal (${rc.check} ${rc.total}${rc.dc === null ? '' : ` vs DC ${rc.dc}`}): ${rc.purpose || 'aksinya'} belum berhasil. Kalian masih aman dan bisa mencoba cara lain. Apa rencana kalian?`;
    } else {
      // Tanpa jawaban Gemini, jangan mengarang cerita: aksi tetap di antrean untuk dikirim ulang
      gmUnavailable = true;
      gmText = '⚠️ GM belum bisa menjawab (Gemini tidak merespons). Aksi kalian belum diproses: kirim lagi sebentar lagi.';
    }

    itemChanges = itemChanges.filter((c) => c.qty > 0 || !spentItems.some((name) => name.toLowerCase().includes(c.name.toLowerCase())));
    // Monster yang dikalahkan atau ditaklukkan di pertarungan ini (untuk EXP dan adegan cerita)
    const beaten = combatEnding?.result === 'victory' || combatEnding?.result === 'peace' ? combatEnding.beaten || [] : [];
    const calmedIds = [
      ...(combatEnding?.calmedIds || []),
      ...(!inCombat && !combatEnding ? calmed.map((c) => c.key) : []),
    ];
    const peacefulOutside = !inCombat && !combatEnding ? calmed.map((c) => (room.monsters || []).find((m) => m.id === c.key)).filter((m) => m && !isPeaceful(m)) : [];
    const runStory = !gmUnavailable && (itemChanges.length > 0 || inspired || beaten.length > 0 || peacefulOutside.length > 0 || (campaign && room.story && !room.story.finished));
    let storyResult = null;
    if (runStory) {
      const news = await withCombatState(roomRef, (state) => {
        // Perubahan quest dari tag GM ikut dihitung di sini supaya tidak saling menimpa
        if (roomUpdates.quests) {
          state.room.quests = roomUpdates.quests;
          delete roomUpdates.quests;
        }
        storyResult = applyStoryTurn(state, {
          gmText: storyTagText,
          itemChanges,
          defeated: [
            ...beaten,
            ...peacefulOutside.map((m) => ({ id: m.id, name: m.name, count: 1, hpMax: m.hpMax })),
          ],
          calmed: calmedIds,
          locationId: roomUpdates.partyLocationId || room.partyLocationId,
          applyQuests: (quests, actions) => applyQuestUpdates(quests, actions).quests,
        });
        const lines = [...storyResult.lines];
        // Inspirasi tidak menumpuk: bila sudah punya, jatahnya untuk rekan
        const heir = inspired && [inspired, ...ALL_SLOTS.filter((s) => s !== inspired)].find((s) => state.chars[s] && !state.chars[s].inspiration);
        if (heir) {
          state.chars[heir].inspiration = true;
          lines.push(`★ ${state.chars[heir].name} mendapat Inspirasi Heroik: boleh melempar ulang satu D20 yang gagal.`);
        }
        if (storyResult.finished) state.room.lastVfx = buildVfxEvent('magic', 'quest', 'PETUALANGAN TAMAT!');
        else if (storyResult.chapterDone) state.room.lastVfx = buildVfxEvent('magic', 'quest', `BAB ${storyResult.chapterDone.num} SELESAI!`);
        return lines;
      });
      if (storyResult?.chapterDone || storyResult?.finished) delete roomUpdates.lastVfx;
      for (const text of news) {
        extraMessages.push({
          roomId, sender: 'SYSTEM', senderUid: 'combat', senderName: /EXP|Lv /.test(text) ? 'EXP' : /BAB|Adegan|TAMAT/.test(text) ? 'Cerita' : 'Tas', type: 'combat', tone: 'item', text, after: true, createdAt: Date.now(),
        });
      }
    }

    const batch = db.batch();
    // Narasi GM selalu tampil setelah log pertarungan yang baru saja tersimpan
    const nowMs = Math.max(Date.now(), (Number(recentMessages.at(-1)?.createdAt) || 0) + 10);
    if (!gmUnavailable) {
      for (const mid of messageIdsToMark) {
        batch.update(roomRef.collection('messages').doc(mid), { sentToGm: true });
      }
    } else {
      delete roomUpdates.activeTurn;
    }
    const isAfter = (em) => em.after || em.type === 'whisper' || em.type === 'roll_request';
    const preMessages = extraMessages.filter((em) => !isAfter(em));
    const postMessages = extraMessages.filter(isAfter).map(({ after: _after, ...em }) => em);
    for (let i = 0; i < preMessages.length; i++) {
      batch.set(roomRef.collection('messages').doc(), {
        ...preMessages[i],
        createdAt: nowMs + i * 15,
      });
    }
    const gmCreatedAt = nowMs + preMessages.length * 15 + 10;
    batch.set(
      roomRef.collection('messages').doc(),
      gmUnavailable
        ? { roomId, sender: 'SYSTEM', senderUid: 'gm-system', senderName: 'Sistem', type: 'combat', tone: 'item', ooc: true, text: gmText, createdAt: gmCreatedAt }
        : { roomId, sender: 'GM', senderUid: 'gm-system', senderName: 'Game Master', type: 'chat', text: gmText, createdAt: gmCreatedAt }
    );
    for (let i = 0; i < postMessages.length; i++) {
      batch.set(roomRef.collection('messages').doc(), {
        ...postMessages[i],
        createdAt: gmCreatedAt + 20 + i * 15,
      });
    }
    // Pertarungan dibuka setelah narasi GM tersimpan supaya urutan chat tetap runtut
    if (foesToFight.length > 0) roomUpdates.gmTyping = true;
    batch.update(roomRef, roomUpdates);
    await batch.commit();
    if (foesToFight.length > 0) {
      await withCombatState(roomRef, (state) => {
        state.now = Math.max(state.now, gmCreatedAt + 20 + postMessages.length * 15);
        startCombat(state, foesToFight, { shieldedIds: shieldedMonsterIds(state.room), surprised });
        state.room.lastVfx = buildVfxEvent('alert', 'alert', 'PERTARUNGAN!');
        state.room.gmTyping = false;
      });
    }

    return { text: gmText, usedGemini, calmed: inCombat ? calmed : [] };
  } catch (innerErr) {
    await roomRef
      .update({
        gmTyping: false,
        gmLockAt: 0,
        ...(combatEnding ? { combat: null, activeEncounter: null, pendingRollRequest: null } : {}),
      })
      .catch(() => {});
    throw innerErr;
  }
}

/** Narasi penutup setelah menang/kalah, lalu room kembali ke mode cerita biasa. */
async function narrateCombatEnding(roomRef, uid, ending) {
  const snap = await roomRef.get();
  await runGmTurn({ roomRef, room: snap.data(), uid, slot: ending.finalBlow?.slot || 'K1', combatEnding: ending });
}

function endingFrom(state) {
  if (!state.ended) return null;
  return {
    result: state.ended,
    foes: state.room.combat.foes.filter((f) => !f.calm).map((f) => f.name),
    calmed: state.room.combat.foes.filter((f) => f.calm).map((f) => ({ name: f.name, calm: f.calm })),
    // Monster yang dikalahkan atau ditaklukkan, dikelompokkan per jenis (untuk EXP dan adegan)
    beaten: Object.values(
      state.room.combat.foes
        .filter((f) => f.hp <= 0 || f.calm)
        .reduce((acc, f) => {
          const id = f.monsterId;
          acc[id] = acc[id] || { id, name: f.name.replace(/\s+[A-Z0-9]$/, ''), count: 0, hpMax: f.hpMax };
          acc[id].count += 1;
          return acc;
        }, {})
    ),
    calmedIds: [...new Set(state.room.combat.foes.filter((f) => f.calm).map((f) => f.monsterId))],
    finalBlow: state.finalBlow
      ? { ...state.finalBlow, name: state.chars[state.finalBlow.slot]?.name || '', strong: isStrongFoe(state.room, state.finalBlow) }
      : null,
  };
}

/** Setelah aksi bebas dinarasikan GM, giliran diteruskan (kecuali GM masih menunggu dadu). */
async function resumeCombat(roomRef, uid, { calmed = [], usedAction = false, persuasion = null } = {}) {
  const ending = await withCombatState(roomRef, (state) => {
    if (state.room.combat) calmed.forEach((c) => pacify(state, c.key, c.attitude));
    if (!state.ended) endFreeAction(state, { usedAction });
    const end = endingFrom(state);
    if (end) lockGm(state);
    return end && { ...end, persuasion };
  });
  if (ending) await narrateCombatEnding(roomRef, uid, ending);
}

function assertCanAct(room, uid, deviceId, slot) {
  if (!canActForSlot(room, uid, deviceId, slot)) {
    const err = new Error(`Karakter ${slot} sedang dimainkan perangkat lain.`);
    err.status = 403;
    throw err;
  }
  if (isGmBusy(room)) throw new CombatError('GM sedang menulis. Tunggu sebentar…');
}

app.post('/api/dice/roll', requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    const roomId = String(req.body?.roomId || '');
    const slot = parseSlot(req.body?.slot);
    const deviceId = String(req.body?.deviceId || '').trim().slice(0, 120);
    const requestId = String(req.body?.requestId || '');
    const riderIds = Array.isArray(req.body?.riderIds) ? req.body.riderIds.map(String).slice(0, 10) : [];
    const roomRef = await assertMemberCached(roomId, uid);

    // Notasi, mode, dan DC selalu diambil dari permintaan GM di server, bukan dari perangkat pemain
    const out = await withCombatState(roomRef, (state) => {
      assertCanAct(state.room, uid, deviceId, slot);
      const request = requestFor(state.room, slot);
      if (requestId && request && requestId !== request.id) throw new CombatError('Lemparan ini sudah selesai.');
      const result = playRequest(state, slot, {
        riderIds,
        spare: Boolean(req.body?.spare),
        decision: String(req.body?.decision || ''),
        uid,
      });
      const ending = endingFrom(state);
      if (result.rollContext || ending) lockGm(state);
      return { ...result, ending };
    });

    if (out.rollContext && out.ending) {
      await narrateCombatEnding(roomRef, uid, { ...out.ending, persuasion: out.rollContext });
    } else if (out.rollContext) {
      const fresh = (await roomRef.get()).data();
      await runGmTurn({ roomRef, room: fresh, uid, slot, rollContext: out.rollContext });
      if (fresh.combat) await resumeCombat(roomRef, uid, { usedAction: true });
    } else if (out.ending) {
      await narrateCombatEnding(roomRef, uid, out.ending);
    }

    return res.json({ roll: out.roll, held: Boolean(out.held) });
  } catch (err) {
    if (!err.status) console.error('dice roll error:', err);
    return res.status(err.status || 500).json({ error: err.message || 'Gagal melempar dadu.' });
  }
});

app.post('/api/combat/action', requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    const roomId = String(req.body?.roomId || '');
    const slot = parseSlot(req.body?.slot);
    const deviceId = String(req.body?.deviceId || '').trim().slice(0, 120);
    const action = req.body?.action || {};
    const type = String(action.type || '');
    const text = String(action.text || '').trim().slice(0, 600);
    const roomRef = await assertMemberCached(roomId, uid);

    if (type === 'finish') {
      // Jaring pengaman bila server terputus tepat setelah musuh terakhir tumbang
      const ending = await withCombatState(roomRef, (state) => {
        assertCanAct(state.room, uid, deviceId, slot);
        const { combat } = state.room;
        if (!['victory', 'defeat', 'peace'].includes(combat?.phase)) throw new CombatError('Pertarungan belum selesai.');
        lockGm(state);
        return {
          result: combat.phase,
          foes: combat.foes.filter((f) => !f.calm).map((f) => f.name),
          calmed: combat.foes.filter((f) => f.calm).map((f) => ({ name: f.name, calm: f.calm })),
          finalBlow: null,
        };
      });
      await narrateCombatEnding(roomRef, uid, ending);
      return res.json({ ok: true });
    }

    if (type === 'free') {
      if (!text) return res.status(400).json({ error: 'Tulis dulu aksi yang ingin kamu coba.' });
      const voice = await storeVoiceNote(roomRef, slot, uid, action.voice);
      const talkTo = String(action.targetKey || '');
      const intent = String(action.goal || '');
      const justTalk = intent === 'bicara';
      // Bujukan langsung memakai dadu resmi; pertanyaan biasa dijawab GM tanpa dadu
      const goal = ['damai', 'kawan', 'kabur'].includes(intent)
        ? intent
        : justTalk || intent === 'aksi' || /\?\s*$/.test(text)
          ? null
          : persuasionGoal(text);
      const asked = await withCombatState(roomRef, (state) => {
        assertCanAct(state.room, uid, deviceId, slot);
        beginFreeAction(state, slot, { talk: justTalk });
        state.messages.push({
          sender: slot,
          senderUid: uid,
          senderName: state.chars[slot]?.name || slot,
          type: 'chat',
          text,
          ...(voice ? { voice } : {}),
          sentToGm: true,
        });
        const foe = goal && talkTarget(state.room.combat, slot, text, talkTo);
        if (foe) {
          beginPersuasion(state, slot, foe, goal, text);
          return true;
        }
        lockGm(state);
        return false;
      });
      if (asked) return res.json({ ok: true });
      const fresh = (await roomRef.get()).data();
      const turn = await runGmTurn({ roomRef, room: fresh, uid, slot, directText: text, freeAction: true, justTalk, talkTo });
      await resumeCombat(roomRef, uid, { calmed: turn.calmed, usedAction: turn.calmed.length > 0 });
      return res.json({ ok: true });
    }

    const ending = await withCombatState(roomRef, (state) => {
      assertCanAct(state.room, uid, deviceId, slot);
      takeAction(state, slot, {
        type,
        skillId: String(action.skillId || ''),
        itemId: String(action.itemId || ''),
        targetKey: String(action.targetKey || ''),
        x: action.x,
        y: action.y,
        bonus: Boolean(action.bonus),
        accept: Boolean(action.accept),
      });
      const end = endingFrom(state);
      if (end) lockGm(state);
      return end;
    });
    if (ending) await narrateCombatEnding(roomRef, uid, ending);
    return res.json({ ok: true });
  } catch (err) {
    if (!err.status) console.error('combat action error:', err);
    return res.status(err.status || 500).json({ error: err.message || 'Aksi pertarungan gagal.' });
  }
});

app.post('/api/gm/reply', requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    const roomId = String(req.body?.roomId || '');
    const slot = parseSlot(req.body?.slot);
    const deviceId = String(req.body?.deviceId || '').trim().slice(0, 80);
    const messageText = String(req.body?.text || '').trim().slice(0, 2000);
    const skillName = req.body?.skillName ? String(req.body.skillName).trim() : null;
    const messageIds = Array.isArray(req.body?.messageIds)
      ? req.body.messageIds.map((id) => String(id || '').trim()).filter(Boolean).slice(0, 25)
      : [];

    const { ref: roomRef, data: room } = await assertRoomMember(roomId, uid);

    if (!canDeviceControlGm(room, uid, deviceId, slot)) {
      return res.status(403).json({ error: 'Hanya Admin atau K1 yang dapat mengirim aksi ke GM.' });
    }

    // Atomic anti-double-input lock so two clicks or concurrent requests cannot trigger duplicate GM replies
    let locked = false;
    try {
      await db.runTransaction(async (tx) => {
        const snap = await tx.get(roomRef);
        const cur = snap.data() || {};
        if (isGmBusy(cur)) throw new CombatError('GM sedang memproses aksi sebelumnya. Tunggu sebentar…');
        if (cur.combat) throw new CombatError('Sedang bertarung. Pilih aksi lewat panel giliran.');
        if (cur.pendingRollRequest) {
          throw new CombatError(`Cerita menunggu lemparan dadu ${cur.pendingRollRequest.check}.`);
        }
        tx.update(roomRef, { gmTyping: true, gmLockAt: Date.now() });
      });
      locked = true;
    } catch (lockErr) {
      return res.status(lockErr.status || 409).json({ error: lockErr.message || 'GM sedang sibuk.' });
    }

    let bundledMessages = [];
    let idsToMark = [];

    try {
      if (messageIds.length > 0) {
        const docs = await Promise.all(
          messageIds.map((id) => roomRef.collection('messages').doc(id).get())
        );
        bundledMessages = docs
          .filter((d) => d.exists)
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((m) => m.sentToGm !== true)
          .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
        idsToMark = bundledMessages.map((m) => m.id);
        if (bundledMessages.length === 0) {
          await roomRef.update({ gmTyping: false, gmLockAt: 0 }).catch(() => {});
          return res.json({ ok: true, alreadySent: true });
        }
      }

      const out = await runGmTurn({
        roomRef,
        room,
        uid,
        slot: bundledMessages.length > 0 ? bundledMessages[bundledMessages.length - 1].sender : slot,
        bundledMessages,
        directText: messageText,
        skillName,
        messageIdsToMark: idsToMark,
      });

      return res.json({ ok: true, text: out.text, usedGemini: out.usedGemini });
    } catch (turnErr) {
      if (locked) {
        await roomRef.update({ gmTyping: false, gmLockAt: 0 }).catch(() => {});
      }
      throw turnErr;
    }
  } catch (err) {
    console.error('gm reply error:', err);
    return res.status(err.status || 500).json({ error: err.message || 'GM sedang mengalami gangguan.' });
  }
});

app.post('/api/character/parse-sheet', requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    const roomId = String(req.body?.roomId || '');
    const fileName = String(req.body?.fileName || 'character-sheet.png').slice(0, 120);
    const dataUrl = String(req.body?.dataUrl || '');
    if (roomId) {
      await assertRoomMember(roomId, uid);
    }

    const { apiKey, preferredModel } = await getGeminiConfigForRoom(roomId);
    if (apiKey && dataUrl.startsWith('data:')) {
      const m = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
      if (m) {
        try {
          const visionModel = preferredModel || 'gemini-2.5-flash';
          const resp = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(visionModel)}:generateContent`,
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': apiKey,
              },
              body: JSON.stringify({
                contents: [
                  {
                    role: 'user',
                    parts: [
                      {
                        text: 'Baca character sheet DnD 5e ini dan kembalikan JSON murni dengan kunci: name, race (tepat salah satu dari: Dragonborn, Dwarf, Elf, Gnome, Goliath, Halfling, Manusia, Orc, Tiefling), className (tepat salah satu dari: Barbarian, Bard, Cleric, Druid, Fighter, Monk, Paladin, Ranger, Rogue, Sorcerer, Warlock, Wizard), level (number), stats ({str,dex,con,int,wis,cha}), hp (number), hpMax (number), ac (number), speed, background, personality, equipmentNote, skills (array string nama skill/mantra, terjemahkan namanya ke Bahasa Indonesia). Gunakan Bahasa Indonesia untuk deskripsi.',
                      },
                      { inline_data: { mime_type: m[1], data: m[2] } },
                    ],
                  },
                ],
                generationConfig: { responseMimeType: 'application/json' },
              }),
            }
          );
          if (resp.ok) {
            const out = await resp.json();
            const parts = out?.candidates?.[0]?.content?.parts || [];
            const txt = (
              parts.filter((p) => typeof p?.text === 'string' && !p.thought).map((p) => p.text).join('') ||
              parts.filter((p) => typeof p?.text === 'string').map((p) => p.text).join('')
            ).trim();
            if (txt) {
              const parsed = JSON.parse(txt);
              return res.json({ parsed, source: 'gemini-vision', fieldsCount: 14 });
            }
          }
        } catch (visionErr) {
          console.warn('Gemini vision fallback:', visionErr?.message);
        }
      }
    }

    // Structured AI sheet extraction template (editable inline by player)
    const guessedName = fileName
      .replace(/\.[^.]+$/, '')
      .replace(/[_-]+/g, ' ')
      .trim();
    const displayName =
      guessedName && !/sheet|character|scan|img|photo|screenshot/i.test(guessedName)
        ? guessedName
            .split(' ')
            .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
            .join(' ')
            .slice(0, 40)
        : 'Lyra Valen';

    return res.json({
      source: 'interactive-preview',
      fieldsCount: 14,
      parsed: {
        name: displayName,
        race: 'Manusia',
        className: 'Wizard',
        level: 3,
        stats: { str: 8, dex: 13, con: 12, int: 17, wis: 12, cha: 10 },
        hp: 16,
        hpMax: 16,
        ac: 12,
        speed: '9 m',
        background:
          'Dibesarkan di perpustakaan menara Arcanum. Meninggalkan rumah untuk mencari buku mantra gurunya yang dicuri.',
        personality: 'Penasaran, sopan, takut gelap',
        equipmentNote: 'Tongkat sihir, buku mantra, ramuan ×1',
        skillNames: ['Panah Sihir', 'Bola Api', 'Perisai Sihir', 'Sihir Tidur'],
      },
    });
  } catch (err) {
    console.error('parse-sheet error:', err);
    return res.status(err.status || 500).json({ error: err.message || 'Gagal membaca character sheet.' });
  }
});

// Static frontend (no-cache on index.html so updated bundles load immediately on refresh)
const distDir = path.join(__dirname, 'dist');
app.use(
  express.static(distDir, {
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('index.html')) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      }
    },
  })
);
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  const indexFile = path.join(distDir, 'index.html');
  if (fs.existsSync(indexFile)) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    return res.sendFile(indexFile);
  }
  return res.status(404).send('Build belum tersedia.');
});

const port = Number(process.env.PORT) || 8080;
const host = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';
app.listen(port, host, () => {
  console.log(`Server berjalan di http://localhost:${port}`);
});
