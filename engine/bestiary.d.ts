import type { MonsterData, StatBlock } from '../src/types';

export interface MonsterSkill {
  id: string;
  name: string;
  type: 'attack' | 'save';
  desc: string;
  hit?: number;
  damage?: string;
  dc?: number;
  stat?: keyof StatBlock;
}
export interface MonsterProfile {
  stats: StatBlock;
  speed: number;
  skills: MonsterSkill[];
  initMod: number;
  persuasion: { dc: number; nature: string; likes: string[]; hates: string };
}
export function monsterProfile(monster: Partial<MonsterData>): MonsterProfile;
