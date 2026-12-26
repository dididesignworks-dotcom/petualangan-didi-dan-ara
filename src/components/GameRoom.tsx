import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Backpack,
  BookOpen,
  Check,
  CircleHelp,
  Eye,
  Footprints,
  Maximize2,
  MessageSquare,
  Shield,
  Sparkles,
  User as UserIcon,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  isQuestUnlocked,
  romanChapter,
  STAT_KEYS,
  statModifier,
  type CharacterData,
  type CharacterSkill,
  type CombatAction,
  type CombatState,
  type ItemData,
  type MessageData,
  type MonsterData,
  type NpcData,
  type PlayerSlot,
  type RoomData,
  type RollChoice,
  type RollRequest,
  type TypingKind,
  type TypingState,
  type VfxEvent,
  type VoiceClip,
} from '../types';
import {
  npcSpot,
  resolveHeroPortraitUrl,
  resolveItemImageUrl,
  resolveMonsterImageUrl,
  resolveNpcImageUrl,
  resolveNpcTokenUrl,
} from '../campaignAssets';
import { isSfxMuted, playSfx, setSfxMuted, type SfxKind } from '../utils/soundFx';
import { useBackHandler } from '../utils/backNavigation';
import { useKeyboardHeight } from '../utils/useKeyboardHeight';
import { quotaMessage } from '../utils/quota';
import { useMediaQuery } from '../utils/useMediaQuery';
import { usePartnerTyping, useTypingSignal } from '../utils/usePartnerTyping';
import {
  GoldEmblem,
  ItemGlyph,
  OctagonAvatar,
  RadarChart6,
  RuneCircleSvg,
} from './Ornaments';
import { ItemDetailModal } from './ItemDetailModal';
import { SkillDetailModal } from './SkillDetailModal';
import { diceLabel, DiceRollModal, DiceStrip } from './DiceRollModal';
import { BagPanel } from './BagPanel';
import { ChatModeBar, readChatMode, saveChatMode, TypingBubble, type ChatMode } from './ChatMode';
import { BattleLayer, BattleScroll, MapGrid, MoveBar } from './BattleMap';
import { CombatActionPanel, currentCombat, foeCondition, TurnOrderBar, useBattle, useCombatFx } from './CombatPanel';
import { CreatureModal } from './CreatureModal';
import { hpText, InspirationBadge, RulesModal, SheetRules } from './SheetRules';
import { VoiceAttachment, VoiceButton, VoicePlayer } from './VoiceNote';
import { bagOf } from '../../engine/items.js';
import { slotsOf } from '../../engine/slots.js';
import { classifySkill, itemHeal, itemTempHp } from '../../engine/skills.js';
import { WorldAssetsView } from './WorldAssetsView';
import { CharacterDetailModal } from './CharacterDetailModal';
import { ChapterBanner, FinaleOverlay, LevelUpButton, LevelUpModal, useFinale, XpBar, type LevelPick } from './StoryUi';
import { allowedLocations } from '../../engine/story.js';
import { chaptersOf } from '../../campaigns/index.js';

interface GameRoomProps {
  room: RoomData;
  characters: Record<PlayerSlot, CharacterData>;
  messages: MessageData[];
  /** Koneksi data langsung terputus dan sedang disambung ulang. */
  liveLost?: 'retry' | 'quota' | null;
  assetUrls: Record<string, string>;
  activeSlot: PlayerSlot;
  canSwitchSlot: boolean;
  canControlGm: boolean;
  isRoomOwner: boolean;
  canEditSlot: (slot: PlayerSlot) => boolean;
  onChangeSlot: (slot: PlayerSlot) => void;
  onSwitchCharacter: () => void;
  onSendMessage: (text: string, skillName?: string, voice?: VoiceClip, ooc?: boolean) => Promise<void>;
  typing: TypingState | null;
  onTyping: (kind: TypingKind | null) => void;
  onTranscribe: (wav: string) => Promise<string>;
  onLoadVoice: (voiceId: string) => Promise<string>;
  onDispatchToGm: (messageIds: string[]) => Promise<void>;
  onMarkMessagesOoc: (messageIds: string[]) => Promise<void>;
  onTriggerEncounter: (opts: {
    kind?: 'npc' | 'monster';
    targetId?: string;
    clearEncounter?: boolean;
    vfx?: string;
    sfx?: string;
    label?: string;
    statusEffect?: string;
  }) => Promise<void>;
  onSetGeminiKey: (apiKey: string) => Promise<{ ok: boolean; connected: boolean; model?: string; reply?: string }>;
  onTestGemini: () => Promise<{ ok: boolean; model?: string; reply?: string }>;
  onServerRoll: (slot: PlayerSlot, requestId: string, choice: RollChoice) => Promise<void>;
  onGiveItem: (itemId: string, qty: number, to?: string) => Promise<void>;
  onCombatAction: (slot: PlayerSlot, action: CombatAction) => Promise<void>;
  onMoveParty: (locationId: string, spotName: string) => Promise<void>;
  onLevelUp: (slot: PlayerSlot, pick: LevelPick) => Promise<void>;
  onOpenWorldSetup: () => void;
  onOpenCharacterCreator: (slot?: PlayerSlot) => void;
  onLeaveRoom: () => void;
}

type MobileTab = 'main' | 'karakter' | 'tas' | 'cerita';

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let k = 0;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const raw = match[0];
    if (raw.startsWith('**') && raw.endsWith('**')) {
      tokens.push(
        <strong key={`b-${k++}`} style={{ color: '#FFF3C9', fontWeight: 700 }}>
          {raw.slice(2, -2)}
        </strong>
      );
    } else if (raw.startsWith('`') && raw.endsWith('`')) {
      tokens.push(
        <code
          key={`c-${k++}`}
          style={{
            fontFamily: 'ui-monospace, SFMono-Regular, monospace',
            fontSize: '0.84em',
            padding: '1px 5px',
            background: 'rgba(232,207,142,0.16)',
            border: '1px solid rgba(232,207,142,0.34)',
            color: '#FFF3C9',
          }}
        >
          {raw.slice(1, -1)}
        </code>
      );
    } else if (raw.startsWith('*') && raw.endsWith('*')) {
      tokens.push(
        <em key={`i-${k++}`} style={{ color: '#E8CF8E' }}>
          {raw.slice(1, -1)}
        </em>
      );
    }
    lastIndex = regex.lastIndex;
  }
  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }
  return tokens;
}

function renderGmMessageBlocks(text: string, isMobile: boolean) {
  if (!text) return null;
  const lines = text
    .split(/\n+/)
    .map((ln) => ln.replace(/^>\s?/, '').trim())
    .filter(Boolean);

  let usedDropCap = false;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: isMobile ? 8 : 10 }}>
      {lines.map((line, idx) => {
        // Dice prompt callout (🎲 ...)
        if (/^🎲/.test(line)) {
          return (
            <div
              key={idx}
              style={{
                padding: isMobile ? '8px 10px' : '9px 13px',
                background: 'linear-gradient(90deg, rgba(201,164,92,0.18), rgba(20,16,12,0.86))',
                borderLeft: '2.5px solid #E8CF8E',
                borderTop: '1px solid rgba(232,207,142,0.22)',
                borderBottom: '1px solid rgba(232,207,142,0.22)',
                fontSize: isMobile ? 13 : 13.5,
                lineHeight: 1.45,
                color: '#EDE6D6',
              }}
            >
              {renderInlineMarkdown(line)}
            </div>
          );
        }

        // Status / Coins / Item change badge (📦 ...)
        if (/^📦/.test(line)) {
          return (
            <div
              key={idx}
              style={{
                padding: isMobile ? '6px 10px' : '7px 12px',
                background: 'rgba(26, 21, 16, 0.85)',
                border: '1px solid rgba(201,164,92,0.32)',
                fontSize: isMobile ? 12 : 12.5,
                lineHeight: 1.4,
                color: '#D8CDB6',
              }}
            >
              {renderInlineMarkdown(line)}
            </div>
          );
        }

        // Narrative paragraph (first narrative paragraph gets gold Drop Cap on PC)
        const shouldDropCap = !isMobile && !usedDropCap && /^[A-Za-zÀ-ÿ]/.test(line);
        if (shouldDropCap) {
          usedDropCap = true;
          const first = line.charAt(0);
          const rest = line.slice(1);
          return (
            <p key={idx} className="gm-narration" style={{ margin: 0 }}>
              <span className="gm-dropcap">{first}</span>
              {renderInlineMarkdown(rest)}
            </p>
          );
        }

        return (
          <p
            key={idx}
            className="gm-narration"
            style={{ margin: 0, fontSize: isMobile ? 17.5 : undefined }}
          >
            {renderInlineMarkdown(line)}
          </p>
        );
      })}
    </div>
  );
}

const LEMBAH_SENJA_MONSTER_LOC: Record<string, string> = {
  'kumbang-kristal': 'hutan-kunang',
  'serigala-kabut': 'hutan-kunang',
  'golem-kerikil': 'tambang-kristal',
  'sulur-duri-hidup': 'taman-kaca',
  'boneka-kaca': 'taman-kaca',
  'percikan-bayangan': 'pulau-mercusuar-tua',
  'kelam-bayangan-senja': 'pulau-mercusuar-tua',
};

/** Masih hidup dan belum berdamai. */
const isEnemy = (m: MonsterData) => m.hp > 0 && (!m.attitude || m.attitude === 'musuh');

function clampPct(v: number, min = 6, max = 94) {
  return Math.max(min, Math.min(max, v));
}

function getEdgeSafeLabelStyle(x: number, y: number): React.CSSProperties {
  const horiz: React.CSSProperties =
    x <= 0.22
      ? { left: -4 }
      : x >= 0.78
        ? { right: -4 }
        : { left: '50%', transform: 'translateX(-50%)' };
  const vert: React.CSSProperties =
    y <= 0.2
      ? { top: 'calc(100% + 2px)' }
      : { bottom: 'calc(100% + 2px)' };
  return { ...horiz, ...vert };
}

