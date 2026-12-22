import React from 'react';
import { ChevronLeft } from 'lucide-react';
import type { CharacterSkill } from '../types';
import { RuneCircleSvg } from './Ornaments';

interface SkillDetailModalProps {
  skill: CharacterSkill;
  onUseSkill: (skill: CharacterSkill) => void;
  onClose: () => void;
}

export function SkillDetailModal({ skill, onUseSkill, onClose }: SkillDetailModalProps) {
  const accentBg =
    skill.accent === 'purple'
      ? 'radial-gradient(circle, #5D3BB3, #231647 80%)'
      : skill.accent === 'crimson'
        ? 'radial-gradient(circle, #B8422B, #3C140E 80%)'
        : skill.accent === 'blue'
          ? 'radial-gradient(circle, #356EA8, #14263E 80%)'
          : 'radial-gradient(circle, #A98338, #302411 80%)';

  const usesText = skill.uses < 0 ? '∞' : `${skill.uses}/${skill.usesMax}`;
  const outOfUses = skill.uses === 0;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="glass-panel"
        style={{
          width: '100%',
          maxWidth: 420,
          minHeight: 'min(680px, 95dvh)',
          padding: '20px 22px 28px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          textAlign: 'center',
          background:
            skill.accent === 'purple'
              ? 'radial-gradient(ellipse 80% 36% at 50% 24%, rgba(140,100,230,0.24), transparent 70%), #0A0807'
              : 'radial-gradient(ellipse 80% 36% at 50% 24%, rgba(214,170,90,0.2), transparent 70%), #0A0807',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
          <button
            type="button"
            aria-label="Kembali"
            onClick={onClose}
            style={{ background: 'none', border: 'none', color: '#E8CF8E', padding: 6 }}
          >
            <ChevronLeft size={26} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
          <div
            style={{
              position: 'relative',
              width: 220,
              height: 220,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <RuneCircleSvg
              size={216}
              color={skill.accent === 'purple' ? '#B49CF0' : '#E8CF8E'}
              opacity={0.42}
            />
            <span className="orbit-spark" style={{ animationDelay: '0s' }} />
            <span className="orbit-spark" style={{ animationDelay: '-3.5s' }} />
            <div
              style={{
                position: 'absolute',
                width: 96,
                height: 96,
                transform: 'rotate(45deg)',
                border: '1.5px solid #E8CF8E',
                background: accentBg,
                boxShadow: '0 0 32px rgba(154,123,230,0.45)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <span
                style={{
                  transform: 'rotate(-45deg)',
                  fontSize: 34,
                  color: '#FFF7E2',
                }}
              >
                {skill.icon}
              </span>
            </div>
          </div>

          <div>
            <div
              className="font-cz"
              style={{
                fontSize: 11,
                letterSpacing: '0.2em',
                color: skill.accent === 'purple' ? '#B49CF0' : '#C9A45C',
              }}
            >
              {skill.category}
            </div>
            <h2 className="font-deco gold-text" style={{ margin: '6px 0 10px', fontSize: 28 }}>
              {skill.name.toUpperCase()}
            </h2>
            <p className="font-lore" style={{ margin: 0, fontSize: 20, lineHeight: 1.45, color: '#E6DCC8' }}>
              {skill.description}
            </p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, width: '100%', marginTop: 6 }}>
            <div className="hair-box" style={{ padding: '14px 6px' }}>
              <div className="font-deco gold-text" style={{ fontSize: 18 }}>
                {skill.damage}
              </div>
              <div style={{ fontSize: 11, color: '#A89C86', marginTop: 4 }}>Damage</div>
            </div>
            <div className="hair-box" style={{ padding: '14px 6px' }}>
              <div className="font-deco gold-text" style={{ fontSize: 18 }}>
                {skill.range}
              </div>
              <div style={{ fontSize: 11, color: '#A89C86', marginTop: 4 }}>Jarak</div>
            </div>
            <div className="hair-box" style={{ padding: '14px 6px' }}>
              <div className="font-deco gold-text" style={{ fontSize: 18 }}>
                {usesText}
              </div>
              <div style={{ fontSize: 11, color: '#A89C86', marginTop: 4 }}>Pemakaian</div>
            </div>
          </div>
        </div>

        <button
          type="button"
          className="btn-gold"
          style={{ width: '100%', height: 54, marginTop: 22 }}
          disabled={outOfUses}
          onClick={() => onUseSkill(skill)}
        >
          {outOfUses ? 'PEMAKAIAN HABIS' : 'GUNAKAN'}
        </button>
      </div>
    </div>
  );
}
