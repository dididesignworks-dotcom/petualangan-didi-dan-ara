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
} from './campaigns/lembahSenja.js';
import { LEMBAH_SENJA_GM_RULES } from './campaigns/gmRules.js';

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

function parseNotation(raw) {
  const clean = String(raw || '1d20')
    .toLowerCase()
    .replace(/\s+/g, '');
  const m = clean.match(/^(\d{1,2})d(\d{1,3})([+-]\d{1,3})?$/);
  if (!m) {
    return { count: 1, sides: 20, mod: 0, normalized: '1d20' };
  }
  const count = Math.min(Math.max(parseInt(m[1], 10), 1), 10);
  const sides = Math.min(Math.max(parseInt(m[2], 10), 2), 100);
  const mod = m[3] ? parseInt(m[3], 10) : 0;
  const modStr = mod === 0 ? '' : mod > 0 ? `+${mod}` : `${mod}`;
  return { count, sides, mod, normalized: `${count}d${sides}${modStr}` };
}

function rollDiceServer(notation, mode = 'normal') {
  const { count, sides, mod, normalized } = parseNotation(notation);
  const effectiveMode =
    count === 1 && sides === 20 && (mode === 'adv' || mode === 'dis')
      ? mode
      : 'normal';

  let dice = [];
  let kept = 0;
  if (effectiveMode !== 'normal') {
    const a = crypto.randomInt(1, sides + 1);
    const b = crypto.randomInt(1, sides + 1);
    dice = [a, b];
    kept = effectiveMode === 'adv' ? Math.max(a, b) : Math.min(a, b);
  } else {
    for (let i = 0; i < count; i++) {
      dice.push(crypto.randomInt(1, sides + 1));
    }
    kept = dice.reduce((acc, v) => acc + v, 0);
  }
  const total = kept + mod;
  const isCrit = count === 1 && sides === 20 && kept === 20;
  const isFumble = count === 1 && sides === 20 && kept === 1;
  return {
    notation: normalized,
    sides,
    count,
    mod,
    mode: effectiveMode,
    dice,
    kept,
    total,
    isCrit,
    isFumble,
  };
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
    batch.set(roomRef, roomDoc);
    batch.set(db.collection('roomSecrets').doc(roomId), {
      roomId,
      code: finalCode,
      pinHash,
      pinSalt: salt,
      ownerId: uid,
      createdAt: roomDoc.createdAt,
    });
    batch.set(roomRef.collection('characters').doc('K1'), k1Doc);
    batch.set(roomRef.collection('characters').doc('K2'), k2Doc);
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
    let slot = room.ownerId === uid ? 'K1' : 'K2';

    if (!members.includes(uid)) {
      if (members.length >= 2) {
        return res.status(403).json({ error: 'Room ini sudah penuh (maksimal 2 pemain).' });
      }
      members.push(uid);
      await roomRef.update({
        memberUids: members,
        updatedAt: new Date().toISOString(),
      });
      // Assign K2 ownership to second player
      const k2Ref = roomRef.collection('characters').doc('K2');
      await k2Ref.set({ ownerId: uid, updatedAt: new Date().toISOString() }, { merge: true });
      slot = 'K2';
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
    };
  });
}

