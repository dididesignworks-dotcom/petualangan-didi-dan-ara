import { useEffect, useRef, useState } from 'react';
import type { PlayerSlot, TypingKind, TypingState } from '../types';

const REPEAT_MS = 2500;
const IDLE_MS = 4000;
const SHOW_MS = 6000;

/** Tanda mengetik milik pasangan. Memakai jam perangkat sendiri supaya beda jam HP dan PC tidak berpengaruh. */
export function usePartnerTyping(typing: TypingState | null, partner: PlayerSlot, lastPartnerMsgId?: string): TypingKind | null {
  const [kind, setKind] = useState<TypingKind | null>(null);
  const seenAt = useRef<number | null>(null);
  const at = typing ? typing[partner]?.at || 0 : null;
  const latest = typing?.[partner]?.kind || null;

  useEffect(() => {
    if (at === null || at === seenAt.current) return;
    // Nilai pertama bisa sisa sesi lama, jadi hanya perubahan sesudahnya yang ditampilkan
    const first = seenAt.current === null;
    seenAt.current = at;
    if (first) return;
    setKind(latest);
    if (!latest) return;
    const timer = window.setTimeout(() => setKind(null), SHOW_MS);
    return () => window.clearTimeout(timer);
  }, [at, latest]);

  useEffect(() => setKind(null), [lastPartnerMsgId]);

  return kind;
}

/** Mengabari pasangan secukupnya: paling sering sekali per 2,5 detik, dan berhenti saat diam. */
export function useTypingSignal(send: (kind: TypingKind | null) => void) {
  const last = useRef<{ kind: TypingKind | null; at: number }>({ kind: null, at: 0 });
  const idle = useRef<number | undefined>(undefined);
  const sendRef = useRef(send);
  sendRef.current = send;

  const signal = useRef((kind: TypingKind | null) => {
    window.clearTimeout(idle.current);
    if (!kind) {
      if (last.current.kind) sendRef.current(null);
      last.current = { kind: null, at: 0 };
      return;
    }
    if (kind !== last.current.kind || Date.now() - last.current.at > REPEAT_MS) {
      last.current = { kind, at: Date.now() };
      sendRef.current(kind);
    }
    idle.current = window.setTimeout(() => signal(null), IDLE_MS);
  }).current;

  useEffect(() => () => signal(null), [signal]);
  return signal;
}
