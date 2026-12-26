import { useEffect, useMemo, useRef, useState } from 'react';
import type { CharacterData, PlayerSlot, RoomData } from '../types';
import { levelUpPlan, pendingLevel, STAT_LABEL, xpProgress } from '../../engine/leveling.js';
import { CornerFiligree } from './Ornaments';

/** Bar EXP kecil di kartu karakter. */
export function XpBar({ character, compact = false }: { character: CharacterData; compact?: boolean }) {
  const p = xpProgress(character);
  const ready = pendingLevel(character) > 0;
  return (
    <span className={`xp-bar ${ready ? 'is-ready' : ''} ${compact ? 'is-compact' : ''}`} title={p.to ? `${p.xp} / ${p.to} EXP` : 'Level maksimal'}>
      <span className="xp-track">
        <span className="xp-fill" style={{ width: `${ready ? 100 : p.pct}%` }} />
      </span>
      <small>{ready ? 'SIAP NAIK LEVEL' : p.to ? `EXP ${p.xp} / ${p.to}` : 'LEVEL MAKS'}</small>
    </span>
  );
}

export function LevelUpButton({ character, onOpen }: { character: CharacterData; onOpen: () => void }) {
  const to = pendingLevel(character);
  if (!to) return null;
  return (
    <button type="button" className="btn-gold level-up-btn" onClick={onOpen}>
      ⬆ Naik ke Lv {to}
    </button>
  );
}

const STAT_KEYS = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const;

export interface LevelPick {
  choiceId: string;
  stats?: string[];
  skillId?: string;
}

/** Kartu Naik Level: kemampuan otomatis + satu pilihan dari pemain. */
export function LevelUpModal({
  character,
  onSubmit,
  onClose,
}: {
  character: CharacterData;
  onSubmit: (pick: LevelPick) => Promise<void>;
  onClose: () => void;
}) {
  const plan = useMemo(() => levelUpPlan(character), [character]);
  const [choiceId, setChoiceId] = useState('');
  const [stats, setStats] = useState<string[]>(['', '']);
  const [skillId, setSkillId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!plan) return null;
  const choice = plan.choices.find((c) => c.id === choiceId);
  const statOf = (k: string) => (character.stats as unknown as Record<string, number>)?.[k] ?? 10;
  const ready =
    choice &&
    (choice.needs === 'stat1'
      ? Boolean(stats[0])
      : choice.needs === 'stat2'
        ? Boolean(stats[0] && stats[1] && stats[0] !== stats[1])
        : choice.needs === 'prof' || choice.needs === 'expertise'
          ? Boolean(skillId)
          : true);

  const submit = async () => {
    if (!choice || !ready) return;
    setBusy(true);
    setError('');
    try {
      await onSubmit({
        choiceId: choice.id,
        ...(choice.needs === 'stat1' ? { stats: [stats[0]] } : choice.needs === 'stat2' ? { stats } : {}),
        ...(choice.needs === 'prof' || choice.needs === 'expertise' ? { skillId } : {}),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal naik level.');
    } finally {
      setBusy(false);
    }
  };

  const statSelect = (idx: number, by: number) => (
    <select className="level-select" value={stats[idx]} onChange={(e) => setStats((s) => s.map((v, i) => (i === idx ? e.target.value : v)))}>
      <option value="">Pilih stat…</option>
      {STAT_KEYS.map((k) => (
        <option key={k} value={k} disabled={statOf(k) + by > 20 || (idx === 1 && stats[0] === k)}>
          {STAT_LABEL[k]} {statOf(k)} → {Math.min(20, statOf(k) + by)}
        </option>
      ))}
    </select>
  );
  const options = choice?.needs === 'prof' ? plan.profOptions : choice?.needs === 'expertise' ? plan.expertiseOptions : [];

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="glass-panel level-modal" onClick={(e) => e.stopPropagation()}>
        <CornerFiligree />
        <div className="font-cz level-kicker">NAIK LEVEL</div>
        <h2 className="font-deco gold-text level-title">
          {character.name} · Lv {plan.to}
        </h2>

        <h3 className="orn-divider">DIDAPAT OTOMATIS</h3>
        <ul className="level-auto">
          {plan.auto.map((t) => (
            <li key={t}>
              <span className="dia" /> {t}
            </li>
          ))}
        </ul>

        <h3 className="orn-divider">PILIH SATU</h3>
        <div className="level-choices">
          {plan.choices.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`hair-box level-choice ${choiceId === c.id ? 'is-picked' : ''}`}
              onClick={() => {
                setChoiceId(c.id);
                setSkillId('');
                setStats(['', '']);
              }}
            >
              <strong className="font-cz">{c.title}</strong>
              <span className="font-lore">{c.desc}</span>
            </button>
          ))}
        </div>

        {choice?.needs === 'stat1' && <div className="level-extra">{statSelect(0, 2)}</div>}
        {choice?.needs === 'stat2' && (
          <div className="level-extra">
            {statSelect(0, 1)}
            {statSelect(1, 1)}
          </div>
        )}
        {(choice?.needs === 'prof' || choice?.needs === 'expertise') && (
          <div className="level-extra">
            <select className="level-select" value={skillId} onChange={(e) => setSkillId(e.target.value)}>
              <option value="">Pilih keahlian…</option>
              {options.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {error && <p className="level-error">{error}</p>}
        <div className="level-actions">
          <button type="button" className="btn-outline" onClick={onClose}>
            <span>Nanti</span>
          </button>
          <button type="button" className="btn-gold" disabled={!ready || busy} onClick={submit}>
            {busy ? 'Menyimpan…' : `Naik ke Lv ${plan.to}`}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Banner singkat saat bab baru dimulai. */
export function ChapterBanner({ room }: { room: RoomData }) {
  const prev = useRef<number | null>(null);
  const [show, setShow] = useState<{ num: string; title: string } | null>(null);
  useEffect(() => {
    const now = Number(room.chapter) || 1;
    if (prev.current !== null && now > prev.current && room.story && !room.story.finished) {
      const ch = room.chapters?.[now - 1];
      setShow({ num: ch?.num || String(now), title: room.chapterTitle });
      const t = window.setTimeout(() => setShow(null), 5200);
      prev.current = now;
      return () => window.clearTimeout(t);
    }
    prev.current = now;
    return undefined;
  }, [room.chapter, room.chapterTitle, room.chapters, room.story]);
  if (!show) return null;
  return (
    <div className="chapter-banner" onClick={() => setShow(null)}>
      <span className="font-cz">BAB {show.num}</span>
      <strong className="font-deco gold-text">{show.title}</strong>
      <span className="chapter-banner-line" />
    </div>
  );
}

const seenKey = (room: RoomData) => `finale-seen:${room.id}:${room.story?.finishedAt || 0}`;
const wasSeen = (room: RoomData) => {
  try {
    return window.localStorage.getItem(seenKey(room)) === '1';
  } catch {
    return false;
  }
};

/** Layar tamat: kembang api emas, judul, dan ringkasan petualangan. Muncul otomatis sekali per perangkat. */
export function useFinale(room: RoomData) {
  const finished = Boolean(room.story?.finished);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (finished && !wasSeen(room)) setOpen(true);
  }, [finished, room]);
  const close = () => {
    try {
      window.localStorage.setItem(seenKey(room), '1');
    } catch {
      /* penyimpanan tidak tersedia */
    }
    setOpen(false);
  };
  return { finished, open, show: () => setOpen(true), close };
}

function Fireworks() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const colors = ['#FFF3C9', '#E8CF8E', '#C9A45C', '#FFD27A', '#FFB45C'];
    type P = { x: number; y: number; vx: number; vy: number; life: number; max: number; c: string };
    let parts: P[] = [];
    let raf = 0;
    let last = 0;
    let started = 0;
    const fit = () => {
      canvas.width = canvas.clientWidth * devicePixelRatio;
      canvas.height = canvas.clientHeight * devicePixelRatio;
    };
    fit();
    window.addEventListener('resize', fit);
    const burst = () => {
      const x = canvas.width * (0.15 + Math.random() * 0.7);
      const y = canvas.height * (0.12 + Math.random() * 0.4);
      const c = colors[Math.floor(Math.random() * colors.length)];
      const n = 70;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const s = (1.5 + Math.random() * 2.6) * devicePixelRatio;
        parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0, max: 60 + Math.random() * 40, c });
      }
    };
    const tick = (t: number) => {
      if (!started) started = t;
      if (t - last > 520 && t - started < 9000) {
        burst();
        last = t;
      }
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.globalCompositeOperation = 'lighter';
      parts = parts.filter((p) => p.life < p.max);
      for (const p of parts) {
        p.life += 1;
        p.vy += 0.035 * devicePixelRatio;
        p.vx *= 0.985;
        p.vy *= 0.985;
        p.x += p.vx;
        p.y += p.vy;
        ctx.globalAlpha = Math.max(0, 1 - p.life / p.max);
        ctx.fillStyle = p.c;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 1.8 * devicePixelRatio, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (parts.length || t - started < 9000) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', fit);
    };
  }, []);
  return <canvas ref={ref} className="finale-canvas" />;
}

