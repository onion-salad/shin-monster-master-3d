import React, { useState } from 'react';
import {
  ELEMENT_INFO,
  FAMILY_INFO,
  PERSONALITIES,
  RANK_COLORS,
  SKILL_TREES,
  TACTIC_INFO,
  TRAITS,
} from '../data/skillsAndTraits';
import { SPECIES_MAP } from '../data/speciesAndRecipes';
import {
  calculateMaxStats,
  calculateStatCaps,
  expForNextLevel,
  getLineageCapBonus,
  getMonsterTraits,
  getUnlockedAbilities,
} from '../systems/monsterLogic';
import { AbilityPref, ElementType, MonsterInstance, TacticId } from '../types/game';
import { sfx } from '../utils/sound';
import { SPECIES_MOTION_CATALOG } from '../three/monsterMotionProfiles';
import { MonsterPortrait } from './MonsterPortrait';

interface MonsterDetailPanelProps {
  monster: MonsterInstance;
  onUpdateMonster?: (updated: MonsterInstance) => void;
  readOnly?: boolean;
  defaultTab?: 'sp' | 'stats' | 'ai';
}

const PREF_CYCLE: Record<AbilityPref, AbilityPref> = {
  normal: 'high',
  high: 'off',
  off: 'normal',
};

const PREF_BADGE: Record<AbilityPref, { label: string; cls: string }> = {
  high: { label: '◎優先', cls: 'bg-amber-400 text-slate-950 font-black' },
  normal: { label: '〇通常', cls: 'bg-sky-700 text-white font-bold' },
  off: { label: '×封印', cls: 'bg-slate-800 text-slate-400' },
};

