// Daftar petualangan. room.campaignId memilih isi dunia, catatan GM per bab, dan adegan cerita.
// Room lama tanpa campaignId dianggap Lembah Senja.
import * as abuMerapi from './abuMerapi.js';
import * as demoSolo from './demoSolo.js';

export const CAMPAIGNS = {
  [abuMerapi.CAMPAIGN_ID]: abuMerapi,
  [demoSolo.CAMPAIGN_ID]: demoSolo,
};

/** Petualangan berikutnya setelah tamat. */
export const SEQUEL_OF = { 'lembah-senja': abuMerapi.CAMPAIGN_ID };

export function campaignOf(room) {
  return CAMPAIGNS[room?.campaignId] || null;
}

/** Bab lengkap (dengan adegan & catatan GM) untuk room yang memakai mesin cerita. */
export function chaptersOf(room) {
  return campaignOf(room)?.buildChapters() || null;
}
