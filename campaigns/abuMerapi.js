// "Bara di Kerajaan Abu Merapi": petualangan kedua, 4 bab (± 1 bab per minggu), karakter Lv 2 → Lv 5.
// Alur cerita dikunci lewat adegan (beats) yang dicatat server; GM hanya mendapat catatan bab yang sedang berjalan.

export const CAMPAIGN_ID = 'abu-merapi';
export const TITLE = 'Bara di Kerajaan Abu Merapi';
export const WORLD_NAME = 'Kerajaan Abu Merapi';
export const CONTENT_VERSION = 1;
/** EXP awal karakter lama yang melanjutkan: tepat Lv 2. */
export const START_XP = 300;
/** DC bila GM tidak menulis angka (tingkat sulit). */
export const DEFAULT_DC = 15;

export const OVERVIEW = `# PETUALANGAN: "${TITLE}" (TINGKAT SULIT)
Kerajaan Abu Merapi berdiri di kaki Gunung Merapi Agung. Ibu kotanya Kota Arga, kota batu hitam yang hidup dari obsidian, belerang, dan pandai besi.
Api suci BARA PUSAKA di Candi Api menjaga NAGA BASUKARNA tetap tertidur di perut gunung. Semalam sebelum Festival Bara, Bara Pusaka dicuri. Abu mulai turun dan gempa kecil terus terjadi.
Pelakunya SEKTE LIDAH API, yang ingin membangunkan naga dan memakai amukannya untuk merebut takhta. Untuk itu mereka memburu dua segel lain: SEGEL ABU (Pura Abu, Hutan Belerang) dan SEGEL OBSIDIAN (Tambang Obsidian).
Didi dan Ara adalah pelancong yang baru saja menyelamatkan Lembah Senja; mereka tiba di Kota Arga tepat saat bencana dimulai.

## ATURAN KHUSUS PETUALANGAN INI
- Tingkat sulit: SULIT. DC bawaan 15. Pakai 10 hanya untuk hal mudah, 20 untuk hal sangat sulit.
- Jangan memberi kemenangan gratis: hasil penting butuh dadu, pertarungan, atau barang yang benar.
- Musuh cerdas: memakai perlindungan, menyerang yang lemah, dan kabur bila kalah.
- Ramuan dan barang terbatas: hanya barang yang tercantum di "Barang di lokasi ini" yang boleh ditemukan. Barang kunci hanya ada satu.
- PENJAGA (yang menjaga sesuatu) tidak bisa dibujuk atau diajak bernegosiasi. Hanya bandit, begal, dan pencuri yang bisa ditawar.
- Ikuti ADEGAN SEKARANG. Pemain bebas menjelajah, tapi kejadian penting bab berikutnya tidak boleh terjadi lebih dulu.

## RAHASIA BESAR (JANGAN BOCORKAN SEBELUM BAB IV)
Patih Wiradana, penasihat Ratu Kencana yang tampak setia, adalah SANG LIDAH API, pemimpin sekte. Ia memakai cincin bersegel lidah api (petunjuk). Ia selalu "kebetulan" tahu rencana pemain dan menyarankan jalan yang lebih lambat.`;

const loc = (id, name, type, pin, spots) => ({ id, name, type, pin, localMapAssetId: `am-map-${id}`, spots });

export function buildLocations() {
  return [
    loc('kota-arga', 'Kota Arga', 'kota', { x: 0.42, y: 0.74 }, [
      { name: 'Gerbang Lahar', x: 0.12, y: 0.78 },
      { name: 'Pasar Obsidian', x: 0.4, y: 0.56 },
      { name: 'Keraton Arga', x: 0.72, y: 0.24 },
      { name: 'Gudang Arang', x: 0.82, y: 0.78 },
    ]),
    loc('hutan-belerang', 'Hutan Pinus Belerang', 'tempat', { x: 0.2, y: 0.46 }, [
      { name: 'Jalur Pendaki', x: 0.14, y: 0.82 },
      { name: 'Sarang Begal', x: 0.28, y: 0.3 },
      { name: 'Mata Air Panas', x: 0.62, y: 0.6 },
      { name: 'Pura Abu', x: 0.84, y: 0.24 },
    ]),
    loc('desa-tumang', 'Desa Pandai Tumang', 'desa', { x: 0.74, y: 0.6 }, [
      { name: 'Gapura Tumang', x: 0.14, y: 0.6 },
      { name: 'Bengkel Mpu Dara', x: 0.44, y: 0.32 },
      { name: 'Balai Desa', x: 0.52, y: 0.72 },
      { name: 'Mulut Tambang', x: 0.86, y: 0.36 },
    ]),
    loc('tambang-obsidian', 'Tambang Obsidian', 'dungeon', { x: 0.82, y: 0.38 }, [
      { name: 'Lorong Obsidian', x: 0.14, y: 0.5 },
      { name: 'Danau Lahar', x: 0.42, y: 0.72 },
      { name: 'Kuil Tambang', x: 0.58, y: 0.26 },
      { name: 'Ruang Segel', x: 0.86, y: 0.56 },
    ]),
    loc('kawah-bara', 'Kawah Bara', 'dungeon', { x: 0.5, y: 0.16 }, [
      { name: 'Tangga Abu', x: 0.14, y: 0.8 },
      { name: 'Candi Kawah', x: 0.36, y: 0.38 },
      { name: 'Jembatan Magma', x: 0.62, y: 0.6 },
      { name: 'Puncak Kawah', x: 0.84, y: 0.3 },
    ]),
  ];
}

