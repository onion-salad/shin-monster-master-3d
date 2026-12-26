import { ABILITIES, MASTER_LEADERS } from '../data/skillsAndTraits';
import { SPECIES_MAP } from '../data/speciesAndRecipes';
import {
  AbilityDef,
  BattleAnimStep,
  BattleUnitState,
  ElementType,
  MasterLeaderId,
  MonsterInstance,
  ResistanceTier,
  TraitId,
} from '../types/game';
import { calculateMaxStats, getMonsterTraits, getUnlockedAbilities } from './monsterLogic';

export interface ManualOrder {
  abilityId: string;
  targetUid?: string;
}

export function createBattleUnit(mon: MonsterInstance, side: 'player' | 'enemy', slotIndex: number): BattleUnitState {
  const maxStats = calculateMaxStats(mon);
  const cloned: MonsterInstance = JSON.parse(JSON.stringify(mon));
  cloned.currentHp = Math.min(maxStats.hp, Math.max(1, cloned.currentHp));
  cloned.currentMp = Math.min(maxStats.mp, Math.max(0, cloned.currentMp));
  return {
    instance: cloned,
    side,
    slotIndex,
    maxStats,
    buffs: { atk: 0, def: 0, agi: 0, wis: 0, breathGuard: 0, coveringTeam: false },
    alive: cloned.currentHp > 0,
    enduredThisBattle: false,
  };
}

function makeSnapshots(players: BattleUnitState[], enemies: BattleUnitState[]) {
  return {
    snapshotPlayer: players.map((u) => ({
      uid: u.instance.uid,
      hp: u.instance.currentHp,
      mp: u.instance.currentMp,
      maxHp: u.maxStats.hp,
      maxMp: u.maxStats.mp,
      covering: u.buffs.coveringTeam && u.alive,
    })),
    snapshotEnemy: enemies.map((u) => ({
      uid: u.instance.uid,
      hp: u.instance.currentHp,
      mp: u.instance.currentMp,
      maxHp: u.maxStats.hp,
      maxMp: u.maxStats.mp,
      covering: u.buffs.coveringTeam && u.alive,
    })),
  };
}

function stageMult(stage: number): number {
  if (stage >= 2) return 1.45;
  if (stage === 1) return 1.24;
  if (stage === -1) return 0.78;
  if (stage <= -2) return 0.58;
  return 1.0;
}

function getEffectiveMpCost(ab: AbilityDef, traits: TraitId[]): number {
  if (ab.mpCost === 0) return 0;
  const hasCraft =
    (ab.element === 'fire' && traits.includes('fire_craft')) ||
    (ab.element === 'ice' && traits.includes('ice_craft')) ||
    (ab.element === 'thunder' && traits.includes('thunder_craft')) ||
    (ab.element === 'dark' && traits.includes('dark_craft')) ||
    (ab.element === 'heal' && traits.includes('heal_craft'));
  return hasCraft ? Math.max(1, Math.floor(ab.mpCost * 0.75)) : ab.mpCost;
}

function getResistanceMult(target: BattleUnitState, element: ElementType, attackerTraits: TraitId[]): { mult: number; isWeak: boolean; isBlocked: boolean } {
  if (element === 'heal' || element === 'support') return { mult: 1.0, isWeak: false, isBlocked: false };
  const sp = SPECIES_MAP[target.instance.speciesId];
  let tier: number = (sp.resistances[element] ?? 0) as ResistanceTier;

  const hasBreak =
    (element === 'fire' && attackerTraits.includes('fire_break')) ||
    (element === 'ice' && attackerTraits.includes('ice_break')) ||
    (element === 'thunder' && attackerTraits.includes('thunder_break')) ||
    (element === 'dark' && attackerTraits.includes('dark_break')) ||
    (element === 'explosion' && attackerTraits.includes('explosion_break'));

  if (hasBreak) {
    tier = Math.max(-1, tier - 2);
  }

  if (tier >= 3) return { mult: 0, isWeak: false, isBlocked: true };
  if (tier === 2) return { mult: 0.45, isWeak: false, isBlocked: false };
  if (tier === 1) return { mult: 0.75, isWeak: false, isBlocked: false };
  if (tier <= -1) return { mult: 1.5, isWeak: true, isBlocked: false };
  return { mult: 1.0, isWeak: false, isBlocked: false };
}

