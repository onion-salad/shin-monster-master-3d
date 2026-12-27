export type Family =
  | 'slime'
  | 'dragon'
  | 'nature'
  | 'beast'
  | 'material'
  | 'demon'
  | 'undead'
  | 'divine';

export type Rank = 'G' | 'F' | 'E' | 'D' | 'C' | 'B' | 'A' | 'S' | 'X';

export type Size = 'S' | 'L';

export type ElementType =
  | 'physical'
  | 'fire'
  | 'ice'
  | 'wind'
  | 'earth'
  | 'thunder'
  | 'explosion'
  | 'light'
  | 'dark'
  | 'heal'
  | 'support';

export interface Stats {
  hp: number;
  mp: number;
  atk: number;
  def: number;
  agi: number;
  wis: number;
}

export type PersonalityId =
  | 'normal'
  | 'brave'
  | 'tough'
  | 'genius'
  | 'speedster'
  | 'ironwall'
  | 'mystic'
  | 'reckless'
  | 'calm'
  | 'sly'
  | 'passionate'
  | 'carefree'
  | 'heroic';

export interface PersonalityDef {
  id: PersonalityId;
  name: string;
  desc: string;
  capMods: Partial<Stats>;
  growthMults: Partial<Stats>;
}

export type TraitId =
  | 'act_1_2'
  | 'act_2'
  | 'last_stand'
  | 'final_breath'
  | 'grudge'
  | 'metal_body'
  | 'fire_craft'
  | 'ice_craft'
  | 'thunder_craft'
  | 'dark_craft'
  | 'heal_craft'
  | 'fire_break'
  | 'ice_break'
  | 'thunder_break'
  | 'dark_break'
  | 'explosion_break'
  | 'critical_master'
  | 'auto_mp'
  | 'counter_stance';

export interface TraitDef {
  id: TraitId;
  name: string;
  desc: string;
}

export type AbilityTarget =
  | 'single_enemy'
  | 'all_enemies'
  | 'single_ally'
  | 'all_allies'
  | 'self';

export type AbilityCategory =
  | 'slash'
  | 'spell'
  | 'breath'
  | 'heal'
  | 'revive'
  | 'buff'
  | 'debuff'
  | 'cover';

export interface AbilityDef {
  id: string;
  name: string;
  category: AbilityCategory;
  element: ElementType;
  mpCost: number;
  target: AbilityTarget;
  power: number; // multiplier or base power
  ignoresTraits?: boolean; // e.g. 居合一閃 / 無双一閃
  priority?: number; // e.g. みがわり has high priority
  buffStat?: 'atk' | 'def' | 'agi' | 'wis' | 'breath_guard';
  buffStages?: number;
  desc: string;
}

export interface SkillNode {
  pointsRequired: number;
  abilityId?: string;
  passiveBonus?: Partial<Stats>;
  label: string;
}

export interface SkillTreeDef {
  id: string;
  name: string;
  maxPoints: number;
  category: 'innate' | 'element' | 'stat' | 'support' | 'sp';
  desc: string;
  nodes: SkillNode[];
  evolvesToOnMax?: string; // e.g. 火炎の心 -> 火炎の極意, 攻撃力UP1 -> 攻撃力UP2
}

export interface SpSkillCombo {
  treeA: string;
  treeB: string;
  resultTreeId: string;
}

export type RigArchetype =
  | 'blob'
  | 'knight_blob'
  | 'drake'
  | 'wyvern'
  | 'spirit_bird'
  | 'flora'
  | 'wolf_beast'
  | 'centaur'
  | 'golem'
  | 'mech_cannon'
  | 'archdemon'
  | 'reaper'
  | 'seraph'
  | 'cosmic_lord';

export interface MonsterVisualRig {
  archetype: RigArchetype;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  eyeColor: string;
  glowColor?: string;
  metallic?: number;
  hasCrown?: boolean;
  hasWings?: boolean;
  hasHorns?: boolean;
  hasBlade?: boolean;
  hasShield?: boolean;
  hasHalo?: boolean;
  scale?: number;
}

export type ResistanceTier = -1 | 0 | 1 | 2 | 3; // -1: 弱点(1.5x), 0: 普通(1.0x), 1: 軽減(0.75x), 2: 激減(0.45x), 3: 無効(0x)

