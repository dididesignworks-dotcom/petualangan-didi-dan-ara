export type PlayerSlot = 'K1' | 'K2';

export interface StatBlock {
  str: number;
  dex: number;
  con: number;
  int: number;
  wis: number;
  cha: number;
}

export interface CharacterSkill {
  id: string;
  name: string;
  category: string;
  info: string;
  description: string;
  icon: string;
  damage: string;
  range: string;
  uses: number; // -1 means unlimited (∞)
  usesMax: number;
  accent: 'gold' | 'purple' | 'crimson' | 'blue';
}

export interface CharacterData {
  slot: PlayerSlot;
  ownerId: string;
  roomId: string;
  name: string;
  race: string;
  className: string;
  level: number;
  stats: StatBlock;
  hp: number;
  hpMax: number;
  ac: number;
  speed: string;
  status: string;
  portraitAssetId: string;
  background: string;
  personality: string;
  equipmentNote: string;
  skills: CharacterSkill[];
  inventoryIds: string[];
  updatedAt: string;
}

export interface MapSpot {
  name: string;
  x: number;
  y: number;
}

export interface WorldLocation {
  id: string;
  name: string;
  type: 'desa' | 'tempat' | 'dungeon';
  pin: { x: number; y: number };
  localMapAssetId: string;
  spots: MapSpot[];
}

export interface MonsterData {
  id: string;
  name: string;
  locationId?: string;
  imageAssetId: string;
  hp: number;
  hpMax: number;
  ac: number;
  attack: string;
  damage: string;
  initMod?: number;
  attitude?: 'musuh' | 'damai' | 'kawan' | 'kabur';
  revealed: boolean;
  spot: { x: number; y: number };
}

export interface ItemData {
  id: string;
  name: string;
  shortName: string;
  latinName: string;
  category: string;
  equippedBy: string;
  rarity: 'umum' | 'jarang' | 'langka';
  stars: number;
  qty: number;
  icon: 'bow' | 'arrows' | 'potion' | 'ring' | 'sword' | 'staff';
  imageAssetId: string;
  lore: string;
  stats: {
    damage: string;
    damageShort: string;
    damageBar: number;
    attackBonus: string;
    attackDelta: string;
    attackBar: number;
    range: string;
    rangeShort: string;
    rangeBar: number;
    properties: string;
  };
  effect: string;
  effectShort: string;
}

export interface QuestData {
  id: string;
  title: string;
  status: 'active' | 'done';
  progress: number;
  unlocked?: boolean;
}

export function isQuestUnlocked(q: QuestData): boolean {
  if (typeof q.unlocked === 'boolean') return q.unlocked;
  if (q.status === 'done') return true;
  if (q.id === 'q-menara') return q.progress > 10;
  if (q.id === 'q-kunci' || q.id === 'q-mercusuar') return q.progress > 0;
  return q.progress > 0;
}

export interface ChapterEntry {
  num: string;
  title: string;
  summary: string;
  active: boolean;
}

export interface RollRider {
  id: string;
  name: string;
  notation: string;
  uses: number;
  cost?: 'action' | 'bonus';
}

export interface RollRequest {
  id: string;
  kind?: 'check' | 'initiative' | 'attack' | 'damage' | 'heal' | 'revive' | 'save';
  player: PlayerSlot;
  check: string;
  notation: string;
  dc: number | null;
  mode: 'normal' | 'adv' | 'dis';
  prompt: string;
  purpose?: string;
  riders?: RollRider[];
}

export interface GridCell {
  x: number;
  y: number;
}

export interface CombatFoe {
  key: string;
  monsterId: string;
  name: string;
  imageAssetId: string;
  hp: number;
  hpMax: number;
  ac: number;
  speed: number;
  reaction: boolean;
  calm: 'damai' | 'kawan' | 'kabur' | null;
}

export interface CombatTurn {
  key: string; // 'K1' | 'K2' | kunci musuh ('m1', 'm2', ...)
  kind: 'player' | 'foe';
  name: string;
  mod: number;
  init: number | null;
}