function chooseAiAction(
  actor: BattleUnitState,
  allies: BattleUnitState[],
  opponents: BattleUnitState[]
): { ability: AbilityDef; target?: BattleUnitState } {
  const traits = getMonsterTraits(actor.instance);
  const tactic = actor.instance.tactic;
  const aliveAllies = allies.filter((a) => a.alive);
  const deadAllies = allies.filter((a) => !a.alive);
  const aliveEnemies = opponents.filter((e) => e.alive);

  if (tactic === 'save_mp') {
    return { ability: ABILITIES.basic_attack, target: aliveEnemies[0] };
  }

  const unlocked = getUnlockedAbilities(actor.instance).filter((ab) => {
    const pref = actor.instance.abilityPrefs[ab.id] ?? 'normal';
    if (pref === 'off') return false;
    return actor.instance.currentMp >= getEffectiveMpCost(ab, traits);
  });

  if (unlocked.length === 0) {
    return { ability: ABILITIES.basic_attack, target: aliveEnemies[0] };
  }

  const prefBoost = (ab: AbilityDef) => ((actor.instance.abilityPrefs[ab.id] ?? 'normal') === 'high' ? 1.65 : 1.0);

  // 1. Check Revive
  const revives = unlocked.filter((a) => a.category === 'revive');
  if (deadAllies.length > 0 && revives.length > 0 && tactic !== 'all_out') {
    return { ability: revives[0], target: deadAllies[0] };
  }

  // 2. Check Cover (みがわり)
  const covers = unlocked.filter((a) => a.category === 'cover');
  if (
    covers.length > 0 &&
    !actor.buffs.coveringTeam &&
    aliveAllies.length > 1 &&
    (tactic === 'focus_weak' || tactic === 'heal_first' || tactic === 'balanced' || (actor.instance.abilityPrefs.migawari === 'high'))
  ) {
    const anotherCovering = aliveAllies.some((a) => a.buffs.coveringTeam);
    if (!anotherCovering || actor.instance.abilityPrefs.migawari === 'high') {
      return { ability: covers[0], target: actor };
    }
  }

  // 3. Check Healing
  const heals = unlocked.filter((a) => a.category === 'heal');
  const hurtAllies = aliveAllies
    .filter((a) => a.instance.currentHp / a.maxStats.hp < (tactic === 'heal_first' ? 0.78 : 0.55))
    .sort((a, b) => a.instance.currentHp / a.maxStats.hp - b.instance.currentHp / b.maxStats.hp);

  if (heals.length > 0 && hurtAllies.length > 0 && tactic !== 'all_out') {
    const multiHeal = heals.find((h) => h.target === 'all_allies');
    if (hurtAllies.length >= 2 && multiHeal) {
      return { ability: multiHeal };
    }
    const bestSingle = [...heals].sort((a, b) => b.power * prefBoost(b) - a.power * prefBoost(a))[0];
    return { ability: bestSingle, target: hurtAllies[0] };
  }

  // 4. Check Buffs / Debuffs
  if (tactic === 'focus_weak' || (tactic === 'balanced' && Math.random() < 0.28)) {
    const supports = unlocked.filter((a) => a.category === 'buff' || a.category === 'debuff');
    if (supports.length > 0) {
      const chosen = [...supports].sort((a, b) => prefBoost(b) - prefBoost(a))[0];
      if (chosen.id === 'baikiruto') {
        const topAtk = [...aliveAllies].sort((a, b) => b.maxStats.atk - a.maxStats.atk)[0];
        if (topAtk && topAtk.buffs.atk < 2) return { ability: chosen, target: topAtk };
      } else {
        return { ability: chosen, target: aliveEnemies[0] };
      }
    }
  }

  // 5. Offensive selection (score expected damage against enemies including weakness & AoE!)
  const attacks = unlocked.filter((a) => a.category === 'slash' || a.category === 'spell' || a.category === 'breath');
  if (attacks.length === 0) {
    return { ability: ABILITIES.basic_attack, target: aliveEnemies[0] };
  }

  let bestScore = -1;
  let bestChoice: { ability: AbilityDef; target?: BattleUnitState } = {
    ability: ABILITIES.basic_attack,
    target: aliveEnemies[0],
  };

  for (const ab of attacks) {
    const pMult = prefBoost(ab);
    if (ab.target === 'all_enemies') {
      let totalExpected = 0;
      for (const en of aliveEnemies) {
        const { mult } = getResistanceMult(en, ab.element, traits);
        const baseEst = ab.category === 'slash' ? actor.maxStats.atk * ab.power * 0.55 : ab.power * 1.15;
        totalExpected += baseEst * mult;
      }
      const score = totalExpected * pMult * (ab.ignoresTraits ? 1.25 : 1.0);
      if (score > bestScore) {
        bestScore = score;
        bestChoice = { ability: ab };
      }
    } else {
      for (const en of aliveEnemies) {
        const { mult } = getResistanceMult(en, ab.element, traits);
        const baseEst = ab.category === 'slash' ? actor.maxStats.atk * ab.power * 0.6 : ab.power * 1.25;
        const finishBonus = en.instance.currentHp < baseEst * mult ? 1.35 : 1.0;
        const score = baseEst * mult * finishBonus * pMult;
        if (score > bestScore) {
          bestScore = score;
          bestChoice = { ability: ab, target: en };
        }
      }
    }
  }

  return bestChoice;
}

