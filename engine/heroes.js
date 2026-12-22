import { signed, statMod } from './notation.js';
import { skillById } from './rules.js';

// 12 kelas dan 9 spesies level 1 menurut SRD 5.2, disederhanakan untuk dua pemain pemula.
// Aturan mainnya (jangkauan, biaya, jenis damage) ada di engine/skills.js dengan id yang sama.

/** m = modifier stat setelah bonus. Mengembalikan daftar skill siap simpan. */
const plus = (dice, mod) => (mod === 0 ? dice : `${dice}${signed(mod)}`);
const sk = (id, name, category, icon, accent, damage, range, info, description, uses = -1) => ({
  id, name, category, icon, accent, damage, range, info, description, uses, usesMax: uses,
});

const longsword = (m) => sk('longsword-sap', 'Tebasan Pedang Panjang', 'SERANGAN · PEDANG PANJANG', '⚔', 'gold', plus('1d8', m.str), 'Dekat (1 kotak)', 'Musuh yang kena jadi goyah', 'Ayunkan pedang panjang ke musuh di kotak sebelah. Bila kena, serangan musuh berikutnya Disadvantage.');
const javelin = (m) => sk('javelin-slow', 'Lemparan Lembing', 'SERANGAN · LEMBING', '➶', 'gold', plus('1d6', m.str), '30/120 ft', '6 kotak, maksimal 24', 'Lemparkan lembing. Bila kena, gerak musuh berkurang 2 kotak sampai awal giliranmu berikutnya.', 6);
const shortsword = (m) => sk('shortsword-vex', 'Tusukan Pedang Pendek', 'SERANGAN · PEDANG PENDEK', '⚔', 'crimson', plus('1d6', m.fin), 'Dekat (1 kotak)', 'Serangan berikutnya Advantage', 'Tusukan cepat. Bila kena, serangan berikutnya ke musuh yang sama Advantage.');
const dagger = (m) => sk('belati', 'Belati', 'SERANGAN · BELATI', '†', 'gold', plus('1d4', m.fin), '20/60 ft', 'Dekat, atau lempar 4 kotak', 'Tusuk dari dekat atau lemparkan.');
const heal = (id, name, dice, mod, range, info, desc, uses) => sk(id, name, 'SIHIR PEMULIHAN', '✚', 'gold', `+${plus(dice, mod)}`, range, info, desc, uses);