const npc = (id, name, role, locationId, personality, imageAssetId = `am-npc-${id}`) => ({ id, name, role, locationId, personality, imageAssetId });

export function buildNpcs() {
  return [
    npc('ratu-kencana', 'Ratu Kencana', 'Ratu Abu Merapi', 'kota-arga', 'Ratu muda yang tegas dan jujur; menanggung beban kerajaan sendirian sejak ayahnya wafat.'),
    npc('patih-wiradana', 'Patih Wiradana', 'Penasihat Ratu', 'kota-arga', 'Sopan, tenang, selalu membantu; diam-diam pemimpin Sekte Lidah Api.'),
    npc('nyai-sekar', 'Nyai Sekar', 'Peracik Jamu, Pasar Obsidian', 'kota-arga', 'Pedagang jamu yang cerewet dan baik hati; tahu semua gosip pasar.'),
    npc('lintang', 'Lintang', 'Bocah Penambang', 'kota-arga', 'Anak yatim pemberani dan cepat; tahu jalan-jalan rahasia kota dan tambang.'),
    npc('ki-sarpa', 'Ki Sarpa', 'Kepala Begal Gunung', 'hutan-belerang', 'Begal tua yang licik tapi memegang janji; benci sekte karena merebut wilayahnya.'),
    npc('resi-anggara', 'Resi Anggara', 'Pendeta Pura Abu', 'hutan-belerang', 'Pendeta tua penjaga segel; terluka saat sekte menyerbu, bicara pelan dan penuh teka-teki.'),
    npc('mpu-dara', 'Mpu Dara', 'Pandai Besi Desa Tumang', 'desa-tumang', 'Pandai besi perempuan yang keras kepala dan jenaka; satu-satunya yang bisa menempa Keris Penenang Naga.'),
  ];
}

const mon = (id, name, locationId, hp, ac, attack, damage, initMod, xp, spot, extra = {}) => ({
  id, name, locationId, imageAssetId: `am-monster-${id}`, hp, hpMax: hp, ac, attack, damage, initMod, xp, revealed: false, spot, ...extra,
});

export function buildMonsters() {
  return [
    mon('pengikut-lidah-api', 'Pengikut Lidah Api', 'kota-arga', 13, 12, '1d20+4', '1d6+2', 2, 75, { x: 0.42, y: 0.6 }, { respawn: true }),
    mon('anjing-abu', 'Anjing Abu', 'kota-arga', 11, 12, '1d20+4', '1d6+2', 2, 40, { x: 0.78, y: 0.72 }, { respawn: true }),
    mon('mandor-gerah', 'Mandor Gerah', 'kota-arga', 38, 14, '1d20+5', '1d8+3', 1, 300, { x: 0.84, y: 0.74 }, { guardian: true, boss: true }),
    mon('begal-gunung', 'Begal Gunung', 'hutan-belerang', 16, 13, '1d20+4', '1d8+2', 2, 100, { x: 0.3, y: 0.36 }, { negotiable: true }),
    mon('kera-belerang', 'Kera Belerang', 'hutan-belerang', 9, 13, '1d20+4', '1d4+2', 3, 40, { x: 0.5, y: 0.5 }, { respawn: true }),
    mon('penjaga-batu-abu', 'Penjaga Batu Abu', 'hutan-belerang', 30, 15, '1d20+5', '1d10+3', -1, 250, { x: 0.8, y: 0.3 }, { guardian: true }),
    mon('harimau-bara', 'Harimau Bara', 'hutan-belerang', 52, 13, '1d20+6', '1d10+4', 3, 600, { x: 0.86, y: 0.22 }, { guardian: true, boss: true }),
    mon('kadal-lahar', 'Kadal Lahar', 'tambang-obsidian', 22, 13, '1d20+5', '1d8+3', 1, 180, { x: 0.42, y: 0.66 }, { respawn: true }),
    mon('golem-obsidian', 'Golem Obsidian', 'tambang-obsidian', 45, 16, '1d20+6', '2d6+4', -1, 450, { x: 0.58, y: 0.32 }, { guardian: true }),
    mon('senopati-geni', 'Senopati Geni', 'tambang-obsidian', 65, 15, '1d20+7', '1d10+4', 2, 900, { x: 0.84, y: 0.54 }, { guardian: true, boss: true }),
    mon('roh-api', 'Roh Api', 'kawah-bara', 26, 13, '1d20+5', '1d8+3', 3, 200, { x: 0.4, y: 0.42 }, { guardian: true, respawn: true }),
    mon('patih-wiradana', 'Sang Lidah Api', 'kawah-bara', 95, 16, '1d20+7', '2d8+4', 2, 1500, { x: 0.84, y: 0.3 }, { guardian: true, boss: true }),
  ];
}

