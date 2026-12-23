import { useState } from 'react';
import { useBackHandler } from '../utils/backNavigation';
import { CornerFiligree } from './Ornaments';

/** Penjelasan aturan pertarungan bergiliran, dibuka dari tombol "?" saat bertarung. */

const TABS = {
  giliran: {
    label: 'Giliran',
    items: [
      ['Inisiatif', 'Di awal pertarungan semua melempar d20 + Lincah. Angka tertinggi bergerak lebih dulu. Urutannya tampil di bar Urutan Giliran.'],
      ['Satu giliran', 'Di giliranmu ada 1 Aksi, 1 Aksi Bonus, jatah Gerak (kotak), dan 1 Reaksi. Urutannya bebas: boleh jalan, menyerang, lalu jalan lagi.'],
      ['Akhiri giliran', 'Menyerang tidak otomatis mengakhiri giliran. Tekan Akhiri Giliran bila sudah selesai.'],
      ['Reaksi', 'Dipakai di luar giliranmu, misalnya serangan kesempatan saat musuh kabur dari sampingmu. Jatahnya kembali di awal giliranmu.'],
      ['Ronde', 'Setelah semua dapat giliran, ronde berikutnya dimulai.'],
    ],
  },
  serang: {
    label: 'Serang',
    items: [
      ['Lempar serangan', 'd20 + bonus serangan dari lembar karakter. Kena bila hasilnya sama atau lebih dari AC musuh.'],
      ['Angka 20 & 1', 'Angka 20 di d20 selalu kena dan dadu damage-nya dilempar dua kali (kritis). Angka 1 selalu meleset. Ini hanya berlaku untuk serangan.'],
      ['Advantage', 'Lempar 2d20 ambil yang tertinggi (misal musuh lengah, rekan membantu). Disadvantage: ambil yang terendah.'],
      ['Jarak', 'Senjata jarak dekat butuh musuh di kotak sebelah. Panah dan mantra punya jangkauan; terlalu jauh berarti Disadvantage atau tidak bisa.'],
      ['Jenis damage', 'Musuh bisa tahan (damage setengah), lemah (dobel), atau kebal pada jenis tertentu. Cek di tombol Detail monster.'],
    ],
  },
  papan: {
    label: 'Papan',
    items: [
      ['Kotak', '1 kotak = 5 kaki. Ketuk kotak di peta untuk bergerak sesuai jatah gerakmu.'],
      ['Medan sulit', 'Puing, tangga, akar, semak: tiap kotak memakai 2 jatah gerak. Semak lebat juga bisa dipakai bersembunyi.'],
      ['Perlindungan', 'Benda rendah (meja, lapak, peti) memberi perlindungan separuh: musuh lebih sulit mengenaimu. Dinding menghalangi pandangan.'],
      ['Air & lahar', 'Tidak bisa dilewati, tapi tidak menghalangi pandangan.'],
      ['Serangan kesempatan', 'Keluar dari kotak sebelah musuh memberinya kesempatan menyerang. Peringatannya muncul sebelum kamu bergerak.'],
    ],
  },
  lain: {
    label: 'Lainnya',
    items: [
      ['Skill & ramuan', 'Skill terbatas punya jatah per istirahat. Sebagian ramuan bisa diminum sebagai aksi bonus.'],
      ['Bujuk musuh', 'Bandit atau binatang bisa dibujuk dengan uji Pesona. PENJAGA (bos, golem, harimau suci) tidak bisa dibujuk.'],
      ['Pingsan', 'HP 0 membuat pahlawan pingsan dan melempar dadu maut tiap gilirannya. Rekan bisa menolong. Gagal 3 kali hanya membuatmu keluar sampai pertarungan selesai, tidak ada mati permanen.'],
      ['Monster', 'HP monster tidak ditampilkan, hanya kondisinya (Segar, Lecet, Terluka, Sekarat). Ketuk monster untuk melihat skill-nya.'],
      ['GM saat tarung', 'Sistem yang menghitung dadu, damage, dan HP. GM hanya bercerita. Chat otomatis jadi mode Ngobrol selama tarung.'],
    ],
  },
} as const;

type TabKey = keyof typeof TABS;

export function CombatHelpButton() {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<TabKey>('giliran');
  useBackHandler(open, () => setOpen(false), 50);
  return (
    <>
      <button type="button" className="combat-help-btn" aria-label="Cara bertarung" title="Cara bertarung" onClick={() => setOpen(true)}>
        ?
      </button>
      {open && (
        <div className="modal-backdrop" onClick={() => setOpen(false)}>
          <div className="glass-panel combat-help" onClick={(e) => e.stopPropagation()}>
            <CornerFiligree />
            <div className="font-cz level-kicker">PANDUAN PERTARUNGAN</div>
            <h2 className="font-deco gold-text level-title">Cara Bertarung</h2>
            <div className="combat-help-tabs">
              {(Object.keys(TABS) as TabKey[]).map((k) => (
                <button key={k} type="button" className={tab === k ? 'is-on' : ''} onClick={() => setTab(k)}>
                  {TABS[k].label.toUpperCase()}
                </button>
              ))}
            </div>
            <ul>
              {TABS[tab].items.map(([t, d]) => (
                <li key={t}>
                  <strong>{t}:</strong> {d}
                </li>
              ))}
            </ul>
            <button type="button" className="btn-gold" onClick={() => setOpen(false)}>
              Mengerti
            </button>
          </div>
        </div>
      )}
    </>
  );
}
