import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MASTER_LEADERS, TACTIC_INFO } from '../data/skillsAndTraits';
import {
  createBattleUnit,
  executeMasterAura,
  simulateBattleRound,
} from '../systems/battleEngine';
import { getPartySlotUsage, getUnlockedAbilities } from '../systems/monsterLogic';
import { ActiveVfxProp, FloatingPopupProp, SceneUnitProp } from '../three/MonsterScene3D';
import {
  AbilityPref,
  BattleUnitState,
  MasterLeaderId,
  MonsterInstance,
  OpponentTrainer,
  TacticId,
} from '../types/game';
import { sfx } from '../utils/sound';
import { MonsterPortrait } from './MonsterPortrait';

export interface ArenaSyncPayload {
  playerUnits: SceneUnitProp[];
  enemyUnits: SceneUnitProp[];
  activeVfx: ActiveVfxProp | null;
  isBossArena: boolean;
  selectedTargetUid?: string;
}

interface BattleScreenProps {
  battleNumber: number;
  leaderId: MasterLeaderId;
  mainParty: MonsterInstance[];
  standbyParty: MonsterInstance[];
  opponent: OpponentTrainer;
  battleSpeed: 1 | 2 | 3;
  onToggleSpeed: () => void;
  onSyncArena: (payload: ArenaSyncPayload) => void;
  onBattleEnd: (result: {
    won: boolean;
    reason: 'victory' | 'defeat' | 'timeout' | 'retire';
    survivingMain: MonsterInstance[];
    survivingStandby: MonsterInstance[];
  }) => void;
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

export const BattleScreen: React.FC<BattleScreenProps> = ({
  battleNumber,
  leaderId,
  mainParty,
  standbyParty,
  opponent,
  battleSpeed,
  onToggleSpeed,
  onSyncArena,
  onBattleEnd,
}) => {
  const [turn, setTurn] = useState(1);
  const [autoPlay, setAutoPlay] = useState(true);
  const [battleFinished, setBattleFinished] = useState(false);

  const [players, setPlayers] = useState<BattleUnitState[]>(() =>
    mainParty.map((m, idx) => createBattleUnit(m, 'player', idx))
  );
  const [standbyUnits, setStandbyUnits] = useState<BattleUnitState[]>(() =>
    standbyParty.map((m, idx) => createBattleUnit(m, 'player', idx + 10))
  );
  const [enemies, setEnemies] = useState<BattleUnitState[]>(() =>
    opponent.monsters.map((m, idx) => createBattleUnit(m, 'enemy', idx))
  );

  const [dispPlayer, setDispPlayer] = useState(() =>
    mainParty.map((m) => {
      const u = createBattleUnit(m, 'player', 0);
      return {
        uid: u.instance.uid,
        hp: u.instance.currentHp,
        mp: u.instance.currentMp,
        maxHp: u.maxStats.hp,
        maxMp: u.maxStats.mp,
        covering: false,
      };
    })
  );
  const [dispEnemy, setDispEnemy] = useState(() =>
    opponent.monsters.map((m) => {
      const u = createBattleUnit(m, 'enemy', 0);
      return {
        uid: u.instance.uid,
        hp: u.instance.currentHp,
        mp: u.instance.currentMp,
        maxHp: u.maxStats.hp,
        maxMp: u.maxStats.mp,
        covering: false,
      };
    })
  );

  const [actionBanner, setActionBanner] = useState<string>(
    `⚔️ 第${battleNumber}戦：${opponent.trainerTitle}「${opponent.trainerName}」があらわれた！（AUTO進行中）`
  );
  const [logs, setLogs] = useState<string[]>([
    `⚔️ 第${battleNumber}戦：${opponent.trainerTitle}「${opponent.trainerName}」が勝負をしかけてきた！`,
  ]);
  const [isAnimating, setIsAnimating] = useState(false);
  const [auraUsed, setAuraUsed] = useState(false);
  const [activeVfx, setActiveVfx] = useState<ActiveVfxProp | null>(null);
  const [activeDrawer, setActiveDrawer] = useState<'none' | 'tactics' | 'swap' | 'log'>('none');
  const [selectedTacticUnitUid, setSelectedTacticUnitUid] = useState<string>(
    () => mainParty[0]?.uid ?? ''
  );

  // Live speed ref so toggling 1x/2x/3x takes effect mid-round immediately
  const speedRef = useRef(battleSpeed);
  speedRef.current = battleSpeed;

  // Live tactic/prefs overrides ref so changing AI tactics even while AUTO is running applies on the very next turn!
  const latestTacticsRef = useRef<
    Record<string, { tactic: TacticId; abilityPrefs: Record<string, AbilityPref> }>
  >({});

  useEffect(() => {
    const map: Record<string, { tactic: TacticId; abilityPrefs: Record<string, AbilityPref> }> = {};
    players.forEach((p) => {
      map[p.instance.uid] = {
        tactic: p.instance.tactic,
        abilityPrefs: { ...p.instance.abilityPrefs },
      };
    });
    latestTacticsRef.current = map;
  }, [players]);

  const leader = MASTER_LEADERS.find((l) => l.id === leaderId) ?? MASTER_LEADERS[0];

  const scenePlayerUnits: SceneUnitProp[] = useMemo(
    () =>
      players.map((p) => {
        const snap = dispPlayer.find((s) => s.uid === p.instance.uid);
        const hp = snap ? snap.hp : p.instance.currentHp;
        const maxHp = snap ? snap.maxHp : p.maxStats.hp;
        return {
          uid: p.instance.uid,
          speciesId: p.instance.speciesId,
          nickname: p.instance.nickname,
          level: p.instance.level,
          size: p.instance.size,
          alive: hp > 0,
          hp,
          maxHp,
          covering: snap?.covering ?? false,
        };
      }),
    [players, dispPlayer]
  );

  const sceneEnemyUnits: SceneUnitProp[] = useMemo(
    () =>
      enemies.map((e) => {
        const snap = dispEnemy.find((s) => s.uid === e.instance.uid);
        const hp = snap ? snap.hp : e.instance.currentHp;
        const maxHp = snap ? snap.maxHp : e.maxStats.hp;
        return {
          uid: e.instance.uid,
          speciesId: e.instance.speciesId,
          nickname: e.instance.nickname,
          level: e.instance.level,
          size: e.instance.size,
          alive: hp > 0,
          hp,
          maxHp,
          covering: snap?.covering ?? false,
        };
      }),
    [enemies, dispEnemy]
  );

  useEffect(() => {
    onSyncArena({
      playerUnits: scenePlayerUnits,
      enemyUnits: sceneEnemyUnits,
      activeVfx,
      isBossArena: opponent.isBoss,
    });
  }, [scenePlayerUnits, sceneEnemyUnits, activeVfx, opponent.isBoss, onSyncArena]);

  const handleUseAura = () => {
    if (isAnimating || auraUsed || battleFinished) return;
    const pClone: BattleUnitState[] = JSON.parse(JSON.stringify(players));
    const eClone: BattleUnitState[] = JSON.parse(JSON.stringify(enemies));
    const step = executeMasterAura(leaderId, pClone, eClone);
    sfx.heal();
    setAuraUsed(true);
    setPlayers(pClone);
    setEnemies(eClone);
    setDispPlayer(step.snapshotPlayer);
    setDispEnemy(step.snapshotEnemy);
    setActionBanner(step.message);
    setActiveVfx({
      id: `aura_${Date.now()}`,
      targetUids: pClone.filter((p) => p.alive).map((p) => p.instance.uid),
      element: 'light',
      category: 'aura',
      cameraPhase: 'aura',
      popups: pClone
        .filter((p) => p.alive)
        .map((p, idx) => ({
          id: `aura_pop_${Date.now()}_${idx}`,
          uid: p.instance.uid,
          text: leader.auraName,
          kind: 'buff',
        })),
    });
    setLogs((prev) => [...prev, step.message]);
  };

  const handleSwapStandby = (outIdx: number, inIdx: number) => {
    if (isAnimating || battleFinished) return;
    const outUnit = players[outIdx];
    const inUnit = standbyUnits[inIdx];
    if (!outUnit || !inUnit) return;

    const nextMain = [...players];
    nextMain[outIdx] = inUnit;
    const nextStandby = [...standbyUnits];
    nextStandby[inIdx] = outUnit;

    const mainSlots = getPartySlotUsage(nextMain.map((u) => u.instance));
    const stSlots = getPartySlotUsage(nextStandby.map((u) => u.instance));
    if (mainSlots > 4 || stSlots > 4) {
      sfx.cancel();
      setActionBanner('⚠️ サイズ枠上限（4枠）を超えるため交代できません！');
      return;
    }

    sfx.confirm();
    setPlayers(nextMain);
    setStandbyUnits(nextStandby);
    setDispPlayer(
      nextMain.map((u) => ({
        uid: u.instance.uid,
        hp: u.instance.currentHp,
        mp: u.instance.currentMp,
        maxHp: u.maxStats.hp,
        maxMp: u.maxStats.mp,
        covering: false,
      }))
    );
    const msg = `🔄 交代：${outUnit.instance.nickname} ⇔ ${inUnit.instance.nickname}！`;
    setActionBanner(msg);
    setLogs((prev) => [...prev, msg]);
    setActiveDrawer('none');
  };

  const handleChangeTacticInBattle = (uid: string, tactic: TacticId) => {
    sfx.cursor();
    setPlayers((prev) =>
      prev.map((p) =>
        p.instance.uid === uid ? { ...p, instance: { ...p.instance, tactic } } : p
      )
    );
  };

  const handleApplyTacticToAll = (tactic: TacticId) => {
    sfx.confirm();
    setPlayers((prev) =>
      prev.map((p) => ({ ...p, instance: { ...p.instance, tactic } }))
    );
    setActionBanner(`🎯 味方全員のAI作戦を『${TACTIC_INFO[tactic].name}』に変更！`);
  };

  const handleToggleAbilityPrefInBattle = (uid: string, abilityId: string) => {
    sfx.cursor();
    setPlayers((prev) =>
      prev.map((p) => {
        if (p.instance.uid !== uid) return p;
        const cur = p.instance.abilityPrefs[abilityId] ?? 'normal';
        return {
          ...p,
          instance: {
            ...p.instance,
            abilityPrefs: {
              ...p.instance.abilityPrefs,
              [abilityId]: PREF_CYCLE[cur],
            },
          },
        };
      })
    );
  };

  const handleExecuteTurn = async () => {
    if (isAnimating || battleFinished) return;
    setIsAnimating(true);

    const pSim: BattleUnitState[] = JSON.parse(JSON.stringify(players));
    // Ensure any tactic/pref edits made right before turn start are applied
    pSim.forEach((p) => {
      const ov = latestTacticsRef.current[p.instance.uid];
      if (ov) {
        p.instance.tactic = ov.tactic;
        p.instance.abilityPrefs = { ...ov.abilityPrefs };
      }
    });
    const eSim: BattleUnitState[] = JSON.parse(JSON.stringify(enemies));

    const { steps, outcome } = simulateBattleRound({
      turnNumber: turn,
      players: pSim,
      enemies: eSim,
    });

    for (let i = 0; i < steps.length; i++) {
      const st = steps[i];
      const spd = speedRef.current;
      const baseStepMs = spd === 3 ? 220 : spd === 2 ? 380 : 660;

      setActionBanner(st.message);
      setLogs((prev) => [...prev.slice(-40), st.message]);

      // Dramatic skill wind-up camera cut for Skills on 1x speed (normal attacks stay snappy!)
      if (
        spd === 1 &&
        !st.isBasicAttack &&
        st.actorUid &&
        st.targetUids &&
        st.targetUids.length === 1 &&
        st.actorUid !== st.targetUids[0]
      ) {
        setActiveVfx({
          id: `act_pre_${turn}_${i}_${Date.now()}`,
          actorUid: st.actorUid,
          isBasicAttack: false,
          category: st.category,
          element: st.element,
          cameraPhase: 'actor',
        });
        await new Promise((r) => setTimeout(r, 210));
      }

      setDispPlayer(st.snapshotPlayer);
      setDispEnemy(st.snapshotEnemy);

      const anyCrit = Boolean(st.damages?.some((d) => d.isCrit));
      if (st.category === 'heal' || st.category === 'revive') sfx.heal();
      else if (st.category === 'spell' || st.category === 'breath' || st.category === 'buff') sfx.spell();
      else if (st.category === 'slash') sfx.hit(anyCrit);

      const popups: FloatingPopupProp[] = (st.damages ?? []).map((d, dIdx) => ({
        id: `dmg_${turn}_${i}_${dIdx}_${Date.now()}`,
        uid: d.uid,
        text: d.isBlocked ? 'MISS' : d.isHeal ? `+${d.amount}` : `-${d.amount}`,
        subText: d.isCrit
          ? '会心の一撃!'
          : d.endured
          ? 'ラストスタンド!'
          : d.isWeak
          ? '弱点!'
          : !st.isBasicAttack && st.abilityName && dIdx === 0
          ? st.abilityName
          : undefined,
        kind: d.isBlocked
          ? 'block'
          : d.isHeal
          ? 'heal'
          : d.isCrit
          ? 'crit'
          : d.isWeak
          ? 'weak'
          : 'damage',
      }));

      setActiveVfx({
        id: `step_${turn}_${i}_${Date.now()}`,
        actorUid: st.actorUid,
        targetUids: st.targetUids,
        element: st.element,
        category: st.category,
        isBasicAttack: st.isBasicAttack,
        abilityName: st.abilityName,
        cameraPhase: st.targetUids && st.targetUids.length === 1 ? 'target' : 'wide',
        isCrit: anyCrit,
        popups,
      });

      await new Promise((r) => setTimeout(r, baseStepMs));
    }

    // Re-apply any tactic changes the player toggled mid-animation so they persist into next round!
    pSim.forEach((p) => {
      const ov = latestTacticsRef.current[p.instance.uid];
      if (ov) {
        p.instance.tactic = ov.tactic;
        p.instance.abilityPrefs = { ...ov.abilityPrefs };
      }
    });

    setPlayers(pSim);
    setEnemies(eSim);

    if (outcome === 'victory') {
      setBattleFinished(true);
      sfx.victory();
      setActionBanner('🎉 勝負に勝利した！！');
      await new Promise((r) => setTimeout(r, 600));
      onBattleEnd({
        won: true,
        reason: 'victory',
        survivingMain: pSim.map((u) => u.instance),
        survivingStandby: standbyUnits.map((u) => u.instance),
      });
      return;
    }

    if (outcome === 'defeat' || outcome === 'timeout') {
      setBattleFinished(true);
      sfx.defeat();
      setActionBanner(outcome === 'timeout' ? '⌛ 50ターン経過…判定敗北' : '💀 味方が全滅してしまった…');
      await new Promise((r) => setTimeout(r, 700));
      onBattleEnd({
        won: false,
        reason: outcome,
        survivingMain: pSim.map((u) => u.instance),
        survivingStandby: standbyUnits.map((u) => u.instance),
      });
      return;
    }

    setTurn((t) => t + 1);
    setIsAnimating(false);
  };

  // AUTO Every-Turn Progression Loop! (Pauses cleanly if Swap drawer is open or AUTO toggled off)
  useEffect(() => {
    if (!autoPlay || isAnimating || battleFinished || activeDrawer === 'swap') return;
    const delayMs = turn === 1 ? 820 : battleSpeed === 3 ? 220 : battleSpeed === 2 ? 380 : 580;
    const timer = setTimeout(() => {
      handleExecuteTurn();
    }, delayMs);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPlay, isAnimating, battleFinished, turn, battleSpeed, activeDrawer]);

  const tacticTargetPlayer =
    players.find((p) => p.instance.uid === selectedTacticUnitUid) ??
    players[0] ??
    null;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between safe-top-hud safe-bottom">
      {/* Top Arena Tactical Ticker */}
      <div className="px-2.5 sm:px-4 flex flex-col items-center gap-1.5">
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5">
          <div className="dq-hud-pill px-3 py-1 rounded-full text-[11px] font-black flex items-center gap-1.5">
            <span className="text-amber-300">
              {opponent.isBoss ? '👑 BOSS' : `⚔️ 第${battleNumber}/50戦`}
            </span>
            <span className="text-white">VS {opponent.trainerName}</span>
          </div>

          <div
            className={`dq-hud-pill px-2.5 py-1 rounded-full text-[11px] font-black ${
              turn >= 42 ? 'border-rose-400 text-rose-300 animate-pulse' : 'text-sky-300'
            }`}
          >
            TURN {turn}/50
          </div>

          <button
            onClick={() => {
              sfx.cursor();
              onToggleSpeed();
            }}
            className="dq-hud-pill px-2.5 py-1 rounded-full text-[11px] font-black text-amber-300 active:scale-95"
          >
            ⏩ {battleSpeed}x
          </button>

          <button
            onClick={() => {
              sfx.cursor();
              setActiveDrawer((d) => (d === 'log' ? 'none' : 'log'));
            }}
            className="dq-hud-pill px-2.5 py-1 rounded-full text-[11px] font-bold text-slate-200"
          >
            📜 ログ
          </button>
        </div>

        <div className="dq-window-gold px-4 py-1.5 max-w-xl w-full text-center text-xs sm:text-sm font-black text-white truncate shadow-xl">
          {actionBanner}
        </div>
      </div>

      {/* Bottom AI-Only Roguelike Battle HUD + AUTO Command Dock */}
      <div className="pointer-events-auto px-2 sm:px-4 pb-1.5 max-w-4xl w-full mx-auto flex flex-col gap-1.5">
        {/* Pop-up AI Tactics & Skill Priority Sheet (works live during AUTO!) */}
        {activeDrawer === 'tactics' && tacticTargetPlayer && (
          <div className="dq-window-gold p-2.5 flex flex-col gap-2 text-xs max-h-60 overflow-y-auto">
            <div className="flex items-center justify-between gap-2">
              <span className="font-black text-amber-300 text-xs">
                🎯 AIおまかせ作戦＆スキル使用頻度（次ターン即反映）
              </span>
              <button
                onClick={() => setActiveDrawer('none')}
                className="dq-btn px-2.5 py-1 text-[10px] font-black shrink-0"
              >
                ✕ 閉じる
              </button>
            </div>

            {/* One-tap All-Ally Tactic Preset Row */}
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              <span className="text-[10px] text-slate-400 font-bold shrink-0">全員一括：</span>
              {(Object.keys(TACTIC_INFO) as TacticId[]).map((tid) => (
                <button
                  key={tid}
                  onClick={() => handleApplyTacticToAll(tid)}
                  className="px-2 py-1 rounded-lg bg-slate-900/95 hover:bg-slate-800 border border-slate-700 text-[10px] font-bold text-sky-200 shrink-0"
                >
                  {TACTIC_INFO[tid].name}
                </button>
              ))}
            </div>

            {/* Individual Monster Selector + Tactic + Skill ◎/〇/× Toggles */}
            <div className="flex gap-1 overflow-x-auto">
              {players.map((p) => {
                const active = tacticTargetPlayer.instance.uid === p.instance.uid;
                return (
                  <button
                    key={p.instance.uid}
                    onClick={() => {
                      sfx.cursor();
                      setSelectedTacticUnitUid(p.instance.uid);
                    }}
                    className={`px-2.5 py-1 rounded-lg border font-black text-[11px] shrink-0 ${
                      active
                        ? 'bg-amber-400 text-slate-950 border-white'
                        : 'bg-slate-900 text-slate-300 border-slate-700'
                    }`}
                  >
                    {p.instance.nickname}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2 bg-slate-950/75 px-2.5 py-1.5 rounded-lg border border-slate-800">
              <span className="text-[11px] text-amber-300 font-bold shrink-0">個別作戦：</span>
              <select
                value={tacticTargetPlayer.instance.tactic}
                onChange={(e) =>
                  handleChangeTacticInBattle(
                    tacticTargetPlayer.instance.uid,
                    e.target.value as TacticId
                  )
                }
                className="bg-slate-900 border border-amber-400/60 rounded px-2 py-1 text-[11px] font-bold text-white flex-1"
              >
                {(Object.keys(TACTIC_INFO) as TacticId[]).map((t) => (
                  <option key={t} value={t}>
                    {TACTIC_INFO[t].name}（{TACTIC_INFO[t].desc}）
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap gap-1">
              {getUnlockedAbilities(tacticTargetPlayer.instance).length === 0 ? (
                <span className="text-[11px] text-slate-400">
                  習得スキルなし（通常攻撃のみで戦います。控室でSPを振るとスキル習得！）
                </span>
              ) : (
                getUnlockedAbilities(tacticTargetPlayer.instance).map((ab) => {
                  const pref = tacticTargetPlayer.instance.abilityPrefs[ab.id] ?? 'normal';
                  const badge = PREF_BADGE[pref];
                  return (
                    <button
                      key={ab.id}
                      onClick={() =>
                        handleToggleAbilityPrefInBattle(tacticTargetPlayer.instance.uid, ab.id)
                      }
                      className="px-2 py-1 rounded-lg bg-slate-900/95 border border-slate-700 flex items-center gap-1.5 text-[11px]"
                    >
                      <span className="font-bold text-white">{ab.name}</span>
                      <span className="text-[9px] text-fuchsia-300">MP{ab.mpCost}</span>
                      <span className={`px-1.5 py-0.2 rounded text-[9px] ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}

        {activeDrawer === 'swap' && (
          <div className="dq-window-gold p-2.5 flex flex-col gap-2 text-xs max-h-52 overflow-y-auto">
            <div className="flex items-center justify-between">
              <span className="font-black text-emerald-300">
                🔄 スタンバイ入れ替え（開いている間AUTO一時待機）
              </span>
              <button onClick={() => setActiveDrawer('none')} className="dq-btn px-2 py-0.5 text-[10px]">
                ✕ 閉じる
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {standbyUnits.map((st, sIdx) => (
                <div
                  key={st.instance.uid}
                  className="bg-slate-900/90 p-2 rounded-xl border border-slate-700 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <MonsterPortrait
                      speciesId={st.instance.speciesId}
                      size={st.instance.size}
                      className="w-9 h-9"
                    />
                    <div className="min-w-0">
                      <div className="font-black text-white text-[11px] truncate">
                        {st.instance.nickname}
                      </div>
                      <div className="text-[10px] text-emerald-300">HP {st.instance.currentHp}</div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1 justify-end">
                    {players.map((pl, pIdx) => (
                      <button
                        key={pl.instance.uid}
                        disabled={isAnimating}
                        onClick={() => handleSwapStandby(pIdx, sIdx)}
                        className="dq-btn px-2 py-1 text-[10px] text-amber-200 font-bold"
                      >
                        ⇔{pl.instance.nickname.slice(0, 4)}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeDrawer === 'log' && (
          <div className="dq-window p-2.5 max-h-44 overflow-y-auto text-[11px] space-y-1">
            <div className="flex justify-between items-center sticky top-0 bg-slate-950/90 pb-1">
              <span className="font-black text-amber-300">📜 バトルログ</span>
              <button onClick={() => setActiveDrawer('none')} className="text-slate-300 font-bold px-2">
                ✕
              </button>
            </div>
            {logs.slice(-18).map((line, idx) => (
              <div key={idx} className="border-b border-slate-800/70 pb-0.5 text-slate-200">
                {line}
              </div>
            ))}
          </div>
        )}

        {/* 4-Column Compact Party Status Strip (Tap any monster to tweak its AI Tactic!) */}
        <div className="grid grid-cols-4 gap-1.5">
          {players.map((p) => {
            const snap = dispPlayer.find((s) => s.uid === p.instance.uid);
            const hp = snap ? snap.hp : p.instance.currentHp;
            const mp = snap ? snap.mp : p.instance.currentMp;
            const maxHp = snap ? snap.maxHp : p.maxStats.hp;
            const maxMp = snap ? snap.maxMp : p.maxStats.mp;
            const hpPct = Math.max(0, Math.min(100, Math.round((hp / Math.max(1, maxHp)) * 100)));
            const mpPct = Math.max(0, Math.min(100, Math.round((mp / Math.max(1, maxMp)) * 100)));

            return (
              <button
                key={p.instance.uid}
                onClick={() => {
                  sfx.cursor();
                  setSelectedTacticUnitUid(p.instance.uid);
                  setActiveDrawer('tactics');
                }}
                className={`dq-window p-1.5 text-left flex flex-col gap-1 transition ${
                  hp <= 0
                    ? 'opacity-45 border-rose-900'
                    : snap?.covering
                    ? 'border-sky-300'
                    : selectedTacticUnitUid === p.instance.uid && activeDrawer === 'tactics'
                    ? 'border-amber-300'
                    : ''
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <MonsterPortrait
                    speciesId={p.instance.speciesId}
                    size={p.instance.size}
                    dimmed={hp <= 0}
                    className="w-7 h-7 sm:w-9 sm:h-9"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="font-black text-[10px] sm:text-xs text-white truncate leading-tight">
                      {p.instance.nickname}
                    </div>
                    <div className="text-[9px] text-amber-300 truncate leading-tight font-bold">
                      {TACTIC_INFO[p.instance.tactic]?.name.slice(0, 5) ?? 'バッチリ'}
                    </div>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-[9px] font-black leading-none mb-0.5">
                    <span className="text-emerald-300">H</span>
                    <span className={hp <= maxHp * 0.25 ? 'text-rose-400' : 'text-white'}>{hp}</span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-900 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        hp <= maxHp * 0.25 ? 'bg-rose-500' : 'bg-emerald-400'
                      }`}
                      style={{ width: `${hpPct}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-[9px] font-black leading-none mb-0.5">
                    <span className="text-fuchsia-300">M</span>
                    <span className="text-slate-200">{mp}</span>
                  </div>
                  <div className="w-full h-1 bg-slate-900 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-fuchsia-400 transition-all duration-300"
                      style={{ width: `${mpPct}%` }}
                    />
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* AI-Only AUTO Battle Control Bar */}
        <div className="dq-window-gold p-1.5 grid grid-cols-12 gap-1.5 items-center">
          <button
            onClick={() => {
              sfx.confirm();
              setAutoPlay((v) => !v);
            }}
            className={`${
              autoPlay ? 'col-span-6' : 'col-span-3'
            } py-2.5 rounded-xl font-black text-xs sm:text-sm border-2 transition ${
              autoPlay
                ? 'bg-gradient-to-r from-emerald-400 to-teal-400 text-slate-950 border-white shadow-[0_0_16px_rgba(52,211,153,0.5)]'
                : 'bg-slate-900 text-slate-200 border-slate-600'
            }`}
          >
            {autoPlay ? '🔁 AUTO進行中 (一時停止)' : '▶ AUTO再開'}
          </button>

          {!autoPlay && (
            <button
              disabled={isAnimating || battleFinished}
              onClick={handleExecuteTurn}
              className="col-span-3 dq-btn-cta py-2.5 rounded-xl font-black text-xs disabled:opacity-45"
            >
              ⏭ 1ターン進める
            </button>
          )}

          <button
            onClick={() => {
              sfx.cursor();
              setActiveDrawer((d) => (d === 'tactics' ? 'none' : 'tactics'));
            }}
            className={`col-span-2 dq-btn py-2.5 text-[11px] font-black ${
              activeDrawer === 'tactics' ? 'border-amber-300 text-amber-300' : 'text-amber-200'
            }`}
          >
            🎯 作戦
          </button>

          <button
            disabled={isAnimating || standbyUnits.length === 0}
            onClick={() => {
              sfx.cursor();
              setActiveDrawer((d) => (d === 'swap' ? 'none' : 'swap'));
            }}
            className="col-span-2 dq-btn py-2.5 text-[11px] font-black text-emerald-200"
          >
            🔄 交代
          </button>

          <button
            disabled={isAnimating || auraUsed}
            onClick={handleUseAura}
            title={leader.auraDesc}
            className="col-span-2 dq-btn py-2.5 text-[11px] font-black text-fuchsia-200"
          >
            ✨ {auraUsed ? '済' : 'オーラ'}
          </button>
        </div>
      </div>
    </div>
  );
};