export interface CombatState {
  id: string;
  locationId: string;
  round: number;
  phase: 'initiative' | 'turn' | 'roll' | 'gm' | 'save' | 'victory' | 'defeat' | 'peace';
  turnIndex: number;
  foes: CombatFoe[];
  pos: Record<string, GridCell>;
  downed: string[];
  order: CombatTurn[];
  initiativeRequests: Partial<Record<PlayerSlot, RollRequest>>;
  saveRequests: Partial<Record<PlayerSlot, RollRequest>>;
  effects: {
    dodge: PlayerSlot[];
    help: PlayerSlot[];
    shaken: PlayerSlot[];
    rooted: PlayerSlot[];
    vex: Partial<Record<PlayerSlot, string>>;
    sap: Record<string, PlayerSlot>;
    slow: Record<string, PlayerSlot>;
  };
  /** Jatah giliran pemain yang sedang aktif. */
  turn: {
    slot: PlayerSlot;
    action: boolean;
    bonus: boolean;
    move: number;
    speed: number;
    rooted: boolean;
    disengaged: boolean;
    offhand: boolean;
  } | null;
}

export interface CombatFxEvent {
  id: string;
  key: string;
  kind: 'damage' | 'heal' | 'miss' | 'block' | 'hex';
  amount: number;
  crit: boolean;
}

export type CombatAction =
  | { type: 'attack'; skillId: string; targetKey: string }
  | { type: 'heal'; skillId: string; targetKey: PlayerSlot }
  | { type: 'item'; itemId: string; targetKey: PlayerSlot }
  | { type: 'offhand'; targetKey: string }
  | { type: 'move'; x: number; y: number }
  | { type: 'teleport'; skillId: string; x: number; y: number }
  | { type: 'free'; text: string; targetKey: string; voice?: VoiceClip }
  | { type: 'dash' | 'disengage'; bonus?: boolean }
  | { type: 'dodge' | 'help' | 'revive' | 'end' | 'finish' };

/** Rekaman yang baru dibuat dan akan dikirim bersama pesan. */
export interface VoiceClip {
  dataUrl: string;
  durationMs: number;
}

export interface NpcData {
  id: string;
  name: string;
  role: string;
  locationId?: string;
  imageAssetId: string;
  notes?: string;
  spot?: { x: number; y: number };
}

export interface SlotClaim {
  uid: string;
  deviceId: string;
  displayName: string;
  claimedAt: string;
}

export type VfxType =
  | 'stagger'
  | 'stunned'
  | 'slash'
  | 'magic'
  | 'heal'
  | 'talk'
  | 'alert';

export interface ActiveEncounter {
  kind: 'npc' | 'monster';
  id: string;
  name: string;
  subtitle: string;
  imageAssetId: string;
  foeKey?: string;
  statusEffect?: 'normal' | 'stagger' | 'stunned' | 'buffed';
}

export interface VfxEvent {
  id: string;
  type: VfxType;
  sfx: string;
  label?: string;
  createdAt: number;
}

export interface RoomData {
  id: string;
  ownerId: string;
  memberUids: string[];
  code: string;
  worldName: string;
  chapter: number;
  chapterTitle: string;
  chapterTime: string;
  summary: string;
  chapters: ChapterEntry[];
  worldMapAssetId: string;
  loreNotes: string;
  partyLocationId: string;
  partySpotName: string;
  activeTurn: PlayerSlot;
  locations: WorldLocation[];
  monsters: MonsterData[];
  npcs?: NpcData[];
  items: ItemData[];
  quests: QuestData[];
  claimedSlots?: Partial<Record<PlayerSlot, SlotClaim | null>>;
  activeEncounter?: ActiveEncounter | null;
  lastVfx?: VfxEvent | null;
  geminiConnected?: boolean;
  rongawiHeroesApplied?: boolean;
  contentVersion?: number;
  gmTyping: boolean;
  pendingRollRequest: RollRequest | null;
  combat?: CombatState | null;
  combatFx?: { id: string; events: CombatFxEvent[] } | null;
  createdAt: string;
  updatedAt: string;
}

export interface RollPayload {
  requestId?: string;
  check: string;
  notation: string;
  dice: number[];
  kept: number;
  mod: number;
  total: number;
  mode: 'normal' | 'adv' | 'dis';
  visibility: 'public' | 'secret';
  outcome: string;
  isCrit: boolean;
  isFumble: boolean;
  damage?: number;
}

