import React from 'react';
import { X } from 'lucide-react';
import { checkBonus, CONDITIONS, GLOSSARY, passivePerception, saveBonus, saveProfs, SKILLS, skillRank } from '../../engine/rules.js';
import { STAT_KEYS, type CharacterData } from '../types';

const signed = (n: number) => (n >= 0 ? `+${n}` : `${n}`);

/** HP dengan HP sementara, misalnya "12 + 3 / 12". */
export const hpText = (ch: CharacterData) => `${ch.hp}${ch.tempHp ? ` +${ch.tempHp}` : ''} / ${ch.hpMax}`;

export function InspirationBadge({ character }: { character: CharacterData }) {
  if (!character.inspiration) return null;
  return (
    <span className="inspire-badge font-cz" title="Boleh melempar ulang satu D20 yang gagal">
      ★ INSPIRASI
    </span>
  );
}

/** Dadu bertahan, 18 keahlian, ketahanan, dan ciri spesies. Dipakai di PC dan HP. */
export function SheetRules({ character }: { character: CharacterData }) {
  const trainedSaves = saveProfs(character);
  return (
    <div className="sheet-rules">
      <h3 className="orn-divider">DADU BERTAHAN</h3>
      <div className="sheet-saves">
        {STAT_KEYS.map(({ key, label }) => (
          <div key={key} className={trainedSaves.includes(key) ? 'is-trained' : ''}>
            <span className="font-cz">{label}</span>
            <strong>{signed(saveBonus(character, key))}</strong>
          </div>
        ))}
      </div>

      <h3 className="orn-divider">KEAHLIAN</h3>
      <ul className="sheet-skills">
        {SKILLS.map((skill) => {
          const rank = skillRank(character, skill.id);
          return (
            <li key={skill.id} className={rank > 0 ? 'is-trained' : ''} title={skill.desc}>
              <span className="sheet-rank" aria-label={['', 'terlatih', 'mahir'][rank]}>{['○', '●', '◆'][rank]}</span>
              <span>{skill.name}</span>
              <strong>{signed(checkBonus(character, { skill, stat: skill.stat }))}</strong>
            </li>
          );
        })}
      </ul>
      <p className="sheet-note">
        ● terlatih, ◆ mahir (bonus dua kali). Persepsi pasif {passivePerception(character)}.
        {character.resist?.length ? ` Tahan ${character.resist.join(', ')}: damagenya setengah.` : ''}
      </p>

      {Boolean(character.traits?.length) && (
        <>
          <h3 className="orn-divider">CIRI KHAS</h3>
          <dl className="sheet-traits">
            {character.traits!.map((t) => (
              <div key={t.id}>
                <dt>{t.name}</dt>
                <dd>{t.desc}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </div>
  );
}

const MAP_KEY: [string, string][] = [
  ['is-rough', 'Medan sulit: 2 jatah gerak'],
  ['is-thicket', 'Semak lebat: medan sulit, bisa sembunyi'],
  ['is-low', 'Benda rendah: tidak bisa dilewati, memberi perlindungan'],
  ['is-wall', 'Dinding: menghalangi'],
  ['is-water', 'Air: tidak bisa dilewati'],
];

/** Kamus singkat aturan, dibuka dari tombol "?". */
export function RulesModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="glass-panel rules-modal" role="dialog" aria-label="Kamus aturan" onClick={(e) => e.stopPropagation()}>
        <button type="button" aria-label="Tutup kamus aturan" className="dice-close" onClick={onClose}>
          <X size={22} />
        </button>
        <h2 className="font-deco gold-text">KAMUS ATURAN</h2>
        <h3 className="font-cz">SAAT BERTARUNG</h3>
        <dl>
          {GLOSSARY.map(([term, text]) => (
            <div key={term}>
              <dt>{term}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
        <h3 className="font-cz">KOTAK DI PETA</h3>
        <ul className="rules-key">
          {MAP_KEY.map(([tile, text]) => (
            <li key={tile}>
              <i className={tile} aria-hidden="true" />
              {text}
            </li>
          ))}
        </ul>
        <h3 className="font-cz">KONDISI</h3>
        <dl>
          {Object.values(CONDITIONS).map((c) => (
            <div key={c.name}>
              <dt>{c.name}</dt>
              <dd>{c.desc}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