export const CLASSES = [
  {
    id: 'Barbarian', art: 'barbarian', sub: 'PETARUNG AMARAH', sym: '⚒', diff: 1, hitDie: 12,
    desc: 'Tameng hidup dengan nyawa paling tebal. Amarahnya membuat pukulan musuh terasa ringan.',
    stats: { str: 15, dex: 13, con: 14, int: 8, wis: 12, cha: 10 }, boost: ['str', 'con'], saves: ['str', 'con'],
    picks: 2, suggest: ['atletik', 'persepsi', 'intimidasi', 'bertahan-hidup'],
    ac: (m) => 10 + m.dex + m.con, armor: 'Tanpa zirah (Lincah + Tahan)',
    gear: [['Kapak Besar', 'sword', 'SENJATA DEKAT'], ['Kapak Lempar (×4)', 'sword', 'SENJATA LEMPAR']],
    skills: (m) => [
      sk('kapak-besar', 'Kapak Besar', 'SERANGAN · KAPAK', '⚒', 'crimson', plus('1d12', m.str), 'Dekat (1 kotak)', 'Menyambar musuh kedua', 'Ayunan besar. Bila kena, musuh lain di dekat target boleh ikut diserang sekali tanpa bonus damage.'),
      sk('kapak-lempar', 'Kapak Lempar', 'SERANGAN · KAPAK', '➶', 'gold', plus('1d6', m.str), '20/60 ft', 'Dekat, atau lempar 4 kotak', 'Bila kena, serangan berikutnya ke musuh yang sama Advantage.'),
      sk('amarah', 'Amarah', 'KEKUATAN BARBARIAN', '✹', 'crimson', '+2 damage', 'Diri', 'Aksi bonus · tahan tebas, tusuk, tumpul', 'Aktif sampai pertarungan selesai: damage tebas, tusuk, dan tumpul ke arahmu jadi setengah, dan serangan Kuat jarak dekat +2 damage.', 2),
    ],
  },
  {
    id: 'Bard', art: 'bard', sub: 'PENYAIR', sym: '♪', diff: 3, hitDie: 8,
    desc: 'Pemusik pemberani. Menyembuhkan, mengejek musuh, dan menyemangati pasangan.',
    stats: { str: 8, dex: 14, con: 13, int: 10, wis: 12, cha: 15 }, boost: ['cha', 'dex'], saves: ['dex', 'cha'],
    picks: 3, suggest: ['pertunjukan', 'persuasi', 'membaca-niat', 'penanganan-hewan', 'persepsi'],
    ac: (m) => 11 + m.dex, armor: 'Zirah kulit',
    gear: [['Belati (×2)', 'sword', 'SENJATA RINGAN'], ['Kecapi Kayu', 'relic', 'ALAT MUSIK']],
    skills: (m) => [
      dagger(m),
      sk('ejekan-tajam', 'Ejekan Tajam', 'SIHIR · BIJAK', '♪', 'purple', '1d6', '60 ft', 'Musuh uji Bijak · goyah', 'Kata-kata yang melukai batin. Bila gagal menahan, musuh terluka dan serangan berikutnya Disadvantage.'),
      sk('bisikan-sumbang', 'Bisikan Sumbang', 'SIHIR LEVEL 1', '≋', 'purple', '3d6', '60 ft', 'Musuh uji Bijak · setengah bila berhasil', 'Melodi sumbang yang hanya terdengar oleh satu musuh.', 2),
      heal('kata-penyembuh', 'Kata Penyembuh', '2d4', m.cha, '60 ft', 'Aksi bonus · dari jauh', 'Satu kata lembut memulihkan HP rekan sejauh 12 kotak.', 2),
      sk('inspirasi-bard', 'Inspirasi Bard', 'DUKUNGAN', '★', 'gold', '+1d6', '60 ft', 'Aksi bonus · semangati pasangan', 'Lemparan D20 pasanganmu berikutnya yang nyaris gagal otomatis ditambah 1d6.', Math.max(1, m.cha)),
    ],
  },
  {
    id: 'Cleric', art: 'cleric', sub: 'PENDETA', sym: '✚', diff: 2, hitDie: 8,
    desc: 'Penyembuh party. Doanya menutup luka dan cahayanya membakar bayangan.',
    stats: { str: 13, dex: 12, con: 14, int: 8, wis: 15, cha: 10 }, boost: ['wis', 'con'], saves: ['wis', 'cha'],
    picks: 2, suggest: ['agama', 'pengobatan', 'membaca-niat', 'persuasi'],
    ac: (m) => 13 + Math.min(2, m.dex) + 2, armor: 'Baju rantai dan perisai',
    gear: [['Gada', 'staff', 'SENJATA DEKAT'], ['Baju Rantai', 'shield', 'ZIRAH SEDANG'], ['Perisai Suci', 'shield', 'PERISAI']],
    skills: (m) => [
      sk('gada', 'Gada', 'SERANGAN · GADA', '⚒', 'gold', plus('1d6', m.str), 'Dekat (1 kotak)', 'Damage tumpul', 'Hantaman gada ke musuh di sebelah.'),
      sk('api-suci', 'Api Suci', 'SIHIR · LINCAH', '✹', 'gold', '1d8', '60 ft', 'Musuh uji Lincah · abaikan perlindungan', 'Cahaya turun dari langit. Berlindung tidak menolong musuhmu.'),
      sk('petir-penuntun', 'Cahaya Penuntun', 'SIHIR LEVEL 1', '☼', 'gold', '4d6', '120 ft', 'Serangan berikutnya Advantage', 'Kilat cahaya yang menandai musuh: serangan siapa pun berikutnya ke musuh itu Advantage.', 2),
      heal('penyembuh-luka', 'Sembuhkan Luka', '2d8', m.wis, 'Sentuhan', 'Aksi · sentuhan', 'Sentuhan hangat yang memulihkan banyak HP.', 2),
    ],
  },
  {
    id: 'Druid', art: 'druid', sub: 'PENJAGA ALAM', sym: '❦', diff: 3, hitDie: 8,
    desc: 'Sahabat hutan dan hewan. Memanggil api, guntur, dan kesembuhan dari alam.',
    stats: { str: 8, dex: 13, con: 14, int: 10, wis: 15, cha: 12 }, boost: ['wis', 'con'], saves: ['int', 'wis'],
    picks: 2, suggest: ['alam', 'penanganan-hewan', 'persepsi', 'pengobatan'],
    ac: (m) => 11 + m.dex + 2, armor: 'Zirah kulit dan perisai kayu',
    gear: [['Tongkat Kayu Ek', 'staff', 'SENJATA DEKAT'], ['Perisai Kayu', 'shield', 'PERISAI']],
    skills: (m) => [
      sk('tongkat-alam', 'Tongkat Alam', 'SERANGAN · TONGKAT', '❦', 'gold', plus('1d8', m.wis), 'Dekat (1 kotak)', 'Memakai Bijak', 'Tongkatmu mengeras oleh sihir alam. Menyerang memakai Bijak.'),
      sk('nyala-api', 'Nyala Api', 'SIHIR SERANG', '✹', 'crimson', '1d8', '60 ft', 'Lempar api 12 kotak', 'Nyala hangat di telapak tangan yang bisa dilempar.'),
      sk('gelombang-guntur', 'Gelombang Guntur', 'SIHIR LEVEL 1', '≋', 'blue', '2d8', '15 ft', 'Musuh uji Tahan · beberapa sekaligus', 'Ledakan guntur sejauh 3 kotak yang mengenai target dan musuh di sebelahnya.', 2),
      heal('kata-penyembuh', 'Kata Penyembuh', '2d4', m.wis, '60 ft', 'Aksi bonus · dari jauh', 'Bisikan alam memulihkan HP rekan sejauh 12 kotak.', 2),
    ],
  },
  {
    id: 'Fighter', art: 'fighter', sub: 'PETARUNG', sym: '⚔', diff: 1, hitDie: 10,
    desc: 'Ahli senjata yang tangguh dan sederhana dimainkan. Selalu siap di garis depan.',
    stats: { str: 15, dex: 13, con: 14, int: 8, wis: 12, cha: 10 }, boost: ['str', 'con'], saves: ['str', 'con'],
    picks: 2, suggest: ['atletik', 'persepsi', 'intimidasi', 'akrobat'],
    ac: () => 16, armor: 'Baju zirah rantai', heavy: true,
    gear: [['Pedang Besar', 'sword', 'SENJATA DEKAT'], ['Zirah Rantai', 'shield', 'ZIRAH BERAT'], ['Lembing (×6)', 'arrows', 'SENJATA LEMPAR']],
    skills: (m) => [
      sk('pedang-besar', 'Pedang Besar', 'SERANGAN · PEDANG BESAR', '⚔', 'gold', plus('2d6', m.str), 'Dekat (1 kotak)', 'Meleset tetap menggores', 'Bila meleset, musuh tetap tergores sebesar bonus Kuat.'),
      javelin(m),
      sk('napas-kedua', 'Napas Kedua', 'PEMULIHAN', '✚', 'blue', '+1d10+1', 'Diri', 'Aksi bonus · pulihkan diri', 'Tarik napas dalam di tengah pertarungan untuk memulihkan HP sendiri.', 2),
    ],
  },
  {
    id: 'Monk', art: 'monk', sub: 'PETARUNG TANGAN KOSONG', sym: '☯', diff: 3, hitDie: 8,
    desc: 'Lincah dan disiplin. Tinjunya sekuat senjata dan selalu datang beruntun.',
    stats: { str: 12, dex: 15, con: 13, int: 10, wis: 14, cha: 8 }, boost: ['dex', 'wis'], saves: ['str', 'dex'],
    picks: 2, suggest: ['akrobat', 'menyelinap', 'membaca-niat', 'persepsi'],
    ac: (m) => 10 + m.dex + m.wis, armor: 'Tanpa zirah (Lincah + Bijak)',
    gear: [['Tombak', 'staff', 'SENJATA DEKAT']],
    skills: (m) => [
      sk('pukulan-bela-diri', 'Pukulan Bela Diri', 'SERANGAN · TANGAN KOSONG', '☯', 'gold', plus('1d6', m.dex), 'Dekat (1 kotak)', 'Damage tumpul', 'Tinju, siku, atau tendangan terlatih.'),
      sk('pukulan-beruntun', 'Pukulan Beruntun', 'SERANGAN BONUS', '✺', 'crimson', plus('1d6', m.dex), 'Dekat (1 kotak)', 'Aksi bonus', 'Satu pukulan tambahan tiap giliran sebagai aksi bonus.'),
      sk('tombak-lempar', 'Tombak', 'SERANGAN · TOMBAK', '➶', 'gold', plus('1d6', m.dex), '20/60 ft', 'Dekat, atau lempar 4 kotak', 'Tusuk dari dekat atau lemparkan.'),
    ],
  },
  {
    id: 'Paladin', art: 'paladin', sub: 'KSATRIA SUMPAH', sym: '✠', diff: 2, hitDie: 10,
    desc: 'Pelindung berzirah dengan sumpah suci. Kuat memukul dan bisa menyembuhkan.',
    stats: { str: 15, dex: 10, con: 13, int: 8, wis: 12, cha: 14 }, boost: ['str', 'cha'], saves: ['wis', 'cha'],
    picks: 2, suggest: ['persuasi', 'atletik', 'intimidasi', 'membaca-niat'],
    ac: () => 18, armor: 'Zirah rantai dan perisai', heavy: true,
    gear: [['Pedang Panjang', 'sword', 'SENJATA DEKAT'], ['Zirah Rantai', 'shield', 'ZIRAH BERAT'], ['Perisai Sumpah', 'shield', 'PERISAI'], ['Lembing (×6)', 'arrows', 'SENJATA LEMPAR']],
    skills: (m) => [
      longsword(m),
      javelin(m),
      sk('divine-smite', 'Hantaman Suci', 'SIHIR SERANG LEVEL 1', '✦', 'gold', '+2d8', 'Melee', 'Aksi bonus · +2d8 cahaya', 'Setelah serangan jarak dekatmu kena, tambahkan 2d8 damage cahaya.', 2),
      sk('lay-on-hands', 'Sentuhan Penyembuh', 'BERKAT PALADIN', '◈', 'blue', '+5 HP', 'Sentuhan', 'Aksi bonus · kolam 5 HP', 'Bagikan HP dari kolam 5 HP ke diri sendiri atau rekan di sebelah.', 5),
    ],
  },
  {
    id: 'Ranger', art: 'ranger', sub: 'PEMBURU', sym: '➶', diff: 2, hitDie: 10,
    desc: 'Pemanah jitu dan penjelajah alam. Menandai mangsa lalu menembak dari jauh.',
    stats: { str: 12, dex: 15, con: 13, int: 8, wis: 14, cha: 10 }, boost: ['dex', 'wis'], saves: ['str', 'dex'],
    picks: 3, suggest: ['penanganan-hewan', 'persepsi', 'menyelinap', 'bertahan-hidup', 'alam'],
    ac: (m) => 12 + m.dex, armor: 'Zirah kulit berpaku',
    gear: [['Busur Panjang & 20 Panah', 'bow', 'SENJATA JARAK JAUH'], ['Pedang Pendek', 'sword', 'SENJATA RINGAN'], ['Golok', 'sword', 'SENJATA RINGAN']],
    skills: (m) => [
      sk('busur-panjang', 'Busur Panjang', 'SERANGAN · BUSUR', '➶', 'gold', plus('1d8', m.dex), '150/600 ft', 'Seluruh peta · memperlambat', 'Panah jarak jauh. Bila kena, gerak musuh berkurang 2 kotak.'),
      shortsword(m),
      sk('golok-ganda', 'Sabetan Golok', 'SERANGAN · GOLOK', '⚔', 'gold', plus('1d6', m.fin), 'Dekat (1 kotak)', 'Bisa jadi tusukan tangan kiri', 'Setelah menyerang dengan pedang pendek, golok boleh menyabet sekali lagi tanpa aksi bonus.'),
      sk('tanda-pemburu', 'Tanda Pemburu', 'SIHIR LEVEL 1', '◎', 'crimson', '+1d6', '90 ft', 'Aksi bonus · tandai musuh', 'Tiap seranganmu yang kena ke musuh bertanda menambah 1d6. Tanda boleh dipindah gratis saat ia tumbang.', 2),
    ],
  },
  {
    id: 'Rogue', art: 'rogue', sub: 'PENYELINAP', sym: '✧', diff: 2, hitDie: 8,
    desc: 'Lincah dan licik. Ahli bersembunyi, membuka kunci, dan serangan kejutan.',
    stats: { str: 8, dex: 15, con: 13, int: 14, wis: 12, cha: 10 }, boost: ['dex', 'int'], saves: ['dex', 'int'],
    picks: 4, suggest: ['menyelinap', 'tangan-ringan', 'investigasi', 'persepsi', 'akrobat', 'membaca-niat'], expert: 2,
    ac: (m) => 11 + m.dex, armor: 'Zirah kulit',
    gear: [['Pedang Pendek', 'sword', 'SENJATA RINGAN'], ['Belati Ganda (×2)', 'sword', 'SENJATA RINGAN'], ['Busur Pendek & 20 Panah', 'bow', 'SENJATA JARAK JAUH'], ['Alat Pencuri', 'relic', 'PERALATAN']],
    skills: (m) => [
      shortsword(m),
      sk('dagger-nick', 'Belati Ganda', 'SERANGAN · BELATI', '†', 'gold', plus('1d4', m.fin), '20/60 ft', 'Bisa jadi tusukan tangan kiri', 'Setelah menyerang dengan senjata ringan, tangan kiri boleh menusuk sekali lagi tanpa aksi bonus.'),
      sk('shortbow-shadow', 'Panah Busur Pendek', 'SERANGAN · BUSUR', '➶', 'gold', plus('1d6', m.dex), '80/320 ft', 'Seluruh peta', 'Panah cepat dari jarak aman.'),
      sk('sneak-attack', 'Serangan Diam-Diam', 'PASIF', '✧', 'crimson', '+1d6', 'Pasif', 'Aktif sendiri sekali tiap giliran', 'Menambah 1d6 bila seranganmu Advantage, atau pasanganmu berdiri di sebelah target.'),
    ],
  },
  {
    id: 'Sorcerer', art: 'sorcerer', sub: 'PENYIHIR BAWAAN', sym: '✺', diff: 3, hitDie: 6,
    desc: 'Sihirnya mengalir dari darah. Meledak-ledak, liar, dan penuh pesona.',
    stats: { str: 8, dex: 13, con: 14, int: 10, wis: 12, cha: 15 }, boost: ['cha', 'con'], saves: ['con', 'cha'],
    picks: 2, suggest: ['arcana', 'persuasi', 'intimidasi', 'membaca-niat'],
    ac: (m) => 10 + m.dex, armor: 'Tanpa zirah',
    gear: [['Belati (×2)', 'sword', 'SENJATA RINGAN'], ['Kristal Fokus', 'relic', 'FOKUS SIHIR']],
    skills: (m) => [
      sk('percikan-sihir', 'Percikan Sihir', 'SIHIR SERANG', '✺', 'purple', '1d8', '120 ft', 'Tembakan sihir jarak jauh', 'Energi liar yang ditembakkan dari ujung jari.'),
      sk('tangan-membara', 'Tangan Membara', 'SIHIR LEVEL 1', '✹', 'crimson', '3d6', '15 ft', 'Musuh uji Lincah · beberapa sekaligus', 'Semburan api sejauh 3 kotak yang mengenai target dan musuh di sebelahnya.', 2),
      sk('sihir-bawaan', 'Sihir Bawaan', 'KEKUATAN SORCERER', '★', 'gold', 'Advantage', 'Diri', 'Aksi bonus · sampai pertarungan selesai', 'Serangan sihirmu Advantage dan mantramu lebih sulit ditahan.', 2),
      dagger(m),
    ],
  },
  {
    id: 'Warlock', art: 'warlock', sub: 'PENGIKAT JANJI', sym: '☾', diff: 3, hitDie: 8,
    desc: 'Mengikat janji dengan makhluk gaib demi kekuatan. Kutukannya mengejar musuh.',
    stats: { str: 8, dex: 14, con: 13, int: 12, wis: 10, cha: 15 }, boost: ['cha', 'con'], saves: ['wis', 'cha'],
    picks: 2, suggest: ['arcana', 'menipu', 'persuasi', 'investigasi'],
    ac: (m) => 11 + m.dex, armor: 'Zirah kulit',
    gear: [['Belati (×2)', 'sword', 'SENJATA RINGAN'], ['Kitab Perjanjian', 'relic', 'FOKUS SIHIR']],
    skills: (m) => [
      sk('ledakan-eldritch', 'Ledakan Gaib', 'SIHIR SERANG', '✦', 'purple', '1d10', '120 ft', 'Jarang ada yang tahan', 'Sinar energi gaib yang berderak.'),
      sk('kutukan-hex', 'Kutukan', 'SIHIR LEVEL 1', '☾', 'purple', '+1d6', '90 ft', 'Aksi bonus · kutuk musuh', 'Tiap seranganmu yang kena ke musuh terkutuk menambah 1d6 nekrotik.', 1),
      sk('zirah-agathys', 'Zirah Es Gaib', 'SIHIR LEVEL 1', '❄', 'blue', '5 HP', 'Diri', 'Aksi bonus · 5 HP sementara', 'Memberi 5 HP sementara. Yang memukulmu dari dekat terkena 5 damage dingin.', 1),
      dagger(m),
    ],
  },
  {
    id: 'Wizard', art: 'wizard', sub: 'PENYIHIR', sym: '✦', diff: 4, hitDie: 6,
    desc: 'Penguasa sihir terpelajar. Serangannya dahsyat dari jauh, tapi tubuhnya rapuh.',
    stats: { str: 8, dex: 14, con: 13, int: 15, wis: 12, cha: 10 }, boost: ['int', 'con'], saves: ['int', 'wis'],
    picks: 2, suggest: ['arcana', 'investigasi', 'sejarah', 'persepsi'],
    ac: (m) => 13 + m.dex, armor: 'Mantra Zirah Penyihir',
    gear: [['Tongkat Sihir', 'staff', 'FOKUS SIHIR'], ['Buku Mantra', 'relic', 'BUKU']],
    skills: () => [
      sk('baut-api', 'Baut Api', 'SIHIR SERANG', '✹', 'crimson', '1d10', '120 ft', 'Tembakan api jarak jauh', 'Bola api kecil yang melesat lurus.'),
      sk('sinar-beku', 'Sinar Beku', 'SIHIR SERANG', '❄', 'blue', '1d8', '60 ft', 'Memperlambat musuh', 'Bila kena, gerak musuh berkurang 2 kotak.'),
      sk('rudal-sihir', 'Rudal Sihir', 'SIHIR LEVEL 1', '✦', 'purple', '3d4+3', '120 ft', 'Pasti kena', 'Tiga panah cahaya yang selalu mengenai sasaran.', 2),
      sk('gelombang-guntur', 'Gelombang Guntur', 'SIHIR LEVEL 1', '≋', 'blue', '2d8', '15 ft', 'Musuh uji Tahan · beberapa sekaligus', 'Ledakan guntur sejauh 3 kotak yang mengenai target dan musuh di sebelahnya.', 2),
    ],
  },
];

