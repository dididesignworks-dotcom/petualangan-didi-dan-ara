import React from 'react';
import { X } from 'lucide-react';
import { monsterProfile } from '../../engine/bestiary.js';
import { resolveMonsterImageUrl, resolveNpcImageUrl } from '../campaignAssets';
import { STAT_KEYS, statModifier, type CombatFoe, type MonsterData, type NpcData } from '../types';
import { foeCondition } from './CombatPanel';

const signed = (n: number) => (n >= 0 ? `+${n}` : `${n}`);

const ATTITUDE: Partial<Record<NonNullable<MonsterData['attitude']>, string>> = {
  damai: 'BERDAMAI',
  kawan: 'KAWAN',
  kabur: 'KABUR',
  lumpuh: 'PINGSAN',
};

/** Jenis damage yang masuk setengah, dua kali, atau tidak masuk sama sekali. */
const DEFENSES = [['vulnerable', 'Lemah terhadap'], ['resist', 'Tahan'], ['immune', 'Kebal']] as const;

/** Kartu detail monster atau NPC. HP maksimal monster tidak pernah ditampilkan. */
export function CreatureModal({
  monster,
  foes,
  npc,
  assetUrls,
  onTalk,
  onClose,
}: {
  monster?: MonsterData;
  /** Musuh sejenis yang sedang bertarung, supaya kondisinya sesuai pertarungan. */
  foes?: CombatFoe[];
  npc?: NpcData;
  assetUrls: Record<string, string>;
  /** Siapkan sapaan di kolom chat; kosong bila sedang bertarung. */
  onTalk?: (name: string) => void;
  onClose: () => void;
}) {
  const name = monster?.name || npc?.name || '';
  const image = monster ? resolveMonsterImageUrl(monster, assetUrls) : resolveNpcImageUrl(npc, assetUrls);
  const profile = monster ? monsterProfile(monster) : null;
  const states = monster ? (foes?.length ? foes : [monster]) : [];

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className={`glass-panel creature ${monster ? 'is-monster' : ''}`} role="dialog" aria-label={name} onClick={(e) => e.stopPropagation()}>
        <button type="button" aria-label="Tutup" className="dice-close" onClick={onClose}>
          <X size={22} />
        </button>
        <div className="creature-art">{image ? <img src={image} alt={name} /> : <span className="font-deco">{name.charAt(0)}</span>}</div>

        <div className="creature-body">
          <h2 className="font-deco gold-text">{name.toUpperCase()}</h2>
          {npc && <p className="font-lore creature-lore">{npc.role}</p>}
          {monster && profile && (
            <>
              <p className="font-lore creature-lore">{profile.persuasion.nature.replace(/^./, (c) => c.toUpperCase())}.</p>
              <ul className="creature-states">
                {states.map((f) => {
                  const calm = 'calm' in f ? f.calm : f.attitude;
                  const mood = calm ? ATTITUDE[calm] : undefined;
                  const condition = foeCondition(f.hp, f.hpMax);
                  return (
                    <li key={'key' in f ? f.key : f.id}>
                      <span>{states.length > 1 ? f.name : 'Kondisi'}</span>
                      <strong className="font-cz" style={{ color: mood ? '#8FD16F' : condition.color }}>
                        {mood || condition.label}
                      </strong>
                    </li>
                  );
                })}
              </ul>

              <div className="creature-stats">
                {STAT_KEYS.map(({ key, label }) => (
                  <div key={key}>
                    <span>{label}</span>
                    <strong className="font-cz">{signed(statModifier(profile.stats[key]))}</strong>
                    <small>{profile.stats[key]}</small>
                  </div>
                ))}
              </div>
              <div className="creature-facts">
                <span>
                  AC <strong>{monster.ac}</strong>
                </span>
                <span>
                  Gerak <strong>{profile.speed} kotak</strong>
                </span>
                <span>
                  Inisiatif <strong>{signed(profile.initMod)}</strong>
                </span>
              </div>

              {DEFENSES.some(([key]) => profile[key].length > 0) && (
                <div className="creature-facts">
                  {DEFENSES.filter(([key]) => profile[key].length > 0).map(([key, label]) => (
                    <span key={key}>
                      {label} <strong>{profile[key].join(', ')}</strong>
                    </span>
                  ))}
                </div>
              )}

              <h3 className="font-cz">SKILL</h3>
              <ul className="creature-skills">
                {profile.skills.map((sk) => (
                  <li key={sk.id}>
                    <strong>{sk.name}</strong>
                    <span className="font-cz">{sk.type === 'save' ? `Target ${sk.dc}${sk.damage ? ` · ${sk.damage}` : ''}` : `D20${signed(sk.hit ?? 0)} · ${sk.damage}`}{sk.damage && sk.dtype ? ` ${sk.dtype}` : ''}</span>
                    <p>{sk.desc}</p>
                  </li>
                ))}
              </ul>
            </>
          )}
          {onTalk && (
            <button type="button" className="btn-gold creature-talk" onClick={() => onTalk(name)}>
              AJAK BICARA
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
