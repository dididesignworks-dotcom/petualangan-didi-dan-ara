import React, { useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, Sparkles, Sword } from 'lucide-react';
import { GuideIllustration, type GuideArtId } from './GuideIllustrations';
import { useBackHandler } from '../utils/backNavigation';

type GuideTab = 'classes' | 'species';

interface ClassGuideItem {
  id: GuideArtId;
  name: string;
  englishRole: string;
  indoRole: string;
  difficulty: 'Mudah' | 'Menengah' | 'Lanjutan';
  primaryAbility: string;
  cardDiamonds: [string, string, string];
  cardBullets: [string, string, string];
  storyParagraphs: [string, string, string];
  highlights: [string, string, string];
  bestFor: string;
  storyExample: string;
  comboTip: string;
  comboLine: string;
}

interface SpeciesGuideItem {
  id: GuideArtId;
  name: string;
  indoTag: string;
  sizeAndSenses: string;
  cardDiamonds: [string, string, string];
  cardBullets: [string, string, string];
  storyParagraphs: [string, string, string];
  highlights: [string, string, string];
  vibe: string;
  storyExample: string;
  comboTip: string;
  comboAdjective: string;
}

const CLASSES_DATA: ClassGuideItem[] = [
  {
    id: 'barbarian',
    name: 'Barbarian',
    englishRole: 'Raging Warrior',
    indoRole: 'Petarung Amarah',
    difficulty: 'Mudah',
    primaryAbility: 'Kekuatan (STR)',
    cardDiamonds: ['Mudah', 'STR', 'Tank'],
    cardBullets: ['Amarah Kebal', 'Pukulan Keras', 'Tanpa Sihir'],
    storyParagraphs: [
      'Di perbatasan rimba belantara, gunung salju, hingga padang angin tempat tembok kota tak pernah berdiri, lahirlah para Barbarian. Mereka tidak belajar bertarung dari buku akademi militer, melainkan dari kerasnya alam liar dan insting bertahan hidup yang menyala di dalam darah mereka.',
      'Kekuatan terbesar Barbarian adalah “Rage” — luapan semangat dan amarah purba yang membuat tubuh mereka sekeras karang dan setiap ayunan kapak atau pedang terasa seperti hantaman petir. Saat bahaya mengancam orang yang disayangi, Barbarian melangkah paling depan tanpa ragu sedikit pun.',
      'Meski tampak garang di medan laga, kepribadian Barbarian sepenuhnya bebas kamu bentuk! Kamu bisa memerankan sosok yang tenang, setia, dan hangat saat duduk di depan api unggun — lalu seketika berubah jadi tembok pelindung tak tergoyahkan begitu ada yang mengganggu pasanganmu.',
    ],
    highlights: [
      'Paling tahan banting dengan jumlah nyawa (HP) tertinggi di antara semua kelas.',
      'Tidak perlu menghafal mantra sihir — cukup maju, lindungi pasangan, dan ayunkan senjata.',
      'Punya insting tajam terhadap bahaya dan tetap kuat meski tanpa zirah berat.',
    ],
    bestFor:
      'Kamu yang ingin cara main simpel, gagah, suka maju paling depan, dan senang jadi pelindung utama di petualangan.',
    storyExample:
      '“Aku mengaum penuh semangat, menahan hantaman monster demi melindungi pasangan, lalu mendobrak pintu batu raksasa!”',
    comboTip: 'Seru dipasangkan dengan Goliath, Orc, Dwarf, atau Halfling mungil yang ternyata super kuat!',
    comboLine: 'petarung garis depan bertenaga amarah yang sulit dijatuhkan',
  },
  {
    id: 'bard',
    name: 'Bard',
    englishRole: 'Inspiring Performer',
    indoRole: 'Seniman Penyemangat',
    difficulty: 'Menengah',
    primaryAbility: 'Karisma (CHA)',
    cardDiamonds: ['Bantu', 'CHA', 'Musik'],
    cardBullets: ['Bonus Dadu', 'Jago Ngobrol', 'Sihir & Ilusi'],
    storyParagraphs: [
      'Di dunia fantasi, kisah kepahlawanan dan melodi bukan sekadar hiburan kedai — bagi seorang Bard, nada dan kata-kata adalah benang sihir yang merajut semesta. Mereka sering berkelana dari kota ke kota sambil mengumpulkan legenda, rahasia istana, dan lagu-lagu kuno yang terlupakan.',
      'Saat petualangan memanas, petikan kecapi, tiupan seruling, atau sekadar kalimat penyemangat dari Bard bisa membangkitkan keberanian luar biasa pada rekannya, sekaligus membuat musuh ragu dan kehilangan fokus. Di luar pertempuran, Bard adalah bintang percakapan yang sanggup meluluhkan penjaga galak atau membuka pintu bangsawan.',
      'Memainkan Bard terasa seperti jadi sutradara kecil di dalam cerita. Kamu bisa berperan sebagai penyair romantis, penjelajah cerewet yang penuh humor, atau musisi misterius yang selalu punya trik kejutan di balik lengan bajunya.',
    ],
    highlights: [
      'Bisa memberi “Inspirasi” agar lemparan dadu pasangan jadi jauh lebih mudah berhasil.',
      'Sangat luwes di luar pertempuran — jago bernegosiasi, menghibur, dan mencairkan suasana.',
      'Punya beragam mantra berguna mulai dari penyembuhan ringan sampai ilusi kreatif.',
    ],
    bestFor:
      'Kamu yang suka ngobrol seru di cerita, senang jadi pendukung yang bikin tim kompak, dan punya banyak ide unik.',
    storyExample:
      '“Aku memetik kecapi sambil menyanyikan lagu penyemangat — langkah pasangan langsung ringan dan bonus dadunya naik!”',
    comboTip: 'Seru dipasangkan dengan Elf, Tiefling, Halfling, Human, atau spesies apa pun yang kamu suka.',
    comboLine: 'seniman berkarisma yang menyihir suasana dengan musik dan kata-kata',
  },
  {
    id: 'cleric',
    name: 'Cleric',
    englishRole: 'Divine Priest',
    indoRole: 'Pendeta Cahaya',
    difficulty: 'Menengah',
    primaryAbility: 'Kebijaksanaan (WIS)',
    cardDiamonds: ['Heal', 'WIS', 'Perisai'],
    cardBullets: ['Sihir Sembuh', 'Pelindung Tim', 'Kuat Berzirah'],
    storyParagraphs: [
      'Para Cleric adalah perantara keajaiban — mereka tidak sekadar berdoa di kuil sunyi, melainkan membawa lentera harapan langsung ke reruntuhan gelap dan jalanan berbahaya. Kekuatan mereka lahir dari pengabdian pada kekuatan suci seperti cahaya fajar, alam semesta, kehidupan, atau keadilan.',
      'Berbeda dari bayangan pendeta lemah di cerita biasa, Cleric terlatih mengenakan zirah kokoh dan mengangkat perisai di samping pasangannya. Dengan satu sentuhan doa, luka parah bisa segera pulih; dengan satu seruan, pancaran cahaya emas sanggup mengusir bayangan dan makhluk gelap yang mengintai.',
      'Sebagai Cleric, kamu bisa menciptakan karakter yang hangat dan keibuan, tabib pengelana yang ramah, atau penjaga kuil penuh semangat yang tidak takut mengayunkan gada cahaya ketika kebaikan sedang diuji.',
    ],
    highlights: [
      'Ahli menyembuhkan luka dan menghapus efek buruk agar petualangan berdua selalu terasa aman.',
      'Bisa memancarkan cahaya suci untuk melemahkan monster gelap maupun roh jahat.',
      'Tidak rapuh seperti penyihir biasa karena bisa memakai zirah dan perisai kokoh.',
    ],
    bestFor:
      'Kamu yang suka peran penolong (healer), perhatian menjaga keselamatan tim, dan suka nuansa sihir cahaya yang hangat.',
    storyExample:
      '“Aku mengangkat liontin cahaya — luka pasangan langsung menutup sambil sinar emas mengusir bayangan di sekeliling kami.”',
    comboTip: 'Seru dipasangkan dengan Dwarf, Human, Dragonborn, Elf, atau spesies mana pun pilihanmu.',
    comboLine: 'penjaga cahaya yang setia menyembuhkan dan melindungi pasangan',
  },
  {
    id: 'druid',
    name: 'Druid',
    englishRole: 'Nature Priest',
    indoRole: 'Penjaga Alam',
    difficulty: 'Lanjutan',
    primaryAbility: 'Kebijaksanaan (WIS)',
    cardDiamonds: ['Alam', 'WIS', 'Hewan'],
    cardBullets: ['Berubah Hewan', 'Sihir Alam', 'Bisa Sembuh'],
    storyParagraphs: [
      'Jauh sebelum manusia membangun benteng batu, hutan purba, lautan, dan angin pegunungan sudah menyimpan sihirnya sendiri — dan para Druid adalah penjaga sekaligus sahabat akrab dari kekuatan kuno tersebut. Mereka mendengar bisikan dedaunan, memahami kegelisahan hewan liar, dan merasakan perubahan cuaca sebelum badai tiba.',
      'Hal paling ajaib dari seorang Druid adalah kemampuannya berubah wujud menjadi hewan sungguhan! Ketika pintu terkunci rapat, Druid bisa menjelma menjadi kucing atau burung hantu untuk menyelinap masuk; saat pertarungan memanas, ia bisa berubah menjadi serigala lincah atau beruang besar sambil tetap menguasai sihir tanaman dan penyembuhan.',
      'Karakter Druid sangat cocok bagi kamu yang ingin cerita penuh sentuhan magis alam. Kamu bisa menjadi penjaga hutan yang tenang, pengelana pencinta bintang dan bunga, atau sahabat satwa yang ceria dan selalu penasaran pada makhluk ajaib baru.',
    ],
    highlights: [
      'Bisa berubah wujud jadi rubah, serigala, beruang, atau burung untuk mengintai dan menjelajah.',
      'Menguasai sihir elemen alam seperti tanaman pengikat, angin, petir, serta sihir penyembuh.',
      'Sangat seru untuk mencari jalan kreatif di cerita, misalnya bicara dengan hewan sekitar.',
    ],
    bestFor:
      'Kamu yang mencintai binatang, suka nuansa alam fantasi, dan ingin tokoh yang serba bisa sekaligus menggemaskan.',
    storyExample:
      '“Aku berubah jadi rubah kecil untuk menyelinap lewat celah pagar, lalu mengintip peta di atas meja penjaga.”',
    comboTip: 'Seru dipasangkan dengan Elf, Gnome, Halfling, Human, atau spesies apa saja yang menarik hatimu.',
    comboLine: 'penjaga alam yang bisa menyihir elemen sekaligus berubah jadi hewan',
  },
  {
    id: 'fighter',
    name: 'Fighter',
    englishRole: 'Weapons Master',
    indoRole: 'Ahli Senjata',
    difficulty: 'Mudah',
    primaryAbility: 'Kekuatan (STR) / Kelincahan (DEX)',
    cardDiamonds: ['Mudah', 'STR', 'Serba'],
    cardBullets: ['Ahli Senjata', 'Zirah Kuat', 'Serang Cepat'],
    storyParagraphs: [
      'Dari ksatria pengawal istana, pendekar pengelana di jalan berdebu, hingga pemanah legendaris dari desa perbatasan — semua berawal dari jalur seorang Fighter. Mereka tidak mengandalkan keberuntungan atau perjanjian gaib, melainkan latihan bertahun-tahun, ketenangan pikiran, dan penguasaan senjata yang nyaris sempurna.',
      'Di medan petualangan, Fighter adalah sosok paling bisa diandalkan dalam kondisi apa pun. Saat musuh mengepung, mereka mampu membaca celah, memulihkan napas di tengah pertarungan, dan melancarkan rangkaian serangan cepat yang sering membalikkan keadaan dalam sekejap.',
      'Keindahan terbesar Fighter adalah kebebasan latar ceritanya. Kamu bisa berperan sebagai pengawal setia yang jatuh hati pada petualangan, mantan prajurit yang mencari kehidupan damai, atau petualang muda penuh tekad yang ingin mengukir namanya sendiri.',
    ],
    highlights: [
      'Paling ramah pemula karena aturannya jelas, simpel, dan langsung terasa kuat sejak awal.',
      'Bisa memulihkan stamina sendiri di tengah pertarungan dan melancarkan aksi ekstra saat genting.',
      'Cocok untuk konsep karakter apa saja: pengawal kerajaan, petualang bebas, sampai pemanah ulung.',
    ],
    bestFor:
      'Pemula yang ingin tokoh pahlawan klasik yang andal, mudah dipahami, dan selalu keren di setiap adegan laga.',
    storyExample:
      '“Aku menangkis cakaran monster memakai perisai, lalu langsung membalas dengan dua tebasan pedang beruntun!”',
    comboTip: 'Cocok dengan semua spesies — Human, Dragonborn, Dwarf, Elf, Orc, maupun Halfling.',
    comboLine: 'ahli senjata yang taktis, serba bisa, dan selalu sigap bertarung',
  },
  {
    id: 'monk',
    name: 'Monk',
    englishRole: 'Martial Artist',
    indoRole: 'Pendekar Bela Diri',
    difficulty: 'Menengah',
    primaryAbility: 'Kelincahan (DEX) & Kebijaksanaan (WIS)',
    cardDiamonds: ['Cepat', 'DEX', 'Bela'],
    cardBullets: ['Tangan Kosong', 'Lari Kencang', 'Tangkis Panah'],
    storyParagraphs: [
      'Di puncak biara berkabut atau perguruan rahasia di lembah terpencil, para Monk menghabiskan waktu menyelaraskan napas, pikiran, dan tubuh mereka. Mereka percaya bahwa senjata terhebat bukanlah baja mahal, melainkan energi murni yang sudah mengalir di dalam diri sendiri.',
      'Begitu pertarungan dimulai, Monk bergerak seperti embusan angin — berlari melintasi dinding, melompati rintangan tinggi, menangkap panah di udara, lalu melancarkan rentetan jurus tangan kosong secepat kedipan mata sebelum lawan sempat bereaksi.',
      'Karakter Monk tidak harus selalu serius dan pendiam! Kamu bisa memainkan murid perguruan yang penasaran melihat dunia luar pertama kalinya, pengelana ceria pencari makanan enak, atau pendekar tenang yang selalu menjaga keseimbangan tim.',
    ],
    highlights: [
      'Bisa melancarkan beberapa pukulan cepat dalam satu giliran dan langsung menghindar lincah.',
      'Kecepatan larinya jauh lebih kencang dibanding kelas lain, bahkan bisa menangkis panah musuh.',
      'Tidak bergantung pada peralatan mahal — tangan kosong pun sudah menjadi senjata mematikan.',
    ],
    bestFor:
      'Kamu yang suka gaya pendekar kungfu, karakter anime yang gesit, dan aksi melompat akrobatik yang dramatis.',
    storyExample:
      '“Aku menangkap anak panah di udara, melompati meja kayu, lalu melumpuhkan musuh dengan dua jurus cepat!”',
    comboTip: 'Seru dipasangkan dengan Elf, Human, Halfling, Goliath, atau spesies apa pun yang kamu suka.',
    comboLine: 'pendekar bela diri secepat angin yang bertarung penuh disiplin',
  },
  {
    id: 'paladin',
    name: 'Paladin',
    englishRole: 'Devout Warrior',
    indoRole: 'Ksatria Sumpah Suci',
    difficulty: 'Mudah',
    primaryAbility: 'Kekuatan (STR) & Karisma (CHA)',
    cardDiamonds: ['Kuat', 'STR', 'Cahaya'],
    cardBullets: ['Tebas Cahaya', 'Zirah Tebal', 'Sentuh Sembuh'],
    storyParagraphs: [
      'Paladin bukan sekadar prajurit biasa — mereka adalah ksatria yang mengangkat sebuah sumpah sakral dari lubuk hati terdalam, entah untuk melindungi orang yang dicintai, menjaga perdamaian, atau menentang kegelapan. Kekuatan keyakinan itulah yang berubah menjadi cahaya nyata di bilah pedang mereka.',
      'Di dalam petualangan, Paladin menghadirkan rasa aman yang luar biasa. Mereka sanggup berdiri paling depan menahan badai serangan dengan zirah berkilau, menyalurkan ledakan cahaya suci saat mengayunkan pedang, lalu langsung menyembuhkan luka pasangan cukup dengan sentuhan lembut.',
      'Karena hatinya tulus dan karismanya kuat, Paladin sering menjadi sosok yang dihormati banyak orang di cerita. Kamu bisa memerankan ksatria berhati lembut yang protektif, penjaga sumpah kuno yang puitis, atau pahlawan gagah dengan selera humor hangat.',
    ],
    highlights: [
      'Bisa menyalurkan ledakan cahaya suci ke tebasan pedang (Smite) saat menyerang musuh besar.',
      'Punya kemampuan menyembuhkan luka pasangan cukup dengan sentuhan tangan.',
      'Karismanya tinggi, sehingga sangat meyakinkan saat berbicara dengan bangsawan atau penduduk desa.',
    ],
    bestFor:
      'Kamu yang menyukai gaya pahlawan pelindung romantis — kuat di garis depan sekaligus lembut merawat pasangan.',
    storyExample:
      '“Pedangku berpendar emas saat menahan serangan naga, lalu aku genggam tangan pasangan agar lukanya pulih.”',
    comboTip: 'Seru dipasangkan dengan Dragonborn, Human, Dwarf, Tiefling, atau Elf.',
    comboLine: 'ksatria pelindung berzirah kokoh dengan tebasan cahaya dan penyembuhan',
  },
  {
    id: 'ranger',
    name: 'Ranger',
    englishRole: 'Primal Warrior',
    indoRole: 'Penjelajah & Pemburu',
    difficulty: 'Mudah',
    primaryAbility: 'Kelincahan (DEX) & Kebijaksanaan (WIS)',
    cardDiamonds: ['Panah', 'DEX', 'Lacak'],
    cardBullets: ['Pemanah Jitu', 'Jago Lacak', 'Sihir Alam'],
    storyParagraphs: [
      'Jauh di luar gerbang kota yang ramai, dunia menyimpan hutan berkabut, lembah misterius, dan monster yang mengintai di kegelapan. Para Ranger adalah penjaga perbatasan sekaligus penunjuk jalan ulung yang mengenal setiap jejak ranting patah, arah angin, dan rahasia alam liar.',
      'Dengan busur panah siap di tangan atau dua bilah pedang cepat di pinggang, Ranger mampu mendeteksi bahaya jauh sebelum tim lain menyadarinya. Mereka juga menguasai sedikit sihir alam praktis untuk menyamarkan jejak, mempertajam bidikan, atau menolong saat darurat.',
      'Bermain sebagai Ranger terasa seperti menjadi penjelajah epik dari kisah fantasi klasik. Kamu bisa berperan sebagai pemanah tenang berjubah hijau, pemburu harta yang tajam instingnya, atau pengelana berjiwa bebas yang selalu menemukan jalan rahasia tersembunyi.',
    ],
    highlights: [
      'Sangat andal dalam eksplorasi — tahu arah jalan, mengenali bahaya lebih awal, dan peka pada jejak.',
      'Bisa menyerang akurat dari kejauhan memakai busur panah, atau cepat memakai dua bilah pedang.',
      'Memiliki beberapa mantra alam praktis tanpa harus pusing mengelola banyak sihir.',
    ],
    bestFor:
      'Kamu yang suka karakter pemanah keren, senang bertualang di alam liar, dan ingin jadi pemandu jalan tim.',
    storyExample:
      '“Aku membaca jejak kaki di tanah berlumpur untuk melacak persembunyian monster, sambil menyiapkan panah cahaya.”',
    comboTip: 'Seru dipasangkan dengan Elf, Halfling, Human, Orc, atau spesies apa saja pilihanmu.',
    comboLine: 'penjelajah alam tajam indra yang akurat memanah dari kejauhan',
  },
  {
    id: 'rogue',
    name: 'Rogue',
    englishRole: 'Dexterous Expert',
    indoRole: 'Si Cerdik & Gesit',
    difficulty: 'Mudah',
    primaryAbility: 'Kelincahan (DEX)',
    cardDiamonds: ['Mudah', 'DEX', 'Senyap'],
    cardBullets: ['Jago Endap', 'Buka Kunci', 'Serang Telak'],
    storyParagraphs: [
      'Tidak semua rintangan bisa diselesaikan dengan adu otot — kadang yang dibutuhkan adalah langkah tanpa suara, jari yang cekatan, dan otak yang penuh akal. Itulah dunia para Rogue: para pemburu harta karun, mata-mata kerajaan, detektif jalanan, hingga petualang cerdik yang selalu selangkah lebih maju.',
      'Rogue bersinar terang di setiap momen eksplorasi maupun pertarungan. Mereka bisa memeriksa jebakan tersembunyi, membuka peti terkunci tanpa kunci aslinya, menyelinap ke balik bayangan, lalu melancarkan satu serangan telak tepat ketika perhatian musuh sedang teralihkan oleh pasanganmu.',
      'Jangan salah sangka — Rogue tidak harus selalu jadi pencuri nakal! Kamu bisa memainkan detektif pintar yang hobi memecahkan misteri, pemburu relik kuno yang ramah, atau petualang usil berhati emas yang selalu menyelamatkan keadaan lewat kecerdikannya.',
    ],
    highlights: [
      'Punya serangan kejutan (Sneak Attack) yang sangat kuat saat bekerja sama menyerang bareng pasangan.',
      'Paling banyak memiliki keahlian serba guna: mengendap, memanjat, mengamati, hingga membobol kunci.',
      'Mudah dipahami untuk pemula dan selalu punya momen keren saat memecahkan rahasia ruangan.',
    ],
    bestFor:
      'Pemula yang suka gaya main pintar, lincah, penuh rasa ingin tahu, dan senang membongkar harta karun atau rahasia.',
    storyExample:
      '“Aku menyelinap di balik bayangan pilar, menjinakkan jebakan lantai, lalu membuka peti harta tanpa suara.”',
    comboTip: 'Seru dipasangkan dengan Halfling, Elf, Tiefling, Gnome, atau spesies apa pun yang kamu mau.',
    comboLine: 'petualang cerdik dan senyap yang ahli mengendap serta membuka rahasia',
  },
  {
    id: 'sorcerer',
    name: 'Sorcerer',
    englishRole: 'Innate Magic-User',
    indoRole: 'Penyihir Bakat Alami',
    difficulty: 'Menengah',
    primaryAbility: 'Karisma (CHA)',
    cardDiamonds: ['Sihir', 'CHA', 'Bakat'],
    cardBullets: ['Sihir Bawaan', 'Ubah Mantra', 'Efek Dahsyat'],
    storyParagraphs: [
      'Ada orang yang harus belajar sihir puluhan tahun di perpustakaan, namun bagi Sorcerer, keajaiban sudah berdenyut di dalam darahnya sejak lahir. Bakat itu bisa berasal dari leluhur naga kuno, sentuhan badai bintang, atau kejadian ajaib langka yang mengubah hidup mereka selamanya.',
      'Karena sihir mengalir seperti napas sendiri, Sorcerer bisa membengkokkan aturan mantra dengan kemampuan “Metamagic” — memperjauh jangkauan sihir, merapalnya diam-diam tanpa suara, atau menggandakan satu mantra agar langsung mengenai dua musuh sekaligus.',
      'Latar belakang Sorcerer sangat menarik untuk drama cerita! Kamu bisa memerankan tokoh yang baru mulai menyadari kekuatan ajaib tersembunyinya, pewaris darah naga yang anggun, atau petualang berjiwa hangat yang sihirnya kadang ikut memercik saat sedang gembira.',
    ],
    highlights: [
      'Bisa memodifikasi mantra sesuka hati (Metamagic), misalnya membuat satu sihir mengenai dua musuh sekaligus.',
      'Daftar mantranya lebih ringkas dibanding Wizard, jadi lebih cepat dihafal saat bermain.',
      'Karismanya tinggi sehingga tetap mempesona saat berdialog di dalam cerita.',
    ],
    bestFor:
      'Kamu yang ingin karakter penyihir elegan dan spektakuler dengan kekuatan bawaan yang terasa dramatis.',
    storyExample:
      '“Percikan emas menyala otomatis di jemariku — aku gandakan kilatan cahaya agar menghalau dua musuh sekaligus!”',
    comboTip: 'Seru dipasangkan dengan Tiefling, Dragonborn, Elf, Human, atau spesies apa saja pilihanmu.',
    comboLine: 'penyihir berbakat alami dengan ledakan mantra yang memukau',
  },
  {
    id: 'warlock',
    name: 'Warlock',
    englishRole: 'Otherworldly Occultist',
    indoRole: 'Penyihir Perjanjian',
    difficulty: 'Menengah',
    primaryAbility: 'Karisma (CHA)',
    cardDiamonds: ['Sihir', 'CHA', 'Misteri'],
    cardBullets: ['Sinar Energi', 'Cepat Pulih', 'Kisah Unik'],
    storyParagraphs: [
      'Setiap Warlock menyimpan sebuah rahasia besar: suatu hari di masa lalu, mereka menjalin perjanjian magis dengan sosok luar biasa dari alam lain — bisa berupa Ratu Peri dari hutan cahaya, makhluk bintang purba, hingga penguasa bayangan kuno. Sebagai imbalan atas rasa ingin tahu atau janji tertentu, mereka dianugerahi kekuatan sihir unik.',
      'Di medan petualangan, Warlock mengandalkan berkas energi mistis yang selalu siap ditembakkan kapan saja, ditambah mantra-mantra kuat yang energinya cepat pulih cukup dengan istirahat singkat. Gaya mainnya ringkas, praktis, namun selalu terasa dramatis.',
      'Hal paling seru dari Warlock adalah hubungan ceritanya dengan sang pemberi kekuatan! Bersama GM, sosok pelindung misterius itu bisa sesekali mengirim bisikan petunjuk, mimpi unik, atau misi rahasia yang bikin kisah petualangan berdua makin menegangkan.',
    ],
    highlights: [
      'Memiliki tembakan energi andalan (Eldritch Blast) yang selalu siap dipakai tanpa takut kehabisan.',
      'Energi mantranya langsung pulih penuh hanya dengan istirahat sebentar di tengah perjalanan.',
      'Memberi bumbu latar cerita yang seru dan misterius untuk dieksplorasi bareng GM.',
    ],
    bestFor:
      'Kamu yang menyukai nuansa fantasi gelap, misterius, dramatis, dan gaya sihir yang simpel namun bertenaga.',
    storyExample:
      '“Cincin perjanjianku berpendar ungu, lalu berkas energi melesat mendorong penjaga bayangan menjauh dari pasangan!”',
    comboTip: 'Seru dipasangkan dengan Tiefling, Elf, Human, Gnome, atau spesies mana pun.',
    comboLine: 'penyihir misterius berbalut kekuatan kuno yang penuh kejutan',
  },
  {
    id: 'wizard',
    name: 'Wizard',
    englishRole: 'Scholarly Magic-User',
    indoRole: 'Penyihir Cendekia',
    difficulty: 'Lanjutan',
    primaryAbility: 'Kecerdasan (INT)',
    cardDiamonds: ['Sihir', 'INT', 'Buku'],
    cardBullets: ['Mantra Luas', 'Pecah Misteri', 'Bola Api'],
    storyParagraphs: [
      'Bagi seorang Wizard, sihir adalah ilmu pengetahuan paling indah di seluruh semesta. Dengan ketekunan luar biasa, mereka mempelajari simbol rune kuno, merangkai rumus cahaya, dan mencatat setiap mantra berharga di dalam buku sihir pribadi yang mereka jaga seperti harta paling mahal.',
      'Hasil kerja keras itu membuat Wizard punya koleksi mantra paling lengkap dibandingkan siapa pun. Butuh menerangi gua gelap? Ada. Butuh menerjemahkan bahasa kuno, menciptakan tameng tak kasat mata, terbang melintasi jurang, atau melepaskan bola api dahsyat? Buku mantra Wizard punya jawabannya.',
      'Kamu bisa membentuk Wizard menjadi sosok cendekiawan muda yang antusias menjelajahi reruntuhan baru, penyihir kutu buku yang manis tapi jenius saat genting, atau peneliti bintang misterius yang selalu terpesona oleh artefak magis.',
    ],
    highlights: [
      'Punya solusi sihir untuk hampir segala rintangan: menerangi gua, membuka gerbang sihir, hingga terbang.',
      'Sangat cerdas untuk memecahkan teka-teki, membaca prasasti tua, dan meneliti artefak langka.',
      'Bisa terus mempelajari mantra baru yang ditemukan sepanjang petualangan.',
    ],
    bestFor:
      'Kamu yang suka banyak pilihan sihir keren, senang membaca misteri dunia, dan ingin jadi ahli strategi tim.',
    storyExample:
      '“Aku membuka buku mantraku untuk menerjemahkan rune kuno di dinding dan memanggil lentera sihir melayang.”',
    comboTip: 'Seru dipasangkan dengan Gnome, Elf, Human, Tiefling, atau bahkan Orc terpelajar!',
    comboLine: 'penyihir terpelajar dengan koleksi mantra luas untuk segala situasi',
  },
];