export interface MessageData {
  id: string;
  roomId: string;
  sender: 'K1' | 'K2' | 'GM' | 'SYSTEM';
  senderUid: string;
  senderName: string;
  type: 'chat' | 'roll' | 'secret_roll' | 'roll_request' | 'whisper' | 'combat';
  tone?: string;
  recipientSlot?: PlayerSlot;
  text: string;
  skillName?: string;
  voice?: { id: string; durationMs: number };
  sentToGm?: boolean;
  roll?: RollPayload;
  rollRequest?: RollRequest;
  createdAt: number;
}

export interface AssetData {
  id: string;
  roomId: string;
  ownerId: string;
  kind: 'worldMap' | 'localMap' | 'monster' | 'portrait' | 'item' | 'sheet';
  refId: string;
  label?: string;
  dataUrl: string;
  createdAt: string;
}

export interface ClassPreset {
  id: string;
  sub: string;
  sym: string;
  diff: number;
  desc: string;
  radar: [number, number, number, number, number, number];
  baseStats: StatBlock;
  baseHp: number;
  baseAc: number;
  defaultSkills: CharacterSkill[];
}

export const STAT_KEYS: { key: keyof StatBlock; label: string; eng: string }[] = [
  { key: 'str', label: 'KUAT', eng: 'STR' },
  { key: 'dex', label: 'LINCAH', eng: 'DEX' },
  { key: 'con', label: 'TAHAN', eng: 'CON' },
  { key: 'int', label: 'PINTAR', eng: 'INT' },
  { key: 'wis', label: 'BIJAK', eng: 'WIS' },
  { key: 'cha', label: 'PESONA', eng: 'CHA' },
];

export const RACES = ['Manusia', 'Elf', 'Dwarf', 'Halfling', 'Orc', 'Tiefling'] as const;