const STAT0 = { damage: '-', damageShort: '-', damageBar: 0, attackBonus: '-', attackDelta: '', attackBar: 0, range: '-', rangeShort: '-', rangeBar: 0 };

/**
 * Barang kampanye. Semua mulai tersembunyi (equippedBy ''). `foundAt` = satu-satunya lokasi tempat barang bisa ditemukan,
 * `unique` = hanya ada satu di dunia, `qty` = stok yang tersedia. `price` = barang dagangan (dalam Koin Perak).
 */
const item = (id, name, { icon = 'relic', category = 'BARANG KUNCI', rarity = 'langka', stars = 4, foundAt, spot = '', unique = true, qty = 1, lore, effect, effectShort, price, seller, image = true, properties }) => ({
  id, name, shortName: name.slice(0, 22), latinName: '', category, equippedBy: '', rarity, stars, qty, icon,
  imageAssetId: image ? `am-item-${id}` : '', lore, effect, effectShort: effectShort || effect.slice(0, 40),
  stats: { ...STAT0, properties: properties || (unique ? 'Barang kunci · hanya satu' : 'Terbatas') },
  foundAt, ...(spot ? { foundSpot: spot } : {}), ...(unique ? { unique: true } : { stack: true }),
  ...(price ? { price, seller } : {}),
});

export function buildItems() {
  return [
    // Bab I — Kota Arga
    item('kunci-gudang-arang', 'Kunci Gudang Arang', { icon: 'ring', foundAt: 'kota-arga', spot: 'Pasar Obsidian', lore: 'Kunci besi berjelaga bergantung tali merah, terselip di ikat pinggang seorang pengikut sekte.', effect: 'Membuka pintu belakang Gudang Arang tanpa suara.' }),
    item('surat-bersegel', 'Surat Bersegel Lidah Api', { foundAt: 'kota-arga', spot: 'Gudang Arang', lore: 'Surat perintah bertinta merah dengan cap lidah api. Isinya menyebut "dua segel di gunung" dan "naga yang harus bangun saat purnama abu".', effect: 'Petunjuk rencana sekte: Segel Abu di Pura Abu dan Segel Obsidian di Tambang Obsidian.' }),
    item('cincin-lidah-api', 'Cincin Lidah Api', { icon: 'ring', foundAt: 'kota-arga', spot: 'Gudang Arang', lore: 'Cincin perunggu berukir lidah api, milik Mandor Gerah. Ukirannya terasa pernah dilihat di istana.', effect: 'Petunjuk: hanya petinggi sekte yang memakainya.' }),
    item('jamu-pemulih', 'Jamu Pemulih', { icon: 'potion', category: 'RAMUAN', rarity: 'umum', stars: 2, foundAt: 'kota-arga', spot: 'Pasar Obsidian', unique: false, qty: 4, image: false, price: 10, seller: 'Nyai Sekar', lore: 'Jamu kunyit dan jahe merah racikan Nyai Sekar.', effect: 'Minum untuk memulihkan 2d4+2 HP.', effectShort: 'Pulihkan 2d4+2 HP' }),
    item('kain-penyaring-asap', 'Kain Penyaring Asap', { icon: 'relic', category: 'PERLENGKAPAN', rarity: 'umum', stars: 2, foundAt: 'kota-arga', spot: 'Pasar Obsidian', unique: false, qty: 2, image: false, price: 5, seller: 'Nyai Sekar', lore: 'Kain basah berisi arang halus untuk menutup hidung.', effect: 'Advantage saat menahan gas belerang atau asap.', effectShort: 'Advantage melawan asap' }),
    item('ramuan-sejuk-embun', 'Ramuan Sejuk Embun', { icon: 'potion', category: 'RAMUAN', rarity: 'jarang', stars: 3, foundAt: 'kota-arga', spot: 'Pasar Obsidian', unique: false, qty: 2, image: false, price: 30, seller: 'Nyai Sekar', lore: 'Ramuan biru dingin dari embun gunung.', effect: 'Minum untuk mendapat 8 HP sementara. Aksi bonus.', effectShort: '8 HP sementara · aksi bonus' }),
    // Bab II — Hutan Pinus Belerang
    item('peta-jalur-rahasia', 'Peta Jalur Rahasia', { icon: 'relic', foundAt: 'hutan-belerang', spot: 'Sarang Begal', lore: 'Peta kulit kambing milik Ki Sarpa, menandai jalan setapak menuju Pura Abu yang menghindari gas belerang.', effect: 'Advantage menyelinap di Pura Abu dan melewati gas tanpa uji.' }),
    item('segel-abu', 'Segel Abu', { icon: 'relic', foundAt: 'hutan-belerang', spot: 'Pura Abu', stars: 5, rarity: 'legendaris', lore: 'Lempeng batu abu berukir sisik naga. Terasa dingin walau berada di dekat api.', effect: 'Satu dari tiga pusaka penidur Naga Basukarna.' }),
    item('taring-harimau-bara', 'Taring Harimau Bara', { icon: 'sword', foundAt: 'hutan-belerang', spot: 'Pura Abu', lore: 'Taring panjang yang masih hangat seperti bara.', effect: 'Bisa dijual ke Mpu Dara seharga 8 Koin Emas, atau ditempa jadi belati api.' }),
    item('jamu-pemulih-resi', 'Jamu Pemulih', { icon: 'potion', category: 'RAMUAN', rarity: 'umum', stars: 2, foundAt: 'hutan-belerang', spot: 'Mata Air Panas', unique: false, qty: 2, image: false, lore: 'Bekal jamu milik Resi Anggara.', effect: 'Minum untuk memulihkan 2d4+2 HP.', effectShort: 'Pulihkan 2d4+2 HP' }),
    // Bab III — Desa Pandai Tumang & Tambang Obsidian
    item('keris-penenang-naga', 'Keris Penenang Naga', { icon: 'sword', foundAt: 'desa-tumang', spot: 'Bengkel Mpu Dara', stars: 5, rarity: 'legendaris', lore: 'Keris berlekuk sembilan dari Bijih Bintang Obsidian, ditempa Mpu Dara semalam suntuk.', effect: 'Dibutuhkan untuk ritual menidurkan Naga Basukarna. Dalam pertarungan: +1d6 damage cahaya ke makhluk api.' }),
    item('panah-api', 'Panah Api (×10)', { icon: 'arrows', category: 'AMUNISI', rarity: 'jarang', stars: 3, foundAt: 'desa-tumang', spot: 'Bengkel Mpu Dara', unique: false, qty: 1, image: false, price: 40, seller: 'Mpu Dara', lore: 'Anak panah berujung obsidian yang menyala saat dilepas.', effect: '10 anak panah: damage berubah menjadi api.' }),
    item('jamu-pemulih-tumang', 'Jamu Pemulih', { icon: 'potion', category: 'RAMUAN', rarity: 'umum', stars: 2, foundAt: 'desa-tumang', spot: 'Balai Desa', unique: false, qty: 3, image: false, price: 10, seller: 'Balai Desa', lore: 'Jamu titipan warga untuk para pahlawan.', effect: 'Minum untuk memulihkan 2d4+2 HP.', effectShort: 'Pulihkan 2d4+2 HP' }),
    item('bijih-bintang', 'Bijih Bintang Obsidian', { icon: 'relic', foundAt: 'tambang-obsidian', spot: 'Kuil Tambang', lore: 'Bongkah obsidian hitam berbintik cahaya seperti langit malam.', effect: 'Bahan Keris Penenang Naga. Bawa ke Mpu Dara.' }),
    item('segel-obsidian', 'Segel Obsidian', { icon: 'relic', foundAt: 'tambang-obsidian', spot: 'Ruang Segel', stars: 5, rarity: 'legendaris', lore: 'Cakram obsidian berukir mata naga, direbut dari Senopati Geni.', effect: 'Satu dari tiga pusaka penidur Naga Basukarna.' }),
    // Bab IV — Kawah Bara
    item('bara-pusaka', 'Bara Pusaka', { icon: 'relic', foundAt: 'kawah-bara', spot: 'Puncak Kawah', stars: 5, rarity: 'legendaris', lore: 'Api suci kerajaan di dalam pelita perunggu. Nyalanya tenang dan keemasan.', effect: 'Pusaka penidur terakhir. Harus diletakkan di altar Puncak Kawah bersama dua segel dan keris.' }),
    item('sisik-naga', 'Sisik Naga Basukarna', { icon: 'shield', foundAt: 'kawah-bara', spot: 'Puncak Kawah', stars: 5, rarity: 'legendaris', lore: 'Sisik merah keemasan yang rontok saat sang naga kembali tidur. Hangat dan seringan bulu.', effect: 'Kenang-kenangan pahlawan: tahan api untuk pemakainya.' }),
  ];
}

