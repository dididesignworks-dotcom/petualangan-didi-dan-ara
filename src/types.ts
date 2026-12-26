import type { StoryState } from '../engine/story';
export type PlayerSlot = 'K1' | 'K2' | 'K3';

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
  /** Jenis damage bila berbeda dari bawaan skillnya. */
  dtype?: string;
}

export interface CharacterTrait {
  id: string;
  name: string;
  desc: string;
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
  tempHp?: number;
  /** Keahlian terlatih dan mahir, berisi id dari engine/rules.js. */
  skillProfs?: string[];
  expertise?: string[];
  /** EXP sejak Lv 1 (ambang SRD 300/900/2700/6500). */
  xp?: number;
  /** Riwayat naik level. */
  levelLog?: { level: number; choiceId: string; stats?: string[]; skillId?: string }[];
  saveProfs?: string[];
  resist?: string[];
  traits?: CharacterTrait[];
  /** Inspirasi Heroik: boleh melempar ulang satu D20 yang gagal. */
  inspiration?: boolean;
  updatedAt: string;
}

/** Pilihan pemain saat membuat karakter; angkanya dihitung server. */
export interface HeroBuild {
  classId: string;
  speciesId: string;
  baseStats: StatBlock;
  boost: (keyof StatBlock)[];
  skillIds: string[];
}

/** Angka dari character sheet yang diunggah; menggantikan hitungan level 1. */
export interface SheetNumbers {
  level: number;
  stats: StatBlock;
  hpMax: number;
  ac: number;
  speed: string;
  equipmentNote: string;
}

export interface HeroDraft {
  name: string;
  portraitAssetId: string;
  background: string;
  personality: string;
  build: HeroBuild;
  sheet?: SheetNumbers;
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

/** Sikap monster yang tidak lagi bertarung. 'lumpuh' = pingsan karena sengaja tidak dibunuh. */
export type Calm = 'damai' | 'kawan' | 'kabur' | 'lumpuh';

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
  attitude?: 'musuh' | Calm;
  revealed: boolean;
  spot: { x: number; y: number };
  /** Menjaga sesuatu: tidak bisa dibujuk. */
  guardian?: boolean;
  negotiable?: boolean;
  boss?: boolean;
  /** EXP per pemain saat dikalahkan. */
  xp?: number;
  /** Anak buah biasa: boleh muncul lagi setelah dikalahkan. */
  respawn?: boolean;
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
  icon: 'bow' | 'arrows' | 'potion' | 'ring' | 'sword' | 'staff' | 'shield' | 'relic';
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
  type?: string;
  cost?: 'action' | 'bonus';
}

export interface RollRequest {
  id: string;
  kind?: 'check' | 'initiative' | 'attack' | 'damage' | 'heal' | 'save' | 'hide' | 'stabilize' | 'death';
  player: PlayerSlot;
  check: string;
  notation: string;
  dc: number | null;
  mode: 'normal' | 'adv' | 'dis';
  prompt: string;
  purpose?: string;
  /** Alasan Advantage, Disadvantage, atau perlindungan, supaya pemain belajar aturannya. */
  why?: string;
  damageType?: string;
  /** Pukulan ini bisa membuat musuh pingsan, bukan mati. */
  canSpare?: boolean;
  riders?: RollRider[];
  /** Hasil gagal yang ditahan karena pemain punya Inspirasi Heroik. */
  held?: { faces: number[]; total: number; kept: number; outcome: string };
}