export const CLASS_PRESETS: ClassPreset[] = [
  {
    id: 'Fighter',
    sub: 'PETARUNG',
    sym: '✕',
    diff: 1,
    desc: 'Kuat di garis depan. Mudah dimainkan: serang, tahan, lindungi teman.',
    radar: [5, 3, 5, 1, 2, 2],
    baseStats: { str: 15, dex: 12, con: 14, int: 8, wis: 10, cha: 10 },
    baseHp: 28,
    baseAc: 16,
    defaultSkills: [
      { id: 'tebasan-kuat', name: 'Tebasan Kuat', category: 'SERANGAN PEDANG', info: 'Serangan berat · 1d10', description: 'Ayunkan senjata dengan tenaga penuh untuk menembus pertahanan musuh.', icon: '✕', damage: '1d10', range: 'Dekat', uses: -1, usesMax: -1, accent: 'gold' },
      { id: 'napas-kedua', name: 'Napas Kedua', category: 'PEMULIHAN', info: 'Pulihkan 1d10+3 HP', description: 'Tarik napas dalam di tengah pertarungan untuk memulihkan stamina.', icon: '✚', damage: '+1d10', range: 'Diri', uses: 1, usesMax: 1, accent: 'blue' },
      { id: 'tameng-pelindung', name: 'Tameng Pelindung', category: 'PERTAHANAN', info: 'Lindungi teman terdekat', description: 'Pasang perisai di depan rekan untuk mengurangi serangan musuh.', icon: '◈', damage: '+3 AC', range: 'Dekat', uses: 2, usesMax: 2, accent: 'gold' },
    ],
  },
  {
    id: 'Ranger',
    sub: 'PEMBURU',
    sym: '➶',
    diff: 2,
    desc: 'Pemanah jitu dan penjelajah alam. Hebat menyerang dari jauh.',
    radar: [2, 5, 3, 2, 4, 2],
    baseStats: { str: 10, dex: 15, con: 13, int: 10, wis: 14, cha: 8 },
    baseHp: 24,
    baseAc: 14,
    defaultSkills: [
      { id: 'tembakan-jitu', name: 'Tembakan Jitu', category: 'SERANGAN BUSUR', info: 'Serangan busur · 1d8', description: 'Bidik titik lemah musuh dengan anak panah presisi dari jarak jauh.', icon: '➶', damage: '1d8', range: '45 m', uses: -1, usesMax: -1, accent: 'gold' },
      { id: 'tanda-pemburu', name: 'Tanda Pemburu', category: 'SIHIR PEMBURU', info: 'Tandai musuh · +1d6', description: 'Tandai satu musuh sehingga setiap seranganmu menambah 1d6 damage ekstra.', icon: '◎', damage: '+1d6', range: '27 m', uses: 2, usesMax: 3, accent: 'crimson' },
      { id: 'sembunyi', name: 'Sembunyi', category: 'GERAKAN TAKTIS', info: 'Menghilang dari pandangan', description: 'Manfaatkan bayangan untuk bersembunyi dari pengamatan musuh.', icon: '◐', damage: 'Stealth', range: 'Diri', uses: -1, usesMax: -1, accent: 'blue' },
      { id: 'langkah-kabut', name: 'Langkah Kabut', category: 'SIHIR GERAK', info: 'Pindah cepat 9 m', description: 'Tubuhmu melebur sesaat menjadi kabut perak lalu muncul 9 meter jauhnya.', icon: '≈', damage: 'Teleport', range: '9 m', uses: 1, usesMax: 1, accent: 'purple' },
    ],
  },
  {
    id: 'Rogue',
    sub: 'PENYELINAP',
    sym: '✧',
    diff: 2,
    desc: 'Lincah dan licik. Ahli bersembunyi, membuka kunci, dan serangan kejutan.',
    radar: [1, 5, 3, 3, 2, 4],
    baseStats: { str: 8, dex: 15, con: 12, int: 13, wis: 10, cha: 14 },
    baseHp: 20,
    baseAc: 14,
    defaultSkills: [
      { id: 'tikaman-bayangan', name: 'Tikaman Bayangan', category: 'SERANGAN KEJUTAN', info: 'Serangan diam-diam · 2d6', description: 'Serang musuh yang lengah dari bayangan dengan kerusakan ekstra.', icon: '✧', damage: '2d6', range: 'Dekat', uses: -1, usesMax: -1, accent: 'crimson' },
      { id: 'sembunyi', name: 'Sembunyi', category: 'GERAKAN TAKTIS', info: 'Hilang di kegelapan', description: 'Menyelinap tanpa suara ke balik pilar atau bayangan.', icon: '◐', damage: 'Stealth', range: 'Diri', uses: -1, usesMax: -1, accent: 'blue' },
      { id: 'buka-kunci', name: 'Buka Kunci', category: 'KEAHLIAN', info: 'Buka pintu atau peti terkunci', description: 'Gunakan seperangkat jarum tipis untuk membuka kunci kuno.', icon: '⚷', damage: 'Util', range: 'Sentuh', uses: -1, usesMax: -1, accent: 'gold' },
    ],
  },
  {
    id: 'Cleric',
    sub: 'PENDETA',
    sym: '✚',
    diff: 3,
    desc: 'Penyembuh party. Bisa memulihkan HP dan melindungi teman dengan doa.',
    radar: [3, 1, 4, 2, 5, 3],
    baseStats: { str: 13, dex: 10, con: 14, int: 10, wis: 15, cha: 12 },
    baseHp: 22,
    baseAc: 15,
    defaultSkills: [
      { id: 'doa-sembuh', name: 'Doa Penyembuh', category: 'SIHIR CAHAYA', info: 'Pulihkan HP · 1d8+3', description: 'Alirkan cahaya hangat untuk memulihkan luka dirimu atau temanmu.', icon: '✚', damage: '+1d8+3', range: '18 m', uses: 3, usesMax: 3, accent: 'gold' },
      { id: 'api-suci', name: 'Api Suci', category: 'SIHIR SERANG', info: 'Cahaya membakar · 1d8', description: 'Turunkan pilar cahaya suci ke arah musuh dari langit.', icon: '✹', damage: '1d8', range: '18 m', uses: -1, usesMax: -1, accent: 'crimson' },
      { id: 'berkah-perisai', name: 'Berkah Perisai', category: 'SIHIR PELINDUNG', info: '+2 AC untuk teman', description: 'Lingkupi rekanmu dengan aura pelindung selama beberapa giliran.', icon: '◈', damage: '+2 AC', range: '18 m', uses: 2, usesMax: 2, accent: 'blue' },
    ],
  },
  {
    id: 'Wizard',
    sub: 'PENYIHIR',
    sym: '✦',
    diff: 4,
    desc: 'Penguasa sihir kuno. Serangan dahsyat dari jauh, tapi tubuhnya rapuh.',
    radar: [1, 3, 2, 5, 3, 2],
    baseStats: { str: 8, dex: 13, con: 12, int: 15, wis: 12, cha: 10 },
    baseHp: 16,
    baseAc: 12,
    defaultSkills: [
      { id: 'panah-sihir', name: 'Panah Sihir', category: 'SIHIR SERANG', info: '3 panah cahaya pasti kena · 3×1d4', description: 'Tiga panah cahaya melesat dan pasti kena sasaran.', icon: '✦', damage: '3×1d4', range: '36 m', uses: -1, usesMax: -1, accent: 'purple' },
      { id: 'bola-api', name: 'Bola Api', category: 'SIHIR API', info: 'Ledakan api · 2d6', description: 'Lontarkan bola api panas yang meledak di antara musuh.', icon: '✹', damage: '2d6', range: '30 m', uses: -1, usesMax: -1, accent: 'crimson' },
      { id: 'perisai-sihir', name: 'Perisai Sihir', category: 'SIHIR PELINDUNG', info: '+5 AC seketika', description: 'Dinding energi transparan melindungimu dari serangan mendadak.', icon: '◈', damage: '+5 AC', range: 'Diri', uses: 2, usesMax: 3, accent: 'blue' },
      { id: 'sihir-tidur', name: 'Sihir Tidur', category: 'SIHIR KENDALI', info: 'Tidurkan musuh lemah', description: 'Taburkan debu bintang untuk menidurkan musuh di area kecil.', icon: '☾', damage: 'Tidur', range: '27 m', uses: 1, usesMax: 2, accent: 'gold' },
    ],
  },
  {
    id: 'Bard',
    sub: 'PENYAIR',
    sym: '♪',
    diff: 3,
    desc: 'Pemusik pemberani. Membantu teman, membujuk musuh, serba bisa.',
    radar: [1, 3, 2, 3, 2, 5],
    baseStats: { str: 8, dex: 13, con: 12, int: 12, wis: 10, cha: 15 },
    baseHp: 19,
    baseAc: 13,
    defaultSkills: [
      { id: 'inspirasi-nada', name: 'Inspirasi Nada', category: 'DUKUNGAN', info: '+1d6 lemparan teman', description: 'Mainkan melodi penyemangat agar temanmu mendapat bonus dadu +1d6.', icon: '♪', damage: '+1d6', range: '18 m', uses: 3, usesMax: 3, accent: 'gold' },
      { id: 'ejekan-tajam', name: 'Ejekan Tajam', category: 'SIHIR SUARA', info: 'Ganggu fokus · 1d4', description: 'Rangkaian kata sihir yang melukai mental dan mengacaukan serangan musuh.', icon: '✦', damage: '1d4', range: '18 m', uses: -1, usesMax: -1, accent: 'purple' },
      { id: 'lagu-tenang', name: 'Lagu Penenang', category: 'PEMULIHAN', info: 'Pulihkan 1d4+2 HP', description: 'Alunan lembut yang memulihkan luka dan menenangkan suasana.', icon: '☾', damage: '+1d4+2', range: '18 m', uses: 2, usesMax: 2, accent: 'blue' },
    ],
  },
];

export function statModifier(score: number): number {
  return Math.floor((score - 10) / 2);
}

export function pointCost(score: number): number {
  if (score <= 8) return 0;
  if (score <= 13) return score - 8;
  if (score === 14) return 7;
  if (score === 15) return 9;
  if (score === 16) return 11;
  return 13;
}

export function totalPointsSpent(stats: StatBlock): number {
  return (
    pointCost(stats.str) +
    pointCost(stats.dex) +
    pointCost(stats.con) +
    pointCost(stats.int) +
    pointCost(stats.wis) +
    pointCost(stats.cha)
  );
}

export function romanChapter(n: number): string {
  const map = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
  return map[Math.max(0, Math.min(map.length - 1, Math.floor(n) - 1))] || 'I';
}
