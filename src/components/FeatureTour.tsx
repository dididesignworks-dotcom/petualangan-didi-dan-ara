import { useState } from 'react';

/** Bab V tutorial: tur singkat semua fitur website, tiap langkah dengan contoh kecil yang bisa dicoba. */

function ChatModeDemo() {
  const [mode, setMode] = useState<'ngobrol' | 'aksi'>('aksi');
  return (
    <div className="tour-demo">
      <div className="tour-toggle">
        <button type="button" className={mode === 'ngobrol' ? 'is-on' : ''} onClick={() => setMode('ngobrol')}>
          💬 Ngobrol
        </button>
        <button type="button" className={mode === 'aksi' ? 'is-on' : ''} onClick={() => setMode('aksi')}>
          ⚔ Aksi
        </button>
      </div>
      <div className="tour-bubble">
        {mode === 'ngobrol'
          ? '"Eh, kita ke pasar dulu atau langsung ke keraton?" → hanya dibaca pasanganmu, GM tidak menjawab.'
          : '"Aku mendekati penjual jamu dan bertanya soal jubah merah." → masuk antrean dan dijawab GM.'}
      </div>
    </div>
  );
}

function QueueDemo() {
  const [sent, setSent] = useState(false);
  return (
    <div className="tour-demo">
      <div className="tour-bubble is-player">K1: Aku memeriksa pintu gudang.</div>
      <div className="tour-bubble is-player">K2: Aku berjaga di belakang Didi.</div>
      {!sent ? (
        <button type="button" className="btn-gold tour-btn" onClick={() => setSent(true)}>
          Kirim 2 aksi ke GM
        </button>
      ) : (
        <div className="tour-bubble is-gm">GM: Pintu itu terkunci rantai berkarat. Dari dalam terdengar geraman pelan… Apa yang kalian lakukan?</div>
      )}
    </div>
  );
}

function DiceDemo() {
  const [roll, setRoll] = useState<number | null>(null);
  const bonus = 3;
  return (
    <div className="tour-demo">
      <div className="tour-bubble is-gm">GM meminta: Lincah (Menyelinap) · DC 10 · tujuan: melewati penjaga tanpa ketahuan</div>
      <button type="button" className="btn-gold tour-btn" onClick={() => setRoll(1 + Math.floor(Math.random() * 20))}>
        🎲 Lempar d20 +{bonus}
      </button>
      {roll !== null && (
        <div className={`tour-result ${roll + bonus >= 10 ? 'is-ok' : 'is-bad'}`}>
          {roll} + {bonus} = {roll + bonus} → {roll + bonus >= 10 ? 'BERHASIL' : 'GAGAL'}
          {roll + bonus < 10 && <small>Punya Inspirasi Heroik? Boleh lempar ulang sekali.</small>}
        </div>
      )}
    </div>
  );
}

function MapDemo() {
  const spots = ['Kedai Teh', 'Pasar', 'Keraton', 'Gudang'];
  const [at, setAt] = useState('Kedai Teh');
  return (
    <div className="tour-demo">
      <div className="tour-map">
        {spots.map((s, i) => (
          <button
            key={s}
            type="button"
            className={`tour-spot ${at === s ? 'is-here' : ''}`}
            style={{ left: `${15 + i * 23}%`, top: `${i % 2 ? 62 : 30}%` }}
            onClick={() => setAt(s)}
          >
            {at === s ? '◆' : '◇'}
            <small>{s}</small>
          </button>
        ))}
      </div>
      <p className="tour-note">Party ada di: <strong>{at}</strong>. Ketuk ikon NPC untuk melihat detail atau mengajak bicara.</p>
    </div>
  );
}

function BagDemo() {
  const [qty, setQty] = useState(2);
  const [log, setLog] = useState('');
  return (
    <div className="tour-demo">
      <div className="tour-item">
        <span className="tour-item-icon">🧪</span>
        <div>
          <strong>Jamu Pemulih ×{qty}</strong>
          <small>Pulihkan 2d4+2 HP</small>
        </div>
      </div>
      <div className="tour-row">
        <button type="button" className="btn-outline" disabled={!qty} onClick={() => { setQty((q) => q - 1); setLog('Kamu minum jamu: +6 HP.'); }}>
          <span>Pakai</span>
        </button>
        <button type="button" className="btn-outline" disabled={!qty} onClick={() => { setQty((q) => q - 1); setLog('1 jamu diberikan ke pasanganmu.'); }}>
          <span>Beri</span>
        </button>
      </div>
      {log && <p className="tour-note">{log}</p>}
    </div>
  );
}

