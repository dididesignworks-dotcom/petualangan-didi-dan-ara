import React, { useEffect, useRef, useState } from 'react';
import { FeatureTour } from './FeatureTour';

type TutorialTab = 'dasar' | 'alur' | 'dadu' | 'coba' | 'fitur';
type RoleId = 'gm' | 'player' | 'dice';
type QuizKey = 'tea' | 'guard' | 'dodge';
type SimStage = 'scene1' | 'scene2' | 'done';

interface SimMessage {
  id: string;
  kind: 'gm' | 'player' | 'roll';
  gmParts?: { text: string; strong?: string; em?: string; after?: string };
  playerText?: string;
  rollNum?: number;
  rollLabel?: string;
  rollOk?: boolean;
}

interface BeginnerTutorialProps {
  onBack: (focusRoomCode?: boolean) => void;
  onComplete: () => void;
  onOpenCharacters: () => void;
}

const TAB_META: Record<TutorialTab, string> = {
  dasar: 'Bab I · Apa Itu D&D',
  alur: 'Bab II · Alur 3 Langkah',
  dadu: 'Bab III · Cara Kerja Dadu',
  coba: 'Bab IV · Coba Main',
  fitur: 'Bab V · Fitur Website',
};

const LOOP_STEPS = [
  {
    title: '1. GM Cerita Situasi',
    descBefore: 'GM menggambarkan tempat dan kejadian di depan kalian, lalu bertanya: ',
    descEm: '“Apa yang kalian lakukan?”',
    descAfter: '',
    pct: 33,
  },
  {
    title: '2. Kamu Jawab Bebas di Chat',
    descBefore:
      'Ketik saja seperti ngobrol biasa! Tidak perlu format khusus — cukup bilang apa yang ingin kamu lakukan.',
    descEm: '',
    descAfter: '',
    pct: 66,
  },
  {
    title: '3. Dadu (Jika Perlu) & Cerita Lanjut!',
    descBefore: 'Kalau aksinya berisiko, muncul tombol ',
    descEm: 'LEMPAR',
    descAfter: ' dadu. Setelah itu GM langsung menceritakan hasilnya!',
    pct: 100,
  },
];

const CHALLENGES = [
  {
    shortLabel: 'Bujuk Penjaga',
    title: 'BUJUK PENJAGA',
    target: 10,
    ok: 'Penjaga tersenyum ramah dan membukakan gerbang!',
    fail: 'Penjaga masih ragu, tapi ia malah kasih teka-teki seru sebagai ganti.',
  },
  {
    shortLabel: 'Menghindar',
    title: 'MENGHINDAR',
    target: 12,
    ok: 'Kamu melompat gesit — aman tanpa lecet sedikit pun!',
    fail: 'Kamu sedikit terpeleset, tapi pasanganmu cepat menangkap tanganmu.',
  },
  {
    shortLabel: 'Buka Pintu',
    title: 'BUKA PINTU',
    target: 14,
    ok: 'Klik! Pintu rahasia terbuka dan memancarkan cahaya emas.',
    fail: 'Pintunya macet, tapi kamu menemukan simbol petunjuk di gagangnya.',
  },
];

const QUIZ_ITEMS: Array<{
  key: QuizKey;
  prompt: string;
  type: 'free' | 'dice';
  strongText: string;
  restText: string;
}> = [
  {
    key: 'tea',
    prompt: '“Aku jalan masuk kedai & pesan teh hangat.”',
    type: 'free',
    strongText: 'Langsung berhasil!',
    restText: ' Aksi sehari-hari yang gampang tidak perlu dadu.',
  },
  {
    key: 'guard',
    prompt: '“Aku mau membujuk penjaga galak biar boleh lewat.”',
    type: 'dice',
    strongText: 'Lempar dadu!',
    restText: ' Karena bisa berhasil atau ditolak — dadu yang menentukan.',
  },
  {
    key: 'dodge',
    prompt: '“Aku melompat menghindar dari batu yang jatuh!”',
    type: 'dice',
    strongText: 'Lempar dadu!',
    restText: ' Aksi penuh risiko & menegangkan selalu seru ditentukan dadu.',
  },
];

function rand20() {
  return Math.floor(Math.random() * 20) + 1;
}

const INITIAL_SIM_MSG: SimMessage = {
  id: 'intro',
  kind: 'gm',
  gmParts: {
    text: 'Senja mulai turun di depan gerbang batu tua. Dari balik pilar terdengar geraman pelan. ',
    em: 'Apa yang kamu lakukan?',
  },
};

