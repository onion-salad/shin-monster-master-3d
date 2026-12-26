import React, { useEffect, useMemo, useState } from 'react';
import { FAMILY_INFO, RANK_COLORS, RANK_ORDER, SP_SKILL_COMBOS, SKILL_TREES, TRAITS } from '../data/skillsAndTraits';
import { FOUR_GRANDPARENT_RECIPES, SPECIAL_RECIPES, SPECIES_MAP } from '../data/speciesAndRecipes';
import {
  executeSynthesis,
  getInheritableSkills,
  getSynthesisOptions,
  getTotalSpOfMonster,
} from '../systems/monsterLogic';
import { MonsterScene3D } from '../three/MonsterScene3D';
import { MonsterInstance, Size } from '../types/game';
import { sfx } from '../utils/sound';

interface SynthesisPanelProps {
  ownedRoster: { mon: MonsterInstance; locationLabel: string }[];
  defeatedPool: MonsterInstance[];
  onCompleteSynthesis: (opts: {
    parentAUid: string;
    parentBUid: string;
    parentBFromDefeated: boolean;
    child: MonsterInstance;
  }) => void;
}

export const SynthesisPanel: React.FC<SynthesisPanelProps> = ({
  ownedRoster,
  defeatedPool,
  onCompleteSynthesis,
}) => {
  const [parentAUid, setParentAUid] = useState<string>('');
  const [parentBKey, setParentBKey] = useState<string>(''); // "owned:<uid>" or "defeated:<uid>"
  const [selectedSpeciesId, setSelectedSpeciesId] = useState<string>('');
  const [chosenTrees, setChosenTrees] = useState<string[]>([]);
  const [chosenSize, setChosenSize] = useState<Size>('S');
  const [showRecipeBook, setShowRecipeBook] = useState(false);
  const [justBornChild, setJustBornChild] = useState<MonsterInstance | null>(null);

  const parentA = useMemo(
    () => ownedRoster.find((r) => r.mon.uid === parentAUid)?.mon ?? null,
    [ownedRoster, parentAUid]
  );

  const parentBInfo = useMemo(() => {
    if (!parentBKey) return null;
    if (parentBKey.startsWith('owned:')) {
      const uid = parentBKey.slice(6);
      const found = ownedRoster.find((r) => r.mon.uid === uid);
      return found ? { mon: found.mon, fromDefeated: false } : null;
    }
    if (parentBKey.startsWith('defeated:')) {
      const uid = parentBKey.slice(9);
      const found = defeatedPool.find((d) => d.uid === uid);
      return found ? { mon: found, fromDefeated: true } : null;
    }
    return null;
  }, [parentBKey, ownedRoster, defeatedPool]);

  const synthOptions = useMemo(() => {
    if (!parentA || !parentBInfo || parentA.uid === parentBInfo.mon.uid) return [];
    return getSynthesisOptions(parentA, parentBInfo.mon);
  }, [parentA, parentBInfo]);

  useEffect(() => {
    if (synthOptions.length > 0) {
      const first = synthOptions[0];
      setSelectedSpeciesId(first.species.id);
      setChosenSize(first.species.defaultSize);
    } else {
      setSelectedSpeciesId('');
    }
  }, [synthOptions]);

  const selectedSpecies = selectedSpeciesId ? SPECIES_MAP[selectedSpeciesId] : null;

  const inheritableSkills = useMemo(() => {
    if (!parentA || !parentBInfo || !selectedSpecies) return [];
    return getInheritableSkills(parentA, parentBInfo.mon, selectedSpecies);
  }, [parentA, parentBInfo, selectedSpecies]);

  useEffect(() => {
    if (inheritableSkills.length > 0) {
      setChosenTrees(inheritableSkills.slice(0, 3).map((s) => s.treeId));
    } else {
      setChosenTrees([]);
    }
  }, [inheritableSkills]);

  const canChooseLSize = useMemo(() => {
    if (!parentA || !parentBInfo || !selectedSpecies) return false;
    if (selectedSpecies.defaultSize === 'L') return true;
    if (parentA.size === 'L' || parentBInfo.mon.size === 'L') return true;
    return RANK_ORDER.indexOf(selectedSpecies.rank) >= RANK_ORDER.indexOf('C');
  }, [parentA, parentBInfo, selectedSpecies]);

  const toggleSkillChoice = (treeId: string) => {
    sfx.cursor();
    setChosenTrees((prev) => {
      if (prev.includes(treeId)) {
        if (prev.length <= 1) return prev; // Need at least 1 skill
        return prev.filter((id) => id !== treeId);
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), treeId];
      }
      return [...prev, treeId];
    });
  };

  const handleDoSynthesis = () => {
    if (!parentA || !parentBInfo || !selectedSpecies) return;
    // Prevent fusing away your very last owned monster if you only have 1 owned and fuse with another owned
    if (!parentBInfo.fromDefeated && ownedRoster.length <= 2 && chosenSize === 'L') {
      // still results in 1 monster, which is valid!
    }
    if (!parentBInfo.fromDefeated && ownedRoster.length < 2) return;

    const child = executeSynthesis({
      parentA,
      parentB: parentBInfo.mon,
      targetSpeciesId: selectedSpecies.id,
      chosenTreeIds: chosenTrees.length > 0 ? chosenTrees : [selectedSpecies.innateSkillId],
      chosenSize,
    });

    sfx.synthesis();
    setJustBornChild(child);
    onCompleteSynthesis({
      parentAUid: parentA.uid,
      parentBUid: parentBInfo.mon.uid,
      parentBFromDefeated: parentBInfo.fromDefeated,
      child,
    });
    setParentAUid('');
    setParentBKey('');
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Top Banner + Recipe Book Button */}
      <div className="dq-window-gold p-3.5 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-black text-amber-300">
            🔮 配合のほこら（倒した相手モンスターも親に選択可能！）
          </h3>
          <p className="text-xs text-slate-300">
            生まれた子どもは<strong>両親の高い方のレベル</strong>と<strong>合計SPの半分</strong>を引き継ぎます。スキルMAXで配合すると極意・SPスキルへ進化！
          </p>
        </div>
        <button
          onClick={() => {
            sfx.cursor();
            setShowRecipeBook((v) => !v);
          }}
          className="dq-btn px-3 py-1.5 text-xs font-bold text-amber-300"
        >
          📖 {showRecipeBook ? 'レシピ図鑑を閉じる' : '特殊・Xランク＆SP進化レシピ図鑑'}
        </button>
      </div>

      {/* Recipe Reference Drawer */}
      {showRecipeBook && (
        <div className="dq-window p-4 grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs max-h-80 overflow-y-auto">
          <div>
            <div className="font-black text-amber-300 mb-1.5">★ 主な特殊配合レシピ</div>
            <ul className="space-y-1 text-slate-200">
              {SPECIAL_RECIPES.map((r, idx) => (
                <li key={idx} className="bg-slate-900/80 px-2 py-1 rounded border border-slate-800">
                  <span className="text-amber-300 font-bold">⇒ {SPECIES_MAP[r.resultId]?.name}({SPECIES_MAP[r.resultId]?.rank})</span>
                  <div className="text-[11px] text-slate-400">{r.label}</div>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <div className="font-black text-fuchsia-300 mb-1.5">👑 祖父母4体配合（Xランク）</div>
            <ul className="space-y-1 text-slate-200">
              {FOUR_GRANDPARENT_RECIPES.map((r, idx) => (
                <li key={idx} className="bg-slate-900/80 px-2 py-1.5 rounded border border-fuchsia-500/40">
                  <div className="font-bold text-fuchsia-300">
                    ⇒ {SPECIES_MAP[r.resultId]?.name} (親{r.minParentRank}ランク以上)
                  </div>
                  <div className="text-[11px] text-slate-300">{r.label}</div>
                </li>
              ))}
            </ul>
            <div className="mt-2 p-2 rounded bg-amber-500/10 border border-amber-400/40 text-amber-200 text-[11px]">
              💡 祖父母4体がすべて異なる4系統になると、どんなモンスターでも全ステータス上限+100〜120の<strong>4異系統ボーナス</strong>が発動します！
            </div>
          </div>
          <div>
            <div className="font-black text-sky-300 mb-1.5">✦ SPスキル進化組み合わせ（両方MAXで配合）</div>
            <ul className="space-y-1 text-slate-200">
              {SP_SKILL_COMBOS.map((c, idx) => (
                <li key={idx} className="bg-slate-900/80 px-2 py-1.5 rounded border border-sky-500/40">
                  <div className="font-bold text-sky-300">⇒ {SKILL_TREES[c.resultTreeId]?.name}</div>
                  <div className="text-[11px] text-slate-300">
                    {SKILL_TREES[c.treeA]?.name} × {SKILL_TREES[c.treeB]?.name}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Newly Born Celebration Banner */}
      {justBornChild && (
        <div className="dq-window-gold p-4 flex flex-col sm:flex-row items-center gap-4">
          <div className="w-40 h-36 rounded-xl overflow-hidden bg-slate-950 border border-amber-400 shrink-0">
            <MonsterScene3D
              mode="synthesis"
              synthChildId={justBornChild.speciesId}
            />
          </div>
          <div className="flex-1">
            <div className="text-xs text-amber-300 font-black">✨ 配合誕生！！</div>
            <div className="text-xl font-black text-white">
              {SPECIES_MAP[justBornChild.speciesId]?.name} +{justBornChild.plusValue}（Lv.{justBornChild.level} / {justBornChild.size}サイズ）
            </div>
            <p className="text-xs text-slate-300 mt-1">
              引き継ぎSP <strong>{justBornChild.unspentSp} pt</strong> を獲得して仲間になりました！「パーティ編成・スキル振分」タブでSPを割り振り、必ずメインかスタンバイ（計8枠内）に編成してください。
            </p>
          </div>
          <button
            onClick={() => setJustBornChild(null)}
            className="dq-btn px-3 py-1.5 text-xs font-bold text-white"
          >
            閉じる
          </button>
        </div>
      )}

      {/* Parent 1 & Parent 2 Selection Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Parent A: From Owned Roster */}
        <div className="lg:col-span-4 dq-window p-3 flex flex-col gap-2">
          <div className="text-xs font-black text-sky-300">
            ① 親モンスター1（手持ちから選択）
          </div>
          <div className="flex flex-col gap-1.5 max-h-72 overflow-y-auto pr-1">
            {ownedRoster.map(({ mon, locationLabel }) => {
              const sp = SPECIES_MAP[mon.speciesId];
              const selected = parentAUid === mon.uid;
              const disabled = parentBKey === `owned:${mon.uid}`;
              return (
                <button
                  key={mon.uid}
                  disabled={disabled}
                  onClick={() => {
                    sfx.cursor();
                    setParentAUid(mon.uid);
                  }}
                  className={`p-2 rounded-lg border text-left transition flex items-center justify-between ${
                    selected
                      ? 'bg-sky-900/80 border-amber-400'
                      : 'bg-slate-900/80 border-slate-700 hover:border-slate-500'
                  } ${disabled ? 'opacity-35 cursor-not-allowed' : ''}`}
                >
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className={`px-1.5 py-0.2 text-[10px] rounded border ${RANK_COLORS[sp.rank]}`}>
                        {sp.rank}
                      </span>
                      <span className="font-bold text-xs text-white">
                        {FAMILY_INFO[sp.family].icon} {mon.nickname}
                      </span>
                      {mon.plusValue > 0 && <span className="text-[11px] text-amber-300">+{mon.plusValue}</span>}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Lv.{mon.level} / {mon.size}枠 / 総SP:{getTotalSpOfMonster(mon)}
                    </div>
                  </div>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                    {locationLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Parent B: Defeated Opponent Pool OR Owned Roster */}
        <div className="lg:col-span-4 dq-window p-3 flex flex-col gap-2">
          <div className="text-xs font-black text-rose-300">
            ② 親モンスター2（★直前に倒した相手 または 手持ち）
          </div>
          <div className="flex flex-col gap-1.5 max-h-72 overflow-y-auto pr-1">
            {defeatedPool.length > 0 && (
              <div className="text-[11px] font-bold text-amber-300 px-1">
                ▼ 直前の試合で倒した相手（タダで高Lv＆素材吸収！）
              </div>
            )}
            {defeatedPool.map((mon) => {
              const sp = SPECIES_MAP[mon.speciesId];
              const key = `defeated:${mon.uid}`;
              const selected = parentBKey === key;
              return (
                <button
                  key={key}
                  onClick={() => {
                    sfx.cursor();
                    setParentBKey(key);
                  }}
                  className={`p-2 rounded-lg border text-left transition flex items-center justify-between ${
                    selected
                      ? 'bg-rose-900/80 border-amber-400'
                      : 'bg-rose-950/40 border-rose-500/50 hover:border-rose-300'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className={`px-1.5 py-0.2 text-[10px] rounded border ${RANK_COLORS[sp.rank]}`}>
                        {sp.rank}
                      </span>
                      <span className="font-bold text-xs text-white">
                        {FAMILY_INFO[sp.family].icon} {mon.nickname}
                      </span>
                    </div>
                    <div className="text-[11px] text-rose-200">
                      Lv.{mon.level} / {mon.size}枠 / 総SP:{getTotalSpOfMonster(mon)}
                    </div>
                  </div>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-600 text-white font-bold">
                    撃破相手
                  </span>
                </button>
              );
            })}

            <div className="text-[11px] font-bold text-sky-300 px-1 mt-1">
              ▼ 自分の手持ちモンスター
            </div>
            {ownedRoster.map(({ mon, locationLabel }) => {
              const sp = SPECIES_MAP[mon.speciesId];
              const key = `owned:${mon.uid}`;
              const selected = parentBKey === key;
              const disabled = parentAUid === mon.uid;
              return (
                <button
                  key={key}
                  disabled={disabled}
                  onClick={() => {
                    sfx.cursor();
                    setParentBKey(key);
                  }}
                  className={`p-2 rounded-lg border text-left transition flex items-center justify-between ${
                    selected
                      ? 'bg-sky-900/80 border-amber-400'
                      : 'bg-slate-900/80 border-slate-700 hover:border-slate-500'
                  } ${disabled ? 'opacity-35 cursor-not-allowed' : ''}`}
                >
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className={`px-1.5 py-0.2 text-[10px] rounded border ${RANK_COLORS[sp.rank]}`}>
                        {sp.rank}
                      </span>
                      <span className="font-bold text-xs text-white">
                        {FAMILY_INFO[sp.family].icon} {mon.nickname}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Lv.{mon.level} / {mon.size}枠 / 総SP:{getTotalSpOfMonster(mon)}
                    </div>
                  </div>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                    {locationLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 3: Offspring Preview + Skill Inheritance + Execute */}
        <div className="lg:col-span-4 dq-window-gold p-3.5 flex flex-col gap-3">
          <div className="text-xs font-black text-amber-300">③ 誕生候補と継承スキルの決定</div>
          {!parentA || !parentBInfo ? (
            <div className="text-xs text-slate-400 py-12 text-center">
              左から親モンスター2体を選択すると、誕生候補と進化スキルが3Dプレビュー表示されます。
            </div>
          ) : (
            <>
              {/* Candidate Species Selector */}
              <div className="flex flex-col gap-1.5">
                {synthOptions.map((opt) => {
                  const active = selectedSpeciesId === opt.species.id;
                  return (
                    <button
                      key={opt.species.id}
                      onClick={() => {
                        sfx.cursor();
                        setSelectedSpeciesId(opt.species.id);
                        setChosenSize(opt.species.defaultSize);
                      }}
                      className={`p-2 rounded-lg border text-left transition flex items-center justify-between ${
                        active
                          ? 'bg-amber-500/25 border-amber-300'
                          : 'bg-slate-900/80 border-slate-700 hover:border-slate-500'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className={`px-1.5 py-0.5 text-[10px] rounded border ${RANK_COLORS[opt.species.rank]}`}>
                          {opt.species.rank}
                        </span>
                        <span className="font-black text-xs text-white">
                          {FAMILY_INFO[opt.species.family].icon} {opt.species.name}
                        </span>
                      </div>
                      <span className="text-[10px] text-amber-300 font-bold">{opt.recipeLabel}</span>
                    </button>
                  );
                })}
              </div>

              {/* 3D Preview of Selected Offspring */}
              {selectedSpecies && (
                <>
                  <div className="h-36 rounded-xl overflow-hidden bg-slate-950 border border-slate-700 relative">
                    <MonsterScene3D
                      mode="showcase"
                      showcaseSpeciesId={selectedSpecies.id}
                      showcaseSize={chosenSize}
                    />
                    <div className="absolute bottom-1.5 left-2 right-2 flex justify-between text-[11px] bg-slate-950/80 px-2 py-0.5 rounded">
                      <span className="text-amber-300 font-bold">
                        継承Lv.{Math.max(parentA.level, parentBInfo.mon.level)}
                      </span>
                      <span className="text-sky-300 font-bold">
                        初期SP：{Math.floor((getTotalSpOfMonster(parentA) + getTotalSpOfMonster(parentBInfo.mon)) / 2) + 20} pt
                      </span>
                    </div>
                  </div>

                  {/* Size Toggle (S / L) */}
                  <div className="flex items-center justify-between bg-slate-900/80 px-2.5 py-1.5 rounded border border-slate-700 text-xs">
                    <span className="text-slate-300 font-bold">サイズ選択：</span>
                    <div className="flex gap-1.5">
                      <button
                        onClick={() => setChosenSize('S')}
                        className={`px-2.5 py-0.5 rounded font-bold ${
                          chosenSize === 'S' ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        S (1枠)
                      </button>
                      <button
                        disabled={!canChooseLSize}
                        onClick={() => setChosenSize('L')}
                        className={`px-2.5 py-0.5 rounded font-bold ${
                          chosenSize === 'L'
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-slate-800 text-slate-300 disabled:opacity-35'
                        }`}
                      >
                        L (2枠・2回行動)
                      </button>
                    </div>
                  </div>

                  <div className="text-[11px] text-slate-300">
                    特性：{(chosenSize === 'L' ? selectedSpecies.traitsL : selectedSpecies.traitsS)
                      .map((t) => TRAITS[t].name)
                      .join(' / ')}
                  </div>

                  {/* Choose up to 3 Skill Trees */}
                  <div>
                    <div className="text-[11px] font-bold text-sky-300 mb-1">
                      継承・進化スキルを3つまで選択（選択中 {chosenTrees.length}/3）
                    </div>
                    <div className="flex flex-col gap-1 max-h-36 overflow-y-auto">
                      {inheritableSkills.map((sk) => {
                        const checked = chosenTrees.includes(sk.treeId);
                        return (
                          <button
                            key={sk.treeId}
                            onClick={() => toggleSkillChoice(sk.treeId)}
                            className={`px-2 py-1 rounded border text-left text-xs flex items-center justify-between ${
                              checked
                                ? 'bg-sky-900/80 border-sky-400 text-white font-bold'
                                : 'bg-slate-900 border-slate-800 text-slate-400'
                            }`}
                          >
                            <span>
                              {checked ? '☑ ' : '☐ '}
                              {sk.name}
                            </span>
                            <span className="text-[10px] text-amber-300">{sk.sourceLabel}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <button
                    onClick={handleDoSynthesis}
                    disabled={!parentBInfo.fromDefeated && ownedRoster.length < 2}
                    className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 font-black text-sm shadow-lg hover:brightness-110 transition disabled:opacity-40"
                  >
                    ✨ この組み合わせで配合する！
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