function CombatDemo() {
  const [used, setUsed] = useState<string[]>([]);
  const pips = [
    ['Aksi', 'Serang, rapal mantra, bantu, atau bujuk'],
    ['Bonus', 'Skill cepat, misalnya minum ramuan tertentu'],
    ['Gerak', 'Pindah beberapa kotak di papan'],
    ['Reaksi', 'Balasan di luar giliran, kembali tiap giliranmu'],
  ];
  return (
    <div className="tour-demo">
      <div className="tour-pips">
        {pips.map(([p, d]) => (
          <button
            key={p}
            type="button"
            className={`tour-pip ${used.includes(p) ? 'is-used' : ''}`}
            onClick={() => setUsed((u) => (u.includes(p) ? u.filter((x) => x !== p) : [...u, p]))}
            title={d}
          >
            {p}
          </button>
        ))}
      </div>
      <p className="tour-note">
        {used.length ? `Terpakai: ${used.join(', ')}. ` : 'Ketuk untuk memakai jatah. '}Giliran baru selesai saat kamu menekan <strong>Akhiri Giliran</strong>. Tekan tombol <strong>?</strong> di panel tarung untuk penjelasan lengkap.
      </p>
    </div>
  );
}

function XpDemo() {
  const [xp, setXp] = useState(240);
  const ready = xp >= 300;
  return (
    <div className="tour-demo">
      <span className={`xp-bar ${ready ? 'is-ready' : ''}`}>
        <span className="xp-track">
          <span className="xp-fill" style={{ width: `${Math.min(100, (xp / 300) * 100)}%` }} />
        </span>
        <small>{ready ? 'SIAP NAIK LEVEL' : `EXP ${xp} / 300`}</small>
      </span>
      {!ready ? (
        <button type="button" className="btn-outline tour-btn" onClick={() => setXp((v) => v + 60)}>
          <span>Kalahkan musuh (+60 EXP)</span>
        </button>
      ) : (
        <button type="button" className="btn-gold level-up-btn" onClick={() => setXp(0)}>
          ⬆ Naik ke Lv 2
        </button>
      )}
    </div>
  );
}

const STEPS = [
  { icon: '💬', title: 'Ngobrol atau Aksi', desc: 'Kotak chat punya dua mode. Ngobrol untuk diskusi berdua (GM tidak ikut). Aksi untuk memberi tahu GM apa yang dilakukan karaktermu.', Demo: ChatModeDemo },
  { icon: '📨', title: 'Antrean ke GM', desc: 'Aksi kalian dikumpulkan dulu. Admin (PC) atau pemain solo menekan Kirim ke GM, lalu Gemini menjawab sebagai Game Master.', Demo: QueueDemo },
  { icon: '🎲', title: 'Dadu dari GM', desc: 'Kamu hanya melempar dadu saat GM memintanya. Bonus diambil dari lembar karaktermu, DC dan tujuan dari GM.', Demo: DiceDemo },
  { icon: '🗺', title: 'Peta & Lokasi', desc: 'Peta dunia menunjukkan lokasi yang sudah terbuka. Di peta lokal, ketuk titik untuk pindah dan ketuk NPC untuk bicara.', Demo: MapDemo },
  { icon: '🎒', title: 'Karakter, Tas & Skill', desc: 'Tab Karakter berisi HP, AC, stat, dan skill. Tab Tas berisi barang: pakai sendiri atau berikan ke pasangan.', Demo: BagDemo },
  { icon: '⚔', title: 'Pertarungan Bergiliran', desc: 'Saat monster menyerang, papan kotak-kotak muncul. Tiap giliran kamu punya jatah aksi, bonus, gerak, dan reaksi. Dadu dan damage dihitung sistem.', Demo: CombatDemo },
  { icon: '⬆', title: 'EXP & Naik Level', desc: 'EXP datang dari monster, adegan cerita, dan ide cerdas. Saat cukup, kartu Naik Level muncul dan kamu memilih kemampuan barumu.', Demo: XpDemo },
  { icon: '✦', title: 'Fitur Lain', desc: 'Bisikan GM (pesan rahasia hanya untukmu), voice note (rekam, cek teksnya, kirim), tanda pasangan sedang mengetik, quest & bab di bawah peta, dan layar tamat di akhir cerita. Mau coba cepat? Pilih DEMO SOLO 1 SESI di menu.', Demo: null },
] as const;

export function FeatureTour({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0);
  const step = STEPS[i];
  const Demo = step.Demo;
  return (
    <div className="tour-wrap">
      <div className="tour-dots">
        {STEPS.map((s, n) => (
          <button key={s.title} type="button" className={`tour-dot ${n === i ? 'is-on' : ''}`} aria-label={s.title} onClick={() => setI(n)} />
        ))}
      </div>
      <div className="tut-panel tour-card">
        <div className="tour-head">
          <span className="tour-icon" aria-hidden="true">{step.icon}</span>
          <div>
            <small className="font-cz">LANGKAH {i + 1} DARI {STEPS.length}</small>
            <h3 className="font-deco gold-text">{step.title}</h3>
          </div>
        </div>
        <p className="font-lore tour-desc">{step.desc}</p>
        {Demo && <Demo key={i} />}
      </div>
      <div className="tour-row">
        <button type="button" className="btn-outline" disabled={i === 0} onClick={() => setI((n) => n - 1)}>
          <span>‹ Sebelumnya</span>
        </button>
        {i < STEPS.length - 1 ? (
          <button type="button" className="btn-gold" onClick={() => setI((n) => n + 1)}>
            Lanjut ›
          </button>
        ) : (
          <button type="button" className="btn-gold" onClick={onDone}>
            Selesai ✦
          </button>
        )}
      </div>
    </div>
  );
}
