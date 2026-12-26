import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ABILITIES, FAMILY_INFO, MASTER_LEADERS, RANK_COLORS, TACTIC_INFO } from '../data/skillsAndTraits';
import { SPECIES_MAP } from '../data/speciesAndRecipes';
import {
  createBattleUnit,
  executeMasterAura,
  ManualOrder,
  simulateBattleRound,
} from '../systems/battleEngine';
import { getPartySlotUsage, getUnlockedAbilities } from '../systems/monsterLogic';
import { ActiveVfxProp, MonsterScene3D, SceneUnitProp } from '../three/MonsterScene3D';
import {
  BattleUnitState,
  MasterLeaderId,
  MonsterInstance,
  OpponentTrainer,
  TacticId,
} from '../types/game';
import { sfx } from '../utils/sound';

interface BattleScreenProps {
  battleNumber: number;
  leaderId: MasterLeaderId;
  mainParty: MonsterInstance[];
  standbyParty: MonsterInstance[];
  opponent: OpponentTrainer;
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

  // Visual snapshots updated step-by-step during turn playback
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

  const [logs, setLogs] = useState<string[]>([
    `⚔️ 第${battleNumber}戦：${opponent.trainerTitle}「${opponent.trainerName}」が勝負をしかけてきた！`,
  ]);
  const [isAnimating, setIsAnimating] = useState(false);
  const [speedFast, setSpeedFast] = useState(false);
  const [auraUsed, setAuraUsed] = useState(false);
  const [activeVfx, setActiveVfx] = useState<ActiveVfxProp | null>(null);
  const [manualOrders, setManualOrders] = useState<Record<string, ManualOrder>>({});
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [showSwapModal, setShowSwapModal] = useState(false);
  const [confirmRetire, setConfirmRetire] = useState(false);

