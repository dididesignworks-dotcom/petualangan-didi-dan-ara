import type { TypingKind } from '../types';

export type ChatMode = 'ngobrol' | 'aksi';

const STORAGE_KEY = 'dnd_chat_mode';
const MODES: { id: ChatMode; label: string }[] = [
  { id: 'ngobrol', label: 'NGOBROL' },
  { id: 'aksi', label: 'AKSI' },
];
const TYPING_TEXT: Record<TypingKind, string> = {
  ngobrol: 'sedang mengetik',
  aksi: 'sedang menulis aksi',
  suara: 'sedang merekam suara',
};

export function readChatMode(): ChatMode {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'ngobrol' ? 'ngobrol' : 'aksi';
  } catch {
    return 'aksi';
  }
}

export function saveChatMode(mode: ChatMode) {
  try {
    window.localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    // Pilihan tetap berlaku selama halaman terbuka
  }
}

/** Pilihan tujuan chat: ke pasangan saja, atau sebagai aksi untuk GM. */
export function ChatModeBar({ mode, note, onPick }: { mode: ChatMode; note: string; onPick: (mode: ChatMode) => void }) {
  return (
    <div className="chat-mode">
      <div className="chat-mode-tabs" role="group" aria-label="Tujuan chat">
        {MODES.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            className={mode === id ? 'is-on' : ''}
            aria-pressed={mode === id}
            // Keyboard HP tetap terbuka saat pilihan diganti
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onPick(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <span className="chat-mode-note">{note}</span>
    </div>
  );
}

export function TypingBubble({ name, kind }: { name: string; kind: TypingKind }) {
  return (
    <div className="typing-bubble" role="status">
      <span className="typing-name">{name}</span>
      <span>{TYPING_TEXT[kind]}</span>
      <span className="typing-dots" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
    </div>
  );
}