const SPECIES_DATA: SpeciesGuideItem[] = [
  {
    id: 'dragonborn',
    name: 'Dragonborn',
    indoTag: 'Keturunan Naga',
    sizeAndSenses: 'Ukuran Sedang · Penglihatan Gelap',
    cardDiamonds: ['Naga', 'Elemen', 'Gelap'],
    cardBullets: ['Napas Elemen', 'Tahan Elemen', 'Lihat di Gelap'],
    storyParagraphs: [
      'Konon di zaman purba, leluhur bangsa Dragonborn menetas langsung dari telur para naga agung — baik naga metalik berkilau emas dan perak maupun naga kromatik berwarna api dan safir. Warisan mulia itu tampak nyata pada sisik indah, postur tegap, serta sorot mata penuh wibawa mereka.',
      'Di balik penampilannya yang megah, Dragonborn sangat menjunjung tinggi kehormatan, kesetiaan, dan ikatan keluarga. Begitu mereka menganggap seseorang sebagai sahabat atau pasangan seperjalanan, mereka akan menjaganya sepenuh hati dan tak pernah ingkar janji.',
      'Dalam petualangan, warisan naga di tubuh mereka benar-benar hidup: mereka bisa menyemburkan napas api, es, atau petir di saat kritis, lebih kebal terhadap elemen yang sama, dan tetap tajam melihat meski berada di lorong gua yang gelap.',
    ],
    highlights: [
      'Bisa menyemburkan napas elemen (api, es, petir, atau asam) langsung ke arah musuh!',
      'Tubuhnya secara alami lebih kebal terhadap jenis elemen yang sama dengan garis naganya.',
      'Memiliki penglihatan gelap sehingga tetap awas saat memasuki gua atau reruntuhan redup.',
    ],
    vibe: 'Gagah, berwibawa, setia pada janji, dan selalu tampak megah di setiap adegan.',
    storyExample:
      '“Sisik emasku berkilat saat aku mengembuskan semburan cahaya api untuk mengusir gerombolan kelelawar gua!”',
    comboTip: 'Bebas dipasangkan dengan kelas apa saja — favorit untuk Paladin, Barbarian, Fighter, atau Sorcerer.',
    comboAdjective: 'Dragonborn bersisik gagah',
  },
  {
    id: 'dwarf',
    name: 'Dwarf',
    indoTag: 'Kurcaci Penempa',
    sizeAndSenses: 'Ukuran Sedang · Penglihatan Gelap Jauh',
    cardDiamonds: ['Tangguh', 'HP+', 'Gelap'],
    cardBullets: ['Nyawa Tebal', 'Tahan Racun', 'Gelap 120ft'],
    storyParagraphs: [
      'Legenda menceritakan bahwa bangsa Dwarf dibentuk langsung dari jantung bumi dan pegunungan oleh dewa penempa di awal zaman. Kota-kota megah mereka terpahat di dalam tebing batu raksasa, dipenuhi cahaya tungku emas, jembatan megah, dan karya seni logam yang tak tertandingi.',
      'Meski tubuhnya lebih pendek dan padat, daya tahan seorang Dwarf sekuat gunung tempat mereka berasal. Mereka tidak mudah goyah oleh racun, kelelahan, maupun ancaman besar, dan mata mereka mampu menembus kegelapan lorong bawah tanah jauh lebih dalam daripada kebanyakan bangsa lain.',
      'Di luar kisah epik tentang pandai besi dan tambang kuno, Dwarf dikenal sebagai sahabat paling hangat dan setia. Mereka menyukai tawa keras, hidangan hangat, dan tradisi menghargai janji seumur hidup.',
    ],
    highlights: [
      'Memiliki ekstra nyawa (HP) bawaan sehingga lebih kuat bertahan di pertarungan panjang.',
      'Secara alami tahan terhadap racun dan bisa merasakan getaran di lantai batu (Tremorsense).',
      'Penglihatan gelapnya sangat jauh (hingga 120 kaki), paling unggul untuk menjelajahi lorong bawah tanah.',
    ],
    vibe: 'Setia kawan, hangat pada sahabat, keras kepala, dan paling bisa diandalkan saat genting.',
    storyExample:
      '“Racun dari jebakan pintu sama sekali tidak mempanku — aku justru melihat celah rahasia jauh di ujung lorong gelap.”',
    comboTip: 'Bebas semua kelas — sangat cocok untuk Cleric, Fighter, Barbarian, Paladin, maupun Wizard.',
    comboAdjective: 'Dwarf tangguh berhati baja',
  },
  {
    id: 'elf',
    name: 'Elf',
    indoTag: 'Peri Anggun',
    sizeAndSenses: 'Ukuran Sedang · Penglihatan Gelap',
    cardDiamonds: ['Anggun', 'Indra', 'Gelap'],
    cardBullets: ['Indra Tajam', 'Kebal Pesona', 'Bakat Keturunan'],
    storyParagraphs: [
      'Elf adalah bangsa anggun berumur ratusan tahun yang rasa ingin tahunya menuntun mereka menjelajahi hutan abadi, menara bintang, hingga alam-alam penuh keajaiban. Telinga runcing, langkah ringan, dan sorot mata jernih mereka memancarkan nuansa magis yang langsung terasa begitu mereka hadir.',
      'Karena terhubung erat dengan alam sihir, Elf tidak tidur seperti manusia biasa — mereka cukup bermeditasi tenang selama empat jam sambil mengenang potongan kisah indah dari masa lalu. Mereka pun sulit terpengaruh sihir pemikat dan memiliki indra pengamatan yang sangat tajam.',
      'Kamu juga bebas memilih warna garis keturunan Elf-mu: High Elf yang dekat dengan sihir buku dan cahaya, Wood Elf yang lincah menyatu dengan pepohonan, atau Drow yang memikat dengan kemampuan melihat jauh di kegelapan.',
    ],
    highlights: [
      'Indra pengamatan tajam sehingga lebih mudah menyadari bahaya tersembunyi atau detail kecil.',
      'Sulit dipengaruhi sihir pesona, tidak bisa ditidurkan secara magis, dan cukup meditasi 4 jam.',
      'Mendapat bakat sihir kecil atau langkah lebih cepat tergantung garis keturunan Elf yang dipilih.',
    ],
    vibe: 'Anggun, tenang, penuh wibawa, dan terasa sangat magis dalam dunia fantasi.',
    storyExample:
      '“Telingaku menangkap gemerisik dedaunan dari jauh — aku langsung memberi isyarat pelan sebelum musuh mendekat.”',
    comboTip: 'Bebas semua kelas — populer untuk Ranger, Wizard, Rogue, Bard, Druid, maupun Paladin.',
    comboAdjective: 'Elf anggun berindra tajam',
  },
  {
    id: 'gnome',
    name: 'Gnome',
    indoTag: 'Si Mungil Penemu',
    sizeAndSenses: 'Ukuran Kecil · Penglihatan Gelap',
    cardDiamonds: ['Mungil', 'Cerdas', 'Ilusi'],
    cardBullets: ['Kebal Sihir', 'Penemu Cerdik', 'Lihat di Gelap'],
    storyParagraphs: [
      'Lahir dari berkah dewa penemuan, ilusi, dan rahasia bawah tanah, bangsa Gnome adalah makhluk mungil yang pikirannya selalu menyala oleh rasa ingin tahu. Rumah mereka biasanya penuh buku sketsa, jam mekanik kecil, kristal berpendar, dan eksperimen unik yang tak pernah berhenti.',
      'Jangan remehkan tubuh kecil mereka! Otak Gnome yang luar biasa cerdik membuat mereka sangat sulit dikelabui oleh sihir pengendali pikiran, ilusi jahat, maupun kutukan mental. Mereka sering menjadi orang pertama yang menyadari trik tersembunyi di sebuah ruangan misterius.',
      'Dalam petualangan berdua, karakter Gnome membawa keceriaan dan kejutan manis. Mereka bisa mengobrol dengan hewan hutan kecil atau merakit mainan mekanik lucu yang diam-diam menyelamatkan situasi genting.',
    ],
    highlights: [
      'Pikirannya luar biasa kuat melawan sihir pengendali, ilusi jahat, maupun mantra penipu.',
      'Bisa membuat mainan mekanik lucu atau trik ilusi ringan untuk membantu di cerita.',
      'Bisa melihat dalam kegelapan dan mudah menyelinap ke ruang sempit karena bertubuh mungil.',
    ],
    vibe: 'Jenaka, penuh semangat, kreatif, dan selalu punya cara tak terduga memecahkan masalah.',
    storyExample:
      '“Sihir hipnotis penyihir jahat langsung mental! Aku malah memunculkan ilusi suara gemerincing untuk mengalihkan perhatiannya.”',
    comboTip: 'Bebas semua kelas — super cocok untuk Wizard, Rogue, Bard, atau Druid mungil yang menggemaskan.',
    comboAdjective: 'Gnome mungil penuh akal',
  },
  {
    id: 'goliath',
    name: 'Goliath',
    indoTag: 'Keturunan Raksasa',
    sizeAndSenses: 'Ukuran Sedang (Tinggi) · Langkah Cepat',
    cardDiamonds: ['Tinggi', 'Cepat', 'Raksasa'],
    cardBullets: ['Langkah Cepat', 'Angkat Berat', 'Bakat Raksasa'],
    storyParagraphs: [
      'Di puncak gunung berawan tempat angin membeku dan hanya makhluk paling tangguh yang sanggup bertahan, tinggallah bangsa Goliath — keturunan jauh para raksasa kuno. Tubuh mereka menjulang tinggi, langkahnya lebar dan cepat, serta kulitnya kerap dihiasi corak alami seperti batu atau embun es.',
      'Hidup di alam pegunungan mengajarkan Goliath untuk mencintai tantangan yang adil dan saling menjaga dengan erat. Mereka tidak menyukai kecurangan, selalu bangga melampaui batas diri sendiri, dan menjadi sosok pertama yang sigap mengangkat batu runtuhan atau memanggul rekan yang terluka.',
      'Setiap Goliath juga mewarisi sentuhan kekuatan dari salah satu garis raksasa — seperti melangkah menembus kabut sekejap (Cloud), memanggil hawa dingin es (Frost), menyalakan bara api (Fire), atau mengeraskan tubuh bagai batu (Stone).',
    ],
    highlights: [
      'Kecepatan berjalan lebih kencang dan sanggup mengangkat atau mendorong beban luar biasa berat.',
      'Memiliki bakat bawaan raksasa pilihanmu: teleportasi kabut, pukulan es/api, atau menahan luka sekeras batu.',
      'Sekali sehari bahkan bisa membesarkan tubuhnya sementara jadi seukuran raksasa sungguhan!',
    ],
    vibe: 'Tinggi gagah, berhati besar, kompetitif sehat, dan jadi pelindung paling mencolok.',
    storyExample:
      '“Dengan satu dorongan, aku menggeser batu runtuhan yang menghalangi gua agar pasangan bisa lewat dengan aman.”',
    comboTip: 'Bebas semua kelas — keren untuk Barbarian, Fighter, Paladin, Monk, atau Cleric.',
    comboAdjective: 'Goliath bertubuh menjulang',
  },
  {
    id: 'halfling',
    name: 'Halfling',
    indoTag: 'Si Mungil Hoki',
    sizeAndSenses: 'Ukuran Kecil · Super Beruntung',
    cardDiamonds: ['Mungil', 'Hoki', 'Berani'],
    cardBullets: ['Ulang Angka 1', 'Anti Takut', 'Lincah Selip'],
    storyParagraphs: [
      'Bangsa Halfling mencintai hal-hal sederhana yang menghangatkan hati: rumah perbukitan yang nyaman, roti hangat baru keluar dari oven, obrolan akrab, dan cerita perjalanan di tepi perapian. Namun di balik sisi manis itu, banyak Halfling menyimpan jiwa petualang besar yang ingin melihat keajaiban dunia luar.',
      'Meski tubuhnya mungil, keberanian Halfling tidak kalah dari ksatria tertinggi sekalipun. Mereka sulit dibuat gentar oleh monster menyeramkan, lincah menyelinap di sela keramaian, dan selalu cepat akrab dengan penduduk lokal di desa mana pun.',
      'Hal yang paling melegenda dari Halfling adalah keberuntungan ajaib mereka! Entah bagaimana caranya, batu yang hampir jatuh selalu meleset, dan saat dadumu keluar angka 1 yang kocak, Halfling langsung mendapat kesempatan lempar ulang.',
    ],
    highlights: [
      'Super Hoki! Setiap kali lempar dadu keluar angka 1 (gagal kocak), langsung boleh lempar ulang!',
      'Berhati pemberani — sangat sulit dibuat ketakutan oleh monster seram sekalipun.',
      'Lincah menyelinap di sela keramaian dan bisa bersembunyi di balik teman yang lebih tinggi.',
    ],
    vibe: 'Ceria, optimis, menggemaskan, dan selalu membawa keberuntungan di momen tak terduga.',
    storyExample:
      '“Dadu sempat keluar 1, tapi berkat hoki Halfling aku lempar ulang — langsung keluar 18 dan lolos dari jebakan!”',
    comboTip: 'Bebas semua kelas — asyik untuk Rogue, Bard, Ranger, Monk, atau bahkan Barbarian mungil!',
    comboAdjective: 'Halfling ceria penuh hoki',
  },
  {
    id: 'human',
    name: 'Human',
    indoTag: 'Manusia Serba Bisa',
    sizeAndSenses: 'Ukuran Sedang / Kecil · Ekstra Bakat',
    cardDiamonds: ['Luwes', 'Bakat+', 'Tekad'],
    cardBullets: ['Ekstra Skill', 'Bakat Awal', 'Pantang Menyerah'],
    storyParagraphs: [
      'Di antara bangsa abadi bertelinga runcing dan keturunan naga bersisik emas, manusia mungkin tampak paling sederhana — namun justru keberagaman dan semangat merekalah yang membuat seluruh dunia terus bergerak. Manusia ditemukan di kota pelabuhan, desa sunyi, padang pasir, hingga menara penyihir tertinggi.',
      'Karena usia mereka jauh lebih singkat dibanding Elf atau Dwarf, manusia menjalani hidup dengan penuh gairah, rasa ingin tahu, dan tekad pantang menyerah. Mereka cepat belajar, mudah beradaptasi, dan berani bermimpi besar meski tantangan tampak mustahil.',
      'Bagi pemain baru, Human adalah kanvas cerita paling bebas! Tanpa terikat stereotip tertentu, kamu bisa membentuk karakter manusia seperti apa pun yang dekat di hatimu — dengan bonus bakat ekstra dan semangat pantang menyerah yang siap menyelamatkan lemparan dadu penting.',
    ],
    highlights: [
      'Paling fleksibel — langsung mendapat 1 keahlian tambahan serta 1 bakat spesial ekstra sejak level 1.',
      'Punya semangat “Pantang Menyerah” (Heroic Inspiration) yang memberi kesempatan lempar ulang dadu penting setiap hari.',
      'Paling mudah dibayangkan sifat dan ceritanya untuk pemain yang baru pertama kali main D&D.',
    ],
    vibe: 'Mudah diikuti, luwes, penuh ambisi baik, dan cocok masuk ke kisah fantasi apa saja.',
    storyExample:
      '“Di saat genting aku memakai tekad pantang menyerah untuk melempar ulang dadu dan akhirnya berhasil membujuk kapten kapal!”',
    comboTip: 'Cocok 100% dengan seluruh 12 kelas — pilihan paling aman dan fleksibel untuk pemula.',
    comboAdjective: 'Human serba bisa',
  },
  {
    id: 'orc',
    name: 'Orc',
    indoTag: 'Pengelana Tangguh',
    sizeAndSenses: 'Ukuran Sedang · Penglihatan Gelap Jauh',
    cardDiamonds: ['Kuat', 'Tahan', 'Gelap'],
    cardBullets: ['Anti Tumbang', 'Lari Pelindung', 'Gelap 120ft'],
    storyParagraphs: [
      'Bangsa Orc adalah pengelana legendaris yang dianugerahi daya tahan tubuh luar biasa untuk menaklukkan padang rumput luas, gua raksasa, hingga samudra berbadai. Taring khas dan postur tegap mereka menjadi simbol ketangguhan dan keberanian yang diwariskan turun-temurun.',
      'Dalam tradisi Orc, ikatan persaudaraan dan melindungi teman seperjalanan adalah kehormatan tertinggi. Saat bahaya muncul mendadak, mereka bisa langsung melesat maju dengan dorongan adrenalin sambil melindungi diri, dan mata mereka mampu melihat sangat jauh di malam gulita.',
      'Keajaiban tekad Orc paling terasa di momen paling dramatis: ketika hantaman besar seharusnya membuat mereka pingsan, semangat membara di dada Orc membuat mereka tetap tegak berdiri di 1 HP agar bisa melindungi pasangan dan membalikkan keadaan.',
    ],
    highlights: [
      'Pantang tumbang! Saat HP hampir habis menjadi 0, Orc bisa langsung bertahan tetap berdiri di 1 HP!',
      'Bisa melesat maju dengan cepat sambil langsung memperoleh perisai stamina sementara.',
      'Memiliki penglihatan gelap sangat jauh (120 kaki) sehingga tetap tajam di malam gulita.',
    ],
    vibe: 'Pemberani, setia, penuh energi, dan selalu berdiri paling kokoh saat situasi gawat.',
    storyExample:
      '“Meski serangan bos hampir menjatuhkanku, semangat Orc membuatku tetap tegak di 1 HP dan balik menyerang!”',
    comboTip: 'Bebas semua kelas — seru untuk Barbarian, Fighter, Paladin, Ranger, maupun Cleric.',
    comboAdjective: 'Orc pemberani pantang tumbang',
  },
  {
    id: 'tiefling',
    name: 'Tiefling',
    indoTag: 'Keturunan Alam Bawah',
    sizeAndSenses: 'Ukuran Sedang / Kecil · Penglihatan Gelap',
    cardDiamonds: ['Tanduk', 'Sihir', 'Gelap'],
    cardBullets: ['Mantra Bawaan', 'Tahan Elemen', 'Lihat di Gelap'],
    storyParagraphs: [
      'Tiefling mudah dikenali dari penampilan mereka yang memikat dan penuh karakter: sepasang tanduk melengkung indah, ekor ramping, mata berkilau unik, serta kulit dengan nuansa hangat hingga lavender atau arang. Ciri khas itu adalah jejak warisan kuno dari Alam Bawah yang mengalir jauh di garis keturunan mereka.',
      'Meski orang asing kadang sempat salah sangka pada penampilan mereka yang misterius, hati dan pilihan hidup Tiefling sepenuhnya milik mereka sendiri! Banyak Tiefling tumbuh menjadi sosok paling setia, lembut, jenaka, dan berani membela siapa saja yang diperlakukan tidak adil.',
      'Warisan kuno itu juga memberi mereka hadiah istimewa sejak awal: ketahanan alami terhadap elemen seperti api atau racun, penglihatan di kegelapan, serta beberapa mantra bawaan keren yang bikin setiap kemunculan mereka terasa memukau.',
    ],
    highlights: [
      'Langsung mendapat mantra bawaan keren sejak awal (seperti efek dramatis, api, atau bayangan).',
      'Secara alami tahan terhadap elemen tertentu (api, racun, atau energi gelap sesuai garis keturunan).',
      'Bisa melihat dalam gelap dan penampilannya sangat ikonik untuk diilustrasikan sebagai karakter.',
    ],
    vibe: 'Misterius, memikat, nyentrik, dan keren untuk cerita penuh pesona atau drama.',
    storyExample:
      '“Api obor tidak melukaiku sedikit pun — aku justru memanggil cahaya ungu untuk menerangi pintu rahasia.”',
    comboTip: 'Bebas semua kelas — sangat populer untuk Warlock, Sorcerer, Bard, Rogue, maupun Paladin.',
    comboAdjective: 'Tiefling misterius bertanduk',
  },
];