const beat = (id, title, goal, done, xp, extra = {}) => ({ id, title, goal, done, xp, ...extra });

/** 4 bab. Adegan wajib berjalan berurutan; adegan pilihan (optional) memberi EXP tambahan. */
export function buildChapters() {
  return [
    {
      num: 'I',
      title: 'Hujan Abu di Kota Arga',
      summary: 'Bara Pusaka dicuri di malam Festival Bara. Selidiki Kota Arga, temukan sarang sekte, dan serbu Gudang Arang.',
      time: 'Senja Berabu',
      locations: ['kota-arga'],
      start: { locationId: 'kota-arga', spot: 'Gerbang Lahar' },
      beats: [
        beat('tiba-di-arga', 'Tiba di Kota Arga', 'Kalian tiba di Gerbang Lahar saat gempa kecil mengguncang festival. Lintang, bocah penambang, menyelamatkan kalian dari gerobak yang terguling dan memperingatkan "orang-orang berjubah merah". Adegan selesai saat kalian berkenalan dengan Lintang dan diajak ke keraton oleh prajurit.', { gm: true }, 50),
        beat('menghadap-ratu', 'Menghadap Ratu Kencana', 'Di Keraton Arga, Ratu Kencana memohon bantuan: Bara Pusaka dicuri dari Candi Api semalam, dan bila tidak kembali sebelum purnama abu, Naga Basukarna bangun. Patih Wiradana hadir, ramah, dan menyarankan mencari di Pasar Obsidian. Adegan selesai saat kalian menerima tugas.', { gm: true }, 75, { quest: 'q-bara' }),
        beat('jejak-pasar', 'Jejak di Pasar Obsidian', 'Nyai Sekar bercerita tentang pembeli arang dan belerang berjubah merah. Dua Pengikut Lidah Api menyadari kalian dan menyerang (pertarungan wajib). Adegan selesai saat mereka dikalahkan.', { defeat: 'pengikut-lidah-api' }, 75),
        beat('kunci-gudang', 'Kunci Gudang Arang', 'Salah satu pengikut membawa Kunci Gudang Arang. Kalian harus menemukannya (periksa tubuh atau ikuti jejak).', { item: 'Kunci Gudang Arang' }, 50),
        beat('rahasia-lintang', 'Rahasia Lintang', 'Lintang menunjukkan saluran pembuangan menuju bagian belakang Gudang Arang. Memberi Advantage menyelinap. Selesai bila kalian menerima bantuannya.', { gm: true }, 50, { optional: true }),
        beat('serbu-gudang', 'Menyerbu Gudang Arang', 'Gudang Arang dijaga Mandor Gerah, dua Anjing Abu, dan pengikut sekte. Mandor Gerah adalah PENJAGA: tidak bisa dibujuk. Selesai saat Mandor Gerah dikalahkan.', { defeat: 'mandor-gerah' }, 150, { boss: true }),
        beat('surat-bersegel', 'Surat Bersegel Lidah Api', 'Di meja Mandor ada Surat Bersegel Lidah Api: sekte memburu Segel Abu di Pura Abu dan Segel Obsidian di Tambang Obsidian. Di jari Mandor ada Cincin Lidah Api. Ratu meminta kalian berangkat ke Hutan Pinus Belerang.', { item: 'Surat Bersegel Lidah Api' }, 75),
      ],
      gmNotes: `## BAB I — HUJAN ABU DI KOTA ARGA (Lv 2 → Lv 3)
- Suasana: Festival Bara dengan lampion merah, gamelan, dan abu tipis yang turun seperti salju kelabu. Gempa kecil tiap beberapa jam.
- Gerbang Lahar: gerobak obsidian terguling saat gempa (Lincah DC 15 untuk menghindar, gagal: 1d6 tumpul). Lintang menarik kalian ke tepi.
- Keraton Arga: Ratu Kencana (tegas, cemas). Patih Wiradana (sopan; memakai cincin perunggu yang selalu ia sembunyikan di lengan baju; Bijak/Membaca Niat DC 20 merasakan ia menyembunyikan sesuatu, tanpa tahu apa). Hadiah dari Ratu bila Bara kembali: 50 Koin Emas.
- Pasar Obsidian: Nyai Sekar menjual Jamu Pemulih (1 KE), Kain Penyaring Asap (5 KP), Ramuan Sejuk Embun (3 KE); stok terbatas. Ia melihat pembeli berjubah merah membawa karung belerang ke Gudang Arang. Dua Pengikut Lidah Api menyerang begitu kalian bertanya terlalu banyak: [ENCOUNTER: monster | Pengikut Lidah Api x2].
- Kunci Gudang Arang ada pada pengikut yang kalah (Pintar/Investigasi DC 10 untuk menemukannya, atau langsung bila tubuhnya diperiksa).
- Gudang Arang: tumpukan karung arang (perlindungan), tungku, asap (uji Tahan DC 15 tiap ronde pertama tanpa Kain Penyaring Asap: gagal = Disadvantage serangan 1 ronde). Penjaga: [ENCOUNTER: monster | Anjing Abu x2] lalu Mandor Gerah bersama 1 Pengikut Lidah Api. Lewat saluran Lintang: musuh lengah (| lengah).
- Setelah Mandor kalah: Surat Bersegel Lidah Api dan Cincin Lidah Api ditemukan di Gudang Arang. Jangan sebut nama Patih; cukup bilang ukiran cincinnya "pernah kalian lihat di keraton".`,
    },
    {
      num: 'II',
      title: 'Jalur Belerang',
      summary: 'Daki Hutan Pinus Belerang, hadapi begal gunung, temui Resi Anggara, dan rebut Segel Abu dari Pura Abu sebelum sekte datang.',
      time: 'Pagi Berkabut',
      locations: ['hutan-belerang'],
      start: { locationId: 'hutan-belerang', spot: 'Jalur Pendaki' },
      beats: [
        beat('jalur-pendaki', 'Mendaki Jalur Belerang', 'Jalan setapak berasap kuning. Gas belerang (uji Tahan DC 15, gagal 1d6 racun) dan Kera Belerang yang mencuri bekal. Selesai saat kalian tiba di Hutan Pinus Belerang.', { at: 'hutan-belerang' }, 50),
        beat('begal-gunung', 'Hadangan Begal Gunung', 'Tiga Begal Gunung menghadang dan meminta "pajak jalan". Mereka BISA ditawar, ditakut-takuti, atau dilawan. Selesai saat begal dikalahkan atau berdamai.', { defeat: 'begal-gunung', orCalm: true }, 100),
        beat('ki-sarpa', 'Kesepakatan Ki Sarpa', 'Ki Sarpa, kepala begal, membenci sekte yang merebut wilayahnya. Ia mau memberi Peta Jalur Rahasia bila kalian berjanji mengusir sekte (atau membayar 10 KE). Selesai saat kesepakatan dibuat.', { gm: true }, 100, { optional: true }),
        beat('mata-air-panas', 'Resi di Mata Air Panas', 'Resi Anggara bersembunyi terluka di Mata Air Panas. Ia menjelaskan tiga pusaka penidur (Segel Abu, Segel Obsidian, Bara Pusaka) dan Keris Penenang Naga, serta memperingatkan bahwa "pengkhianat duduk dekat takhta". Selesai saat kalian berbicara dengannya.', { gm: true }, 75),
        beat('penjaga-pura', 'Penjaga Batu Abu', 'Gerbang Pura Abu dijaga Penjaga Batu Abu (PENJAGA, tidak bisa dibujuk). Selesai saat ia dikalahkan.', { defeat: 'penjaga-batu-abu' }, 100),
        beat('harimau-bara', 'Harimau Bara', 'Di halaman dalam, Harimau Bara menjaga Segel Abu (PENJAGA, bos bab). Selesai saat ia dikalahkan.', { defeat: 'harimau-bara' }, 150, { boss: true }),
        beat('segel-abu', 'Segel Abu', 'Segel Abu di altar pura. Pengikut sekte tiba terlambat dan kabur sambil berteriak "Sang Lidah Api akan tahu!". Resi meminta kalian ke Desa Pandai Tumang untuk menempa keris.', { item: 'Segel Abu' }, 100),
      ],
      gmNotes: `## BAB II — JALUR BELERANG (Lv 3 → Lv 4)
- Hutan pinus hangus, tanah hangat, kabut kuning berbau telur busuk. Jalan menanjak dan licin (medan sulit).
- Jalur Pendaki: Kera Belerang (x2) mencuri bekal dari tas: [ENCOUNTER: monster | Kera Belerang x2] bila pemain mengejar atau melindungi tas.
- Sarang Begal: Begal Gunung (x3) dan Ki Sarpa. Begal bisa ditawar (Pesona/Persuasi), digertak (Intimidasi), atau dilawan. Ki Sarpa menghargai keberanian dan janji. Peta Jalur Rahasia hanya dari Ki Sarpa.
- Mata Air Panas: tempat aman untuk istirahat singkat. Resi Anggara (luka di bahu, butuh pengobatan Bijak DC 10) memberi 2 Jamu Pemulih. Ia tahu: Segel Abu di Pura Abu, Segel Obsidian di tambang dekat Desa Tumang, Bara Pusaka dibawa ke Kawah Bara, dan naga hanya bisa ditidurkan dengan Keris Penenang Naga tempaan Mpu Dara. Ia curiga orang dalam keraton, tapi tidak tahu siapa.
- Pura Abu: gerbang batu dijaga Penjaga Batu Abu. Di dalam: Harimau Bara (bulu berpendar bara) menjaga altar. Keduanya PENJAGA dan tidak bisa dibujuk. Taring Harimau Bara bisa diambil setelah ia kalah.
- Teka-teki altar: tiga lempeng bertanda Api, Abu, Air. Jawaban "Abu, Air, Api" (abu dipadamkan air, lalu dinyalakan kembali). Salah: semburan bara 2d6 api (Lincah DC 15 setengah).`,
    },
    {
      num: 'III',
      title: 'Tambang Obsidian',
      summary: 'Di Desa Pandai Tumang, Mpu Dara bisa menempa Keris Penenang Naga. Masuki Tambang Obsidian, ambil Bijih Bintang, dan rebut Segel Obsidian dari Senopati Geni.',
      time: 'Malam Merah',
      locations: ['desa-tumang', 'tambang-obsidian'],
      start: { locationId: 'desa-tumang', spot: 'Gapura Tumang' },
      beats: [
        beat('desa-tumang', 'Desa Pandai Tumang', 'Desa pandai besi yang dentang palunya tak pernah berhenti. Selesai saat kalian tiba di Desa Pandai Tumang.', { at: 'desa-tumang' }, 50),
        beat('mpu-dara', 'Permintaan Mpu Dara', 'Mpu Dara bersedia menempa Keris Penenang Naga bila kalian membawa Bijih Bintang Obsidian dari Kuil Tambang. Selesai saat kalian menerima permintaannya.', { gm: true }, 75),
        beat('lintang-hilang', 'Lintang Diculik', 'Lintang diam-diam menyusul kalian, lalu diculik sekte dan dibawa ke tambang. Selesai saat Lintang diselamatkan.', { gm: true }, 150, { optional: true }),
        beat('lorong-obsidian', 'Lorong Obsidian', 'Lorong tambang berkilau hitam, dengan Kadal Lahar dan sungai lahar. Selesai saat kalian memasuki Tambang Obsidian.', { at: 'tambang-obsidian' }, 50),
        beat('golem-obsidian', 'Golem Penjaga Kuil', 'Kuil Tambang dijaga Golem Obsidian (PENJAGA). Selesai saat ia dikalahkan.', { defeat: 'golem-obsidian' }, 100),
        beat('bijih-bintang', 'Bijih Bintang Obsidian', 'Bijih Bintang Obsidian ada di altar Kuil Tambang.', { item: 'Bijih Bintang Obsidian' }, 100),
        beat('senopati-geni', 'Senopati Geni', 'Di Ruang Segel, Senopati Geni (PENJAGA, bos bab) sudah memegang Segel Obsidian. Selesai saat ia dikalahkan.', { defeat: 'senopati-geni' }, 200, { boss: true }),
        beat('segel-obsidian', 'Segel Obsidian', 'Segel Obsidian jatuh dari tangan Senopati. Dengan napas terakhir ia membuka rahasia: "Patih Wiradana... Sang Lidah Api... sudah di kawah bersama Bara Pusaka."', { item: 'Segel Obsidian' }, 100),
        beat('keris-ditempa', 'Keris Penenang Naga', 'Kembali ke Mpu Dara. Ia menempa keris semalam suntuk (kalian bisa membantu: Kuat/Atletik DC 15 memberi keris tambahan +1d6). Selesai saat Keris Penenang Naga diterima.', { item: 'Keris Penenang Naga' }, 150, { needs: ['Bijih Bintang Obsidian'] }),
      ],
      gmNotes: `## BAB III — TAMBANG OBSIDIAN (Lv 4)
- Desa Pandai Tumang: rumah batu, cerobong asap, warga ramah tapi takut. Mpu Dara (kekar, bercanda kasar, sayang Lintang) menjual Panah Api (4 KE) dan membeli Taring Harimau Bara (8 KE). Balai Desa: 3 Jamu Pemulih (1 KE).
- Keris Penenang Naga HANYA bisa dibuat Mpu Dara dari Bijih Bintang Obsidian. Jangan berikan keris sebelum bijih diserahkan.
- Lintang (bila pemain pernah berteman dengannya) menyusul, lalu diculik dua Pengikut Lidah Api ke Lorong Obsidian. Penyelamatan opsional tapi bernilai.
- Tambang Obsidian: lorong licin (medan sulit), sungai lahar (jatuh: 2d10 api). Kadal Lahar (x2) di Danau Lahar: [ENCOUNTER: monster | Kadal Lahar x2]. Kuil Tambang: Golem Obsidian menjaga altar Bijih Bintang (PENJAGA).
- Ruang Segel: Senopati Geni (zirah merah, pedang menyala) bersama 2 Pengikut Lidah Api sedang mencabut Segel Obsidian dari dinding: [ENCOUNTER: monster | Senopati Geni] dan pengikutnya. Ia PENJAGA dan fanatik: tidak bisa dibujuk.
- Setelah Senopati kalah: pengakuan bahwa Patih Wiradana adalah Sang Lidah Api dan sudah menuju Kawah Bara. Ini saat yang tepat untuk mengungkap Cincin Lidah Api.`,
    },
    {
      num: 'IV',
      title: 'Kebangkitan Naga',
      summary: 'Naik ke Kawah Bara, kalahkan Sang Lidah Api, rebut Bara Pusaka, dan tidurkan kembali Naga Basukarna.',
      time: 'Purnama Abu',
      locations: ['kawah-bara'],
      start: { locationId: 'kawah-bara', spot: 'Tangga Abu' },
      beats: [
        beat('tangga-abu', 'Mendaki Tangga Abu', 'Seribu anak tangga batu di lereng kawah. Hujan abu dan batu panas jatuh. Selesai saat kalian tiba di Kawah Bara.', { at: 'kawah-bara' }, 50),
        beat('roh-api', 'Roh-Roh Api Candi Kawah', 'Candi Kawah dijaga Roh Api yang dibangunkan sekte (PENJAGA). Selesai saat mereka dikalahkan.', { defeat: 'roh-api' }, 150),
        beat('sekutu-tiba', 'Sekutu Tiba', 'Bila kalian berdamai dengan Ki Sarpa atau menyelamatkan Lintang, mereka datang membantu menahan pengikut sekte di jembatan. Selesai bila sekutu datang.', { gm: true }, 100, { optional: true }),
        beat('jembatan-magma', 'Jembatan Magma', 'Jembatan batu runtuh perlahan di atas lautan magma. Butuh 3 keberhasilan sebelum 2 kegagalan (Lincah/Akrobat, Kuat/Atletik, atau ide cerdas, DC 15). Selesai saat kalian menyeberang.', { gm: true }, 150),
        beat('sang-lidah-api', 'Sang Lidah Api', 'Di Puncak Kawah, Patih Wiradana membuka kedok sebagai Sang Lidah Api dan mulai membangunkan naga (bos terakhir, PENJAGA). Selesai saat ia dikalahkan.', { defeat: 'patih-wiradana' }, 300, { boss: true }),
        beat('bara-pusaka', 'Bara Pusaka Kembali', 'Pelita Bara Pusaka terlepas dari tangan Patih.', { item: 'Bara Pusaka' }, 100),
        beat('ritual-penidur', 'Menidurkan Naga Basukarna', 'Kepala Naga Basukarna muncul dari magma. Letakkan Segel Abu, Segel Obsidian, dan Bara Pusaka di altar, lalu tancapkan Keris Penenang Naga sambil melantunkan doa Resi (uji gabungan Pesona atau Bijak DC 15, keduanya ikut). Selesai saat naga kembali tidur. Ini AKHIR PETUALANGAN.', { gm: true }, 300, { needs: ['Segel Abu', 'Segel Obsidian', 'Bara Pusaka', 'Keris Penenang Naga'], finale: true }),
      ],
      gmNotes: `## BAB IV — KEBANGKITAN NAGA (Lv 4 → Lv 5)
- Kawah Bara: langit merah, abu turun deras, gempa tiap ronde. Purnama abu terlihat merah tembaga.
- Tangga Abu: batu panas jatuh (Lincah DC 15, gagal 2d6 tumpul).
- Candi Kawah: arca-arca naga. Roh Api (x2–3) menjaga pelataran: [ENCOUNTER: monster | Roh Api x2]. PENJAGA, tidak bisa dibujuk. Lemah dingin, kebal api.
- Sekutu (opsional): Ki Sarpa dan begalnya atau Lintang muncul bila pemain pernah menolong mereka.
- Jembatan Magma: tantangan keterampilan, bukan pertarungan. Tiap kegagalan: 1d10 api ke yang gagal, cerita tetap maju.
- Puncak Kawah: Patih Wiradana melepas jubah, matanya menyala; ia memegang Bara Pusaka dan berbicara manis bahwa naga akan "membersihkan" kerajaan. Bos terakhir: [ENCOUNTER: monster | Sang Lidah Api]. Ia PENJAGA: tidak bisa dibujuk.
- Setelah ia kalah: Bara Pusaka dan Sisik Naga Basukarna ditemukan di Puncak Kawah. Ritual penutup memakai keempat pusaka. Lalu ceritakan epilog: naga tidur, abu berhenti, Ratu Kencana memberi gelar "Penjaga Bara" dan 50 Koin Emas. Tutup dengan kalimat perpisahan yang hangat.`,
    },
  ];
}

