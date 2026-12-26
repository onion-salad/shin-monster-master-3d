import { useEffect, useMemo, useState } from 'react';
import { BattleScreen } from './components/BattleScreen';
import { MonsterDetailPanel } from './components/MonsterDetailPanel';
import { ShopPanel } from './components/ShopPanel';
import { SynthesisPanel } from './components/SynthesisPanel';
import {
  FAMILY_INFO,
  MASTER_LEADERS,
  PERSONALITIES,
  RANK_COLORS,
  SKILL_TREES,
  TRAITS,
} from './data/skillsAndTraits';
import { MILESTONE_REWARDS, SPECIES_LIST, SPECIES_MAP } from './data/speciesAndRecipes';
import {
  applyExpGain,
  calculateMaxStats,
  createMonsterInstance,
  generateOpponentForBattle,
  generateStarterDraft12,
  getEggHatchSpecies,
  getExpRewardForBattle,
  getMasterPointsForBattle,
  getPartySlotUsage,
  getSlotCost,
} from './systems/monsterLogic';
import { MonsterScene3D } from './three/MonsterScene3D';
import {
  MasterLeaderId,
  MetaProgress,
  MonsterInstance,
  RunState,
  ShopItem,
} from './types/game';
import { sfx } from './utils/sound';

const SAVE_RUN_KEY = 'shin_monster_master_3d_run_v1';
const SAVE_META_KEY = 'shin_monster_master_3d_meta_v1';

const DEFAULT_META: MetaProgress = {
  bestStreak: 0,
  totalClears: 0,
  unlockedRewardSpecies: [],
  collectedMaterials: {},
};

type ScreenMode = 'title' | 'draft' | 'hub' | 'battle' | 'result';
type HubTab = 'party' | 'synthesis' | 'shop' | 'codex';

