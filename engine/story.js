// Mesin cerita: server mencatat adegan (beats) tiap bab, mengarahkan GM ke adegan berikutnya,
// menyimpan ingatan NPC, dan menandai tamat. Dipakai server dan browser (tanpa import Node).

const MEMORY_PER_NPC = 6;
const MEMORY_CHARS = 140;

export function newStory(campaignId, now = Date.now()) {
  return { campaignId, chapterIndex: 0, beatsDone: [], skipped: [], finished: false, finishedAt: 0, npcMemory: {}, startedAt: now };
}

const done = (story, id) => (story?.beatsDone || []).includes(id) || (story?.skipped || []).includes(id);

export function chapterOf(chapters, story) {
  return chapters?.[Math.min(story?.chapterIndex || 0, (chapters?.length || 1) - 1)] || null;
}

/** Adegan wajib berikutnya di bab ini, atau null bila bab selesai. */
export function currentBeat(chapters, story) {
  const ch = chapterOf(chapters, story);
  return ch?.beats.find((b) => !b.optional && !done(story, b.id)) || null;
}

/** Lokasi yang boleh dikunjungi: semua lokasi bab ini dan bab-bab sebelumnya. */
export function allowedLocations(chapters, story) {
  const upTo = (chapters || []).slice(0, (story?.chapterIndex || 0) + 1);
  return [...new Set(upTo.flatMap((c) => c.locations || []))];
}

/** Persentase kemajuan seluruh petualangan (adegan wajib). */
export function storyProgress(chapters, story) {
  const all = (chapters || []).flatMap((c) => c.beats.filter((b) => !b.optional));
  if (!all.length) return 0;
  return Math.round((all.filter((b) => done(story, b.id)).length / all.length) * 100);
}

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const hasItem = (owned, name) => owned.some((n) => norm(n) === norm(name) || norm(n).includes(norm(name)));

/**
 * Terapkan kejadian ke cerita.
 * event: { gm: [id adegan dari tag ADEGAN], defeated: [id monster], calmed: [id monster], items: [nama barang yang dimiliki party], at: id lokasi party }
 * Hanya adegan di bab yang sedang berjalan yang bisa selesai; bab berikutnya tidak bisa dilompati.
 * Bila adegan wajib terakhir bab selesai, adegan wajib yang terlewat dianggap dilewati (tanpa EXP) dan bab naik.
 */
export function advanceStory(chapters, story, event = {}) {
  if (!story || story.finished || !chapters?.length) return { story, completed: [], chapterDone: null, finished: false };
  let next = { ...story, beatsDone: [...(story.beatsDone || [])], skipped: [...(story.skipped || [])] };
  const completed = [];
  let chapterDone = null;
  let finished = false;
  const owned = event.items || [];
  // Satu kejadian bisa menuntaskan bab dan langsung memenuhi adegan "tiba di" bab berikutnya, jadi ulangi.
  for (let guard = 0; guard < 4 && !next.finished; guard += 1) {
    const ch = chapterOf(chapters, next);
    let changed = false;
    for (const b of ch.beats) {
      if (done(next, b.id)) continue;
      if ((b.needs || []).some((n) => !hasItem(owned, n))) continue;
      const d = b.done || {};
      const hit =
        (d.gm && (event.gm || []).includes(b.id)) ||
        (d.defeat && ((event.defeated || []).includes(d.defeat) || (d.orCalm && (event.calmed || []).includes(d.defeat)))) ||
        (d.item && hasItem(owned, d.item)) ||
        (d.at && event.at === d.at);
      if (!hit) continue;
      next.beatsDone.push(b.id);
      completed.push({ ...b, chapterIndex: next.chapterIndex });
      changed = true;
      if (b.finale) {
        next = { ...next, finished: true, finishedAt: event.now || Date.now() };
        finished = true;
        break;
      }
    }
    if (next.finished) break;
    const required = ch.beats.filter((b) => !b.optional);
    const last = required[required.length - 1];
    if (last && next.beatsDone.includes(last.id)) {
      for (const b of required) if (!done(next, b.id)) next.skipped.push(b.id);
      chapterDone = { index: next.chapterIndex, num: ch.num, title: ch.title };
      if (next.chapterIndex + 1 < chapters.length) next = { ...next, chapterIndex: next.chapterIndex + 1 };
      else {
        next = { ...next, finished: true, finishedAt: event.now || Date.now() };
        finished = true;
      }
      changed = true;
    }
    if (!changed) break;
  }
  return { story: next, completed, chapterDone, finished };
}

/** Catatan GM tentang NPC, supaya NPC ingat siapa pemain dan apa yang sudah terjadi. */
export function rememberNpc(story, npc, note) {
  const name = String(npc || '').trim().slice(0, 40);
  const text = String(note || '').trim().replace(/\s+/g, ' ').slice(0, MEMORY_CHARS);
  if (!story || !name || !text) return story;
  const memory = { ...(story.npcMemory || {}) };
  const list = (memory[name] || []).filter((n) => n !== text);
  memory[name] = [...list, text].slice(-MEMORY_PER_NPC);
  return { ...story, npcMemory: memory };
}

/** Bagian prompt GM untuk cerita: catatan bab, daftar adegan, adegan sekarang, ingatan NPC. */
export function storyPrompt(chapters, story) {
  if (!story || !chapters?.length) return '';
  if (story.finished) {
    return '## STATUS CERITA\nPETUALANGAN SUDAH TAMAT. Jangan mulai ancaman baru. Ceritakan epilog dan kehidupan para pahlawan setelahnya bila pemain bertanya.';
  }
  const ch = chapterOf(chapters, story);
  const now = currentBeat(chapters, story);
  const lines = ch.beats.map((b) => {
    const mark = story.beatsDone.includes(b.id) ? '✓' : (story.skipped || []).includes(b.id) ? '–' : b.id === now?.id ? '→' : '·';
    return `${mark} [${b.id}] ${b.title}${b.optional ? ' (pilihan)' : ''}${b.boss ? ' (BOS)' : ''}`;
  });
  const nextCh = chapters[story.chapterIndex + 1];
  const memory = Object.entries(story.npcMemory || {}).map(([name, notes]) => `- ${name}: ${notes.join(' | ')}`);
  return [
    `## BAB ${ch.num} DARI ${chapters.length}: "${ch.title}"`,
    ch.gmNotes,
    '',
    '## ADEGAN BAB INI (✓ selesai, → sekarang, · belum, – dilewati)',
    ...lines,
    '',
    now
      ? `## ADEGAN SEKARANG: [${now.id}] ${now.title}\nTujuan: ${now.goal}\nArahkan cerita ke adegan ini. Bila pemain menyimpang, biarkan, tapi beri petunjuk yang membawa mereka kembali.`
      : '## Semua adegan wajib bab ini selesai.',
    now?.done?.gm ? `Saat adegan ini benar-benar terjadi di cerita, tulis tag [ADEGAN: ${now.id}] di akhir balasan.` : '',
    nextCh ? `JANGAN mulai kejadian bab berikutnya ("${nextCh.title}") dan jangan pindahkan party ke lokasinya sebelum bab ini selesai.` : 'Ini bab terakhir.',
    memory.length ? `\n## INGATAN NPC (wajib konsisten: NPC ingat pemain yang sudah pernah ditemui)\n${memory.join('\n')}` : '',
  ]
    .filter((l) => l !== '')
    .join('\n');
}