const trait = (id, name, desc) => ({ id, name, desc });
const DARKVISION = trait('mata-gelap', 'Penglihatan Gelap', 'Tetap melihat di tempat gelap.');

export const SPECIES = [
  {
    id: 'Dragonborn', art: 'dragonborn', name: 'Dragonborn', sub: 'Keturunan naga', speed: 30, resist: ['api'],
    desc: 'Napas api dan tahan api.',
    traits: [DARKVISION, trait('tahan-api', 'Darah Naga Merah', 'Damage api ke arahmu jadi setengah.')],
    skills: () => [sk('napas-naga', 'Napas Naga', 'WARISAN DRAGONBORN', '✹', 'crimson', '1d10', '15 ft', 'Musuh uji Lincah · beberapa sekaligus', 'Semburan api sejauh 3 kotak yang mengenai target dan musuh di sebelahnya.', 2)].map((x) => ({ ...x, dtype: 'api' })),
  },
  {
    id: 'Dwarf', art: 'dwarf', name: 'Dwarf', sub: 'Kurcaci penempa', speed: 30, resist: ['racun'], hp: 1,
    desc: 'HP +1 tiap level dan tahan racun.',
    traits: [DARKVISION, trait('tahan-racun', 'Ketahanan Kurcaci', 'Damage racun setengah, dan HP maksimal +1 tiap level.')],
  },
  {
    id: 'Elf', art: 'elf', name: 'Elf', sub: 'Peri', speed: 30, bonusSkill: 'persepsi',
    desc: 'Indra tajam: terlatih Persepsi.',
    traits: [DARKVISION, trait('indra-tajam', 'Indra Tajam', 'Terlatih dalam Persepsi.'), trait('darah-peri', 'Darah Peri', 'Sulit terpikat sihir dan cukup bersemadi 4 jam untuk istirahat panjang.')],
  },
  {
    id: 'Gnome', art: 'gnome', name: 'Gnome', sub: 'Si kecil cerdik', speed: 30,
    desc: 'Advantage menahan serangan pikiran.',
    traits: [DARKVISION, trait('kecerdikan-gnome', 'Kecerdikan Gnome', 'Dadu bertahan Pintar, Bijak, dan Pesona selalu Advantage.')],
  },
  {
    id: 'Goliath', art: 'goliath', name: 'Goliath', sub: 'Keturunan raksasa', speed: 35,
    desc: 'Lebih cepat dan bisa berpindah seketika.',
    traits: [trait('darah-raksasa', 'Darah Raksasa Awan', 'Kecepatan 7 kotak dan bisa memakai Lompatan Awan.')],
    skills: () => [sk('clouds-jaunt', 'Lompatan Awan', 'WARISAN GOLIATH', '≈', 'purple', 'Teleport 6 kotak', '30 ft', 'Aksi bonus · pindah seketika', 'Lenyap lalu muncul hingga 6 kotak jauhnya di tempat kosong yang terlihat, tanpa memancing serangan musuh.', 2)],
  },
  {
    id: 'Halfling', art: 'halfling', name: 'Halfling', sub: 'Si mungil beruntung', speed: 30,
    desc: 'Angka 1 di D20 dilempar ulang.',
    traits: [trait('beruntung', 'Beruntung', 'Angka 1 di D20 otomatis dilempar ulang.'), trait('pemberani', 'Pemberani', 'Dadu bertahan melawan rasa takut selalu Advantage.')],
  },
  {
    id: 'Manusia', art: 'human', name: 'Manusia', sub: 'Serba bisa', speed: 30, extraPicks: 1, inspired: true,
    desc: 'Satu keahlian ekstra dan Inspirasi Heroik.',
    traits: [trait('serba-bisa', 'Serba Bisa', 'Satu keahlian tambahan.'), trait('penuh-tekad', 'Penuh Tekad', 'Mendapat Inspirasi Heroik setiap selesai istirahat panjang.')],
  },
  {
    id: 'Orc', art: 'orc', name: 'Orc', sub: 'Pejuang gigih', speed: 30,
    desc: 'Menolak tumbang dan bisa menerjang.',
    traits: [DARKVISION],
    skills: () => [
      sk('ledakan-adrenalin', 'Ledakan Adrenalin', 'WARISAN ORC', '➤', 'crimson', '2 HP', 'Diri', 'Aksi bonus · lari + HP sementara', 'Menambah jatah gerak sejauh kecepatanmu dan memberi 2 HP sementara.', 2),
      sk('ketahanan-orc', 'Pantang Tumbang', 'PASIF', '♦', 'gold', '1 HP', 'Pasif', 'Aktif sendiri, sekali tiap istirahat panjang', 'Saat HP-mu seharusnya jadi 0, kamu bertahan dengan 1 HP.', 1),
    ],
  },
  {
    id: 'Tiefling', art: 'tiefling', name: 'Tiefling', sub: 'Berdarah api', speed: 30, resist: ['api'],
    desc: 'Tahan api dan bisa menembakkan api.',
    traits: [DARKVISION, trait('tahan-api', 'Warisan Neraka', 'Damage api ke arahmu jadi setengah.')],
    skills: () => [sk('baut-api', 'Baut Api', 'WARISAN TIEFLING', '✹', 'crimson', '1d10', '120 ft', 'Tembakan api jarak jauh', 'Bola api kecil yang melesat lurus.')],
  },
];

