import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArenaSyncPayload, BattleScreen } from './components/BattleScreen';
import { MonsterDetailPanel } from './components/MonsterDetailPanel';
import { MonsterPortrait } from './components/MonsterPortrait';
import { ShopPanel } from './components/ShopPanel';
import { SynthesisPanel } from './components/SynthesisPanel';
import { SystemMenuModal } from './components/SystemMenuModal';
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
  getMonsterTraits,
  getPartySlotUsage,
  getSlotCost,
  getSynthesisOptions,
} from './systems/monsterLogic';
import { SPECIES_MOTION_CATALOG } from './three/monsterMotionProfiles';
import { CameraPreset, MonsterScene3D, SceneMode } from './three/MonsterScene3D';
import {
  MasterLeaderId,
  MetaProgress,
  MonsterInstance,
  RunState,
  ShopItem,
  Size,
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

const CAMERA_CYCLE: CameraPreset[] = ['auto', 'wide', 'closeup', 'dramatic', 'top'];
const CAMERA_LABEL: Record<CameraPreset, string> = {
  auto: '自動',
  wide: '全体',
  closeup: 'アップ',
  dramatic: '臨場',
  top: '俯瞰',
};

export function App() {
  const [screen, setScreen] = useState<ScreenMode>('title');
  const [hubTab, setHubTab] = useState<HubTab>('party');
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);

  // Global Game Settings
  const [muted, setMuted] = useState(false);
  const [battleSpeed, setBattleSpeed] = useState<1 | 2 | 3>(1);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('auto');
  const [autoCameraCuts, setAutoCameraCuts] = useState(true);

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

  // Title Screen
  const [chosenLeader, setChosenLeader] = useState<MasterLeaderId>('velvet');
  const titleHeroIds = useMemo(
    () => ['dread_nova_lord', 'cheiron_prime', 'lumina_puff'],
    []
  );

  // Draft Screen (12 Rental Candidates -> Main 4 + Standby 4)
  const [draftPool, setDraftPool] = useState<MonsterInstance[]>([]);
  const [draftMainIds, setDraftMainIds] = useState<string[]>([]);
  const [draftStandbyIds, setDraftStandbyIds] = useState<string[]>([]);
  const [inspectMonUid, setInspectMonUid] = useState<string>('');
  const [draftViewSquad3D, setDraftViewSquad3D] = useState(false);
  const [draftShowDetailSheet, setDraftShowDetailSheet] = useState(false);

  // Locker Hub & Synthesis 3D Altar Preview
  const [selectedHubUid, setSelectedHubUid] = useState<string>('');
  const [synthPreview, setSynthPreview] = useState<{
    parents: [string, string] | null;
    childId: string | null;
    childSize: Size;
  }>({ parents: null, childId: null, childSize: 'S' });
  const [synthCeremonyKey, setSynthCeremonyKey] = useState(0);
  const [justBornBanner, setJustBornBanner] = useState<MonsterInstance | null>(null);
  const [codexSpeciesId, setCodexSpeciesId] = useState<string>('dread_nova_lord');

  // Live Battle 3D Sync State
  const [arenaSync, setArenaSync] = useState<ArenaSyncPayload>({
    playerUnits: [],
    enemyUnits: [],
    activeVfx: null,
    isBossArena: false,
  });

  // Notifications & Modals
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [confirmAdvanceWarn, setConfirmAdvanceWarn] = useState(false);

  // Result Summary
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

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((cur) => (cur === msg ? null : cur));
    }, 3200);
  }, []);

  const toggleMute = () => {
    sfx.muted = !muted;
    setMuted(!muted);
  };

  const cycleCameraPreset = () => {
    sfx.cursor();
    setCameraPreset((cur) => {
      const idx = CAMERA_CYCLE.indexOf(cur);
      return CAMERA_CYCLE[(idx + 1) % CAMERA_CYCLE.length];
    });
  };

  // ==================== START NEW RUN (12-MONSTER DRAFT) ====================
  const handleStartNewDraft = () => {
    sfx.confirm();
    const twelve = generateStarterDraft12();
    setDraftPool(twelve);
    setDraftMainIds(twelve.slice(0, 4).map((m) => m.uid));
    setDraftStandbyIds(twelve.slice(4, 8).map((m) => m.uid));
    setInspectMonUid(twelve[0].uid);
    setDraftViewSquad3D(false);
    setDraftShowDetailSheet(false);
    setDrawerOpen(true);
    setScreen('draft');
  };

  const handleToggleDraftRole = (uid: string, role: 'main' | 'standby' | 'none') => {
    sfx.cursor();
    const nextMain = draftMainIds.filter((id) => id !== uid);
    const nextStandby = draftStandbyIds.filter((id) => id !== uid);

    if (role === 'main') {
      if (nextMain.length >= 4) {
        showToast('メインは4枠までです。他のメインを外してから選択してください。');
        return;
      }
      nextMain.push(uid);
    } else if (role === 'standby') {
      if (nextStandby.length >= 4) {
        showToast('控えは4枠までです。他の控えを外してから選択してください。');
        return;
      }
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
      masterPoints: 120,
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
    setDrawerOpen(true);
    setScreen('hub');
    showToast('🏆 挑戦開始！第1戦に出撃する前に「⚡SP」を割り振って特技を覚えさせましょう！');
  };

  // ==================== HUB ROSTER HELPERS ====================
  const allOwnedRoster = useMemo(() => {
    if (!run) return [];
    return [
      ...run.mainParty.map((mon) => ({ mon, location: 'main' as const, locationLabel: 'メイン' })),
      ...run.standbyParty.map((mon) => ({ mon, location: 'standby' as const, locationLabel: '控え' })),
      ...run.tempStorage.map((mon) => ({ mon, location: 'storage' as const, locationLabel: '預かり' })),
    ];
  }, [run]);

  const selectedHubEntry = useMemo(() => {
    return allOwnedRoster.find((r) => r.mon.uid === selectedHubUid) ?? allOwnedRoster[0] ?? null;
  }, [allOwnedRoster, selectedHubUid]);

  const selectedHubMonster = selectedHubEntry?.mon ?? null;

  // Roguelike Build Alerts: Total unspent SP in active party & Available Special Synthesis Hits!
  const totalMainUnspentSp = useMemo(() => {
    if (!run) return 0;
    return [...run.mainParty, ...run.standbyParty].reduce((sum, m) => sum + m.unspentSp, 0);
  }, [run]);

  const specialSynthOpportunityCount = useMemo(() => {
    if (!run) return 0;
    const owned = allOwnedRoster.map((r) => r.mon);
    const partners = [...run.defeatedPool, ...owned];
    let specialHits = 0;
    for (const a of owned) {
      for (const b of partners) {
        if (a.uid === b.uid) continue;
        const opts = getSynthesisOptions(a, b);
        if (opts.some((o) => o.recipeType !== 'lineage')) {
          specialHits++;
          break;
        }
      }
    }
    return specialHits;
  }, [run, allOwnedRoster]);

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
      showToast('⚠️ メイン4枠上限です！先にメインのモンスターを控えへ移してください。');
      return;
    }
    if (dest === 'standby' && getPartySlotUsage(run.standbyParty) + cost > 4) {
      sfx.cancel();
      showToast('⚠️ 控え4枠上限です！');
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
  const handleSynthPreviewChange = useCallback(
    (parents: [string, string] | null, childId: string | null, childSize: Size) => {
      setSynthPreview({ parents, childId, childSize });
    },
    []
  );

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

    if (nextMain.length === 0 && nextStandby.length > 0) {
      nextMain.push(nextStandby.shift()!);
    } else if (nextMain.length === 0 && nextStorage.length > 0) {
      nextMain.push(nextStorage.shift()!);
    }

    setRun({
      ...run,
      mainParty: nextMain,
      standbyParty: nextStandby,
      tempStorage: nextStorage,
      defeatedPool: nextDefeated,
    });
    setSelectedHubUid(child.uid);
    setSynthPreview({ parents: null, childId: child.speciesId, childSize: child.size });
    setSynthCeremonyKey((k) => k + 1);
    setJustBornBanner(child);
  };

  // ==================== SHOP ACTIONS ====================
  const handleBuyEgg = (item: ShopItem) => {
    if (!run || !item.eggFamily || !item.eggRank || run.masterPoints < item.cost) return;
    const sp = getEggHatchSpecies(item.eggFamily, item.eggRank);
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

    let placedIn = '一時預かり（次戦消滅）';
    if (getPartySlotUsage(nextMain) + getSlotCost(hatched.size) <= 4) {
      nextMain.push(hatched);
      placedIn = 'メイン';
    } else if (getPartySlotUsage(nextStandby) + getSlotCost(hatched.size) <= 4) {
      nextStandby.push(hatched);
      placedIn = '控え';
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
    showToast(`🥚 『${hatched.nickname}』(Lv.${hatched.level}) が誕生！（${placedIn}）`);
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
      showToast(`📜 ${mon.nickname}は『${SKILL_TREES[item.scrollTreeId]?.name}』を習得！`);
    } else if (item.type === 'seed' && item.seedStat && item.seedAmount) {
      mon.seedBonuses[item.seedStat] += item.seedAmount;
      const maxS = calculateMaxStats(mon);
      mon.currentHp = maxS.hp;
      mon.currentMp = maxS.mp;
      showToast(`🌱 ${mon.nickname}に${item.name}を使用！`);
    } else if (item.type === 'exp_book' && item.expAmount) {
      const res = applyExpGain(mon, item.expAmount);
      mon = res.updated;
      showToast(`📘 ${mon.nickname}が Lv.${mon.level} に上昇！（SP +${res.spGained}）`);
    } else if (item.type === 'personality_book' && item.personalityId) {
      mon.personality = item.personalityId;
      const maxS = calculateMaxStats(mon);
      mon.currentHp = maxS.hp;
      mon.currentMp = maxS.mp;
      showToast(`📕 ${mon.nickname}の性格が『${PERSONALITIES[item.personalityId].name}』に変化！`);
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

  // ==================== PROCEED TO BATTLE ====================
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
    setJustBornBanner(null);
    setRun({
      ...run,
      tempStorage: [],
    });
    setScreen('battle');
  };

  // ==================== BATTLE END & REWARDS ====================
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
          newRewards.push(`💎 ${rw.wins}連勝周回報酬：${rw.materialFallback}`);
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
        defeat: `第${run.battleNumber}戦で全滅…`,
        timeout: `第${run.battleNumber}戦で50ターン経過判定敗北…`,
        retire: `第${run.battleNumber}戦でリタイア`,
        victory: '',
      };
      finalizeRunRewards(run.maxStreakThisRun, false, reasonMap[res.reason]);
      return;
    }

    const newStreak = run.battleNumber;
    if (newStreak >= 50) {
      finalizeRunRewards(50, true, '🎉 全50連戦完全制覇！！真モンスターマスター達成！！');
      return;
    }

    const earnedMp = getMasterPointsForBattle(run.battleNumber);
    const earnedExp = getExpRewardForBattle(run.battleNumber);

    const grownMain = res.survivingMain.map((m) => applyExpGain(m, earnedExp).updated);
    const grownStandby = res.survivingStandby.map((m) =>
      applyExpGain(m, Math.round(earnedExp * 0.8)).updated
    );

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
    setDrawerOpen(true);
    setScreen('hub');
    showToast(`🎉 第${run.battleNumber}戦勝利！ +${earnedMp}MP / +${earnedExp}EXP！撃破相手と配合可能！`);
  };

  // ==================== DETERMINE PERSISTENT 3D STAGE PROPS ====================
  const inspectedDraftMonster = useMemo(
    () => draftPool.find((m) => m.uid === inspectMonUid) ?? draftPool[0] ?? null,
    [draftPool, inspectMonUid]
  );

  const draftMainMonsters = useMemo(
    () =>
      draftMainIds
        .map((id) => draftPool.find((m) => m.uid === id))
        .filter(Boolean) as MonsterInstance[],
    [draftMainIds, draftPool]
  );

  const sceneMode: SceneMode = useMemo(() => {
    if (screen === 'title') return 'title';
    if (screen === 'draft') return 'draft';
    if (screen === 'battle') return 'arena';
    if (screen === 'result') return 'result';
    if (hubTab === 'synthesis') return 'synthesis';
    if (hubTab === 'codex') return 'codex';
    return 'party_hub';
  }, [screen, hubTab]);

  const showcaseSpeciesFor3D = useMemo(() => {
    if (screen === 'draft') {
      if (draftViewSquad3D) return undefined;
      return inspectedDraftMonster?.speciesId;
    }
    if (screen === 'hub' && hubTab === 'codex') return codexSpeciesId;
    if (screen === 'result') {
      return resultSummary?.cleared50 ? 'lumina_puff' : 'dread_nova_lord';
    }
    return undefined;
  }, [screen, draftViewSquad3D, inspectedDraftMonster, hubTab, codexSpeciesId, resultSummary]);

  const handleSelect3DUnit = useCallback(
    (uid: string) => {
      if (screen === 'hub' && (hubTab === 'party' || hubTab === 'shop')) {
        sfx.cursor();
        setSelectedHubUid(uid);
      } else if (screen === 'draft') {
        sfx.cursor();
        setInspectMonUid(uid);
      }
    },
    [screen, hubTab]
  );

  return (
    <div className="fixed inset-0 w-screen h-dvh overflow-hidden select-none text-white">
      {/* ==================== PERSISTENT FULL-SCREEN 3D WORLD ==================== */}
      <div className="fixed inset-0 z-0">
        <MonsterScene3D
          mode={sceneMode}
          cameraPreset={cameraPreset}
          autoCameraCuts={autoCameraCuts}
          titleHeroIds={titleHeroIds}
          showcaseSpeciesId={showcaseSpeciesFor3D}
          showcaseSize={
            screen === 'draft' && inspectedDraftMonster ? inspectedDraftMonster.size : 'S'
          }
          hubParty={
            screen === 'draft' && draftViewSquad3D
              ? draftMainMonsters
              : run?.mainParty ?? []
          }
          focusedMonster={screen === 'hub' ? selectedHubMonster : null}
          focusedUid={screen === 'hub' ? selectedHubMonster?.uid : inspectMonUid}
          synthParents={synthPreview.parents}
          synthChildId={synthPreview.childId}
          synthChildSize={synthPreview.childSize}
          synthCeremonyKey={synthCeremonyKey}
          playerUnits={arenaSync.playerUnits}
          enemyUnits={arenaSync.enemyUnits}
          activeVfx={arenaSync.activeVfx}
          isBossArena={arenaSync.isBossArena}
          selectedTargetUid={arenaSync.selectedTargetUid}
          onSelectUnit={handleSelect3DUnit}
          panelOpen={screen === 'title' ? false : drawerOpen}
        />
      </div>

      {/* ==================== GLOBAL FLOATING TOP GAME HUD BAR ==================== */}
      <header className="pointer-events-none fixed top-0 inset-x-0 z-30 safe-top px-2 sm:px-4 pt-1.5 flex items-center justify-between gap-1.5">
        {/* Left Status Pill */}
        <div className="pointer-events-auto flex items-center gap-1 min-w-0">
          <div className="dq-hud-pill px-2 py-1.5 rounded-xl flex items-center gap-1.5 min-w-0">
            <span className="px-1.5 py-0.5 rounded bg-gradient-to-r from-amber-400 to-yellow-300 text-slate-950 font-black text-[9px] leading-none shrink-0">
              3D
            </span>
            <span className="font-black text-[11px] sm:text-sm tracking-tight text-white truncate">
              {screen === 'title' && '真モンスターマスターへの道'}
              {screen === 'draft' && '初期12体選抜'}
              {screen === 'hub' && run && `第${run.battleNumber}/50戦 控室`}
              {screen === 'battle' && run && `第${run.battleNumber}/50戦 闘技場`}
              {screen === 'result' && '挑戦リザルト'}
            </span>
          </div>

          {screen === 'hub' && run && (
            <div className="dq-hud-pill px-2 py-1.5 rounded-xl text-[11px] font-black text-amber-300 shrink-0">
              💎{run.masterPoints.toLocaleString()}
            </div>
          )}
        </div>

        {/* Right Camera Switcher + Drawer Toggle + System Menu Button */}
        <div className="pointer-events-auto flex items-center gap-1 shrink-0">
          <button
            onClick={cycleCameraPreset}
            className="dq-hud-pill px-2 py-1.5 rounded-xl text-[11px] font-black text-sky-200 hover:border-amber-300 active:scale-95 flex items-center gap-0.5"
            title="3Dカメラアングル切替（ドラッグでも回転可能）"
          >
            <span>🎥</span>
            <span>{CAMERA_LABEL[cameraPreset]}</span>
          </button>

          {(screen === 'draft' || screen === 'hub') && (
            <button
              onClick={() => {
                sfx.cursor();
                setDrawerOpen((v) => !v);
              }}
              className="dq-hud-pill px-2 py-1.5 rounded-xl text-[11px] font-black text-slate-200 active:scale-95"
              title="パネルを閉じて3Dモンスターを全画面鑑賞"
            >
              {drawerOpen ? '▼全画面' : '▲UI'}
            </button>
          )}

          <button
            onClick={() => {
              sfx.cursor();
              setMenuOpen(true);
            }}
            className="dq-hud-pill px-2.5 py-1.5 rounded-xl text-[11px] font-black text-amber-300 hover:border-amber-300 active:scale-95"
          >
            ☰ メニュー
          </button>
        </div>
      </header>

      {/* ==================== FLOATING TOAST ==================== */}
      {toastMsg && (
        <div className="pointer-events-none fixed top-14 inset-x-0 z-50 flex justify-center px-3">
          <div className="dq-window-gold px-4 py-2 text-xs font-black text-amber-100 shadow-2xl max-w-md text-center">
            {toastMsg}
          </div>
        </div>
      )}

      {/* ==================== 1. TITLE SCREEN OVERLAY ==================== */}
      {screen === 'title' && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between safe-top-hud safe-bottom px-3 sm:px-6 pb-3">
          {/* Top-Left Hero Branding Floating over Orbiting 3D Flagship Monsters */}
          <div className="max-w-lg">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-950/75 border border-amber-400/70 text-[11px] font-black text-amber-300 backdrop-blur-md">
              <span>👑 バトルファクトリー×配合 50連戦サバイバル</span>
            </div>
            <h1 className="mt-1.5 text-2xl sm:text-4xl font-black tracking-tight leading-tight drop-shadow-[0_4px_14px_rgba(0,0,0,0.95)]">
              真モンスターマスターへの道 <span className="text-amber-400">3D</span>
            </h1>
            <div className="mt-1 flex flex-wrap gap-1.5 text-[11px] font-bold">
              <span className="px-2.5 py-0.5 rounded-lg bg-slate-950/75 border border-slate-700 text-amber-200">
                最高記録：{meta.bestStreak} / 50 連勝
              </span>
              <span className="px-2.5 py-0.5 rounded-lg bg-slate-950/75 border border-slate-700 text-sky-200">
                全8系統・43種3Dモンスター収録
              </span>
              {meta.totalClears > 0 && (
                <span className="px-2.5 py-0.5 rounded-lg bg-amber-500/25 border border-amber-300 text-amber-200">
                  ★制覇 {meta.totalClears}回
                </span>
              )}
            </div>
          </div>

          {/* Bottom Compact Console Start Dock */}
          <div className="pointer-events-auto max-w-xl w-full mx-auto dq-window-gold p-3 sm:p-4 flex flex-col gap-2.5">
            {run && run.active && (
              <button
                onClick={() => {
                  sfx.confirm();
                  setDrawerOpen(true);
                  setScreen('hub');
                }}
                className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 text-slate-950 font-black text-xs sm:text-sm flex items-center justify-between shadow-lg"
              >
                <span>▶ 中断データを再開（第{run.battleNumber}/50戦・MP {run.masterPoints}）</span>
                <span className="text-[11px] bg-slate-950/20 px-2 py-0.5 rounded">続きから</span>
              </button>
            )}

            {/* Compact 3-Column Master Aura Selector */}
            <div>
              <div className="text-[11px] font-black text-amber-300 mb-1">
                主人公マスター＆固有オーラ（1戦1回発動）を選択：
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {MASTER_LEADERS.map((ld) => {
                  const active = chosenLeader === ld.id;
                  return (
                    <button
                      key={ld.id}
                      onClick={() => {
                        sfx.cursor();
                        setChosenLeader(ld.id);
                      }}
                      className={`p-2 rounded-xl border text-left transition ${
                        active
                          ? 'bg-sky-900/90 border-amber-300 shadow'
                          : 'bg-slate-900/80 border-slate-700 opacity-80'
                      }`}
                    >
                      <div className="font-black text-xs text-white truncate">
                        {active ? '★' : ''}
                        {ld.name}
                      </div>
                      <div className="text-[10px] text-sky-300 font-bold truncate">{ld.auraName}</div>
                      <div className="text-[9px] text-slate-300 line-clamp-1">{ld.auraDesc}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-12 gap-2">
              <button
                onClick={handleStartNewDraft}
                className="col-span-8 sm:col-span-9 dq-btn-cta py-3 rounded-xl font-black text-sm sm:text-base"
              >
                ⚔️ 新しく50連戦に挑戦！
              </button>
              <button
                onClick={() => {
                  sfx.cursor();
                  setMenuOpen(true);
                }}
                className="col-span-4 sm:col-span-3 dq-btn py-3 font-black text-xs text-amber-200"
              >
                📖 図鑑・レシピ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== 2. 12-MONSTER RENTAL DRAFT SCREEN ==================== */}
      {screen === 'draft' && inspectedDraftMonster && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between safe-top-hud safe-bottom">
          {/* Upper 3D Stage Floating Monster Bio Card + Single/Squad 3D Toggle */}
          <div className="px-3 sm:px-5 flex items-start justify-between gap-2">
            {(() => {
              const sp = SPECIES_MAP[inspectedDraftMonster.speciesId];
              const traits = getMonsterTraits(inspectedDraftMonster);
              return (
                <div className="pointer-events-auto dq-hud-pill px-3 py-2 rounded-xl max-w-[70%] sm:max-w-sm">
                  <div className="flex items-center gap-1.5">
                    <span className={`px-1.5 py-0.2 text-[10px] rounded border ${RANK_COLORS[sp.rank]}`}>
                      {sp.rank}
                    </span>
                    <span className="font-black text-sm sm:text-base text-white">
                      {inspectedDraftMonster.nickname}
                    </span>
                    <span className="text-xs text-amber-300 font-black">
                      Lv.{inspectedDraftMonster.level}
                    </span>
                  </div>
                  <div className="text-[10px] text-sky-200 font-bold mt-0.5 truncate">
                    スキル：{inspectedDraftMonster.skillTrees.map((t) => SKILL_TREES[t.treeId]?.name).join(' / ')}
                  </div>
                  <div className="text-[10px] text-amber-200/90 truncate">
                    特性：{traits.map((t) => TRAITS[t].name).join('・')}（初期SP {inspectedDraftMonster.unspentSp}pt）
                  </div>
                </div>
              );
            })()}

            <button
              onClick={() => {
                sfx.cursor();
                setDraftViewSquad3D((v) => !v);
              }}
              className="pointer-events-auto dq-hud-pill px-2.5 py-1.5 rounded-xl text-[11px] font-black text-amber-300 shrink-0"
            >
              {draftViewSquad3D ? '👤 単体3D表示' : '👥 メイン4体3D'}
            </button>
          </div>

          {/* Bottom Fixed Zero-Scroll 12-Portrait Selection Dock */}
          {drawerOpen && (
            <div className="pointer-events-auto px-2 sm:px-4 pb-1.5 max-w-4xl w-full mx-auto">
              <div className="dq-window-gold p-2.5 sm:p-3 flex flex-col gap-2 max-h-[50dvh]">
                {/* Top Action Bar for Currently Focused 3D Monster + Confirm CTA */}
                <div className="flex flex-wrap items-center justify-between gap-1.5 shrink-0">
                  <div className="flex items-center gap-1.5">
                    {(() => {
                      const isMain = draftMainIds.includes(inspectedDraftMonster.uid);
                      const isSub = draftStandbyIds.includes(inspectedDraftMonster.uid);
                      return (
                        <>
                          <button
                            onClick={() =>
                              handleToggleDraftRole(
                                inspectedDraftMonster.uid,
                                isMain ? 'none' : 'main'
                              )
                            }
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black border transition ${
                              isMain
                                ? 'bg-amber-400 text-slate-950 border-white'
                                : 'bg-slate-900 text-slate-200 border-slate-600'
                            }`}
                          >
                            {isMain ? '★メイン選択中' : `＋メイン(${draftMainIds.length}/4)`}
                          </button>
                          <button
                            onClick={() =>
                              handleToggleDraftRole(
                                inspectedDraftMonster.uid,
                                isSub ? 'none' : 'standby'
                              )
                            }
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black border transition ${
                              isSub
                                ? 'bg-sky-400 text-slate-950 border-white'
                                : 'bg-slate-900 text-slate-200 border-slate-600'
                            }`}
                          >
                            {isSub ? '🛡控え選択中' : `＋控え(${draftStandbyIds.length}/4)`}
                          </button>
                          <button
                            onClick={() => {
                              sfx.cursor();
                              setDraftShowDetailSheet((v) => !v);
                            }}
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black border ${
                              draftShowDetailSheet
                                ? 'bg-emerald-400 text-slate-950 border-white'
                                : 'bg-slate-900 text-emerald-300 border-slate-600'
                            }`}
                          >
                            {draftShowDetailSheet ? '一覧へ戻る' : '⚡SP・詳細'}
                          </button>
                        </>
                      );
                    })()}
                  </div>

                  <button
                    onClick={handleConfirmDraftAndEnterHub}
                    disabled={draftMainIds.length === 0}
                    className="dq-btn-cta px-3.5 py-1.5 rounded-xl font-black text-xs shrink-0 disabled:opacity-40"
                  >
                    選抜完了({draftMainIds.length + draftStandbyIds.length}/8) ▶
                  </button>
                </div>

                {/* Either SP Detail Inspector OR 12-Monster Visual Portrait Grid (4x3 mobile / 6x2 desktop) */}
                {draftShowDetailSheet ? (
                  <div className="flex-1 min-h-0 overflow-y-auto">
                    <MonsterDetailPanel
                      monster={inspectedDraftMonster}
                      onUpdateMonster={(upd) =>
                        setDraftPool((prev) => prev.map((m) => (m.uid === upd.uid ? upd : m)))
                      }
                    />
                  </div>
                ) : (
                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5 overflow-y-auto pr-0.5">
                    {draftPool.map((mon) => {
                      const isMain = draftMainIds.includes(mon.uid);
                      const isSub = draftStandbyIds.includes(mon.uid);
                      const focused = inspectMonUid === mon.uid;
                      return (
                        <button
                          key={mon.uid}
                          onClick={() => {
                            if (inspectMonUid === mon.uid) {
                              // Second tap cycles role: None -> Main -> Standby -> None for super snappy mobile UX!
                              if (!isMain && !isSub) {
                                if (draftMainIds.length < 4) handleToggleDraftRole(mon.uid, 'main');
                                else if (draftStandbyIds.length < 4) handleToggleDraftRole(mon.uid, 'standby');
                              } else if (isMain) {
                                handleToggleDraftRole(mon.uid, draftStandbyIds.length < 4 ? 'standby' : 'none');
                              } else {
                                handleToggleDraftRole(mon.uid, 'none');
                              }
                            } else {
                              sfx.cursor();
                              setInspectMonUid(mon.uid);
                              setDraftViewSquad3D(false);
                            }
                          }}
                          className={`p-1 rounded-xl border flex flex-col items-center gap-0.5 transition ${
                            focused
                              ? 'bg-sky-900/90 border-amber-300 ring-1 ring-amber-300'
                              : isMain
                              ? 'bg-amber-950/45 border-amber-400/75'
                              : isSub
                              ? 'bg-sky-950/45 border-sky-400/75'
                              : 'bg-slate-900/70 border-slate-800 opacity-75'
                          }`}
                        >
                          <MonsterPortrait
                            speciesId={mon.speciesId}
                            size={mon.size}
                            selected={focused}
                            badgeText={isMain ? '★MAIN' : isSub ? '🛡SUB' : undefined}
                            badgeColor={
                              isMain
                                ? 'bg-amber-400 text-slate-950'
                                : 'bg-sky-400 text-slate-950'
                            }
                            className="w-11 h-11 sm:w-12 sm:h-12"
                          />
                          <span className="text-[10px] font-black text-white truncate w-full text-center leading-tight">
                            {mon.nickname}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== 3. LOCKER ROOM HUB (SIDEBAR ON DESKTOP + FOOTER ON MOBILE) ==================== */}
      {screen === 'hub' && run && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col md:flex-row safe-top-hud safe-bottom">
          {/* DESKTOP LEFT GAME SIDEBAR NAVIGATION */}
          <aside className="pointer-events-auto hidden md:flex flex-col justify-between w-44 shrink-0 p-3 gap-2">
            <div className="dq-window p-2 flex flex-col gap-1.5">
              {[
                { id: 'party' as const, icon: '🛡️', label: '編成・育成' },
                {
                  id: 'synthesis' as const,
                  icon: '🔮',
                  label: '配合のほこら',
                  badge: run.defeatedPool.length > 0 ? `${run.defeatedPool.length}` : undefined,
                },
                { id: 'shop' as const, icon: '🎀', label: '育成ショップ' },
                { id: 'codex' as const, icon: '📖', label: '3D図鑑' },
              ].map((nav) => {
                const active = hubTab === nav.id;
                return (
                  <button
                    key={nav.id}
                    onClick={() => {
                      sfx.cursor();
                      setHubTab(nav.id);
                      setDrawerOpen(true);
                    }}
                    className={`px-3 py-2.5 rounded-xl text-xs font-black flex items-center justify-between border transition ${
                      active
                        ? 'bg-amber-400 text-slate-950 border-white shadow'
                        : 'bg-slate-900/80 text-slate-200 border-slate-700 hover:border-amber-300'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <span>{nav.icon}</span>
                      <span>{nav.label}</span>
                    </span>
                    {nav.badge && (
                      <span className="px-1.5 py-0.2 rounded-full bg-rose-600 text-white text-[10px]">
                        {nav.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <button
              onClick={() => handleProceedToBattle(false)}
              className="dq-btn-cta w-full py-3.5 rounded-xl font-black text-sm shadow-xl"
            >
              ⚔️ 第{run.battleNumber}戦へ出撃！
            </button>
          </aside>

          {/* CENTER / RIGHT MAIN STAGE + COMPACT BOTTOM DOCK */}
          <div className="flex-1 flex flex-col justify-between min-w-0 min-h-0 px-2 sm:px-4 pb-1.5">
            {/* Upper Floating Next-Opponent Scout Pill & Roguelike Build Hints */}
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="pointer-events-auto dq-hud-pill px-2.5 py-1.5 rounded-xl text-[11px] flex flex-wrap items-center gap-1.5 max-w-full">
                <span className="text-fuchsia-300 font-black">
                  😈 次戦({run.nextOpponent.isBoss ? 'BOSS' : `第${run.battleNumber}戦`})：
                </span>
                {run.nextOpponent.monsters.map((em, i) => (
                  <span
                    key={i}
                    className="px-1.5 py-0.2 rounded bg-slate-900/90 border border-rose-400/50 text-white font-bold text-[10px]"
                  >
                    ❓{SPECIES_MAP[em.speciesId]?.name}
                  </span>
                ))}
              </div>

              <div className="pointer-events-auto flex flex-wrap items-center gap-1">
                {totalMainUnspentSp > 0 && (
                  <button
                    onClick={() => {
                      sfx.cursor();
                      const firstWithSp = [...run.mainParty, ...run.standbyParty].find((m) => m.unspentSp > 0);
                      if (firstWithSp) setSelectedHubUid(firstWithSp.uid);
                      setHubTab('party');
                      setDrawerOpen(true);
                    }}
                    className="px-2 py-1 rounded-xl bg-amber-400 text-slate-950 font-black text-[10px] shadow"
                  >
                    ⚡未振SP {totalMainUnspentSp}pt
                  </button>
                )}

                {specialSynthOpportunityCount > 0 && (
                  <button
                    onClick={() => {
                      sfx.cursor();
                      setHubTab('synthesis');
                      setDrawerOpen(true);
                    }}
                    className="px-2 py-1 rounded-xl bg-fuchsia-500 text-white font-black text-[10px] border border-white/80 shadow"
                  >
                    🔮特殊配合可!
                  </button>
                )}

                {run.tempStorage.length > 0 && (
                  <div className="px-2 py-1 rounded-xl bg-rose-600/95 border border-white text-[10px] font-black text-white animate-pulse">
                    ⚠️預かり{run.tempStorage.length}体
                  </div>
                )}
              </div>
            </div>

            {/* Synthesis Newborn Celebration Floating Toast Card */}
            {justBornBanner && (
              <div className="pointer-events-auto my-auto mx-auto dq-window-gold p-3 max-w-md w-full flex items-center gap-3 shadow-2xl">
                <MonsterPortrait
                  speciesId={justBornBanner.speciesId}
                  size={justBornBanner.size}
                  selected
                  className="w-14 h-14"
                />
                <div className="flex-1 min-w-0">
                  <div className="text-[10px] text-amber-300 font-black">✨ 配合誕生！！</div>
                  <div className="font-black text-sm text-white truncate">
                    {justBornBanner.nickname} +{justBornBanner.plusValue}（Lv.{justBornBanner.level}）
                  </div>
                  <div className="text-[11px] text-sky-200">
                    初期SP <strong>{justBornBanner.unspentSp}pt</strong> を獲得！SPを振って特技を習得しましょう！
                  </div>
                </div>
                <button
                  onClick={() => {
                    setJustBornBanner(null);
                    setHubTab('party');
                  }}
                  className="dq-btn-cta px-3 py-2 rounded-xl text-[11px] font-black shrink-0"
                >
                  SP振分へ
                </button>
              </div>
            )}

            {/* Temp Storage Warning Confirmation Modal */}
            {confirmAdvanceWarn && (
              <div className="pointer-events-auto my-auto mx-auto dq-window-gold p-4 max-w-md w-full border-rose-400 space-y-2.5">
                <div className="text-xs font-black text-rose-300">
                  ⚠️ 一時預かり所に {run.tempStorage.length} 体残っています！
                </div>
                <p className="text-[11px] text-slate-200 leading-relaxed">
                  持ち越せるのはメイン4枠＋控え4枠のみです。預かり所のモンスター（
                  {run.tempStorage.map((m) => m.nickname).join('・')}
                  ）は出撃すると消滅します。よろしいですか？
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    onClick={() => setConfirmAdvanceWarn(false)}
                    className="dq-btn px-3 py-1.5 text-xs font-bold"
                  >
                    戻って配合・編成
                  </button>
                  <button
                    onClick={() => handleProceedToBattle(true)}
                    className="px-4 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-black"
                  >
                    消去して出撃する
                  </button>
                </div>
              </div>
            )}

            {/* BOTTOM DOCK + MOBILE FOOTER TAB BAR */}
            <div className="flex flex-col gap-1.5 mt-auto max-w-4xl w-full mx-auto">
              {drawerOpen && (
                <div className="pointer-events-auto dq-window-gold p-2.5 sm:p-3 h-[43dvh] max-h-[340px] flex flex-col min-h-0">
                  {/* HUB TAB 1: PARTY ROSTER STRIP + MONSTER SP/AI INSPECTOR */}
                  {hubTab === 'party' && (
                    <div className="flex flex-col h-full min-h-0 gap-2">
                      {/* Horizontal Roster Portrait Bar (Main + Standby + Storage + 1-Tap Swap) */}
                      <div className="flex items-center justify-between gap-1.5 pb-1.5 border-b border-slate-700/80 shrink-0">
                        <div className="flex items-center gap-1.5 overflow-x-auto pr-1">
                          {allOwnedRoster.map(({ mon, location }) => {
                            const active = selectedHubMonster?.uid === mon.uid;
                            const badgeText =
                              location === 'main'
                                ? '★MAIN'
                                : location === 'standby'
                                ? '🛡SUB'
                                : '⚠預';
                            const badgeColor =
                              location === 'main'
                                ? 'bg-amber-400 text-slate-950'
                                : location === 'standby'
                                ? 'bg-sky-400 text-slate-950'
                                : 'bg-rose-600 text-white';
                            return (
                              <button
                                key={mon.uid}
                                onClick={() => {
                                  sfx.cursor();
                                  setSelectedHubUid(mon.uid);
                                }}
                                className="shrink-0"
                              >
                                <MonsterPortrait
                                  speciesId={mon.speciesId}
                                  size={mon.size}
                                  selected={active}
                                  spAlert={mon.unspentSp > 0}
                                  badgeText={badgeText}
                                  badgeColor={badgeColor}
                                  className="w-11 h-11"
                                />
                              </button>
                            );
                          })}
                        </div>

                        {/* Quick Move Action for Selected Monster */}
                        {selectedHubEntry && (
                          <div className="flex flex-col gap-1 shrink-0 text-[10px]">
                            <span className="text-slate-400 font-bold text-right">
                              枠 M:{getPartySlotUsage(run.mainParty)}/4 S:{getPartySlotUsage(run.standbyParty)}/4
                            </span>
                            {selectedHubEntry.location !== 'main' ? (
                              <button
                                onClick={() => handleMoveMonster(selectedHubEntry.mon.uid, 'main')}
                                className="px-2.5 py-1 rounded-lg bg-amber-400 text-slate-950 font-black"
                              >
                                ★メインへ
                              </button>
                            ) : (
                              <button
                                onClick={() => handleMoveMonster(selectedHubEntry.mon.uid, 'standby')}
                                className="dq-btn px-2.5 py-1 font-black text-sky-200"
                              >
                                🛡控えへ
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Selected Monster SP / AI / Stats Tabs */}
                      <div className="flex-1 min-h-0">
                        {selectedHubMonster && (
                          <MonsterDetailPanel
                            monster={selectedHubMonster}
                            onUpdateMonster={handleUpdateOwnedMonster}
                          />
                        )}
                      </div>
                    </div>
                  )}

                  {/* HUB TAB 2: 3D SYNTHESIS SHRINE */}
                  {hubTab === 'synthesis' && (
                    <SynthesisPanel
                      ownedRoster={allOwnedRoster.map((r) => ({
                        mon: r.mon,
                        locationLabel: r.locationLabel,
                      }))}
                      defeatedPool={run.defeatedPool}
                      onPreviewChange={handleSynthPreviewChange}
                      onOpenRecipes={() => setMenuOpen(true)}
                      onCompleteSynthesis={handleCompleteSynthesis}
                    />
                  )}

                  {/* HUB TAB 3: AGEPIPI SHOP */}
                  {hubTab === 'shop' && (
                    <ShopPanel
                      battleNumber={run.battleNumber}
                      masterPoints={run.masterPoints}
                      ownedRoster={allOwnedRoster.map((r) => ({
                        mon: r.mon,
                        locationLabel: r.locationLabel,
                      }))}
                      onFocusMonster={(uid) => setSelectedHubUid(uid)}
                      onBuyEgg={handleBuyEgg}
                      onApplyItemToMonster={handleApplyShopItem}
                    />
                  )}

                  {/* HUB TAB 4: 3D SHOWCASE CODEX */}
                  {hubTab === 'codex' && (
                    <div className="flex flex-col h-full min-h-0 gap-2 text-xs">
                      {SPECIES_MAP[codexSpeciesId] && (
                        <div className="flex items-center justify-between gap-2 bg-slate-950/75 px-2.5 py-1.5 rounded-xl border border-amber-400/50 shrink-0">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className={`px-1.5 text-[10px] rounded border ${RANK_COLORS[SPECIES_MAP[codexSpeciesId].rank]}`}>
                                {SPECIES_MAP[codexSpeciesId].rank}
                              </span>
                              <span className="font-black text-sm text-white truncate">
                                {SPECIES_MAP[codexSpeciesId].name}
                              </span>
                              <span className="text-[11px] text-amber-300 truncate hidden sm:inline">
                                — {SPECIES_MAP[codexSpeciesId].title}
                              </span>
                            </div>
                            <div className="text-[10px] text-sky-200 truncate">
                              固有：{SKILL_TREES[SPECIES_MAP[codexSpeciesId].innateSkillId]?.name} ・ 特性：
                              {SPECIES_MAP[codexSpeciesId].traitsS.map((t) => TRAITS[t].name).join('/')}
                            </div>
                            {SPECIES_MOTION_CATALOG[codexSpeciesId] && (
                              <div className="text-[10px] text-emerald-300 truncate">
                                🐾 固有モーション：{SPECIES_MOTION_CATALOG[codexSpeciesId].habitLabel}
                              </div>
                            )}
                          </div>
                          <span className="text-[11px] text-slate-300 shrink-0">
                            {FAMILY_INFO[SPECIES_MAP[codexSpeciesId].family].icon}{' '}
                            {FAMILY_INFO[SPECIES_MAP[codexSpeciesId].family].name}
                          </span>
                        </div>
                      )}

                      <div className="flex-1 overflow-y-auto min-h-0 grid grid-cols-5 sm:grid-cols-8 gap-1.5 pr-0.5">
                        {SPECIES_LIST.map((sp) => (
                          <button
                            key={sp.id}
                            onClick={() => {
                              sfx.cursor();
                              setCodexSpeciesId(sp.id);
                            }}
                            className="flex flex-col items-center gap-0.5 p-1 rounded-xl bg-slate-900/80 hover:bg-slate-800"
                          >
                            <MonsterPortrait
                              speciesId={sp.id}
                              selected={codexSpeciesId === sp.id}
                              className="w-11 h-11"
                            />
                            <span className="text-[9px] font-bold text-slate-200 truncate w-full text-center">
                              {sp.name}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* MOBILE BOTTOM GAME FOOTER NAVIGATION BAR */}
              <nav className="pointer-events-auto md:hidden dq-window p-1 grid grid-cols-5 gap-1 items-center">
                {[
                  { id: 'party' as const, icon: '🛡️', label: '編成・SP' },
                  {
                    id: 'synthesis' as const,
                    icon: '🔮',
                    label: '配合',
                    badge: run.defeatedPool.length > 0 ? run.defeatedPool.length : 0,
                  },
                  { id: 'shop' as const, icon: '🎀', label: 'ショップ' },
                  { id: 'codex' as const, icon: '📖', label: '図鑑' },
                ].map((nav) => {
                  const active = hubTab === nav.id && drawerOpen;
                  return (
                    <button
                      key={nav.id}
                      onClick={() => {
                        sfx.cursor();
                        if (hubTab === nav.id && drawerOpen) {
                          // Tapping active tab keeps it focused; use top toggle for fullscreen
                        }
                        setHubTab(nav.id);
                        setDrawerOpen(true);
                      }}
                      className={`relative py-1.5 rounded-xl flex flex-col items-center justify-center transition ${
                        active
                          ? 'bg-amber-400 text-slate-950 font-black'
                          : 'text-slate-200 font-bold'
                      }`}
                    >
                      <span className="text-sm leading-none">{nav.icon}</span>
                      <span className="text-[10px] leading-tight mt-0.5">{nav.label}</span>
                      {Boolean(nav.badge) && (
                        <span className="absolute top-0.5 right-1.5 px-1 rounded-full bg-rose-600 text-white text-[9px] font-black leading-tight">
                          {nav.badge}
                        </span>
                      )}
                    </button>
                  );
                })}

                <button
                  onClick={() => handleProceedToBattle(false)}
                  className="dq-btn-cta py-2 rounded-xl flex flex-col items-center justify-center font-black"
                >
                  <span className="text-sm leading-none">⚔️</span>
                  <span className="text-[10px] leading-tight mt-0.5">第{run.battleNumber}戦</span>
                </button>
              </nav>
            </div>
          </div>
        </div>
      )}

      {/* ==================== 4. 3D ARENA BATTLE HUD ==================== */}
      {screen === 'battle' && run && (
        <BattleScreen
          battleNumber={run.battleNumber}
          leaderId={run.leaderId}
          mainParty={run.mainParty}
          standbyParty={run.standbyParty}
          opponent={run.nextOpponent}
          battleSpeed={battleSpeed}
          onToggleSpeed={() =>
            setBattleSpeed((s) => (s === 1 ? 2 : s === 2 ? 3 : 1))
          }
          onSyncArena={setArenaSync}
          onBattleEnd={handleBattleEnd}
        />
      )}

      {/* ==================== 5. RUN RESULT / TROPHY CEREMONY ==================== */}
      {screen === 'result' && resultSummary && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-end safe-bottom p-3 sm:p-6">
          <div className="pointer-events-auto max-w-lg w-full mx-auto dq-window-gold p-5 flex flex-col items-center text-center gap-3">
            <span className="px-3 py-0.5 rounded-full bg-amber-400 text-slate-950 font-black text-xs">
              {resultSummary.cleared50 ? '👑 50連勝完全制覇！！' : 'CHALLENGE RESULT'}
            </span>
            <h2 className="text-xl sm:text-2xl font-black text-white">
              {resultSummary.reasonLabel}
            </h2>
            <div className="text-base font-black text-amber-300">
              到達記録：{resultSummary.streakReached} / 50 連勝
            </div>

            <div className="w-full bg-slate-950/80 p-3 rounded-xl border border-slate-700 text-left space-y-1 text-xs max-h-32 overflow-y-auto">
              <div className="font-black text-amber-300">🎀 獲得報酬：</div>
              {resultSummary.newRewards.length === 0 ? (
                <div className="text-slate-300 text-[11px]">
                  10連勝ごとに限定モンスター＆強化素材が解放されます！倒した相手との配合で一気にランクを上げましょう。
                </div>
              ) : (
                resultSummary.newRewards.map((rw, idx) => (
                  <div key={idx} className="font-bold text-emerald-300">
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
              className="dq-btn-cta w-full py-3 rounded-xl font-black text-sm"
            >
              タイトル画面へ戻る
            </button>
          </div>
        </div>
      )}

      {/* ==================== GLOBAL SYSTEM MENU MODAL ==================== */}
      <SystemMenuModal
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        muted={muted}
        onToggleMute={toggleMute}
        battleSpeed={battleSpeed}
        onChangeBattleSpeed={setBattleSpeed}
        autoCameraCuts={autoCameraCuts}
        onToggleAutoCamera={() => setAutoCameraCuts((v) => !v)}
        meta={meta}
        canSuspendToTitle={screen === 'hub' && Boolean(run?.active)}
        onSuspendToTitle={() => {
          showToast('💾 進行状況をオートセーブしてタイトルへ戻りました。');
          setScreen('title');
        }}
        canRetireRun={(screen === 'hub' || screen === 'battle') && Boolean(run?.active)}
        onRetireRun={() => {
          if (!run) return;
          finalizeRunRewards(run.maxStreakThisRun, false, `第${run.battleNumber}戦でリタイア`);
        }}
        onPreviewSpeciesIn3D={
          screen === 'hub'
            ? (sid) => {
                setCodexSpeciesId(sid);
                setHubTab('codex');
                setDrawerOpen(true);
              }
            : undefined
        }
      />
    </div>
  );
}

export default App;
