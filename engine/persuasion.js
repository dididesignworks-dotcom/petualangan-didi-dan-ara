// Aturan membujuk monster lewat aksi bebas

const TALK = /damai|kawan|teman|sahabat|sekutu|gabung|bujuk|persuasi|rayu|tenang|negosiasi|berunding|diskusi|minta maaf|maafkan|mohon|jangan (serang|menyerang|bertarung|takut)|tidak (akan|mau|ingin) (menyakiti|melukai|bertarung|menyerang)|hentikan|berhenti (menyerang|bertarung)|jinak/i;
const SCARE = /usir|pergi(lah)?\b|kabur|menakut|takut-takut|gertak|ancam|intimidasi/i;
const ALLY = /kawan|teman|sahabat|sekutu|gabung|ikut(lah)? (kami|bersama|dengan)|bersama kami/i;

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

/** DC cadangan bila GM tidak menentukannya: dasar ± keadaan cerita. */
export function persuasionDc(profile, foe, text) {
  const t = String(text || '').toLowerCase();
  const liked = profile.persuasion.likes.filter((word) => t.includes(word)).length;
  const hurt = foe.hp < foe.hpMax ? 2 : 0;
  return clampPersuasionDc(profile, profile.persuasion.dc - Math.min(6, liked * 3) + hurt + (foe.refused || 0) * 2);
}

/** GM bebas menyesuaikan DC dengan cerita, tapi tidak boleh melenceng jauh dari sifat monster. */
export function clampPersuasionDc(profile, dc) {
  const base = profile.persuasion.dc;
  return Math.max(5, base - 7, Math.min(25, base + 8, Math.round(dc)));
}
