import crypto from 'node:crypto';
import { parseDice } from './notation.js';

/** Satu dadu bersisi `sides`, hasil 1..sides. Bisa diganti saat tes agar hasil pasti. */
export const randomDie = (sides) => crypto.randomInt(1, sides + 1);

export function rollDice(notation, mode = 'normal', die = randomDie) {
  const parsed = parseDice(notation) || { terms: [{ count: 1, sides: 20 }], mod: 0, normalized: '1d20' };
  const { terms, mod, normalized } = parsed;
  const singleD20 = terms.length === 1 && terms[0].count === 1 && terms[0].sides === 20;
  const effectiveMode = singleD20 && (mode === 'adv' || mode === 'dis') ? mode : 'normal';

  let dice;
  let kept;
  if (effectiveMode !== 'normal') {
    dice = [die(20), die(20)];
    kept = effectiveMode === 'adv' ? Math.max(...dice) : Math.min(...dice);
  } else {
    dice = terms.flatMap((t) => Array.from({ length: t.count }, () => die(t.sides)));
    kept = dice.reduce((sum, v) => sum + v, 0);
  }
  return {
    notation: normalized,
    sides: terms[0].sides,
    count: dice.length,
    mod,
    mode: effectiveMode,
    dice,
    kept,
    total: kept + mod,
    isCrit: singleD20 && kept === 20,
    isFumble: singleD20 && kept === 1,
  };
}