export function executeMasterAura(
  leaderId: MasterLeaderId,
  players: BattleUnitState[],
  enemies: BattleUnitState[]
): BattleAnimStep {
  const leader = MASTER_LEADERS.find((l) => l.id === leaderId) ?? MASTER_LEADERS[0];
  const damages: BattleAnimStep['damages'] = [];
  const revivedUids: string[] = [];

  if (leaderId === 'velvet') {
    for (const p of players) {
      if (!p.alive) continue;
      const healAmt = Math.round(p.maxStats.hp * 0.42);
      p.instance.currentHp = Math.min(p.maxStats.hp, p.instance.currentHp + healAmt);
      p.buffs.atk = Math.max(0, p.buffs.atk);
      p.buffs.def = Math.max(0, p.buffs.def);
      p.buffs.agi = Math.max(0, p.buffs.agi);
      p.buffs.wis = Math.max(0, p.buffs.wis);
      damages.push({ uid: p.instance.uid, amount: healAmt, isHeal: true });
    }
    for (const e of enemies) {
      if (!e.alive) continue;
      e.buffs.atk = Math.min(0, e.buffs.atk);
      e.buffs.def = Math.min(0, e.buffs.def);
      e.buffs.agi = Math.min(0, e.buffs.agi);
      e.buffs.wis = Math.min(0, e.buffs.wis);
      e.buffs.breathGuard = 0;
    }
  } else if (leaderId === 'ark') {
    for (const p of players) {
      if (!p.alive) {
        p.alive = true;
        p.instance.currentHp = Math.round(p.maxStats.hp * 0.5);
        revivedUids.push(p.instance.uid);
        damages.push({ uid: p.instance.uid, amount: p.instance.currentHp, isHeal: true });
      }
      p.buffs.atk = Math.min(2, p.buffs.atk + 1);
      p.buffs.def = Math.min(2, p.buffs.def + 1);
    }
  } else {
    for (const p of players) {
      if (!p.alive) continue;
      p.instance.currentMp = Math.min(p.maxStats.mp, p.instance.currentMp + 90);
      p.buffs.wis = Math.min(2, p.buffs.wis + 1);
      p.buffs.agi = Math.min(2, p.buffs.agi + 1);
    }
  }

  return {
    actorName: leader.name,
    actorSide: 'player',
    abilityName: leader.auraName,
    category: 'aura',
    element: 'light',
    damages,
    revivedUids,
    message: `✨ ${leader.name}が『${leader.auraName}』を発動した！`,
    ...makeSnapshots(players, enemies),
  };
}

