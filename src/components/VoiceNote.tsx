import React, { useEffect, useRef, useState } from 'react';
import { Mic, Pause, Play, Square, X } from 'lucide-react';
import type { VoiceClip } from '../types';
import { startVoiceRecording, VOICE_MAX_MS, type VoiceRecording } from '../utils/voiceRecorder';

const clock = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

/** Tombol mikrofon. Saat merekam, bilahnya menutupi kolom ketik di sebelahnya. */
export function VoiceButton({
  onTranscribe,
  onResult,
  onError,
  onRecording,
  disabled,
}: {
  onTranscribe: (wav: string) => Promise<string>;
  onResult: (text: string, clip: VoiceClip) => void;
  onRecording?: () => void;
  onError: (message: string) => void;
  disabled?: boolean;
}) {
  const [phase, setPhase] = useState<'idle' | 'starting' | 'recording' | 'reading'>('idle');
  const [elapsed, setElapsed] = useState(0);
  const recordingRef = useRef<VoiceRecording | null>(null);

  useEffect(() => () => recordingRef.current?.cancel(), []);

  const finish = async () => {
    const recording = recordingRef.current;
    if (!recording) return;
    recordingRef.current = null;
    setPhase('reading');
    try {
      const { clip, wav } = await recording.stop();
      // Rekaman tetap disimpan walau gagal jadi teks; pemain tinggal mengetik ringkasannya
      const text = await onTranscribe(wav).catch((err) => {
        onError(err instanceof Error ? err.message : 'Suara gagal diubah jadi teks. Ketik ringkasannya.');
        return '';
      });
      onResult(text, clip);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Voice note gagal. Coba lagi.');
    } finally {
      setPhase('idle');
    }
  };

  useEffect(() => {
    if (phase !== 'recording') return;
    const startedAt = Date.now();
    setElapsed(0);
    const timer = window.setInterval(() => {
      const ms = Date.now() - startedAt;
      setElapsed(ms);
      onRecording?.();
      if (ms >= VOICE_MAX_MS) void finish();
    }, 200);
    return () => window.clearInterval(timer);
  }, [phase]);

  const start = async () => {
    if (phase !== 'idle') return;
    setPhase('starting');
    try {
      recordingRef.current = await startVoiceRecording();
      setPhase('recording');
    } catch (err) {
      setPhase('idle');
      onError(err instanceof Error ? err.message : 'Mikrofon tidak bisa dipakai.');
    }
  };

  const cancel = () => {
    recordingRef.current?.cancel();
    recordingRef.current = null;
    setPhase('idle');
  };

  return (
    <>
      <button
        type="button"
        className="voice-btn"
        aria-label="Rekam voice note"
        title="Rekam voice note"
        disabled={disabled || phase !== 'idle'}
        onClick={start}
      >
        <Mic size={19} />
      </button>
      {(phase === 'recording' || phase === 'reading') && (
        <div className="voice-bar" role="status">
          {phase === 'recording' ? (
            <>
              <button type="button" className="voice-bar-btn" aria-label="Batalkan rekaman" onClick={cancel}>
                <X size={18} />
              </button>
              <span className="voice-dot" aria-hidden="true" />
              <span className="voice-time">
                {clock(elapsed)} <small>/ {clock(VOICE_MAX_MS)}</small>
              </span>
              <button type="button" className="btn-gold voice-done" onClick={() => void finish()}>
                <Square size={13} fill="currentColor" /> SELESAI
              </button>
            </>
          ) : (
            <span className="voice-reading">Mengubah suara jadi teks…</span>
          )}
        </div>
      )}
    </>
  );
}

/** Rekaman yang siap ikut terkirim bersama teksnya. */
export function VoiceAttachment({ clip, onRemove }: { clip: VoiceClip; onRemove: () => void }) {
  return (
    <div className="voice-attach">
      <Mic size={13} />
      <span>Voice note {clock(clip.durationMs)} ikut terkirim. Periksa dulu teksnya.</span>
      <button type="button" aria-label="Hapus voice note" onClick={onRemove}>
        <X size={14} />
      </button>
    </div>
  );
}

export function VoicePlayer({ durationMs, load }: { durationMs: number; load: () => Promise<string> }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'playing' | 'failed'>('idle');

  useEffect(() => () => audioRef.current?.pause(), []);

  const toggle = async () => {
    if (state === 'playing') {
      audioRef.current?.pause();
      setState('idle');
      return;
    }
    try {
      if (!audioRef.current) {
        setState('loading');
        const audio = new Audio(await load());
        audio.onended = () => setState('idle');
        audioRef.current = audio;
      }
      await audioRef.current.play();
      setState('playing');
    } catch {
      setState('failed');
    }
  };

  return (
    <button type="button" className="voice-player" onClick={toggle} disabled={state === 'loading'}>
      {state === 'playing' ? <Pause size={14} /> : <Play size={14} />}
      <span className="voice-wave" aria-hidden="true" />
      <span>{state === 'loading' ? 'Memuat…' : state === 'failed' ? 'Gagal, coba lagi' : clock(durationMs)}</span>
    </button>
  );
}