  const logEndRef = useRef<HTMLDivElement | null>(null);
  const leader = MASTER_LEADERS.find((l) => l.id === leaderId) ?? MASTER_LEADERS[0];

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  const scenePlayerUnits: SceneUnitProp[] = useMemo(
    () =>
      players.map((p) => {
        const snap = dispPlayer.find((s) => s.uid === p.instance.uid);
        const hp = snap ? snap.hp : p.instance.currentHp;
        return {
          uid: p.instance.uid,
          speciesId: p.instance.speciesId,
          size: p.instance.size,
          alive: hp > 0,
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
        return {
          uid: e.instance.uid,
          speciesId: e.instance.speciesId,
          size: e.instance.size,
          alive: hp > 0,
          covering: snap?.covering ?? false,
        };
      }),
    [enemies, dispEnemy]
  );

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
    setActiveVfx({
      id: `aura_${Date.now()}`,
      targetUids: pClone.map((p) => p.instance.uid),
      element: 'light',
      category: 'aura',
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

    // Validate 4-slot rule on both main & standby
    const mainSlots = getPartySlotUsage(nextMain.map((u) => u.instance));
    const stSlots = getPartySlotUsage(nextStandby.map((u) => u.instance));
    if (mainSlots > 4 || stSlots > 4) {
      sfx.cancel();
      setLogs((prev) => [...prev, '⚠️ サイズ枠上限（4枠）を超えるため入れ替えできません！']);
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
    setLogs((prev) => [
      ...prev,
      `🔄 スタンバイ入れ替え：${outUnit.instance.nickname} ⇔ ${inUnit.instance.nickname}！`,
    ]);
    setShowSwapModal(false);
  };

  const handleChangeTacticInBattle = (uid: string, tactic: TacticId) => {
    setPlayers((prev) =>
      prev.map((p) =>
        p.instance.uid === uid ? { ...p, instance: { ...p.instance, tactic } } : p
      )
    );
  };

  const handleExecuteTurn = async () => {
    if (isAnimating) return;
    setIsAnimating(true);
    setShowOrderModal(false);

    const pSim: BattleUnitState[] = JSON.parse(JSON.stringify(players));
    const eSim: BattleUnitState[] = JSON.parse(JSON.stringify(enemies));

    const { steps, outcome } = simulateBattleRound({
      turnNumber: turn,
      players: pSim,
      enemies: eSim,
      manualOrders,
    });

    const stepDelay = speedFast ? 240 : 620;

    for (let i = 0; i < steps.length; i++) {
      const st = steps[i];
      setDispPlayer(st.snapshotPlayer);
      setDispEnemy(st.snapshotEnemy);
      setLogs((prev) => [...prev.slice(-45), st.message]);

      if (st.category === 'heal' || st.category === 'revive') sfx.heal();
      else if (st.category === 'spell' || st.category === 'breath' || st.category === 'buff') sfx.spell();
      else if (st.category === 'slash') {
        const anyCrit = st.damages?.some((d) => d.isCrit);
        sfx.hit(Boolean(anyCrit));
      }

      setActiveVfx({
        id: `step_${turn}_${i}_${Date.now()}`,
        actorUid: st.actorUid,
        targetUids: st.targetUids,
        element: st.element,
        category: st.category,
      });

      await new Promise((r) => setTimeout(r, stepDelay));
    }

    setPlayers(pSim);
    setEnemies(eSim);
    setManualOrders({});

    if (outcome === 'victory') {
      sfx.victory();
      await new Promise((r) => setTimeout(r, 700));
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
      await new Promise((r) => setTimeout(r, 800));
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

  return (
    <div className="flex flex-col gap-3">
      {/* Top Arena Status Bar */}
      <div className="dq-window-gold px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <span className="px-3 py-1 rounded-lg bg-amber-400 text-slate-950 font-black text-sm">
            第 {battleNumber} / 50 戦 {opponent.isBoss && '【BOSS】'}
          </span>
          <div>
            <div className="text-xs text-amber-300 font-bold">{opponent.trainerTitle}</div>
            <div className="text-sm font-black text-white">VS {opponent.trainerName}</div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <div
            className={`px-3 py-1 rounded-lg border font-black text-xs ${
              turn >= 42
                ? 'bg-rose-950 border-rose-400 text-rose-300 animate-pulse'
                : 'bg-slate-900 border-slate-600 text-sky-300'
            }`}
          >
            TURN {turn} / 50（50ターン超過で敗北）
          </div>
          <button
            onClick={() => setSpeedFast((v) => !v)}
            className={`px-3 py-1 rounded-lg border text-xs font-black transition ${
              speedFast
                ? 'bg-amber-400 text-slate-950 border-white'
                : 'bg-slate-900 text-slate-200 border-slate-600'
            }`}
          >
            ⏩ {speedFast ? '倍速ON' : '通常速度'}
          </button>
        </div>
      </div>

      {/* 3D Colosseum Viewport + Enemy HUD Overlay */}
      <div className="relative h-80 sm:h-96 rounded-2xl overflow-hidden border-2 border-slate-600 shadow-2xl bg-slate-950">
        <MonsterScene3D
          mode="arena"
          playerUnits={scenePlayerUnits}
          enemyUnits={sceneEnemyUnits}
          activeVfx={activeVfx}
          isBossArena={opponent.isBoss}
        />

        {/* Top-Right Enemy Party Status Cards */}
        <div className="absolute top-2.5 right-2.5 flex flex-wrap justify-end gap-2 max-w-[92%]">
          {enemies.map((en) => {
            const sp = SPECIES_MAP[en.instance.speciesId];
            const snap = dispEnemy.find((s) => s.uid === en.instance.uid);
            const hp = snap ? snap.hp : en.instance.currentHp;
            const maxHp = snap ? snap.maxHp : en.maxStats.hp;
            const pct = Math.max(0, Math.min(100, Math.round((hp / Math.max(1, maxHp)) * 100)));
            return (
              <div
                key={en.instance.uid}
                className={`px-2.5 py-1.5 rounded-xl border backdrop-blur-md text-xs min-w-36 transition ${
                  hp <= 0
                    ? 'bg-slate-950/60 border-slate-800 opacity-45'
                    : 'bg-slate-950/85 border-rose-400/70'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="font-black text-white truncate">
                    {FAMILY_INFO[sp.family].icon} {en.instance.nickname}
                  </span>
                  <span className={`px-1 text-[10px] rounded border ${RANK_COLORS[sp.rank]}`}>
                    {sp.rank}
                  </span>
                </div>
                <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden mt-1">
                  <div
                    className="h-full bg-rose-500 transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="flex justify-between text-[10px] text-slate-300 mt-0.5">
                  <span>{en.instance.size}サイズ</span>
                  <span>{hp <= 0 ? '撃破！' : `HP ${pct}%`}</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Covering Indicator Banner */}
        {dispPlayer.some((p) => p.covering) && (
          <div className="absolute bottom-2.5 left-2.5 px-3 py-1 rounded-lg bg-sky-900/90 border border-sky-300 text-xs font-black text-sky-200">
            🛡️ みがわり発動中！
          </div>
        )}
      </div>

      {/* Player Party Classic DQM Status Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {players.map((p) => {
          const sp = SPECIES_MAP[p.instance.speciesId];
          const snap = dispPlayer.find((s) => s.uid === p.instance.uid);
          const hp = snap ? snap.hp : p.instance.currentHp;
          const mp = snap ? snap.mp : p.instance.currentMp;
          const maxHp = snap ? snap.maxHp : p.maxStats.hp;
          const maxMp = snap ? snap.maxMp : p.maxStats.mp;
          const hpPct = Math.max(0, Math.min(100, Math.round((hp / Math.max(1, maxHp)) * 100)));
          const mpPct = Math.max(0, Math.min(100, Math.round((mp / Math.max(1, maxMp)) * 100)));
          const order = manualOrders[p.instance.uid];

          return (
            <div
              key={p.instance.uid}
              className={`dq-window p-2.5 flex flex-col gap-1.5 ${
                hp <= 0 ? 'opacity-50 border-rose-800' : snap?.covering ? 'border-sky-300' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <div className="font-black text-xs sm:text-sm text-white truncate">
                  {FAMILY_INFO[sp.family].icon} {p.instance.nickname}
                </div>
                <span className="text-[11px] text-amber-300 font-bold shrink-0">
                  Lv.{p.instance.level} ({p.instance.size})
                </span>
              </div>

              {/* HP Bar */}
              <div>
                <div className="flex justify-between text-[11px] font-bold">
                  <span className="text-emerald-300">HP</span>
                  <span className={hp <= maxHp * 0.25 ? 'text-rose-400' : 'text-white'}>
                    {hp} / {maxHp}
                  </span>
                </div>
                <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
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
                <div className="flex justify-between text-[11px] font-bold">
                  <span className="text-fuchsia-300">MP</span>
                  <span className="text-white">
                    {mp} / {maxMp}
                  </span>
                </div>
                <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-fuchsia-400 transition-all duration-300"
                    style={{ width: `${mpPct}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between text-[10px] pt-0.5">
                <span className="text-sky-300 font-bold">
                  {order
                    ? `指示：${ABILITIES[order.abilityId]?.name}`
                    : TACTIC_INFO[p.instance.tactic].name}
                </span>
                {p.buffs.atk !== 0 && (
                  <span className="px-1 rounded bg-rose-900 text-rose-200">
                    攻{p.buffs.atk > 0 ? `+${p.buffs.atk}` : p.buffs.atk}
                  </span>
                )}
                {p.buffs.def !== 0 && (
                  <span className="px-1 rounded bg-sky-900 text-sky-200">
                    守{p.buffs.def > 0 ? `+${p.buffs.def}` : p.buffs.def}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Command Bar + Live Battle Log */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* Command Window */}
        <div className="lg:col-span-5 dq-window-gold p-3 flex flex-col justify-between gap-2.5">
          <div className="grid grid-cols-2 gap-2">
            <button
              disabled={isAnimating}
              onClick={handleExecuteTurn}
              className="col-span-2 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 font-black text-base shadow-lg hover:brightness-110 transition disabled:opacity-45"
            >
              ⚔️ たたかう（ターン開始）
            </button>

            <button
              disabled={isAnimating}
              onClick={() => {
                sfx.cursor();
                setShowOrderModal((v) => !v);
                setShowSwapModal(false);
              }}
              className="dq-btn py-2 px-3 text-xs font-black text-sky-200"
            >
              🎯 めいれい・作戦変更
            </button>

            <button
              disabled={isAnimating || standbyUnits.length === 0}
              onClick={() => {
                sfx.cursor();
                setShowSwapModal((v) => !v);
                setShowOrderModal(false);
              }}
              className="dq-btn py-2 px-3 text-xs font-black text-emerald-200"
            >
              🔄 いれかえ（控え{standbyUnits.length}体）
            </button>

            <button
              disabled={isAnimating || auraUsed}
              onClick={handleUseAura}
              title={leader.auraDesc}
              className="dq-btn py-2 px-3 text-xs font-black text-fuchsia-200"
            >
              ✨ {auraUsed ? 'オーラ使用済' : leader.auraName}
            </button>

            <button
              disabled={isAnimating}
              onClick={() => setConfirmRetire(true)}
              className="dq-btn py-2 px-3 text-xs font-bold text-rose-300"
            >
              🏳️ 降参（リタイア）
            </button>
          </div>
          <div className="text-[11px] text-slate-300">
            マスターオーラ（{leader.name}）：{leader.auraDesc}
          </div>
        </div>

        {/* Battle Log Window */}
        <div className="lg:col-span-7 dq-window p-3 h-40 overflow-y-auto text-xs space-y-1.5 font-medium">
          {logs.map((line, i) => (
            <div key={i} className="leading-relaxed border-b border-slate-800/60 pb-1">
              {line}
            </div>
          ))}
          <div ref={logEndRef} />
        </div>
      </div>

      {/* Direct Manual Order & Tactic Drawer */}
      {showOrderModal && (
        <div className="dq-window-gold p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="font-black text-sm text-amber-300">
              🎯 各モンスターへの直接命令（1ターン有効）＆作戦切替
            </span>
            <button onClick={() => setShowOrderModal(false)} className="dq-btn px-3 py-1 text-xs">
              閉じる
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {players.map((p) => {
              if (!p.alive) return null;
              const unlocked = [ABILITIES.basic_attack, ...getUnlockedAbilities(p.instance)];
              const currentOrder = manualOrders[p.instance.uid];
              const chosenAb = currentOrder ? ABILITIES[currentOrder.abilityId] : null;

              return (
                <div key={p.instance.uid} className="bg-slate-900/90 p-3 rounded-xl border border-slate-700 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="font-black text-xs text-white">{p.instance.nickname}</span>
                    <select
                      value={p.instance.tactic}
                      onChange={(e) => handleChangeTacticInBattle(p.instance.uid, e.target.value as TacticId)}
                      className="bg-slate-950 border border-slate-600 rounded px-2 py-0.5 text-[11px] text-amber-300 font-bold"
                    >
                      {(Object.keys(TACTIC_INFO) as TacticId[]).map((t) => (
                        <option key={t} value={t}>
                          AI: {TACTIC_INFO[t].name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <button
                      onClick={() => {
                        const copy = { ...manualOrders };
                        delete copy[p.instance.uid];
                        setManualOrders(copy);
                      }}
                      className={`px-2 py-1 rounded text-[11px] border ${
                        !currentOrder
                          ? 'bg-amber-400 text-slate-950 font-black border-white'
                          : 'bg-slate-950 text-slate-300 border-slate-700'
                      }`}
                    >
                      AIにおまかせ
                    </button>
                    {unlocked.map((ab) => {
                      const active = currentOrder?.abilityId === ab.id;
                      const enoughMp = p.instance.currentMp >= ab.mpCost;
                      return (
                        <button
                          key={ab.id}
                          disabled={!enoughMp}
                          onClick={() => {
                            sfx.cursor();
                            setManualOrders((prev) => ({
                              ...prev,
                              [p.instance.uid]: { abilityId: ab.id },
                            }));
                          }}
                          className={`px-2 py-1 rounded text-[11px] border ${
                            active
                              ? 'bg-sky-500 text-slate-950 font-black border-white'
                              : 'bg-slate-950 text-slate-200 border-slate-700 disabled:opacity-35'
                          }`}
                        >
                          {ab.name} ({ab.mpCost})
                        </button>
                      );
                    })}
                  </div>

                  {/* Single target selector if needed */}
                  {chosenAb && (chosenAb.target === 'single_enemy' || chosenAb.target === 'single_ally') && (
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] pt-1">
                      <span className="text-slate-400">対象：</span>
                      {(chosenAb.target === 'single_enemy'
                        ? enemies.filter((e) => e.alive)
                        : chosenAb.category === 'revive'
                        ? players.filter((a) => !a.alive)
                        : players.filter((a) => a.alive)
                      ).map((t) => (
                        <button
                          key={t.instance.uid}
                          onClick={() =>
                            setManualOrders((prev) => ({
                              ...prev,
                              [p.instance.uid]: {
                                abilityId: chosenAb.id,
                                targetUid: t.instance.uid,
                              },
                            }))
                          }
                          className={`px-2 py-0.5 rounded border ${
                            currentOrder?.targetUid === t.instance.uid
                              ? 'bg-amber-400 text-slate-950 font-bold border-white'
                              : 'bg-slate-800 text-slate-300 border-slate-600'
                          }`}
                        >
                          {t.instance.nickname}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Standby Swap Drawer */}
      {showSwapModal && (
        <div className="dq-window-gold p-4 flex flex-col gap-2.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-black text-emerald-300">
              🔄 メインとスタンバイの入れ替え（クリックで即時交代）
            </span>
            <button onClick={() => setShowSwapModal(false)} className="dq-btn px-2.5 py-1">
              閉じる
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {standbyUnits.map((st, sIdx) => (
              <div key={st.instance.uid} className="bg-slate-900 p-2.5 rounded-lg border border-slate-700 flex flex-col gap-1.5">
                <div className="font-black text-white">
                  控え：{st.instance.nickname} (Lv.{st.instance.level} / {st.instance.size}枠 / HP {st.instance.currentHp})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {players.map((pl, pIdx) => (
                    <button
                      key={pl.instance.uid}
                      onClick={() => handleSwapStandby(pIdx, sIdx)}
                      className="dq-btn px-2 py-1 text-[11px] text-amber-200 font-bold"
                    >
                      ⇔ {pl.instance.nickname} と交代
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Retire Confirmation */}
      {confirmRetire && (
        <div className="dq-window-gold p-4 flex flex-wrap items-center justify-between gap-3 border-rose-400">
          <div className="text-xs text-rose-200">
            ⚠️ <strong>リタイアすると敗北扱い</strong>となり、1戦目からやり直しになります（現在までの連勝報酬は獲得できます）。本当に降参しますか？
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setConfirmRetire(false)}
              className="dq-btn px-3 py-1.5 text-xs font-bold"
            >
              戦いを続ける
            </button>
            <button
              onClick={() =>
                onBattleEnd({
                  won: false,
                  reason: 'retire',
                  survivingMain: players.map((p) => p.instance),
                  survivingStandby: standbyUnits.map((s) => s.instance),
                })
              }
              className="px-3.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-black"
            >
              降参する
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
