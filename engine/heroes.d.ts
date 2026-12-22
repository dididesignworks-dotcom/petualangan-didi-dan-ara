import type { CharacterData, HeroBuild, StatBlock } from '../src/types';

export interface HeroClass {
  id: string;
  art: string;
  sub: string;
  sym: string;
  diff: number;
  hitDie: number;
  desc: string;
  stats: StatBlock;
  boost: (keyof StatBlock)[];
  saves: (keyof StatBlock)[];
  picks: number;
  suggest: string[];
  armor: string;
  gear: [string, string, string][];
  expert?: number;
}
export interface HeroSpecies {
  id: string;
  art: string;
  name: string;
  sub: string;
  desc: string;
  speed: number;
  bonusSkill?: string;
  extraPicks?: number;
}
export type HeroSheet = Pick<CharacterData, 'className' | 'race' | 'level' | 'stats' | 'hp' | 'hpMax' | 'ac' | 'speed' | 'skills'> &
  Required<Pick<CharacterData, 'tempHp' | 'skillProfs' | 'expertise' | 'saveProfs' | 'resist' | 'traits' | 'inspiration'>>;

export const CLASSES: HeroClass[];
export const SPECIES: HeroSpecies[];
export const POINT_BUDGET: number;
export function classById(id: string): HeroClass | null;
export function speciesById(id: string): HeroSpecies | null;
export function skillPicks(cls: HeroClass, species: HeroSpecies | null): number;
export function suggestSkills(cls: HeroClass, species: HeroSpecies | null): string[];
export function pointsSpent(base: StatBlock): number;
export function isValidBase(base: StatBlock): boolean;
export function finalStats(base: StatBlock, boost: (keyof StatBlock)[]): StatBlock;
export function buildHero(build: Partial<HeroBuild>): HeroSheet;
