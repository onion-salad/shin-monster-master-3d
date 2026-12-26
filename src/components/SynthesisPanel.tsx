import React, { useEffect, useMemo, useState } from 'react';
import { RANK_ORDER, TRAITS } from '../data/skillsAndTraits';
import { SPECIES_MAP } from '../data/speciesAndRecipes';
import {
  executeSynthesis,
  getInheritableSkills,
  getSynthesisOptions,
  getTotalSpOfMonster,
} from '../systems/monsterLogic';
import { MonsterInstance, Size } from '../types/game';
import { sfx } from '../utils/sound';
import { MonsterPortrait } from './MonsterPortrait';

interface SynthesisPanelProps {
  ownedRoster: { mon: MonsterInstance; locationLabel: string }[];
  defeatedPool: MonsterInstance[];
  onPreviewChange?: (parents: [string, string] | null, childId: string | null, childSize: Size) => void;
  onOpenRecipes?: () => void;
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
  onPreviewChange,
  onOpenRecipes,
  onCompleteSynthesis,
}) => {
  const [stepTab, setStepTab] = useState<'p1' | 'p2' | 'confirm'>('p1');
  const [parentAUid, setParentAUid] = useState<string>(() => ownedRoster[0]?.mon.uid ?? '');
  const [parentBKey, setParentBKey] = useState<string>(() => {
    if (defeatedPool[0]) return `defeated:${defeatedPool[0].uid}`;
    if (ownedRoster[1]) return `owned:${ownedRoster[1].mon.uid}`;
    return '';
  });
  const [selectedSpeciesId, setSelectedSpeciesId] = useState<string>('');
  const [chosenTrees, setChosenTrees] = useState<string[]>([]);
  const [chosenSize, setChosenSize] = useState<Size>('S');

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
      setSelectedSpeciesId(synthOptions[0].species.id);
      setChosenSize(synthOptions[0].species.defaultSize);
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

  // Sync live 3D Altar pedestals above the HUD!
  useEffect(() => {
    if (!onPreviewChange) return;
    const p1Id = parentA?.speciesId ?? '';
    const p2Id = parentBInfo?.mon.speciesId ?? '';
    onPreviewChange(p1Id || p2Id ? [p1Id, p2Id] : null, selectedSpeciesId || null, chosenSize);
  }, [parentA, parentBInfo, selectedSpeciesId, chosenSize, onPreviewChange]);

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
        if (prev.length <= 1) return prev;
        return prev.filter((id) => id !== treeId);
      }
      if (prev.length >= 3) return [...prev.slice(1), treeId];
      return [...prev, treeId];
    });
  };

  const handleDoSynthesis = () => {
    if (!parentA || !parentBInfo || !selectedSpecies) return;
    if (!parentBInfo.fromDefeated && ownedRoster.length < 2) return;

    const child = executeSynthesis({
      parentA,
      parentB: parentBInfo.mon,
      targetSpeciesId: selectedSpecies.id,
      chosenTreeIds: chosenTrees.length > 0 ? chosenTrees : [selectedSpecies.innateSkillId],
      chosenSize,
    });

    sfx.synthesis();
    onCompleteSynthesis({
      parentAUid: parentA.uid,
      parentBUid: parentBInfo.mon.uid,
      parentBFromDefeated: parentBInfo.fromDefeated,
      child,
    });
    setParentAUid('');
    setParentBKey('');
    setStepTab('p1');
  };

  return (
    <div className="flex flex-col h-full min-h-0 gap-2 text-xs">
      {/* Compact 3-Step Altar Selector Bar */}
      <div className="flex items-center justify-between gap-1.5 shrink-0">
        <div className="grid grid-cols-3 gap-1.5 flex-1">
          <button
            onClick={() => {
              sfx.cursor();
              setStepTab('p1');
            }}
            className={`px-2 py-1.5 rounded-xl border text-left flex items-center gap-1.5 transition ${
              stepTab === 'p1'
                ? 'bg-sky-900/90 border-amber-300'
                : 'bg-slate-900/85 border-slate-700'
            }`}
          >
            {parentA ? (
              <MonsterPortrait speciesId={parentA.speciesId} className="w-7 h-7" />
            ) : (
              <span className="w-7 h-7 rounded-lg bg-slate-800 flex items-center justify-center text-[10px]">①</span>
            )}
            <div className="min-w-0">
              <div className="text-[9px] text-sky-300 font-bold">① 親1 (手持ち)</div>
              <div className="font-black text-[11px] text-white truncate">
                {parentA ? `${parentA.nickname} Lv.${parentA.level}` : '未選択'}
              </div>
            </div>
          </button>

          <button
            onClick={() => {
              sfx.cursor();
              setStepTab('p2');
            }}
            className={`px-2 py-1.5 rounded-xl border text-left flex items-center gap-1.5 transition ${
              stepTab === 'p2'
                ? 'bg-rose-900/90 border-amber-300'
                : 'bg-slate-900/85 border-slate-700'
            }`}
          >
            {parentBInfo ? (
              <MonsterPortrait speciesId={parentBInfo.mon.speciesId} className="w-7 h-7" />
            ) : (
              <span className="w-7 h-7 rounded-lg bg-slate-800 flex items-center justify-center text-[10px]">②</span>
            )}
            <div className="min-w-0">
              <div className="text-[9px] text-rose-300 font-bold">
                ② 親2 {defeatedPool.length > 0 ? '(★撃破敵有)' : ''}
              </div>
              <div className="font-black text-[11px] text-white truncate">
                {parentBInfo ? `${parentBInfo.mon.nickname} Lv.${parentBInfo.mon.level}` : '未選択'}
              </div>
            </div>
          </button>

          <button
            onClick={() => {
              sfx.cursor();
              setStepTab('confirm');
            }}
            className={`px-2 py-1.5 rounded-xl border text-left flex items-center gap-1.5 transition ${
              stepTab === 'confirm'
                ? 'bg-amber-500/30 border-amber-300'
                : 'bg-slate-900/85 border-slate-700'
            }`}
          >
            {selectedSpecies ? (
              <MonsterPortrait speciesId={selectedSpecies.id} className="w-7 h-7" selected />
            ) : (
              <span className="w-7 h-7 rounded-lg bg-slate-800 flex items-center justify-center text-[10px]">③</span>
            )}
            <div className="min-w-0">
              <div className="text-[9px] text-amber-300 font-bold">③ 誕生・スキル</div>
              <div className="font-black text-[11px] text-white truncate">
                {selectedSpecies ? `${selectedSpecies.name}(${selectedSpecies.rank})` : '候補確認'}
              </div>
            </div>
          </button>
        </div>

        {onOpenRecipes && (
          <button
            onClick={() => {
              sfx.cursor();
              onOpenRecipes();
            }}
            className="dq-btn px-2.5 py-2 text-[11px] font-black text-amber-300 shrink-0"
            title="特殊配合・SP進化レシピ帳"
          >
            📖レシピ
          </button>
        )}
      </div>

      {/* Step Content Area */}
      <div className="flex-1 overflow-y-auto min-h-0 pr-0.5">
        {stepTab === 'p1' && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {ownedRoster.map(({ mon, locationLabel }) => {
              const selected = parentAUid === mon.uid;
              const disabled = parentBKey === `owned:${mon.uid}`;
              return (
                <button
                  key={mon.uid}
                  disabled={disabled}
                  onClick={() => {
                    sfx.cursor();
                    setParentAUid(mon.uid);
                    setStepTab('p2');
                  }}
                  className={`p-1.5 rounded-xl border flex items-center gap-2 text-left transition ${
                    selected
                      ? 'bg-sky-900/85 border-amber-300'
                      : 'bg-slate-900/80 border-slate-700 hover:border-slate-500'
                  } ${disabled ? 'opacity-35' : ''}`}
                >
                  <MonsterPortrait
                    speciesId={mon.speciesId}
                    size={mon.size}
                    selected={selected}
                    badgeText={locationLabel.slice(0, 3)}
                    badgeColor="bg-slate-900/90 text-sky-300"
                    className="w-11 h-11"
                  />
                  <div className="min-w-0">
                    <div className="font-black text-white text-[11px] truncate">{mon.nickname}</div>
                    <div className="text-[10px] text-amber-300 font-bold">
                      Lv.{mon.level} {mon.plusValue > 0 ? `+${mon.plusValue}` : ''}
                    </div>
                    <div className="text-[9px] text-slate-400">SP計:{getTotalSpOfMonster(mon)}</div>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {stepTab === 'p2' && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {defeatedPool.map((mon) => {
              const key = `defeated:${mon.uid}`;
              const selected = parentBKey === key;
              return (
                <button
                  key={key}
                  onClick={() => {
                    sfx.cursor();
                    setParentBKey(key);
                    setStepTab('confirm');
                  }}
                  className={`p-1.5 rounded-xl border flex items-center gap-2 text-left transition ${
                    selected
                      ? 'bg-rose-900/90 border-amber-300'
                      : 'bg-rose-950/55 border-rose-500/60 hover:border-rose-300'
                  }`}
                >
                  <MonsterPortrait
                    speciesId={mon.speciesId}
                    size={mon.size}
                    selected={selected}
                    badgeText="撃破敵"
                    badgeColor="bg-rose-600 text-white"
                    className="w-11 h-11"
                  />
                  <div className="min-w-0">
                    <div className="font-black text-white text-[11px] truncate">{mon.nickname}</div>
                    <div className="text-[10px] text-rose-200 font-bold">Lv.{mon.level}</div>
                    <div className="text-[9px] text-amber-300">★高Lv吸収チャンス</div>
                  </div>
                </button>
              );
            })}

            {ownedRoster.map(({ mon, locationLabel }) => {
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
                    setStepTab('confirm');
                  }}
                  className={`p-1.5 rounded-xl border flex items-center gap-2 text-left transition ${
                    selected
                      ? 'bg-sky-900/85 border-amber-300'
                      : 'bg-slate-900/80 border-slate-700 hover:border-slate-500'
                  } ${disabled ? 'opacity-35' : ''}`}
                >
                  <MonsterPortrait
                    speciesId={mon.speciesId}
                    size={mon.size}
                    selected={selected}
                    badgeText={locationLabel.slice(0, 3)}
                    badgeColor="bg-slate-900/90 text-slate-300"
                    className="w-11 h-11"
                  />
                  <div className="min-w-0">
                    <div className="font-black text-white text-[11px] truncate">{mon.nickname}</div>
                    <div className="text-[10px] text-amber-300 font-bold">Lv.{mon.level}</div>
                    <div className="text-[9px] text-slate-400">SP計:{getTotalSpOfMonster(mon)}</div>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {stepTab === 'confirm' && (
          <>
            {!parentA || !parentBInfo || !selectedSpecies ? (
              <div className="text-center text-slate-400 py-6">
                上の①親1・②親2を選択すると、3D祭壇に誕生モンスターが出現します。
              </div>
            ) : (
              <div className="space-y-2">
                {/* Candidate Species Horizontal Strip + S/L Toggle */}
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex gap-1.5 overflow-x-auto pb-0.5">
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
                          className={`px-2 py-1 rounded-xl border flex items-center gap-1.5 shrink-0 ${
                            active
                              ? 'bg-amber-500/30 border-amber-300'
                              : 'bg-slate-900/85 border-slate-700'
                          }`}
                        >
                          <MonsterPortrait speciesId={opt.species.id} className="w-8 h-8" selected={active} />
                          <div className="text-left">
                            <div className="font-black text-[11px] text-white">{opt.species.name}</div>
                            <div className="text-[9px] text-amber-300">{opt.recipeLabel}</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-1 bg-slate-900/90 px-2 py-1 rounded-lg border border-slate-700">
                    <button
                      onClick={() => setChosenSize('S')}
                      className={`px-2 py-0.5 rounded text-[10px] font-black ${
                        chosenSize === 'S' ? 'bg-amber-400 text-slate-950' : 'text-slate-300'
                      }`}
                    >
                      S(1枠)
                    </button>
                    <button
                      disabled={!canChooseLSize}
                      onClick={() => setChosenSize('L')}
                      className={`px-2 py-0.5 rounded text-[10px] font-black ${
                        chosenSize === 'L'
                          ? 'bg-amber-400 text-slate-950'
                          : 'text-slate-300 disabled:opacity-30'
                      }`}
                    >
                      L(2枠)
                    </button>
                  </div>
                </div>

                {/* Inherited SP/Lv Info + Skill checkboxes + Launch Synthesis CTA */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                  <div className="sm:col-span-8 flex flex-wrap gap-1">
                    {inheritableSkills.map((sk) => {
                      const checked = chosenTrees.includes(sk.treeId);
                      return (
                        <button
                          key={sk.treeId}
                          onClick={() => toggleSkillChoice(sk.treeId)}
                          className={`px-2 py-1 rounded-lg border text-[10px] font-bold transition ${
                            checked
                              ? 'bg-sky-800/90 border-sky-300 text-white'
                              : 'bg-slate-900/80 border-slate-700 text-slate-400'
                          }`}
                        >
                          {checked ? '☑ ' : '☐ '}
                          {sk.name}
                          {sk.isSpCombo || sk.isEvolution ? ' ★進化' : ''}
                        </button>
                      );
                    })}
                  </div>

                  <div className="sm:col-span-4 flex flex-col gap-1">
                    <div className="text-[10px] text-center text-amber-200 font-bold">
                      継承Lv.{Math.max(parentA.level, parentBInfo.mon.level)} ・ 初期SP{' '}
                      {Math.floor((getTotalSpOfMonster(parentA) + getTotalSpOfMonster(parentBInfo.mon)) / 2) + 20}pt ・{' '}
                      {(chosenSize === 'L' ? selectedSpecies.traitsL : selectedSpecies.traitsS)
                        .map((t) => TRAITS[t].name)
                        .slice(0, 2)
                        .join('/')}
                    </div>
                    <button
                      onClick={handleDoSynthesis}
                      disabled={!parentBInfo.fromDefeated && ownedRoster.length < 2}
                      className="dq-btn-cta w-full py-2 rounded-xl font-black text-xs"
                    >
                      ✨ 配合儀式を開始する！
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
