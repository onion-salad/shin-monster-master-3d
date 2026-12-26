import React, { useEffect, useMemo, useState } from 'react';
import { ABILITIES, MASTER_LEADERS, TACTIC_INFO } from '../data/skillsAndTraits';
import {
  createBattleUnit,
  executeMasterAura,
  ManualOrder,
  simulateBattleRound,
} from '../systems/battleEngine';
import { getPartySlotUsage, getUnlockedAbilities } from '../systems/monsterLogic';
import { ActiveVfxProp, FloatingPopupProp, SceneUnitProp } from '../three/MonsterScene3D';
import {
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
    `⚔️ 第${battleNumber}戦：${opponent.trainerTitle}「${opponent.trainerName}」があらわれた！`
  );
  const [logs, setLogs] = useState<string[]>([
    `⚔️ 第${battleNumber}戦：${opponent.trainerTitle}「${opponent.trainerName}」が勝負をしかけてきた！`,
  ]);
  const [isAnimating, setIsAnimating] = useState(false);
  const [auraUsed, setAuraUsed] = useState(false);
  const [activeVfx, setActiveVfx] = useState<ActiveVfxProp | null>(null);
  const [manualOrders, setManualOrders] = useState<Record<string, ManualOrder>>({});
  const [activeDrawer, setActiveDrawer] = useState<'none' | 'orders' | 'swap' | 'log'>('none');
  const [selectedOrderUnitUid, setSelectedOrderUnitUid] = useState<string>(
    () => mainParty[0]?.uid ?? ''
  );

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

  // Sync live 3D arena state up to persistent full-screen stage
  useEffect(() => {
    const focusedTarget = manualOrders[selectedOrderUnitUid]?.targetUid;
    onSyncArena({
      playerUnits: scenePlayerUnits,
      enemyUnits: sceneEnemyUnits,
      activeVfx,
      isBossArena: opponent.isBoss,
      selectedTargetUid: focusedTarget,
    });
  }, [scenePlayerUnits, sceneEnemyUnits, activeVfx, opponent.isBoss, manualOrders, selectedOrderUnitUid, onSyncArena]);

  const handleUseAura = () => {
    if (isAnimating || auraUsed) return;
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
    if (isAnimating) return;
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

  const handleExecuteTurn = async () => {
    if (isAnimating) return;
    setIsAnimating(true);
    setActiveDrawer('none');

    const pSim: BattleUnitState[] = JSON.parse(JSON.stringify(players));
    const eSim: BattleUnitState[] = JSON.parse(JSON.stringify(enemies));

    const { steps, outcome } = simulateBattleRound({
      turnNumber: turn,
      players: pSim,
      enemies: eSim,
      manualOrders,
    });

    const baseStepMs = battleSpeed === 3 ? 230 : battleSpeed === 2 ? 390 : 680;

    for (let i = 0; i < steps.length; i++) {
      const st = steps[i];
      setActionBanner(st.message);
      setLogs((prev) => [...prev.slice(-40), st.message]);

      // Two-beat dynamic camera cut on single-target attacks for dramatic Monsters feel!
      if (battleSpeed === 1 && st.actorUid && st.targetUids && st.targetUids.length === 1 && st.actorUid !== st.targetUids[0]) {
        setActiveVfx({
          id: `act_pre_${turn}_${i}_${Date.now()}`,
          actorUid: st.actorUid,
          cameraPhase: 'actor',
        });
        await new Promise((r) => setTimeout(r, 220));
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
        subText: d.isCrit ? '会心の一撃!' : d.endured ? 'ラストスタンド!' : d.isWeak ? '弱点!' : undefined,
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
        cameraPhase: st.targetUids && st.targetUids.length === 1 ? 'target' : 'wide',
        isCrit: anyCrit,
        popups,
      });

      await new Promise((r) => setTimeout(r, baseStepMs));
    }

    setPlayers(pSim);
    setEnemies(eSim);
    setManualOrders({});

    if (outcome === 'victory') {
      sfx.victory();
      setActionBanner('🎉 勝負に勝利した！！');
      await new Promise((r) => setTimeout(r, 650));
      onBattleEnd({
        won: true,
        reason: 'victory',
        survivingMain: pSim.map((u) => u.instance),
        survivingStandby: standbyUnits.map((u) => u.instance),
      });
      return;
    }

    if (outcome === 'defeat' || outcome === 'timeout') {
      sfx.defeat();
      setActionBanner(outcome === 'timeout' ? '⌛ 50ターン経過…判定敗北' : '💀 味方が全滅してしまった…');
      await new Promise((r) => setTimeout(r, 750));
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

  const orderTargetPlayer =
    players.find((p) => p.instance.uid === selectedOrderUnitUid && p.alive) ??
    players.find((p) => p.alive) ??
    null;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between safe-top-hud safe-bottom">
      {/* Top Arena Tactical Ticker (sits right beneath global top HUD bar) */}
      <div className="px-2.5 sm:px-4 flex flex-col items-center gap-1.5">
        {/* Match & Turn Pill Row */}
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

        {/* Dramatic Live Action Banner */}
        <div className="dq-window-gold px-4 py-1.5 max-w-xl w-full text-center text-xs sm:text-sm font-black text-white truncate shadow-xl">
          {actionBanner}
        </div>
      </div>

      {/* Bottom Compact Battle HUD + Command Dock */}
      <div className="pointer-events-auto px-2 sm:px-4 pb-1.5 max-w-4xl w-full mx-auto flex flex-col gap-1.5">
        {/* Pop-up Tactical Sheet (Orders / Standby Swap / Battle Log) */}
        {activeDrawer === 'orders' && orderTargetPlayer && (
          <div className="dq-window-gold p-2.5 flex flex-col gap-2 text-xs max-h-56 overflow-y-auto">
            <div className="flex items-center justify-between gap-2">
              <div className="flex gap-1 overflow-x-auto">
                {players
                  .filter((p) => p.alive)
                  .map((p) => {
                    const active = orderTargetPlayer.instance.uid === p.instance.uid;
                    return (
                      <button
                        key={p.instance.uid}
                        onClick={() => {
                          sfx.cursor();
                          setSelectedOrderUnitUid(p.instance.uid);
                        }}
                        className={`px-2 py-1 rounded-lg border font-black text-[11px] shrink-0 ${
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
              <button
                onClick={() => setActiveDrawer('none')}
                className="dq-btn px-2.5 py-1 text-[10px] font-black shrink-0"
              >
                ✕ 閉じる
              </button>
            </div>

            {/* AI Tactic Selector for active monster */}
            <div className="flex items-center justify-between gap-2 bg-slate-950/70 px-2.5 py-1.5 rounded-lg border border-slate-800">
              <span className="text-[11px] text-amber-300 font-bold shrink-0">作戦AI：</span>
              <select
                value={orderTargetPlayer.instance.tactic}
                onChange={(e) =>
                  handleChangeTacticInBattle(
                    orderTargetPlayer.instance.uid,
                    e.target.value as TacticId
                  )
                }
                className="bg-slate-900 border border-slate-700 rounded px-2 py-0.5 text-[11px] font-bold text-white flex-1"
              >
                {(Object.keys(TACTIC_INFO) as TacticId[]).map((t) => (
                  <option key={t} value={t}>
                    {TACTIC_INFO[t].name}（{TACTIC_INFO[t].desc}）
                  </option>
                ))}
              </select>
            </div>

            {/* Direct 1-Turn Skill Command Chips */}
            <div className="flex flex-wrap gap-1">
              <button
                onClick={() => {
                  const copy = { ...manualOrders };
                  delete copy[orderTargetPlayer.instance.uid];
                  setManualOrders(copy);
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] border font-black ${
                  !manualOrders[orderTargetPlayer.instance.uid]
                    ? 'bg-amber-400 text-slate-950 border-white'
                    : 'bg-slate-900 text-slate-300 border-slate-700'
                }`}
              >
                AIおまかせ
              </button>
              {[ABILITIES.basic_attack, ...getUnlockedAbilities(orderTargetPlayer.instance)].map(
                (ab) => {
                  const curOrder = manualOrders[orderTargetPlayer.instance.uid];
                  const active = curOrder?.abilityId === ab.id;
                  const enoughMp = orderTargetPlayer.instance.currentMp >= ab.mpCost;
                  return (
                    <button
                      key={ab.id}
                      disabled={!enoughMp}
                      onClick={() => {
                        sfx.cursor();
                        setManualOrders((prev) => ({
                          ...prev,
                          [orderTargetPlayer.instance.uid]: { abilityId: ab.id },
                        }));
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] border font-bold ${
                        active
                          ? 'bg-sky-400 text-slate-950 border-white font-black'
                          : 'bg-slate-900 text-slate-200 border-slate-700 disabled:opacity-35'
                      }`}
                    >
                      {ab.name}({ab.mpCost})
                    </button>
                  );
                }
              )}
            </div>

            {/* Target Picker if Single Target skill chosen */}
            {(() => {
              const cur = manualOrders[orderTargetPlayer.instance.uid];
              const chosenAb = cur ? ABILITIES[cur.abilityId] : null;
              if (
                !chosenAb ||
                (chosenAb.target !== 'single_enemy' && chosenAb.target !== 'single_ally')
              )
                return null;
              const candidates =
                chosenAb.target === 'single_enemy'
                  ? enemies.filter((e) => e.alive)
                  : chosenAb.category === 'revive'
                  ? players.filter((a) => !a.alive)
                  : players.filter((a) => a.alive);
              return (
                <div className="flex flex-wrap items-center gap-1 text-[11px]">
                  <span className="text-slate-400 font-bold">対象：</span>
                  {candidates.map((t) => (
                    <button
                      key={t.instance.uid}
                      onClick={() =>
                        setManualOrders((prev) => ({
                          ...prev,
                          [orderTargetPlayer.instance.uid]: {
                            abilityId: chosenAb.id,
                            targetUid: t.instance.uid,
                          },
                        }))
                      }
                      className={`px-2 py-0.5 rounded border font-bold ${
                        cur?.targetUid === t.instance.uid
                          ? 'bg-amber-400 text-slate-950 border-white'
                          : 'bg-slate-800 text-slate-300 border-slate-600'
                      }`}
                    >
                      {t.instance.nickname}
                    </button>
                  ))}
                </div>
              );
            })()}
          </div>
        )}

        {activeDrawer === 'swap' && (
          <div className="dq-window-gold p-2.5 flex flex-col gap-2 text-xs max-h-52 overflow-y-auto">
            <div className="flex items-center justify-between">
              <span className="font-black text-emerald-300">🔄 スタンバイ入れ替え</span>
              <button onClick={() => setActiveDrawer('none')} className="dq-btn px-2 py-0.5 text-[10px]">
                ✕ 閉じる
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {standbyUnits.map((st, sIdx) => (
                <div key={st.instance.uid} className="bg-slate-900/90 p-2 rounded-xl border border-slate-700 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <MonsterPortrait speciesId={st.instance.speciesId} size={st.instance.size} className="w-9 h-9" />
                    <div className="min-w-0">
                      <div className="font-black text-white text-[11px] truncate">{st.instance.nickname}</div>
                      <div className="text-[10px] text-emerald-300">HP {st.instance.currentHp}</div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1 justify-end">
                    {players.map((pl, pIdx) => (
                      <button
                        key={pl.instance.uid}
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

        {/* 4-Column Compact DQM Party Status Strip */}
        <div className="grid grid-cols-4 gap-1.5">
          {players.map((p) => {
            const snap = dispPlayer.find((s) => s.uid === p.instance.uid);
            const hp = snap ? snap.hp : p.instance.currentHp;
            const mp = snap ? snap.mp : p.instance.currentMp;
            const maxHp = snap ? snap.maxHp : p.maxStats.hp;
            const maxMp = snap ? snap.maxMp : p.maxStats.mp;
            const hpPct = Math.max(0, Math.min(100, Math.round((hp / Math.max(1, maxHp)) * 100)));
            const mpPct = Math.max(0, Math.min(100, Math.round((mp / Math.max(1, maxMp)) * 100)));
            const order = manualOrders[p.instance.uid];

            return (
              <button
                key={p.instance.uid}
                onClick={() => {
                  if (isAnimating || hp <= 0) return;
                  sfx.cursor();
                  setSelectedOrderUnitUid(p.instance.uid);
                  setActiveDrawer('orders');
                }}
                className={`dq-window p-1.5 text-left flex flex-col gap-1 transition ${
                  hp <= 0
                    ? 'opacity-45 border-rose-900'
                    : snap?.covering
                    ? 'border-sky-300'
                    : order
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
                    <div className="text-[9px] text-sky-300 truncate leading-tight">
                      {order ? `⚡${ABILITIES[order.abilityId]?.name}` : TACTIC_INFO[p.instance.tactic].name.slice(0, 5)}
                    </div>
                  </div>
                </div>

                {/* HP Bar */}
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

                {/* MP Bar */}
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

        {/* Classic DQM Tactical Command Bar */}
        <div className="dq-window-gold p-1.5 grid grid-cols-12 gap-1.5 items-center">
          <button
            disabled={isAnimating}
            onClick={handleExecuteTurn}
            className="col-span-5 sm:col-span-6 dq-btn-cta py-2.5 rounded-xl font-black text-xs sm:text-sm disabled:opacity-45"
          >
            ⚔️ たたかう
          </button>

          <button
            disabled={isAnimating}
            onClick={() => {
              sfx.cursor();
              setActiveDrawer((d) => (d === 'orders' ? 'none' : 'orders'));
            }}
            className={`col-span-3 sm:col-span-2 dq-btn py-2.5 text-[11px] font-black ${
              activeDrawer === 'orders' ? 'border-amber-300 text-amber-300' : 'text-sky-200'
            }`}
          >
            🎯 作戦・技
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