export interface MonsterSpecies {
  id: string;
  name: string;
  title: string;
  family: Family;
  rank: Rank;
  defaultSize: Size;
  baseStats: Stats; // Lv1 base
  statCaps: Stats; // Base Lv100 cap before lineage/personality/+value
  innateSkillId: string;
  traitsS: TraitId[];
  traitsL: TraitId[];
  resistances: Partial<Record<ElementType, ResistanceTier>>;
  rig: MonsterVisualRig;
  lore: string;
}

export type TacticId =
  | 'all_out' // ガンガンいこうぜ
  | 'focus_weak' // 戦力うばえ
  | 'balanced' // バッチリがんばれ
  | 'heal_first' // いのちだいじに
  | 'save_mp'; // MPつかうな

export type AbilityPref = 'high' | 'normal' | 'off'; // ◎ / 〇 / ×

export interface AllocatedSkillTree {
  treeId: string;
  points: number;
}

export interface MonsterInstance {
  uid: string;
  speciesId: string;
  nickname: string;
  size: Size;
  level: number;
  exp: number;
  plusValue: number;
  personality: PersonalityId;
  unspentSp: number;
  skillTrees: AllocatedSkillTree[];
  abilityPrefs: Record<string, AbilityPref>;
  tactic: TacticId;
  seedBonuses: Stats;
  parentFamilies: [Family, Family] | null;
  grandparentFamilies: [Family, Family, Family, Family] | null;
  currentHp: number;
  currentMp: number;
}

export type MasterLeaderId = 'velvet' | 'ark' | 'luna';

export interface MasterLeaderDef {
  id: MasterLeaderId;
  name: string;
  title: string;
  auraName: string;
  auraDesc: string;
  accent: string;
}

export interface OpponentTrainer {
  battleNumber: number;
  isBoss: boolean;
  trainerName: string;
  trainerTitle: string;
  monsters: MonsterInstance[];
}

export type ShopItemType = 'egg' | 'scroll' | 'seed' | 'exp_book' | 'personality_book';

export interface ShopItem {
  id: string;
  type: ShopItemType;
  name: string;
  cost: number;
  desc: string;
  unlockBattle: number;
  eggFamily?: Family;
  eggRank?: Rank;
  scrollTreeId?: string;
  seedStat?: keyof Stats;
  seedAmount?: number;
  expAmount?: number;
  personalityId?: PersonalityId;
}

export interface MilestoneReward {
  wins: number;
  speciesId: string;
  label: string;
  materialFallback: string;
}

export interface RunState {
  active: boolean;
  leaderId: MasterLeaderId;
  battleNumber: number; // 1 to 50
  masterPoints: number;
  mainParty: MonsterInstance[]; // total slot cost <= 4
  standbyParty: MonsterInstance[]; // total slot cost <= 4
  tempStorage: MonsterInstance[]; // cleared when advancing to next battle!
  defeatedPool: MonsterInstance[]; // enemies from the last victory available as breeding partners!
  nextOpponent: OpponentTrainer;
  purchasedOneShots: Record<string, number>;
  maxStreakThisRun: number;
}

export interface MetaProgress {
  bestStreak: number;
  totalClears: number;
  unlockedRewardSpecies: string[];
  collectedMaterials: Record<string, number>;
}

export interface BattleBuffState {
  atk: number; // -2 to +2
  def: number; // -2 to +2
  agi: number; // -2 to +2
  wis: number; // -2 to +2
  breathGuard: number; // 0 to 2
  coveringTeam: boolean;
}

export interface BattleUnitState {
  instance: MonsterInstance;
  side: 'player' | 'enemy';
  slotIndex: number;
  maxStats: Stats;
  buffs: BattleBuffState;
  alive: boolean;
  enduredThisBattle: boolean;
}

export interface BattleAnimStep {
  actorUid?: string;
  actorName?: string;
  actorSide?: 'player' | 'enemy';
  targetUids?: string[];
  abilityId?: string;
  abilityName?: string;
  isBasicAttack?: boolean;
  element?: ElementType;
  category?: AbilityCategory | 'aura' | 'trait' | 'swap' | 'system';
  damages?: { uid: string; amount: number; isHeal?: boolean; isCrit?: boolean; isWeak?: boolean; isBlocked?: boolean; endured?: boolean }[];
  koUids?: string[];
  revivedUids?: string[];
  message: string;
  snapshotPlayer: { uid: string; hp: number; mp: number; maxHp: number; maxMp: number; covering: boolean }[];
  snapshotEnemy: { uid: string; hp: number; mp: number; maxHp: number; maxMp: number; covering: boolean }[];
}
