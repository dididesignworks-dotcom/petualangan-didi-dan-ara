export interface StoryBeat {
  id: string;
  title: string;
  goal: string;
  done: { gm?: boolean; defeat?: string; orCalm?: boolean; item?: string; at?: string };
  xp: number;
  optional?: boolean;
  boss?: boolean;
  finale?: boolean;
  needs?: string[];
  quest?: string;
}
export interface StoryChapter {
  num: string;
  title: string;
  summary: string;
  time: string;
  locations: string[];
  start: { locationId: string; spot: string };
  beats: StoryBeat[];
  gmNotes: string;
}
export interface StoryState {
  campaignId: string;
  chapterIndex: number;
  beatsDone: string[];
  skipped: string[];
  finished: boolean;
  finishedAt: number;
  npcMemory: Record<string, string[]>;
  startedAt: number;
}
export interface StoryEvent {
  gm?: string[];
  defeated?: string[];
  calmed?: string[];
  items?: string[];
  at?: string;
  now?: number;
}
export function newStory(campaignId: string, now?: number): StoryState;
export function chapterOf(chapters: StoryChapter[], story: StoryState): StoryChapter | null;
export function currentBeat(chapters: StoryChapter[], story: StoryState): StoryBeat | null;
export function allowedLocations(chapters: StoryChapter[], story: StoryState): string[];
export function storyProgress(chapters: StoryChapter[], story: StoryState): number;
export function advanceStory(
  chapters: StoryChapter[],
  story: StoryState,
  event?: StoryEvent,
): {
  story: StoryState;
  completed: (StoryBeat & { chapterIndex: number })[];
  chapterDone: { index: number; num: string; title: string } | null;
  finished: boolean;
};
export function rememberNpc(story: StoryState, npc: string, note: string): StoryState;
export function storyPrompt(chapters: StoryChapter[], story: StoryState): string;