export interface RollChoice {
  riderIds?: string[];
  spare?: boolean;
  decision?: 'reroll' | 'accept';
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
  calm: Calm | null;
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
  /** Versi aturan; pertarungan versi lama ditutup server. */
  rules: number;
  phase: 'initiative' | 'turn' | 'roll' | 'gm' | 'save' | 'react' | 'victory' | 'defeat' | 'peace';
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
    assist: PlayerSlot[];
    rage: PlayerSlot[];
    innate: PlayerSlot[];
    inspired: PlayerSlot[];
    vex: Partial<Record<PlayerSlot, string>>;
    sap: Record<string, PlayerSlot>;
    slow: Record<string, PlayerSlot>;
    guide: Record<string, PlayerSlot>;
    /** Serangan Siaga: slot -> id skill. */
    ready: Partial<Record<PlayerSlot, string>>;
    mark: Partial<Record<PlayerSlot, { foe: string; dice: string; type: string; name: string }>>;
    ward: Partial<Record<PlayerSlot, number>>;
  };
  /** Kondisi resmi tiap petarung, misalnya { K1: { takut: { by: 'm1' } } }. */
  conditions: Record<string, Record<string, { by: string; total?: number }>>;
  reactions: Partial<Record<PlayerSlot, boolean>>;
  death: Partial<Record<PlayerSlot, { ok: number; fail: number; stable: boolean; out: boolean }>>;
  /** Pertanyaan reaksi yang sedang menunggu jawaban pemain. */
  react: { slot: PlayerSlot; foeKey: string; skillId: string } | null;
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
    /** Serangan tersisa dari Serangan Ekstra setelah aksi Serang dipakai. */
    extra?: number;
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
  | { type: 'cast'; skillId: string; targetKey: string }
  | { type: 'buff'; skillId: string; targetKey: string }
  | { type: 'ready'; skillId: string }
  | { type: 'react'; accept: boolean }
  | { type: 'free'; text: string; targetKey: string; goal: FreeGoal; voice?: VoiceClip }
  | { type: 'dash' | 'disengage' | 'hide'; bonus?: boolean }
  | { type: 'dodge' | 'help' | 'stabilize' | 'end' | 'finish'; targetKey?: string };

/** Maksud ucapan pemain ke monster; '' = biarkan sistem menebak. */
export type FreeGoal = 'bicara' | 'damai' | 'kawan' | 'kabur' | 'aksi';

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
  /** Petualangan dengan mesin cerita (adegan, barang terbatas, EXP). Kosong = Lembah Senja / dunia buatan sendiri. */
  campaignId?: string;
  adventureTitle?: string;
  /** Petualangan satu pemain: hanya karakter K1. */
  solo?: boolean;
  /** Slot pemain yang dipakai room (demo bersama: sampai K3). Kosong = K1 & K2, atau K1 saja bila solo. */
  slots?: PlayerSlot[];
  /** Jumlah pemain demo; musuh disetel sesuai angka ini. */
  partyScale?: number;
  /** Semua pemain boleh mengirim antrean ke GM. */
  anyoneSends?: boolean;
  /** Pemain yang masuk memilih pahlawan siap pakai. */
  heroPick?: boolean;
  /** Pahlawan demo yang sudah dipakai: { diduw: 'K1', ... }. */
  demoHeroes?: Partial<Record<string, PlayerSlot>>;
  story?: StoryState | null;
  /** Chat sebelum waktu ini milik petualangan sebelumnya. */
  adventureStartAt?: number;
  previousAdventures?: { worldName: string; campaignId: string; endedAt: number }[];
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
  sender: 'K1' | 'K2' | 'K3' | 'GM' | 'SYSTEM';
  senderUid: string;
  senderName: string;
  type: 'chat' | 'roll' | 'secret_roll' | 'roll_request' | 'whisper' | 'combat';
  tone?: string;
  recipientSlot?: PlayerSlot;
  text: string;
  skillName?: string;
  voice?: { id: string; durationMs: number };
  sentToGm?: boolean;
  /** Obrolan antarpemain: tidak masuk antrean dan tidak pernah dibaca GM. */
  ooc?: boolean;
  roll?: RollPayload;
  rollRequest?: RollRequest;
  createdAt: number;
}

/** Yang sedang dikerjakan pasangan di kotak chat. */
export type TypingKind = 'ngobrol' | 'aksi' | 'suara';
export type TypingState = Partial<Record<PlayerSlot, { kind: TypingKind | ''; at: number }>>;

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

export const STAT_KEYS: { key: keyof StatBlock; label: string; eng: string }[] = [
  { key: 'str', label: 'KUAT', eng: 'STR' },
  { key: 'dex', label: 'LINCAH', eng: 'DEX' },
  { key: 'con', label: 'TAHAN', eng: 'CON' },
  { key: 'int', label: 'PINTAR', eng: 'INT' },
  { key: 'wis', label: 'BIJAK', eng: 'WIS' },
  { key: 'cha', label: 'PESONA', eng: 'CHA' },
];


export function statModifier(score: number): number {
  return Math.floor((score - 10) / 2);
}

export function romanChapter(n: number): string {
  const map = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
  return map[Math.max(0, Math.min(map.length - 1, Math.floor(n) - 1))] || 'I';
}