app.post('/api/rooms/claim-slot', requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    const roomId = String(req.body?.roomId || '').trim();
    const slot = req.body?.slot === 'K2' ? 'K2' : req.body?.slot === 'K1' ? 'K1' : null;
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

      // Release any other slot previously held by this exact (uid, deviceId)
      const otherSlot = slot === 'K1' ? 'K2' : 'K1';
      if (
        claims[otherSlot] &&
        claims[otherSlot].uid === uid &&
        claims[otherSlot].deviceId === deviceId
      ) {
        claims[otherSlot] = null;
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
    const slotParam = req.body?.slot === 'K1' || req.body?.slot === 'K2' ? req.body.slot : null;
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

      for (const sl of ['K1', 'K2']) {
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

app.post('/api/messages/send', requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    const roomId = String(req.body?.roomId || '').trim();
    const slot = req.body?.slot === 'K2' ? 'K2' : 'K1';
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

    const charSnap = await roomRef.collection('characters').doc(slot).get();
    const charData = charSnap.exists ? charSnap.data() : { name: slot === 'K1' ? 'Karakter 1' : 'Karakter 2' };

    const msgPayload = {
      roomId,
      sender: slot,
      senderUid: uid,
      senderName: charData.name || slot,
      type: 'chat',
      text,
      ...(skillName ? { skillName } : {}),
      sentToGm: false,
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

app.post('/api/messages/mark-ooc', requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    const roomId = String(req.body?.roomId || '').trim();
    const deviceId = String(req.body?.deviceId || '').trim().slice(0, 80);
    const slot = req.body?.slot === 'K2' ? 'K2' : req.body?.slot === 'K1' ? 'K1' : '';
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
      batch.update(roomRef.collection('messages').doc(id), { sentToGm: true });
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

    if (req.body?.clearEncounter) {
      patch.activeEncounter = null;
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
            hp: m.hp,
            hpMax: m.hpMax,
            ac: m.ac,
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

const FAST_STABLE_FLASH_MODELS = [
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-flash-latest',
];

async function invokeSingleGeminiModel(
  apiKey,
  model,
  { systemInstruction, prompt, maxOutputTokens, temperature, thinkingMode = 'off', timeoutMs = 12000 }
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
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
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
  { systemInstruction, prompt, maxOutputTokens = 720, temperature = 0.82, preferredModel = '' }
) {
  // 1. Try fast, stable Flash models FIRST with zero model-listing overhead
  const primarySet = new Set();
  const isPreferredFast =
    preferredModel &&
    (/^(gemini-2\.5-flash|gemini-2\.5-flash-lite|gemini-flash-latest|gemini-flash-lite-latest)$/i.test(preferredModel));
  if (isPreferredFast) primarySet.add(preferredModel);
  FAST_STABLE_FLASH_MODELS.forEach((m) => primarySet.add(m));

  const tryModels = async (modelList) => {
    let lastError = 'Gemini tidak merespons.';
    let authFatal = false;
    for (const model of modelList) {
      let attempt = await invokeSingleGeminiModel(apiKey, model, {
        systemInstruction,
        prompt,
        maxOutputTokens,
        temperature,
        thinkingMode: 'off',
        timeoutMs: 12000,
      });

      // If model rejects thinkingLevel, try thinkingBudget: 0 or default without thinkingConfig
      if (!attempt.ok && attempt.status === 400 && /thinking|unknown name/i.test(attempt.error)) {
        attempt = await invokeSingleGeminiModel(apiKey, model, {
          systemInstruction,
          prompt,
          maxOutputTokens,
          temperature,
          thinkingMode: /^gemini-3/i.test(model) ? 'budget0' : 'none',
          timeoutMs: 12000,
        });
        if (!attempt.ok && attempt.status === 400 && /thinking|unknown name/i.test(attempt.error)) {
          attempt = await invokeSingleGeminiModel(apiKey, model, {
            systemInstruction,
            prompt,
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
    const rongawiItemIds = new Set([
      'longsword-rongawi',
      'javelin-sukiharjo',
      'chain-mail-rongawi',
      'shield-rongawi',
      'shortsword-shadow',
      'shortbow-shadow',
      'leather-armor-shadow',
      'dagger-shadow',
      'thieves-tools-shadow',
    ]);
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
      ...existingItems.map((it) =>
        oldStarterEquipIds.has(it.id) ? { ...it, equippedBy: '' } : it
      ),
    ];

    const batch = db.batch();
    batch.set(k1Ref, {
      ...k1Doc,
      ownerId: existingK1?.ownerId || room.ownerId || uid,
    });
    batch.set(k2Ref, {
      ...k2Doc,
      ownerId: existingK2?.ownerId || room.ownerId || uid,
    });
    batch.update(roomRef, {
      items: updatedItems,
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

    const now = new Date().toISOString();
    const isLembahSenja =
      /lembah\s*senja/i.test(String(room.worldName || '')) ||
      (room.locations || []).some((l) => l.id === 'desa-pajar');

    // 1. Delete all previous chat messages
    await deleteCollectionDocs(roomRef.collection('messages'));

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

app.post('/api/characters/save', requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    const roomId = String(req.body?.roomId || '');
    const c = req.body?.character || {};
    const slot = c.slot === 'K2' ? 'K2' : 'K1';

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
      updatedAt: new Date().toISOString(),
    };

    await charRef.set(sanitized);
    return res.json({ ok: true, character: sanitized });
  } catch (err) {
    console.error('save character error:', err);
    return res.status(err.status || 500).json({ error: err.message || 'Gagal menyimpan karakter.' });
  }
});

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
          hp: mon.hp,
          hpMax: mon.hpMax,
          ac: mon.ac,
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

async function callGeminiGm(roomId, room, chars, recentMessages, latestTurnPrompt) {
  const { apiKey, preferredModel } = await getGeminiConfigForRoom(roomId);
  if (!apiKey) return null;

  const locationsSummary = (room.locations || [])
    .map((l) => `${l.name} (${l.type}; titik: ${(l.spots || []).map((s) => s.name).join(', ')})`)
    .join('; ');
  const monstersSummary = (room.monsters || [])
    .map((m) => `${m.name} (HP ${m.hp}/${m.hpMax}, AC ${m.ac}, ${m.revealed ? 'terlihat' : 'tersembunyi'})`)
    .join('; ');
  const npcsSummary = (room.npcs || [])
    .map((n) => `${n.name} (${n.role}${n.locationId ? `, di ${n.locationId}` : ''})`)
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
      return `${c.slot} ${c.name} (${c.race} ${c.className} Lv ${c.level}, HP ${c.hp}/${c.hpMax}, AC ${c.ac}${c.status ? `, status: ${c.status}` : ''}; Stat: ${statsStr}; Skill: ${skillsStr || '-'})`;
    })
    .join('\n  - ');
  const itemsSummary = (room.items || [])
    .slice(0, 20)
    .map((it) => `${it.name} (×${it.qty}${it.equippedBy ? `, ${it.equippedBy}` : ''})`)
    .join(', ');

  const compactLore = room.loreNotes
    ? String(room.loreNotes).trim().slice(0, 3600)
    : '';

  const systemInstruction = [
    LEMBAH_SENJA_GM_RULES,
    '',
    '## KONTEKS ROOM SAAT INI (DATA REALTIME)',
    `- Dunia: ${room.worldName}. Bab ${room.chapter}: ${room.chapterTitle} (${room.chapterTime || 'Senja'}).`,
    `- Lokasi party saat ini: ${room.partyLocationId} / ${room.partySpotName}.`,
    `- Daftar lokasi & titik: ${locationsSummary}.`,
    `- Tokoh NPC: ${npcsSummary || 'Belum ada'}.`,
    `- Monster: ${monstersSummary || 'Belum ada'}.`,
    `- Daftar quest: ${questsSummary || 'Belum ada'}.`,
    `- Party:\n  - ${partySummary}`,
    `- Tas & Perlengkapan Party: ${itemsSummary || '-'}`,
    compactLore ? `- Catatan Dunia & Rahasia GM (ANTI-SPOILER — jangan bocorkan sebelum ditemukan pemain!):\n${compactLore}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const historyLines = recentMessages
    .slice(-12)
    .map((m) =>
      m.type === 'whisper'
        ? `(BISIKAN RAHASIA GM KHUSUS ${m.recipientSlot || 'K1'} - BELUM TENTU DIKETAHUI PASANGANNYA): ${m.text}`
        : m.sender === 'GM'
          ? `GM: ${m.text}`
          : `[${m.senderName}]: ${m.type === 'roll' && m.roll ? `(Roll ${m.roll.check} = ${m.roll.total} · ${m.roll.outcome}) ` : ''}${m.text}`
    )
    .join('\n');

  const prompt = `${historyLines}\n\nAKSI TERBARU YANG HARUS DILANJUTKAN GM:\n${latestTurnPrompt}\n\nTulis balasan Game Master yang utuh, imersif, sensorik (2–4 kalimat narasi + dialog NPC bila relevan + pertanyaan terbuka), lengkap dengan tag sistem di awal/akhir:`;

  try {
    const res = await generateGeminiText(apiKey, {
      systemInstruction,
      prompt,
      maxOutputTokens: 720,
      temperature: 0.82,
      preferredModel,
    });
    if (res.model && res.model !== preferredModel && roomId) {
      db.collection('roomSecrets').doc(roomId).set({ geminiModel: res.model }, { merge: true }).catch(() => {});
    }
    return res.text;
  } catch (err) {
    console.warn('callGeminiGm fallback triggered:', err?.message);
    return null;
  }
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
  messageIdsToMark = [],
}) {
  const roomId = roomRef.id;
  await roomRef.update({ gmTyping: true });

  try {
    const charDocs = await roomRef.collection('characters').get();
    const chars = charDocs.docs.map((d) => d.data());
    const primarySlot = slot === 'K2' ? 'K2' : 'K1';
    const actor = chars.find((c) => c.slot === primarySlot) || {
      slot: primarySlot,
      name: primarySlot === 'K1' ? 'Karakter 1' : 'Karakter 2',
      skills: [],
    };
    const otherSlot = primarySlot === 'K1' ? 'K2' : 'K1';
    const otherActor = chars.find((c) => c.slot === otherSlot) || {
      slot: otherSlot,
      name: otherSlot === 'K1' ? 'Karakter 1' : 'Karakter 2',
    };

    const msgSnap = await roomRef
      .collection('messages')
      .orderBy('createdAt', 'asc')
      .limit(40)
      .get();
    const recentMessages = msgSnap.docs.map((d) => d.data());

    const roomUpdates = {
      gmTyping: false,
      activeTurn: otherSlot,
      updatedAt: new Date().toISOString(),
    };

    const extraMessages = [];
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
      const itemSlot = item.sender === 'K2' ? 'K2' : 'K1';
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
          if (usedSkillObj.uses > 0) {
            const updatedSkills = [...itemActor.skills];
            updatedSkills[idx] = { ...itemActor.skills[idx], uses: usedSkillObj.uses - 1 };
            await roomRef.collection('characters').doc(itemSlot).update({
              skills: updatedSkills,
              updatedAt: new Date().toISOString(),
            });
          }
          const dmgNotation = /\d+d\d+/i.test(usedSkillObj.damage || '')
            ? usedSkillObj.damage.replace(/3×1d4/i, '3d4').replace(/^[+-]/, '')
            : '1d20+3';
          const skillRoll = rollDiceServer(dmgNotation, 'normal');
          extraMessages.push({
            roomId,
            sender: itemSlot,
            senderUid: uid,
            senderName: itemActor.name,
            type: 'roll',
            text: `Skill ${usedSkillObj.name} dilepaskan!`,
            roll: {
              check: usedSkillObj.name,
              notation: skillRoll.notation,
              dice: skillRoll.dice,
              kept: skillRoll.kept,
              mod: skillRoll.mod,
              total: skillRoll.total,
              mode: 'normal',
              visibility: 'public',
              outcome: skillRoll.isCrit ? 'Natural 20!' : 'Berhasil',
              isCrit: skillRoll.isCrit,
              isFumble: skillRoll.isFumble,
            },
            createdAt: Date.now(),
          });
        }
      }
    }

    let latestTurnPrompt = '';
    if (rollContext) {
      const ruleHint = rollContext.isCrit
        ? 'CRITICAL HIT (d20 = 20)! Terapkan aturan Spotlight: puji serangan/aksi telak ini dan serahkan panggung narasi ke pemain untuk menceritakan aksi keren mereka!'
        : rollContext.outcome === 'Gagal' || rollContext.isFumble
          ? 'Hasil GAGAL — terapkan prinsip Fail Forward: cerita wajib tetap maju dengan komplikasi ringan atau lucu (jangan buntu/game over).'
          : 'Hasil BERHASIL — ceritakan dampak positifnya secara sensorik dan visual (jangan sebut angka HP mentah musuh!).';
      latestTurnPrompt = `[${rollContext.actorName}] baru saja melempar dadu untuk uji "${rollContext.check}" (${rollContext.notation}): hasil dadu ${rollContext.kept}${rollContext.mod !== 0 ? (rollContext.mod > 0 ? `+${rollContext.mod}` : rollContext.mod) : ''} = TOTAL ${rollContext.total} vs DC ${rollContext.dc} → ${rollContext.outcome.toUpperCase()} (${rollContext.note}). ${ruleHint} Langsung lanjutkan cerita dari hasil lemparan dadu ini!`;
    } else {
      latestTurnPrompt = turnItems
        .map((it) => `[${it.senderName || it.sender}]: ${it.text}`)
        .join('\n');
    }

    const combinedLower = latestTurnPrompt.toLowerCase();

    // Check location / spot movement keywords in player text (skip for pure dice roll turns)
    let movedLabel = '';
    if (!rollContext) {
      for (const loc of room.locations || []) {
        if (combinedLower.includes(loc.name.toLowerCase())) {
          roomUpdates.partyLocationId = loc.id;
          roomUpdates.partySpotName = loc.spots?.[0]?.name || '';
          movedLabel = loc.name;
          break;
        }
        for (const spot of loc.spots || []) {
          if (combinedLower.includes(spot.name.toLowerCase())) {
            roomUpdates.partyLocationId = loc.id;
            roomUpdates.partySpotName = spot.name;
            movedLabel = `${spot.name} (${loc.name})`;
            break;
          }
        }
        if (movedLabel) break;
      }
    }

    const isLembahSenja =
      /lembah\s*senja/i.test(String(room.worldName || '')) ||
      (room.locations || []).some((l) => l.id === 'desa-pajar');

    let gmText = await callGeminiGm(roomId, room, chars, recentMessages, latestTurnPrompt);
    const usedGemini = Boolean(gmText);

    if (gmText) {
      const locTag = gmText.match(/\[LOKASI:\s*([^\]]+)\]/i);
      const spotTag = gmText.match(/\[TITIK:\s*([^\]]+)\]/i);
      if (locTag) {
        const found = (room.locations || []).find(
          (l) => l.name.toLowerCase() === locTag[1].trim().toLowerCase()
        );
        if (found) {
          roomUpdates.partyLocationId = found.id;
          roomUpdates.partySpotName = found.spots?.[0]?.name || room.partySpotName;
        }
      }
      if (spotTag) {
        roomUpdates.partySpotName = spotTag[1].trim();
      }

      // Encounter tags
      const encTag = gmText.match(/\[ENCOUNTER:\s*(npc|monster)\s*\|\s*([^\]]+)\]/i);
      const clearEncTag = /\[CLEAR_ENCOUNTER\]/i.test(gmText);
      if (clearEncTag) {
        roomUpdates.activeEncounter = null;
      } else if (encTag) {
        const resolved = resolveEncounterEntity(room, encTag[1].toLowerCase(), encTag[2].trim());
        if (resolved) {
          roomUpdates.activeEncounter = resolved.encounter;
          if (resolved.revealedMonsterId) {
            roomUpdates.monsters = (room.monsters || []).map((m) =>
              m.id === resolved.revealedMonsterId ? { ...m, revealed: true } : m
            );
          }
        }
      }

      // VFX & SFX tags
      const vfxTag = gmText.match(/\[VFX:\s*([a-zA-Z_-]+)\]/i);
      const sfxTag = gmText.match(/\[SFX:\s*([a-zA-Z_-]+)\]/i);
      if (vfxTag) {
        const vt = vfxTag[1].toLowerCase();
        roomUpdates.lastVfx = buildVfxEvent(vt, sfxTag ? sfxTag[1].toLowerCase() : vt);
        const curEnc = roomUpdates.activeEncounter !== undefined ? roomUpdates.activeEncounter : room.activeEncounter;
        if (curEnc && (vt === 'stagger' || vt === 'stunned' || vt === 'magic')) {
          roomUpdates.activeEncounter = {
            ...curEnc,
            statusEffect: vt === 'magic' ? 'buffed' : vt,
          };
        }
      }

      // Roll request tag (supports optional 5th field: normal | adv | dis, plus auto-detects Advantage/Disadvantage in GM text)
      const rollReqTag = gmText.match(
        /\[MINTA_ROLL:\s*(K1|K2)\s*\|\s*([^|\]]+)\|\s*([^|\]]+)\|\s*(\d+)(?:\s*\|\s*(normal|adv|dis|advantage|disadvantage))?\]/i
      );
      if (rollReqTag) {
        const reqSlot = rollReqTag[1].toUpperCase() === 'K2' ? 'K2' : 'K1';
        const reqCheck = rollReqTag[2].trim().slice(0, 50);
        const reqNot = rollReqTag[3].trim().slice(0, 20);
        const reqDc = Math.max(5, Math.min(25, Number(rollReqTag[4]) || 12));
        const rawMode = (rollReqTag[5] || '').toLowerCase();
        const inferredMode =
          rawMode.startsWith('adv')
            ? 'adv'
            : rawMode.startsWith('dis')
              ? 'dis'
              : /\badvantage\b|saling bantu|2d20.*tertinggi/i.test(gmText)
                ? 'adv'
                : /\bdisadvantage\b/i.test(gmText)
                  ? 'dis'
                  : 'normal';
        const reqActor = chars.find((c) => c.slot === reqSlot) || actor;
        roomUpdates.pendingRollRequest = {
          id: `req-${Date.now()}`,
          player: reqSlot,
          check: reqCheck,
          notation: reqNot,
          dc: reqDc,
          mode: inferredMode,
          prompt: `Lempar ${reqNot} untuk ${reqCheck} (Target ${reqDc}${inferredMode === 'adv' ? ' · Advantage' : inferredMode === 'dis' ? ' · Disadvantage' : ''}).`,
        };
        extraMessages.push({
          roomId,
          sender: 'GM',
          senderUid: 'gm-system',
          senderName: 'Game Master',
          type: 'roll_request',
          text: `${reqActor.name}, lempar dadu untuk ${reqCheck}${inferredMode === 'adv' ? ' (Advantage!)' : inferredMode === 'dis' ? ' (Disadvantage)' : ''}!`,
          rollRequest: roomUpdates.pendingRollRequest,
          createdAt: Date.now() + 20,
        });
      }

      // Private GM Whisper tags ([BISIKAN: K1|K2|NamaKarakter | isi pesan khusus])
      const k1NameLower = (chars.find((c) => c.slot === 'K1')?.name || '').trim().toLowerCase();
      const k2NameLower = (chars.find((c) => c.slot === 'K2')?.name || '').trim().toLowerCase();
      let whisperIdx = 0;
      for (const wm of gmText.matchAll(/\[BISIKAN:\s*([^|\]\n]{1,40})\s*\|\s*([^\]]{3,900})\]/gi)) {
        const rawTarget = wm[1].trim().toLowerCase();
        let targetSlot = null;
        if (rawTarget === 'k2' || rawTarget.startsWith('k2 ') || (k2NameLower && rawTarget.includes(k2NameLower))) {
          targetSlot = 'K2';
        } else if (rawTarget === 'k1' || rawTarget.startsWith('k1 ') || (k1NameLower && rawTarget.includes(k1NameLower))) {
          targetSlot = 'K1';
        }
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

      gmText = gmText
        .replace(/\[LOKASI:\s*[^\]\n]{1,120}\]/gi, '')
        .replace(/\[TITIK:\s*[^\]\n]{1,120}\]/gi, '')
        .replace(/\[ENCOUNTER:\s*[^\]\n]{1,120}\]/gi, '')
        .replace(/\[CLEAR_ENCOUNTER\]/gi, '')
        .replace(/\[VFX:\s*[^\]\n]{1,60}\]/gi, '')
        .replace(/\[SFX:\s*[^\]\n]{1,60}\]/gi, '')
        .replace(/\[MINTA_ROLL:\s*[^\]\n]{1,140}\]/gi, '')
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

      if (roomUpdates.activeEncounter === undefined && !clearEncTag) {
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
    } else {
      // Rich interactive Bahasa Indonesia fallback engine (also handles Dice Roll continuations + Encounters + VFX!)
      const monsters = [...(room.monsters || [])];
      const hiddenIdx = monsters.findIndex((m) => !m.revealed);

      if (rollContext) {
        const rc = rollContext;
        if (rc.isCrit) {
          roomUpdates.lastVfx = buildVfxEvent('magic', 'crit', `NATURAL 20 · ${rc.check.toUpperCase()}!`);
          gmText = `Luar biasa! Lemparan ${rc.check} milik ${rc.actorName} mencapai ${rc.total} (Natural 20)! Aksi itu berhasil sempurna melampaui dugaan: kalian menemukan petunjuk penting yang sebelumnya tersembunyi dan suasana langsung berpihak pada kalian berdua. Apa langkah kalian selanjutnya?`;
        } else if (rc.isFumble) {
          roomUpdates.lastVfx = buildVfxEvent('stagger', 'fumble', `NATURAL 1 · TERPELESET!`);
          gmText = `Aduh! Hasil ${rc.check} milik ${rc.actorName} jatuh ke angka ${rc.total} (Natural 1). Langkahmu sedikit terpeleset hingga menimbulkan suara ribut, namun ${otherActor.name} sigap menahan bahumu sebelum terjadi hal berbahaya! Bagaimana kalian menyikapi situasi ini?`;
        } else if (rc.success) {
          const isCombatCheck = /serang|hindar|tangkis|tebas|panah/i.test(rc.check);
          roomUpdates.lastVfx = buildVfxEvent(
            isCombatCheck ? 'slash' : 'magic',
            isCombatCheck ? 'slash' : 'magic',
            `${rc.check.toUpperCase()} BERHASIL (${rc.total})`
          );
          if (/investigasi|pintar|bijak|perception|amati|cari/i.test(rc.check)) {
            const menaraQuest = (room.quests || []).find((q) => q.id === 'q-menara');
            if (menaraQuest && isQuestUnlockedServer(menaraQuest)) {
              const qRes = applyQuestUpdates(room.quests || [], {
                progresses: [{ target: 'q-menara', progress: Math.min(100, (menaraQuest.progress || 0) + 25) }],
              });
              if (qRes.changed) roomUpdates.quests = qRes.quests;
            }
            gmText = `Dengan hasil ${rc.check} sebesar ${rc.total} (Berhasil!), mata jeli ${rc.actorName} langsung menangkap detail tersembunyi: jejak debu kristal ungu dan kelopak bunga perak bercahaya samar mengarah jelas ke Menara Bintang dan Bengkel Jam Raka! Apa yang ingin kalian berdua periksa terlebih dahulu?`;
          } else if (/laci|kunci|copet|lincah|tangan/i.test(rc.check)) {
            gmText = `Klik! Dengan ketangkasan ${rc.total} (Berhasil!), tangan cekatan ${rc.actorName} berhasil menyelesaikan aksi ${rc.check} tanpa menimbulkan kecurigaan sedikit pun! Di dalamnya terselip benda berharga dan secarik catatan rahasia. Apa yang ingin kalian lakukan sekarang?`;
          } else if (/pesona|bujuk|tawar|bicara/i.test(rc.check)) {
            gmText = `Dengan hasil ${rc.check} sebesar ${rc.total} (Berhasil!), kata-kata hangat ${rc.actorName} langsung meluluhkan hati lawan bicara! Mereka tersenyum ramah, memberi diskon khusus, dan membocorkan informasi penting tentang misteri di lembah ini. Apa yang ingin kalian tanyakan atau lakukan?`;
          } else {
            gmText = `Berhasil! Lemparan ${rc.check} milik ${rc.actorName} mencapai ${rc.total} (melampaui DC ${rc.dc}). Aksi kalian berjalan mulus dan membuka peluang baru di hadapan kalian. Apa yang ingin kalian berdua lakukan selanjutnya?`;
          }
        } else {
          roomUpdates.lastVfx = buildVfxEvent('stagger', 'stagger', `${rc.check.toUpperCase()} GAGAL (${rc.total})`);
          gmText = `Hasil ${rc.check} milik ${rc.actorName} berhenti di angka ${rc.total} (belum mencapai DC ${rc.dc}). Usaha kali ini belum membuahkan hasil sempurna, tapi kalian masih aman dan bisa mencoba pendekatan lain atau bekerja sama agar mendapat Advantage! Apa rencana kalian berdua?`;
        }
      } else if (isLembahSenja) {
        if (usedSkillObj) {
          const targetMon = monsters.find((m) => m.revealed) || monsters[0];
          const revealedName = targetMon?.name || 'Serigala Kabut';
          if (targetMon) {
            roomUpdates.activeEncounter = {
              kind: 'monster',
              id: targetMon.id,
              name: targetMon.name,
              subtitle: `AC ${targetMon.ac} · Serang ${targetMon.attack} (${targetMon.damage})`,
              imageAssetId: targetMon.imageAssetId || '',
              hp: targetMon.hp,
              hpMax: targetMon.hpMax,
              ac: targetMon.ac,
              statusEffect: 'stagger',
            };
          }
          const isHeal = /hangat|sembuh|napas/i.test(usedSkillObj.name);
          roomUpdates.lastVfx = buildVfxEvent(
            isHeal ? 'heal' : 'stagger',
            isHeal ? 'heal' : 'stagger',
            `${usedSkillObj.name.toUpperCase()}!`
          );
          gmText = `Kilatan ${usedSkillObj.name} milik ${usedSkillObj.actorName || actor.name} membelah kabut ungu Lembah Senja! Sosok ${revealedName} terhuyung mundur (Stagger) sambil menggeram pelan. ${otherActor.name}, bersiaplah menghadapi gerakannya! Apa yang ingin kalian berdua lakukan?`;
          roomUpdates.pendingRollRequest = {
            id: `req-${Date.now()}`,
            player: otherSlot,
            check: 'Lincah (Menghindar)',
            notation: '1d20+2',
            dc: 11,
            mode: 'normal',
            prompt: `${revealedName} menerjang! Lempar d20 untuk menghindar.`,
          };
          extraMessages.push({
            roomId,
            sender: 'GM',
            senderUid: 'gm-system',
            senderName: 'Game Master',
            type: 'roll_request',
            text: `${otherActor.name}, lempar d20 untuk Lincah (Menghindar)!`,
            rollRequest: roomUpdates.pendingRollRequest,
            createdAt: Date.now() + 20,
          });
        } else if (/menara bintang/i.test(combinedLower)) {
          roomUpdates.partyLocationId = 'desa-pajar';
          roomUpdates.partySpotName = 'Menara Bintang';
          const enc = resolveEncounterEntity(room, 'npc', 'Pak Bagas');
          if (enc) roomUpdates.activeEncounter = enc.encounter;
          roomUpdates.lastVfx = buildVfxEvent('talk', 'quest', 'QUEST TERBUKA · MENARA BINTANG');
          const qRes = applyQuestUpdates(room.quests || [], {
            unlocks: ['q-menara'],
            progresses: [{ target: 'q-menara', progress: 35 }],
          });
          if (qRes.changed) roomUpdates.quests = qRes.quests;
          gmText = `Pak Bagas membuka pintu kayu berat Menara Bintang. Di ruang bundar bermosaik rasi bintang, tumpuan kristal kosong melompong! Kalian melihat tiga jejak mencurigakan: kelopak bunga perak basah, taburan debu kristal ungu, dan roda gigi kuningan bertanda "R". Di bawah tumpuan juga ada laci rahasia dengan 4 tombol batu (Matahari, Bulan, Api, Daun) dan sajak: "Aku datang tanpa suara saat matahari pulang, menerangi gelap tanpa membakar tangan..." Apa yang ingin kalian lakukan?`;
        } else if (/bulan/i.test(combinedLower) && (room.partySpotName === 'Menara Bintang' || /tekan|tombol|jawab/i.test(combinedLower))) {
          const qRes = applyQuestUpdates(room.quests || [], {
            dones: ['q-menara'],
            unlocks: ['q-kunci'],
            progresses: [{ target: 'q-kunci', progress: 15 }],
          });
          if (qRes.changed) roomUpdates.quests = qRes.quests;
          roomUpdates.lastVfx = buildVfxEvent('magic', 'quest', 'TEKA-TEKI TERPECAHKAN!');
          gmText = `Klik! Begitu tombol Bulan ditekan, laci batu terbuka lembut memancarkan pendar emas! Di dalamnya tersimpan Lentera Penuntun, 2 Ramuan Teh Melati, dan sketsa kuno menuju 3 Kunci Cahaya (Hutan Kunang, Tambang Kristal, Taman Kaca). Pak Bagas juga menyerahkan 2 Koin Emas uang muka. Kalian kini bebas menjelajahi Bengkel Jam Raka atau langsung memilih lokasi pertama! Apa yang kalian lakukan?`;
        } else if (/bagas|bantu|setuju|terima|bintang fajar/i.test(combinedLower) && !/belanja|beli|toko|sari/i.test(combinedLower)) {
          const enc = resolveEncounterEntity(room, 'npc', 'Pak Bagas');
          if (enc) roomUpdates.activeEncounter = enc.encounter;
          roomUpdates.lastVfx = buildVfxEvent('talk', 'quest', 'QUEST BARU TERBUKA!');
          const qRes = applyQuestUpdates(room.quests || [], {
            unlocks: ['q-menara'],
            progresses: [{ target: 'q-menara', progress: 15 }],
          });
          if (qRes.changed) roomUpdates.quests = qRes.quests;
          gmText = `Wajah Pak Bagas langsung lega mendengar kesediaan kalian. "Terima kasih banyak! Kunci Menara Bintang sudah kubawa—ayo kita periksa ruang puncak sebelum kabut ungu makin tebal." Quest penyelidikan Menara Bintang kini tercatat di buku misi kalian! Apa yang ingin kalian lakukan sekarang?`;
        } else if (/belanja|beli|toko|sari|teh|kue|darma/i.test(combinedLower)) {
          const npcName = /darma/i.test(combinedLower) ? 'Paman Darma' : 'Sari';
          const enc = resolveEncounterEntity(room, 'npc', npcName);
          if (enc) roomUpdates.activeEncounter = enc.encounter;
          roomUpdates.lastVfx = buildVfxEvent('talk', 'talk', npcName.toUpperCase());
          gmText = `${npcName} tersenyum hangat di balik meja dagang: "Mau bekal perjalanan? Aku punya Ramuan Teh Melati (1 KE), Kue Bulan Madu (4 KP), Ramuan Energi Bintang (3 KE), Ramuan Langkah Sunyi (3 KE), dan Serbuk Cahaya (2 KE). Boleh menawar kalau kalian pintar merayu—uji Pesona DC 11 untuk diskon 20%!" Apa yang ingin kalian beli atau tanyakan?`;
        } else if (/bengkel|raka|mercusuar/i.test(combinedLower)) {
          roomUpdates.partyLocationId = 'desa-pajar';
          roomUpdates.partySpotName = 'Bengkel Jam Raka';
          const qRes = applyQuestUpdates(room.quests || [], {
            unlocks: ['q-mercusuar'],
            progresses: [{ target: 'q-mercusuar', progress: 20 }],
          });
          if (qRes.changed) roomUpdates.quests = qRes.quests;
          roomUpdates.lastVfx = buildVfxEvent('talk', 'quest', 'JEJAK RAKA DITEMUKAN!');
          gmText = `Bengkel Jam Raka sunyi dengan puluhan jam dinding berdetak mundur. Di meja kerja terdapat sobekan peta bertuliskan "...Taman Kaca..." dan petunjuk kepergian Raka, serta sebuah laci kuningan terkunci rapat (bisa dicoba dibuka dengan uji Lincah DC 11). Apa yang ingin kalian lakukan?`;
          roomUpdates.pendingRollRequest = {
            id: `req-${Date.now()}`,
            player: primarySlot,
            check: 'Lincah (Buka Laci)',
            notation: '1d20+2',
            dc: 11,
            mode: 'normal',
            prompt: 'Coba buka laci terkunci di meja kerja Raka.',
          };
          extraMessages.push({
            roomId,
            sender: 'GM',
            senderUid: 'gm-system',
            senderName: 'Game Master',
            type: 'roll_request',
            text: `${actor.name}, lempar d20 untuk Lincah (Buka Laci)!`,
            rollRequest: roomUpdates.pendingRollRequest,
            createdAt: Date.now() + 20,
          });
        } else if (/copet|curi|saku|menyelinap|endap/i.test(combinedLower)) {
          gmText = `Kalian memperhatikan gerak-gerik sekitar dengan cermat sambil melangkah senyap. Jika pasanganmu ikut mengalihkan perhatian, kamu mendapat Keunggulan (Advantage: 2d20 ambil tertinggi)! Lempar uji Lincah untuk melihat apakah tanganmu cukup cekatan. Apa rencanamu selanjutnya?`;
          roomUpdates.pendingRollRequest = {
            id: `req-${Date.now()}`,
            player: primarySlot,
            check: 'Lincah (Tangan Ringan)',
            notation: '1d20+2',
            dc: 12,
            mode: 'normal',
            prompt: 'Uji Lincah untuk menyelinap / tangan ringan.',
          };
          extraMessages.push({
            roomId,
            sender: 'GM',
            senderUid: 'gm-system',
            senderName: 'Game Master',
            type: 'roll_request',
            text: `${actor.name}, lempar d20 untuk Lincah (Tangan Ringan)!`,
            rollRequest: roomUpdates.pendingRollRequest,
            createdAt: Date.now() + 20,
          });
        } else if (movedLabel) {
          roomUpdates.activeEncounter = null;
          gmText = `Kalian melangkah bersama menuju ${movedLabel}. Cahaya senja keemasan perlahan bercampur kabut ungu tipis, dan udara membawa aroma embun serta bisikan misteri Lembah Senja. Apa yang ingin kalian periksa pertama kali di sini?`;
        } else if (/serang|panah|tebas|mantra|sihir|api|buff/i.test(combinedLower)) {
          const mIdx = hiddenIdx >= 0 ? hiddenIdx : 0;
          if (hiddenIdx >= 0) {
            monsters[hiddenIdx] = { ...monsters[hiddenIdx], revealed: true };
            roomUpdates.monsters = monsters;
          }
          const activeMonster = monsters[mIdx];
          if (activeMonster) {
            roomUpdates.activeEncounter = {
              kind: 'monster',
              id: activeMonster.id,
              name: activeMonster.name,
              subtitle: `AC ${activeMonster.ac} · Serang ${activeMonster.attack} (${activeMonster.damage})`,
              imageAssetId: activeMonster.imageAssetId || '',
              hp: activeMonster.hp,
              hpMax: activeMonster.hpMax,
              ac: activeMonster.ac,
              statusEffect: /buff/i.test(combinedLower) ? 'stagger' : 'normal',
            };
          }
          const hasBuff = /buff|cahaya|bantu|dukung/i.test(combinedLower);
          roomUpdates.lastVfx = buildVfxEvent(
            hasBuff ? 'magic' : 'slash',
            hasBuff ? 'magic' : 'slash',
            hasBuff ? 'KOMBO BUFF & SERANGAN!' : 'SERANGAN COMBAT!'
          );
          gmText = `${hasBuff ? 'Kerja sama apik! Buff dukungan langsung menyelimuti serangan kalian hingga ' : 'Aksi cepat kalian membuat '}sosok ${activeMonster?.name || 'Serigala Kabut'} melompat keluar dari balik kabut ungu dan terhuyung! Lempar dadu serangan atau coba menenangkannya dengan cahaya/camilan. Apa yang kalian lakukan?`;
        } else if (/cek|periksa|lihat|amati|cari|selidiki|cahaya|lentera/i.test(combinedLower)) {
          const menaraQuest = (room.quests || []).find((q) => q.id === 'q-menara');
          if (menaraQuest && isQuestUnlockedServer(menaraQuest)) {
            const qRes = applyQuestUpdates(room.quests || [], {
              progresses: [{ target: 'q-menara', progress: Math.min(100, (menaraQuest.progress || 0) + 20) }],
            });
            if (qRes.changed) roomUpdates.quests = qRes.quests;
          }
          gmText = `Kalian mengamati sekitar dengan teliti. Pendar tipis kabut ungu tampak mengarah dari Desa Pajar menuju tiga penjuru lembah: Hutan Kunang di barat laut, Tambang Kristal di timur, dan Taman Kaca di tenggara. Lempar Pintar/Bijak untuk membaca petunjuk lebih dalam! Apa yang kalian lakukan?`;
          roomUpdates.pendingRollRequest = {
            id: `req-${Date.now()}`,
            player: primarySlot,
            check: 'Pintar (Investigasi)',
            notation: '1d20+2',
            dc: 10,
            mode: 'normal',
            prompt: 'Periksa petunjuk tersembunyi di sekitar lokasi.',
          };
          extraMessages.push({
            roomId,
            sender: 'GM',
            senderUid: 'gm-system',
            senderName: 'Game Master',
            type: 'roll_request',
            text: `${actor.name}, lempar d20 untuk Pintar (Investigasi)!`,
            rollRequest: roomUpdates.pendingRollRequest,
            createdAt: Date.now() + 20,
          });
        } else {
          gmText = `Angin senja menggoyangkan lentera emas di Desa Pajar saat kalian berdua beraksi. Pak Bagas menunggu keputusan kalian dengan cemas—kalian bisa menyetujui permintaan Pak Bagas untuk memeriksa Menara Bintang, mampir ke Bengkel Jam Raka, belanja di Kedai Teh Melati, atau memakai skill dengan @. Apa yang ingin kalian berdua lakukan?`;
        }
      } else {
        gmText = `Angin malam berembus melewati celah batu saat kalian bertindak. Geraman dari balik pilar terhenti sesaat — pertanda sesuatu sedang mengamati gerak-gerik kalian dari kegelapan. Apa yang kalian lakukan?`;
      }
    }

    const batch = db.batch();
    const nowMs = Date.now();
    for (const mid of messageIdsToMark) {
      batch.update(roomRef.collection('messages').doc(mid), { sentToGm: true });
    }
    const preMessages = extraMessages.filter(
      (em) => em.type !== 'whisper' && em.type !== 'roll_request'
    );
    const postMessages = extraMessages.filter(
      (em) => em.type === 'whisper' || em.type === 'roll_request'
    );
    for (let i = 0; i < preMessages.length; i++) {
      batch.set(roomRef.collection('messages').doc(), {
        ...preMessages[i],
        createdAt: nowMs + i * 15,
      });
    }
    const gmCreatedAt = nowMs + preMessages.length * 15 + 10;
    batch.set(roomRef.collection('messages').doc(), {
      roomId,
      sender: 'GM',
      senderUid: 'gm-system',
      senderName: 'Game Master',
      type: 'chat',
      text: gmText,
      createdAt: gmCreatedAt,
    });
    for (let i = 0; i < postMessages.length; i++) {
      batch.set(roomRef.collection('messages').doc(), {
        ...postMessages[i],
        createdAt: gmCreatedAt + 20 + i * 15,
      });
    }
    batch.update(roomRef, roomUpdates);
    await batch.commit();

    return { text: gmText, usedGemini };
  } catch (innerErr) {
    await roomRef.update({ gmTyping: false }).catch(() => {});
    throw innerErr;
  }
}

app.post('/api/dice/roll', requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    const roomId = String(req.body?.roomId || '');
    const slot = req.body?.slot === 'K2' ? 'K2' : 'K1';
    const notation = String(req.body?.notation || '1d20');
    const mode = ['normal', 'adv', 'dis'].includes(req.body?.mode) ? req.body.mode : 'normal';
    const visibility = req.body?.visibility === 'secret' ? 'secret' : 'public';
    const check = String(req.body?.check || 'Lemparan Dadu').slice(0, 60);
    const dc = Number.isFinite(Number(req.body?.dc)) ? Number(req.body.dc) : 12;
    const rollKind = String(req.body?.rollKind || 'player');
    const publish = req.body?.publish !== false;

    const { ref: roomRef, data: room } = await assertRoomMember(roomId, uid);
    const charSnap = await roomRef.collection('characters').doc(slot).get();
    const charData = charSnap.exists ? charSnap.data() : { name: slot === 'K1' ? 'Karakter 1' : 'Karakter 2' };

    const effectiveDc =
      room.pendingRollRequest && Number.isFinite(Number(room.pendingRollRequest.dc))
        ? Number(room.pendingRollRequest.dc)
        : dc;

    const result = rollDiceServer(notation, mode);
    const success = result.isCrit || (!result.isFumble && result.total >= effectiveDc);
    const outcome = result.isCrit
      ? 'Natural 20!'
      : result.isFumble
        ? 'Natural 1!'
        : success
          ? 'Berhasil'
          : 'Gagal';

    let note = success ? 'Berhasil dengan mulus.' : 'Belum berhasil kali ini.';
    if (result.isCrit) note = 'Natural 20 — sempurna!';
    else if (result.isFumble) note = 'Natural 1 — gagal total…';
    else if (mode === 'adv') note = 'Advantage: dua dadu, ambil yang tertinggi.';
    else if (mode === 'dis') note = 'Disadvantage: dua dadu, ambil yang terendah.';

    const nowMs = Date.now();
    let msgPayload = null;

    if (publish) {
      if (visibility === 'secret') {
        msgPayload = {
          roomId,
          sender: 'GM',
          senderUid: 'gm-system',
          senderName: 'Game Master',
          type: 'secret_roll',
          text: 'GM melempar dadu secara rahasia…',
          createdAt: nowMs,
        };
      } else if (rollKind === 'gm_public') {
        const targetChar = charData.name || (slot === 'K1' ? 'Karakter 1' : 'Karakter 2');
        const dmg = rollDiceServer('1d6+1', 'normal').total;
        const hit = result.total >= (charData.ac || 13);
        msgPayload = {
          roomId,
          sender: 'GM',
          senderUid: 'gm-system',
          senderName: 'Game Master',
          type: 'roll',
          text: hit
            ? `Monster menyerang ${targetChar} · ${result.total} vs AC ${charData.ac || 13} · kena ${dmg}`
            : `Monster menyerang ${targetChar} · ${result.total} vs AC ${charData.ac || 13} · meleset!`,
          roll: {
            check: 'Serangan Monster',
            notation: result.notation,
            dice: result.dice,
            kept: result.kept,
            mod: result.mod,
            total: result.total,
            mode: result.mode,
            visibility: 'public',
            outcome: hit ? `Kena ${dmg}` : 'Meleset',
            isCrit: result.isCrit,
            isFumble: result.isFumble,
            damage: hit ? dmg : 0,
          },
          createdAt: nowMs,
        };
        if (hit && charSnap.exists) {
          const nextHp = Math.max(0, (charData.hp || 10) - dmg);
          await roomRef.collection('characters').doc(slot).update({
            hp: nextHp,
            ...(nextHp === 0 ? { status: 'Pingsan/Kelelahan' } : {}),
            updatedAt: new Date().toISOString(),
          });
        }
      } else {
        msgPayload = {
          roomId,
          sender: slot,
          senderUid: uid,
          senderName: charData.name || slot,
          type: 'roll',
          text: note,
          sentToGm: true,
          roll: {
            check,
            notation: result.notation,
            dice: result.dice,
            kept: result.kept,
            mod: result.mod,
            total: result.total,
            mode: result.mode,
            visibility: 'public',
            outcome,
            isCrit: result.isCrit,
            isFumble: result.isFumble,
          },
          createdAt: nowMs,
        };
      }

      await roomRef.collection('messages').add(msgPayload);

      const updates = { updatedAt: new Date().toISOString() };
      if (room.pendingRollRequest) {
        updates.pendingRollRequest = null;
      }
      await roomRef.update(updates);

      // Immediately continue GM narration based on player dice roll result!
      if (visibility !== 'secret' && rollKind !== 'gm_public') {
        const freshRoomSnap = await roomRef.get();
        const freshRoom = freshRoomSnap.exists ? freshRoomSnap.data() : room;
        await runGmTurn({
          roomRef,
          room: freshRoom,
          uid,
          slot,
          rollContext: {
            actorName: charData.name || slot,
            check,
            notation: result.notation,
            kept: result.kept,
            mod: result.mod,
            total: result.total,
            dc: effectiveDc,
            success,
            outcome,
            note,
            isCrit: result.isCrit,
            isFumble: result.isFumble,
          },
        });
      }
    }

    return res.json({
      roll: visibility === 'secret' ? { visibility: 'secret', hidden: true } : { ...result, check, outcome, note },
      published: publish,
    });
  } catch (err) {
    console.error('dice roll error:', err);
    return res.status(err.status || 500).json({ error: err.message || 'Gagal melempar dadu.' });
  }
});

app.post('/api/gm/reply', requireAuth, async (req, res) => {
  try {
    const uid = req.user.uid;
    const roomId = String(req.body?.roomId || '');
    const slot = req.body?.slot === 'K2' ? 'K2' : 'K1';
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
        const lockAge = Date.now() - (Number(cur.gmLockAt) || 0);
        if (cur.gmTyping && lockAge < 45000) {
          const e = new Error('GM sedang memproses aksi sebelumnya. Tunggu sebentar…');
          e.status = 409;
          throw e;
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
                        text: 'Baca character sheet DnD 5e ini dan kembalikan JSON murni dengan kunci: name, race, className, level (number), stats ({str,dex,con,int,wis,cha}), hp (number), hpMax (number), ac (number), speed, background, personality, equipmentNote, skills (array string nama skill/mantra). Gunakan Bahasa Indonesia untuk deskripsi.',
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