interface CharacterSpeciesGuideProps {
  onBack: () => void;
}

export function CharacterSpeciesGuide({ onBack }: CharacterSpeciesGuideProps) {
  const [activeTab, setActiveTab] = useState<GuideTab>('classes');
  const [selectedDetail, setSelectedDetail] = useState<{ tab: GuideTab; id: GuideArtId } | null>(null);
  const savedScrollRef = useRef<Record<GuideTab, number>>({ classes: 0, species: 0 });
  const openedCardIdRef = useRef<GuideArtId | null>(null);
  const pendingRestoreRef = useRef<{ tab: GuideTab; y: number; scrollToId?: GuideArtId } | null>(null);

  const openDetail = (tab: GuideTab, id: GuideArtId) => {
    if (!selectedDetail) {
      savedScrollRef.current[tab] =
        window.scrollY || document.documentElement.scrollTop || 0;
      openedCardIdRef.current = id;
    }
    setSelectedDetail({ tab, id });
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const closeDetail = () => {
    const targetTab = selectedDetail?.tab || activeTab;
    const pagedToDifferentCard =
      selectedDetail && openedCardIdRef.current && selectedDetail.id !== openedCardIdRef.current
        ? selectedDetail.id
        : undefined;
    pendingRestoreRef.current = {
      tab: targetTab,
      y: savedScrollRef.current[targetTab] || 0,
      scrollToId: pagedToDifferentCard,
    };
    openedCardIdRef.current = null;
    setActiveTab(targetTab);
    setSelectedDetail(null);
  };

  useLayoutEffect(() => {
    if (selectedDetail !== null) return;
    const pending = pendingRestoreRef.current;
    if (!pending || pending.tab !== activeTab) return;
    pendingRestoreRef.current = null;

    const applyRestore = () => {
      if (pending.scrollToId) {
        const cardEl = document.querySelector<HTMLElement>(
          `[data-guide-card-id="${pending.scrollToId}"]`
        );
        if (cardEl) {
          cardEl.scrollIntoView({ block: 'center', behavior: 'auto' });
          return;
        }
      }
      window.scrollTo({ top: pending.y, behavior: 'auto' });
    };

    applyRestore();
    const raf = window.requestAnimationFrame(applyRestore);
    return () => window.cancelAnimationFrame(raf);
  }, [selectedDetail, activeTab]);

  useBackHandler(Boolean(selectedDetail), closeDetail, 20);

  const switchTab = (tab: GuideTab) => {
    savedScrollRef.current[activeTab] =
      window.scrollY || document.documentElement.scrollTop || 0;
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // =========================================================
  // DEDICATED DETAIL PAGE (When a gallery card is tapped)
  // =========================================================
  if (selectedDetail) {
    if (selectedDetail.tab === 'classes') {
      const idx = CLASSES_DATA.findIndex((c) => c.id === selectedDetail.id);
      const cls = CLASSES_DATA[idx >= 0 ? idx : 0];
      const prev = CLASSES_DATA[(idx - 1 + CLASSES_DATA.length) % CLASSES_DATA.length];
      const next = CLASSES_DATA[(idx + 1) % CLASSES_DATA.length];

      return (
        <div className="tut-shell guide-shell">
          <header className="tut-top-bar">
            <button
              type="button"
              className="tut-back-btn"
              aria-label="Kembali ke Galeri Kelas"
              onClick={closeDetail}
            >
              <span aria-hidden="true" style={{ fontSize: 18, lineHeight: 1 }}>
                ‹
              </span>
              <span>Kelas</span>
            </button>

            <div className="tut-top-center">
              <div className="font-deco gold-text tut-brand-title">{cls.name.toUpperCase()}</div>
              <div className="font-cz tut-brand-sub">{cls.indoRole}</div>
            </div>

            <div style={{ width: 48 }} aria-hidden="true" />
          </header>

          <main className="guide-detail-main">
            <article className="guide-detail-page">
              {/* Hero Illustration Frame */}
              <div className="guide-detail-hero-card">
                <GuideIllustration id={cls.id} size="hero" />
                <div className="guide-seam-diamond is-hero" aria-hidden="true">
                  <span />
                </div>

                {/* Arang + Emas Summary Header */}
                <div className="guide-detail-parchment-head">
                  <h1 className="font-deco guide-detail-name">{cls.name}</h1>
                  <p className="font-lore guide-detail-sub">
                    “{cls.indoRole} · {cls.englishRole}”
                  </p>

                  <div className="guide-detail-diamonds">
                    <div className="guide-diamond-tile is-lg">
                      <span>{cls.difficulty}</span>
                    </div>
                    <div className="guide-diamond-tile is-lg">
                      <span>{cls.cardDiamonds[1]}</span>
                    </div>
                    <div className="guide-diamond-tile is-lg">
                      <span>{cls.cardDiamonds[2]}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Quick Meta Strip */}
              <div className="tut-panel guide-meta-strip">
                <div>
                  <span className="guide-detail-label">Tingkat Pemula</span>
                  <strong>{cls.difficulty}</strong>
                </div>
                <div>
                  <span className="guide-detail-label">Kekuatan Utama</span>
                  <strong>{cls.primaryAbility}</strong>
                </div>
              </div>

              {/* 3-Paragraph Story & Background */}
              <section className="tut-panel guide-story-section">
                <h2 className="orn-divider" style={{ marginBottom: 12 }}>
                  KISAH &amp; LATAR BELAKANG
                </h2>
                <div className="guide-story-paragraphs">
                  {cls.storyParagraphs.map((para, pIdx) => (
                    <p key={pIdx} className="font-lore guide-story-lead">
                      {pIdx === 0 ? (
                        <>
                          <span className="gm-dropcap">{para.charAt(0)}</span>
                          {para.slice(1)}
                        </>
                      ) : (
                        para
                      )}
                    </p>
                  ))}
                </div>
              </section>

              {/* 3 Key Highlights */}
              <section className="tut-panel guide-story-section">
                <h2 className="orn-divider" style={{ marginBottom: 12 }}>
                  3 KELEBIHAN UTAMA
                </h2>
                <div className="tut-card-stack" style={{ gap: 10 }}>
                  {cls.highlights.map((h) => (
                    <div key={h} className="tut-reassure-row">
                      <span className="dia" style={{ marginTop: 6 }} />
                      <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.55, color: 'var(--text)' }}>
                        {h}
                      </p>
                    </div>
                  ))}
                </div>
              </section>

              {/* Who it fits + Example */}
              <section className="tut-panel guide-story-section">
                <div className="guide-detail-block">
                  <div className="guide-detail-label">Cocok untuk kamu yang...</div>
                  <p>{cls.bestFor}</p>
                </div>

                <div className="guide-quote-box font-lore" style={{ marginTop: 12 }}>
                  <span className="guide-quote-kicker font-cz">CONTOH AKSI DI CERITA</span>
                  <div>{cls.storyExample}</div>
                </div>

                <p style={{ margin: '12px 0 0', fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.5 }}>
                  <strong style={{ color: 'var(--gold-light)' }}>Tips kombinasi:</strong> {cls.comboTip}
                </p>
              </section>

              {/* Back to Classes List + Navigation */}
              <button
                type="button"
                className="guide-pick-btn is-detail"
                onClick={closeDetail}
              >
                <ArrowLeft size={15} /> KEMBALI KE DAFTAR KELAS
              </button>

              <div className="guide-pager-row">
                <button
                  type="button"
                  className="guide-pager-btn"
                  onClick={() => openDetail('classes', prev.id)}
                >
                  <span className="guide-pager-kicker">‹ Sebelumnya</span>
                  <strong>{prev.name}</strong>
                </button>
                <button
                  type="button"
                  className="guide-pager-btn is-right"
                  onClick={() => openDetail('classes', next.id)}
                >
                  <span className="guide-pager-kicker">Berikutnya ›</span>
                  <strong>{next.name}</strong>
                </button>
              </div>
            </article>
          </main>
        </div>
      );
    }

    // Species Detail Page
    const idx = SPECIES_DATA.findIndex((s) => s.id === selectedDetail.id);
    const sp = SPECIES_DATA[idx >= 0 ? idx : 0];
    const prev = SPECIES_DATA[(idx - 1 + SPECIES_DATA.length) % SPECIES_DATA.length];
    const next = SPECIES_DATA[(idx + 1) % SPECIES_DATA.length];

    return (
      <div className="tut-shell guide-shell">
        <header className="tut-top-bar">
          <button
            type="button"
            className="tut-back-btn"
            aria-label="Kembali ke Galeri Spesies"
            onClick={closeDetail}
          >
            <span aria-hidden="true" style={{ fontSize: 18, lineHeight: 1 }}>
              ‹
            </span>
            <span>Spesies</span>
          </button>

          <div className="tut-top-center">
            <div className="font-deco gold-text tut-brand-title">{sp.name.toUpperCase()}</div>
            <div className="font-cz tut-brand-sub">{sp.indoTag}</div>
          </div>

          <div style={{ width: 48 }} aria-hidden="true" />
        </header>

        <main className="guide-detail-main">
          <article className="guide-detail-page">
            {/* Hero Illustration Frame */}
            <div className="guide-detail-hero-card">
              <GuideIllustration id={sp.id} size="hero" />
              <div className="guide-seam-diamond is-hero" aria-hidden="true">
                <span />
              </div>

              <div className="guide-detail-parchment-head">
                <h1 className="font-deco guide-detail-name">{sp.name}</h1>
                <p className="font-lore guide-detail-sub">“{sp.indoTag}”</p>

                <div className="guide-detail-diamonds">
                  {sp.cardDiamonds.map((d) => (
                    <div key={d} className="guide-diamond-tile is-lg">
                      <span>{d}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Quick Meta Strip */}
            <div className="tut-panel guide-meta-strip">
              <div>
                <span className="guide-detail-label">Ciri &amp; Penglihatan</span>
                <strong>{sp.sizeAndSenses}</strong>
              </div>
              <div>
                <span className="guide-detail-label">Pasangan Kelas</span>
                <strong>Bebas Semua Kelas</strong>
              </div>
            </div>

            {/* 3-Paragraph Story & Background */}
            <section className="tut-panel guide-story-section">
              <h2 className="orn-divider" style={{ marginBottom: 12 }}>
                KISAH &amp; ASAL-USUL
              </h2>
              <div className="guide-story-paragraphs">
                {sp.storyParagraphs.map((para, pIdx) => (
                  <p key={pIdx} className="font-lore guide-story-lead">
                    {pIdx === 0 ? (
                      <>
                        <span className="gm-dropcap">{para.charAt(0)}</span>
                        {para.slice(1)}
                      </>
                    ) : (
                      para
                    )}
                  </p>
                ))}
              </div>
            </section>

            {/* 3 Unique Powers */}
            <section className="tut-panel guide-story-section">
              <h2 className="orn-divider" style={{ marginBottom: 12 }}>
                3 KELEBIHAN UNIK
              </h2>
              <div className="tut-card-stack" style={{ gap: 10 }}>
                {sp.highlights.map((h) => (
                  <div key={h} className="tut-reassure-row">
                    <span className="dia" style={{ marginTop: 6 }} />
                    <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.55, color: 'var(--text)' }}>
                      {h}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* Vibe + Example */}
            <section className="tut-panel guide-story-section">
              <div className="guide-detail-block">
                <div className="guide-detail-label">Nuansa Karakter</div>
                <p>{sp.vibe}</p>
              </div>

              <div className="guide-quote-box font-lore" style={{ marginTop: 12 }}>
                <span className="guide-quote-kicker font-cz">CONTOH MOMEN DI CERITA</span>
                <div>{sp.storyExample}</div>
              </div>

              <p style={{ margin: '12px 0 0', fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.5 }}>
                <strong style={{ color: 'var(--gold-light)' }}>Tips kombinasi:</strong> {sp.comboTip}
              </p>
            </section>

            {/* Back to Species List + Navigation */}
            <button
              type="button"
              className="guide-pick-btn is-detail"
              onClick={closeDetail}
            >
              <ArrowLeft size={15} /> KEMBALI KE DAFTAR SPESIES
            </button>

            <div className="guide-pager-row">
              <button
                type="button"
                className="guide-pager-btn"
                onClick={() => openDetail('species', prev.id)}
              >
                <span className="guide-pager-kicker">‹ Sebelumnya</span>
                <strong>{prev.name}</strong>
              </button>
              <button
                type="button"
                className="guide-pager-btn is-right"
                onClick={() => openDetail('species', next.id)}
              >
                <span className="guide-pager-kicker">Berikutnya ›</span>
                <strong>{next.name}</strong>
              </button>
            </div>
          </article>
        </main>
      </div>
    );
  }

  // =========================================================
  // 2-COLUMN ILLUSTRATED GALLERY VIEW (NO SEARCH, NO FILTERS)
  // =========================================================
  return (
    <div className="tut-shell guide-shell">
      <header className="tut-top-bar">
        <button
          type="button"
          className="tut-back-btn"
          aria-label="Kembali ke Menu"
          onClick={onBack}
        >
          <span aria-hidden="true" style={{ fontSize: 18, lineHeight: 1 }}>
            ‹
          </span>
          <span>Kembali ke Menu</span>
        </button>

        <div className="tut-top-center">
          <div className="font-deco gold-text tut-brand-title">KARAKTER &amp; SPESIES</div>
          <div className="font-cz tut-brand-sub">
            {activeTab === 'classes' ? '12 Kelas · Peran Tokoh' : '9 Spesies · Asal Bangsa'}
          </div>
        </div>

        <div className="tut-top-spacer" aria-hidden="true" />
      </header>

      <main className="tut-main">
        {/* TAB 1: 12 CLASSES GALLERY */}
        {activeTab === 'classes' && (
          <section className="tut-panel-view" aria-labelledby="guide-heading-classes">
            <div className="tut-watermark" aria-hidden="true">
              XII
            </div>
            <div className="tut-section-content">
              <div>
                <h2 id="guide-heading-classes" className="font-deco gold-text tut-page-heading">
                  12 KELAS KARAKTER
                </h2>
                <p className="font-lore tut-page-lead">
                  <em>Kelas</em> adalah peran &amp; gaya main tokohmu. Ketuk kartu mana saja untuk
                  baca cerita lengkapnya.
                </p>
              </div>

              <div className="guide-gallery-grid">
                {CLASSES_DATA.map((cls) => (
                  <button
                    key={cls.id}
                    type="button"
                    data-guide-card-id={cls.id}
                    className="guide-tarot-card"
                    onClick={() => openDetail('classes', cls.id)}
                  >
                    <div className="guide-tarot-art-wrap">
                      <GuideIllustration id={cls.id} size="card" />
                    </div>

                    <div className="guide-seam-diamond" aria-hidden="true">
                      <span />
                    </div>

                    <div className="guide-tarot-parchment">
                      <div className="guide-tarot-title">{cls.name}</div>
                      <div className="font-lore guide-tarot-tagline">“{cls.indoRole}”</div>

                      <div className="guide-diamond-row" aria-hidden="true">
                        {cls.cardDiamonds.map((badge) => (
                          <span key={badge} className="guide-diamond-tile">
                            <span>{badge}</span>
                          </span>
                        ))}
                      </div>

                      <ul className="guide-tarot-bullets">
                        {cls.cardBullets.map((b) => (
                          <li key={b}>
                            <span className="guide-bullet-dot" aria-hidden="true" />
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>

                      <span className="guide-tarot-pill">Lihat Detail</span>
                    </div>
                  </button>
                ))}
              </div>

              <div className="tut-btn-glow" style={{ marginTop: 4 }}>
                <button
                  type="button"
                  className="btn-gold"
                  style={{ width: '100%', minHeight: 50 }}
                  onClick={() => switchTab('species')}
                >
                  LIHAT 9 SPESIES →
                </button>
              </div>
            </div>
          </section>
        )}

        {/* TAB 2: 9 SPECIES GALLERY */}
        {activeTab === 'species' && (
          <section className="tut-panel-view" aria-labelledby="guide-heading-species">
            <div className="tut-watermark" aria-hidden="true">
              IX
            </div>
            <div className="tut-section-content">
              <div>
                <h2 id="guide-heading-species" className="font-deco gold-text tut-page-heading">
                  9 SPESIES DUNIA D&amp;D
                </h2>
                <p className="font-lore tut-page-lead">
                  <em>Spesies</em> adalah bangsa &amp; keunikan bawaan tokohmu — bebas dipasangkan
                  dengan kelas apa saja!
                </p>
              </div>

              <div className="guide-gallery-grid">
                {SPECIES_DATA.map((sp) => (
                  <button
                    key={sp.id}
                    type="button"
                    data-guide-card-id={sp.id}
                    className="guide-tarot-card"
                    onClick={() => openDetail('species', sp.id)}
                  >
                    <div className="guide-tarot-art-wrap">
                      <GuideIllustration id={sp.id} size="card" />
                    </div>

                    <div className="guide-seam-diamond" aria-hidden="true">
                      <span />
                    </div>

                    <div className="guide-tarot-parchment">
                      <div className="guide-tarot-title">{sp.name}</div>
                      <div className="font-lore guide-tarot-tagline">“{sp.indoTag}”</div>

                      <div className="guide-diamond-row" aria-hidden="true">
                        {sp.cardDiamonds.map((badge) => (
                          <span key={badge} className="guide-diamond-tile">
                            <span>{badge}</span>
                          </span>
                        ))}
                      </div>

                      <ul className="guide-tarot-bullets">
                        {sp.cardBullets.map((b) => (
                          <li key={b}>
                            <span className="guide-bullet-dot" aria-hidden="true" />
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>

                      <span className="guide-tarot-pill">Lihat Detail</span>
                    </div>
                  </button>
                ))}
              </div>

              <div className="tut-btn-glow" style={{ marginTop: 4 }}>
                <button
                  type="button"
                  className="btn-gold"
                  style={{ width: '100%', minHeight: 50 }}
                  onClick={onBack}
                >
                  SIAP! KEMBALI KE MASUK ROOM →
                </button>
              </div>
            </div>
          </section>
        )}
      </main>

      {/* Bottom 2-Tab Navigation */}
      <nav className="tut-bottom-nav guide-bottom-nav" aria-label="Navigasi Karakter dan Spesies">
        <button
          type="button"
          className={`tut-nav-item ${activeTab === 'classes' ? 'active' : ''}`}
          onClick={() => switchTab('classes')}
        >
          <Sword size={19} strokeWidth={1.6} aria-hidden="true" />
          <span>12 Kelas</span>
        </button>

        <button
          type="button"
          className={`tut-nav-item ${activeTab === 'species' ? 'active' : ''}`}
          onClick={() => switchTab('species')}
        >
          <Sparkles size={19} strokeWidth={1.6} aria-hidden="true" />
          <span>9 Spesies</span>
        </button>
      </nav>
    </div>
  );
}
