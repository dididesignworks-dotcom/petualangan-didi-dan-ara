import type { VoiceClip } from '../types';

export const VOICE_MAX_MS = 60_000;
const WAV_RATE = 16_000;

const readAsDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Rekaman tidak terbaca. Coba rekam ulang.'));
    reader.readAsDataURL(blob);
  });

/** Ubah rekaman browser ke WAV mono 16 kHz, format yang pasti dibaca Gemini dari semua jenis HP. */
async function toWav(blob: Blob): Promise<Blob> {
  const context = new AudioContext();
  try {
    const decoded = await context.decodeAudioData(await blob.arrayBuffer());
    const offline = new OfflineAudioContext(1, Math.ceil(decoded.duration * WAV_RATE), WAV_RATE);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start();
    const samples = (await offline.startRendering()).getChannelData(0);

    const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
    const text = (at: number, value: string) => [...value].forEach((ch, i) => view.setUint8(at + i, ch.charCodeAt(0)));
    text(0, 'RIFF');
    view.setUint32(4, 36 + samples.length * 2, true);
    text(8, 'WAVEfmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, WAV_RATE, true);
    view.setUint32(28, WAV_RATE * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    text(36, 'data');
    view.setUint32(40, samples.length * 2, true);
    samples.forEach((v, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 0x7fff, true));
    return new Blob([view], { type: 'audio/wav' });
  } finally {
    void context.close();
  }
}

export interface VoiceRecording {
  /** Selesai merekam: `clip` untuk diputar pasangan, `wav` untuk diubah jadi teks. */
  stop: () => Promise<{ clip: VoiceClip; wav: string }>;
  cancel: () => void;
}

export async function startVoiceRecording(): Promise<VoiceRecording> {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    throw new Error('Browser ini belum mendukung rekam suara. Buka lewat Chrome atau Safari.');
  }
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
    });
  } catch (err) {
    const denied = err instanceof DOMException && (err.name === 'NotAllowedError' || err.name === 'SecurityError');
    throw new Error(
      denied ? 'Izin mikrofon ditolak. Izinkan mikrofon untuk situs ini di pengaturan browser.' : 'Mikrofon tidak ditemukan atau sedang dipakai aplikasi lain.'
    );
  }

  const mimeType = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find((t) => MediaRecorder.isTypeSupported(t));
  const recorder = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: 24_000 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };
  const startedAt = Date.now();
  recorder.start();
  const release = () => stream.getTracks().forEach((track) => track.stop());

  return {
    stop: () =>
      new Promise((resolve, reject) => {
        const durationMs = Date.now() - startedAt;
        recorder.onstop = async () => {
          release();
          try {
            const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || 'audio/webm' });
            if (durationMs < 600 || blob.size === 0) throw new Error('Rekaman terlalu pendek.');
            const [dataUrl, wav] = await Promise.all([readAsDataUrl(blob), toWav(blob).then(readAsDataUrl)]);
            resolve({ clip: { dataUrl, durationMs }, wav });
          } catch (err) {
            reject(err instanceof Error && /[a-z]/.test(err.message) && !(err instanceof DOMException) ? err : new Error('Rekaman tidak terbaca. Coba rekam ulang.'));
          }
        };
        recorder.stop();
      }),
    cancel: () => {
      recorder.onstop = null;
      if (recorder.state !== 'inactive') recorder.stop();
      release();
    },
  };
}
