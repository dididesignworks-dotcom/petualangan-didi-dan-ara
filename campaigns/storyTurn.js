// Langkah cerita sesudah tiap balasan GM, dijalankan server di dalam transaksi room (withCombatState).
// Menyaring barang, memajukan adegan, membuka quest, naik bab, membagi EXP, dan menandai tamat.

import { ALL_SLOTS } from '../engine/slots.js';
import { bagOf, applyItemChanges } from '../engine/items.js';
import { vetItemChanges } from '../engine/loot.js';
import { addXp, MAX_LEVEL, MONSTER_XP_FALLBACK, pendingLevel, XP_FOR_LEVEL } from '../engine/leveling.js';
import { advanceStory, rememberNpc } from '../engine/story.js';
import { campaignOf } from './index.js';

const EXP_TAG_CAP = 50;
const SLOTS = ALL_SLOTS;

/** Tag cerita dari teks GM. */
export function parseStoryTags(gmText) {
  const text = String(gmText || '');
  const beats = [...text.matchAll(/\[ADEGAN:\s*([a-z0-9-]{2,60})\s*\]/gi)].map((m) => m[1].toLowerCase());
  const memories = [...text.matchAll(/\[INGAT:\s*([^|\]\n]{2,40})\|\s*([^\]\n]{3,200})\]/gi)].map((m) => ({ npc: m[1].trim(), note: m[2].trim() }));
  const exp = [...text.matchAll(/\[EXP:\s*(K1|K2|K3|SEMUA|ALL|KEDUANYA)\s*\|\s*(\d{1,4})\s*(?:\|\s*([^\]\n]{0,120}))?\]/gi)]
    .slice(0, 1)
    .map((m) => ({ who: m[1].toUpperCase(), amount: Math.min(EXP_TAG_CAP, Number(m[2]) || 0), why: (m[3] || '').trim() }));
  return { beats, memories, exp };
}

export const stripStoryTags = (text) =>
  String(text || '')
    .replace(/\[ADEGAN:\s*[^\]\n]{1,80}\]/gi, '')
    .replace(/\[INGAT:\s*[^\]\n]{1,260}\]/gi, '')
    .replace(/\[EXP:\s*[^\]\n]{1,160}\]/gi, '');

const QUEST_ACTIONS = (campaign, beats) => {
  const out = { unlocks: [], progresses: [], dones: [] };
  for (const b of beats) {
    const q = campaign.QUEST_BEATS?.[b.id];
    if (!q) continue;
    out.unlocks.push(...(q.unlocks || []));
    out.progresses.push(...(q.progresses || []));
    out.dones.push(...(q.dones || []));
  }
  return out;
};

/**
 * @param state       withCombatState state (room + chars), diubah langsung
 * @param turn        { gmText, itemChanges, defeated: [{id, count}], calmed: [id], locationId, applyQuests(quests, actions) }
 * @returns { lines: string[], levelReady: string[], chapterDone, finished, refused }
 */