export function App() {
  const [screen, setScreen] = useState<ScreenMode>('title');
  const [hubTab, setHubTab] = useState<HubTab>('party');
  const [muted, setMuted] = useState(false);

  // Meta Progress & Saved Run
  const [meta, setMeta] = useState<MetaProgress>(() => {
    try {
      const raw = localStorage.getItem(SAVE_META_KEY);
      return raw ? { ...DEFAULT_META, ...JSON.parse(raw) } : DEFAULT_META;
    } catch {
      return DEFAULT_META;
    }
  });

  const [run, setRun] = useState<RunState | null>(() => {
    try {
      const raw = localStorage.getItem(SAVE_RUN_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });

  // Title Screen states
  const [chosenLeader, setChosenLeader] = useState<MasterLeaderId>('velvet');
  const [heroShowcaseIdx, setHeroShowcaseIdx] = useState(0);
  const heroIds = ['dread_nova_lord', 'cheiron_prime', 'lumina_puff', 'dragon_god_sovereign', 'celestia_roc'];

  // Draft Screen states (Initial 12 -> Main 4 + Standby 4)
  const [draftPool, setDraftPool] = useState<MonsterInstance[]>([]);
  const [draftMainIds, setDraftMainIds] = useState<string[]>([]);
  const [draftStandbyIds, setDraftStandbyIds] = useState<string[]>([]);
  const [inspectMonUid, setInspectMonUid] = useState<string>('');

  // Hub states
  const [selectedHubUid, setSelectedHubUid] = useState<string>('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [confirmAdvanceWarn, setConfirmAdvanceWarn] = useState(false);
  const [codexSpeciesId, setCodexSpeciesId] = useState<string>('dread_nova_lord');

  // Result states
  const [resultSummary, setResultSummary] = useState<{
    cleared50: boolean;
    streakReached: number;
    reasonLabel: string;
    newRewards: string[];
  } | null>(null);

  useEffect(() => {
    localStorage.setItem(SAVE_META_KEY, JSON.stringify(meta));
  }, [meta]);

  useEffect(() => {
    if (run && run.active) {
      localStorage.setItem(SAVE_RUN_KEY, JSON.stringify(run));
    } else {
      localStorage.removeItem(SAVE_RUN_KEY);
    }
  }, [run]);

  useEffect(() => {
    if (screen !== 'title') return;
    const timer = setInterval(() => {
      setHeroShowcaseIdx((i) => (i + 1) % heroIds.length);
    }, 5500);
    return () => clearInterval(timer);
  }, [screen]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((cur) => (cur === msg ? null : cur));
    }, 3600);
  };

  const toggleMute = () => {
    sfx.muted = !muted;
    setMuted(!muted);
  };

  // ==================== START NEW RUN (12-MONSTER DRAFT) ====================
  const handleStartNewDraft = () => {
    sfx.confirm();
    const twelve = generateStarterDraft12();
    setDraftPool(twelve);
    // Pre-select first 4 as Main and next 4 as Standby for quick convenience, fully customizable!
    setDraftMainIds(twelve.slice(0, 4).map((m) => m.uid));
    setDraftStandbyIds(twelve.slice(4, 8).map((m) => m.uid));
    setInspectMonUid(twelve[0].uid);
    setScreen('draft');
  };

  const handleToggleDraftRole = (uid: string, role: 'main' | 'standby' | 'none') => {
    sfx.cursor();
    const nextMain = draftMainIds.filter((id) => id !== uid);
    const nextStandby = draftStandbyIds.filter((id) => id !== uid);

    if (role === 'main') {
      if (nextMain.length >= 4) return;
      nextMain.push(uid);
    } else if (role === 'standby') {
      if (nextStandby.length >= 4) return;
      nextStandby.push(uid);
    }
    setDraftMainIds(nextMain);
    setDraftStandbyIds(nextStandby);
  };

  const handleConfirmDraftAndEnterHub = () => {
    if (draftMainIds.length === 0) {
      showToast('⚠️ メインパーティに最低1体は編成してください！');
      return;
    }
    sfx.synthesis();
    const mainParty = draftMainIds
      .map((id) => draftPool.find((m) => m.uid === id))
      .filter(Boolean) as MonsterInstance[];
    const standbyParty = draftStandbyIds
      .map((id) => draftPool.find((m) => m.uid === id))
      .filter(Boolean) as MonsterInstance[];

    const newRun: RunState = {
      active: true,
      leaderId: chosenLeader,
      battleNumber: 1,
      masterPoints: 120, // Small starter allowance from Nox-puff
      mainParty,
      standbyParty,
      tempStorage: [],
      defeatedPool: [],
      nextOpponent: generateOpponentForBattle(1),
      purchasedOneShots: {},
      maxStreakThisRun: 0,
    };

    setRun(newRun);
    setSelectedHubUid(mainParty[0].uid);
    setHubTab('party');
    setScreen('hub');
    showToast('🏆 真モンスターマスターへの道（全50連戦）スタート！まずは第1戦の前にスキルSPを割り振りましょう！');
  };

  // ==================== HUB ROSTER HELPERS ====================
  const allOwnedRoster = useMemo(() => {
    if (!run) return [];
    return [
      ...run.mainParty.map((mon) => ({ mon, location: 'main' as const, locationLabel: 'メイン' })),
      ...run.standbyParty.map((mon) => ({ mon, location: 'standby' as const, locationLabel: 'スタンバイ' })),
      ...run.tempStorage.map((mon) => ({ mon, location: 'storage' as const, locationLabel: '預かり所(次戦消滅)' })),
    ];
  }, [run]);

  const selectedHubMonster = useMemo(() => {
    return allOwnedRoster.find((r) => r.mon.uid === selectedHubUid)?.mon ?? allOwnedRoster[0]?.mon ?? null;
  }, [allOwnedRoster, selectedHubUid]);

  const handleUpdateOwnedMonster = (updated: MonsterInstance) => {
    if (!run) return;
    const replaceIn = (arr: MonsterInstance[]) =>
      arr.map((m) => (m.uid === updated.uid ? updated : m));
    setRun({
      ...run,
      mainParty: replaceIn(run.mainParty),
      standbyParty: replaceIn(run.standbyParty),
      tempStorage: replaceIn(run.tempStorage),
    });
  };

  const handleMoveMonster = (uid: string, dest: 'main' | 'standby' | 'storage') => {
    if (!run) return;
    const entry = allOwnedRoster.find((r) => r.mon.uid === uid);
    if (!entry || entry.location === dest) return;

    const mon = entry.mon;
    const cost = getSlotCost(mon.size);

    if (dest === 'main' && getPartySlotUsage(run.mainParty) + cost > 4) {
      sfx.cancel();
      showToast('⚠️ メインパーティの枠上限（4枠）を超えています！先に他のモンスターを移動してください。');
      return;
    }
    if (dest === 'standby' && getPartySlotUsage(run.standbyParty) + cost > 4) {
      sfx.cancel();
      showToast('⚠️ スタンバイの枠上限（4枠）を超えています！');
      return;
    }
    if (entry.location === 'main' && run.mainParty.length <= 1) {
      sfx.cancel();
      showToast('⚠️ メインパーティを0体にはできません！');
      return;
    }

    sfx.cursor();
    const cleanMain = run.mainParty.filter((m) => m.uid !== uid);
    const cleanStandby = run.standbyParty.filter((m) => m.uid !== uid);
    const cleanStorage = run.tempStorage.filter((m) => m.uid !== uid);

    if (dest === 'main') cleanMain.push(mon);
    else if (dest === 'standby') cleanStandby.push(mon);
    else cleanStorage.push(mon);

    setRun({
      ...run,
      mainParty: cleanMain,
      standbyParty: cleanStandby,
      tempStorage: cleanStorage,
    });
  };

  // ==================== SYNTHESIS COMPLETION ====================
  const handleCompleteSynthesis = (opts: {
    parentAUid: string;
    parentBUid: string;
    parentBFromDefeated: boolean;
    child: MonsterInstance;
  }) => {
    if (!run) return;
    const { parentAUid, parentBUid, parentBFromDefeated, child } = opts;

    const removeIds = new Set([parentAUid, ...(parentBFromDefeated ? [] : [parentBUid])]);
    const nextMain = run.mainParty.filter((m) => !removeIds.has(m.uid));
    const nextStandby = run.standbyParty.filter((m) => !removeIds.has(m.uid));
    const nextStorage = run.tempStorage.filter((m) => !removeIds.has(m.uid));
    const nextDefeated = parentBFromDefeated
      ? run.defeatedPool.filter((m) => m.uid !== parentBUid)
      : run.defeatedPool;

    const childCost = getSlotCost(child.size);
    if (getPartySlotUsage(nextMain) + childCost <= 4) {
      nextMain.push(child);
    } else if (getPartySlotUsage(nextStandby) + childCost <= 4) {
      nextStandby.push(child);
    } else {
      nextStorage.push(child);
    }

    // Ensure Main Party is never left empty if L-size overflowed into standby/storage
    if (nextMain.length === 0 && nextStandby.length > 0) {
      const moved = nextStandby.shift()!;
      nextMain.push(moved);
    } else if (nextMain.length === 0 && nextStorage.length > 0) {
      const moved = nextStorage.shift()!;
      nextMain.push(moved);
    }

    setRun({
      ...run,
      mainParty: nextMain,
      standbyParty: nextStandby,
      tempStorage: nextStorage,
      defeatedPool: nextDefeated,
    });
    setSelectedHubUid(child.uid);
    showToast(`✨ 『${child.nickname}』Lv.${child.level} が誕生しました！スキルポイントを割り振りましょう！`);
  };

  // ==================== SHOP ACTIONS ====================
  const handleBuyEgg = (item: ShopItem) => {
    if (!run || !item.eggFamily || !item.eggRank || run.masterPoints < item.cost) return;
    const sp = getEggHatchSpecies(item.eggFamily, item.eggRank);
    // Egg level scales generously with current battle progress so it's immediately ready for synthesis!
    const hatchLv = Math.max(5, Math.round(4 + run.battleNumber * 1.45));
    const bonusTrees = ['atk_up_1', 'hp_up_1', 'healer', 'jikogisei', 'ward_support'];
    const extra = bonusTrees[Math.floor(Math.random() * bonusTrees.length)];
    const hatched = createMonsterInstance({
      speciesId: sp.id,
      level: hatchLv,
      extraTrees: [extra],
      plusValue: Math.max(5, Math.floor(run.battleNumber * 0.8)),
      bonusSp: 25,
    });

    const nextMain = [...run.mainParty];
    const nextStandby = [...run.standbyParty];
    const nextStorage = [...run.tempStorage];

    let placedIn = '預かり所（要注意：次戦で消滅）';
    if (getPartySlotUsage(nextMain) + getSlotCost(hatched.size) <= 4) {
      nextMain.push(hatched);
      placedIn = 'メインパーティ';
    } else if (getPartySlotUsage(nextStandby) + getSlotCost(hatched.size) <= 4) {
      nextStandby.push(hatched);
      placedIn = 'スタンバイ';
    } else {
      nextStorage.push(hatched);
    }

    setRun({
      ...run,
      masterPoints: run.masterPoints - item.cost,
      mainParty: nextMain,
      standbyParty: nextStandby,
      tempStorage: nextStorage,
    });
    setSelectedHubUid(hatched.uid);
    showToast(`🥚 タマゴから『${hatched.nickname}』(Lv.${hatched.level}) が孵化して${placedIn}に加わりました！`);
  };

  const handleApplyShopItem = (item: ShopItem, targetUid: string, replaceTreeId?: string) => {
    if (!run || run.masterPoints < item.cost) return;
    const targetEntry = allOwnedRoster.find((r) => r.mon.uid === targetUid);
    if (!targetEntry) return;

    let mon: MonsterInstance = JSON.parse(JSON.stringify(targetEntry.mon));

    if (item.type === 'scroll' && item.scrollTreeId) {
      if (mon.skillTrees.length >= 3 && replaceTreeId) {
        mon.skillTrees = mon.skillTrees.map((t) =>
          t.treeId === replaceTreeId ? { treeId: item.scrollTreeId!, points: 0 } : t
        );
      } else if (mon.skillTrees.length < 3) {
        mon.skillTrees.push({ treeId: item.scrollTreeId, points: 0 });
      }
      showToast(`📜 ${mon.nickname}は『${SKILL_TREES[item.scrollTreeId]?.name}』を習得した！`);
    } else if (item.type === 'seed' && item.seedStat && item.seedAmount) {
      mon.seedBonuses[item.seedStat] += item.seedAmount;
      const maxS = calculateMaxStats(mon);
      mon.currentHp = maxS.hp;
      mon.currentMp = maxS.mp;
      showToast(`🌱 ${mon.nickname}に${item.name}を使った！`);
    } else if (item.type === 'exp_book' && item.expAmount) {
      const res = applyExpGain(mon, item.expAmount);
      mon = res.updated;
      showToast(`📘 ${mon.nickname}は Lv.${mon.level} になった！（獲得SP +${res.spGained}）`);
    } else if (item.type === 'personality_book' && item.personalityId) {
      mon.personality = item.personalityId;
      const maxS = calculateMaxStats(mon);
      mon.currentHp = maxS.hp;
      mon.currentMp = maxS.mp;
      showToast(`📕 ${mon.nickname}の性格が『${PERSONALITIES[item.personalityId].name}』に変わった！`);
    }

    const replaceIn = (arr: MonsterInstance[]) => arr.map((m) => (m.uid === mon.uid ? mon : m));
    setRun({
      ...run,
      masterPoints: run.masterPoints - item.cost,
      mainParty: replaceIn(run.mainParty),
      standbyParty: replaceIn(run.standbyParty),
      tempStorage: replaceIn(run.tempStorage),
    });
  };

  // ==================== START BATTLE (CLEARS TEMP STORAGE!) ====================
  const handleProceedToBattle = (forceClearStorage = false) => {
    if (!run) return;
    if (run.mainParty.length === 0) {
      showToast('⚠️ メインパーティにモンスターがいません！');
      return;
    }
    if (run.tempStorage.length > 0 && !forceClearStorage) {
      setConfirmAdvanceWarn(true);
      return;
    }

    sfx.confirm();
    setConfirmAdvanceWarn(false);
    // DQM4 Core Rule: Advancing to the next match permanently clears Temp Storage!
    setRun({
      ...run,
      tempStorage: [],
    });
    setScreen('battle');
  };

  // ==================== BATTLE END HANDLER ====================
  const finalizeRunRewards = (streak: number, cleared50: boolean, reasonLabel: string) => {
    const newRewards: string[] = [];
    const nextUnlocked = new Set(meta.unlockedRewardSpecies);
    const nextMats = { ...meta.collectedMaterials };

    for (const rw of MILESTONE_REWARDS) {
      if (streak >= rw.wins) {
        if (!nextUnlocked.has(rw.speciesId)) {
          nextUnlocked.add(rw.speciesId);
          newRewards.push(`🏆 初回${rw.wins}連勝報酬：『${rw.label}』解放！`);
        } else {
          nextMats[rw.materialFallback] = (nextMats[rw.materialFallback] ?? 0) + 1;
          newRewards.push(`💎 ${rw.wins}連勝周回報酬：${rw.materialFallback} 獲得！`);
        }
      }
    }

    setMeta({
      bestStreak: Math.max(meta.bestStreak, streak),
      totalClears: meta.totalClears + (cleared50 ? 1 : 0),
      unlockedRewardSpecies: Array.from(nextUnlocked),
      collectedMaterials: nextMats,
    });

    setRun(null);
    setResultSummary({
      cleared50,
      streakReached: streak,
      reasonLabel,
      newRewards,
    });
    setScreen('result');
  };

  const handleBattleEnd = (res: {
    won: boolean;
    reason: 'victory' | 'defeat' | 'timeout' | 'retire';
    survivingMain: MonsterInstance[];
    survivingStandby: MonsterInstance[];
  }) => {
    if (!run) return;

    if (!res.won) {
      const reasonMap = {
        defeat: `第${run.battleNumber}戦で全滅……`,
        timeout: `第${run.battleNumber}戦で50ターン経過判定負け……`,
        retire: `第${run.battleNumber}戦でリタイア（降参）`,
        victory: '',
      };
      finalizeRunRewards(run.maxStreakThisRun, false, reasonMap[res.reason]);
      return;
    }

    // VICTORY!
    const newStreak = run.battleNumber;
    if (newStreak >= 50) {
      finalizeRunRewards(50, true, '🎉 祝・全50連戦完全制覇！！真モンスターマスター達成！！');
      return;
    }

    const earnedMp = getMasterPointsForBattle(run.battleNumber);
    const earnedExp = getExpRewardForBattle(run.battleNumber);

    const grownMain = res.survivingMain.map((m) => applyExpGain(m, earnedExp).updated);
    const grownStandby = res.survivingStandby.map((m) =>
      applyExpGain(m, Math.round(earnedExp * 0.8)).updated
    );

    // Defeated opponents become available in the Breeding Shrine for this intermission!
    const defeatedCopies: MonsterInstance[] = run.nextOpponent.monsters.map((em) => {
      const copy: MonsterInstance = JSON.parse(JSON.stringify(em));
      const ms = calculateMaxStats(copy);
      copy.currentHp = ms.hp;
      copy.currentMp = ms.mp;
      return copy;
    });

    const nextBattleNum = run.battleNumber + 1;
    const updatedRun: RunState = {
      ...run,
      battleNumber: nextBattleNum,
      masterPoints: run.masterPoints + earnedMp,
      mainParty: grownMain,
      standbyParty: grownStandby,
      defeatedPool: defeatedCopies,
      nextOpponent: generateOpponentForBattle(nextBattleNum),
      maxStreakThisRun: newStreak,
    };

    setMeta((prev) => ({
      ...prev,
      bestStreak: Math.max(prev.bestStreak, newStreak),
    }));

    setRun(updatedRun);
    setHubTab('party');
    setScreen('hub');
    showToast(
      `🎉 第${run.battleNumber}戦勝利！ マスターポイント +${earnedMp}pt ＆ 経験値 +${earnedExp} 獲得！倒した相手と配合できます！`
    );
  };

  // ==================== RENDER ====================
  return (
    <div className="min-h-screen flex flex-col text-white">
      {/* Global Top Navigation Header */}
      <header className="border-b border-slate-800 bg-slate-950/90 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-amber-400 to-yellow-300 text-slate-950 font-black text-xs tracking-wider">
              3D ROGUELIKE
            </span>
            <h1 className="font-black text-base sm:text-lg tracking-tight text-white">
              真モンスターマスターへの道 <span className="text-amber-400">3D</span>
            </h1>
          </div>

          <div className="flex items-center gap-2.5 text-xs">
            <span className="px-2.5 py-1 rounded bg-slate-900 border border-slate-700 text-amber-300 font-bold">
              最高連勝：{meta.bestStreak} / 50 連勝
            </span>
            {meta.totalClears > 0 && (
              <span className="px-2.5 py-1 rounded bg-amber-500/20 border border-amber-400 text-amber-200 font-black">
                👑 制覇回数：{meta.totalClears}回
              </span>
            )}
            <button
              onClick={toggleMute}
              className="dq-btn px-2.5 py-1 text-xs font-bold text-slate-200"
            >
              {muted ? '🔇 SE OFF' : '🔊 SE ON'}
            </button>
          </div>
        </div>
      </header>

      {/* Floating Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-4 right-4 left-4 sm:left-auto sm:max-w-md z-50 dq-window-gold px-4 py-3 text-xs font-bold text-amber-100 shadow-2xl animate-bounce">
          {toastMsg}
        </div>
      )}

      {/* Main Content Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-4 py-4">
        {/* ==================== 1. TITLE SCREEN ==================== */}
        {screen === 'title' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Left 3D Hero Stage */}
            <div className="lg:col-span-7 dq-window-gold p-4 flex flex-col justify-between relative overflow-hidden min-h-[430px]">
              <div className="z-10">
                <div className="inline-block px-3 py-1 rounded-full bg-amber-400/20 border border-amber-300 text-amber-300 text-xs font-black mb-2">
                  バトルファクトリー（金ネジキ）× モンスター配合 50連戦サバイバル
                </div>
                <h2 className="text-2xl sm:text-4xl font-black tracking-tight leading-tight">
                  手持ちゼロから配合で頂点へ。
                  <br />
                  <span className="text-amber-400">全50試合の勝ち抜き闘技場</span>
                </h2>
              </div>

              <div className="h-64 sm:h-72 my-2 rounded-xl overflow-hidden border border-slate-700/80 bg-slate-950 relative">
                <MonsterScene3D
                  mode="showcase"
                  showcaseSpeciesId={heroIds[heroShowcaseIdx]}
                  showcaseSize="S"
                />
                <div className="absolute bottom-2.5 left-3 px-3 py-1 rounded-lg bg-slate-950/85 border border-amber-400/60 text-xs">
                  <span className="text-amber-300 font-black mr-2">
                    {SPECIES_MAP[heroIds[heroShowcaseIdx]]?.rank}ランク
                  </span>
                  <span className="font-bold text-white">
                    {SPECIES_MAP[heroIds[heroShowcaseIdx]]?.name}
                  </span>
                  <span className="text-slate-400 ml-2 text-[11px]">
                    — {SPECIES_MAP[heroIds[heroShowcaseIdx]]?.title}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-slate-300">
                <div className="bg-slate-950/80 p-2 rounded-lg border border-slate-800">
                  <div className="font-black text-amber-300">① 12体選抜スタート</div>
                  ランダム候補12体から8体（メイン4＋控え4）を選抜！
                </div>
                <div className="bg-slate-950/80 p-2 rounded-lg border border-slate-800">
                  <div className="font-black text-sky-300">② 倒した敵と配合</div>
                  親の高い方のLvを継承！祖父母4異系統＆SP進化も再現！
                </div>
                <div className="bg-slate-950/80 p-2 rounded-lg border border-slate-800">
                  <div className="font-black text-emerald-300">③ 育成ショップ</div>
                  MPで系統指定タマゴ・じこぎせい等の証・性格の本を購入！
                </div>
                <div className="bg-slate-950/80 p-2 rounded-lg border border-slate-800">
                  <div className="font-black text-rose-300">④ 50連勝＆50ターン制</div>
                  情報制限・預かり所消滅・1敗で1戦目からやり直し！
                </div>
              </div>
            </div>

            {/* Right Control & Master Selection + Milestone Rewards */}
            <div className="lg:col-span-5 flex flex-col gap-4">
              {/* Resume Suspended Save if present */}
              {run && run.active && (
                <div className="dq-window-gold p-4 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-emerald-300">
                      💾 中断セーブデータあり
                    </span>
                    <span className="text-xs font-bold text-amber-300">
                      現在 第{run.battleNumber}戦 / MP {run.masterPoints}pt
                    </span>
                  </div>
                  <div className="text-xs text-slate-300">
                    主力：{run.mainParty.map((m) => `${m.nickname}(Lv.${m.level})`).join('・')}
                  </div>
                  <button
                    onClick={() => {
                      sfx.confirm();
                      setScreen('hub');
                    }}
                    className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black text-sm shadow-lg hover:brightness-110 transition"
                  >
                    ▶ 中断した第{run.battleNumber}戦の控室から再開する
                  </button>
                </div>
              )}

              {/* Leader / Master Aura Selection */}
              <div className="dq-window p-4 flex flex-col gap-3">
                <div className="text-sm font-black text-amber-300">
                  👑 主人公マスター選択（固有オーラ効果）
                </div>
                <div className="flex flex-col gap-2">
                  {MASTER_LEADERS.map((ld) => {
                    const active = chosenLeader === ld.id;
                    return (
                      <button
                        key={ld.id}
                        onClick={() => {
                          sfx.cursor();
                          setChosenLeader(ld.id);
                        }}
                        className={`p-2.5 rounded-xl border text-left transition ${
                          active
                            ? 'bg-sky-900/80 border-amber-400'
                            : 'bg-slate-900/80 border-slate-700 hover:border-slate-500'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-black text-xs sm:text-sm text-white">
                            {active ? '◉ ' : '○ '}
                            {ld.name}
                          </span>
                          <span className="text-[11px] text-amber-300 font-bold">{ld.title}</span>
                        </div>
                        <div className="text-[11px] text-slate-300 mt-1">
                          <strong className="text-sky-300">{ld.auraName}</strong>：{ld.auraDesc}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <button
                  onClick={handleStartNewDraft}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-300 text-slate-950 font-black text-base shadow-xl hover:brightness-110 transition mt-1"
                >
                  ⚔️ 新しく『真モンスターマスターへの道』に挑戦！
                </button>
              </div>

              {/* Milestone Rewards Progress */}
              <div className="dq-window p-4 flex flex-col gap-2">
                <div className="text-xs font-black text-amber-300">
                  🏆 連勝到達報酬（10 / 20 / 30 / 40 / 50連勝）
                </div>
                <div className="space-y-1.5 text-xs">
                  {MILESTONE_REWARDS.map((rw) => {
                    const unlocked = meta.unlockedRewardSpecies.includes(rw.speciesId);
                    return (
                      <div
                        key={rw.wins}
                        className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between ${
                          unlocked
                            ? 'bg-amber-500/15 border-amber-400/70 text-amber-200'
                            : 'bg-slate-900/80 border-slate-800 text-slate-400'
                        }`}
                      >
                        <span className="font-bold">
                          {rw.wins}連勝：{rw.label}
                        </span>
                        <span className="text-[11px] font-black">
                          {unlocked ? '★獲得済' : '未達成'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================== 2. INITIAL 12-MONSTER DRAFT ==================== */}
        {screen === 'draft' && (
          <div className="flex flex-col gap-4">
            <div className="dq-window-gold p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-black text-amber-300">
                  😈 ノクスぼう（ワルぼう枠）のレンタル選抜
                </div>
                <h2 className="text-lg font-black text-white">
                  候補12体からメイン4体＋スタンバイ4体（計8体）を選べ！
                </h2>
                <p className="text-xs text-slate-300">
                  ※選ばなかった4体はその場で消えます。1戦目は配合なしで戦うため、<strong>全体攻撃（ジオクエイク・火の息）</strong>と<strong>回復（ヒール）</strong>持ちを優先しましょう！
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-right text-xs">
                  <div className="font-black text-amber-300">メイン：{draftMainIds.length} / 4</div>
                  <div className="font-black text-sky-300">スタンバイ：{draftStandbyIds.length} / 4</div>
                </div>
                <button
                  onClick={handleConfirmDraftAndEnterHub}
                  disabled={draftMainIds.length === 0}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 font-black text-sm shadow-lg hover:brightness-110 disabled:opacity-40"
                >
                  選抜完了して控室へ ▶
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* 12 Candidate Cards */}
              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {draftPool.map((mon) => {
                  const sp = SPECIES_MAP[mon.speciesId];
                  const isMain = draftMainIds.includes(mon.uid);
                  const isStandby = draftStandbyIds.includes(mon.uid);
                  const inspecting = inspectMonUid === mon.uid;

                  return (
                    <div
                      key={mon.uid}
                      onClick={() => setInspectMonUid(mon.uid)}
                      className={`dq-window p-2.5 cursor-pointer transition flex flex-col justify-between gap-2 ${
                        inspecting ? 'ring-2 ring-amber-400' : ''
                      } ${
                        isMain
                          ? 'border-amber-400 bg-amber-950/20'
                          : isStandby
                          ? 'border-sky-400 bg-sky-950/20'
                          : 'opacity-75'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <span className={`px-1.5 py-0.5 text-[10px] rounded border ${RANK_COLORS[sp.rank]}`}>
                            {sp.rank}
                          </span>
                          <span className="font-black text-xs sm:text-sm text-white">
                            {FAMILY_INFO[sp.family].icon} {mon.nickname}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-300 font-bold">Lv.{mon.level}</span>
                      </div>

                      <div className="text-[11px] text-slate-300">
                        スキル：{mon.skillTrees.map((t) => SKILL_TREES[t.treeId]?.name).join(' / ')}
                      </div>

                      <div className="flex gap-1.5" onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={() => handleToggleDraftRole(mon.uid, isMain ? 'none' : 'main')}
                          className={`flex-1 py-1 rounded text-[11px] font-black border ${
                            isMain
                              ? 'bg-amber-400 text-slate-950 border-white'
                              : 'bg-slate-900 text-slate-300 border-slate-700'
                          }`}
                        >
                          {isMain ? '★メイン選択中' : 'メインにする'}
                        </button>
                        <button
                          onClick={() => handleToggleDraftRole(mon.uid, isStandby ? 'none' : 'standby')}
                          className={`flex-1 py-1 rounded text-[11px] font-black border ${
                            isStandby
                              ? 'bg-sky-400 text-slate-950 border-white'
                              : 'bg-slate-900 text-slate-300 border-slate-700'
                          }`}
                        >
                          {isStandby ? '★控え選択中' : '控えにする'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Right 3D Inspector */}
              <div className="lg:col-span-5">
                {draftPool.find((m) => m.uid === inspectMonUid) && (
                  <MonsterDetailPanel
                    monster={draftPool.find((m) => m.uid === inspectMonUid)!}
                    onUpdateMonster={(upd) =>
                      setDraftPool((prev) => prev.map((m) => (m.uid === upd.uid ? upd : m)))
                    }
                  />
                )}
              </div>
            </div>
          </div>
        )}

        {/* ==================== 3. LOCKER ROOM INTERMISSION HUB ==================== */}
        {screen === 'hub' && run && (
          <div className="flex flex-col gap-4">
            {/* Top Locker Room Bar: Next Battle Preview (Names Only!) + MP + Fight Button */}
            <div className="dq-window-gold p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded bg-amber-400 text-slate-950 font-black text-xs">
                    控室（現在 {run.maxStreakThisRun} 連勝中 → 次は第 {run.battleNumber} / 50 戦）
                  </span>
                  <span className="px-2.5 py-0.5 rounded bg-slate-950 border border-amber-400 text-amber-300 font-black text-xs">
                    所持MP：{run.masterPoints.toLocaleString()} pt
                  </span>
                  {run.tempStorage.length > 0 && (
                    <span className="px-2.5 py-0.5 rounded bg-rose-600 text-white font-black text-xs animate-pulse">
                      ⚠️ 預かり所に {run.tempStorage.length} 体残っています（次戦開始時に消滅！）
                    </span>
                  )}
                </div>

                {/* Nox-puff Next Opponent Preview: Names ONLY (exact DQM4 information restriction!) */}
                <div className="text-xs text-slate-200 mt-1 flex flex-wrap items-center gap-1.5">
                  <span className="text-fuchsia-300 font-black">
                    😈 ノクスぼうの次戦相手予告（名前のみ判明）：
                  </span>
                  <span className="font-bold text-amber-200 mr-1">
                    {run.nextOpponent.trainerTitle}『{run.nextOpponent.trainerName}』
                  </span>
                  {run.nextOpponent.monsters.map((em, i) => (
                    <span
                      key={i}
                      className="px-2 py-0.5 rounded bg-slate-900 border border-rose-400/50 text-white font-bold"
                    >
                      ❓ {SPECIES_MAP[em.speciesId]?.name}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  onClick={() => {
                    sfx.cursor();
                    showToast('💾 現在の進行状況をオートセーブして中断しました。');
                    setScreen('title');
                  }}
                  className="dq-btn px-3 py-2 text-xs font-bold text-slate-200"
                >
                  💾 一時中断
                </button>
                <button
                  onClick={() => handleProceedToBattle(false)}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-rose-500 via-amber-500 to-yellow-400 text-slate-950 font-black text-sm shadow-xl hover:brightness-110 transition"
                >
                  ⚔️ 第{run.battleNumber}戦へ出撃する！
                </button>
              </div>
            </div>

            {/* Warning Modal if Temp Storage has monsters when clicking Fight */}
            {confirmAdvanceWarn && (
              <div className="dq-window-gold p-4 border-rose-400 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-rose-200">
                  ⚠️ <strong>預かり所に {run.tempStorage.length} 体のモンスター（{run.tempStorage.map((m) => m.nickname).join('・')}）がいます！</strong>
                  <br />
                  『真モンスターマスターへの道』のルールにより、持ち越せるのはメイン4枠＋スタンバイ4枠のみで、<strong>預かり所のモンスターは次の試合に進むと消去されます。</strong>このまま進みますか？
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => setConfirmAdvanceWarn(false)}
                    className="dq-btn px-3 py-1.5 text-xs font-bold"
                  >
                    戻って編成・配合する
                  </button>
                  <button
                    onClick={() => handleProceedToBattle(true)}
                    className="px-4 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-black"
                  >
                    消去して第{run.battleNumber}戦へ進む
                  </button>
                </div>
              </div>
            )}

            {/* Hub Navigation Tabs */}
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'party' as const, label: '🛡️ パーティ編成・SP振分・作戦' },
                {
                  id: 'synthesis' as const,
                  label: `🔮 配合のほこら${run.defeatedPool.length > 0 ? `（撃破相手${run.defeatedPool.length}体！）` : ''}`,
                },
                { id: 'shop' as const, label: `🎀 アゲぴぴの育成ショップ（${run.masterPoints}pt）` },
                { id: 'codex' as const, label: '📖 3Dモンスター図鑑' },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => {
                    sfx.cursor();
                    setHubTab(t.id);
                  }}
                  className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-black border-2 transition ${
                    hubTab === t.id
                      ? 'bg-amber-400 text-slate-950 border-white shadow-md'
                      : 'bg-slate-900/90 text-slate-200 border-slate-700 hover:border-amber-300'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* TAB 1: PARTY & SP ALLOCATION */}
            {hubTab === 'party' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-5 flex flex-col gap-3">
                  {/* 3D Main Party Stage Preview */}
                  <div className="h-44 rounded-2xl overflow-hidden border-2 border-slate-700 bg-slate-950 relative">
                    <MonsterScene3D mode="party_hub" hubParty={run.mainParty} />
                    <div className="absolute top-2 left-2.5 px-2.5 py-0.5 rounded bg-slate-950/80 border border-amber-400/60 text-[11px] font-black text-amber-300">
                      メインパーティ 3Dプレビュー（使用枠 {getPartySlotUsage(run.mainParty)} / 4）
                    </div>
                  </div>

                  {/* Main Party List */}
                  <div className="dq-window p-3 flex flex-col gap-2">
                    <div className="flex justify-between text-xs font-black text-amber-300">
                      <span>⚔️ メインパーティ（最大4枠）</span>
                      <span>{getPartySlotUsage(run.mainParty)} / 4 枠使用</span>
                    </div>
                    {run.mainParty.map((mon) => {
                      const sp = SPECIES_MAP[mon.speciesId];
                      const active = selectedHubMonster?.uid === mon.uid;
                      return (
                        <div
                          key={mon.uid}
                          onClick={() => setSelectedHubUid(mon.uid)}
                          className={`p-2 rounded-lg border cursor-pointer flex items-center justify-between transition ${
                            active
                              ? 'bg-sky-900/80 border-amber-400'
                              : 'bg-slate-900/80 border-slate-700 hover:border-slate-500'
                          }`}
                        >
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className={`px-1.5 text-[10px] rounded border ${RANK_COLORS[sp.rank]}`}>
                                {sp.rank}
                              </span>
                              <span className="font-black text-xs text-white">
                                {FAMILY_INFO[sp.family].icon} {mon.nickname}
                              </span>
                              {mon.plusValue > 0 && (
                                <span className="text-[11px] text-amber-300 font-bold">+{mon.plusValue}</span>
                              )}
                              <span className="text-[11px] text-sky-300 font-bold">Lv.{mon.level}</span>
                              {mon.unspentSp > 0 && (
                                <span className="px-1.5 py-0.2 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black">
                                  SP+{mon.unspentSp}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex gap-1" onClick={(e) => e.stopPropagation()}>
                            <button
                              onClick={() => handleMoveMonster(mon.uid, 'standby')}
                              className="px-2 py-0.5 rounded bg-slate-800 hover:bg-sky-800 text-[10px] font-bold"
                            >
                              控えへ
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Standby Party List */}
                  <div className="dq-window p-3 flex flex-col gap-2">
                    <div className="flex justify-between text-xs font-black text-sky-300">
                      <span>🛡️ スタンバイ（持ち越し可能・最大4枠）</span>
                      <span>{getPartySlotUsage(run.standbyParty)} / 4 枠使用</span>
                    </div>
                    {run.standbyParty.length === 0 ? (
                      <div className="text-xs text-slate-500 py-2">スタンバイは空です</div>
                    ) : (
                      run.standbyParty.map((mon) => {
                        const sp = SPECIES_MAP[mon.speciesId];
                        const active = selectedHubMonster?.uid === mon.uid;
                        return (
                          <div
                            key={mon.uid}
                            onClick={() => setSelectedHubUid(mon.uid)}
                            className={`p-2 rounded-lg border cursor-pointer flex items-center justify-between transition ${
                              active
                                ? 'bg-sky-900/80 border-amber-400'
                                : 'bg-slate-900/80 border-slate-700 hover:border-slate-500'
                            }`}
                          >
                            <div className="flex items-center gap-1.5">
                              <span className={`px-1.5 text-[10px] rounded border ${RANK_COLORS[sp.rank]}`}>
                                {sp.rank}
                              </span>
                              <span className="font-black text-xs text-white">
                                {FAMILY_INFO[sp.family].icon} {mon.nickname}
                              </span>
                              <span className="text-[11px] text-sky-300 font-bold">Lv.{mon.level}</span>
                              {mon.unspentSp > 0 && (
                                <span className="px-1.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black">
                                  SP+{mon.unspentSp}
                                </span>
                              )}
                            </div>
                            <div className="flex gap-1" onClick={(e) => e.stopPropagation()}>
                              <button
                                onClick={() => handleMoveMonster(mon.uid, 'main')}
                                className="px-2 py-0.5 rounded bg-amber-500/80 hover:bg-amber-400 text-slate-950 text-[10px] font-black"
                              >
                                メインへ
                              </button>
                              <button
                                onClick={() => handleMoveMonster(mon.uid, 'storage')}
                                className="px-2 py-0.5 rounded bg-slate-800 text-[10px]"
                              >
                                預ける
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Temp Storage List */}
                  {run.tempStorage.length > 0 && (
                    <div className="dq-window p-3 border-rose-400 flex flex-col gap-2">
                      <div className="text-xs font-black text-rose-300">
                        ⚠️ 一時預かり所（次戦へ進むと消滅！今すぐ配合素材にするか控えへ移動）
                      </div>
                      {run.tempStorage.map((mon) => {
                        const sp = SPECIES_MAP[mon.speciesId];
                        return (
                          <div
                            key={mon.uid}
                            onClick={() => setSelectedHubUid(mon.uid)}
                            className="p-2 rounded-lg bg-rose-950/40 border border-rose-500/50 flex items-center justify-between cursor-pointer"
                          >
                            <span className="font-bold text-xs">
                              {FAMILY_INFO[sp.family].icon} {mon.nickname} (Lv.{mon.level})
                            </span>
                            <div className="flex gap-1" onClick={(e) => e.stopPropagation()}>
                              <button
                                onClick={() => handleMoveMonster(mon.uid, 'main')}
                                className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] font-black"
                              >
                                メインへ
                              </button>
                              <button
                                onClick={() => handleMoveMonster(mon.uid, 'standby')}
                                className="px-2 py-0.5 rounded bg-sky-400 text-slate-950 text-[10px] font-black"
                              >
                                控えへ
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Right Column: Detailed Inspector + SP Allocation + Tactics + Usage Prefs */}
                <div className="lg:col-span-7">
                  {selectedHubMonster && (
                    <MonsterDetailPanel
                      monster={selectedHubMonster}
                      onUpdateMonster={handleUpdateOwnedMonster}
                    />
                  )}
                </div>
              </div>
            )}

            {/* TAB 2: SYNTHESIS SHRINE */}
            {hubTab === 'synthesis' && (
              <SynthesisPanel
                ownedRoster={allOwnedRoster.map((r) => ({
                  mon: r.mon,
                  locationLabel: r.locationLabel,
                }))}
                defeatedPool={run.defeatedPool}
                onCompleteSynthesis={handleCompleteSynthesis}
              />
            )}

            {/* TAB 3: AGEPIPI SHOP */}
            {hubTab === 'shop' && (
              <ShopPanel
                battleNumber={run.battleNumber}
                masterPoints={run.masterPoints}
                ownedRoster={allOwnedRoster.map((r) => ({
                  mon: r.mon,
                  locationLabel: r.locationLabel,
                }))}
                onBuyEgg={handleBuyEgg}
                onApplyItemToMonster={handleApplyShopItem}
              />
            )}

            {/* TAB 4: 3D MONSTER CODEX */}
            {hubTab === 'codex' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-6 dq-window p-3 grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-[540px] overflow-y-auto">
                  {SPECIES_LIST.map((sp) => {
                    const active = codexSpeciesId === sp.id;
                    return (
                      <button
                        key={sp.id}
                        onClick={() => {
                          sfx.cursor();
                          setCodexSpeciesId(sp.id);
                        }}
                        className={`p-2 rounded-lg border text-left transition ${
                          active
                            ? 'bg-amber-500/25 border-amber-300'
                            : 'bg-slate-900/80 border-slate-700 hover:border-slate-500'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className={`px-1.5 text-[10px] rounded border ${RANK_COLORS[sp.rank]}`}>
                            {sp.rank}
                          </span>
                          <span className="text-[11px]">{FAMILY_INFO[sp.family].icon}</span>
                        </div>
                        <div className="font-black text-xs text-white mt-1 truncate">{sp.name}</div>
                      </button>
                    );
                  })}
                </div>
                <div className="lg:col-span-6">
                  {SPECIES_MAP[codexSpeciesId] && (
                    <div className="dq-window-gold p-4 flex flex-col gap-3">
                      <div className="h-56 rounded-xl overflow-hidden bg-slate-950 border border-slate-700">
                        <MonsterScene3D mode="showcase" showcaseSpeciesId={codexSpeciesId} />
                      </div>
                      <div>
                        <div className="text-xs text-amber-300 font-bold">
                          {SPECIES_MAP[codexSpeciesId].title}
                        </div>
                        <div className="text-xl font-black">
                          {SPECIES_MAP[codexSpeciesId].name}（{SPECIES_MAP[codexSpeciesId].rank}ランク / {FAMILY_INFO[SPECIES_MAP[codexSpeciesId].family].name}）
                        </div>
                        <p className="text-xs text-slate-300 mt-1">
                          {SPECIES_MAP[codexSpeciesId].lore}
                        </p>
                      </div>
                      <div className="text-xs text-sky-200">
                        固有スキル：<strong>{SKILL_TREES[SPECIES_MAP[codexSpeciesId].innateSkillId]?.name}</strong>
                        <br />
                        S特性：{SPECIES_MAP[codexSpeciesId].traitsS.map((t) => TRAITS[t].name).join('・')}
                        <br />
                        L特性：{SPECIES_MAP[codexSpeciesId].traitsL.map((t) => TRAITS[t].name).join('・')}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ==================== 4. 3D BATTLE SCREEN ==================== */}
        {screen === 'battle' && run && (
          <BattleScreen
            battleNumber={run.battleNumber}
            leaderId={run.leaderId}
            mainParty={run.mainParty}
            standbyParty={run.standbyParty}
            opponent={run.nextOpponent}
            onBattleEnd={handleBattleEnd}
          />
        )}

        {/* ==================== 5. RUN RESULT / REWARD CEREMONY ==================== */}
        {screen === 'result' && resultSummary && (
          <div className="max-w-2xl mx-auto dq-window-gold p-6 flex flex-col items-center text-center gap-4">
            <div className="text-xs font-black px-3 py-1 rounded-full bg-amber-400 text-slate-950">
              {resultSummary.cleared50 ? 'CONGRATULATIONS!! 50連勝完全制覇' : 'CHALLENGE RESULT'}
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-white">
              {resultSummary.reasonLabel}
            </h2>
            <div className="text-lg font-black text-amber-300">
              到達記録：{resultSummary.streakReached} 連勝
            </div>

            {resultSummary.cleared50 && (
              <div className="w-60 h-52 rounded-2xl overflow-hidden border-2 border-amber-300 bg-slate-950">
                <MonsterScene3D mode="showcase" showcaseSpeciesId="lumina_puff" />
              </div>
            )}

            <div className="w-full dq-window p-4 text-left flex flex-col gap-2">
              <div className="text-xs font-black text-amber-300">
                🎀 アゲぴぴからの連勝報酬受け取り：
              </div>
              {resultSummary.newRewards.length === 0 ? (
                <div className="text-xs text-slate-400">
                  10連勝以上に到達すると限定報酬モンスターや強化素材を獲得できます！まずは序盤に全体攻撃と回復を揃え、倒した敵との配合でランクを上げましょう。
                </div>
              ) : (
                resultSummary.newRewards.map((rw, idx) => (
                  <div key={idx} className="text-sm font-black text-emerald-300">
                    {rw}
                  </div>
                ))
              )}
            </div>

            <button
              onClick={() => {
                sfx.confirm();
                setScreen('title');
              }}
              className="px-8 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 font-black text-base shadow-lg hover:brightness-110"
            >
              タイトル画面へ戻る
            </button>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
