import type { StoryChapter } from '../engine/story';

export const CAMPAIGNS: Record<string, unknown>;
export const SEQUEL_OF: Record<string, string>;
export function campaignOf(room: { campaignId?: string } | null | undefined): unknown;
/** Bab lengkap dengan adegan untuk room yang memakai mesin cerita, atau null. */
export function chaptersOf(room: { campaignId?: string } | null | undefined): StoryChapter[] | null;