const HEAVY = trait('zirah-berat', 'Zirah Berat', 'AC tinggi, tapi uji Menyelinap selalu Disadvantage.');

const sameId = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
export const classById = (id) => CLASSES.find((c) => sameId(c.id, id)) || null;
export const speciesById = (id) =>
  SPECIES.find((s) => sameId(s.id, id)) || (sameId(id, 'human') ? SPECIES.find((s) => s.id === 'Manusia') : null);

/** Berapa keahlian yang boleh dipilih: jatah kelas + 2 dari latar belakang + bonus spesies. */
export const skillPicks = (cls, species) => cls.picks + 2 + (species?.extraPicks || 0);

/** Pilihan awal yang masuk akal: keahlian khas kelas, lalu dua dari latar belakang. */
export function suggestSkills(cls, species) {
  const pool = [...cls.suggest, 'membaca-niat', 'persuasi', 'investigasi', 'atletik', 'persepsi'];
  return [...new Set(pool)].filter((id) => id !== species?.bonusSkill).slice(0, skillPicks(cls, species));
}

/** Pembagian 27 poin resmi: stat dasar 8 sampai 15. */
export const POINT_BUDGET = 27;
const POINT_COST = { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 };
export const pointsSpent = (base) => Object.values(base).reduce((sum, v) => sum + (POINT_COST[v] ?? 99), 0);
export const isValidBase = (base) => pointsSpent(base) <= POINT_BUDGET;