export function GameRoom({
  room,
  characters,
  messages,
  liveLost = null,
  typing,
  onTyping,
  assetUrls,
  activeSlot,
  canSwitchSlot,
  canControlGm,
  isRoomOwner,
  canEditSlot,
  onChangeSlot,
  onSwitchCharacter,
  onSendMessage,
  onTranscribe,
  onLoadVoice,
  onDispatchToGm,
  onMarkMessagesOoc,
  onTriggerEncounter,
  onSetGeminiKey,
  onTestGemini,
  onServerRoll,
  onCombatAction,
  onGiveItem,
  onMoveParty: moveParty,
  onLevelUp,
  onOpenWorldSetup,
  onOpenCharacterCreator,
  onLeaveRoom,
}: GameRoomProps) {
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [dispatchingGm, setDispatchingGm] = useState(false);
  const [excludedMsgIds, setExcludedMsgIds] = useState<string[]>([]);
  const [mapMode, setMapMode] = useState<'local' | 'world'>('local');
  const [mobileTab, setMobileTab] = useState<MobileTab>('main');
  const [chatMode, setChatMode] = useState<ChatMode>(readChatMode);
  const [hpTyping, setHpTyping] = useState(false);
  const keyboardHeight = useKeyboardHeight(hpTyping && mobileTab === 'main');
  const keyboardOpen = keyboardHeight !== null;
  const [seenMsgId, setSeenMsgId] = useState<string | undefined>(undefined);
  const [selectedItem, setSelectedItem] = useState<ItemData | null>(null);
  const [selectedSkill, setSelectedSkill] = useState<CharacterSkill | null>(null);
  const [detailCharSlot, setDetailCharSlot] = useState<PlayerSlot | null>(null);
  const [returnToCharSlot, setReturnToCharSlot] = useState<PlayerSlot | null>(null);
  const [diceRequest, setDiceRequest] = useState<RollRequest | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [voiceClip, setVoiceClip] = useState<VoiceClip | null>(null);
  const [inspected, setInspected] = useState<{ kind: 'monster' | 'npc'; id: string } | null>(null);
  const [showAssets, setShowAssets] = useState(false);
  const [showFullMap, setShowFullMap] = useState(false);
  const [levelOpen, setLevelOpen] = useState(false);
  const finale = useFinale(room);
  const [showRules, setShowRules] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  // Audio SFX & Realtime VFX state
  const [muted, setMuted] = useState<boolean>(() => isSfxMuted());
  const [activeVfx, setActiveVfx] = useState<VfxEvent | null>(null);
  const lastSeenVfxIdRef = useRef<string | null>(room.lastVfx?.id || null);
  const vfxTimerRef = useRef<number | null>(null);
  const [stageBusy, setStageBusy] = useState(false);

  // Local encounter portrait dismiss for non-admin/mobile players (re-opens automatically on new encounter)
  const encounterSig = room.activeEncounter
    ? `${room.activeEncounter.kind}:${room.activeEncounter.id}`
    : null;
  const [dismissedEncounterSig, setDismissedEncounterSig] = useState<string | null>(null);
  const lastSeenWhisperIdRef = useRef<string | null>(
    (() => {
      const myWhispers = messages.filter(
        (m) => m.type === 'whisper' && m.recipientSlot === activeSlot
      );
      return myWhispers.length > 0 ? myWhispers[myWhispers.length - 1].id : null;
    })()
  );

  // Quick Gemini Connect/Test Modal (accessible directly from PC top bar)
  const [showGeminiModal, setShowGeminiModal] = useState(false);
  const [geminiKeyInput, setGeminiKeyInput] = useState('');
  const [geminiBusy, setGeminiBusy] = useState(false);
  const [geminiStatus, setGeminiStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const pcChatEndRef = useRef<HTMLDivElement>(null);
  const hpChatEndRef = useRef<HTMLDivElement>(null);
  const pcInputRef = useRef<HTMLInputElement>(null);
  const hpInputRef = useRef<HTMLInputElement>(null);

  const activeChar = characters[activeSlot] || characters.K2 || characters.K1;
  const k1 = characters.K1;
  const k2 = characters.K2;
  const k3 = characters.K3;

  // ---- Dadu wajib & mode pertarungan ----
  // Pertarungan format lama belum punya papan kotak; server menutupnya saat room dibuka
  const combat = currentCombat(room);
  const roomSlots = slotsOf(room);
  const otherSlots = roomSlots.filter((s) => s !== activeSlot);
  // K1 boleh menggerakkan karakter rekan hanya bila slotnya belum dipakai siapa pun
  // (di demo bersama hanya K1 / tuan rumah yang boleh)
  const mayDriveOthers = canControlGm && (!room.anyoneSends || activeSlot === 'K1');
  /** Kontrol admin (panggung, VFX, akhiri tarung): hanya K1 / tuan rumah, juga di demo bersama. */
  const isStageAdmin = mayDriveOthers;
  const controllable: PlayerSlot[] = [
    activeSlot,
    ...(mayDriveOthers ? otherSlots.filter((s) => characters[s] && !room.claimedSlots?.[s]) : []),
  ];
  const requestOf = (slot: PlayerSlot): RollRequest | null =>
    room.pendingRollRequest?.player === slot
      ? room.pendingRollRequest
      : combat?.initiativeRequests?.[slot] || combat?.saveRequests?.[slot] || null;
  const ownRequest = requestOf(activeSlot);
  const dueRequest = ownRequest || controllable.map(requestOf).find(Boolean) || null;
  const diceResult = diceRequest
    ? messages.find((m) => m.roll?.requestId === diceRequest.id)?.roll || null
    : null;
  const nextDiceRequest =
    diceRequest && dueRequest && dueRequest.id !== diceRequest.id && dueRequest.player === diceRequest.player
      ? dueRequest
      : null;
  const { fx, busy: fxBusy } = useCombatFx(room.combatFx, Boolean(diceRequest));
  // Panggung ditahan sebentar setelah menang supaya angka damage pukulan terakhir tetap terlihat
  const lastFightRef = useRef<CombatState | null>(null);
  if (combat) lastFightRef.current = combat;
  const stageCombat = combat || (fxBusy ? lastFightRef.current : null);
  const battle = useBattle(room, controllable, onCombatAction);
  const isMyTurn = Boolean(battle.driver);
  // Laptop dengan layar pendek: panel aksi pindah ke atas chat supaya petanya tetap besar
  const shortScreen = useMediaQuery('(max-height: 779px)');

  // Setelah memilih serangan/pemulihan, popup dadu langsung terbuka
  const autoOpenedRef = useRef<string | null>(dueRequest?.id || null);
  useEffect(() => {
    if (!dueRequest) return;
    if (diceRequest) {
      // Hasil lemparan sebelumnya jangan tertimpa; popupnya menawarkan tombol LANJUT
      if (diceRequest.id === dueRequest.id) autoOpenedRef.current = dueRequest.id;
      return;
    }
    if (autoOpenedRef.current === dueRequest.id) return;
    // Dadu dari giliran musuh menunggu angka damage sebelumnya selesai tampil
    if (['save', 'death'].includes(dueRequest.kind || '') && fxBusy) return;
    autoOpenedRef.current = dueRequest.id;
    // Selain inisiatif dan permintaan GM di luar pertarungan, dadunya langsung dibuka
    if (combat && dueRequest.kind !== 'initiative') setDiceRequest(dueRequest);
  }, [dueRequest?.id, diceRequest?.id, fxBusy]);

  // Papan tarung hanya ada di peta lokasi
  useEffect(() => {
    if (combat) setMapMode('local');
  }, [combat?.id]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const showError = (err: unknown) =>
    setNotice(err instanceof Error ? err.message : 'Terjadi gangguan. Coba lagi.');

  const onMoveParty = async (locationId: string, spotName: string) => {
    if (combat || room.pendingRollRequest) {
      setNotice(combat ? 'Selesaikan pertarungan dulu sebelum berpindah.' : 'Selesaikan lemparan dadu dulu sebelum berpindah.');
      return;
    }
    // Lokasi bab berikutnya baru terbuka setelah bab ini selesai
    const storyChapters = chaptersOf(room);
    if (storyChapters && room.story && !allowedLocations(storyChapters, room.story).includes(locationId)) {
      setNotice('Lokasi itu belum terbuka. Selesaikan dulu bab ini.');
      return;
    }
    await moveParty(locationId, spotName);
  };

  // Hardware/browser Back button support for mobile tabs and modals (higher priority closes first)
  useBackHandler(mobileTab !== 'main', () => setMobileTab('main'), 20);
  useBackHandler(levelOpen, () => setLevelOpen(false), 40);
  useBackHandler(finale.open, finale.close, 45);
  useBackHandler(
    Boolean(detailCharSlot || returnToCharSlot),
    () => {
      setDetailCharSlot(null);
      setReturnToCharSlot(null);
    },
    30
  );
  useBackHandler(
    Boolean(selectedItem),
    () => {
      setSelectedItem(null);
      if (returnToCharSlot) {
        setDetailCharSlot(returnToCharSlot);
        setReturnToCharSlot(null);
      }
    },
    40
  );
  useBackHandler(
    Boolean(selectedSkill),
    () => {
      setSelectedSkill(null);
      if (returnToCharSlot) {
        setDetailCharSlot(returnToCharSlot);
        setReturnToCharSlot(null);
      }
    },
    40
  );
  useBackHandler(showFullMap, () => setShowFullMap(false), 40);
  useBackHandler(Boolean(diceRequest), () => setDiceRequest(null), 45);
  useBackHandler(showRules, () => setShowRules(false), 46);
  useBackHandler(Boolean(inspected), () => setInspected(null), 42);
  useBackHandler(Boolean(battle.plan || battle.aim), battle.clear, 25);
  useBackHandler(showAssets, () => setShowAssets(false), 45);
  useBackHandler(Boolean(showGeminiModal && isRoomOwner), () => setShowGeminiModal(false), 50);

  // Reset local encounter dismissal whenever GM/K1 summons a different NPC/monster
  useEffect(() => {
    if (!encounterSig || dismissedEncounterSig !== encounterSig) {
      setDismissedEncounterSig(null);
    }
  }, [encounterSig]);

  // Soft arcane chime when a brand-new private GM whisper arrives for this character
  useEffect(() => {
    const myWhispers = messages.filter(
      (m) => m.type === 'whisper' && m.recipientSlot === activeSlot
    );
    const latest = myWhispers[myWhispers.length - 1];
    if (!latest) return;
    if (lastSeenWhisperIdRef.current !== latest.id) {
      lastSeenWhisperIdRef.current = latest.id;
      playSfx('magic');
    }
  }, [messages, activeSlot]);

  // Realtime VFX + SFX listener triggered by GM tags or K1 Stage controls
  useEffect(() => {
    const incoming = room.lastVfx;
    if (!incoming?.id) return;
    if (lastSeenVfxIdRef.current === incoming.id) return;
    lastSeenVfxIdRef.current = incoming.id;

    if (incoming.sfx) {
      playSfx(incoming.sfx as SfxKind);
    } else if (incoming.type) {
      playSfx(incoming.type as SfxKind);
    }

    if (incoming.type) {
      setActiveVfx(incoming);
      if (vfxTimerRef.current) window.clearTimeout(vfxTimerRef.current);
      vfxTimerRef.current = window.setTimeout(() => {
        setActiveVfx(null);
      }, 1750);
    }
  }, [room.lastVfx?.id]);

  useEffect(() => {
    return () => {
      if (vfxTimerRef.current) window.clearTimeout(vfxTimerRef.current);
    };
  }, []);

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    setSfxMuted(next);
    if (!next) playSfx('talk');
  };

  // Queued player chat messages awaiting K1 / Room Master dispatch to GM
  const pendingPlayerMsgs = useMemo(
    () =>
      messages.filter(
        (m) =>
          (m.sender === 'K1' || m.sender === 'K2' || m.sender === 'K3') &&
          m.type === 'chat' &&
          m.sentToGm === false
      ),
    [messages]
  );

  const selectedPendingIds = useMemo(
    () =>
      pendingPlayerMsgs
        .filter((m) => !excludedMsgIds.includes(m.id))
        .map((m) => m.id),
    [pendingPlayerMsgs, excludedMsgIds]
  );

  const toggleMsgQueue = (msgId: string) => {
    setExcludedMsgIds((prev) =>
      prev.includes(msgId) ? prev.filter((id) => id !== msgId) : [...prev, msgId]
    );
  };

  const handleDispatchSelected = async () => {
    if (dispatchingGm || selectedPendingIds.length === 0) return;
    setDispatchingGm(true);
    playSfx('send');
    try {
      await onDispatchToGm(selectedPendingIds);
      setExcludedMsgIds((prev) => prev.filter((id) => !selectedPendingIds.includes(id)));
    } catch (err) {
      showError(err);
    } finally {
      setDispatchingGm(false);
    }
  };

  const handleMarkOocSelected = async () => {
    const ids = selectedPendingIds.length > 0 ? selectedPendingIds : pendingPlayerMsgs.map((m) => m.id);
    if (dispatchingGm || ids.length === 0) return;
    setDispatchingGm(true);
    try {
      await onMarkMessagesOoc(ids);
      setExcludedMsgIds((prev) => prev.filter((id) => !ids.includes(id)));
    } finally {
      setDispatchingGm(false);
    }
  };

  const handleQuickStageAction = async (opts: Parameters<GameRoomProps['onTriggerEncounter']>[0]) => {
    if (stageBusy) return;
    setStageBusy(true);
    try {
      await onTriggerEncounter(opts);
    } catch (err) {
      showError(err);
    } finally {
      setStageBusy(false);
    }
  };

  const handleSaveGeminiModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!geminiKeyInput.trim()) return;
    setGeminiBusy(true);
    setGeminiStatus(null);
    try {
      const res = await onSetGeminiKey(geminiKeyInput.trim());
      setGeminiKeyInput('');
      playSfx('quest');
      setGeminiStatus({
        ok: true,
        text: `Terhubung (${res.model || 'Gemini'}): “${res.reply || 'Siap memandu petualangan!'}”`,
      });
    } catch (err) {
      setGeminiStatus({
        ok: false,
        text: err instanceof Error ? err.message : 'Gagal menghubungkan Gemini API Key.',
      });
    } finally {
      setGeminiBusy(false);
    }
  };

  const handleRunGeminiTestModal = async () => {
    setGeminiBusy(true);
    setGeminiStatus(null);
    try {
      const res = await onTestGemini();
      playSfx('magic');
      setGeminiStatus({
        ok: true,
        text: `Tes berhasil (${res.model || 'Gemini'}): “${res.reply || 'Halo petualang!'}”`,
      });
    } catch (err) {
      setGeminiStatus({
        ok: false,
        text: err instanceof Error ? err.message : 'Tes Gemini gagal.',
      });
    } finally {
      setGeminiBusy(false);
    }
  };

  const currentLoc = useMemo(
    () =>
      room.locations.find((l) => l.id === room.partyLocationId) ||
      room.locations[0],
    [room.locations, room.partyLocationId]
  );

  const currentSpot = useMemo(() => {
    if (!currentLoc) return { name: '', x: 0.5, y: 0.5 };
    return (
      currentLoc.spots.find((s) => s.name === room.partySpotName) ||
      currentLoc.spots[0] || { name: '', x: 0.5, y: 0.5 }
    );
  }, [currentLoc, room.partySpotName]);

  const revealedMonster =
    room.monsters.find((m) => m.id === room.activeEncounter?.id && isEnemy(m)) || room.monsters.find((m) => m.revealed && isEnemy(m));

  const visibleMapMonsters = useMemo(() => {
    if (!currentLoc) return [];
    const living = (room.monsters || []).filter((m) => m.hp > 0 && m.attitude !== 'kabur');
    const locationMatched = living.filter((m) => {
      const locId = m.locationId || LEMBAH_SENJA_MONSTER_LOC[m.id];
      if (locId) return locId === currentLoc.id;
      if (currentLoc.type === 'desa') return m.revealed;
      return true;
    });
    const revealedHere = locationMatched.filter((m) => m.revealed);
    if (revealedHere.length > 0) return revealedHere;
    if (currentLoc.type !== 'desa' && locationMatched.length > 0) {
      return locationMatched.slice(0, 1);
    }
    return [];
  }, [room.monsters, currentLoc]);

  const mapNpcs = useMemo(
    () =>
      (room.npcs || [])
        .filter((n) => n.locationId === currentLoc?.id)
        .map((npc, i) => ({ npc, spot: npcSpot(npc, i, currentSpot.name) }))
        .filter((e): e is { npc: NpcData; spot: { x: number; y: number } } => Boolean(e.spot)),
    [room.npcs, currentLoc, currentSpot.name]
  );

  const unlockedQuests = useMemo(
    () => (room.quests || []).filter(isQuestUnlocked),
    [room.quests]
  );

  // @skill autocomplete detection
  const skillQueryMatch = inputText.match(/@([^\s@]*)$/);
  const filteredSkills = useMemo(() => {
    if (!skillQueryMatch) return [];
    const q = skillQueryMatch[1].toLowerCase();
    return (activeChar?.skills || []).filter((sk) =>
      sk.name.toLowerCase().includes(q)
    );
  }, [skillQueryMatch, activeChar]);

  useEffect(() => {
    // Gulung hanya kotak chat, bukan seluruh halaman
    for (const end of [pcChatEndRef.current, hpChatEndRef.current]) {
      const box = end?.parentElement;
      box?.scrollTo({ top: box.scrollHeight, behavior: 'smooth' });
    }
  }, [messages[messages.length - 1]?.id, room.gmTyping, isMyTurn, dueRequest?.id]);

  // Dua slot lain (slot ketiga hanya terisi di demo 3 pemain)
  const [partnerSlot, thirdSlot] = (['K1', 'K2', 'K3'] as PlayerSlot[]).filter((s) => s !== activeSlot);
  const partnerTyping = usePartnerTyping(typing, partnerSlot, messages.filter((m) => m.sender === partnerSlot).pop()?.id);
  const thirdTyping = usePartnerTyping(typing, thirdSlot, messages.filter((m) => m.sender === thirdSlot).pop()?.id);
  const signalTyping = useTypingSignal(onTyping);
  /** Selama bertarung kotak chat selalu untuk ngobrol; aksi dipilih lewat panel giliran. */
  const chatting = Boolean(combat) || chatMode === 'ngobrol';

  const pickChatMode = (mode: ChatMode) => {
    setChatMode(mode);
    saveChatMode(mode);
    if (inputText.trim()) signalTyping(mode);
  };

  const handleType = (value: string) => {
    setInputText(value);
    signalTyping(value.trim() ? (chatting ? 'ngobrol' : 'aksi') : null);
  };

  // Tanda mengetik muncul di ujung chat: ikut gulung hanya bila pemain memang sedang di bawah
  useEffect(() => {
    if (!partnerTyping) return;
    for (const end of [pcChatEndRef.current, hpChatEndRef.current]) {
      const box = end?.parentElement;
      if (box && box.scrollHeight - box.scrollTop - box.clientHeight < 140) box.scrollTop = box.scrollHeight;
    }
  }, [partnerTyping]);

  // Tab baru dibuka, keyboard muncul, atau antrean berubah: chat terakhir harus tetap terlihat
  useEffect(() => {
    const box = hpChatEndRef.current?.parentElement;
    if (box) box.scrollTop = box.scrollHeight;
  }, [mobileTab, keyboardHeight, pendingPlayerMsgs.length]);

  // Penanda chat baru saat pemain HP sedang membuka tab lain
  const lastMsgId = messages[messages.length - 1]?.id;
  useEffect(() => {
    if (mobileTab === 'main') setSeenMsgId(lastMsgId);
  }, [mobileTab, lastMsgId]);
  const hasUnread = mobileTab !== 'main' && lastMsgId !== seenMsgId;

  const handleInsertSkill = (sk: CharacterSkill) => {
    setInputText((prev) => prev.replace(/@[^\s@]*$/, `@${sk.name} `));
    pcInputRef.current?.focus();
    hpInputRef.current?.focus();
  };

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = inputText.trim();
    if (!clean || sending) return;
    const clip = voiceClip;
    setSending(true);
    setInputText('');
    signalTyping(null);
    setVoiceClip(null);
    playSfx('send');
    try {
      await onSendMessage(clean, undefined, clip || undefined, chatting);
    } catch (err) {
      setInputText(clean);
      setVoiceClip(clip);
      showError(err);
    } finally {
      setSending(false);
    }
  };

  const handleUseSkillFromModal = async (sk: CharacterSkill) => {
    setSelectedSkill(null);
    setReturnToCharSlot(null);
    setMobileTab('main');
    if (ownRequest) {
      setNotice(`Lempar dadu ${ownRequest.check} dulu.`);
      return;
    }
    if (combat) {
      if (battle.driver !== activeSlot) setNotice('Belum giliranmu.');
      else if (classifySkill(sk) === 'attack' && battle.target) {
        await onCombatAction(activeSlot, { type: 'attack', skillId: sk.id, targetKey: battle.target.key }).catch(showError);
      } else setNotice('Pakai skill ini lewat panel giliran.');
      return;
    }
    setSending(true);
    playSfx('magic');
    try {
      await onSendMessage(`@${sk.name} — aku menggunakan ${sk.name}!`, sk.name);
    } catch (err) {
      showError(err);
    } finally {
      setSending(false);
    }
  };

  const handleUseItemFromModal = async (it: ItemData) => {
    setSelectedItem(null);
    setReturnToCharSlot(null);
    setMobileTab('main');
    if (ownRequest) {
      setNotice(`Lempar dadu ${ownRequest.check} dulu.`);
      return;
    }
    if (combat) {
      setNotice(itemHeal(it) || itemTempHp(it) ? 'Pakai item ini lewat panel giliran.' : 'Tulis lewat "Aksi bebas" saat giliranmu.');
      return;
    }
    setSending(true);
    playSfx('send');
    try {
      await onSendMessage(`Aku memakai ${it.name}.`);
    } catch (err) {
      showError(err);
    } finally {
      setSending(false);
    }
  };

  const openItem = (it: ItemData) => {
    setReturnToCharSlot(null);
    setSelectedItem(it);
  };

  const giveMates = otherSlots.filter((s) => characters[s]).map((s) => ({ slot: s, name: characters[s].name || s }));
  const handleGiveItem = async (it: ItemData, qty: number, to?: string) => {
    try {
      await onGiveItem(it.id, qty, to);
      playSfx('quest');
      setSelectedItem(null);
      setReturnToCharSlot(null);
    } catch (err) {
      showError(err);
    }
  };

  const handleTalkTo = (name: string) => {
    setInspected(null);
    setShowFullMap(false);
    setMobileTab('main');
    setInputText((prev) => prev || `Aku menghampiri ${name} dan berkata, `);
    window.setTimeout(() => {
      pcInputRef.current?.focus();
      hpInputRef.current?.focus();
    }, 60);
  };

  const voiceButton = (
    <VoiceButton
      disabled={sending}
      onRecording={() => signalTyping('suara')}
      onTranscribe={onTranscribe}
      onError={setNotice}
      onResult={(text, clip) => {
        setVoiceClip(clip);
        if (text) setInputText((prev) => `${prev} ${text}`.trim());
      }}
    />
  );

  const handleCopyCode = () => {
    navigator.clipboard?.writeText(room.code).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const highestStatKey = useMemo(() => {
    if (!activeChar?.stats) return 'int';
    return STAT_KEYS.reduce((best, cur) =>
      activeChar.stats[cur.key] > activeChar.stats[best.key] ? cur : best
    ).key;
  }, [activeChar]);

  const inspectMonster = (monsterId: string) => setInspected({ kind: 'monster', id: monsterId });

  const renderMapCanvas = (mode: 'pc' | 'hp-compact' | 'hp-full') => {
    const isCompact = mode === 'hp-compact';
    const isFullMobile = mode === 'hp-full';
    const isPc = mode === 'pc';
    const isWorld = mapMode === 'world' && !stageCombat;
    const bgUrl = isWorld
      ? room.worldMapAssetId
        ? assetUrls[room.worldMapAssetId]
        : ''
      : currentLoc?.localMapAssetId
        ? assetUrls[currentLoc.localMapAssetId]
        : '';

    const spotX = currentSpot.x * 100;
    const spotY = currentSpot.y * 100;
    const xSpread = isCompact ? 3.5 : 2.6;
    const yBias = isCompact ? 0 : spotY > 82 ? -2.4 : 2.8;
    const tokenSize = isCompact ? 24 : isFullMobile ? 26 : 32;
    const tokenFont = isCompact ? 9 : isFullMobile ? 10 : 10.5;
    const worldPinX = (currentLoc?.pin?.x ?? 0.5) * 100;
    const worldPinY = (currentLoc?.pin?.y ?? 0.5) * 100;

    const wrapStage = (stage: React.ReactElement) =>
      stageCombat && !isPc ? (
        <BattleScroll combat={stageCombat} focusKey={fx?.key || stageCombat.order[stageCombat.turnIndex]?.key || null}>
          {stage}
        </BattleScroll>
      ) : (
        stage
      );

    return (
      <div
        className="glass-panel"
        style={{
          position: 'relative',
          overflow: 'hidden',
          border: '1px solid rgba(232,207,142,0.34)',
          background: '#0F0C09',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          width: '100%',
          flexShrink: 0,
        }}
      >
        {/* Sleek Top Control Strip (PC) — sits above full-width 16:9 map so nothing covers the artwork */}
        {isPc && (
          <div
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              padding: '6px 12px',
              background: 'linear-gradient(180deg, rgba(24,19,14,0.96), rgba(14,11,9,0.96))',
              borderBottom: '1px solid rgba(232,207,142,0.24)',
              zIndex: 9,
            }}
          >
            <button
              type="button"
              className="btn-outline"
              style={{ minHeight: 28, flexShrink: 0 }}
              onClick={() => setMapMode(isWorld ? 'local' : 'world')}
            >
              <span style={{ minHeight: 26, padding: '0 12px', fontSize: 9.5 }}>
                {isWorld ? '← MAP KECIL' : '← WORLD MAP'}
              </span>
            </button>
            <div
              className="font-cz"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 10,
                color: '#FFF3C9',
                letterSpacing: '0.12em',
                minWidth: 0,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              <span className="dia" style={{ width: 6, height: 6, flexShrink: 0 }} />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {isWorld
                  ? 'WORLD MAP · KLIK PIN UNTUK PINDAH'
                  : `${(currentLoc?.name || 'LOKASI').toUpperCase()}${currentSpot.name ? ` · ${currentSpot.name.toUpperCase()}` : ''}`}
                {stageCombat && stageCombat.round > 0 ? ` · RONDE ${stageCombat.round}` : ''}
              </span>
            </div>
            <div
              className="font-cz"
              style={{
                fontSize: 10,
                color: '#C9A45C',
                letterSpacing: '0.15em',
                flexShrink: 0,
              }}
            >
              {stageCombat && isStageAdmin && combat ? (
                <button
                  type="button"
                  className="stage-stop"
                  disabled={stageBusy}
                  onClick={() => {
                    if (window.confirm('Akhiri pertarungan sekarang tanpa pemenang?')) handleQuickStageAction({ clearEncounter: true });
                  }}
                >
                  AKHIRI TARUNG
                </button>
              ) : (
                `BAB ${romanChapter(room.chapter)} · ${room.chapterTime.toUpperCase()}`
              )}
            </div>
          </div>
        )}

        {/* K1 / Room Master Quick Stage & VFX Bar (PC only) */}
        {isPc && isStageAdmin && !stageCombat && (
          <div
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              flexWrap: 'wrap',
              padding: '5px 12px',
              background: 'rgba(13,10,8,0.94)',
              borderBottom: '1px solid rgba(232,207,142,0.16)',
              zIndex: 9,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
              <span className="font-cz" style={{ fontSize: 9, color: '#A89C86', letterSpacing: '0.12em' }}>
                PANGGUNG:
              </span>
              <select
                aria-label="Tampilkan NPC atau Monster di atas peta"
                value={
                  room.activeEncounter
                    ? `${room.activeEncounter.kind}:${room.activeEncounter.id}`
                    : ''
                }
                disabled={stageBusy || Boolean(combat)}
                onChange={(e) => {
                  const val = e.target.value;
                  if (!val) {
                    handleQuickStageAction({ clearEncounter: true });
                    return;
                  }
                  const [kind, targetId] = val.split(':');
                  handleQuickStageAction({
                    kind: kind === 'monster' ? 'monster' : 'npc',
                    targetId,
                    vfx: kind === 'monster' ? 'alert' : 'talk',
                    sfx: kind === 'monster' ? 'alert' : 'talk',
                  });
                }}
                style={{
                  height: 26,
                  background: '#17120E',
                  border: '1px solid rgba(232,207,142,0.34)',
                  color: '#EDE6D6',
                  fontSize: 11,
                  padding: '0 8px',
                  maxWidth: 'clamp(110px, 11vw, 210px)',
                }}
              >
                <option value="">— Tanpa Potret di Peta —</option>
                {(room.npcs || []).length > 0 && (
                  <optgroup label="Tokoh / NPC">
                    {(room.npcs || []).map((n) => (
                      <option key={n.id} value={`npc:${n.id}`}>
                        NPC: {n.name}
                      </option>
                    ))}
                  </optgroup>
                )}
                {(room.monsters || []).length > 0 && (
                  <optgroup label="Monster">
                    {(room.monsters || []).map((m) => (
                      <option key={m.id} value={`monster:${m.id}`}>
                        Lawan: {m.name}
                        {m.hp <= 0 ? ' (kalah)' : ''}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
              {(
                [
                  ['slash', 'SLASH', 'TEBASAN!', undefined],
                  ['stagger', 'STAGGER', 'STAGGER!', 'stagger'],
                  ['stunned', 'STUNNED', 'STUNNED!', 'stunned'],
                  ['magic', 'SIHIR', 'MANTRA!', undefined],
                  ['heal', 'HEAL', 'PULIH!', 'buffed'],
                  ['alert', 'BAHAYA', 'BAHAYA!', undefined],
                ] as const
              ).map(([type, btnLabel, bannerLabel, statusEff]) => (
                <button
                  key={type}
                  type="button"
                  disabled={stageBusy}
                  onClick={() =>
                    handleQuickStageAction({
                      vfx: type,
                      sfx: type,
                      label: bannerLabel,
                      statusEffect: statusEff,
                    })
                  }
                  className="font-cz"
                  style={{
                    height: 24,
                    padding: '0 7px',
                    fontSize: 8.5,
                    letterSpacing: '0.08em',
                    border:
                      type === 'stagger' || type === 'alert'
                        ? '1px solid rgba(210,85,63,0.48)'
                        : type === 'magic'
                          ? '1px solid rgba(180,156,240,0.48)'
                          : type === 'heal'
                            ? '1px solid rgba(143,209,111,0.48)'
                            : '1px solid rgba(232,207,142,0.34)',
                    background: 'rgba(26,21,16,0.9)',
                    color:
                      type === 'stagger' || type === 'alert'
                        ? '#F08C6E'
                        : type === 'magic'
                          ? '#D5C2FF'
                          : type === 'heal'
                            ? '#8FD16F'
                            : '#E8CF8E',
                  }}
                >
                  {btnLabel}
                </button>
              ))}
              {room.activeEncounter && (
                <button
                  type="button"
                  disabled={stageBusy}
                  onClick={() => {
                    handleQuickStageAction({ clearEncounter: true });
                  }}
                  className="font-cz"
                  style={{
                    height: 24,
                    padding: '0 7px',
                    fontSize: 8.5,
                    border: '1px solid rgba(168,156,134,0.35)',
                    background: 'transparent',
                    color: '#A89C86',
                  }}
                >
                  TUTUP
                </button>
              )}
            </div>
          </div>
        )}

        {/* Exact 16:9 Coordinate Stage: full-width on PC & HP modal, pixel-accurate pins & tokens */}
        {wrapStage(<div
          className={`map-stage ${activeVfx ? `vfx-${activeVfx.type}` : ''}`}
          style={{
            // Di HP peta tarung lebih lebar dari layar supaya tiap kotak bisa diketuk, lalu digeser ke samping
            width: isCompact && stageCombat ? 'var(--battle-width)' : '100%',
            maxWidth: isCompact && !stageCombat ? 'calc(230px * 16 / 9)' : undefined,
            background: bgUrl
              ? '#120F0C'
              : 'radial-gradient(ellipse 75% 75% at 50% 45%, #231C14, #0F0C09 82%)',
          }}
        >
          {bgUrl && (
            <img
              src={bgUrl}
              alt={isWorld ? room.worldName : currentLoc?.name || 'Peta'}
              draggable={false}
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'fill',
                display: 'block',
                userSelect: 'none',
                pointerEvents: 'none',
              }}
            />
          )}

          {/* Compact HP Overlay HUD: sleek non-blocking top-left location badge + top-right expand */}
          {isCompact && !stageCombat && (
            <>
              {currentLoc && (
                <div
                  className="font-cz"
                  style={{
                    position: 'absolute',
                    top: 6,
                    left: 6,
                    zIndex: 8,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    maxWidth: 'calc(100% - 46px)',
                    padding: '3px 8px',
                    background: 'rgba(13,11,9,0.8)',
                    border: '1px solid rgba(232,207,142,0.38)',
                    color: '#FFF3C9',
                    fontSize: 9,
                    fontWeight: 700,
                    letterSpacing: '0.08em',
                    pointerEvents: 'none',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  <span className="dia" style={{ width: 6, height: 6, flexShrink: 0 }} />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {isWorld
                      ? `WORLD MAP · ${currentLoc.name.toUpperCase()}`
                      : `${currentLoc.name.toUpperCase()}${currentSpot.name ? ` · ${currentSpot.name}` : ''}`}
                  </span>
                </div>
              )}
              <button
                type="button"
                aria-label="Perbesar peta"
                onClick={() => setShowFullMap(true)}
                style={{
                  position: 'absolute',
                  top: 6,
                  right: 6,
                  zIndex: 8,
                  width: 28,
                  height: 28,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: 'rgba(13,11,9,0.78)',
                  border: '1px solid rgba(232,207,142,0.42)',
                  color: '#E8CF8E',
                }}
              >
                <Maximize2 size={13} />
              </button>
            </>
          )}

          {/* World Pins OR Local Spots + Tokens */}
          {isWorld ? (
            <>
              {room.locations.map((loc) => {
                const isHere = loc.id === currentLoc?.id;
                return (
                  <button
                    key={loc.id}
                    type="button"
                    className={`map-pin ${isHere ? 'is-active' : ''}`}
                    style={{ left: `${loc.pin.x * 100}%`, top: `${loc.pin.y * 100}%` }}
                    onClick={() => {
                      onMoveParty(loc.id, loc.spots[0]?.name || '');
                      setMapMode('local');
                    }}
                  >
                    <span
                      className="dia"
                      style={{
                        width: isHere ? 9 : 7,
                        height: isHere ? 9 : 7,
                        boxShadow: isHere ? '0 0 10px #FFF3C9' : undefined,
                      }}
                    />
                    <span
                      className="map-spot-label"
                      style={{
                        ...getEdgeSafeLabelStyle(loc.pin.x, loc.pin.y),
                        fontSize: isFullMobile ? 9 : 10,
                      }}
                    >
                      {loc.name}
                    </span>
                  </button>
                );
              })}

              {/* Party Mini-Tokens on World Map */}
              {currentLoc && (
                <>
                  <div
                    className={`map-token ${activeSlot === 'K1' ? 'map-token-self' : ''}`}
                    title={k1?.name || 'Karakter 1'}
                    style={{
                      width: 22,
                      height: 22,
                      left: `${clampPct(worldPinX - 2.6, 5, 95)}%`,
                      top: `${clampPct(worldPinY + 5.5, 8, 92)}%`,
                    }}
                  >
                    <span style={{ fontSize: 8.5 }}>
                      {resolveHeroPortraitUrl(k1, assetUrls, 'avatar') ? (
                        <img
                          src={resolveHeroPortraitUrl(k1, assetUrls, 'avatar')}
                          alt="K1"
                          style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center 15%' }}
                        />
                      ) : (
                        'K1'
                      )}
                    </span>
                  </div>
                  {k2 && (
                  <div
                    className={`map-token ${activeSlot === 'K2' ? 'map-token-self' : ''}`}
                    title={k2?.name || 'Karakter 2'}
                    style={{
                      width: 22,
                      height: 22,
                      left: `${clampPct(worldPinX + 2.6, 5, 95)}%`,
                      top: `${clampPct(worldPinY + 6.5, 8, 92)}%`,
                    }}
                  >
                    <span style={{ fontSize: 8.5 }}>
                      {resolveHeroPortraitUrl(k2, assetUrls, 'avatar') ? (
                        <img
                          src={resolveHeroPortraitUrl(k2, assetUrls, 'avatar')}
                          alt="K2"
                          style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center 15%' }}
                        />
                      ) : (
                        'K2'
                      )}
                    </span>
                  </div>
                  )}
                  {k3 && (
                  <div
                    className={`map-token ${activeSlot === 'K3' ? 'map-token-self' : ''}`}
                    title={`${k3.name || 'Karakter 3'}`}
                    style={{ width: 22, height: 22, left: `${clampPct(worldPinX, 5, 95)}%`, top: `${clampPct(worldPinY + 9.5, 8, 92)}%` }}
                  >
                    <span style={{ fontSize: 8.5 }}>
                      {resolveHeroPortraitUrl(k3, assetUrls, 'avatar') ? (
                        <img
                          src={resolveHeroPortraitUrl(k3, assetUrls, 'avatar')}
                          alt="K3"
                          style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center 15%' }}
                        />
                      ) : (
                        'K3'
                      )}
                    </span>
                  </div>
                  )}
                </>
              )}
            </>
          ) : stageCombat ? (
            <BattleLayer combat={stageCombat} characters={characters} assetUrls={assetUrls} battle={battle} fx={fx} />
          ) : (
            <>
              <MapGrid locationId={currentLoc?.id || ''} />
              {/* Exact spot beacon underneath current spot */}
              <div
                className="map-spot-beacon"
                aria-hidden="true"
                style={{ left: `${spotX}%`, top: `${spotY}%` }}
              />

              {/* Clickable Local Spot Pins (PC & Mobile Fullscreen Map) */}
              {!isCompact &&
                currentLoc?.spots.map((sp) => {
                  const isSpotHere = sp.name === currentSpot.name;
                  return (
                    <button
                      key={sp.name}
                      type="button"
                      className={`map-pin ${isSpotHere ? 'is-active' : ''}`}
                      style={{ left: `${sp.x * 100}%`, top: `${sp.y * 100}%` }}
                      onClick={() => onMoveParty(currentLoc.id, sp.name)}
                    >
                      <span
                        className="dia"
                        style={{
                          width: isSpotHere ? 8 : 6,
                          height: isSpotHere ? 8 : 6,
                          boxShadow: isSpotHere ? '0 0 10px #FFF3C9' : undefined,
                        }}
                      />
                      <span
                        className="map-spot-label"
                        style={{
                          ...getEdgeSafeLabelStyle(sp.x, sp.y),
                          fontSize: isFullMobile ? 9 : 10,
                        }}
                      >
                        {sp.name}
                      </span>
                    </button>
                  );
                })}

              {/* Accurate K1 & K2 Tokens positioned directly at currentSpot */}
              <div
                className={`map-token ${activeSlot === 'K1' ? 'map-token-self' : ''}`}
                title={`${k1?.name || 'Karakter 1'} (K1)`}
                style={{
                  width: tokenSize,
                  height: tokenSize,
                  left: `${clampPct(spotX - xSpread, 5, 95)}%`,
                  top: `${clampPct(spotY + yBias - 0.5, 8, 92)}%`,
                }}
              >
                <span style={{ fontSize: tokenFont }}>
                  {resolveHeroPortraitUrl(k1, assetUrls, 'avatar') ? (
                    <img
                      src={resolveHeroPortraitUrl(k1, assetUrls, 'avatar')}
                      alt="K1"
                      style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center 15%' }}
                    />
                  ) : (
                    'K1'
                  )}
                </span>
              </div>
              {k2 && (
              <div
                className={`map-token ${activeSlot === 'K2' ? 'map-token-self' : ''}`}
                title={`${k2?.name || 'Karakter 2'} (K2)`}
                style={{
                  width: tokenSize,
                  height: tokenSize,
                  left: `${clampPct(spotX + xSpread, 5, 95)}%`,
                  top: `${clampPct(spotY + yBias + 1.0, 8, 92)}%`,
                }}
              >
                <span style={{ fontSize: tokenFont }}>
                  {resolveHeroPortraitUrl(k2, assetUrls, 'avatar') ? (
                    <img
                      src={resolveHeroPortraitUrl(k2, assetUrls, 'avatar')}
                      alt="K2"
                      style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center 15%' }}
                    />
                  ) : (
                    'K2'
                  )}
                </span>
              </div>
              )}
              {k3 && (
                  <div
                    className={`map-token ${activeSlot === 'K3' ? 'map-token-self' : ''}`}
                    title={`${k3.name || 'Karakter 3'} (K3)`}
                    style={{ width: tokenSize, height: tokenSize, left: `${clampPct(spotX, 5, 95)}%`, top: `${clampPct(spotY + yBias + 3.5, 8, 92)}%` }}
                  >
                    <span style={{ fontSize: tokenFont }}>
                      {resolveHeroPortraitUrl(k3, assetUrls, 'avatar') ? (
                        <img
                          src={resolveHeroPortraitUrl(k3, assetUrls, 'avatar')}
                          alt="K3"
                          style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center 15%' }}
                        />
                      ) : (
                        'K3'
                      )}
                    </span>
                  </div>
                  )}

              {/* Penghuni lokasi: ketuk untuk melihat detail atau mengajak bicara */}
              {mapNpcs.map(({ npc, spot }) => {
                const face = resolveNpcTokenUrl(npc, assetUrls);
                return (
                  <button
                    key={npc.id}
                    type="button"
                    className={`map-being is-npc ${room.activeEncounter?.id === npc.id ? 'is-talking' : ''}`}
                    style={{ width: tokenSize, height: tokenSize, left: `${spot.x * 100}%`, top: `${spot.y * 100}%` }}
                    aria-label={`Lihat ${npc.name}`}
                    onClick={() => setInspected({ kind: 'npc', id: npc.id })}
                  >
                    {face ? <img src={face} alt="" draggable={false} /> : npc.name.charAt(0)}
                    {!isCompact && <span className="map-being-name">{npc.name}</span>}
                  </button>
                );
              })}
              {visibleMapMonsters.map((m) => {
                const face = m.revealed ? resolveMonsterImageUrl(m, assetUrls, 'token') : '';
                const friendly = m.attitude === 'kawan' || m.attitude === 'damai';
                const at = {
                  width: tokenSize,
                  height: tokenSize,
                  left: `${clampPct(m.spot.x * 100, 6, 94)}%`,
                  top: `${clampPct(m.spot.y * 100, 8, 92)}%`,
                };
                if (!m.revealed) {
                  return (
                    <div key={m.id} className="map-enemy-marker" title="Bahaya mengintai" style={at}>
                      ?
                    </div>
                  );
                }
                return (
                  <button
                    key={m.id}
                    type="button"
                    className={`map-being ${friendly ? 'is-friend' : 'is-monster'}`}
                    style={at}
                    aria-label={`Lihat ${m.name}`}
                    onClick={() => inspectMonster(m.id)}
                  >
                    {face ? <img src={face} alt="" draggable={false} /> : '!'}
                    {!isCompact && <span className="map-being-name">{m.name}</span>}
                  </button>
                );
              })}
            </>
          )}

          {/* NPC / Monster Encounter Portrait Overlay Above Map */}
          {room.activeEncounter && !stageCombat && (() => {
            const enc = room.activeEncounter;
            const isMonster = enc.kind === 'monster';
            const isLocallyHidden = Boolean(!isStageAdmin && encounterSig && dismissedEncounterSig === encounterSig);

            if (isLocallyHidden) {
              return (
                <button
                  type="button"
                  onClick={() => setDismissedEncounterSig(null)}
                  className="font-cz"
                  style={{
                    position: 'absolute',
                    left: 8,
                    bottom: 8,
                    zIndex: 13,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '4px 10px',
                    background: isMonster ? 'rgba(42,14,11,0.92)' : 'rgba(20,16,12,0.92)',
                    border: isMonster
                      ? '1px solid rgba(224,96,74,0.65)'
                      : '1px solid rgba(232,207,142,0.52)',
                    color: isMonster ? '#FFB09C' : '#FFF3C9',
                    fontSize: 9.5,
                    letterSpacing: '0.1em',
                    boxShadow: '0 4px 14px rgba(0,0,0,0.65)',
                  }}
                >
                  <span>✦</span>
                  <span>{enc.name.toUpperCase()}</span>
                </button>
              );
            }

            const liveMonster = isMonster ? (room.monsters || []).find((m) => m.id === enc.id) : null;
            const liveNpc = !isMonster ? (room.npcs || []).find((n) => n.id === enc.id) : null;
            const encName = enc.name;
            const encImgUrl = isMonster
              ? resolveMonsterImageUrl(liveMonster || enc, assetUrls)
              : resolveNpcImageUrl(
                  liveNpc || { id: enc.id, name: enc.name, imageAssetId: enc.imageAssetId || '' },
                  assetUrls
                );
            const friendly = liveMonster?.attitude === 'kawan' || liveMonster?.attitude === 'damai';
            const condition = liveMonster ? foeCondition(liveMonster.hp, liveMonster.hpMax) : null;
            const statusText = enc.statusEffect && enc.statusEffect !== 'normal' ? enc.statusEffect.toUpperCase() : '';

            return (
              <div
                className={`encounter-overlay ${isMonster ? 'is-monster' : ''} ${isCompact ? 'is-compact' : ''}`}
              >
                <div
                  className={`encounter-stage-card ${isMonster ? 'is-monster' : ''} ${
                    activeVfx ? `vfx-${activeVfx.type}` : ''
                  }`}
                >
                  <div className="encounter-portrait-wrap">
                    {encImgUrl ? (
                      <img src={encImgUrl} alt={enc.name} />
                    ) : (
                      <div style={{ textAlign: 'center', padding: 6 }}>
                        <div
                          className="font-deco"
                          style={{
                            fontSize: isCompact ? 24 : 34,
                            color: isMonster ? '#F08C6E' : '#E8CF8E',
                            lineHeight: 1,
                          }}
                        >
                          {encName.charAt(0).toUpperCase()}
                        </div>
                        <div
                          className="font-cz"
                          style={{
                            fontSize: 8,
                            color: '#A89C86',
                            marginTop: 4,
                            letterSpacing: '0.12em',
                          }}
                        >
                          {isMonster ? 'MONSTER' : 'TOKOH'}
                        </div>
                      </div>
                    )}
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span
                          className="font-cz"
                          style={{
                            fontSize: 8.5,
                            padding: '2px 6px',
                            background: isMonster ? 'rgba(210,85,63,0.22)' : 'rgba(232,207,142,0.16)',
                            border: isMonster
                              ? '1px solid rgba(224,96,74,0.6)'
                              : '1px solid rgba(232,207,142,0.45)',
                            color: isMonster ? '#FFB09C' : '#FFF3C9',
                            letterSpacing: '0.14em',
                          }}
                        >
                          {isMonster ? (friendly ? 'MONSTER BERSAHABAT' : 'MONSTER') : 'INTERAKSI NPC'}
                        </span>
                        {statusText && (
                          <span
                            className="font-cz"
                            style={{
                              fontSize: 8.5,
                              padding: '2px 6px',
                              background: 'rgba(255,215,90,0.2)',
                              border: '1px solid rgba(255,230,130,0.65)',
                              color: '#FFF3B0',
                              letterSpacing: '0.12em',
                            }}
                          >
                            ⚡ {statusText}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        aria-label="Tutup potret interaksi"
                        onClick={() => {
                          if (isStageAdmin) {
                            handleQuickStageAction({ clearEncounter: true });
                          } else if (encounterSig) {
                            setDismissedEncounterSig(encounterSig);
                          }
                        }}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: '#E8CF8E',
                          padding: 4,
                          display: 'flex',
                          flexShrink: 0,
                        }}
                      >
                        <X size={isCompact ? 17 : 15} />
                      </button>
                    </div>

                    <div
                      className="font-deco gold-text"
                      style={{
                        fontSize: isCompact ? 15 : 20,
                        marginTop: 4,
                        lineHeight: 1.15,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {encName.toUpperCase()}
                    </div>
                    {enc.subtitle && !isMonster && (
                      <div
                        style={{
                          fontSize: isCompact ? 10.5 : 12,
                          color: '#C9BFA8',
                          marginTop: 2,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {enc.subtitle}
                      </div>
                    )}

                    {condition && (
                      <div className="font-cz" style={{ marginTop: 5, fontSize: 10.5, letterSpacing: '0.12em', color: condition.color }}>
                        KONDISI · {condition.label}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Realtime VFX Particle / Impact Layer */}
          {activeVfx && (
            <div key={activeVfx.id} className="vfx-fx-layer" aria-hidden="true">
              {activeVfx.type === 'slash' && <div className="vfx-slash-beam" />}
              {activeVfx.type === 'stagger' && <div className="vfx-stagger-flash" />}
              {activeVfx.type === 'stunned' && (
                <div className="vfx-stun-ring">
                  <span className="vfx-stun-star" style={{ top: -12, left: 16 }}>
                    ✦
                  </span>
                  <span className="vfx-stun-star" style={{ top: -10, right: 14 }}>
                    ★
                  </span>
                  <span className="vfx-stun-star" style={{ bottom: -12, left: '46%' }}>
                    ✦
                  </span>
                </div>
              )}
              {activeVfx.type === 'magic' && <div className="vfx-magic-ring" />}
              {activeVfx.type === 'heal' && <div className="vfx-heal-veil" />}
              {activeVfx.type === 'alert' && <div className="vfx-alert-vignette" />}
              {activeVfx.label && <div className="vfx-banner-pill">{activeVfx.label}</div>}
            </div>
          )}
        </div>)}
        {stageCombat && <MoveBar combat={stageCombat} battle={battle} />}
      </div>
    );
  };

  const renderMessageBubble = (msg: MessageData, isMobile: boolean) => {
    // Private GM Whisper: ONLY visible to the intended character (K1 or K2)!
    if (msg.type === 'whisper') {
      if (msg.recipientSlot !== activeSlot) {
        return null;
      }
      const targetName =
        (msg.recipientSlot ? characters[msg.recipientSlot]?.name : activeChar?.name) ||
        activeSlot;
      return (
        <div
          key={msg.id}
          style={{
            padding: isMobile ? '11px 13px' : '13px 16px',
            background:
              'radial-gradient(ellipse 90% 90% at 12% 15%, rgba(154,123,230,0.22), rgba(18,14,24,0.92) 72%)',
            border: '1px solid rgba(180,156,240,0.58)',
            borderLeft: '3px solid #D5C2FF',
            boxShadow: '0 8px 24px rgba(0,0,0,0.52), 0 0 18px rgba(154,123,230,0.16)',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              flexWrap: 'wrap',
              marginBottom: 7,
            }}
          >
            <span
              className="font-cz"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 10,
                fontWeight: 700,
                letterSpacing: '0.14em',
                color: '#E5D8FF',
              }}
            >
              <Eye size={13} color="#D5C2FF" />
              BISIKAN RAHASIA GM · KHUSUS {targetName.toUpperCase()}
            </span>
            <span
              className="font-cz"
              style={{
                fontSize: 8.5,
                padding: '2px 7px',
                background: 'rgba(154,123,230,0.22)',
                border: '1px solid rgba(213,194,255,0.45)',
                color: '#F2EAFF',
                letterSpacing: '0.12em',
              }}
            >
              HANYA KAMU YANG TAHU
            </span>
          </div>
          <div style={{ color: '#F0E9FA' }}>
            {renderGmMessageBlocks(msg.text, isMobile)}
          </div>
          <div
            style={{
              marginTop: 8,
              fontSize: 11,
              fontStyle: 'italic',
              color: '#B5A8CE',
            }}
          >
            Pasanganmu tidak dapat melihat hasil analisa ini — kamu bebas menceritakannya di chat atau menyimpannya sendiri.
          </div>
        </div>
      );
    }

    if (msg.type === 'combat') {
      return (
        <div key={msg.id} className={`combat-log is-${msg.tone || 'info'}`}>
          {msg.text}
        </div>
      );
    }

    if (msg.type === 'secret_roll') {
      return (
        <div
          key={msg.id}
          className="font-lore"
          style={{ fontSize: 16, fontStyle: 'italic', color: '#8F8470', padding: '2px 4px' }}
        >
          {msg.text}
        </div>
      );
    }

    if (msg.type === 'roll' && msg.roll) {
      const r = msg.roll;
      const isCrit = r.isCrit;
      const isFum = r.isFumble;
      return (
        <div
          key={msg.id}
          style={{
            display: 'flex',
            justifyContent: 'center',
            padding: '2px 0',
          }}
        >
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 10,
              padding: isMobile ? '7px 14px' : '8px 18px',
              background: isCrit
                ? 'radial-gradient(ellipse, rgba(255,224,132,0.22), rgba(20,16,12,0.88))'
                : isFum
                  ? 'radial-gradient(ellipse, rgba(210,85,63,0.25), rgba(20,16,12,0.88))'
                  : 'linear-gradient(90deg, transparent, rgba(36,30,22,0.92) 20%, rgba(36,30,22,0.92) 80%, transparent)',
              borderTop: '1px solid rgba(232,207,142,0.22)',
              borderBottom: '1px solid rgba(232,207,142,0.22)',
            }}
          >
            <span
              style={{
                width: 24,
                height: 24,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: '1px solid rgba(232,207,142,0.65)',
                clipPath: 'polygon(50% 0, 95% 25%, 95% 75%, 50% 100%, 5% 75%, 5% 25%)',
                fontSize: 10,
                color: '#FFF3C9',
              }}
            >
              △
            </span>
            <span className="font-cz" style={{ fontSize: isMobile ? 9.5 : 11, color: '#C9A45C', minWidth: 0 }}>
              {r.check.toUpperCase()} · {r.notation.toUpperCase()}
              {isMobile ? '' : ` (${r.kept}${r.mod !== 0 ? ` ${r.mod > 0 ? '+' : '−'} ${Math.abs(r.mod)}` : ''})`}
            </span>
            <span className="font-deco gold-text" style={{ fontSize: 22 }}>
              {r.total}
            </span>
            {r.outcome && (
              <span
                style={{
                  fontSize: 13,
                  fontWeight: 600,
                  whiteSpace: 'nowrap',
                  color:
                    /gagal|meleset/i.test(r.outcome) || isFum || (r.damage && r.damage > 0)
                      ? '#E87A64'
                      : '#8FD16F',
                }}
              >
                {r.outcome}
              </span>
            )}
          </div>
        </div>
      );
    }

    if (msg.type === 'roll_request' && msg.rollRequest) {
      const req = msg.rollRequest;
      return (
        <div
          key={msg.id}
          className="glass-panel"
          style={{
            padding: '12px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
            borderLeft: '2px solid #E8CF8E',
          }}
        >
          <div>
            <div className="font-cz" style={{ fontSize: 10, color: '#C9A45C' }}>
              GM MINTA LEMPAR DADU · {req.check.toUpperCase()}
            </div>
            <div style={{ fontSize: 13, color: '#EDE6D6', marginTop: 3 }}>{msg.text}</div>
          </div>
          {dueRequest?.id === req.id ? (
            <button
              type="button"
              className="btn-gold"
              style={{ minHeight: 36, padding: '0 18px', fontSize: 11 }}
              onClick={() => setDiceRequest(dueRequest)}
            >
              LEMPAR {diceLabel(req.notation)}
            </button>
          ) : (
            <span className="font-cz" style={{ fontSize: 10, color: '#A89C86' }}>
              {room.pendingRollRequest?.id === req.id ? 'MENUNGGU PASANGANMU' : 'SELESAI'}
            </span>
          )}
        </div>
      );
    }

    if (msg.sender === 'GM') {
      return (
        <div key={msg.id} style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
          <div
            style={{
              width: isMobile ? 32 : 34,
              height: isMobile ? 32 : 34,
              borderRadius: '50%',
              border: '1.5px solid #E8CF8E',
              background: 'radial-gradient(circle, #2A2218, #120F0C)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 0 12px rgba(232,207,142,0.4)',
              flexShrink: 0,
              marginTop: 2,
            }}
          >
            <span className="dia" style={{ width: 6, height: 6 }} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="font-cz" style={{ fontSize: 10, color: '#C9A45C', letterSpacing: '0.16em', marginBottom: 4 }}>
              GAME MASTER
            </div>
            {renderGmMessageBlocks(msg.text, isMobile)}
          </div>
        </div>
      );
    }

    // Player Bubble (K1 or K2)
    const isSelf = msg.sender === activeSlot;
    const senderChar = msg.sender === 'K3' ? k3 : msg.sender === 'K2' ? k2 : k1;
    const senderPortrait = resolveHeroPortraitUrl(senderChar, assetUrls, 'avatar');
    const isQueued = msg.type === 'chat' && msg.sentToGm === false;
    const isExcluded = isQueued && excludedMsgIds.includes(msg.id);

    return (
      <div
        key={msg.id}
        style={{
          display: 'flex',
          flexDirection: isSelf ? 'row-reverse' : 'row',
          alignItems: 'flex-start',
          gap: 10,
        }}
      >
        <OctagonAvatar
          size={isMobile ? 34 : 38}
          src={senderPortrait}
          fallback={msg.sender}
        />
        <div style={{ maxWidth: '78%', textAlign: isSelf ? 'right' : 'left' }}>
          <div className="font-cz" style={{ fontSize: 10, lineHeight: 1.8, color: '#C9A45C', marginBottom: 4 }}>
            {msg.senderName.toUpperCase()}
            {isSelf ? ' · KAMU' : ''}
            {msg.ooc && <span className="ooc-tag">NGOBROL</span>}
            {isQueued && (
              <span
                style={{
                  marginLeft: 6,
                  padding: '1px 6px',
                  fontSize: 8.5,
                  background: isExcluded ? 'rgba(120,110,95,0.22)' : 'rgba(232,207,142,0.18)',
                  border: isExcluded
                    ? '1px solid rgba(168,156,134,0.3)'
                    : '1px solid rgba(232,207,142,0.45)',
                  color: isExcluded ? '#8F8470' : '#FFF3C9',
                }}
              >
                {isExcluded ? 'DILEWATI' : 'ANTRIAN GM'}
              </span>
            )}
          </div>
          <div
            className={msg.ooc ? 'hair-box is-ooc' : 'hair-box'}
            style={{
              display: 'inline-block',
              padding: isMobile ? '10px 12px' : '11px 15px',
              fontSize: 14,
              lineHeight: 1.45,
              textAlign: 'left',
              color: isExcluded ? '#9C917D' : '#EDE6D6',
              opacity: isExcluded ? 0.72 : 1,
            }}
          >
            {msg.voice && <VoicePlayer durationMs={msg.voice.durationMs} load={() => onLoadVoice(msg.voice!.id)} />}
            {msg.text}
          </div>
          {isQueued && canControlGm && (
            <div>
              <button
                type="button"
                className={`msg-queue-toggle ${isExcluded ? 'is-excluded' : ''}`}
                onClick={() => toggleMsgQueue(msg.id)}
              >
                {isExcluded ? (
                  <span>○ LEWATI (OOC)</span>
                ) : (
                  <>
                    <Check size={11} />
                    <span>KIRIM KE GM</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderGmQueueBar = (isMobile: boolean) => {
    if (!canControlGm || pendingPlayerMsgs.length === 0 || combat || room.pendingRollRequest) return null;
    return (
      <div className="gm-queue-bar" style={{ padding: isMobile ? '7px 10px' : '7px 12px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
          <span className="font-cz" style={{ fontSize: 9.5, color: '#FFF3C9', letterSpacing: '0.12em' }}>
            ANTRIAN GM · {selectedPendingIds.length} / {pendingPlayerMsgs.length} CHAT DIPILIH
          </span>
          {!isMobile && (
            <span style={{ fontSize: 11, color: '#B6AA92' }}>
              Centang chat K1/K2 di atas untuk digabung (misal buff + serang), lalu kirim ke GM.
            </span>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
          <button
            type="button"
            disabled={dispatchingGm || room.gmTyping}
            onClick={handleMarkOocSelected}
            className="font-cz"
            style={{
              height: 32,
              padding: '0 10px',
              fontSize: 9.5,
              border: '1px solid rgba(168,156,134,0.38)',
              background: 'rgba(18,15,12,0.85)',
              color: '#A89C86',
            }}
          >
            OOC
          </button>
          <button
            type="button"
            className="btn-gold"
            disabled={dispatchingGm || room.gmTyping || selectedPendingIds.length === 0}
            onClick={handleDispatchSelected}
            style={{ minHeight: 32, height: 32, padding: '0 16px', fontSize: 10 }}
          >
            {dispatchingGm || room.gmTyping
              ? 'GM MENULIS...'
              : `✦ KIRIM KE GM (${selectedPendingIds.length})`}
          </button>
        </div>
      </div>
    );
  };

  const modeNote =
    chatMode === 'ngobrol'
      ? 'GM tidak membaca ini'
      : !canControlGm && pendingPlayerMsgs.length > 0
        ? `${pendingPlayerMsgs.length} aksi menunggu K1`
        : 'Untuk GM';
  const chatModeBar = !combat && <ChatModeBar mode={chatMode} note={modeNote} onPick={pickChatMode} />;
  const typingSlot = partnerTyping ? partnerSlot : thirdTyping ? thirdSlot : null;
  const typingBubble = typingSlot && (
    <TypingBubble name={characters[typingSlot]?.name || typingSlot} kind={(partnerTyping || thirdTyping)!} />
  );

  /** Bagian atas kolom chat: dadu wajib, panel giliran, atau antrean GM. Sama persis di PC dan HP. */
  const renderActionDock = (isMobile: boolean) => {
    const waitingFor = !combat && !dueRequest ? room.pendingRollRequest : null;
    return (
      <>
        {liveLost && (
          <div className="room-notice" role="status">
            {liveLost === 'quota' ? quotaMessage() : 'Koneksi chat terputus. Menyambung ulang…'}
          </div>
        )}
        {notice && (
          <div className="room-notice" role="alert">
            {notice}
          </div>
        )}
        {dueRequest ? (
          <div className="roll-gate">
            <div className="roll-gate-text">
              <span className="font-cz roll-gate-kicker">
                {dueRequest.player === activeSlot
                  ? 'KAMU WAJIB LEMPAR DADU'
                  : `LEMPARKAN UNTUK ${(characters[dueRequest.player]?.name || dueRequest.player).toUpperCase()}`}
              </span>
              <strong>{dueRequest.check}</strong>
              {dueRequest.purpose && dueRequest.purpose !== dueRequest.check && <span>Untuk {dueRequest.purpose}</span>}
            </div>
            <DiceStrip notation={dueRequest.notation} onRoll={() => setDiceRequest(dueRequest)} />
            <button type="button" className="btn-gold roll-gate-btn" onClick={() => setDiceRequest(dueRequest)}>
              LEMPAR {diceLabel(dueRequest.notation)}
            </button>
          </div>
        ) : combat ? (
          <CombatActionPanel
            room={room}
            combat={combat}
            characters={characters}
            assetUrls={assetUrls}
            battle={battle}
            activeSlot={activeSlot}
            isMobile={isMobile}
            onInspect={inspectMonster}
            onTranscribe={onTranscribe}
          />
        ) : waitingFor ? (
          <div className="gm-queue-bar" style={{ justifyContent: 'center' }}>
            <span className="font-cz" style={{ fontSize: 9.5, color: '#E8CF8E', letterSpacing: '0.1em' }}>
              CERITA MENUNGGU {(characters[waitingFor.player]?.name || waitingFor.player).toUpperCase()} MELEMPAR {diceLabel(waitingFor.notation)}
            </span>
          </div>
        ) : (
          renderGmQueueBar(isMobile)
        )}
      </>
    );
  };

  const renderSkillPopover = () => {
    if (!skillQueryMatch || chatting) return null;
    return (
      <div
        className="glass-panel"
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 'calc(100% + 8px)',
          zIndex: 25,
          padding: 10,
          border: '1px solid rgba(232,207,142,0.45)',
        }}
      >
        <div className="font-cz" style={{ fontSize: 10, color: '#C9A45C', padding: '2px 8px 6px' }}>
          SKILL {activeChar?.name?.toUpperCase() || 'KARAKTER'}
        </div>
        {filteredSkills.length === 0 ? (
          <div style={{ fontSize: 12, color: '#8F8470', padding: '6px 8px' }}>
            Skill tidak ditemukan
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {filteredSkills.map((sk, idx) => (
              <button
                key={sk.id}
                type="button"
                onClick={() => handleInsertSkill(sk)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  padding: '8px 10px',
                  border: 'none',
                  textAlign: 'left',
                  background: idx === 0 ? 'rgba(232,207,142,0.14)' : 'transparent',
                  color: '#EDE6D6',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span
                    style={{
                      width: 26,
                      height: 26,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      clipPath: 'polygon(50% 0, 100% 50%, 50% 100%, 0 50%)',
                      background: 'rgba(232,207,142,0.18)',
                      color: '#FFF3C9',
                      fontSize: 13,
                    }}
                  >
                    {sk.icon}
                  </span>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{sk.name}</div>
                    <div style={{ fontSize: 11, color: '#A89C86' }}>{sk.info}</div>
                  </div>
                </div>
                <span className="font-cz" style={{ fontSize: 11, color: '#E8CF8E' }}>
                  {sk.uses < 0 ? '∞' : `${sk.uses}/${sk.usesMax}`}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  };

  const rulesButton = (size: number) => (
    <button type="button" className="rules-btn" aria-label="Buka kamus aturan" title="Kamus aturan" style={{ width: size, height: size }} onClick={() => setShowRules(true)}>
      <CircleHelp size={size / 2} />
    </button>
  );

  return (
    <>
      {/* ==================== DESKTOP PC ROOM (1440×900) ==================== */}
      <div className="desktop-only room-pc" style={{ position: 'relative', zIndex: 5, overflowX: 'hidden' }}>
        <header className="top-bar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
            <GoldEmblem size={32} />
            <h1
              className="font-deco gold-text"
              style={{
                margin: 0,
                fontSize: 18,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {room.worldName.toUpperCase()}
            </h1>
            <button
              type="button"
              onClick={handleCopyCode}
              title="Klik untuk menyalin kode room"
              className="font-cz"
              style={{
                background: 'none',
                border: 'none',
                color: copiedCode ? '#8FD16F' : '#A89C86',
                fontSize: 10.5,
                letterSpacing: '0.14em',
                flexShrink: 0,
              }}
            >
              {copiedCode ? '✓ DISALIN' : `ROOM · ${room.code}`}
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {/* Active character badge + Ganti Karakter */}
            <button
              type="button"
              onClick={onSwitchCharacter}
              title="Kembali ke pilihan karakter (lepas kunci slot)"
              className="font-cz"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                background: 'rgba(232,207,142,0.14)',
                border: '1px solid rgba(232,207,142,0.42)',
                padding: '5px 10px',
                fontSize: 10.5,
                color: '#FFF3C9',
              }}
            >
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  background: '#8FD16F',
                  boxShadow: '0 0 8px rgba(143,209,111,0.8)',
                }}
              />
              <span style={{ maxWidth: 170, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {(activeChar?.name || activeSlot).toUpperCase()}
              </span>
              ({activeSlot}) · GANTI
            </button>

            {/* SFX Mute Toggle */}
            <button
              type="button"
              onClick={handleToggleMute}
              title={muted ? 'Aktifkan SFX' : 'Bisukan SFX'}
              style={{
                width: 34,
                height: 34,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'rgba(24,19,14,0.88)',
                border: '1px solid rgba(232,207,142,0.34)',
                color: muted ? '#7C705E' : '#E8CF8E',
              }}
            >
              {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>

            {rulesButton(34)}

            {/* Gemini AI Status / Quick Connect Button */}
            {isRoomOwner && (
              <button
                type="button"
                onClick={() => {
                  setGeminiStatus(null);
                  setShowGeminiModal(true);
                }}
                className="font-cz"
                style={{
                  height: 34,
                  padding: '0 11px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 10,
                  fontWeight: 700,
                  letterSpacing: '0.1em',
                  border: room.geminiConnected
                    ? '1px solid rgba(143,209,111,0.55)'
                    : '1px solid rgba(180,156,240,0.55)',
                  background: room.geminiConnected
                    ? 'rgba(143,209,111,0.14)'
                    : 'rgba(130,96,224,0.18)',
                  color: room.geminiConnected ? '#9CE27B' : '#D8C7FF',
                }}
              >
                <Sparkles size={13} />
                {room.geminiConnected ? 'GEMINI AKTIF' : 'HUBUNGKAN GEMINI'}
              </button>
            )}

            <button type="button" className="btn-outline" style={{ minHeight: 34 }} onClick={() => onOpenCharacterCreator()}>
              <span style={{ minHeight: 32, padding: '0 12px', fontSize: 10 }}>KARAKTER</span>
            </button>
            {isRoomOwner && (
              <button type="button" className="btn-outline" style={{ minHeight: 34 }} onClick={onOpenWorldSetup}>
                <span style={{ minHeight: 32, padding: '0 12px', fontSize: 10 }}>DUNIA &amp; STORY</span>
              </button>
            )}
            <button type="button" className="btn-outline" style={{ minHeight: 34 }} onClick={() => setShowAssets(true)}>
              <span style={{ minHeight: 32, padding: '0 12px', fontSize: 10 }}>ASET DUNIA</span>
            </button>
            <button type="button" className="btn-outline" style={{ minHeight: 34 }} onClick={onLeaveRoom}>
              <span style={{ minHeight: 32, padding: '0 12px', fontSize: 10 }}>KELUAR</span>
            </button>
          </div>
        </header>

        <div className={`room-pc-grid ${stageCombat ? 'is-combat' : ''}`}>
          {/* Kiri: party, tas, skill */}
          <aside className="room-side">
            <section>
              <h2 className="orn-divider">PARTY</h2>
              <div className="party-list">
                {(['K1', 'K2', 'K3'] as const).map((sl) => {
                  const ch = characters[sl];
                  if (!ch) return null;
                  const isTurn = room.activeTurn === sl;
                  return (
                    <button
                      key={sl}
                      type="button"
                      className={`glass-panel party-card ${activeSlot === sl ? 'is-self' : ''}`}
                      title={`Lihat stat dan keahlian ${ch.name}`}
                      onClick={() => setDetailCharSlot(sl)}
                    >
                      <OctagonAvatar size={50} src={resolveHeroPortraitUrl(ch, assetUrls, 'avatar')} fallback={sl} active={isTurn} />
                      <span className="party-info">
                        <strong className="font-cz">{ch.name}</strong>
                        <small>
                          {ch.race} · {ch.className} · Lv {ch.level}
                        </small>
                        <span className="hp-track">
                          <span className="hp-fill" style={{ width: `${Math.max(0, Math.min(100, (ch.hp / Math.max(1, ch.hpMax)) * 100))}%` }} />
                        </span>
                        <small className="party-numbers">
                          <span>HP {hpText(ch)}</span>
                          <span>AC {ch.ac}</span>
                        </small>
                        <XpBar character={ch} compact />
                        <InspirationBadge character={ch} />
                      </span>
                    </button>
                  );
                })}
              </div>
              {activeChar && !combat && <LevelUpButton character={activeChar} onOpen={() => setLevelOpen(true)} />}
            </section>

            <section>
              <h2 className="orn-divider">TAS</h2>
              <BagPanel items={room.items} characters={characters} activeSlot={activeSlot} assetUrls={assetUrls} onOpen={openItem} />
            </section>

            {/* Quick Skill List for PC */}
            <section>
              <h2 className="orn-divider">SKILL</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {(activeChar?.skills || []).map((sk) => (
                  <button
                    key={sk.id}
                    type="button"
                    className="hair-box"
                    onClick={() => setSelectedSkill(sk)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '8px 10px',
                      textAlign: 'left',
                      color: '#EDE6D6',
                    }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
                      <span style={{ color: '#E8CF8E' }}>{sk.icon}</span>
                      {sk.name}
                    </span>
                    <span className="font-cz" style={{ fontSize: 10, color: '#C9A45C' }}>
                      {sk.uses < 0 ? '∞' : `${sk.uses}/${sk.usesMax}`}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          </aside>

          {/* Tengah: peta utuh, lalu info cerita. Saat bertarung, info diganti urutan giliran dan panel aksi */}
          <main className="room-center-col">
            {renderMapCanvas('pc')}
            {stageCombat ? (
              <div className="battle-below">
                <TurnOrderBar combat={stageCombat} characters={characters} assetUrls={assetUrls} activeSlot={activeSlot} onInspect={inspectMonster} />
                {!shortScreen && renderActionDock(false)}
              </div>
            ) : (
              <div className="story-below">
                <section className="glass-panel">
                  <h2 className="orn-divider">BAB {romanChapter(room.chapter)}</h2>
                <div className="font-cz" style={{ fontSize: 12, color: '#FFF3C9', fontWeight: 700 }}>
                  {room.chapterTitle.toUpperCase()}
                </div>
                <p className="font-lore" style={{ margin: '8px 0 0', fontSize: 17, lineHeight: 1.4, color: '#DDD3BE' }}>
                  {room.summary}
                </p>
                </section>
                <section className="glass-panel">
                  <h2 className="orn-divider">QUEST</h2>
                  <div className="story-quests">
                {unlockedQuests.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '4px 2px' }}>
                    <div className="font-cz" style={{ fontSize: 10, color: '#C9A45C', letterSpacing: '0.14em' }}>
                      BELUM ADA QUEST AKTIF
                    </div>
                    <p
                      className="font-lore"
                      style={{ margin: '6px 0 0', fontSize: 15.5, fontStyle: 'italic', color: '#8F8470', lineHeight: 1.42 }}
                    >
                      Berbicaralah dengan NPC atau temukan petunjuk &amp; item penting untuk membuka quest baru.
                    </p>
                  </div>
                ) : (
                  unlockedQuests.map((q) => {
                    const isDone = q.status === 'done';
                    return (
                      <div key={q.id}>
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 13 }}>
                          <span
                            className="dia"
                            style={{
                              marginTop: 5,
                              flexShrink: 0,
                              background: isDone ? 'linear-gradient(135deg, #B8F29A, #5B9E46)' : undefined,
                            }}
                          />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <span
                              style={{
                                color: isDone ? '#9A907C' : '#EDE6D6',
                                textDecoration: isDone ? 'line-through' : undefined,
                              }}
                            >
                              {q.title}
                            </span>
                            {isDone && (
                              <span
                                className="font-cz"
                                style={{ marginLeft: 6, fontSize: 9, color: '#8FD16F', letterSpacing: '0.1em' }}
                              >
                                ✓ SELESAI
                              </span>
                            )}
                          </div>
                        </div>
                        {!isDone && (
                          <div className="quest-track" style={{ marginTop: 8, marginLeft: 16 }}>
                            <div className="quest-fill" style={{ width: `${q.progress}%` }} />
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
                  </div>
                </section>
                <section className="glass-panel is-danger">
                  <h2 className="orn-divider">MUSUH</h2>
                  <div className="story-foe">
                <div
                  style={{
                    width: 48,
                    height: 48,
                    transform: 'rotate(45deg)',
                    margin: 6,
                    border: '1px solid rgba(210,85,63,0.6)',
                    background: resolveMonsterImageUrl(revealedMonster, assetUrls, 'token')
                      ? '#24100E'
                      : 'radial-gradient(circle, rgba(160,40,30,0.35), #160B0A)',
                    overflow: 'hidden',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {resolveMonsterImageUrl(revealedMonster, assetUrls, 'token') ? (
                    <img
                      src={resolveMonsterImageUrl(revealedMonster, assetUrls, 'token')}
                      alt=""
                      style={{ transform: 'rotate(-45deg) scale(1.42)', width: '100%' }}
                    />
                  ) : (
                    <span style={{ transform: 'rotate(-45deg)', fontSize: 10, color: '#E89B8C' }}>
                      {revealedMonster ? revealedMonster.name.slice(0, 3) : 'Siluet'}
                    </span>
                  )}
                </div>
                <div>
                  <div className="font-cz" style={{ fontSize: 14, color: '#F08C6E', fontWeight: 700 }}>
                    {revealedMonster ? revealedMonster.name.toUpperCase() : '???'}
                  </div>
                  <div style={{ fontSize: 11, color: '#A89C86', marginTop: 2 }}>
                    {revealedMonster
                      ? `Kondisi: ${foeCondition(revealedMonster.hp, revealedMonster.hpMax).label.toLowerCase()}`
                      : 'Belum teridentifikasi'}
                  </div>
                </div>
                  </div>
                </section>
              </div>
            )}
          </main>

          {/* Kanan: chat setinggi layar */}
          <aside className="room-chat glass-panel" aria-label="Chat petualangan">
            {stageCombat && shortScreen && <div className="battle-dock">{renderActionDock(false)}</div>}
            <div style={{ position: 'relative', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
              <div
                className="font-deco"
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  right: 22,
                  top: 8,
                  fontSize: 130,
                  color: 'rgba(232,207,142,0.045)',
                  lineHeight: 1,
                  pointerEvents: 'none',
                  userSelect: 'none',
                }}
              >
                {romanChapter(room.chapter)}
              </div>

              <div className="chat-scroll">
                {messages.map((m) => renderMessageBubble(m, false))}
                {room.gmTyping && (
                  <div className="font-lore" style={{ fontSize: 17, fontStyle: 'italic', color: '#C9A45C' }}>
                    GM sedang menulis…
                  </div>
                )}
                {typingBubble}
                <div ref={pcChatEndRef} />
              </div>

              {/* Bottom Dice Bar + Chat Input */}
              <div
                style={{
                  position: 'relative',
                  padding: '10px 14px 14px',
                  borderTop: '1px solid rgba(232,207,142,0.18)',
                  background: 'rgba(13,11,9,0.88)',
                }}
              >
                {renderSkillPopover()}
                {!stageCombat && renderActionDock(false)}
                {voiceClip && !ownRequest && <VoiceAttachment clip={voiceClip} onRemove={() => setVoiceClip(null)} />}

                {ownRequest && <p className="chat-wait">Lempar dadumu dulu, lalu lanjut mengobrol.</p>}
                {!ownRequest && chatModeBar}
                {!ownRequest && <form className="voice-row" onSubmit={handleSend} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <input
                    ref={pcInputRef}
                    className="gold-input"
                    value={inputText}
                    onChange={(e) => handleType(e.target.value)}
                    placeholder={chatting ? 'Ngobrol berdua' : 'Tulis aksi, @ = skill'}
                    style={{ height: 46, flex: 1, minWidth: 0 }}
                  />
                  {voiceButton}
                  <button
                    type="submit"
                    className="btn-gold"
                    disabled={sending || !inputText.trim()}
                    style={{ height: 46, padding: '0 18px' }}
                  >
                    {sending ? '...' : 'KIRIM'}
                  </button>
                </form>}
              </div>
            </div>
          </aside>
        </div>
      </div>

      {/* ==================== MOBILE HP EXPERIENCE (360×800) ==================== */}
      <div className="mobile-shell" style={keyboardOpen ? { minHeight: 0, paddingBottom: 0 } : undefined}>
        {mobileTab === 'main' && (
          <div style={{ display: 'flex', flexDirection: 'column', height: keyboardHeight ?? 'calc(100dvh - 60px)' }}>
            {/* Top Header matching Room — HP (hi-fi).png */}
            <header
              className={stageCombat ? 'hp-header is-combat' : 'hp-header'}
              style={{
                display: keyboardOpen ? 'none' : 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                padding: '10px 14px 8px',
              }}
            >
              <div style={{ minWidth: 0, flex: 1 }}>
                <div
                  className="font-deco gold-text"
                  style={{
                    fontSize: 'clamp(15px, 4.3vw, 19px)',
                    lineHeight: 1.18,
                    display: '-webkit-box',
                    WebkitBoxOrient: 'vertical',
                    WebkitLineClamp: stageCombat ? 1 : 2,
                    overflow: 'hidden',
                  }}
                >
                  {room.worldName.toUpperCase()}
                </div>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  style={{ background: 'none', border: 'none', padding: 0, fontSize: 10, color: '#8F8470' }}
                >
                  {copiedCode ? '✓ Kode disalin' : `Room ${room.code}`}
                </button>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                <button
                  type="button"
                  aria-label={muted ? 'Aktifkan SFX' : 'Bisukan SFX'}
                  onClick={handleToggleMute}
                  style={{
                    width: 30,
                    height: 30,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: 'rgba(24,19,14,0.85)',
                    border: '1px solid rgba(232,207,142,0.3)',
                    color: muted ? '#7C705E' : '#E8CF8E',
                  }}
                >
                  {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
                </button>
                {rulesButton(30)}
                <div style={{ textAlign: 'right', lineHeight: 1.2 }}>
                  <div
                    className="font-cz"
                    style={{ maxWidth: 92, fontSize: 10.5, color: '#FFF3C9', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                  >
                    {(activeChar?.name || activeSlot).toUpperCase()}
                  </div>
                  <div className="font-cz" style={{ fontSize: 8.5, color: '#C9A45C', letterSpacing: '0.12em' }}>
                    {activeSlot}
                  </div>
                </div>
                <OctagonAvatar
                  size={34}
                  src={resolveHeroPortraitUrl(activeChar, assetUrls, 'avatar')}
                  fallback={activeSlot}
                  active={room.activeTurn === activeSlot}
                />
              </div>
            </header>

            {/* Compact Map */}
            {!keyboardOpen && <div style={{ padding: '0 14px 8px' }}>{renderMapCanvas('hp-compact')}</div>}
            {stageCombat && !keyboardOpen && (
              <TurnOrderBar combat={stageCombat} characters={characters} assetUrls={assetUrls} activeSlot={activeSlot} onInspect={inspectMonster} />
            )}

            {/* Chat stream */}
            <div className="chat-scroll" style={{ padding: '10px 14px', gap: 14 }}>
              {messages.map((m) => renderMessageBubble(m, true))}
              {room.gmTyping && (
                <div className="font-lore" style={{ fontSize: 16, fontStyle: 'italic', color: '#C9A45C' }}>
                  GM sedang menulis…
                </div>
              )}
              {typingBubble}
              <div ref={hpChatEndRef} />
            </div>

            {/* Mobile Action Bar: GM Queue Bar + Big Hex D20 + Input + Send */}
            <div
              style={{
                position: 'relative',
                padding: '8px 12px 10px',
                borderTop: '1px solid rgba(232,207,142,0.2)',
                background: 'rgba(13,11,9,0.94)',
              }}
            >
              {renderSkillPopover()}
              {renderActionDock(true)}
              {voiceClip && !ownRequest && !isMyTurn && <VoiceAttachment clip={voiceClip} onRemove={() => setVoiceClip(null)} />}
              {!ownRequest && !isMyTurn && chatModeBar}
              {!ownRequest && !isMyTurn && <form className="voice-row" onSubmit={handleSend} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input
                  ref={hpInputRef}
                  onFocus={() => setHpTyping(true)}
                  onBlur={() => setHpTyping(false)}
                  className="gold-input"
                  value={inputText}
                  onChange={(e) => handleType(e.target.value)}
                  placeholder={chatting ? 'Ngobrol berdua' : 'Tulis aksi, @ = skill'}
                  style={{ flex: 1, height: 46, fontSize: 16 }}
                />
                {voiceButton}
                <button
                  type="submit"
                  aria-label="Kirim pesan"
                  disabled={sending || !inputText.trim()}
                  style={{
                    width: 46,
                    height: 46,
                    flexShrink: 0,
                    background: '#1C1813',
                    border: '1px solid rgba(232,207,142,0.45)',
                    color: '#FFF3C9',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <ArrowRight size={20} />
                </button>
              </form>}
            </div>
          </div>
        )}

        {/* Mobile Tab 2: KARAKTER — Top Profile/HP/Lv, Dominant Full-Body Hero + Surrounding Items, Full Stats Below */}
        {mobileTab === 'karakter' && activeChar && (() => {
          const heroPortraitUrl = resolveHeroPortraitUrl(activeChar, assetUrls, 'full');
          const hpPct = Math.max(
            0,
            Math.min(100, (activeChar.hp / Math.max(1, activeChar.hpMax)) * 100)
          );
          const ownedItems = bagOf(room.items, activeSlot);
          const findEquip = (matchFn: (it: ItemData) => boolean): ItemData | null => ownedItems.find(matchFn) || null;

          const leftMobSlots = [
            {
              id: 'weapon',
              label: 'SENJATA',
              icon: 'bow',
              item: findEquip((it) => /senjata/i.test(it.category) || it.icon === 'bow' || it.icon === 'sword' || it.icon === 'staff'),
            },
            {
              id: 'sub',
              label: 'AMUNISI',
              icon: 'arrows',
              item: findEquip((it) => /amunisi/i.test(it.category) || it.icon === 'arrows'),
            },
            {
              id: 'armor',
              label: 'ZIRAH',
              icon: 'shield',
              item: findEquip((it) => /zirah|armor|jubah/i.test(it.category)),
            },
          ];
          const rightMobSlots = [
            {
              id: 'ring',
              label: 'AKSESORI',
              icon: 'ring',
              item: findEquip((it) => /aksesori|cincin/i.test(it.category) || (it.icon === 'ring' && !/zirah|uang/i.test(it.category))),
            },
            {
              id: 'potion',
              label: 'RAMUAN',
              icon: 'potion',
              item: findEquip((it) => /konsumsi|ramuan/i.test(it.category) || it.icon === 'potion'),
            },
            {
              id: 'relic',
              label: 'RELIK',
              icon: 'relic',
              item: findEquip((it) => /relik|jimat/i.test(it.category)),
            },
          ];

          const renderMobEquipSlot = (s: { id: string; label: string; icon: string; item: ItemData | null }) => {
            const it = s.item;
            const itImg = it ? resolveItemImageUrl(it, assetUrls) : '';
            return (
              <div key={s.id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                {it ? (
                  <button
                    type="button"
                    onClick={() => {
                      setReturnToCharSlot(null);
                      setSelectedItem(it);
                    }}
                    className={`inv-slot rarity-${it.rarity}`}
                    style={{ width: 56, height: 56, padding: 3 }}
                    aria-label={it.name}
                  >
                    {itImg ? (
                      <img
                        src={itImg}
                        alt={it.name}
                        style={{
                          width: '100%',
                          height: '100%',
                          objectFit: 'contain',
                          filter: 'drop-shadow(0 4px 6px rgba(0,0,0,0.75))',
                        }}
                      />
                    ) : (
                      <ItemGlyph icon={it.icon} size={22} />
                    )}
                    {it.qty > 1 && (
                      <span
                        style={{
                          position: 'absolute',
                          right: 3,
                          bottom: 1,
                          fontSize: 9,
                          fontWeight: 700,
                          color: '#FFF',
                          textShadow: '0 1px 2px #000',
                        }}
                      >
                        {it.qty}
                      </span>
                    )}
                  </button>
                ) : (
                  <div
                    className="inv-slot empty-slot"
                    style={{ width: 52, height: 52, opacity: 0.42 }}
                  >
                    <ItemGlyph icon={s.icon} size={18} />
                  </div>
                )}
                <span
                  className="font-cz"
                  style={{ fontSize: 7.5, letterSpacing: '0.1em', color: it ? '#E8CF8E' : '#7C705E' }}
                >
                  {s.label}
                </span>
              </div>
            );
          };

          return (
            <div style={{ padding: '12px 12px 28px', display: 'flex', flexDirection: 'column', gap: 16 }}>
              {/* 1. Top Compact Profile, HP Bar, Level, AC */}
              <div
                className="glass-panel"
                style={{
                  padding: '10px 12px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                }}
              >
                <OctagonAvatar
                  size={56}
                  src={heroPortraitUrl}
                  fallback={activeSlot}
                  active={room.activeTurn === activeSlot}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <h2
                      className="font-deco gold-text"
                      style={{
                        margin: 0,
                        fontSize: 18,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {activeChar.name.toUpperCase()}
                    </h2>
                    <span
                      className="font-cz"
                      style={{
                        fontSize: 10,
                        padding: '2px 7px',
                        background: 'rgba(232,207,142,0.16)',
                        border: '1px solid rgba(232,207,142,0.45)',
                        color: '#FFF3C9',
                        flexShrink: 0,
                      }}
                    >
                      LV {activeChar.level}
                    </span>
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      fontSize: 11,
                      color: '#A89C86',
                      marginTop: 2,
                    }}
                  >
                    <span>
                      {activeChar.race} · {activeChar.className}
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: '#DDD3BE' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                        <Shield size={11} color="#E8CF8E" /> {activeChar.ac}
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                        <Footprints size={11} color="#E8CF8E" /> {activeChar.speed || '9 m'}
                      </span>
                    </span>
                  </div>
                  <div className="hp-track" style={{ marginTop: 7, height: 7 }}>
                    <div className="hp-fill" style={{ width: `${hpPct}%` }} />
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: 11,
                      color: '#EDE6D6',
                      marginTop: 4,
                    }}
                  >
                    <span>
                      HP {hpText(activeChar)}
                    </span>
                    <InspirationBadge character={activeChar} />
                    {activeChar.status && (
                      <span className="font-cz" style={{ fontSize: 9.5, color: '#E8CF8E' }}>
                        {activeChar.status.toUpperCase()}
                      </span>
                    )}
                  </div>
                  <XpBar character={activeChar} />
                  {!combat && <LevelUpButton character={activeChar} onOpen={() => setLevelOpen(true)} />}
                </div>
              </div>

              {/* 2. Dominant Full-Body Hero Showcase + Surrounding Equipment Slots */}
              <section
                style={{
                  position: 'relative',
                  minHeight: '58dvh',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                  alignItems: 'center',
                  padding: '6px 0 10px',
                  overflow: 'hidden',
                }}
              >
                {/* Huge subtle class watermark */}
                <div
                  className="font-deco"
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    top: 6,
                    left: '50%',
                    transform: 'translateX(-50%)',
                    fontSize: 64,
                    color: 'rgba(232,207,142,0.06)',
                    letterSpacing: '0.1em',
                    whiteSpace: 'nowrap',
                    pointerEvents: 'none',
                  }}
                >
                  {activeChar.className.toUpperCase()}
                </div>

                {/* 3-Col Paper Doll: 3 Left Items | Dominant Full-Body Hero | 3 Right Items */}
                <div
                  style={{
                    position: 'relative',
                    width: '100%',
                    display: 'grid',
                    gridTemplateColumns: '56px minmax(0, 1fr) 56px',
                    alignItems: 'center',
                    gap: 4,
                  }}
                >
                  <div style={{ position: 'relative', zIndex: 4, display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'center' }}>
                    {leftMobSlots.map(renderMobEquipSlot)}
                  </div>

                  {/* Dominant Center Hero */}
                  <div
                    style={{
                      position: 'relative',
                      height: 'min(420px, 54dvh)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <div
                      style={{
                        position: 'absolute',
                        inset: 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        pointerEvents: 'none',
                      }}
                    >
                      <RuneCircleSvg size={268} opacity={0.32} />
                    </div>

                    <div className="hero-glow" aria-hidden="true" />

                    {heroPortraitUrl ? (
                      <img
                        src={heroPortraitUrl}
                        alt={activeChar.name}
                        className="float-item"
                        style={{
                          position: 'relative',
                          zIndex: 3,
                          maxWidth: '98%',
                          maxHeight: '92%',
                          objectFit: 'contain',
                          filter: 'drop-shadow(0 18px 24px rgba(0,0,0,0.88))',
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          position: 'relative',
                          zIndex: 3,
                          width: '88%',
                          maxWidth: 185,
                          height: '82%',
                          border: '1px dashed rgba(232,207,142,0.34)',
                          background:
                            'radial-gradient(ellipse at 50% 35%, rgba(232,207,142,0.09), rgba(14,11,9,0.52) 76%)',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 10,
                          padding: 12,
                          textAlign: 'center',
                        }}
                      >
                        <svg width="70" height="134" viewBox="0 0 80 150" fill="none" aria-hidden="true" style={{ opacity: 0.36 }}>
                          <circle cx="40" cy="24" r="14" stroke="#E8CF8E" strokeWidth="1.5" />
                          <path d="M18 58C18 46 28 42 40 42C52 42 62 46 62 58L68 106L55 106L52 146H28L25 106L12 106L18 58Z" stroke="#E8CF8E" strokeWidth="1.5" />
                        </svg>
                        <div className="font-cz" style={{ fontSize: 10, color: '#C9A45C', letterSpacing: '0.14em' }}>
                          {activeChar.name.toUpperCase()}
                        </div>
                        <div style={{ fontSize: 10.5, color: '#8F8470' }}>Ilustrasi full body</div>
                      </div>
                    )}

                    {/* Pedestal base */}
                    <div
                      style={{
                        position: 'absolute',
                        bottom: 4,
                        left: '50%',
                        transform: 'translateX(-50%)',
                        width: 190,
                        height: 30,
                        borderRadius: '50%',
                        border: '1px solid rgba(232,207,142,0.55)',
                        background: 'radial-gradient(ellipse at center, rgba(255,243,201,0.32), transparent 72%)',
                        pointerEvents: 'none',
                      }}
                    />
                  </div>

                  <div style={{ position: 'relative', zIndex: 4, display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'center' }}>
                    {rightMobSlots.map(renderMobEquipSlot)}
                  </div>
                </div>

                <div style={{ fontSize: 11, color: '#8F8470', marginTop: 8 }}>
                  Ketuk item di sekitar hero untuk melihat detail
                </div>
              </section>

              {/* 3. Full Stats Below Hero */}
              <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <h3 className="orn-divider">STATS LENGKAP</h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                  {STAT_KEYS.map(({ key, label }) => {
                    const val = activeChar.stats[key];
                    const mod = statModifier(val);
                    const isBest = key === highestStatKey;
                    return (
                      <div
                        key={key}
                        className="hair-box"
                        style={{
                          padding: '10px 6px',
                          textAlign: 'center',
                          boxShadow: isBest ? 'inset 0 0 14px rgba(232,207,142,0.16)' : undefined,
                        }}
                      >
                        <div
                          className="font-cz"
                          style={{ fontSize: 9, color: isBest ? '#FFF3C9' : '#A89C86' }}
                        >
                          {label}
                        </div>
                        <div className="font-deco gold-text" style={{ fontSize: 22, marginTop: 2 }}>
                          {val}
                        </div>
                        <div style={{ fontSize: 11, color: mod >= 0 ? '#8FD16F' : '#F08C6E' }}>
                          {mod >= 0 ? `+${mod}` : mod}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="glass-panel" style={{ padding: '10px 0' }}>
                  <RadarChart6 stats={activeChar.stats} size={184} />
                </div>
              </section>

              {/* 4. Skills */}
              <section>
                <h3 className="orn-divider" style={{ marginBottom: 12 }}>
                  SKILL &amp; MANTRA
                </h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {activeChar.skills.map((sk) => {
                    const bg =
                      sk.accent === 'purple'
                        ? 'radial-gradient(circle, #6042B4, #241845)'
                        : sk.accent === 'crimson'
                          ? 'radial-gradient(circle, #BA442A, #3A150E)'
                          : sk.accent === 'blue'
                            ? 'radial-gradient(circle, #356CA3, #15253A)'
                            : 'radial-gradient(circle, #8B7340, #2A2316)';
                    return (
                      <button
                        key={sk.id}
                        type="button"
                        className="hair-box"
                        onClick={() => {
                          setReturnToCharSlot(null);
                          setSelectedSkill(sk);
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          minHeight: 58,
                          padding: '0 14px',
                          textAlign: 'left',
                          color: '#EDE6D6',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                          <span
                            style={{
                              width: 36,
                              height: 36,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              clipPath: 'polygon(50% 0, 100% 50%, 50% 100%, 0 50%)',
                              background: bg,
                              color: '#FFF3C9',
                              fontSize: 15,
                            }}
                          >
                            {sk.icon}
                          </span>
                          <div>
                            <div style={{ fontSize: 14.5, fontWeight: 500 }}>{sk.name}</div>
                            <div style={{ fontSize: 11, color: '#A89C86' }}>{sk.info}</div>
                          </div>
                        </div>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#E8CF8E' }}>
                          {sk.uses < 0 ? (
                            <span style={{ fontSize: 16, color: '#A89C86' }}>∞</span>
                          ) : (
                            Array.from({ length: sk.usesMax }).map((_, i) => (
                              <span key={i} className={i < sk.uses ? 'dia' : 'dia-hollow'} />
                            ))
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p style={{ textAlign: 'center', fontSize: 12, color: '#8F8470', marginTop: 12 }}>
                  Ketik <strong style={{ color: '#E8CF8E' }}>@</strong> di chat untuk memakai skill
                </p>
              </section>

              <SheetRules character={activeChar} />

              {/* 5. Background & Personality (Read-only on HP) */}
              {(activeChar.background || activeChar.personality) && (
                <section className="glass-panel" style={{ padding: 14 }}>
                  <h3 className="orn-divider" style={{ marginBottom: 8 }}>
                    PROFIL KARAKTER
                  </h3>
                  {activeChar.background && (
                    <p className="font-lore" style={{ margin: '0 0 8px', fontSize: 16, lineHeight: 1.45, color: '#E2D8C4' }}>
                      {activeChar.background}
                    </p>
                  )}
                  {activeChar.personality && (
                    <div style={{ fontSize: 12, color: '#A89C86' }}>
                      <strong className="font-cz" style={{ fontSize: 10, color: '#C9A45C' }}>SIFAT: </strong>
                      {activeChar.personality}
                    </div>
                  )}
                </section>
              )}
            </div>
          );
        })()}

        {/* Mobile Tab 3: TAS (Inventory grid -> large illustrated item cards -> tap opens Detail Item HP) */}
        {mobileTab === 'tas' && (
          <div style={{ padding: '18px 14px 28px', display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h2 className="font-deco gold-text" style={{ margin: 0, fontSize: 24 }}>
              TAS PETUALANG
            </h2>
            <BagPanel large items={room.items} characters={characters} activeSlot={activeSlot} assetUrls={assetUrls} onOpen={openItem} />
          </div>
        )}

        {/* Mobile Tab 4: CERITA matching Cerita — HP.png (no admin world setup on HP) */}
        {mobileTab === 'cerita' && (
          <div style={{ padding: '20px 16px 28px', display: 'flex', flexDirection: 'column', gap: 18 }}>
            <h2 className="font-deco gold-text" style={{ margin: 0, fontSize: 26 }}>
              KISAH KALIAN
            </h2>
            {finale.finished && (
              <button type="button" className="btn-gold" onClick={finale.show}>
                ✦ Lihat Layar Tamat
              </button>
            )}

            <div>
              <h3 className="orn-divider" style={{ marginBottom: 12 }}>
                MISI
              </h3>
              {unlockedQuests.length === 0 ? (
                <div className="hair-box" style={{ padding: '14px 14px', textAlign: 'center' }}>
                  <div className="font-cz" style={{ fontSize: 10, color: '#C9A45C', letterSpacing: '0.14em' }}>
                    BELUM ADA MISI TERBUKA
                  </div>
                  <p
                    className="font-lore"
                    style={{ margin: '6px 0 0', fontSize: 16, fontStyle: 'italic', color: '#8F8470', lineHeight: 1.45 }}
                  >
                    Ngobrol dengan NPC atau temukan petunjuk &amp; item penting untuk membuka misi baru.
                  </p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {unlockedQuests.map((q) => {
                    const isDone = q.status === 'done';
                    return (
                      <div key={q.id} className="hair-box" style={{ padding: '14px 14px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, fontSize: 14 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                            <span
                              className="dia"
                              style={{
                                flexShrink: 0,
                                background: isDone ? 'linear-gradient(135deg, #B8F29A, #5B9E46)' : undefined,
                              }}
                            />
                            <span
                              style={{
                                color: isDone ? '#A89C86' : '#EDE6D6',
                                textDecoration: isDone ? 'line-through' : undefined,
                              }}
                            >
                              {q.title}
                            </span>
                          </div>
                          {isDone && (
                            <span className="font-cz" style={{ fontSize: 9.5, color: '#8FD16F', flexShrink: 0 }}>
                              ✓ SELESAI
                            </span>
                          )}
                        </div>
                        {!isDone && (
                          <div className="quest-track" style={{ marginTop: 10, marginLeft: 18 }}>
                            <div className="quest-fill" style={{ width: `${q.progress}%` }} />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <h3 className="orn-divider" style={{ marginBottom: 12 }}>
                CERITA SEJAUH INI
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {room.chapters.map((ch) => (
                  <div
                    key={ch.num}
                    className="hair-box"
                    style={{ position: 'relative', padding: '16px 14px', overflow: 'hidden' }}
                  >
                    <span
                      className="font-deco"
                      aria-hidden="true"
                      style={{
                        position: 'absolute',
                        right: 12,
                        top: 2,
                        fontSize: 72,
                        color: 'rgba(232,207,142,0.08)',
                        lineHeight: 1,
                      }}
                    >
                      {ch.num}
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span className="font-cz" style={{ fontSize: 13, color: '#FFF3C9', fontWeight: 700 }}>
                        {ch.title.toUpperCase()}
                      </span>
                      {ch.active && (
                        <span className="font-cz" style={{ fontSize: 10, color: '#8FD16F' }}>
                          SEKARANG
                        </span>
                      )}
                    </div>
                    <p className="font-lore" style={{ margin: '8px 0 0', fontSize: 17, color: '#DDD3BE' }}>
                      {ch.summary}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <button
              type="button"
              className="btn-outline"
              style={{ width: '100%', height: 50, marginTop: 6 }}
              onClick={() => setShowAssets(true)}
            >
              <span>LIHAT MAP, TOKOH &amp; MONSTER</span>
            </button>

            <button
              type="button"
              className="btn-outline"
              style={{ width: '100%' }}
              onClick={onSwitchCharacter}
            >
              <span>GANTI KARAKTER</span>
            </button>

            <button type="button" className="btn-outline" style={{ width: '100%' }} onClick={onLeaveRoom}>
              <span>KELUAR ROOM</span>
            </button>
          </div>
        )}
      </div>

      {/* Mobile Bottom 4-Tab Nav */}
      <nav className="mobile-bottom-nav" aria-label="Menu utama" style={keyboardOpen ? { display: 'none' } : undefined}>
        {(
          [
            ['main', 'MAIN', MessageSquare],
            ['karakter', 'KARAKTER', UserIcon],
            ['tas', 'TAS', Backpack],
            ['cerita', 'CERITA', BookOpen],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            className={`mobile-nav-btn ${mobileTab === id ? 'active' : ''}`}
            onClick={() => setMobileTab(id)}
          >
            <Icon size={20} />
            <span>{label}</span>
            {id === 'main' && hasUnread && <span className="nav-unread" role="status" aria-label="Ada chat baru" />}
          </button>
        ))}
      </nav>

      {/* Fullscreen Map Modal (Mobile Expand) */}
      {showFullMap && (
        <div className="modal-backdrop" style={{ alignItems: 'center', padding: 12 }} onClick={() => setShowFullMap(false)}>
          <div
            className="glass-panel"
            style={{ width: '100%', maxWidth: 680, padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <button
                type="button"
                className="btn-outline"
                style={{ minHeight: 32 }}
                onClick={() => setMapMode(mapMode === 'world' ? 'local' : 'world')}
              >
                <span style={{ minHeight: 30, padding: '0 12px', fontSize: 10 }}>
                  {mapMode === 'world' ? '← MAP KECIL' : '← WORLD MAP'}
                </span>
              </button>
              <div style={{ textAlign: 'right', minWidth: 0 }}>
                <div
                  className="font-cz"
                  style={{
                    fontSize: 11,
                    color: '#FFF3C9',
                    fontWeight: 700,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {mapMode === 'world'
                    ? room.worldName.toUpperCase()
                    : (currentLoc?.name || 'LOKASI').toUpperCase()}
                </div>
                <div style={{ fontSize: 10.5, color: '#A89C86' }}>
                  {mapMode === 'world'
                    ? 'Ketuk lokasi untuk berpindah'
                    : currentSpot.name || 'Ketuk titik untuk berpindah'}
                </div>
              </div>
            </div>

            {renderMapCanvas('hp-full')}

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                fontSize: 11,
                color: '#C9BFA8',
                padding: '2px 2px 0',
              }}
            >
              <span>
                <strong className="font-cz" style={{ color: '#E8CF8E' }}>K1</strong> {k1?.name || 'Karakter 1'}
              </span>
              {k2 && (
                <span>
                  <strong className="font-cz" style={{ color: '#FFF3C9' }}>K2</strong> {k2.name || 'Karakter 2'}
                  {activeSlot === 'K2' ? ' · Kamu' : ''}
                </span>
              )}
              {k3 && (
                <span>
                  <strong className="font-cz" style={{ color: '#FFF3C9' }}>K3</strong> {k3.name || 'Karakter 3'}
                  {activeSlot === 'K3' ? ' · Kamu' : ''}
                </span>
              )}
            </div>

            <button
              type="button"
              className="btn-gold"
              style={{ width: '100%' }}
              onClick={() => setShowFullMap(false)}
            >
              TUTUP MAP
            </button>
          </div>
        </div>
      )}

      {/* Detail Karakter Modal */}
      {detailCharSlot && (
        <CharacterDetailModal
          characters={characters}
          items={room.items}
          selectedSlot={detailCharSlot}
          activeSlot={activeSlot}
          activeTurn={room.activeTurn}
          canSwitchSlot={canSwitchSlot}
          canEditSlot={canEditSlot}
          assetUrls={assetUrls}
          onSelectSlot={setDetailCharSlot}
          onControlSlot={onChangeSlot}
          onEditCharacter={(slot) => onOpenCharacterCreator(slot)}
          onOpenSkill={(sk) => {
            setReturnToCharSlot(detailCharSlot);
            setDetailCharSlot(null);
            setSelectedSkill(sk);
          }}
          onOpenItem={(it) => {
            setReturnToCharSlot(detailCharSlot);
            setDetailCharSlot(null);
            setSelectedItem(it);
          }}
          onClose={() => setDetailCharSlot(null)}
        />
      )}

      <ChapterBanner room={room} />
      {levelOpen && activeChar && (
        <LevelUpModal character={activeChar} onSubmit={(pick) => onLevelUp(activeSlot, pick)} onClose={() => setLevelOpen(false)} />
      )}
      {finale.open && <FinaleOverlay room={room} characters={characters} onClose={finale.close} />}

      {/* Detail Item Modal */}
      {selectedItem && (
        <ItemDetailModal
          items={bagOf(room.items, otherSlots.includes(selectedItem.equippedBy as PlayerSlot) ? (selectedItem.equippedBy as PlayerSlot) : activeSlot)}
          selectedItem={selectedItem}
          ownerName={
            otherSlots.includes(selectedItem.equippedBy as PlayerSlot)
              ? characters[selectedItem.equippedBy as PlayerSlot]?.name || selectedItem.equippedBy
              : ''
          }
          mateName={giveMates[0]?.name || ''}
          mates={giveMates}
          canGive={!combat && giveMates.length > 0}
          assetUrls={assetUrls}
          closeLabel={returnToCharSlot ? '← KEMBALI' : 'TUTUP'}
          onSelectItem={setSelectedItem}
          onUseItem={handleUseItemFromModal}
          onGiveItem={handleGiveItem}
          onClose={() => {
            setSelectedItem(null);
            if (returnToCharSlot) {
              setDetailCharSlot(returnToCharSlot);
              setReturnToCharSlot(null);
            }
          }}
        />
      )}

      {/* Detail Skill Modal */}
      {selectedSkill && (
        <SkillDetailModal
          skill={selectedSkill}
          onUseSkill={handleUseSkillFromModal}
          onClose={() => {
            setSelectedSkill(null);
            if (returnToCharSlot) {
              setDetailCharSlot(returnToCharSlot);
              setReturnToCharSlot(null);
            }
          }}
        />
      )}

      {inspected && (() => {
        const monster = inspected.kind === 'monster' ? room.monsters.find((m) => m.id === inspected.id) : undefined;
        const npc = inspected.kind === 'npc' ? room.npcs?.find((n) => n.id === inspected.id) : undefined;
        if (!monster && !npc) return null;
        return (
          <CreatureModal
            monster={monster}
            npc={npc}
            foes={combat?.foes.filter((f) => f.monsterId === inspected.id)}
            assetUrls={assetUrls}
            onTalk={combat || ownRequest ? undefined : handleTalkTo}
            onClose={() => setInspected(null)}
          />
        );
      })()}

      {/* Roll Dadu Modal */}
      {diceRequest && (
        <DiceRollModal
          request={dueRequest?.id === diceRequest.id ? dueRequest : diceRequest}
          characterName={characters[diceRequest.player]?.name || diceRequest.player}
          result={diceResult}
          nextRequest={nextDiceRequest}
          onRoll={(request, choice) => onServerRoll(request.player, request.id, choice)}
          onNext={setDiceRequest}
          onClose={() => setDiceRequest(null)}
        />
      )}

      {showRules && <RulesModal onClose={() => setShowRules(false)} />}

      {/* Aset Dunia Modal */}
      {showAssets && (
        <WorldAssetsView
          room={room}
          characters={characters}
          assetUrls={assetUrls}
          onClose={() => setShowAssets(false)}
          asModal
        />
      )}

      {/* Quick Connect & Test Gemini Modal (Room Owner) */}
      {showGeminiModal && isRoomOwner && (
        <div className="modal-backdrop" onClick={() => setShowGeminiModal(false)}>
          <div
            className="glass-panel"
            style={{
              width: '100%',
              maxWidth: 480,
              margin: 'auto',
              padding: '22px 24px',
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
              border: '1px solid rgba(180,156,240,0.45)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Sparkles size={18} color="#D8C7FF" />
                <h2 className="font-deco gold-text" style={{ margin: 0, fontSize: 20 }}>
                  KONEKSI AI GEMINI
                </h2>
              </div>
              <button
                type="button"
                aria-label="Tutup modal Gemini"
                onClick={() => setShowGeminiModal(false)}
                style={{ background: 'none', border: 'none', color: '#E8CF8E', padding: 4 }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ fontSize: 13, color: '#D4CBB8', lineHeight: 1.5 }}>
              Status saat ini:{' '}
              <strong style={{ color: room.geminiConnected ? '#8FD16F' : '#E8CF8E' }}>
                {room.geminiConnected ? '✓ Terhubung ke Gemini Live GM' : 'Belum terhubung (Mode Narasi Lokal)'}
              </strong>
              <br />
              Ambil API Key gratis dari{' '}
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noreferrer"
                style={{ color: '#E8CF8E', textDecoration: 'underline' }}
              >
                Google AI Studio
              </a>
              , lalu tempel di bawah. Key disimpan khusus di server dan tidak pernah dikirim ke browser pemain lain.
            </div>

            <form onSubmit={handleSaveGeminiModal} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <input
                type="password"
                className="gold-input"
                value={geminiKeyInput}
                onChange={(e) => setGeminiKeyInput(e.target.value)}
                placeholder="Tempel Gemini API Key (AIza...)"
                autoComplete="off"
              />
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="submit"
                  className="btn-gold"
                  disabled={geminiBusy || !geminiKeyInput.trim()}
                  style={{ flex: 1, height: 42, fontSize: 11 }}
                >
                  {geminiBusy ? 'MENGUJI...' : 'TES & SIMPAN KEY'}
                </button>
                {room.geminiConnected && (
                  <button
                    type="button"
                    className="btn-outline"
                    disabled={geminiBusy}
                    onClick={handleRunGeminiTestModal}
                    style={{ height: 42 }}
                  >
                    <span style={{ padding: '0 14px', fontSize: 10.5 }}>TES GEMINI</span>
                  </button>
                )}
              </div>
            </form>

            {geminiStatus && (
              <div
                className="hair-box"
                style={{
                  padding: '10px 12px',
                  fontSize: 12.5,
                  lineHeight: 1.45,
                  color: geminiStatus.ok ? '#A9E68B' : '#F08C6E',
                }}
              >
                {geminiStatus.text}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Subtle background rotating rune for desktop room */}
      <div
        className="desktop-only"
        style={{
          position: 'fixed',
          top: '55%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          pointerEvents: 'none',
          zIndex: 0,
        }}
      >
        <RuneCircleSvg size={640} opacity={0.07} />
      </div>
    </>
  );
}