export function BeginnerTutorial({ onBack, onComplete, onOpenCharacters }: BeginnerTutorialProps) {
  const [activeTab, setActiveTab] = useState<TutorialTab>('dasar');
  const [selectedRole, setSelectedRole] = useState<RoleId>('gm');
  const [loopStep, setLoopStep] = useState(0);
  const [revealedQuiz, setRevealedQuiz] = useState<Record<QuizKey, boolean>>({
    tea: false,
    guard: false,
    dodge: false,
  });

  // Tab 3: D20 Sandbox
  const [activeChal, setActiveChal] = useState(0);
  const [isRolling, setIsRolling] = useState(false);
  const [rollAnimKey, setRollAnimKey] = useState(0);
  const [d20Display, setD20Display] = useState<string>('?');
  const [haloState, setHaloState] = useState<'normal' | 'crit' | 'fail'>('normal');
  const [verdict, setVerdict] = useState<{
    text: string;
    story: string;
    tone: 'idle' | 'success' | 'fail' | 'crit';
  }>({
    text: `Keluar ${CHALLENGES[0].target} atau lebih = Berhasil!`,
    story: 'Ketuk tombol LEMPAR atau dadu di atas.',
    tone: 'idle',
  });
  const rollTimerRef = useRef<number | null>(null);

  // Tab 4: Guided Mini Simulation
  const [simStage, setSimStage] = useState<SimStage>('scene1');
  const [mapLocName, setMapLocName] = useState('GERBANG RERUNTUHAN');
  const [tokK1, setTokK1] = useState({ left: '26%', top: '54%' });
  const [tokK2, setTokK2] = useState({ left: '39%', top: '60%' });
  const [tokEnemyCalm, setTokEnemyCalm] = useState(false);
  const [simMessages, setSimMessages] = useState<SimMessage[]>([INITIAL_SIM_MSG]);

  // Glossary sheet
  const [glossaryOpen, setGlossaryOpen] = useState(false);

  useEffect(() => {
    return () => {
      if (rollTimerRef.current !== null) {
        window.clearInterval(rollTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!glossaryOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setGlossaryOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [glossaryOpen]);

  const switchTab = (tab: TutorialTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const selectChallenge = (idx: number) => {
    if (rollTimerRef.current !== null) {
      window.clearInterval(rollTimerRef.current);
      rollTimerRef.current = null;
      setIsRolling(false);
    }
    setActiveChal(idx);
    setD20Display('?');
    setHaloState('normal');
    setVerdict({
      text: `Keluar ${CHALLENGES[idx].target} atau lebih = Berhasil!`,
      story: 'Ketuk tombol LEMPAR atau dadu di atas.',
      tone: 'idle',
    });
  };

  const handleRollDice = () => {
    if (isRolling) return;
    const ch = CHALLENGES[activeChal];
    setIsRolling(true);
    setRollAnimKey((k) => k + 1);
    setHaloState('normal');

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const maxTicks = reduced ? 1 : 9;
    let ticks = 0;

    rollTimerRef.current = window.setInterval(() => {
      setD20Display(String(rand20()));
      ticks += 1;
      if (ticks >= maxTicks) {
        if (rollTimerRef.current !== null) {
          window.clearInterval(rollTimerRef.current);
          rollTimerRef.current = null;
        }
        const roll = rand20();
        setD20Display(String(roll));
        if (roll === 20) {
          setHaloState('crit');
          setVerdict({
            text: '✦ ANGKA 20 — HOKI MAKSIMAL!',
            story: 'Berhasil jauh lebih keren dari yang dibayangkan!',
            tone: 'crit',
          });
        } else if (roll === 1) {
          setHaloState('fail');
          setVerdict({
            text: 'ANGKA 1 — GAGAL KOCAK!',
            story: 'Aksimu meleset dengan lucu, tapi cerita tetap lanjut seru!',
            tone: 'fail',
          });
        } else if (roll >= ch.target) {
          setHaloState('normal');
          setVerdict({
            text: `BERHASIL! (${roll} dari butuh ${ch.target}+)`,
            story: ch.ok,
            tone: 'success',
          });
        } else {
          setHaloState('fail');
          setVerdict({
            text: `BELUM BERHASIL (${roll} dari butuh ${ch.target}+)`,
            story: ch.fail,
            tone: 'fail',
          });
        }
        setIsRolling(false);
      }
    }, 45);
  };

  const resetSimulation = () => {
    setSimStage('scene1');
    setMapLocName('GERBANG RERUNTUHAN');
    setTokK1({ left: '26%', top: '54%' });
    setTokK2({ left: '39%', top: '60%' });
    setTokEnemyCalm(false);
    setSimMessages([INITIAL_SIM_MSG]);
  };

  const handleScene1 = (choice: 'sneak' | 'greet' | 'team') => {
    const next: SimMessage[] = [];
    if (choice === 'sneak') {
      next.push({
        id: `p1-${Date.now()}`,
        kind: 'player',
        playerText: 'Aku mengendap pelan ke balik pilar untuk mengintip.',
      });
      setTokK2({ left: '56%', top: '46%' });
      const r = rand20();
      const ok = r >= 10;
      next.push({
        id: `r1-${Date.now()}`,
        kind: 'roll',
        rollNum: r,
        rollLabel: ok ? 'Berhasil' : 'Ketahuan!',
        rollOk: ok,
      });
      next.push({
        id: `g1-${Date.now()}`,
        kind: 'gm',
        gmParts: ok
          ? {
              text: 'Langkahmu sunyi sekali! Ternyata di balik pilar ada seekor ',
              strong: 'Rubah Lentera',
              after: ' kecil yang kakinya terjepit batu. ',
              em: 'Apa langkahmu?',
            }
          : {
              text: 'Kerikil berderak di bawah kakimu! Makhluk itu melompat keluar — ternyata cuma ',
              strong: 'Rubah Lentera',
              after: ' kecil yang kakinya terjepit batu! ',
              em: 'Apa langkahmu?',
            },
      });
    } else if (choice === 'greet') {
      next.push({
        id: `p1-${Date.now()}`,
        kind: 'player',
        playerText: 'Aku nyalakan cahaya dan menyapa lembut, “Halo, kami tidak jahat.”',
      });
      setTokK2({ left: '54%', top: '52%' });
      const r = rand20();
      const ok = r >= 10;
      next.push({
        id: `r1-${Date.now()}`,
        kind: 'roll',
        rollNum: r,
        rollLabel: ok ? 'Berhasil' : 'Masih Takut',
        rollOk: ok,
      });
      next.push({
        id: `g1-${Date.now()}`,
        kind: 'gm',
        gmParts: {
          text: 'Dari balik pilar muncul seekor ',
          strong: 'Rubah Lentera',
          after: ' dengan ekor berpendar emas — kakinya terjepit batu reruntuhan. ',
          em: 'Apa yang kamu lakukan?',
        },
      });
    } else {
      next.push({
        id: `p1-${Date.now()}`,
        kind: 'player',
        playerText: 'Aku ajak K1 mendekat bareng pelan-pelan supaya saling jaga.',
      });
      setTokK1({ left: '48%', top: '48%' });
      setTokK2({ left: '55%', top: '56%' });
      next.push({
        id: `g1-${Date.now()}`,
        kind: 'gm',
        gmParts: {
          text: 'Kalian melangkah berdampingan. Di balik pilar terlihat seekor ',
          strong: 'Rubah Lentera',
          after: ' kecil yang kakinya terjepit batu! ',
          em: 'Apa yang kalian lakukan?',
        },
      });
    }

    setTokEnemyCalm(true);
    setSimMessages((prev) => [...prev, ...next]);
    setSimStage('scene2');
  };

  const handleScene2 = (choice: 'help' | 'snack') => {
    setMapLocName('AULA LENTERA');
    setTokK1({ left: '58%', top: '52%' });
    setTokK2({ left: '66%', top: '58%' });

    const next: SimMessage[] =
      choice === 'help'
        ? [
            {
              id: `p2-${Date.now()}`,
              kind: 'player',
              playerText: 'Aku dan K1 sama-sama mengangkat batu pelan-pelan untuk membebaskannya.',
            },
            {
              id: `g2-${Date.now()}`,
              kind: 'gm',
              gmParts: {
                text: 'Batu berhasil digeser! Rubah Lentera melompat gembira dan menuntun kalian masuk ke ',
                strong: 'Aula Lentera',
                after: ' yang berkilau emas.',
              },
            },
          ]
        : [
            {
              id: `p2-${Date.now()}`,
              kind: 'player',
              playerText: 'Aku kasih sedikit camilan dari tas sambil mengelus pelan supaya ia tenang.',
            },
            {
              id: `g2-${Date.now()}`,
              kind: 'gm',
              gmParts: {
                text: 'Rubah Lentera langsung percaya pada kalian! Begitu bebas, ia menuntun kalian menuju pintu rahasia ',
                strong: 'Aula Lentera',
                after: '.',
              },
            },
          ];

    setSimMessages((prev) => [...prev, ...next]);
    setSimStage('done');
    onComplete();
  };

  const currentStep = LOOP_STEPS[loopStep];
  const currentChallenge = CHALLENGES[activeChal];

  return (
    <div className="tut-shell">
      {/* Sticky Top Bar */}
      <header className="tut-top-bar">
        <button
          type="button"
          className="tut-back-btn"
          aria-label="Kembali ke Menu"
          onClick={() => onBack(false)}
        >
          <span aria-hidden="true" style={{ fontSize: 18, lineHeight: 1 }}>
            ‹
          </span>
          <span>Kembali ke Menu</span>
        </button>

        <div className="tut-top-center">
          <div className="font-deco gold-text tut-brand-title">CARA MAIN D&amp;D</div>
          <div className="font-cz tut-brand-sub">{TAB_META[activeTab]}</div>
        </div>

        <button
          type="button"
          className="tut-icon-circle-btn"
          aria-label="Buka Kamus Mini"
          title="Kamus Mini"
          onClick={() => setGlossaryOpen(true)}
        >
          ?
        </button>
      </header>

      {/* Main Content */}
      <main className="tut-main">
        {/* TAB 1: APA ITU */}
        {activeTab === 'dasar' && (
          <section className="tut-panel-view" aria-labelledby="tut-heading-dasar">
            <div className="tut-watermark" aria-hidden="true">
              I
            </div>
            <div className="tut-section-content">
              <div>
                <h2 id="tut-heading-dasar" className="font-deco gold-text tut-page-heading">
                  APA ITU D&amp;D?
                </h2>
                <p className="font-lore tut-page-lead">
                  Seperti masuk ke dalam cerita fantasi — tapi <em>kamu sendiri</em> yang jadi
                  tokohnya dan bebas menentukan aksinya.
                </p>
              </div>

              <div className="orn-divider">Cuma Ada 3 Bagian</div>
              <p className="tut-helper-note">Ketuk tiap kartu untuk lihat contohnya:</p>

              <div className="tut-card-stack">
                <button
                  type="button"
                  className={`tut-panel tut-panel-clickable ${selectedRole === 'gm' ? 'is-selected' : ''}`}
                  onClick={() => setSelectedRole('gm')}
                >
                  <div className="tut-role-row">
                    <div className="tut-role-badge" aria-hidden="true">
                      <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
                        <rect
                          x="10"
                          y="2"
                          width="11.3"
                          height="11.3"
                          transform="rotate(45 10 2)"
                          fill="#FFF3C9"
                        />
                      </svg>
                    </div>
                    <div>
                      <div className="tut-role-title">Game Master (GM)</div>
                      <div className="tut-role-desc">
                        Pencerita yang menjelaskan dunia &amp; situasi (di game kita: AI Gemini).
                      </div>
                    </div>
                  </div>
                  {selectedRole === 'gm' && (
                    <div className="tut-role-quote font-lore">
                      “Di depan kalian ada jembatan kayu tua di atas kabut.{' '}
                      <em style={{ color: 'var(--gold-light)' }}>Apa yang kalian lakukan?</em>”
                    </div>
                  )}
                </button>

                <button
                  type="button"
                  className={`tut-panel tut-panel-clickable ${selectedRole === 'player' ? 'is-selected' : ''}`}
                  onClick={() => setSelectedRole('player')}
                >
                  <div className="tut-role-row">
                    <div className="oct-frame" style={{ width: 44, height: 44 }} aria-hidden="true">
                      <div className="oct-inner">
                        <span className="font-cz" style={{ fontSize: 12, color: 'var(--gold-hi)' }}>
                          K2
                        </span>
                      </div>
                    </div>
                    <div>
                      <div className="tut-role-title">Kamu &amp; Pasangan</div>
                      <div className="tut-role-desc">
                        Dua tokoh utama. Bebas bicara, mengendap, menolong, atau bikin rencana
                        bareng!
                      </div>
                    </div>
                  </div>
                  {selectedRole === 'player' && (
                    <div className="tut-role-quote font-lore">
                      “Aku cek dulu kayunya kuat nggak, sambil pegangan tangan biar aman.”
                    </div>
                  )}
                </button>

                <button
                  type="button"
                  className={`tut-panel tut-panel-clickable ${selectedRole === 'dice' ? 'is-selected' : ''}`}
                  onClick={() => setSelectedRole('dice')}
                >
                  <div className="tut-role-row">
                    <div className="tut-role-badge" aria-hidden="true">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                        <polygon
                          points="12,2 21,7 21,17 12,22 3,17 3,7"
                          stroke="#E8CF8E"
                          strokeWidth="1.6"
                        />
                        <polygon
                          points="12,6 18,16 6,16"
                          stroke="#FFF3C9"
                          strokeWidth="1.2"
                        />
                      </svg>
                    </div>
                    <div>
                      <div className="tut-role-title">Dadu Keberuntungan</div>
                      <div className="tut-role-desc">
                        Dipakai cuma saat aksimu ada risikonya — supaya ceritanya penuh kejutan!
                      </div>
                    </div>
                  </div>
                  {selectedRole === 'dice' && (
                    <div className="tut-role-quote font-lore">
                      “Lempar dadu → keluar <strong>16</strong>! Kalian berhasil menyeberang dengan
                      mulus.”
                    </div>
                  )}
                </button>
              </div>

              <div className="orn-divider">Santai Aja, Karena...</div>

              <div className="tut-panel tut-card-stack" style={{ gap: 12 }}>
                <div className="tut-reassure-row">
                  <span className="dia" style={{ marginTop: 6 }} />
                  <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5 }}>
                    <strong style={{ color: 'var(--gold-light)' }}>Tidak perlu hafal aturan.</strong>{' '}
                    GM yang bantu memandu tiap langkah.
                  </p>
                </div>
                <div className="tut-reassure-row">
                  <span className="dia" style={{ marginTop: 6 }} />
                  <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5 }}>
                    <strong style={{ color: 'var(--gold-light)' }}>Tidak ada pilihan salah.</strong>{' '}
                    Mau nekat, hati-hati, atau kocak — semua boleh!
                  </p>
                </div>
                <div className="tut-reassure-row">
                  <span className="dia" style={{ marginTop: 6 }} />
                  <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5 }}>
                    <strong style={{ color: 'var(--gold-light)' }}>Bukan cari menang-kalah.</strong>{' '}
                    Tujuannya seru-seruan bikin cerita berdua.
                  </p>
                </div>
              </div>

              <div className="tut-btn-glow">
                <button
                  type="button"
                  className="btn-gold"
                  style={{ width: '100%', minHeight: 50 }}
                  onClick={() => switchTab('alur')}
                >
                  LIHAT ALUR MAIN →
                </button>
              </div>
            </div>
          </section>
        )}

        {/* TAB 2: ALUR MAIN */}
        {activeTab === 'alur' && (
          <section className="tut-panel-view" aria-labelledby="tut-heading-alur">
            <div className="tut-watermark" aria-hidden="true">
              II
            </div>
            <div className="tut-section-content">
              <div>
                <h2 id="tut-heading-alur" className="font-deco gold-text tut-page-heading">
                  ALUR 3 LANGKAH
                </h2>
                <p className="font-lore tut-page-lead">
                  Sepanjang permainan, polanya cuma <em>3 langkah sederhana</em> yang berulang terus.
                </p>
              </div>

              <div className="tut-loop-tabs" role="tablist" aria-label="3 langkah bermain">
                {[
                  { num: '1', label: 'GM Cerita' },
                  { num: '2', label: 'Kamu Jawab' },
                  { num: '3', label: 'Hasilnya!' },
                ].map((s, idx) => (
                  <button
                    key={s.num}
                    type="button"
                    role="tab"
                    aria-selected={loopStep === idx}
                    className={`tut-loop-step-btn ${loopStep === idx ? 'active' : ''}`}
                    onClick={() => setLoopStep(idx)}
                  >
                    <span className="tut-step-num">{s.num}</span>
                    <span>{s.label}</span>
                  </button>
                ))}
              </div>

              <div className="tut-panel">
                <div className="tut-role-title">{currentStep.title}</div>
                <p className="font-lore tut-page-lead" style={{ fontSize: 17, marginTop: 6 }}>
                  {currentStep.descBefore}
                  {currentStep.descEm && <em>{currentStep.descEm}</em>}
                  {currentStep.descAfter}
                </p>

                <div className="tut-preview-box">
                  {loopStep === 0 && (
                    <>
                      <div className="tut-msg-sender">Game Master</div>
                      <div className="font-lore tut-msg-gm-text" style={{ fontSize: 16 }}>
                        Dari balik pilar terdengar geraman pelan.{' '}
                        <em>Apa yang kalian lakukan?</em>
                      </div>
                    </>
                  )}
                  {loopStep === 1 && (
                    <>
                      <div className="tut-msg-sender" style={{ textAlign: 'right' }}>
                        Kamu (K2)
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <span className="tut-msg-bubble" style={{ fontSize: 13 }}>
                          Aku menyalakan cahaya dan mengintip pelan.
                        </span>
                      </div>
                    </>
                  )}
                  {loopStep === 2 && (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 10,
                      }}
                    >
                      <span className="font-deco tut-msg-roll-num">17</span>
                      <span style={{ color: 'var(--success)', fontSize: 13, fontWeight: 600 }}>
                        Berhasil!
                      </span>
                      <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        → Cerita berlanjut
                      </span>
                    </div>
                  )}
                </div>

                <div className="quest-track" style={{ marginTop: 12 }}>
                  <div className="quest-fill" style={{ width: `${currentStep.pct}%` }} />
                </div>
              </div>

              <div className="orn-divider">Kapan Perlu Lempar Dadu?</div>
              <p className="tut-helper-note">Ketuk tiap aksi di bawah untuk cek jawabannya:</p>

              <div className="tut-card-stack">
                {QUIZ_ITEMS.map((q) => {
                  const isRevealed = revealedQuiz[q.key];
                  const revealClass = isRevealed
                    ? q.type === 'free'
                      ? 'revealed-free'
                      : 'revealed-dice'
                    : '';
                  return (
                    <button
                      key={q.key}
                      type="button"
                      className={`tut-quiz-btn ${revealClass}`}
                      onClick={() =>
                        setRevealedQuiz((prev) => ({ ...prev, [q.key]: true }))
                      }
                    >
                      <div className="tut-quiz-head">
                        <span>{q.prompt}</span>
                        <span className="tut-quiz-badge">
                          {!isRevealed
                            ? 'CEK'
                            : q.type === 'free'
                            ? 'TANPA DADU'
                            : 'PAKAI DADU'}
                        </span>
                      </div>
                      {isRevealed && (
                        <div className="tut-quiz-answer">
                          <strong
                            style={{
                              color: q.type === 'free' ? 'var(--success)' : 'var(--gold-hi)',
                            }}
                          >
                            {q.strongText}
                          </strong>
                          {q.restText}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="tut-btn-glow">
                <button
                  type="button"
                  className="btn-gold"
                  style={{ width: '100%', minHeight: 50 }}
                  onClick={() => switchTab('dadu')}
                >
                  COBA LEMPAR DADU →
                </button>
              </div>
            </div>
          </section>
        )}

        {/* TAB 3: DADU */}
        {activeTab === 'dadu' && (
          <section className="tut-panel-view" aria-labelledby="tut-heading-dadu">
            <div className="tut-watermark" aria-hidden="true">
              III
            </div>
            <div className="tut-section-content">
              <div>
                <h2 id="tut-heading-dadu" className="font-deco gold-text tut-page-heading">
                  CARA KERJA DADU
                </h2>
                <p className="font-lore tut-page-lead">
                  Aturannya cuma satu: <em>angka tinggi = berhasil</em>, angka kecil = gagal (tapi
                  cerita tetap jalan!).
                </p>
              </div>

              <div className="tut-challenge-grid" role="tablist" aria-label="Pilih contoh situasi">
                {CHALLENGES.map((ch, idx) => (
                  <button
                    key={ch.title}
                    type="button"
                    role="tab"
                    aria-selected={activeChal === idx}
                    className={`tut-challenge-btn ${activeChal === idx ? 'active' : ''}`}
                    onClick={() => selectChallenge(idx)}
                  >
                    <strong>{ch.shortLabel}</strong>
                    <span>Butuh {ch.target}+</span>
                  </button>
                ))}
              </div>

              <div className="tut-dice-stage">
                <div className="font-cz tut-dice-kicker">
                  GM MINTA KAMU LEMPAR · BUTUH {currentChallenge.target}+
                </div>
                <div className="font-deco gold-text tut-dice-action-title">
                  {currentChallenge.title}
                </div>

                <div className="tut-dice-ring-wrap">
                  <svg
                    className="tut-dice-ring-svg"
                    viewBox="0 0 220 220"
                    fill="none"
                    aria-hidden="true"
                  >
                    <circle
                      cx="110"
                      cy="110"
                      r="102"
                      stroke="#C9A45C"
                      strokeWidth="0.9"
                      opacity="0.55"
                    />
                    <circle
                      cx="110"
                      cy="110"
                      r="93"
                      stroke="#E8CF8E"
                      strokeWidth="2"
                      strokeDasharray="1.5 5.5"
                      opacity="0.7"
                    />
                  </svg>
                  <div
                    className={`tut-dice-halo ${haloState === 'crit' ? 'crit' : haloState === 'fail' ? 'fail' : ''}`}
                  />

                  <button
                    key={rollAnimKey}
                    type="button"
                    className={`tut-d20-btn ${rollAnimKey > 0 ? 'rolling' : ''}`}
                    aria-label="Lempar dadu 20 sisi"
                    onClick={handleRollDice}
                  >
                    <svg
                      width="136"
                      height="136"
                      viewBox="0 0 140 140"
                      fill="none"
                      aria-hidden="true"
                    >
                      <polygon
                        points="70,8 124,39 124,101 70,132 16,101 16,39"
                        fill="rgba(20,16,12,0.88)"
                        stroke="url(#tutD20Stroke)"
                        strokeWidth="2.6"
                      />
                      <polygon
                        points="70,22 108,88 32,88"
                        fill="rgba(28,22,16,0.75)"
                        stroke="url(#tutD20Stroke)"
                        strokeWidth="1.7"
                      />
                      <line x1="70" y1="8" x2="70" y2="22" stroke="#E8CF8E" strokeWidth="1.5" />
                      <line
                        x1="124"
                        y1="39"
                        x2="70"
                        y2="22"
                        stroke="#C9A45C"
                        strokeWidth="1.2"
                        opacity="0.85"
                      />
                      <line
                        x1="16"
                        y1="39"
                        x2="70"
                        y2="22"
                        stroke="#C9A45C"
                        strokeWidth="1.2"
                        opacity="0.85"
                      />
                      <line
                        x1="124"
                        y1="39"
                        x2="108"
                        y2="88"
                        stroke="#C9A45C"
                        strokeWidth="1.2"
                        opacity="0.85"
                      />
                      <line
                        x1="16"
                        y1="39"
                        x2="32"
                        y2="88"
                        stroke="#C9A45C"
                        strokeWidth="1.2"
                        opacity="0.85"
                      />
                      <line
                        x1="124"
                        y1="101"
                        x2="108"
                        y2="88"
                        stroke="#C9A45C"
                        strokeWidth="1.2"
                        opacity="0.85"
                      />
                      <line
                        x1="16"
                        y1="101"
                        x2="32"
                        y2="88"
                        stroke="#C9A45C"
                        strokeWidth="1.2"
                        opacity="0.85"
                      />
                      <line x1="70" y1="132" x2="108" y2="88" stroke="#C9A45C" strokeWidth="1.3" />
                      <line x1="70" y1="132" x2="32" y2="88" stroke="#C9A45C" strokeWidth="1.3" />
                      <defs>
                        <linearGradient
                          id="tutD20Stroke"
                          x1="70"
                          y1="8"
                          x2="70"
                          y2="132"
                          gradientUnits="userSpaceOnUse"
                        >
                          <stop stopColor="#FFF3C9" />
                          <stop offset="0.5" stopColor="#E8CF8E" />
                          <stop offset="1" stopColor="#9A7431" />
                        </linearGradient>
                      </defs>
                    </svg>
                    <span className="font-deco tut-d20-value">{d20Display}</span>
                  </button>
                </div>

                <div className="tut-btn-glow">
                  <button
                    type="button"
                    className="btn-gold"
                    style={{ width: '100%', minHeight: 50 }}
                    disabled={isRolling}
                    onClick={handleRollDice}
                  >
                    LEMPAR
                  </button>
                </div>
              </div>

              <div className="tut-dice-result-card" aria-live="polite">
                <div
                  className={`font-cz tut-dice-verdict ${
                    verdict.tone === 'crit'
                      ? 'verdict-crit'
                      : verdict.tone === 'success'
                      ? 'verdict-success'
                      : verdict.tone === 'fail'
                      ? 'verdict-fail'
                      : ''
                  }`}
                  style={verdict.tone === 'idle' ? { color: 'var(--gold-light)', fontSize: 13 } : undefined}
                >
                  {verdict.text}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{verdict.story}</div>
              </div>

              <div className="orn-divider">2 Angka Spesial</div>
              <div className="tut-nat-grid">
                <div className="tut-nat-card nat20">
                  <div className="font-deco gold-text tut-nat-num">20</div>
                  <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--text)', lineHeight: 1.45 }}>
                    <strong>Hoki Maksimal!</strong> Aksimu berhasil luar biasa keren.
                  </p>
                </div>
                <div className="tut-nat-card nat1">
                  <div className="font-deco tut-nat-num" style={{ color: 'var(--hp-hi)' }}>
                    1
                  </div>
                  <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--text)', lineHeight: 1.45 }}>
                    <strong>Gagal Kocak!</strong> Biasanya bikin momen paling lucu.
                  </p>
                </div>
              </div>

              <div className="tut-btn-glow">
                <button
                  type="button"
                  className="btn-gold"
                  style={{ width: '100%', minHeight: 50 }}
                  onClick={() => switchTab('coba')}
                >
                  COBA MAIN 1 MENIT →
                </button>
              </div>
            </div>
          </section>
        )}

        {/* TAB 4: COBA MAIN */}
        {activeTab === 'coba' && (
          <section className="tut-panel-view" aria-labelledby="tut-heading-coba">
            <div className="tut-watermark" aria-hidden="true">
              IV
            </div>
            <div className="tut-section-content">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'flex-end',
                  justifyContent: 'space-between',
                  gap: 8,
                }}
              >
                <div>
                  <h2 id="tut-heading-coba" className="font-deco gold-text tut-page-heading">
                    COBA MAIN
                  </h2>
                  <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>
                    Latihan singkat persis seperti di Room Game nanti.
                  </p>
                </div>
                <button type="button" className="tut-mini-chip-btn" onClick={resetSimulation}>
                  ULANGI
                </button>
              </div>

              {/* Mini Map */}
              <div className="tut-mini-map" aria-label="Peta mini Reruntuhan">
                <div className="tut-map-loc-label">
                  <span className="tut-map-diamond" />
                  <span>{mapLocName}</span>
                </div>
                <div
                  className="tut-map-token"
                  style={{ left: tokK1.left, top: tokK1.top }}
                  title="Pasanganmu (K1)"
                >
                  K1
                </div>
                <div
                  className="tut-map-token"
                  style={{ left: tokK2.left, top: tokK2.top }}
                  title="Kamu (K2)"
                >
                  K2
                </div>
                <div
                  className={`tut-map-token ${tokEnemyCalm ? 'calm' : 'enemy'}`}
                  style={{ left: '73%', top: '42%' }}
                  title={tokEnemyCalm ? 'Rubah Lentera' : 'Sesuatu di balik pilar'}
                >
                  {tokEnemyCalm ? '✦' : '!'}
                </div>
                <span className="tut-map-tag">MAP</span>
              </div>

              {/* Chat Feed */}
              <div className="tut-chat-feed" aria-live="polite">
                {simMessages.map((m) => {
                  if (m.kind === 'gm' && m.gmParts) {
                    return (
                      <div key={m.id} className="tut-msg-gm">
                        <div className="tut-gm-avatar" aria-hidden="true">
                          <svg width="14" height="14" viewBox="0 0 20 20" fill="none">
                            <rect
                              x="10"
                              y="2"
                              width="11.3"
                              height="11.3"
                              transform="rotate(45 10 2)"
                              fill="#FFF3C9"
                            />
                          </svg>
                        </div>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div className="tut-msg-sender">Game Master</div>
                          <div className="font-lore tut-msg-gm-text">
                            {m.gmParts.text}
                            {m.gmParts.strong && <strong>{m.gmParts.strong}</strong>}
                            {m.gmParts.after}
                            {m.gmParts.em && <em>{m.gmParts.em}</em>}
                          </div>
                        </div>
                      </div>
                    );
                  }
                  if (m.kind === 'player') {
                    return (
                      <div key={m.id} className="tut-msg-player">
                        <div className="tut-msg-player-body">
                          <div className="tut-msg-sender" style={{ textAlign: 'right' }}>
                            Kamu (K2)
                          </div>
                          <div className="tut-msg-bubble">{m.playerText}</div>
                        </div>
                        <div
                          className="oct-frame"
                          style={{ width: 34, height: 34, marginTop: 16 }}
                          aria-hidden="true"
                        >
                          <div className="oct-inner">
                            <span className="font-cz" style={{ fontSize: 10, color: 'var(--gold-hi)' }}>
                              K2
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  }
                  return (
                    <div key={m.id} className="tut-msg-roll-pill">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                        <polygon
                          points="12,2 21,7 21,17 12,22 3,17 3,7"
                          stroke="#E8CF8E"
                          strokeWidth="1.8"
                        />
                        <polygon
                          points="12,6 17,15 7,15"
                          stroke="#FFF3C9"
                          strokeWidth="1.2"
                        />
                      </svg>
                      <span className="font-deco tut-msg-roll-num">{m.rollNum}</span>
                      <span
                        style={{
                          fontSize: 13,
                          color: m.rollOk ? 'var(--success)' : 'var(--hp-hi)',
                          fontWeight: 500,
                        }}
                      >
                        {m.rollLabel}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Choices or Victory Card */}
              {simStage === 'scene1' && (
                <div className="tut-choice-list">
                  <button
                    type="button"
                    className="tut-choice-btn"
                    onClick={() => handleScene1('sneak')}
                  >
                    <span>Mengendap pelan ke balik pilar untuk mengintip.</span>
                    <span className="tut-choice-tag">Pakai Dadu</span>
                  </button>
                  <button
                    type="button"
                    className="tut-choice-btn"
                    onClick={() => handleScene1('greet')}
                  >
                    <span>Nyalakan cahaya &amp; menyapa lembut: “Halo, ada siapa?”</span>
                    <span className="tut-choice-tag">Pakai Dadu</span>
                  </button>
                  <button
                    type="button"
                    className="tut-choice-btn"
                    onClick={() => handleScene1('team')}
                  >
                    <span>Minta pasanganmu (K1) mendekat bareng pelan-pelan.</span>
                    <span className="tut-choice-tag free">Langsung</span>
                  </button>
                </div>
              )}

              {simStage === 'scene2' && (
                <div className="tut-choice-list">
                  <button
                    type="button"
                    className="tut-choice-btn"
                    onClick={() => handleScene2('help')}
                  >
                    <span>Kerja sama bareng K1 untuk mengangkat batunya.</span>
                    <span className="tut-choice-tag free">Langsung</span>
                  </button>
                  <button
                    type="button"
                    className="tut-choice-btn"
                    onClick={() => handleScene2('snack')}
                  >
                    <span>Beri camilan dari tas supaya rubahnya tenang dulu.</span>
                    <span className="tut-choice-tag free">Langsung</span>
                  </button>
                </div>
              )}

              {simStage === 'done' && (
                <div className="tut-victory-card">
                  <div
                    className="font-cz"
                    style={{
                      fontSize: 11,
                      letterSpacing: '0.22em',
                      color: 'var(--success)',
                    }}
                  >
                    LATIHAN SELESAI
                  </div>
                  <h3 className="font-deco gold-text" style={{ fontSize: 20, margin: '4px 0 0' }}>
                    KAMU SIAP MAIN!
                  </h3>
                  <p
                    className="font-lore"
                    style={{ fontSize: 17, margin: '8px 0 14px', color: 'var(--text)', lineHeight: 1.45 }}
                  >
                    Nanti di room asli, kamu tinggal <em>ketik bebas seperti chat biasa</em> — GM
                    yang bantu atur sisanya.
                  </p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div className="tut-btn-glow">
                      <button
                        type="button"
                        className="btn-gold"
                        style={{ width: '100%', minHeight: 50 }}
                        onClick={() => switchTab('fitur')}
                      >
                        LANJUT: TUR FITUR WEBSITE →
                      </button>
                    </div>
                    <div>
                      <button
                        type="button"
                        className="btn-outline"
                        style={{ width: '100%', minHeight: 46 }}
                        onClick={onOpenCharacters}
                      >
                        <span>PENGENALAN KELAS &amp; SPESIES →</span>
                      </button>
                    </div>
                    <button
                      type="button"
                      className="btn-outline"
                      style={{ width: '100%', minHeight: 46 }}
                      onClick={() => onBack(true)}
                    >
                      <span>KEMBALI KE MENU</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    className="tut-text-link-btn"
                    style={{ marginTop: 8 }}
                    onClick={resetSimulation}
                  >
                    Coba Pilihan Lain
                  </button>
                </div>
              )}
            </div>
          </section>
        )}
        {/* TAB 5: TUR FITUR WEBSITE */}
        {activeTab === 'fitur' && (
          <section className="tut-panel-view" aria-labelledby="tut-heading-fitur">
            <div className="tut-watermark" aria-hidden="true">
              V
            </div>
            <div className="tut-section-content">
              <div>
                <h2 id="tut-heading-fitur" className="font-deco gold-text tut-page-heading">
                  TUR FITUR WEBSITE
                </h2>
                <p className="font-lore tut-page-lead">
                  Semua alat di dalam room, satu per satu. Coba contoh kecil di tiap langkah.
                </p>
              </div>
              <FeatureTour onDone={() => onBack(true)} />
            </div>
          </section>
        )}
      </main>

      {/* Bottom Tab Navigation */}
      <nav className="tut-bottom-nav" aria-label="Navigasi Tutorial">
        <button
          type="button"
          className={`tut-nav-item ${activeTab === 'dasar' ? 'active' : ''}`}
          onClick={() => switchTab('dasar')}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            aria-hidden="true"
          >
            <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
            <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
          </svg>
          <span>Apa Itu</span>
        </button>

        <button
          type="button"
          className={`tut-nav-item ${activeTab === 'alur' ? 'active' : ''}`}
          onClick={() => switchTab('alur')}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            aria-hidden="true"
          >
            <circle cx="6" cy="6" r="3" />
            <circle cx="18" cy="12" r="3" />
            <circle cx="6" cy="18" r="3" />
            <path d="M8.7 7.3L15.3 10.7M15.3 13.3L8.7 16.7" />
          </svg>
          <span>Alur</span>
        </button>

        <button
          type="button"
          className={`tut-nav-item ${activeTab === 'dadu' ? 'active' : ''}`}
          onClick={() => switchTab('dadu')}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            aria-hidden="true"
          >
            <polygon points="12,2 21,7 21,17 12,22 3,17 3,7" />
            <polygon points="12,6.5 17.5,15.5 6.5,15.5" />
          </svg>
          <span>Dadu</span>
        </button>

        <button
          type="button"
          className={`tut-nav-item ${activeTab === 'coba' ? 'active' : ''}`}
          onClick={() => switchTab('coba')}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            aria-hidden="true"
          >
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          </svg>
          <span>Coba</span>
        </button>

        <button
          type="button"
          className={`tut-nav-item ${activeTab === 'fitur' ? 'active' : ''}`}
          onClick={() => switchTab('fitur')}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <rect x="3" y="4" width="18" height="14" rx="2" />
            <path d="M8 21h8M12 18v3M7 9h6M7 13h10" />
          </svg>
          <span>Fitur</span>
        </button>
      </nav>

      {/* Kamus Mini Bottom Sheet */}
      {glossaryOpen && (
        <div
          className="tut-sheet-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tut-glossary-title"
          onClick={() => setGlossaryOpen(false)}
        >
          <div className="tut-sheet-panel" onClick={(e) => e.stopPropagation()}>
            <div className="tut-sheet-handle" />
            <button
              type="button"
              className="tut-sheet-close"
              aria-label="Tutup"
              onClick={() => setGlossaryOpen(false)}
            >
              ×
            </button>

            <div
              className="font-cz"
              style={{
                textAlign: 'center',
                fontSize: 11,
                letterSpacing: '0.22em',
                color: 'var(--text-muted)',
                textTransform: 'uppercase',
              }}
            >
              CONTEKAN SINGKAT
            </div>
            <h3
              id="tut-glossary-title"
              className="font-deco gold-text"
              style={{ textAlign: 'center', fontSize: 21, margin: '4px 0 14px' }}
            >
              4 ISTILAH DASAR
            </h3>

            <div className="tut-glossary-item">
              <div className="tut-glossary-term">GM (Game Master)</div>
              <div className="tut-glossary-def">
                Pencerita yang mengatur dunia dan merespons setiap aksimu. Di game kita nanti:
                Gemini AI.
              </div>
            </div>
            <div className="tut-glossary-item">
              <div className="tut-glossary-term">d20 (Dadu 20 Sisi)</div>
              <div className="tut-glossary-def">
                Dadu utama untuk menentukan apakah aksi yang berisiko berhasil atau gagal.
              </div>
            </div>
            <div className="tut-glossary-item">
              <div className="tut-glossary-term">Berhasil / Gagal</div>
              <div className="tut-glossary-def">
                Angka dadu tinggi = aksimu sukses. Angka kecil = meleset, tapi cerita tetap
                berlanjut dengan kejadian baru!
              </div>
            </div>
            <div className="tut-glossary-item">
              <div className="tut-glossary-term">Angka 20 &amp; Angka 1</div>
              <div className="tut-glossary-def">
                Keluar 20 = berhasil epik! Keluar 1 = gagal kocak yang biasanya bikin ketawa
                bareng.
              </div>
            </div>

            <div style={{ marginTop: 14 }}>
              <button
                type="button"
                className="btn-outline"
                style={{ width: '100%' }}
                onClick={() => setGlossaryOpen(false)}
              >
                <span>TUTUP</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