export function simulateBattleRound(opts: {
  turnNumber: number;
  players: BattleUnitState[];
  enemies: BattleUnitState[];
  manualOrders: Record<string, ManualOrder>;
}): { steps: BattleAnimStep[]; outcome: 'ongoing' | 'victory' | 'defeat' | 'timeout' } {
  const { turnNumber, players, enemies, manualOrders } = opts;
  const steps: BattleAnimStep[] = [];

  // Reset per-turn cover flags at start of new round
  [...players, ...enemies].forEach((u) => {
    u.buffs.coveringTeam = false;
  });

  // Build action queue (supporting 1~2回行動 and 2回行動!)
  interface ScheduledAction {
    unit: BattleUnitState;
    actionIdx: number;
    speedScore: number;
  }

  const queue: ScheduledAction[] = [];
  for (const unit of [...players, ...enemies]) {
    if (!unit.alive) continue;
    const traits = getMonsterTraits(unit.instance);
    let actions = 1;
    if (traits.includes('act_2')) actions = 2;
    else if (traits.includes('act_1_2') && Math.random() < 0.55) actions = 2;

    for (let a = 0; a < actions; a++) {
      // Check if unit plans to use みがわり (high priority!)
      let priorityBonus = 0;
      const manual = unit.side === 'player' ? manualOrders[unit.instance.uid] : undefined;
      if (manual && ABILITIES[manual.abilityId]?.priority) {
        priorityBonus = (ABILITIES[manual.abilityId].priority ?? 0) * 10000;
      } else if ( a === 0 && getUnlockedAbilities(unit.instance).some((ab) => ab.category === 'cover' && (unit.instance.abilityPrefs[ab.id] ?? 'normal') !== 'off')) {
        if (unit.instance.tactic === 'heal_first' || unit.instance.tactic === 'focus_weak' || unit.instance.abilityPrefs.migawari === 'high') {
          priorityBonus = 95000;
        }
      }

      const effAgi = unit.maxStats.agi * stageMult(unit.buffs.agi);
      const variance = 0.9 + Math.random() * 0.2;
      queue.push({
        unit,
        actionIdx: a,
        speedScore: priorityBonus + effAgi * variance - a * 35,
      });
    }
  }

  queue.sort((a, b) => b.speedScore - a.speedScore);

  const checkEnd = (): 'ongoing' | 'victory' | 'defeat' => {
    const anyEnemy = enemies.some((e) => e.alive);
    const anyPlayer = players.some((p) => p.alive);
    if (!anyEnemy) return 'victory';
    if (!anyPlayer) return 'defeat';
    return 'ongoing';
  };

  for (const item of queue) {
    if (checkEnd() !== 'ongoing') break;
    const actor = item.unit;
    if (!actor.alive) continue;

    const allies = actor.side === 'player' ? players : enemies;
    const foes = actor.side === 'player' ? enemies : players;
    const actorTraits = getMonsterTraits(actor.instance);

    let chosenAbility: AbilityDef = ABILITIES.basic_attack;
    let explicitTarget: BattleUnitState | undefined;

    const manual = actor.side === 'player' && item.actionIdx === 0 ? manualOrders[actor.instance.uid] : undefined;
    if (manual && ABILITIES[manual.abilityId]) {
      const cand = ABILITIES[manual.abilityId];
      if (actor.instance.currentMp >= getEffectiveMpCost(cand, actorTraits)) {
        chosenAbility = cand;
        if (manual.targetUid) {
          explicitTarget = [...allies, ...foes].find((u) => u.instance.uid === manual.targetUid);
        }
      }
    } else {
      const aiPick = chooseAiAction(actor, allies, foes);
      chosenAbility = aiPick.ability;
      explicitTarget = aiPick.target;
    }

    const mpCost = getEffectiveMpCost(chosenAbility, actorTraits);
    actor.instance.currentMp = Math.max(0, actor.instance.currentMp - mpCost);

    // Execute Chosen Ability
    if (chosenAbility.category === 'cover') {
      actor.buffs.coveringTeam = true;
      steps.push({
        actorUid: actor.instance.uid,
        actorName: actor.instance.nickname,
        actorSide: actor.side,
        targetUids: [actor.instance.uid],
        abilityName: chosenAbility.name,
        category: 'cover',
        element: 'support',
        message: `🛡️ ${actor.instance.nickname}は味方をかばう『みがわり』の体勢に入った！`,
        ...makeSnapshots(players, enemies),
      });
    } else if (chosenAbility.category === 'heal') {
      const craftMult = actorTraits.includes('heal_craft') ? 1.25 : 1.0;
      const wisBonus = actor.maxStats.wis * 0.28;
      const rawHeal = Math.round((chosenAbility.power + wisBonus) * craftMult);
      const targets =
        chosenAbility.target === 'all_allies'
          ? allies.filter((a) => a.alive)
          : [explicitTarget && explicitTarget.alive ? explicitTarget : allies.filter((a) => a.alive).sort((a, b) => a.instance.currentHp - b.instance.currentHp)[0]].filter(Boolean);

      const damages: BattleAnimStep['damages'] = [];
      for (const t of targets) {
        t.instance.currentHp = Math.min(t.maxStats.hp, t.instance.currentHp + rawHeal);
        damages.push({ uid: t.instance.uid, amount: rawHeal, isHeal: true });
      }
      steps.push({
        actorUid: actor.instance.uid,
        actorName: actor.instance.nickname,
        actorSide: actor.side,
        targetUids: targets.map((t) => t.instance.uid),
        abilityName: chosenAbility.name,
        category: 'heal',
        element: 'heal',
        damages,
        message: `💚 ${actor.instance.nickname}の${chosenAbility.name}！ 味方のHPが回復した！`,
        ...makeSnapshots(players, enemies),
      });
    } else if (chosenAbility.category === 'revive') {
      const deadTarget = (explicitTarget && !explicitTarget.alive ? explicitTarget : allies.find((a) => !a.alive));
      if (deadTarget) {
        deadTarget.alive = true;
        deadTarget.instance.currentHp = deadTarget.maxStats.hp;
        steps.push({
          actorUid: actor.instance.uid,
          actorName: actor.instance.nickname,
          actorSide: actor.side,
          targetUids: [deadTarget.instance.uid],
          abilityName: chosenAbility.name,
          category: 'revive',
          element: 'heal',
          revivedUids: [deadTarget.instance.uid],
          damages: [{ uid: deadTarget.instance.uid, amount: deadTarget.maxStats.hp, isHeal: true }],
          message: `✨ ${actor.instance.nickname}の${chosenAbility.name}！ ${deadTarget.instance.nickname}が蘇った！`,
          ...makeSnapshots(players, enemies),
        });
      }
    } else if (chosenAbility.category === 'buff' || chosenAbility.category === 'debuff') {
      const isAllyBuff = chosenAbility.target === 'all_allies' || chosenAbility.target === 'single_ally' || chosenAbility.target === 'self';
      const targets = isAllyBuff
        ? chosenAbility.target === 'all_allies'
          ? allies.filter((a) => a.alive)
          : [explicitTarget && explicitTarget.alive ? explicitTarget : allies.find((a) => a.alive)!].filter(Boolean)
        : chosenAbility.target === 'all_enemies'
        ? foes.filter((e) => e.alive)
        : [explicitTarget && explicitTarget.alive ? explicitTarget : foes.find((e) => e.alive)!].filter(Boolean);

      const delta = chosenAbility.buffStages ?? 1;
      for (const t of targets) {
        if (chosenAbility.buffStat === 'breath_guard') {
          t.buffs.breathGuard = Math.min(2, Math.max(0, t.buffs.breathGuard + delta));
        } else if (chosenAbility.buffStat) {
          t.buffs[chosenAbility.buffStat] = Math.min(2, Math.max(-2, t.buffs[chosenAbility.buffStat] + delta));
        }
      }
      steps.push({
        actorUid: actor.instance.uid,
        actorName: actor.instance.nickname,
        actorSide: actor.side,
        targetUids: targets.map((t) => t.instance.uid),
        abilityName: chosenAbility.name,
        category: chosenAbility.category,
        element: 'support',
        message: `🔷 ${actor.instance.nickname}は『${chosenAbility.name}』を唱えた！`,
        ...makeSnapshots(players, enemies),
      });
    } else {
      // Offensive Action (Slash / Spell / Breath)
      const aliveFoes = foes.filter((e) => e.alive);
      if (aliveFoes.length === 0) break;

      let intendedTargets =
        chosenAbility.target === 'all_enemies'
          ? aliveFoes
          : [explicitTarget && explicitTarget.alive ? explicitTarget : aliveFoes[0]];

      // Check みがわり (Selfless Cover) on the defending team!
      const coverUnit = aliveFoes.find((e) => e.buffs.coveringTeam && e.alive);

      const damages: BattleAnimStep['damages'] = [];
      const koUids: string[] = [];
      const postTraitMessages: string[] = [];

      for (const rawTarget of intendedTargets) {
        // Redirect hit to Cover Unit if alive!
        const actualTarget = coverUnit && coverUnit.alive ? coverUnit : rawTarget;
        if (!actualTarget.alive) continue;

        const targetTraits = getMonsterTraits(actualTarget.instance);
        const { mult: resMult, isWeak, isBlocked } = getResistanceMult(actualTarget, chosenAbility.element, actorTraits);

        if (isBlocked) {
          damages.push({ uid: actualTarget.instance.uid, amount: 0, isBlocked: true });
          continue;
        }

        // Base Damage Calculation (DQM-inspired formulas!)
        const critChance = actorTraits.includes('critical_master') ? 0.18 : 0.05;
        const isCrit = Math.random() < critChance;
        let dmg = 1;

        if (chosenAbility.category === 'slash') {
          const effAtk = actor.maxStats.atk * stageMult(actor.buffs.atk);
          const effDef = isCrit ? 0 : actualTarget.maxStats.def * stageMult(actualTarget.buffs.def);
          const core = Math.max(12, effAtk * 0.54 - effDef * 0.25);
          dmg = core * chosenAbility.power * (isCrit ? 1.55 : 1.0);
        } else if (chosenAbility.category === 'spell') {
          const effWis = actor.maxStats.wis * stageMult(actor.buffs.wis);
          const wisScale = 0.75 + effWis / 360;
          dmg = chosenAbility.power * wisScale * (isCrit ? 1.45 : 1.0);
        } else {
          // Breath: ignores DEF, scales with level + power, reduced by Мираклヴェール (fubaha)
          const lvScale = 0.8 + actor.instance.level * 0.016;
          const guardMult = actualTarget.buffs.breathGuard >= 2 ? 0.45 : actualTarget.buffs.breathGuard === 1 ? 0.68 : 1.0;
          dmg = chosenAbility.power * lvScale * guardMult;
        }

        // Elemental Craft bonus (+15%)
        const hasCraft =
          (chosenAbility.element === 'fire' && actorTraits.includes('fire_craft')) ||
          (chosenAbility.element === 'ice' && actorTraits.includes('ice_craft')) ||
          (chosenAbility.element === 'thunder' && actorTraits.includes('thunder_craft')) ||
          (chosenAbility.element === 'dark' && actorTraits.includes('dark_craft'));
        if (hasCraft) dmg *= 1.15;

        // Apply Resistance
        dmg *= resMult;

        // Metal Body Check (ignored by 居合一閃 / 天覇無双斬 or Critical hit!)
        if (targetTraits.includes('metal_body') && !chosenAbility.ignoresTraits && !isCrit) {
          dmg = Math.max(1, dmg * 0.24);
        }

        // Variance
        dmg = Math.max(1, Math.round(dmg * (0.93 + Math.random() * 0.14)));

        // Apply HP loss & Last Stand check!
        let endured = false;
        if (dmg >= actualTarget.instance.currentHp) {
          if (
            targetTraits.includes('last_stand') &&
            !actualTarget.enduredThisBattle &&
            actualTarget.instance.currentHp > 1
          ) {
            dmg = actualTarget.instance.currentHp - 1;
            actualTarget.instance.currentHp = 1;
            actualTarget.enduredThisBattle = true;
            endured = true;
            postTraitMessages.push(`🔥 ${actualTarget.instance.nickname}は『ラストスタンド』でHP1で踏みとどまった！`);
          } else {
            actualTarget.instance.currentHp = 0;
            actualTarget.alive = false;
            actualTarget.buffs.coveringTeam = false;
            if (!koUids.includes(actualTarget.instance.uid)) {
              koUids.push(actualTarget.instance.uid);
            }

            // On-KO Traits: 最後の息吹 (final_breath) & 根に持つタイプ (grudge)
            if (targetTraits.includes('final_breath')) {
              foes.filter((f) => f.alive).forEach((f) => {
                f.buffs.atk = Math.min(2, f.buffs.atk + 1);
                f.buffs.def = Math.min(2, f.buffs.def + 1);
                f.buffs.agi = Math.min(2, f.buffs.agi + 1);
              });
              postTraitMessages.push(`🌟 ${actualTarget.instance.nickname}の『最後の息吹』！ 残った仲間の全能力が上がった！`);
            }
            if (targetTraits.includes('grudge') && actor.alive) {
              actor.buffs.atk = Math.max(-2, actor.buffs.atk - 2);
              actor.buffs.def = Math.max(-2, actor.buffs.def - 2);
              actor.buffs.agi = Math.max(-2, actor.buffs.agi - 2);
              postTraitMessages.push(`💀 ${actualTarget.instance.nickname}の『根に持つタイプ』！ ${actor.instance.nickname}の能力が激減した！`);
            }
          }
        } else {
          actualTarget.instance.currentHp -= dmg;
        }

        // Apply debuff rider (e.g. かぶと割り)
        if (chosenAbility.buffStat === 'def' && chosenAbility.buffStages && actualTarget.alive) {
          actualTarget.buffs.def = Math.max(-2, actualTarget.buffs.def + chosenAbility.buffStages);
        }

        damages.push({
          uid: actualTarget.instance.uid,
          amount: dmg,
          isCrit,
          isWeak,
          endured,
        });
      }

      const coverNote = coverUnit ? `（${coverUnit.instance.nickname}がみがわり！）` : '';
      const totalDmg = damages.reduce((s, d) => s + d.amount, 0);
      steps.push({
        actorUid: actor.instance.uid,
        actorName: actor.instance.nickname,
        actorSide: actor.side,
        targetUids: Array.from(new Set(damages.map((d) => d.uid))),
        abilityName: chosenAbility.name,
        category: chosenAbility.category,
        element: chosenAbility.element,
        damages,
        koUids,
        message: `⚔️ ${actor.instance.nickname}の『${chosenAbility.name}』！ ${coverNote}合計${totalDmg}ダメージ！`,
        ...makeSnapshots(players, enemies),
      });

      for (const msg of postTraitMessages) {
        steps.push({
          category: 'trait',
          message: msg,
          ...makeSnapshots(players, enemies),
        });
      }
    }

    // Auto-MP recovery trait
    if (actor.alive && actorTraits.includes('auto_mp')) {
      const rec = Math.max(4, Math.round(actor.maxStats.mp * 0.08));
      actor.instance.currentMp = Math.min(actor.maxStats.mp, actor.instance.currentMp + rec);
    }
  }

  const endStatus = checkEnd();
  if (endStatus !== 'ongoing') {
    return { steps, outcome: endStatus };
  }
  // DQM4 50-Turn Limit Rule!
  if (turnNumber >= 50) {
    steps.push({
      category: 'system',
      message: '⌛ 50ターンが経過した……！ 規定ターン超過により敗北扱いとなります。',
      ...makeSnapshots(players, enemies),
    });
    return { steps, outcome: 'timeout' };
  }

  return { steps, outcome: 'ongoing' };
}