export function FinaleOverlay({
  room,
  characters,
  onClose,
}: {
  room: RoomData;
  characters: Partial<Record<PlayerSlot, CharacterData>>;
  onClose: () => void;
}) {
  const story = room.story;
  const days = story ? Math.max(1, Math.round(((story.finishedAt || Date.now()) - (story.startedAt || Date.now())) / 86400000)) : 0;
  return (
    <div className="finale-overlay" onClick={onClose}>
      <Fireworks />
      <div className="finale-card" onClick={(e) => e.stopPropagation()}>
        <div className="font-cz finale-kicker">✦ PETUALANGAN TAMAT ✦</div>
        <h1 className="font-deco gold-text finale-title">{room.adventureTitle || room.worldName}</h1>
        <p className="font-lore finale-lore">
          Kisah kalian di {room.worldName} akan diceritakan dari generasi ke generasi.
        </p>
        <div className="finale-heroes">
          {(['K1', 'K2', 'K3'] as const).map((s) =>
            characters[s] ? (
              <div key={s} className="hair-box finale-hero">
                <strong className="font-cz">{characters[s]!.name}</strong>
                <small>
                  {characters[s]!.className} · Lv {characters[s]!.level} · {characters[s]!.xp || 0} EXP
                </small>
              </div>
            ) : null
          )}
        </div>
        <ul className="finale-chapters">
          {(room.chapters || []).map((c) => (
            <li key={c.num}>
              <span className="dia" /> Bab {c.num}: {c.title}
            </li>
          ))}
        </ul>
        {days > 0 && <p className="font-cz finale-days">{days} HARI PETUALANGAN · {story?.beatsDone.length || 0} ADEGAN</p>}
        <button type="button" className="btn-gold" onClick={onClose}>
          Tutup
        </button>
      </div>
    </div>
  );
}