export function buildQuests() {
  return [
    { id: 'q-bara', title: 'Temukan Bara Pusaka yang dicuri', status: 'active', progress: 0, unlocked: false },
    { id: 'q-segel', title: 'Amankan Segel Abu dan Segel Obsidian', status: 'active', progress: 0, unlocked: false },
    { id: 'q-keris', title: 'Tempa Keris Penenang Naga bersama Mpu Dara', status: 'active', progress: 0, unlocked: false },
    { id: 'q-naga', title: 'Tidurkan kembali Naga Basukarna', status: 'active', progress: 0, unlocked: false },
  ];
}

/** Quest yang terbuka dan selesai mengikuti adegan cerita. */
export const QUEST_BEATS = {
  'menghadap-ratu': { unlocks: ['q-bara'] },
  'surat-bersegel': { unlocks: ['q-segel'], progresses: [{ target: 'q-bara', progress: 30 }] },
  'mata-air-panas': { unlocks: ['q-keris'] },
  'segel-abu': { progresses: [{ target: 'q-segel', progress: 50 }] },
  'mpu-dara': { progresses: [{ target: 'q-keris', progress: 30 }] },
  'segel-obsidian': { dones: ['q-segel'], unlocks: ['q-naga'], progresses: [{ target: 'q-bara', progress: 70 }] },
  'keris-ditempa': { dones: ['q-keris'] },
  'bara-pusaka': { dones: ['q-bara'] },
  'ritual-penidur': { dones: ['q-naga'] },
};

