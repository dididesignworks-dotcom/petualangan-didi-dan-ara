import type { MonsterData, StatBlock } from '../src/types';

export interface MonsterSkill {
  id: string;
  name: string;
  type: 'attack' | 'save';
  desc: string;
  hit?: number;
  damage?: string;
  dtype?: string;
  dc?: number;
  stat?: keyof StatBlock;
}
export interface MonsterProfile {
  stats: StatBlock;
  speed: number;
  skills: MonsterSkill[];
  initMod: number;
  beast: boolean;
  resist: string[];
  vulnerable: string[];
  immune: string[];
  persuasion: { nature: string; likes: string[]; hates: string };
}
export function monsterProfile(monster: Partial<MonsterData>): MonsterProfile;