/** Ganti perlengkapan awal milik `slot` dengan perlengkapan kelas barunya. Barang temuan tidak tersentuh. */
export function swapGear(items, slot, starterIds = [], classId = '') {
  const kept = (items || []).filter((it) => !(it.equippedBy === slot && (starterIds.includes(it.id) || it.id.startsWith(`bekal-${slot}-`))));
  const gear = (classById(classId)?.gear || []).map(([label, icon, category], i) => {
    const count = Number(label.match(/×(\d+)/)?.[1]) || 1;
    const name = label.replace(/\s*\(×\d+\)/, '');
    return {
      id: `bekal-${slot}-${i + 1}`, name, shortName: name.slice(0, 22), latinName: '', category, equippedBy: slot, rarity: 'umum', stars: 1, qty: count,
      icon, imageAssetId: '', lore: `Perlengkapan awal seorang ${classId}.`,
      stats: {
        damage: '-', damageShort: '-', damageBar: 0, attackBonus: '-', attackDelta: '', attackBar: 0,
        range: '-', rangeShort: '-', rangeBar: 0, properties: 'Perlengkapan awal',
      },
      effect: icon === 'shield' ? 'Sudah dihitung dalam AC-mu.' : 'Dipakai lewat skill karaktermu.', effectShort: 'Perlengkapan awal',
    };
  });
  return [...gear, ...kept];
}