export function buildOpeningMessage(roomId, createdAt) {
  return {
    roomId,
    sender: 'GM',
    senderUid: 'gm-system',
    senderName: 'Game Master',
    type: 'chat',
    text:
      'Gerobak kalian menuruni jalan berbatu hitam saat Kota Arga muncul di kaki Gunung Merapi Agung: tembok obsidian, lampion merah Festival Bara, dan dentang gamelan yang terdengar sampai gerbang. Abu kelabu turun pelan seperti salju. Tiba-tiba tanah bergetar keras, dan sebuah gerobak obsidian di Gerbang Lahar terguling meluncur ke arah kalian! Seorang bocah kurus berteriak, "Awas!" sambil menunjuk ke tepi jalan. Apa yang kalian lakukan?',
    createdAt,
  };
}

/** Semua isi dunia untuk room yang memulai petualangan ini. */
export function buildWorldPatch() {
  const chapters = buildChapters();
  return {
    campaignId: CAMPAIGN_ID,
    adventureTitle: TITLE,
    worldName: WORLD_NAME,
    loreNotes: OVERVIEW,
    worldMapAssetId: 'am-world-map',
    locations: buildLocations(),
    npcs: buildNpcs(),
    monsters: buildMonsters(),
    chapters: chapters.map((c, i) => ({ num: c.num, title: c.title, summary: c.summary, active: i === 0 })),
    quests: buildQuests(),
    chapter: 1,
    chapterTitle: chapters[0].title,
    chapterTime: chapters[0].time,
    partyLocationId: chapters[0].start.locationId,
    partySpotName: chapters[0].start.spot,
    summary: chapters[0].summary,
  };
}
