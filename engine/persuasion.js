import { checkBonus, skillById, STAT_NAME } from './rules.js';
import { signed } from './notation.js';

// Membujuk monster memakai aksi Pengaruhi (Influence) resmi. Semuanya dihitung di sini,
// jadi GM tidak perlu menentukan angka apa pun dan cukup menceritakan hasilnya.

const TALK = /damai|kawan|teman|sahabat|sekutu|gabung|bujuk|persuasi|rayu|tenang|negosiasi|berunding|diskusi|minta maaf|maafkan|mohon|jangan (serang|menyerang|bertarung|takut)|tidak (akan|mau|ingin) (menyakiti|melukai|bertarung|menyerang)|hentikan|berhenti (menyerang|bertarung)|jinak/i;
const SCARE = /usir|pergi(lah)?\b|kabur|menakut|takut-takut|gertak|ancam|intimidasi/i;
const ALLY = /kawan|teman|sahabat|sekutu|gabung|ikut(lah)? (kami|bersama|dengan)|bersama kami/i;
const LIE = /bohong|tipu|pura-pura|menyamar|muslihat/i;

/** 'kawan' | 'damai' | 'kabur' | null — apa yang diinginkan pemain dari monster. */
export function persuasionGoal(text, check = '') {
  const t = String(text || '');
  const c = String(check || '');
  if (/intimidasi/i.test(c) || (SCARE.test(t) && !TALK.test(t))) return 'kabur';
  if (TALK.test(t) || /persuasi|bujuk|diplomasi|negosiasi|menenangkan|penanganan hewan/i.test(c)) {
    return ALLY.test(t) ? 'kawan' : 'damai';
  }
  return null;
}

/** Target resmi: 15, atau Kepintaran monster bila lebih tinggi. */
export const persuasionDc = (profile) => Math.max(15, Number(profile?.stats?.int) || 0);

/**
 * Susun uji untuk membujuk. Monster yang bermusuhan memberi Disadvantage, yang berkawan Advantage.
 * `help` = rekan memakai aksi Bantu; `hampered` = pembujuk sedang takut atau keracunan.
 */
export function persuasionCheck(char, profile, { goal, text = '', attitude = 'musuh', help = false, hampered = false }) {
  const skill = skillById(goal === 'kabur' ? 'intimidasi' : profile.beast ? 'penanganan-hewan' : LIE.test(text) ? 'menipu' : 'persuasi');
  const bonus = checkBonus(char, { skill, stat: skill.stat });
  const adv = help || attitude === 'kawan';
  const dis = hampered || attitude === 'musuh';
  return {
    skill,
    check: `${STAT_NAME[skill.stat]} (${skill.name})`,
    notation: bonus ? `1d20${signed(bonus)}` : '1d20',
    dc: persuasionDc(profile),
    mode: adv && !dis ? 'adv' : dis && !adv ? 'dis' : 'normal',
  };
}
