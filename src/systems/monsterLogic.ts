import {
  ABILITIES,
  FAMILY_INFO,
  PERSONALITIES,
  RANK_ORDER,
  SKILL_TREES,
  SP_SKILL_COMBOS,
} from '../data/skillsAndTraits';
import {
  FOUR_GRANDPARENT_RECIPES,
  SPECIAL_RECIPES,
  SPECIES_LIST,
  SPECIES_MAP,
} from '../data/speciesAndRecipes';
import {
  AbilityDef,
  AllocatedSkillTree,
  Family,
  MonsterInstance,
  MonsterSpecies,
  OpponentTrainer,
  PersonalityId,
  Rank,
  ShopItem,
  Size,
  Stats,
  TacticId,
  TraitId,
} from '../types/game';

let uidCounter = 1;
export function nextUid(prefix = 'mon'): string {
  uidCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${uidCounter}_${Math.random().toString(36).slice(2, 6)}`;
}

export function getSlotCost(size: Size): number {
  return size === 'L' ? 2 : 1;
}

export function getPartySlotUsage(party: MonsterInstance[]): number {
  return party.reduce((sum, m) => sum + getSlotCost(m.size), 0);
}

const FAMILY_STAT_BIAS: Record<Family, Partial<Stats>> = {
  slime: { agi: 35, mp: 30 },
  dragon: { hp: 40, atk: 35 },
  nature: { mp: 35, wis: 35 },
  beast: { atk: 45, agi: 40 },
  material: { def: 55, hp: 35 },
  demon: { wis: 45, mp: 40 },
  undead: { hp: 40, def: 35 },
  divine: { hp: 40, mp: 40, atk: 35, def: 35, agi: 35, wis: 35 },
};

export function getLineageCapBonus(mon: MonsterInstance): { bonus: Stats; isFourUniqueGrandparents: boolean } {
  const bonus: Stats = { hp: 0, mp: 0, atk: 0, def: 0, agi: 0, wis: 0 };
  if (mon.parentFamilies) {
    for (const f of mon.parentFamilies) {
      const bias = FAMILY_STAT_BIAS[f];
      (Object.keys(bias) as (keyof Stats)[]).forEach((k) => {
        bonus[k] += Math.round((bias[k] ?? 0) * 0.6);
      });
    }
  }
  let isFourUnique = false;
  if (mon.grandparentFamilies) {
    const uniqueSet = new Set(mon.grandparentFamilies);
    isFourUnique = uniqueSet.size === 4;
    for (const f of mon.grandparentFamilies) {
      const bias = FAMILY_STAT_BIAS[f];
      (Object.keys(bias) as (keyof Stats)[]).forEach((k) => {
        bonus[k] += Math.round((bias[k] ?? 0) * 0.4);
      });
    }
    if (isFourUnique) {
      // DQM4 4-Unique-Grandparent Lineage Bonus!
      bonus.hp += 120;
      bonus.mp += 100;
      bonus.atk += 100;
      bonus.def += 100;
      bonus.agi += 100;
      bonus.wis += 100;
    }
  }
  return { bonus, isFourUniqueGrandparents: isFourUnique };
}

export function getPassiveSkillBonuses(mon: MonsterInstance): Stats {
  const bonus: Stats = { hp: 0, mp: 0, atk: 0, def: 0, agi: 0, wis: 0 };
  for (const st of mon.skillTrees) {
    const def = SKILL_TREES[st.treeId];
    if (!def) continue;
    for (const node of def.nodes) {
      if (st.points >= node.pointsRequired && node.passiveBonus) {
        (Object.keys(node.passiveBonus) as (keyof Stats)[]).forEach((k) => {
          bonus[k] += node.passiveBonus?.[k] ?? 0;
        });
      }
    }
  }
  return bonus;
}

export function calculateStatCaps(mon: MonsterInstance): Stats {
  const sp = SPECIES_MAP[mon.speciesId];
  const p = PERSONALITIES[mon.personality];
  const { bonus: lineage } = getLineageCapBonus(mon);
  const plusBonus = Math.min(250, mon.plusValue * 3);

  const rawCaps: Stats = {
    hp: Math.max(150, sp.statCaps.hp + (p.capMods.hp ?? 0) + lineage.hp + plusBonus),
    mp: Math.max(80, sp.statCaps.mp + (p.capMods.mp ?? 0) + lineage.mp + plusBonus),
    atk: Math.max(100, sp.statCaps.atk + (p.capMods.atk ?? 0) + lineage.atk + plusBonus),
    def: Math.max(100, sp.statCaps.def + (p.capMods.def ?? 0) + lineage.def + plusBonus),
    agi: Math.max(100, sp.statCaps.agi + (p.capMods.agi ?? 0) + lineage.agi + plusBonus),
    wis: Math.max(100, sp.statCaps.wis + (p.capMods.wis ?? 0) + lineage.wis + plusBonus),
  };

  if (mon.size === 'L') {
    rawCaps.hp = Math.round(rawCaps.hp * 1.45);
    rawCaps.mp = Math.round(rawCaps.mp * 1.45);
    rawCaps.atk = Math.round(rawCaps.atk * 1.08);
    rawCaps.def = Math.round(rawCaps.def * 1.08);
  }
  return rawCaps;
}

export function calculateMaxStats(mon: MonsterInstance): Stats {
  const sp = SPECIES_MAP[mon.speciesId];
  const p = PERSONALITIES[mon.personality];
  const caps = calculateStatCaps(mon);
  const passives = getPassiveSkillBonuses(mon);

  // Smooth growth curve from Lv 1 to Lv 100
  const t = Math.pow(Math.max(0, mon.level - 1) / 99, 0.84);
  const plusScale = 1 + Math.min(0.28, mon.plusValue * 0.0035);

  const calcOne = (key: keyof Stats, sizeMult = 1): number => {
    const base = sp.baseStats[key] * sizeMult;
    const cap = caps[key];
    const gMult = p.growthMults[key] ?? 1.0;
    const grown = (base + (cap - base) * Math.min(1, t * gMult)) * plusScale;
    const clampedCore = Math.min(cap, Math.round(grown));
    return Math.max(15, clampedCore + passives[key] + mon.seedBonuses[key]);
  };

  const hpMult = mon.size === 'L' ? 1.5 : 1.0;
  const mpMult = mon.size === 'L' ? 1.45 : 1.0;

  return {
    hp: calcOne('hp', hpMult),
    mp: calcOne('mp', mpMult),
    atk: calcOne('atk', mon.size === 'L' ? 1.08 : 1.0),
    def: calcOne('def', mon.size === 'L' ? 1.08 : 1.0),
    agi: calcOne('agi', 1.0),
    wis: calcOne('wis', 1.0),
  };
}

export function getMonsterTraits(mon: MonsterInstance): TraitId[] {
  const sp = SPECIES_MAP[mon.speciesId];
  return mon.size === 'L' ? sp.traitsL : sp.traitsS;
}

export function getUnlockedAbilities(mon: MonsterInstance): AbilityDef[] {
  const map = new Map<string, AbilityDef>();
  for (const st of mon.skillTrees) {
    const def = SKILL_TREES[st.treeId];
    if (!def) continue;
    for (const node of def.nodes) {
      if (st.points >= node.pointsRequired && node.abilityId) {
        const ab = ABILITIES[node.abilityId];
        if (ab) map.set(ab.id, ab);
      }
    }
  }
  return Array.from(map.values());
}

export function getTotalSpOfMonster(mon: MonsterInstance): number {
  return mon.unspentSp + mon.skillTrees.reduce((s, t) => s + t.points, 0);
}

export function expForNextLevel(level: number): number {
  if (level >= 100) return 9999999;
  return Math.round(35 + Math.pow(level, 2.05) * 11);
}

export function createMonsterInstance(opts: {
  speciesId: string;
  level: number;
  size?: Size;
  personality?: PersonalityId;
  plusValue?: number;
  extraTrees?: string[];
  autoSpendSp?: boolean;
  tactic?: TacticId;
  bonusSp?: number;
}): MonsterInstance {
  const sp = SPECIES_MAP[opts.speciesId] ?? SPECIES_LIST[0];
  const size = opts.size ?? sp.defaultSize;
  const personalityKeys = Object.keys(PERSONALITIES) as PersonalityId[];
  const personality =
    opts.personality ?? personalityKeys[Math.floor(Math.random() * personalityKeys.length)];

  const treeIds = Array.from(new Set([sp.innateSkillId, ...(opts.extraTrees ?? [])])).slice(0, 3);
  const skillTrees: AllocatedSkillTree[] = treeIds.map((id) => ({ treeId: id, points: 0 }));

  // DQM4 style SP based on level & number of skill trees
  const spPerLevel = skillTrees.length * 3;
  let totalSp = Math.max(15, (opts.level - 1) * spPerLevel + 15 + (opts.bonusSp ?? 0));

  if (opts.autoSpendSp) {
    for (const st of skillTrees) {
      const def = SKILL_TREES[st.treeId];
      if (!def) continue;
      const put = Math.min(def.maxPoints, Math.floor(totalSp / skillTrees.length) + 15, totalSp);
      st.points = put;
      totalSp -= put;
    }
  }

  const mon: MonsterInstance = {
    uid: nextUid('m'),
    speciesId: sp.id,
    nickname: sp.name,
    size,
    level: opts.level,
    exp: 0,
    plusValue: opts.plusValue ?? 0,
    personality,
    unspentSp: Math.max(0, totalSp),
    skillTrees,
    abilityPrefs: {},
    tactic: opts.tactic ?? 'balanced',
    seedBonuses: { hp: 0, mp: 0, atk: 0, def: 0, agi: 0, wis: 0 },
    parentFamilies: null,
    grandparentFamilies: null,
    currentHp: 100,
    currentMp: 50,
  };

  const maxStats = calculateMaxStats(mon);
  mon.currentHp = maxStats.hp;
  mon.currentMp = maxStats.mp;
  return mon;
}

export function applyExpGain(
  mon: MonsterInstance,
  gainedExp: number
): { updated: MonsterInstance; levelsGained: number; spGained: number } {
  const clone: MonsterInstance = JSON.parse(JSON.stringify(mon));
  const prevMax = calculateMaxStats(clone);
  let levelsGained = 0;
  let spGained = 0;
  clone.exp += gainedExp;

  while (clone.level < 100 && clone.exp >= expForNextLevel(clone.level)) {
    clone.exp -= expForNextLevel(clone.level);
    clone.level += 1;
    levelsGained += 1;
    // DQM4 SP Rule: 1 tree = 3pt, 2 trees = 6pt, 3 trees = 9pt (+ milestone bonus every 10 levels)
    const lvSp = clone.skillTrees.length * 3 + (clone.level % 10 === 0 ? 6 : 0);
    clone.unspentSp += lvSp;
    spGained += lvSp;
  }

  const newMax = calculateMaxStats(clone);
  clone.currentHp = Math.min(newMax.hp, Math.max(1, clone.currentHp + (newMax.hp - prevMax.hp)));
  clone.currentMp = Math.min(newMax.mp, Math.max(0, clone.currentMp + (newMax.mp - prevMax.mp)));
  // Full recovery between tournament rounds in locker room
  clone.currentHp = newMax.hp;
  clone.currentMp = newMax.mp;

  return { updated: clone, levelsGained, spGained };
}

// ==================== SYNTHESIS / BREEDING ENGINE ====================

export interface SynthesisOption {
  species: MonsterSpecies;
  recipeType: 'four_parent' | 'special' | 'lineage';
  recipeLabel: string;
}

export interface InheritableSkillOption {
  treeId: string;
  name: string;
  sourceLabel: string;
  isEvolution?: boolean;
  isSpCombo?: boolean;
}

const CROSS_FAMILY_MATRIX: Record<Family, Partial<Record<Family, Family>>> = {
  slime: { dragon: 'dragon', beast: 'beast', material: 'material', nature: 'nature', demon: 'demon', undead: 'undead' },
  dragon: { beast: 'dragon', material: 'dragon', demon: 'demon', nature: 'dragon', undead: 'undead' },
  nature: { beast: 'beast', material: 'material', demon: 'demon', undead: 'undead' },
  beast: { material: 'material', demon: 'beast', undead: 'beast' },
  material: { demon: 'material', undead: 'material' },
  demon: { undead: 'demon' },
  undead: {},
  divine: {},
};

function findGeneralSpeciesByFamilyAndRank(family: Family, targetRankIdx: number): MonsterSpecies {
  // General synthesis caps at A rank (S and X require special / 4-parent recipes, just like DQM4!)
  const cappedIdx = Math.min(RANK_ORDER.indexOf('A'), Math.max(0, targetRankIdx));
  for (let r = cappedIdx; r >= 0; r--) {
    const rank = RANK_ORDER[r];
    const matches = SPECIES_LIST.filter((s) => s.family === family && s.rank === rank);
    if (matches.length > 0) return matches[0];
  }
  return SPECIES_LIST.find((s) => s.family === family) ?? SPECIES_LIST[0];
}

export function getSynthesisOptions(parentA: MonsterInstance, parentB: MonsterInstance): SynthesisOption[] {
  const spA = SPECIES_MAP[parentA.speciesId];
  const spB = SPECIES_MAP[parentB.speciesId];
  const rankIdxA = RANK_ORDER.indexOf(spA.rank);
  const rankIdxB = RANK_ORDER.indexOf(spB.rank);
  const maxRankIdx = Math.max(rankIdxA, rankIdxB);

  const options: SynthesisOption[] = [];
  const seen = new Set<string>();

  const pushOpt = (sp: MonsterSpecies | undefined, recipeType: SynthesisOption['recipeType'], recipeLabel: string) => {
    if (!sp || seen.has(sp.id)) return;
    seen.add(sp.id);
    options.push({ species: sp, recipeType, recipeLabel });
  };

  // 1. Check 4-Grandparent Special Synthesis (祖父母4体配合)
  const gpFamilies: Family[] = [
    ...(parentA.parentFamilies ?? [spA.family, spA.family]),
    ...(parentB.parentFamilies ?? [spB.family, spB.family]),
  ];
  for (const gpRec of FOUR_GRANDPARENT_RECIPES) {
    const minIdx = RANK_ORDER.indexOf(gpRec.minParentRank);
    if (maxRankIdx >= minIdx && gpRec.requiredFamilies) {
      const hasAll = gpRec.requiredFamilies.every((rf) => gpFamilies.includes(rf));
      if (hasAll) {
        pushOpt(SPECIES_MAP[gpRec.resultId], 'four_parent', `★${gpRec.label}`);
      }
    }
  }

  // 2. Check Special 2-Parent Recipes
  for (const rec of SPECIAL_RECIPES) {
    const matchExact =
      (rec.parentAId === spA.id && rec.parentBId === spB.id) ||
      (rec.parentAId === spB.id && rec.parentBId === spA.id);
    if (matchExact) {
      pushOpt(SPECIES_MAP[rec.resultId], 'special', `特殊配合：${rec.label}`);
    }
  }

  // 3. General Lineage Rank-Up Synthesis (Parent A family, Parent B family, Cross-family)
  // Different families or high level/plus boosts rank by +1 up to A rank!
  const canRankUp = spA.family !== spB.family || spA.id !== spB.id || Math.max(parentA.level, parentB.level) >= 12;
  const targetRankIdx = canRankUp ? maxRankIdx + 1 : maxRankIdx;

  pushOpt(
    findGeneralSpeciesByFamilyAndRank(spA.family, targetRankIdx),
    'lineage',
    `${FAMILY_INFO[spA.family].name}ランクアップ配合`
  );
  pushOpt(
    findGeneralSpeciesByFamilyAndRank(spB.family, targetRankIdx),
    'lineage',
    `${FAMILY_INFO[spB.family].name}ランクアップ配合`
  );

  const crossFam =
    CROSS_FAMILY_MATRIX[spA.family]?.[spB.family] ??
    CROSS_FAMILY_MATRIX[spB.family]?.[spA.family];
  if (crossFam) {
    pushOpt(
      findGeneralSpeciesByFamilyAndRank(crossFam, targetRankIdx),
      'lineage',
      `異系統交配（${FAMILY_INFO[spA.family].name}×${FAMILY_INFO[spB.family].name}）`
    );
  }

  return options;
}

export function getInheritableSkills(
  parentA: MonsterInstance,
  parentB: MonsterInstance,
  childSpecies: MonsterSpecies
): InheritableSkillOption[] {
  const result: InheritableSkillOption[] = [];
  const seen = new Set<string>();

  const addSkill = (opt: InheritableSkillOption) => {
    if (seen.has(opt.treeId) || !SKILL_TREES[opt.treeId]) return;
    seen.add(opt.treeId);
    result.push(opt);
  };

  // Child's innate skill tree
  addSkill({
    treeId: childSpecies.innateSkillId,
    name: SKILL_TREES[childSpecies.innateSkillId]?.name ?? childSpecies.innateSkillId,
    sourceLabel: `${childSpecies.name}固有`,
  });

  // Collect maxed trees across both parents (including post-evolution forms for SP combos!)
  const maxedIds = new Set<string>();
  const allParentAllocated = [
    ...parentA.skillTrees.map((t) => ({ ...t, owner: parentA.nickname })),
    ...parentB.skillTrees.map((t) => ({ ...t, owner: parentB.nickname })),
  ];

  for (const st of allParentAllocated) {
    const def = SKILL_TREES[st.treeId];
    if (!def) continue;
    const isMax = st.points >= def.maxPoints;
    if (isMax) {
      maxedIds.add(def.id);
      if (def.evolvesToOnMax) {
        maxedIds.add(def.evolvesToOnMax);
        const evoDef = SKILL_TREES[def.evolvesToOnMax];
        if (evoDef) {
          addSkill({
            treeId: evoDef.id,
            name: `★${evoDef.name}`,
            sourceLabel: `${def.name} MAX進化！`,
            isEvolution: true,
          });
        }
      }
    }
  }

  // Check 2-Tree MAX SP Combinations!
  for (const combo of SP_SKILL_COMBOS) {
    if (maxedIds.has(combo.treeA) && maxedIds.has(combo.treeB)) {
      const spDef = SKILL_TREES[combo.resultTreeId];
      if (spDef) {
        addSkill({
          treeId: spDef.id,
          name: `👑${spDef.name}`,
          sourceLabel: `SP進化（${SKILL_TREES[combo.treeA].name}×${SKILL_TREES[combo.treeB].name}）`,
          isSpCombo: true,
        });
      }
    }
  }

  // Standard parent trees
  for (const st of allParentAllocated) {
    const def = SKILL_TREES[st.treeId];
    if (!def) continue;
    addSkill({
      treeId: def.id,
      name: def.name,
      sourceLabel: `${st.owner}継承 (${st.points}/${def.maxPoints}pt)`,
    });
  }

  return result;
}

export function executeSynthesis(opts: {
  parentA: MonsterInstance;
  parentB: MonsterInstance;
  targetSpeciesId: string;
  chosenTreeIds: string[];
  chosenSize: Size;
}): MonsterInstance {
  const { parentA, parentB, targetSpeciesId, chosenTreeIds, chosenSize } = opts;
  const spA = SPECIES_MAP[parentA.speciesId];
  const spB = SPECIES_MAP[parentB.speciesId];
  const childSp = SPECIES_MAP[targetSpeciesId];

  // DQM4 "真モンスターマスターへの道" CORE RULE: Child inherits the HIGHER of the two parents' levels!
  const inheritedLevel = Math.max(parentA.level, parentB.level);

  // DQM4 SP Rule: Child inherits HALF of both parents' total (allocated + unspent) SP!
  const inheritedSp = Math.floor((getTotalSpOfMonster(parentA) + getTotalSpOfMonster(parentB)) / 2) + 20;

  // +Value gain based on parents' levels & existing +values
  const lvSum = parentA.level + parentB.level;
  const plusGain = lvSum >= 80 ? 12 : lvSum >= 40 ? 7 : 4;
  const newPlus = Math.min(99, parentA.plusValue + parentB.plusValue + plusGain);

  // Grandparent lineage tracking (4-family bonus!)
  const gpA: [Family, Family] = parentA.parentFamilies ?? [spA.family, spA.family];
  const gpB: [Family, Family] = parentB.parentFamilies ?? [spB.family, spB.family];
  const grandparentFamilies: [Family, Family, Family, Family] = [gpA[0], gpA[1], gpB[0], gpB[1]];

  const finalTrees = chosenTreeIds.slice(0, 3).map((tid) => ({ treeId: tid, points: 0 }));

  const child: MonsterInstance = {
    uid: nextUid('syn'),
    speciesId: childSp.id,
    nickname: childSp.name,
    size: chosenSize,
    level: inheritedLevel,
    exp: 0,
    plusValue: newPlus,
    personality: Math.random() < 0.5 ? parentA.personality : parentB.personality,
    unspentSp: inheritedSp,
    skillTrees: finalTrees,
    abilityPrefs: {},
    tactic: (parentA.tactic as string) === 'manual' ? 'balanced' : parentA.tactic,
    seedBonuses: {
      hp: Math.floor((parentA.seedBonuses.hp + parentB.seedBonuses.hp) * 0.5),
      mp: Math.floor((parentA.seedBonuses.mp + parentB.seedBonuses.mp) * 0.5),
      atk: Math.floor((parentA.seedBonuses.atk + parentB.seedBonuses.atk) * 0.5),
      def: Math.floor((parentA.seedBonuses.def + parentB.seedBonuses.def) * 0.5),
      agi: Math.floor((parentA.seedBonuses.agi + parentB.seedBonuses.agi) * 0.5),
      wis: Math.floor((parentA.seedBonuses.wis + parentB.seedBonuses.wis) * 0.5),
    },
    parentFamilies: [spA.family, spB.family],
    grandparentFamilies,
    currentHp: 100,
    currentMp: 50,
  };

  const maxStats = calculateMaxStats(child);
  child.currentHp = maxStats.hp;
  child.currentMp = maxStats.mp;
  return child;
}

// ==================== STARTER 12 DRAFT & ENEMY / SHOP GENERATORS ====================

export function generateStarterDraft12(): MonsterInstance[] {
  // Guaranteed balanced options (AoE quaker/breather, healers, cover knight, attackers) + random G/F variety
  const guaranteed = [
    { speciesId: 'clay_doll', extra: ['def_up_1'] }, // ジオクエイク
    { speciesId: 'aqua_drop', extra: ['hp_up_1'] }, // ホイミ
    { speciesId: 'ember_newt', extra: ['atk_up_1'] }, // 火の息
    { speciesId: 'petal_sprite', extra: ['ward_support'] }, // ホイミ + 補助
    { speciesId: 'fang_pup', extra: ['atk_up_1'] }, // 剣技
    { speciesId: 'shell_slime', extra: ['hp_up_1'] }, // みがわり候補
  ];

  const poolGF = SPECIES_LIST.filter((s) => s.rank === 'G' || s.rank === 'F');
  const starters: MonsterInstance[] = [];

  for (const g of guaranteed) {
    starters.push(
      createMonsterInstance({
        speciesId: g.speciesId,
        level: 5,
        extraTrees: g.extra,
        autoSpendSp: false,
        bonusSp: 15,
      })
    );
  }

  const secondaryTrees = ['atk_up_1', 'hp_up_1', 'def_up_1', 'wis_up_1', 'healer', 'fire_heart', 'ice_heart'];
  while (starters.length < 12) {
    const sp = poolGF[Math.floor(Math.random() * poolGF.length)];
    const extra = secondaryTrees[Math.floor(Math.random() * secondaryTrees.length)];
    starters.push(
      createMonsterInstance({
        speciesId: sp.id,
        level: sp.rank === 'F' ? 4 : 5,
        extraTrees: [extra],
        autoSpendSp: false,
        bonusSp: 12,
      })
    );
  }
  return starters;
}

export function getMasterPointsForBattle(battleNumber: number): number {
  if (battleNumber === 10) return 1000;
  if (battleNumber === 20) return 2000;
  if (battleNumber === 30) return 3000;
  if (battleNumber === 40) return 4000;
  if (battleNumber === 50) return 5000;
  if (battleNumber <= 9) return 100;
  if (battleNumber <= 19) return 200;
  if (battleNumber <= 29) return 300;
  if (battleNumber <= 39) return 400;
  return 500;
}

export function getExpRewardForBattle(battleNumber: number): number {
  const isBoss = battleNumber % 10 === 0;
  const base = 95 + Math.pow(battleNumber, 1.92) * 26;
  return Math.round(isBoss ? base * 2.2 : base);
}

const TRAINER_NAMES = [
  '見習い召喚士リク',
  '風来坊マスター・ジン',
  '氷華の使い手セリカ',
  '重甲闘士ガルド',
  '黒衣の占星術師ミリア',
  '竜騎士団長ヴァイス',
  '迷宮探求者トウマ',
  '砂漠の魔獣使いザファル',
  '白銀の聖堂騎士クレア',
  '深淵の錬金術師ノア',
];

export function generateOpponentForBattle(battleNumber: number): OpponentTrainer {
  // Fixed Milestone Bosses (Exact DQM4 10 / 20 / 30 / 40 / 50 structure!)
  if (battleNumber === 10) {
    return {
      battleNumber: 10,
      isBoss: true,
      trainerName: 'カレキ王',
      trainerTitle: '【第10戦ボス】枯樹の古王',
      monsters: [
        createMonsterInstance({ speciesId: 'lantern_dolphin', level: 16, extraTrees: ['wis_up_1'], autoSpendSp: true, tactic: 'all_out' }),
        createMonsterInstance({ speciesId: 'iron_grizzly', level: 17, extraTrees: ['sword_arts'], autoSpendSp: true, tactic: 'all_out', personality: 'brave' }),
        createMonsterInstance({ speciesId: 'angel_gel', level: 16, extraTrees: ['hp_up_1'], autoSpendSp: true, tactic: 'heal_first' }),
      ],
    };
  }

  if (battleNumber === 20) {
    return {
      battleNumber: 20,
      isBoss: true,
      trainerName: '闘姫エダ',
      trainerTitle: '【第20戦ボス】紅蓮の闘技場女王',
      monsters: [
        createMonsterInstance({ speciesId: 'slime_fang', level: 29, extraTrees: ['atk_up_1'], autoSpendSp: true, tactic: 'all_out', personality: 'brave' }),
        createMonsterInstance({ speciesId: 'dungeon_lobster', level: 28, extraTrees: ['def_up_1'], autoSpendSp: true, tactic: 'focus_weak', personality: 'ironwall' }),
        createMonsterInstance({ speciesId: 'lucky_bag', level: 28, extraTrees: ['wis_up_1'], autoSpendSp: true, tactic: 'all_out' }),
        createMonsterInstance({ speciesId: 'funky_toucan', level: 29, extraTrees: ['healer'], autoSpendSp: true, tactic: 'balanced' }),
      ],
    };
  }

  if (battleNumber === 30) {
    return {
      battleNumber: 30,
      isBoss: true,
      trainerName: '幻惑師オルミラ',
      trainerTitle: '【第30戦ボス】宵闇の魔鳥使い',
      monsters: [
        createMonsterInstance({ speciesId: 'coatl_serpent', level: 44, extraTrees: ['wis_up_2'], autoSpendSp: true, tactic: 'all_out', plusValue: 18 }),
        createMonsterInstance({ speciesId: 'void_shantak', level: 45, extraTrees: ['ward_support'], autoSpendSp: true, tactic: 'balanced', plusValue: 20 }),
        createMonsterInstance({ speciesId: 'big_fluff', level: 46, size: 'L', extraTrees: ['atk_up_2', 'hp_up_2'], autoSpendSp: true, tactic: 'all_out', personality: 'brave', plusValue: 25 }),
      ],
    };
  }

  if (battleNumber === 40) {
    return {
      battleNumber: 40,
      isBoss: true,
      trainerName: '黒薔薇姫デボラ',
      trainerTitle: '【第40戦ボス】覇道の魔戦姫',
      monsters: [
        createMonsterInstance({ speciesId: 'warlord_lugius', level: 65, size: 'L', extraTrees: ['atk_up_2', 'hp_up_2'], autoSpendSp: true, tactic: 'all_out', personality: 'brave', plusValue: 45 }),
        createMonsterInstance({ speciesId: 'velvet_baron', level: 63, extraTrees: ['healer_mastery'], autoSpendSp: true, tactic: 'balanced', plusValue: 40 }),
        createMonsterInstance({ speciesId: 'white_dragon_king', level: 64, extraTrees: ['healer_mastery', 'wis_up_2'], autoSpendSp: true, tactic: 'heal_first', plusValue: 42 }),
      ],
    };
  }

  if (battleNumber === 50) {
    return {
      battleNumber: 50,
      isBoss: true,
      trainerName: '伝説の召喚王フローリア',
      trainerTitle: '【最終第50戦】真モンスターマスターの頂',
      monsters: [
        createMonsterInstance({ speciesId: 'dread_nova_lord', level: 88, extraTrees: ['atk_up_4', 'hp_up_4'], autoSpendSp: true, tactic: 'all_out', personality: 'brave', plusValue: 85 }),
        createMonsterInstance({ speciesId: 'ancient_titan_estark', level: 86, extraTrees: ['atk_up_2', 'hp_up_2'], autoSpendSp: true, tactic: 'all_out', personality: 'reckless', plusValue: 80 }),
        createMonsterInstance({ speciesId: 'frost_emperor_zoma', level: 86, extraTrees: ['wis_up_2', 'healer_mastery'], autoSpendSp: true, tactic: 'balanced', personality: 'genius', plusValue: 80 }),
      ],
    };
  }

  // Procedural Battles 1..49
  let allowedRanks: Rank[] = ['G'];
  if (battleNumber >= 4 && battleNumber <= 9) allowedRanks = ['G', 'F'];
  else if (battleNumber >= 11 && battleNumber <= 15) allowedRanks = ['F', 'E'];
  else if (battleNumber >= 16 && battleNumber <= 19) allowedRanks = ['E', 'D'];
  else if (battleNumber >= 21 && battleNumber <= 25) allowedRanks = ['D', 'C'];
  else if (battleNumber >= 26 && battleNumber <= 29) allowedRanks = ['C'];
  else if (battleNumber >= 31 && battleNumber <= 35) allowedRanks = ['C', 'B'];
  else if (battleNumber >= 36 && battleNumber <= 39) allowedRanks = ['B', 'A'];
  else if (battleNumber >= 41 && battleNumber <= 45) allowedRanks = ['A'];
  else if (battleNumber >= 46) allowedRanks = ['A', 'S'];

  const pool = SPECIES_LIST.filter(
    (s) => allowedRanks.includes(s.rank) && !['nox_puff', 'pipi_star', 'lumina_puff'].includes(s.id)
  );

  const targetLevel = Math.min(84, Math.round(3 + battleNumber * 1.62));
  const partyCount = battleNumber <= 3 ? 3 : battleNumber >= 25 && Math.random() < 0.28 ? 3 : 4;
  const monsters: MonsterInstance[] = [];
  let usedSlots = 0;

  while (usedSlots < partyCount && monsters.length < 4) {
    const sp = pool[Math.floor(Math.random() * pool.length)] ?? SPECIES_LIST[0];
    const wantL = battleNumber >= 26 && partyCount - usedSlots >= 2 && (sp.defaultSize === 'L' || Math.random() < 0.18);
    const size: Size = wantL ? 'L' : 'S';
    const cost = getSlotCost(size);
    if (usedSlots + cost > 4) continue;

    const extraPool = battleNumber >= 31 ? ['atk_up_2', 'hp_up_2', 'wis_up_2', 'healer_mastery'] : ['atk_up_1', 'hp_up_1', 'healer'];
    const extra = extraPool[Math.floor(Math.random() * extraPool.length)];

    monsters.push(
      createMonsterInstance({
        speciesId: sp.id,
        level: Math.max(2, targetLevel + Math.floor(Math.random() * 3) - 1),
        size,
        extraTrees: [extra],
        autoSpendSp: true,
        plusValue: Math.floor(battleNumber * 1.2),
        tactic: sp.innateSkillId.includes('heal') ? 'heal_first' : 'balanced',
      })
    );
    usedSlots += cost;
  }

  return {
    battleNumber,
    isBoss: false,
    trainerName: TRAINER_NAMES[battleNumber % TRAINER_NAMES.length],
    trainerTitle: `第${battleNumber}戦 対戦マスター`,
    monsters,
  };
}

export function getEggHatchSpecies(family: Family, rank: Rank): MonsterSpecies {
  const exact = SPECIES_LIST.filter((s) => s.family === family && s.rank === rank);
  if (exact.length > 0) {
    return exact[Math.floor(Math.random() * exact.length)];
  }
  const rankIdx = RANK_ORDER.indexOf(rank);
  return findGeneralSpeciesByFamilyAndRank(family, rankIdx);
}

// Progressive Shop Inventory (Unlocks at 1, 2, 3, and every 5 battles: 5, 10, 15, 20, 25, 30...)
export function getShopInventory(battleNumber: number): ShopItem[] {
  const items: ShopItem[] = [];

  // 1. Family × Rank Eggs (Exact DQM4 prices: G=80, F=160, E=240, D=560, C=900)
  const eggTiers: { rank: Rank; cost: number; unlock: number }[] = [
    { rank: 'G', cost: 80, unlock: 1 },
    { rank: 'F', cost: 160, unlock: 3 },
    { rank: 'E', cost: 240, unlock: 5 },
    { rank: 'D', cost: 560, unlock: 10 },
    { rank: 'C', cost: 900, unlock: 20 },
  ];
  const eggFamilies: Family[] = ['slime', 'dragon', 'nature', 'beast', 'material', 'demon', 'undead'];

  for (const tier of eggTiers) {
    if (battleNumber >= tier.unlock) {
      for (const fam of eggFamilies) {
        items.push({
          id: `egg_${tier.rank}_${fam}`,
          type: 'egg',
          name: `${FAMILY_INFO[fam].name}のタマゴ【${tier.rank}】`,
          cost: tier.cost,
          unlockBattle: tier.unlock,
          eggFamily: fam,
          eggRank: tier.rank,
          desc: `${FAMILY_INFO[fam].name}・${tier.rank}ランクのモンスターが即座に孵化する（特殊配合・4体配合の素材集めに最優先！）`,
        });
      }
    }
  }

  // 2. Skill Scrolls (スキルの証)
  const scrolls: { id: string; treeId: string; cost: number; unlock: number }[] = [
    { id: 'scr_heal', treeId: 'healer', cost: 180, unlock: 1 },
    { id: 'scr_fire', treeId: 'fire_heart', cost: 200, unlock: 2 },
    { id: 'scr_ice', treeId: 'ice_heart', cost: 200, unlock: 2 },
    { id: 'scr_earth', treeId: 'earth_thunder_heart', cost: 220, unlock: 3 },
    { id: 'scr_jiko', treeId: 'jikogisei', cost: 320, unlock: 5 },
    { id: 'scr_sword', treeId: 'sword_arts', cost: 280, unlock: 5 },
    { id: 'scr_ward', treeId: 'ward_support', cost: 300, unlock: 10 },
    { id: 'scr_dark', treeId: 'dark_blast_heart', cost: 280, unlock: 10 },
    { id: 'scr_atk1', treeId: 'atk_up_1', cost: 350, unlock: 10 },
    { id: 'scr_hp1', treeId: 'hp_up_1', cost: 350, unlock: 10 },
    { id: 'scr_def1', treeId: 'def_up_1', cost: 350, unlock: 15 },
    { id: 'scr_wis1', treeId: 'wis_up_1', cost: 350, unlock: 15 },
    { id: 'scr_atk2', treeId: 'atk_up_2', cost: 850, unlock: 25 },
    { id: 'scr_hp2', treeId: 'hp_up_2', cost: 850, unlock: 25 },
    { id: 'scr_def2', treeId: 'def_up_2', cost: 850, unlock: 30 },
  ];

  for (const s of scrolls) {
    if (battleNumber >= s.unlock && SKILL_TREES[s.treeId]) {
      const st = SKILL_TREES[s.treeId];
      items.push({
        id: s.id,
        type: 'scroll',
        name: `${st.name}の証`,
        cost: s.cost,
        unlockBattle: s.unlock,
        scrollTreeId: s.treeId,
        desc: `モンスター1体にスキル「${st.name}」を習得させる（${st.desc}）`,
      });
    }
  }

  // 3. Stat Seeds (タネ・きのみ)
  if (battleNumber >= 5) {
    const seeds: { id: string; name: string; stat: keyof Stats; amt: number; cost: number; unlock: number }[] = [
      { id: 'seed_hp', name: 'いのちのきのみ', stat: 'hp', amt: 25, cost: 220, unlock: 5 },
      { id: 'seed_mp', name: 'ふしぎなきのみ', stat: 'mp', amt: 20, cost: 200, unlock: 5 },
      { id: 'seed_atk', name: 'ちからのタネ', stat: 'atk', amt: 18, cost: 240, unlock: 10 },
      { id: 'seed_def', name: 'まもりのタネ', stat: 'def', amt: 18, cost: 220, unlock: 10 },
      { id: 'seed_agi', name: 'すばやさのタネ', stat: 'agi', amt: 18, cost: 220, unlock: 15 },
      { id: 'seed_wis', name: 'かしこさのタネ', stat: 'wis', amt: 18, cost: 220, unlock: 15 },
      { id: 'seed_super_hp', name: '超いのちのきのみ', stat: 'hp', amt: 75, cost: 600, unlock: 30 },
      { id: 'seed_super_atk', name: '超ちからのタネ', stat: 'atk', amt: 55, cost: 620, unlock: 30 },
      { id: 'seed_super_wis', name: '超かしこさのタネ', stat: 'wis', amt: 55, cost: 620, unlock: 30 },
    ];
    for (const sd of seeds) {
      if (battleNumber >= sd.unlock) {
        items.push({
          id: sd.id,
          type: 'seed',
          name: sd.name,
          cost: sd.cost,
          unlockBattle: sd.unlock,
          seedStat: sd.stat,
          seedAmount: sd.amt,
          desc: `モンスター1体のステータスを恒久的に+${sd.amt}強化する（配合しても半分引き継がれる）`,
        });
      }
    }
  }

  // 4. EXP Books
  if (battleNumber >= 3) {
    items.push({
      id: 'exp_book_s',
      type: 'exp_book',
      name: '経験値の古文書',
      cost: 180,
      unlockBattle: 3,
      expAmount: 1800,
      desc: 'モンスター1体に経験値1,800を与える（高い親レベルを作って配合する前に便利）',
    });
  }
  if (battleNumber >= 20) {
    items.push({
      id: 'exp_book_l',
      type: 'exp_book',
      name: '至高の経験値大全',
      cost: 550,
      unlockBattle: 20,
      expAmount: 12000,
      desc: 'モンスター1体に経験値12,000を与え一気にレベルとSPを引き上げる',
    });
  }

  // 5. Personality Books (13 DQM4 Personalities)
  if (battleNumber >= 10) {
    (Object.keys(PERSONALITIES) as PersonalityId[]).forEach((pid) => {
      if (pid === 'normal') return;
      const p = PERSONALITIES[pid];
      items.push({
        id: `pbook_${pid}`,
        type: 'personality_book',
        name: `性格の本【${p.name}】`,
        cost: 260,
        unlockBattle: 10,
        personalityId: pid,
        desc: `性格を「${p.name}」へ変更する（${p.desc}）`,
      });
    });
  }

  return items;
}
