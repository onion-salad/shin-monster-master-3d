import React from 'react';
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
import { MonsterScene3D } from '../three/MonsterScene3D';
import { AbilityPref, ElementType, MonsterInstance, TacticId } from '../types/game';
import { sfx } from '../utils/sound';

interface MonsterDetailPanelProps {
  monster: MonsterInstance;
  onUpdateMonster?: (updated: MonsterInstance) => void;
  show3D?: boolean;
  readOnly?: boolean;
}

const PREF_CYCLE: Record<AbilityPref, AbilityPref> = {
  normal: 'high',
  high: 'off',
  off: 'normal',
};

const PREF_BADGE: Record<AbilityPref, { label: string; cls: string }> = {
  high: { label: '◎ 優先', cls: 'bg-amber-500 text-slate-950 font-black' },
  normal: { label: '〇 通常', cls: 'bg-sky-700 text-white font-bold' },
  off: { label: '× 封印', cls: 'bg-slate-700 text-slate-400' },
};

export const MonsterDetailPanel: React.FC<MonsterDetailPanelProps> = ({
  monster,
  onUpdateMonster,
  show3D = true,
  readOnly = false,
}) => {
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
    { key: 'hp', label: '最大HP', barColor: 'bg-emerald-400' },
    { key: 'mp', label: '最大MP', barColor: 'bg-fuchsia-400' },
    { key: 'atk', label: '攻撃力', barColor: 'bg-rose-400' },
    { key: 'def', label: '守備力', barColor: 'bg-sky-400' },
    { key: 'agi', label: '素早さ', barColor: 'bg-amber-400' },
    { key: 'wis', label: '賢さ', barColor: 'bg-indigo-400' },
  ];

  const resistElems: ElementType[] = ['fire', 'ice', 'wind', 'earth', 'thunder', 'explosion', 'light', 'dark'];

  return (
    <div className="dq-window p-4 flex flex-col gap-3.5 text-sm">
      {/* Header + Optional 3D Showcase */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
        {show3D && (
          <div className="md:col-span-5 h-44 rounded-xl overflow-hidden border border-slate-600/80 bg-slate-950 relative">
            <MonsterScene3D mode="showcase" showcaseSpeciesId={sp.id} showcaseSize={monster.size} />
            <div className="absolute top-2 left-2 flex items-center gap-1.5">
              <span className={`px-2 py-0.5 text-xs rounded border ${RANK_COLORS[sp.rank]}`}>
                {sp.rank}ランク
              </span>
              <span className="px-2 py-0.5 text-xs rounded bg-slate-900/90 border border-amber-400/70 text-amber-300 font-bold">
                {monster.size}サイズ（{monster.size === 'L' ? '2枠' : '1枠'}）
              </span>
            </div>
          </div>
        )}

        <div className={show3D ? 'md:col-span-7 flex flex-col gap-2' : 'md:col-span-12 flex flex-col gap-2'}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs text-amber-300 font-bold">{sp.title}</div>
              <div className="text-lg font-black flex items-center gap-2">
                <span>{fam.icon}</span>
                <span>{monster.nickname}</span>
                {monster.plusValue > 0 && (
                  <span className="text-amber-400 text-base">+{monster.plusValue}</span>
                )}
              </div>
            </div>
            <div className="text-right">
              <div className="text-base font-black text-sky-300">Lv.{monster.level}</div>
              <div className="text-[11px] text-slate-400">
                次Lvまで {Math.max(0, expForNextLevel(monster.level) - monster.exp)} EXP
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 text-xs">
            <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-600">
              系統：{fam.name}
            </span>
            <span className="px-2 py-0.5 rounded bg-indigo-950 border border-indigo-500/60 text-indigo-200" title={personality.desc}>
              性格：{personality.name}
            </span>
            {isFourUniqueGrandparents && (
              <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400 text-amber-300 font-bold">
                ★祖父母4異系統ボーナス発動中（上限+100〜120）
              </span>
            )}
          </div>

          {/* Lineage Badges */}
          {monster.grandparentFamilies && (
            <div className="text-[11px] text-slate-300 bg-slate-900/70 px-2.5 py-1 rounded border border-slate-700/80 flex items-center gap-2">
              <span className="text-slate-400">血統（祖父母）：</span>
              {monster.grandparentFamilies.map((gf, i) => (
                <span key={i} title={FAMILY_INFO[gf].name} className="px-1.5 py-0.5 bg-slate-800 rounded">
                  {FAMILY_INFO[gf].icon} {FAMILY_INFO[gf].name.replace('系', '')}
                </span>
              ))}
            </div>
          )}

          <p className="text-xs text-slate-300 leading-relaxed">{sp.lore}</p>
        </div>
      </div>

      {/* 6 Stats Grid with Cap Bars */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 bg-slate-950/60 p-2.5 rounded-lg border border-slate-800">
        {statRows.map((row) => {
          const val = maxStats[row.key];
          const cap = caps[row.key];
          const pct = Math.min(100, Math.round((val / Math.max(1, cap)) * 100));
          return (
            <div key={row.key} className="bg-slate-900/80 px-2.5 py-1.5 rounded border border-slate-800">
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400 font-bold">{row.label}</span>
                <span className="font-black text-white">
                  {val} <span className="text-[10px] text-slate-400 font-normal">/ {cap}</span>
                </span>
              </div>
              <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div className={`h-full ${row.barColor}`} style={{ width: `${pct}%` }} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Traits & Elemental Resistances */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        <div className="bg-slate-950/60 p-2.5 rounded-lg border border-slate-800">
          <div className="text-xs font-bold text-amber-300 mb-1.5">発動特性（{monster.size}サイズ）</div>
          <div className="flex flex-wrap gap-1.5">
            {traits.map((tid) => {
              const tr = TRAITS[tid];
              return (
                <span
                  key={tid}
                  title={tr.desc}
                  className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-400/50 text-amber-200 text-xs font-bold cursor-help"
                >
                  ✦ {tr.name}
                </span>
              );
            })}
          </div>
        </div>

        <div className="bg-slate-950/60 p-2.5 rounded-lg border border-slate-800">
          <div className="text-xs font-bold text-sky-300 mb-1.5">属性耐性（弱点／軽減／無効）</div>
          <div className="grid grid-cols-4 gap-1 text-[11px]">
            {resistElems.map((el) => {
              const tier = sp.resistances[el] ?? 0;
              const label =
                tier >= 3 ? '無効' : tier === 2 ? '激減' : tier === 1 ? '軽減' : tier <= -1 ? '弱点' : '普通';
              const cls =
                tier >= 2
                  ? 'text-emerald-300 font-bold'
                  : tier === 1
                  ? 'text-sky-300'
                  : tier <= -1
                  ? 'text-rose-400 font-bold'
                  : 'text-slate-400';
              return (
                <div key={el} className="bg-slate-900 px-1.5 py-0.5 rounded flex justify-between">
                  <span>{ELEMENT_INFO[el].name}</span>
                  <span className={cls}>{label}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Tactic Selector */}
      {!readOnly && (
        <div className="bg-slate-950/70 p-2.5 rounded-lg border border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-xs font-bold text-amber-300 mr-2">AI作戦設定：</span>
            <span className="text-xs text-slate-300">{TACTIC_INFO[monster.tactic].desc}</span>
          </div>
          <select
            value={monster.tactic}
            onChange={(e) => handleTacticChange(e.target.value as TacticId)}
            className="bg-slate-900 border border-amber-400/70 rounded-lg px-2.5 py-1 text-xs font-bold text-white"
          >
            {(Object.keys(TACTIC_INFO) as TacticId[]).map((tid) => (
              <option key={tid} value={tid}>
                {TACTIC_INFO[tid].name}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Skill Trees & SP Allocation */}
      <div className="bg-slate-950/75 p-3 rounded-lg border border-slate-800 flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-amber-300">
            所持スキル（{monster.skillTrees.length}枠 — LvUP毎に+{monster.skillTrees.length * 3}SP獲得）
          </span>
          <span className="px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 font-black text-xs">
            残りSP：{monster.unspentSp} pt
          </span>
        </div>

        <div className="flex flex-col gap-2">
          {monster.skillTrees.map((st) => {
            const def = SKILL_TREES[st.treeId];
            if (!def) return null;
            const isMax = st.points >= def.maxPoints;
            return (
              <div key={st.treeId} className="bg-slate-900/90 p-2.5 rounded-lg border border-slate-700/80">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <div>
                    <span className="font-black text-white mr-2">{def.name}</span>
                    <span className="text-xs text-amber-300 font-bold">
                      {st.points} / {def.maxPoints} pt {isMax && '★MAX!'}
                    </span>
                    {def.evolvesToOnMax && (
                      <span className="ml-2 text-[11px] text-emerald-300">
                        (MAX配合で『{SKILL_TREES[def.evolvesToOnMax]?.name}』に進化)
                      </span>
                    )}
                  </div>
                  {!readOnly && !isMax && (
                    <div className="flex gap-1.5">
                      <button
                        onClick={() => handleAllocateSp(st.treeId, 10)}
                        disabled={monster.unspentSp <= 0}
                        className="dq-btn px-2.5 py-0.5 text-xs font-bold text-sky-200"
                      >
                        +10振分
                      </button>
                      <button
                        onClick={() => handleAllocateSp(st.treeId, 999)}
                        disabled={monster.unspentSp <= 0}
                        className="dq-btn px-2.5 py-0.5 text-xs font-bold text-amber-300"
                      >
                        MAX振分
                      </button>
                    </div>
                  )}
                </div>

                {/* Nodes progress pills */}
                <div className="flex flex-wrap gap-1.5">
                  {def.nodes.map((n, i) => {
                    const unlocked = st.points >= n.pointsRequired;
                    return (
                      <span
                        key={i}
                        className={`px-2 py-0.5 rounded text-[11px] border ${
                          unlocked
                            ? 'bg-sky-900/70 border-sky-400 text-white font-bold'
                            : 'bg-slate-950 border-slate-800 text-slate-500'
                        }`}
                      >
                        {n.pointsRequired}pt: {n.label}
                      </span>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Unlocked Abilities & AI Usage Frequency (◎ / 〇 / ×) */}
      <div className="bg-slate-950/75 p-3 rounded-lg border border-slate-800">
        <div className="text-xs font-bold text-sky-300 mb-2">
          習得済み特技とAI使用頻度（クリックで ◎優先 / 〇通常 / ×封印 を切替）
        </div>
        {abilities.length === 0 ? (
          <div className="text-xs text-slate-400">
            まだ特技を習得していません。上のスキルにSPを割り振ると特技を覚えます！
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {abilities.map((ab) => {
              const pref = monster.abilityPrefs[ab.id] ?? 'normal';
              const badge = PREF_BADGE[pref];
              return (
                <button
                  key={ab.id}
                  onClick={() => handleTogglePref(ab.id)}
                  disabled={readOnly}
                  title={ab.desc}
                  className="flex items-center justify-between bg-slate-900 hover:bg-slate-800 px-2.5 py-1.5 rounded border border-slate-700 text-left transition"
                >
                  <div>
                    <span className="font-bold text-white text-xs">{ab.name}</span>
                    <span className="ml-1.5 text-[11px] text-fuchsia-300">MP{ab.mpCost}</span>
                  </div>
                  <span className={`px-2 py-0.5 rounded text-[10px] ${badge.cls}`}>
                    {badge.label}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