export function applyStoryTurn(state, turn) {
  const room = state.room;
  const campaign = campaignOf(room);
  const lines = [];
  const xp = { K1: 0, K2: 0, K3: 0 };
  const why = { K1: [], K2: [], K3: [] };
  const give = (who, amount, reason) => {
    for (const s of SLOTS.includes(who) ? [who] : SLOTS) {
      if (!state.chars[s] || amount <= 0) continue;
      xp[s] += amount;
      if (reason) why[s].push(reason);
    }
  };

  // 1. Barang: hanya yang ada di lokasi ini, barang kunci hanya satu
  const strict = Boolean(campaign);
  // Petualangan solo: semua barang masuk ke tas satu-satunya pahlawan
  const changes = room.solo ? (turn.itemChanges || []).map((c) => ({ ...c, slot: 'K1' })) : turn.itemChanges || [];
  const { allowed, refused } = vetItemChanges(room.items || [], changes, { locationId: turn.locationId, strict });
  const { items, applied } = applyItemChanges(room.items || [], allowed);
  room.items = items;
  for (const s of SLOTS) {
    const mine = applied.filter((c) => c.slot === s).map((c) => `${c.qty > 0 ? '+' : ''}${c.qty} ${c.name}`);
    if (mine.length) lines.push(`Tas ${state.chars[s]?.name || s}: ${mine.join(', ')}.`);
  }
  for (const r of refused) lines.push(`✗ ${r.why}`);

  // 2. EXP monster yang dikalahkan atau ditaklukkan
  const monsters = room.monsters || [];
  for (const d of turn.defeated || []) {
    const m = monsters.find((x) => x.id === d.id) || { hpMax: d.hpMax };
    const each = (Number(m.xp) || MONSTER_XP_FALLBACK(m)) * (d.count || 1);
    give('SEMUA', each, `${d.name || m.name || 'musuh'}${d.count > 1 ? ` ×${d.count}` : ''}`);
  }

  const tags = parseStoryTags(turn.gmText);
  for (const e of tags.exp) give(e.who, e.amount, e.why || 'ide cerdas');

  // 3. Cerita: adegan, quest, bab, tamat
  let chapterDone = null;
  let finished = false;
  if (campaign && room.story && !room.story.finished) {
    const chapters = campaign.buildChapters();
    let story = room.story;
    for (const m of tags.memories) story = rememberNpc(story, m.npc, m.note);
    const owned = SLOTS.flatMap((s) => bagOf(room.items, s)).map((i) => i.name);
    const res = advanceStory(chapters, story, {
      gm: tags.beats,
      defeated: (turn.defeated || []).map((d) => d.id),
      calmed: turn.calmed || [],
      items: owned,
      at: turn.locationId,
      now: state.now,
    });
    story = res.story;
    for (const b of res.completed) {
      if (b.xp === 'naik') {
        // Adegan "naik": EXP secukupnya agar tiap pahlawan siap naik satu level (karakter lama atau baru)
        for (const s of SLOTS) {
          const c = state.chars[s];
          if (!c || Number(c.level) >= MAX_LEVEL) continue;
          const need = XP_FOR_LEVEL[(Number(c.level) || 1) + 1] - (Number(c.xp) || 0) - xp[s];
          give(s, Math.max(0, need), '');
        }
        lines.push(`✦ Adegan selesai: ${b.title}.`);
        continue;
      }
      give('SEMUA', b.xp, '');
      lines.push(`✦ Adegan selesai: ${b.title}${b.xp ? ` (+${b.xp} EXP)` : ''}.`);
    }
    const actions = QUEST_ACTIONS(campaign, res.completed);
    if (actions.unlocks.length || actions.progresses.length || actions.dones.length) {
      room.quests = turn.applyQuests(room.quests || [], actions);
    }
    if (res.chapterDone) {
      chapterDone = res.chapterDone;
      lines.push(`🏆 BAB ${res.chapterDone.num} SELESAI: ${res.chapterDone.title}.`);
      if (!res.finished) {
        const next = chapters[story.chapterIndex];
        room.chapter = story.chapterIndex + 1;
        room.chapterTitle = next.title;
        room.chapterTime = next.time;
        room.summary = next.summary;
        room.chapters = (room.chapters || []).map((c, i) => ({ ...c, active: i === story.chapterIndex }));
        lines.push(`📜 Bab ${next.num} dimulai: ${next.title}.`);
      }
    }
    if (res.finished) {
      finished = true;
      room.chapters = (room.chapters || []).map((c) => ({ ...c, active: false }));
      lines.push(`👑 PETUALANGAN TAMAT: ${campaign.TITLE}.`);
    }
    room.story = story;
  }

  // 4. Bagikan EXP
  const levelReady = [];
  for (const s of SLOTS) {
    if (!state.chars[s] || xp[s] <= 0) continue;
    const before = pendingLevel(state.chars[s]);
    const { char, ready } = addXp(state.chars[s], xp[s]);
    state.chars[s] = char;
    const extra = why[s].filter(Boolean);
    lines.push(`✧ ${char.name} +${xp[s]} EXP${extra.length ? ` (${extra.join(', ')})` : ''}.`);
    if (ready && ready !== before) levelReady.push(`⬆ ${char.name} siap naik ke Lv ${ready}! Buka kartu Naik Level.`);
  }
  return { lines: [...lines, ...levelReady], chapterDone, finished, refused };
}