export function finalStats(base, boost) {
  const stats = { ...base };
  if (boost?.[0]) stats[boost[0]] = Math.min(20, stats[boost[0]] + 2);
  if (boost?.[1] && boost[1] !== boost[0]) stats[boost[1]] = Math.min(20, stats[boost[1]] + 1);
  return stats;
}

/** Hitung lembar karakter level 1 lengkap dari pilihan pemain. */
export function buildHero({ classId, speciesId, baseStats, boost, skillIds }) {
  const cls = classById(classId) || CLASSES[0];
  const species = speciesById(speciesId) || speciesById('Manusia');
  const stats = finalStats(baseStats || cls.stats, boost || cls.boost);
  const m = Object.fromEntries(Object.entries(stats).map(([k, v]) => [k, statMod(v)]));
  m.fin = Math.max(m.str, m.dex);
  const picks = (skillIds || suggestSkills(cls, species)).filter((id) => skillById(id)).slice(0, skillPicks(cls, species));
  const skillProfs = [...new Set([...picks, ...(species.bonusSkill ? [species.bonusSkill] : [])])];
  const own = cls.skills(m);
  const hpMax = Math.max(1, cls.hitDie + m.con + (species.hp || 0));
  return {
    className: cls.id,
    race: species.id,
    level: 1,
    stats,
    hp: hpMax,
    hpMax,
    tempHp: 0,
    ac: cls.ac(m),
    speed: `${species.speed} ft (${String(species.speed * 0.3).replace('.', ',')} m)`,
    skills: [...own, ...(species.skills?.() || []).filter((x) => !own.some((o) => o.id === x.id))],
    skillProfs,
    expertise: cls.expert ? picks.slice(0, cls.expert) : [],
    saveProfs: cls.saves,
    resist: species.resist || [],
    traits: [...species.traits, ...(cls.heavy ? [HEAVY] : [])],
    inspiration: Boolean(species.inspired),
  };
}
