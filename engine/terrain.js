// Peta tarung 16×9 kotak untuk tiap lokasi. 1 kotak = 5 kaki (1,5 m).
//   .  lantai
//   :  medan sulit (puing, tangga, akar, rumput tinggi): 2 jatah gerak
//   %  semak lebat: medan sulit yang menutupi pandangan, bisa dipakai bersembunyi
//   o  benda rendah (meja, lapak, peti): tidak bisa dilewati, tapi hanya memberi perlindungan separuh
//   #  dinding / benda besar: tidak bisa dilewati dan menghalangi pandangan
//   ~  air / jurang: tidak bisa dilewati, tapi tidak menghalangi pandangan
// walls: sekat tipis di garis kotak. "BC3-5" = sekat tegak antara kolom B dan C, baris 3–5.
//        "D-F_5" = sekat mendatar di bawah baris 5, kolom D sampai F.

export const GRID_COLS = 16;
export const GRID_ROWS = 9;

const OPEN = Array(GRID_ROWS).fill('.'.repeat(GRID_COLS));

const MAPS = {
  // Bara di Kerajaan Abu Merapi
  'kota-arga': {
    rows: [
      '#...###.##.#...#',
      '###.o...##.#...#',
      '###.o.o.oo.#o.o#',
      '....oo..oo.#o.o#',
      '................',
      '#oo.ooo.ooo#..oo',
      '###.#######oo.##',
      '##..########::::',
      '###.oo######oo::',
    ],
    walls: [],
  },
  'hutan-belerang': {
    rows: [
      '%%%%..%%%%%%%%%%',
      '%%%:...%%%.o##o%',
      '%%::.:..%%o.##.%',
      '%:.::::..o..##o%',
      '%::~~~::..o:..%%',
      ':~~~~~~:...::.%%',
      ':~~~~~~:.%%...%%',
      '%:~::~~:..%%%..%',
      '%%%%:::%%%%%%.%%',
    ],
    walls: [],
  },
  'desa-tumang': {
    rows: [
      '%.%..#####.##.##',
      '##.o.#..o#.#o::#',
      '##.o.#oo.#..:.o#',
      '##...oo.ooo....#',
      'ooo..o...o..ooo.',
      '................',
      '%###.oo...o.###%',
      '%###.##.###.###%',
      '%###.##.###.###%',
    ],
    walls: [],
  },
  'tambang-obsidian': {
    rows: [
      '################',
      '#.:..:######.:.#',
      '#.#:.~::::.~:..#',
      '#.#:~.~~~.~:#..#',
      '#.#.:~~~~~~.#.o#',
      '#.#.:~~~~~~.#..#',
      '#...:.~~~..:...#',
      '#..:.:.:::.:.::#',
      '######~~~#######',
    ],
    walls: [],
  },
  'kawah-bara': {
    rows: [
      '~~~~~:####:~~~~~',
      '~~::.:.....:.~~~',
      '~~:..o#oo#o.:~~~',
      '~~:..........:~~',
      ':::.o...........',
      '~~:..o......o:~~',
      '~~~::.#..#.::~~~',
      '~~~~:.#..#.:~~~~',
      '~~~~~:....:~~~~~',
    ],
    walls: [],
  },
  'desa-pajar': {
    rows: [
      '#::::#~##:::####',
      '::::..~.o..#...#',
      '####~......:.o.#',
      '##..~o.....#...#',
      '#......~~..##.##',
      '#...~o.~~.o...:#',
      '#...~#.........#',
      ':::#...ooo:#.o.#',
      '::::..~~~#######',
    ],
    walls: ['DE3-4', 'DE6-7', 'A-B_7', 'D-D_7', 'LM8-8', 'M-O_6', 'N-N_5'],
  },
  'hutan-kunang': {
    rows: [
      '######%..:%#%:##',
      '#####..#~#:%#%##',
      '####%.#~~~.%%::#',
      '####:.#~~~#.::##',
      '####:..~~#:#.#:%',
      '###:........~.:%',
      '###:#:%%:.##..#%',
      '%:..#####%..::%#',
      ':..%#######%:###',
    ],
    walls: [],
  },
  'tambang-kristal': {
    rows: [
      '#~~######:######',
      ':~~##..:#.######',
      '.:~~#..##:#.o.o#',
      '::~~#o.o#.#....#',
      '...............#',
      '::~~#:.o#:#....#',
      '.:~~##.:#:#.o.o#',
      '.:~~##:##.:#####',
      '#~~######.:#####',
    ],
    walls: [],
  },
  'taman-kaca': {
    rows: [
      '################',
      '#........:o.%%##',
      '#.........:o:.##',
      '#.........###:##',
      '#......~~...:.##',
      '#.:.........#%%#',
      '#::..##.....#.%%',
      '###.###.......::',
      '################',
    ],
    walls: [
      'BC3-4', 'C-C_2', 'E-E_2', 'G-H_2', 'EF3-3', 'F-F_3', 'D-D_3', 'CD4-5', 'DE4-4', 'F-F_4',
      'FG4-4', 'GH3-3', 'G-G_3', 'D-F_5', 'DE6-6', 'FG6-6', 'G-G_6', 'GH7-8', 'J-J_6', 'K-K_5',
      'IJ7-7', 'J-J_7', 'KL7-8', 'LM6-7', 'M-M_7', 'MN7-7', 'IJ3-3', 'J-L_3', 'M-M_6', 'O-P_6',
    ],
  },
  'pulau-mercusuar-tua': {
    rows: [
      '~~~####~~~~~~~~~',
      '~~#...###~####~~',
      '~#......:##...#~',
      '~#....#.:....o#~',
      '~~##..::##....#~',
      '~~~~:.#.......#~',
      '~~.......#..o.#~',
      '~...:..:#######~',
      '~~~..###~~~~~~~~',
    ],
    walls: ['EF5-5', 'F-F_4', 'E-E_5', 'H-H_5', 'FG7-7'],
  },
};

const col = (letter) => letter.charCodeAt(0) - 65;

function expandWalls(list) {
  const blocked = new Set();
  for (const spec of list) {
    const v = spec.match(/^([A-P])([A-P])(\d)-(\d)$/);
    if (v) {
      for (let y = Number(v[3]) - 1; y <= Number(v[4]) - 1; y++) blocked.add(`v${col(v[1])},${y}`);
      continue;
    }
    const h = spec.match(/^([A-P])-([A-P])_(\d)$/);
    for (let x = col(h[1]); x <= col(h[2]); x++) blocked.add(`h${x},${Number(h[3]) - 1}`);
  }
  return blocked;
}

const cache = new Map();

export function terrainFor(locationId) {
  if (!cache.has(locationId)) {
    const map = MAPS[locationId];
    cache.set(locationId, { rows: map?.rows || OPEN, walls: expandWalls(map?.walls || []) });
  }
  return cache.get(locationId);
}