export const MonsterDetailPanel: React.FC<MonsterDetailPanelProps> = ({
  monster,
  onUpdateMonster,
  readOnly = false,
  defaultTab = 'sp',
}) => {
  const [subTab, setSubTab] = useState<'sp' | 'stats' | 'ai'>(defaultTab);
  const sp = SPECIES_MAP[monster.speciesId];
  const fam = FAMILY_INFO[sp.family];
  const maxStats = calculateMaxStats(monster);
  const caps = calculateStatCaps(monster);
  const traits = getMonsterTraits(monster);
  const abilities = getUnlockedAbilities(monster);
  const { isFourUniqueGrandparents } = getLineageCapBonus(monster);
  const personality = PERSONALITIES[monster.personality];

  const handleAllocateSp = (treeId: string, amount: number) => {
    if (readOnly || !onUpdateMonster) return;
    const def = SKILL_TREES[treeId];
    if (!def || monster.unspentSp <= 0) return;

    const clone: MonsterInstance = JSON.parse(JSON.stringify(monster));
    const entry = clone.skillTrees.find((t) => t.treeId === treeId);
    if (!entry) return;

    const room = def.maxPoints - entry.points;
    const actual = Math.min(room, clone.unspentSp, amount);
    if (actual <= 0) return;

    entry.points += actual;
    clone.unspentSp -= actual;
    const newMax = calculateMaxStats(clone);
    clone.currentHp = newMax.hp;
    clone.currentMp = newMax.mp;
    sfx.confirm();
    onUpdateMonster(clone);
  };

  const handleTogglePref = (abilityId: string) => {
    if (readOnly || !onUpdateMonster) return;
    const clone: MonsterInstance = JSON.parse(JSON.stringify(monster));
    const cur = clone.abilityPrefs[abilityId] ?? 'normal';
    clone.abilityPrefs[abilityId] = PREF_CYCLE[cur];
    sfx.cursor();
    onUpdateMonster(clone);
  };

  const handleTacticChange = (tactic: TacticId) => {
    if (readOnly || !onUpdateMonster) return;
    const clone: MonsterInstance = JSON.parse(JSON.stringify(monster));
    clone.tactic = tactic;
    sfx.cursor();
    onUpdateMonster(clone);
  };

  const statRows: { key: keyof typeof maxStats; label: string; barColor: string }[] = [
    { key: 'hp', label: 'HP', barColor: 'bg-emerald-400' },
    { key: 'mp', label: 'MP', barColor: 'bg-fuchsia-400' },
    { key: 'atk', label: '攻撃', barColor: 'bg-rose-400' },
    { key: 'def', label: '守備', barColor: 'bg-sky-400' },
    { key: 'agi', label: '素早', barColor: 'bg-amber-400' },
    { key: 'wis', label: '賢さ', barColor: 'bg-indigo-400' },
  ];

  const resistElems: ElementType[] = ['fire', 'ice', 'wind', 'earth', 'thunder', 'explosion', 'light', 'dark'];

  return (
    <div className="flex flex-col h-full min-h-0 gap-2 text-xs">
      {/* Compact Monster Identity Strip + Subtabs */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <MonsterPortrait speciesId={sp.id} size={monster.size} className="w-11 h-11" selected />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className={`px-1 text-[9px] rounded border ${RANK_COLORS[sp.rank]}`}>{sp.rank}</span>
              <span className="font-black text-sm text-white truncate">{monster.nickname}</span>
              {monster.plusValue > 0 && (
                <span className="text-amber-300 font-black text-xs">+{monster.plusValue}</span>
              )}
              <span className="text-sky-300 font-black text-xs">Lv.{monster.level}</span>
            </div>
            <div className="text-[10px] text-slate-300 truncate">
              {fam.icon} {fam.name} ・ 性格:{personality.name}
              {isFourUniqueGrandparents && <span className="text-amber-300 ml-1">★4異系統</span>}
            </div>
            {SPECIES_MOTION_CATALOG[sp.id] && (
              <div className="text-[9px] text-emerald-300/90 truncate">
                🐾 生態：{SPECIES_MOTION_CATALOG[sp.id].habitLabel}
              </div>
            )}
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="flex gap-1 shrink-0">
          <button
            onClick={() => {
              sfx.cursor();
              setSubTab('sp');
            }}
            className={`px-2.5 py-1.5 rounded-lg font-black text-[11px] border ${
              subTab === 'sp'
                ? 'bg-amber-400 text-slate-950 border-white'
                : 'bg-slate-900/90 text-slate-300 border-slate-700'
            }`}
          >
            ⚡SP{monster.unspentSp > 0 ? `(${monster.unspentSp})` : ''}
          </button>
          <button
            onClick={() => {
              sfx.cursor();
              setSubTab('ai');
            }}
            className={`px-2.5 py-1.5 rounded-lg font-black text-[11px] border ${
              subTab === 'ai'
                ? 'bg-amber-400 text-slate-950 border-white'
                : 'bg-slate-900/90 text-slate-300 border-slate-700'
            }`}
          >
            🎯作戦・技
          </button>
          <button
            onClick={() => {
              sfx.cursor();
              setSubTab('stats');
            }}
            className={`px-2.5 py-1.5 rounded-lg font-black text-[11px] border ${
              subTab === 'stats'
                ? 'bg-amber-400 text-slate-950 border-white'
                : 'bg-slate-900/90 text-slate-300 border-slate-700'
            }`}
          >
            📊能力
          </button>
        </div>
      </div>

      {/* Scrollable Inner Drawer Content */}
      <div className="flex-1 overflow-y-auto pr-0.5 space-y-2 min-h-0">
        {subTab === 'sp' && (
          <>
            <div className="flex items-center justify-between bg-slate-950/70 px-2.5 py-1 rounded-lg border border-slate-800">
              <span className="text-[11px] text-slate-300">
                所持スキル {monster.skillTrees.length}枠（LvUP毎 +{monster.skillTrees.length * 3}SP）
              </span>
              <span className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 font-black text-[11px]">
                残りSP: {monster.unspentSp} pt
              </span>
            </div>

            {monster.skillTrees.map((st) => {
              const def = SKILL_TREES[st.treeId];
              if (!def) return null;
              const isMax = st.points >= def.maxPoints;
              return (
                <div key={st.treeId} className="bg-slate-900/85 p-2 rounded-xl border border-slate-700/80">
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <div className="min-w-0">
                      <span className="font-black text-white mr-1.5">{def.name}</span>
                      <span className="text-[11px] text-amber-300 font-bold">
                        {st.points}/{def.maxPoints} {isMax && '★MAX'}
                      </span>
                    </div>
                    {!readOnly && !isMax && (
                      <div className="flex gap-1 shrink-0">
                        <button
                          onClick={() => handleAllocateSp(st.treeId, 10)}
                          disabled={monster.unspentSp <= 0}
                          className="dq-btn px-2 py-0.5 text-[10px] font-black text-sky-200"
                        >
                          +10
                        </button>
                        <button
                          onClick={() => handleAllocateSp(st.treeId, 25)}
                          disabled={monster.unspentSp <= 0}
                          className="dq-btn px-2 py-0.5 text-[10px] font-black text-sky-200"
                        >
                          +25
                        </button>
                        <button
                          onClick={() => handleAllocateSp(st.treeId, 999)}
                          disabled={monster.unspentSp <= 0}
                          className="dq-btn px-2 py-0.5 text-[10px] font-black text-amber-300"
                        >
                          MAX
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {def.nodes.map((n, i) => {
                      const unlocked = st.points >= n.pointsRequired;
                      return (
                        <span
                          key={i}
                          className={`px-1.5 py-0.2 rounded text-[10px] border ${
                            unlocked
                              ? 'bg-sky-900/80 border-sky-400 text-white font-bold'
                              : 'bg-slate-950 border-slate-800 text-slate-500'
                          }`}
                        >
                          {n.pointsRequired}:{n.label}
                        </span>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </>
        )}

        {subTab === 'ai' && (
          <>
            {!readOnly && (
              <div className="bg-slate-900/85 p-2 rounded-xl border border-slate-700 flex items-center justify-between gap-2">
                <span className="font-black text-amber-300 text-[11px] shrink-0">AI作戦：</span>
                <select
                  value={monster.tactic}
                  onChange={(e) => handleTacticChange(e.target.value as TacticId)}
                  className="bg-slate-950 border border-amber-400/70 rounded-lg px-2 py-1 text-xs font-bold text-white flex-1"
                >
                  {(Object.keys(TACTIC_INFO) as TacticId[]).map((tid) => (
                    <option key={tid} value={tid}>
                      {TACTIC_INFO[tid].name} — {TACTIC_INFO[tid].desc}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="text-[10px] text-sky-300 font-bold px-0.5">
              習得特技（タップで ◎優先 / 〇通常 / ×封印 切替）
            </div>
            {abilities.length === 0 ? (
              <div className="text-[11px] text-slate-400 bg-slate-950/60 p-3 rounded-lg border border-slate-800">
                特技未習得です。「⚡SP」タブでスキルポイントを割り振ると特技を覚えます！
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-1.5">
                {abilities.map((ab) => {
                  const pref = monster.abilityPrefs[ab.id] ?? 'normal';
                  const badge = PREF_BADGE[pref];
                  return (
                    <button
                      key={ab.id}
                      onClick={() => handleTogglePref(ab.id)}
                      disabled={readOnly}
                      className="flex items-center justify-between bg-slate-900/90 hover:bg-slate-800 px-2 py-1.5 rounded-lg border border-slate-700 text-left"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-white text-[11px] truncate">{ab.name}</div>
                        <div className="text-[9px] text-fuchsia-300">消費MP {ab.mpCost}</div>
                      </div>
                      <span className={`px-1.5 py-0.5 rounded text-[9px] shrink-0 ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}

        {subTab === 'stats' && (
          <>
            <div className="grid grid-cols-3 gap-1.5">
              {statRows.map((row) => {
                const val = maxStats[row.key];
                const cap = caps[row.key];
                const pct = Math.min(100, Math.round((val / Math.max(1, cap)) * 100));
                return (
                  <div key={row.key} className="bg-slate-900/85 px-2 py-1 rounded-lg border border-slate-800">
                    <div className="flex justify-between text-[10px]">
                      <span className="text-slate-400 font-bold">{row.label}</span>
                      <span className="font-black text-white">
                        {val}<span className="text-[9px] text-slate-500">/{cap}</span>
                      </span>
                    </div>
                    <div className="w-full h-1 bg-slate-800 rounded-full overflow-hidden mt-0.5">
                      <div className={`h-full ${row.barColor}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap gap-1">
              {traits.map((tid) => (
                <span
                  key={tid}
                  title={TRAITS[tid].desc}
                  className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-400/50 text-amber-200 text-[10px] font-bold"
                >
                  ✦ {TRAITS[tid].name}
                </span>
              ))}
              <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-[10px] text-slate-400">
                次Lvまで {Math.max(0, expForNextLevel(monster.level) - monster.exp)} EXP
              </span>
            </div>

            <div className="grid grid-cols-4 gap-1 text-[10px]">
              {resistElems.map((el) => {
                const tier = sp.resistances[el] ?? 0;
                const label = tier >= 3 ? '無効' : tier === 2 ? '激減' : tier === 1 ? '軽減' : tier <= -1 ? '弱点' : '普通';
                const cls =
                  tier >= 2 ? 'text-emerald-300 font-bold' : tier === 1 ? 'text-sky-300' : tier <= -1 ? 'text-rose-400 font-bold' : 'text-slate-400';
                return (
                  <div key={el} className="bg-slate-900/80 px-1.5 py-0.5 rounded flex justify-between">
                    <span>{ELEMENT_INFO[el].name}</span>
                    <span className={cls}>{label}</span>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
