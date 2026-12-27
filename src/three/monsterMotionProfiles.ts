import * as THREE from 'three';
import { RigArchetype } from '../types/game';

export type ActionMotionKind =
  | 'none'
  | 'basic'
  | 'skill_slash'
  | 'skill_spell'
  | 'skill_breath'
  | 'skill_support'
  | 'skill_cover';

export interface MonsterAnimParts {
  speciesId: string;
  archetype: RigArchetype;
  baseScale: number;
  body: THREE.Group;
  head?: THREE.Group;
  torso?: THREE.Group;
  wingL?: THREE.Group;
  wingR?: THREE.Group;
  armL?: THREE.Group;
  armR?: THREE.Group;
  legFL?: THREE.Group;
  legFR?: THREE.Group;
  legBL?: THREE.Group;
  legBR?: THREE.Group;
  tail?: THREE.Group;
  weapon?: THREE.Group;
  shield?: THREE.Group;
  halo?: THREE.Mesh;
  cosmicRing?: THREE.Mesh;
  petals?: THREE.Group;
  orbs?: THREE.Group[];
  eyes: THREE.Mesh[];
}

export interface MotionFrameOffset {
  liftY: number;
  shiftX: number;
  shiftZ: number;
  yawOffset: number;
}

export interface SpeciesMotionMeta {
  habitLabel: string;
  tempo: number;
  quirkCycle: number;
  quirkWindow: number;
}

// Bespoke 50-Monster Living Personality & Habit Catalog!
export const SPECIES_MOTION_CATALOG: Record<string, SpeciesMotionMeta> = {
  // G Rank
  aqua_drop: { habitLabel: 'ぷるぷる弾んで首をコテンと傾げ覗き込む', tempo: 1.08, quirkCycle: 4.4, quirkWindow: 1.3 },
  ember_newt: { habitLabel: '尻尾の種火を揺らし、時々火花のくしゃみをする', tempo: 1.15, quirkCycle: 4.8, quirkWindow: 1.1 },
  petal_sprite: { habitLabel: '花冠を回しながらワルツし、くるっと一回転する', tempo: 1.05, quirkCycle: 5.0, quirkWindow: 1.4 },
  fang_pup: { habitLabel: '低く身構えて尻尾を高速フリフリ＆前足で地面をかく', tempo: 1.38, quirkCycle: 3.8, quirkWindow: 1.1 },
  clay_doll: { habitLabel: '古代土偶らしくカクッ、カクッと一定角度で儀式ポーズ', tempo: 0.85, quirkCycle: 4.2, quirkWindow: 1.5 },
  imp_spark: { habitLabel: 'イタズラっぽくジグザグ浮遊し、空中で宙返りして笑う', tempo: 1.35, quirkCycle: 4.3, quirkWindow: 1.2 },
  lantern_wisp: { habitLabel: '迷い火のようにゆらゆら漂い、スッと沈んでふわっと浮く', tempo: 0.82, quirkCycle: 5.2, quirkWindow: 1.8 },

  // F Rank
  shell_slime: { habitLabel: '銀兜の重みで前に傾きかけ、慌てて盾と剣を構え直す', tempo: 1.02, quirkCycle: 4.6, quirkWindow: 1.4 },
  frost_iguana: { habitLabel: '低く這うように周囲を警戒し、ブルッと氷鱗を震わせる', tempo: 0.96, quirkCycle: 4.9, quirkWindow: 1.1 },
  lantern_dolphin: { habitLabel: '水中を泳ぐように滑らかに波打ち、水面ジャンプで一回転', tempo: 1.12, quirkCycle: 5.0, quirkWindow: 1.4 },
  iron_grizzly: { habitLabel: '重厚なのしのし呼吸から、グワッと立ち上がり両腕で威嚇咆哮', tempo: 0.84, quirkCycle: 5.4, quirkWindow: 1.6 },
  gear_sentinel: { habitLabel: 'ぜんまい式にカチッカチッと階段状に動き、時々ぜんまい巻き回転', tempo: 1.0, quirkCycle: 4.5, quirkWindow: 1.3 },
  gargoyle_bat: { habitLabel: '石像のようにピタッと静止し、突如バッサバッサ急旋回する', tempo: 1.22, quirkCycle: 4.4, quirkWindow: 1.2 },
  bone_swordsman: { habitLabel: 'フェンシングの前後ステップを刻み、剣先で華麗に十字を切る', tempo: 1.25, quirkCycle: 4.3, quirkWindow: 1.2 },

  // E Rank
  angel_gel: { habitLabel: '天使の羽をパタパタさせ幸せそうに宙でふんわりバウンド', tempo: 1.04, quirkCycle: 4.8, quirkWindow: 1.5 },
  slime_fang: { habitLabel: '野獣のように左右へステップし、ガブッと前に噛みつき素振り', tempo: 1.36, quirkCycle: 3.9, quirkWindow: 1.0 },
  flare_wyvern: { habitLabel: '上昇気流に乗るように大きく滑空し、天を仰いで威嚇咆哮', tempo: 1.1, quirkCycle: 5.1, quirkWindow: 1.4 },
  dungeon_lobster: { habitLabel: '重甲殻を揺らしてカニ横歩きステップし、ハサミ盾を打ち鳴らす', tempo: 0.92, quirkCycle: 4.4, quirkWindow: 1.3 },
  funky_toucan: { habitLabel: '極彩色の羽を広げて縦ノリ高速サンバステップ＆ヘッドバンギング', tempo: 1.52, quirkCycle: 3.6, quirkWindow: 1.4 },
  lucky_bag: { habitLabel: '宝石が詰まって重そうにゴロンゴロン揺れ、跳ねて中身を自慢', tempo: 0.95, quirkCycle: 4.7, quirkWindow: 1.4 },

  // D Rank
  metal_sphere: { habitLabel: '超高速でキョロキョロ警戒し、残像のように左右へ瞬間横ステップ', tempo: 1.85, quirkCycle: 2.9, quirkWindow: 0.75 },
  thunder_drake: { habitLabel: '全身に紫電が走りビビビッと帯電スパーク振動＆翼を広げ放電', tempo: 1.24, quirkCycle: 4.2, quirkWindow: 1.1 },
  coatl_serpent: { habitLabel: '神秘の翼蛇らしく空中で滑らかなS字を描いてしなやかにうねる', tempo: 1.14, quirkCycle: 4.8, quirkWindow: 1.6 },
  panther_blade: { habitLabel: '姿勢を極限まで低くして獲物を狙い、音もなく鋭く踏み込む', tempo: 1.42, quirkCycle: 4.0, quirkWindow: 1.0 },
  aegis_turtle: { habitLabel: '移動要塞としてどっしり構え、頭と脚を引っ込め鉄壁ガード姿勢', tempo: 0.72, quirkCycle: 5.5, quirkWindow: 1.7 },
  flame_archmage: { habitLabel: '両脇の炎宝珠を高く掲げて魔力を練り上げ、獄炎解放ポーズ', tempo: 1.02, quirkCycle: 4.9, quirkWindow: 1.5 },
  phantom_knight: { habitLabel: '魔剣を構えて静かに佇み、冥府の威厳でゆっくり首を巡らせる', tempo: 0.86, quirkCycle: 5.3, quirkWindow: 1.6 },

  // C Rank
  king_aqua: { habitLabel: '王者の貫禄でゆったり大きく弾み、ドスンと着地して胸を張る', tempo: 0.78, quirkCycle: 5.4, quirkWindow: 1.6 },
  draco_professor: { habitLabel: '「ふむふむ」と2回うなずき、首を傾げて古文書の謎を思索する', tempo: 0.9, quirkCycle: 4.6, quirkWindow: 1.5 },
  void_shantak: { habitLabel: '異次元の無重力グライドで不規則に漂い、首をギュイッとねじる', tempo: 1.18, quirkCycle: 4.3, quirkWindow: 1.3 },
  big_fluff: { habitLabel: '巨体を揺らして豪快にブルブルッ！と全身の毛並みを振るわせる', tempo: 0.94, quirkCycle: 4.7, quirkWindow: 1.2 },
  sarge_centaur: { habitLabel: '軍馬の前脚を高く跳ね上げるいななき立ち＆機甲槍の突撃構え', tempo: 1.18, quirkCycle: 4.8, quirkWindow: 1.4 },

  // B Rank
  black_wyrm: { habitLabel: '黒炎を纏って8の字に威圧旋回し、鋭く翼を畳んで睨みつける', tempo: 1.16, quirkCycle: 4.9, quirkWindow: 1.4 },
  velvet_baron: { habitLabel: '薔薇の貴公子らしく優雅に一礼（騎士礼）し、細剣を華麗に振る', tempo: 1.06, quirkCycle: 4.8, quirkWindow: 1.5 },
  gorgoma_witch: { habitLabel: '氷の女帝らしく高笑いするように上体を反らし冷気宝珠を高速回転', tempo: 1.04, quirkCycle: 5.0, quirkWindow: 1.5 },
  necromancer_gema: { habitLabel: '冥導球を上下に操る降霊の儀を行い、垂れた首をカッと持ち上げる', tempo: 0.88, quirkCycle: 5.2, quirkWindow: 1.6 },

  // A Rank
  golden_emperor_gel: { habitLabel: '黄金帝王として神々しく浮遊し、光輪を高速スピンさせ輝きを放つ', tempo: 0.96, quirkCycle: 4.8, quirkWindow: 1.4 },
  white_dragon_king: { habitLabel: '気高き白竜王の大きく神聖な羽ばたきから、天を仰いで聖気を纏う', tempo: 0.94, quirkCycle: 5.3, quirkWindow: 1.6 },
  warlord_lugius: { habitLabel: '覇戦将の地響きステップから、剛剣を肩越しに大きく振り下ろす素振り', tempo: 1.08, quirkCycle: 4.7, quirkWindow: 1.4 },
  kira_golem: { habitLabel: '黄金機神の胸部と両腕がガシャンと展開し、目標ロックオン照準', tempo: 0.88, quirkCycle: 5.0, quirkWindow: 1.5 },
  archfiend_bazuzu: { habitLabel: '暴風のように左右へ高速ホバー移動し、雷禍を呼ぶ両翼展開', tempo: 1.38, quirkCycle: 4.1, quirkWindow: 1.2 },

  // S Rank
  nox_puff: { habitLabel: '悪戯魔霊らしく宙でゴロンと横回転し、前へひょこっと挑発ジャンプ', tempo: 1.26, quirkCycle: 4.1, quirkWindow: 1.3 },
  celestia_roc: { habitLabel: '聖天鳥の後光を輝かせ優美に上昇し、大翼を広げて祝福を授ける', tempo: 1.04, quirkCycle: 5.1, quirkWindow: 1.6 },
  pipi_star: { habitLabel: '応援精霊らしく「フレー！フレー！」と2連続ジャンプ＆左右ポーズ', tempo: 1.34, quirkCycle: 3.9, quirkWindow: 1.3 },
  frost_emperor_zoma: { habitLabel: '絶対零度の魔王の不動浮遊から、背面リングを急加速させ冷気解放', tempo: 0.86, quirkCycle: 5.4, quirkWindow: 1.6 },
  ancient_titan_estark: { habitLabel: '深い眠りの呼吸から突如カッと覚醒し、双剣の覇気で大地を震わす', tempo: 0.84, quirkCycle: 5.5, quirkWindow: 1.6 },

  // X Rank
  lumina_puff: { habitLabel: '創世聖霊として宙に弧を描くワルツを舞い、くるりと回って祝福する', tempo: 1.12, quirkCycle: 4.7, quirkWindow: 1.5 },
  cheiron_prime: { habitLabel: '神速機神の翼を広げて天馬のいななき立ち＆聖剣を天へ掲げる', tempo: 1.24, quirkCycle: 4.6, quirkWindow: 1.5 },
  dragon_god_sovereign: { habitLabel: '黄金竜神王の堂々たる滞空から、翼と光輪を全開にして王者の咆哮', tempo: 0.98, quirkCycle: 5.2, quirkWindow: 1.6 },
  dread_nova_lord: { habitLabel: '破壊の剣聖神の圧倒的浮遊から、魔剣を大きく構え空間を震わせる', tempo: 1.04, quirkCycle: 4.9, quirkWindow: 1.6 },
};

export function animateMonsterRig(
  parts: MonsterAnimParts,
  elapsed: number,
  phase: number,
  actionKind: ActionMotionKind,
  actionProgress: number,
  hitProgress: number
): MotionFrameOffset {
  const meta = SPECIES_MOTION_CATALOG[parts.speciesId] ?? {
    habitLabel: '呼吸しながら周囲をうかがう',
    tempo: 1.0,
    quirkCycle: 4.8,
    quirkWindow: 1.3,
  };

  const s = parts.baseScale;
  const t = elapsed * meta.tempo;
  let liftY = 0;
  let shiftX = 0;
  let shiftZ = 0;
  let yawOffset = 0;

  // Natural staggered eye blink (with double-blink for lively critters!)
  const blinkMod = (elapsed * 0.9 + phase * 1.43) % 4.1;
  const isBlinking = blinkMod > 3.94 || (meta.tempo > 1.25 && blinkMod > 3.68 && blinkMod < 3.78);
  const blinkScaleY = isBlinking ? 0.1 : 1.18;
  for (let i = 0; i < parts.eyes.length; i++) {
    parts.eyes[i].scale.y = blinkScaleY;
  }

  // Reset baseline transforms cleanly each frame
  parts.body.scale.set(s, s, s);
  parts.body.rotation.set(0, 0, 0);
  if (parts.torso) {
    parts.torso.rotation.set(0, 0, 0);
    parts.torso.scale.set(1, 1, 1);
  }
  if (parts.head) parts.head.rotation.set(0, 0, 0);
  if (parts.tail) parts.tail.rotation.set(0, 0, 0);
  if (parts.armL) parts.armL.rotation.set(0, 0, 0);
  if (parts.armR) parts.armR.rotation.set(0, 0, 0);
  if (parts.legFL) parts.legFL.rotation.set(0, 0, 0);
  if (parts.legFR) parts.legFR.rotation.set(0, 0, 0);
  if (parts.legBL) parts.legBL.rotation.set(0, 0, 0);
  if (parts.legBR) parts.legBR.rotation.set(0, 0, 0);

  // ==================== 1. BASE ARCHETYPE BIOMECHANICS ====================
  switch (parts.archetype) {
    case 'blob':
    case 'knight_blob': {
      const wave = Math.sin(t * 4.2 + phase);
      const jump = Math.max(0, wave);
      liftY = jump * 0.22;
      const squash = 1 - jump * 0.11 + (wave < 0 ? wave * 0.08 : 0);
      const stretch = 1 + jump * 0.17 + (wave < 0 ? -wave * 0.09 : 0);
      parts.body.scale.set(s * squash, s * stretch, s * squash);
      parts.body.rotation.z = Math.sin(t * 2.1 + phase) * 0.06;
      if (parts.head) {
        parts.head.rotation.z = Math.sin(t * 5.0 + phase + 0.5) * 0.18;
      }
      break;
    }

    case 'spirit_bird':
    case 'seraph': {
      const flap = Math.sin(t * 7.2 + phase);
      liftY = 0.24 + Math.sin(t * 3.6 + phase) * 0.15;
      if (parts.wingL) {
        parts.wingL.rotation.z = flap * 0.56 - 0.1;
        parts.wingL.rotation.y = Math.cos(t * 7.2 + phase) * 0.2;
      }
      if (parts.wingR) {
        parts.wingR.rotation.z = -flap * 0.56 + 0.1;
        parts.wingR.rotation.y = -Math.cos(t * 7.2 + phase) * 0.2;
      }
      if (parts.head) {
        parts.head.rotation.x = Math.sin(t * 3.6 + phase + 0.7) * 0.1;
        parts.head.rotation.y = Math.sin(t * 1.8 + phase) * 0.16;
      }
      if (parts.tail) {
        parts.tail.rotation.x = Math.sin(t * 3.6 + phase) * 0.2;
      }
      break;
    }

    case 'drake':
    case 'wyvern': {
      const isFlyingWyvern = parts.archetype === 'wyvern';
      const breath = Math.sin(t * 3.3 + phase);
      liftY = isFlyingWyvern ? 0.22 + breath * 0.12 : Math.max(0, breath) * 0.09;
      if (parts.torso) {
        parts.torso.scale.set(1 + breath * 0.04, 1 + breath * 0.03, 1 + breath * 0.04);
        parts.torso.rotation.x = breath * 0.05;
      }
      if (parts.head) {
        parts.head.rotation.y = Math.sin(t * 2.0 + phase) * 0.2;
        parts.head.rotation.x = -0.05 + Math.sin(t * 3.3 + phase + 0.6) * 0.1;
      }
      if (parts.tail) {
        parts.tail.rotation.y = Math.sin(t * 4.5 + phase) * 0.38;
      }
      if (parts.armL && parts.armR) {
        parts.armL.rotation.x = Math.sin(t * 3.6 + phase) * 0.22;
        parts.armR.rotation.x = -Math.sin(t * 3.6 + phase) * 0.22;
      }
      if (!isFlyingWyvern && parts.legFL && parts.legFR) {
        parts.legFL.rotation.x = Math.sin(t * 2.8 + phase) * 0.14;
        parts.legFR.rotation.x = -Math.sin(t * 2.8 + phase) * 0.14;
      }
      break;
    }

    case 'flora': {
      const sway = Math.sin(t * 3.1 + phase);
      liftY = Math.abs(sway) * 0.08;
      parts.body.rotation.z = sway * 0.09;
      if (parts.petals) {
        parts.petals.rotation.y = t * 1.4 + phase;
        const bloom = 1 + Math.sin(t * 3.1 + phase) * 0.08;
        parts.petals.scale.set(bloom, 1, bloom);
      }
      if (parts.head) {
        parts.head.rotation.z = -sway * 0.12;
        parts.head.rotation.y = Math.cos(t * 2.0 + phase) * 0.18;
      }
      if (parts.armL && parts.armR) {
        parts.armL.rotation.z = Math.sin(t * 4.2 + phase) * 0.32;
        parts.armR.rotation.z = -Math.sin(t * 4.2 + phase + 0.5) * 0.32;
      }
      break;
    }

    case 'wolf_beast':
    case 'centaur': {
      const stride = Math.sin(t * 4.6 + phase);
      liftY = Math.abs(stride) * 0.09;
      if (parts.legFL && parts.legBR && parts.legFR && parts.legBL) {
        parts.legFL.rotation.x = stride * 0.28;
        parts.legBR.rotation.x = stride * 0.28;
        parts.legFR.rotation.x = -stride * 0.28;
        parts.legBL.rotation.x = -stride * 0.28;
      }
      if (parts.head) {
        parts.head.rotation.y = Math.sin(t * 2.2 + phase) * 0.2;
      }
      if (parts.tail) {
        parts.tail.rotation.y = Math.sin(t * 6.8 + phase) * 0.4;
      }
      if (parts.armL && parts.armR) {
        parts.armL.rotation.x = -stride * 0.22;
        parts.armR.rotation.x = stride * 0.22;
      }
      break;
    }

    case 'golem':
    case 'mech_cannon': {
      const march = Math.sin(t * 2.7 + phase);
      liftY = Math.abs(march) * 0.065;
      if (parts.torso) {
        parts.torso.rotation.y = march * 0.08;
      }
      if (parts.head) {
        parts.head.rotation.y = Math.sin(t * 1.6 + phase) * 0.26;
      }
      if (parts.armL && parts.armR) {
        parts.armL.rotation.x = march * 0.34;
        parts.armR.rotation.x = -march * 0.34;
      }
      if (parts.legFL && parts.legFR) {
        parts.legFL.rotation.x = -march * 0.22;
        parts.legFR.rotation.x = march * 0.22;
      }
      break;
    }

    case 'archdemon':
    case 'reaper':
    case 'cosmic_lord':
    default: {
      liftY = 0.18 + Math.sin(t * 2.8 + phase) * 0.13;
      parts.body.rotation.z = Math.sin(t * 1.7 + phase) * 0.05;
      if (parts.torso) {
        parts.torso.rotation.y = Math.sin(t * 1.5 + phase) * 0.12;
      }
      if (parts.head) {
        parts.head.rotation.y = Math.sin(t * 2.1 + phase + 0.4) * 0.18;
      }
      if (parts.orbs) {
        parts.orbs.forEach((orb, idx) => {
          const dir = idx === 0 ? -1 : 1;
          orb.position.y = 0.43 + Math.sin(t * 4.0 + phase + idx * Math.PI) * 0.14;
          orb.position.z = 0.08 + Math.cos(t * 3.0 + phase + idx * Math.PI) * 0.15;
          orb.rotation.x = t * 2.2 * dir;
          orb.rotation.y = t * 2.7;
        });
      }
      if (parts.cosmicRing) {
        parts.cosmicRing.rotation.z = t * 1.5;
        parts.cosmicRing.rotation.x = Math.sin(t * 1.3 + phase) * 0.32;
      }
      break;
    }
  }

  // Secondary Wings / Halo baseline
  if (parts.wingL && parts.wingR && parts.archetype !== 'spirit_bird' && parts.archetype !== 'seraph') {
    const wf = Math.sin(t * 5.2 + phase);
    parts.wingL.rotation.y = 0.2 + wf * 0.34;
    parts.wingR.rotation.y = -0.2 - wf * 0.34;
    parts.wingL.rotation.z = wf * 0.2;
    parts.wingR.rotation.z = -wf * 0.2;
  }
  if (parts.halo) {
    parts.halo.rotation.z = elapsed * 2.0;
    parts.halo.position.y = 2.18 + Math.sin(t * 3.5 + phase) * 0.06;
  }
  if (parts.weapon) {
    parts.weapon.rotation.x = 0.35 + Math.sin(t * 3.0 + phase) * 0.12;
  }
  if (parts.shield) {
    parts.shield.rotation.y = Math.sin(t * 2.4 + phase) * 0.1;
  }

  // ==================== 2. INDIVIDUAL 50-CHARACTER LIVING SIGNATURE HABITS ====================
  // Only play idle signature habit when not actively executing a combat lunge/skill
  if (actionKind === 'none' && hitProgress <= 0) {
    const cyclePos = (elapsed + phase * 0.91) % meta.quirkCycle;
    const q = cyclePos < meta.quirkWindow ? cyclePos / meta.quirkWindow : -1; // 0..1 during habit window
    const qSin = q >= 0 ? Math.sin(q * Math.PI) : 0;

    switch (parts.speciesId) {
      case 'aqua_drop': {
        // Curious tilt & forward peek!
        if (q >= 0) {
          parts.body.rotation.z += qSin * 0.32;
          shiftZ += qSin * 0.22;
          if (parts.head) parts.head.rotation.z += qSin * 0.35;
        }
        break;
      }
      case 'ember_newt': {
        // Little fiery sneeze: winds back then snaps head forward with a shake!
        if (q >= 0) {
          const snap = q < 0.45 ? -Math.sin((q / 0.45) * (Math.PI / 2)) * 0.35 : Math.sin(((q - 0.45) / 0.55) * Math.PI) * 0.55;
          if (parts.head) {
            parts.head.rotation.x += snap;
            parts.head.rotation.y += q > 0.5 ? Math.sin(q * 34) * 0.22 : 0;
          }
          liftY += q > 0.45 ? Math.sin(((q - 0.45) / 0.55) * Math.PI) * 0.16 : 0;
        }
        break;
      }
      case 'petal_sprite': {
        // Joyful fairy pirouette spin!
        if (q >= 0) {
          yawOffset += Math.sin(q * (Math.PI / 2)) * Math.PI * 2;
          liftY += qSin * 0.28;
          if (parts.armL && parts.armR) {
            parts.armL.rotation.z -= qSin * 0.6;
            parts.armR.rotation.z += qSin * 0.6;
          }
        }
        break;
      }
      case 'fang_pup': {
        // Playful puppy crouch + ultra-fast tail wag + paw scratch!
        parts.body.rotation.x += 0.08;
        if (parts.tail) parts.tail.rotation.y = Math.sin(elapsed * 16 + phase) * 0.62;
        if (q >= 0) {
          parts.body.rotation.x += qSin * 0.18;
          if (parts.legFL) parts.legFL.rotation.x = Math.sin(q * Math.PI * 6) * 0.55;
        }
        break;
      }
      case 'clay_doll': {
        // Ancient dogu stepped ritual poses (quantized robotic ticks!)
        const stepAngle = Math.floor(((elapsed + phase) * 1.8) % 4) * (Math.PI / 6) - Math.PI / 6;
        if (parts.head) parts.head.rotation.y = stepAngle;
        if (q >= 0 && parts.armL && parts.armR) {
          parts.armL.rotation.z = -qSin * 0.85;
          parts.armR.rotation.z = qSin * 0.85;
        }
        break;
      }
      case 'imp_spark': {
        // Mischievous zigzag float + mid-air backflip!
        shiftX += Math.sin(elapsed * 3.4 + phase) * 0.24;
        if (q >= 0) {
          parts.body.rotation.x = -q * Math.PI * 2;
          liftY += qSin * 0.42;
        }
        break;
      }
      case 'lantern_wisp': {
        // Eerie ghostly figure-8 drift + sudden sink & rise
        shiftX += Math.sin(elapsed * 1.6 + phase) * 0.34;
        if (q >= 0) {
          liftY += Math.cos(q * Math.PI * 2) * -0.18;
          yawOffset += Math.sin(q * Math.PI * 2) * 0.35;
        }
        break;
      }
      case 'shell_slime': {
        // Heavy knight helmet tips forward, then proudly braces sword & shield!
        if (q >= 0) {
          if (q < 0.5) {
            parts.body.rotation.x += Math.sin((q / 0.5) * Math.PI) * 0.38;
          } else {
            const brace = Math.sin(((q - 0.5) / 0.5) * Math.PI);
            liftY += brace * 0.2;
            if (parts.weapon) parts.weapon.rotation.x -= brace * 0.65;
            if (parts.shield) parts.shield.rotation.y += brace * 0.5;
          }
        }
        break;
      }
      case 'frost_iguana': {
        // Low reptile prowl + sudden icy full-body shiver
        if (q >= 0) {
          parts.body.rotation.z += Math.sin(q * Math.PI * 12) * 0.14 * qSin;
          if (parts.head) parts.head.rotation.z += Math.sin(q * Math.PI * 14) * 0.2 * qSin;
        }
        break;
      }
      case 'lantern_dolphin': {
        // Smooth ocean dolphin wave swimming + breaching flip!
        parts.body.rotation.x = Math.cos(t * 3.6 + phase) * 0.22;
        if (q >= 0) {
          liftY += qSin * 0.55;
          parts.body.rotation.x = q * Math.PI * 2;
        }
        break;
      }
      case 'iron_grizzly': {
        // Reassuring heavy bear stance -> rears up tall on hind legs to roar!
        if (q >= 0) {
          parts.body.rotation.x -= qSin * 0.52;
          liftY += qSin * 0.25;
          if (parts.head) parts.head.rotation.x -= qSin * 0.25;
        }
        break;
      }
      case 'gear_sentinel': {
        // Clockwork quantized ticking + wind-up 360 torso spin!
        const tick = Math.round(Math.sin(elapsed * 3.2 + phase) * 2) / 2;
        if (parts.head) parts.head.rotation.y = tick * 0.45;
        if (q >= 0 && parts.torso) {
          parts.torso.rotation.y = q * Math.PI * 2;
        }
        break;
      }
      case 'gargoyle_bat': {
        // Stone statue stillness, then frantic bat-wing flurry!
        if (q < 0) {
          liftY *= 0.25;
          if (parts.wingL && parts.wingR) {
            parts.wingL.rotation.y = 0.45;
            parts.wingR.rotation.y = -0.45;
          }
        } else {
          liftY += qSin * 0.48;
          shiftX += Math.sin(q * Math.PI * 2) * 0.3;
          if (parts.wingL && parts.wingR) {
            const fast = Math.sin(q * Math.PI * 10) * 0.65;
            parts.wingL.rotation.z = fast;
            parts.wingR.rotation.z = -fast;
          }
        }
        break;
      }
      case 'bone_swordsman': {
        // Agile fencer footwork back-and-forth + crisp cross-slash salute!
        shiftZ += Math.sin(t * 4.4 + phase) * 0.16;
        if (q >= 0 && parts.weapon) {
          parts.weapon.rotation.x = 0.35 + Math.sin(q * Math.PI * 4) * 0.95;
          parts.weapon.rotation.z = -0.25 + Math.cos(q * Math.PI * 4) * 0.65;
        }
        break;
      }
      case 'angel_gel': {
        // Floating angelic slime with fluttering wings & blissful mid-air spin!
        liftY += 0.22;
        if (q >= 0) {
          liftY += qSin * 0.35;
          yawOffset += Math.sin(q * Math.PI) * 0.65;
        }
        break;
      }
      case 'slime_fang': {
        // Wild feral side-to-side stalk + sudden snap-bite lunge feint!
        shiftX += Math.sin(t * 3.8 + phase) * 0.18;
        if (q >= 0) {
          shiftZ += qSin * 0.46;
          parts.body.rotation.x += qSin * 0.35;
        }
        break;
      }
      case 'flare_wyvern': {
        // Thermal updraft banking glide + skyward fire screech
        parts.body.rotation.z = Math.sin(t * 2.2 + phase) * 0.14;
        if (q >= 0) {
          liftY += qSin * 0.36;
          if (parts.head) parts.head.rotation.x -= qSin * 0.45;
        }
        break;
      }
      case 'dungeon_lobster': {
        // Crab/Lobster sideways scuttle + shield claw clack!
        shiftX += Math.sin(t * 3.2 + phase) * 0.26;
        if (q >= 0 && parts.armL && parts.armR) {
          const clack = Math.abs(Math.sin(q * Math.PI * 5)) * 0.65;
          parts.armL.rotation.x = -clack;
          parts.armR.rotation.x = -clack;
        }
        break;
      }
      case 'funky_toucan': {
        // Groove bird samba rhythm bounce, side-step & headbang!
        shiftX += Math.sin(t * 5.2 + phase) * 0.25;
        if (parts.head) parts.head.rotation.x = Math.sin(t * 10.4 + phase) * 0.28;
        if (q >= 0) {
          yawOffset += Math.sin(q * Math.PI * 2) * 0.75;
          liftY += Math.abs(Math.sin(q * Math.PI * 3)) * 0.3;
        }
        break;
      }
      case 'lucky_bag': {
        // Heavy treasure bag waddling left-right, then big proud jingle hop!
        parts.body.rotation.z = Math.sin(t * 3.4 + phase) * 0.18;
        if (q >= 0) {
          liftY += Math.abs(Math.sin(q * Math.PI * 2)) * 0.38;
          parts.body.scale.set(s * (1 + qSin * 0.14), s * (1 - qSin * 0.1), s * (1 + qSin * 0.14));
        }
        break;
      }
      case 'metal_sphere': {
        // Nervous high-speed metal slime darting side-to-side & twitch-scanning!
        yawOffset += Math.round(Math.sin(elapsed * 6.5 + phase)) * 0.35;
        if (q >= 0) {
          shiftX += Math.sin(q * Math.PI * 2) * 0.68;
          parts.body.scale.set(s * 1.12, s * 0.88, s * 1.12);
        }
        break;
      }
      case 'thunder_drake': {
        // High-voltage electric tremors & wing discharge!
        if (q >= 0) {
          shiftX += Math.sin(q * Math.PI * 22) * 0.06 * qSin;
          liftY += qSin * 0.26;
          if (parts.wingL && parts.wingR) {
            parts.wingL.rotation.y = -0.25 * qSin;
            parts.wingR.rotation.y = 0.25 * qSin;
          }
        }
        break;
      }
      case 'coatl_serpent': {
        // Mystical feathered serpent weaving a continuous aerial S-curve!
        shiftX += Math.sin(t * 2.8 + phase) * 0.32;
        parts.body.rotation.z = Math.cos(t * 2.8 + phase) * 0.18;
        yawOffset += Math.sin(t * 2.8 + phase) * 0.22;
        if (q >= 0) liftY += qSin * 0.35;
        break;
      }
      case 'panther_blade': {
        // Stealth predator crouch + razor-fast dash feint
        parts.body.position.y -= 0.06;
        if (q >= 0) {
          shiftZ += Math.sin(q * Math.PI) * 0.52;
          if (parts.weapon) parts.weapon.rotation.x += qSin * 0.9;
        }
        break;
      }
      case 'aegis_turtle': {
        // Immovable fortress hunkering down into armored shell guard!
        if (q >= 0) {
          parts.body.scale.set(s * (1 + qSin * 0.08), s * (1 - qSin * 0.22), s * (1 + qSin * 0.08));
          if (parts.head) parts.head.position.z = 0.05 - qSin * 0.18;
        } else if (parts.head) {
          parts.head.position.z = 0.05;
        }
        break;
      }
      case 'flame_archmage': {
        // Archmage levitating orbs high in a fiery invocation!
        if (q >= 0) {
          liftY += qSin * 0.28;
          if (parts.head) parts.head.rotation.x -= qSin * 0.32;
          if (parts.orbs) {
            parts.orbs.forEach((orb) => {
              orb.position.y += qSin * 0.42;
            });
          }
        }
        break;
      }
      case 'phantom_knight': {
        // Ominous Dullahan knight slow-scanning the battlefield & raising dread blade
        if (q >= 0) {
          if (parts.head) parts.head.rotation.y = Math.sin(q * Math.PI * 2) * 0.55;
          if (parts.weapon) parts.weapon.rotation.x -= qSin * 0.55;
        }
        break;
      }
      case 'king_aqua': {
        // Royal King Slime majestic high bounce & heavy belly-thump landing!
        if (q >= 0) {
          if (q < 0.6) {
            liftY += Math.sin((q / 0.6) * Math.PI) * 0.62;
          } else {
            const impact = Math.sin(((q - 0.6) / 0.4) * Math.PI);
            parts.body.scale.set(s * (1 + impact * 0.22), s * (1 - impact * 0.22), s * (1 + impact * 0.22));
          }
        }
        break;
      }
      case 'draco_professor': {
        // Scholarly double-nod ("hmm, indeed!") & thoughtful head tilt
        if (q >= 0 && parts.head) {
          if (q < 0.55) {
            parts.head.rotation.x += Math.abs(Math.sin((q / 0.55) * Math.PI * 2)) * 0.34;
          } else {
            parts.head.rotation.z += Math.sin(((q - 0.55) / 0.45) * Math.PI) * 0.32;
          }
        }
        break;
      }
      case 'void_shantak': {
        // Eldritch anti-gravity roll & eerie 90-degree neck twist!
        shiftX += Math.sin(t * 2.3 + phase) * 0.24;
        if (q >= 0) {
          if (parts.head) parts.head.rotation.z += Math.sin(q * Math.PI * 2) * 0.65;
          parts.body.rotation.z += qSin * 0.24;
        }
        break;
      }
      case 'big_fluff': {
        // Giant fluffy beast doing a full-body wet-dog fur shake!
        if (q >= 0) {
          const shake = Math.sin(q * Math.PI * 12) * 0.26 * qSin;
          parts.body.rotation.z += shake;
          if (parts.head) parts.head.rotation.z -= shake * 1.2;
        }
        break;
      }
      case 'sarge_centaur': {
        // Cavalry charger rearing up on hind legs & thrusting lance!
        if (q >= 0) {
          parts.body.rotation.x -= qSin * 0.44;
          liftY += qSin * 0.28;
          if (parts.legFL && parts.legFR) {
            parts.legFL.rotation.x = -qSin * 0.65;
            parts.legFR.rotation.x = -qSin * 0.5;
          }
          if (parts.weapon) parts.weapon.rotation.x -= qSin * 0.5;
        }
        break;
      }
      case 'black_wyrm': {
        // Dark wyrm figure-8 prowl & menacing wing-fold glare
        shiftX += Math.sin(t * 2.4 + phase) * 0.26;
        if (q >= 0) {
          shiftZ += qSin * 0.3;
          parts.body.rotation.x += qSin * 0.22;
        }
        break;
      }
      case 'velvet_baron': {
        // Aristocratic Rose Baron courtly knight bow & rapier flourish!
        if (q >= 0) {
          if (parts.torso) parts.torso.rotation.x += qSin * 0.38;
          if (parts.armR) parts.armR.rotation.z -= qSin * 0.65;
          if (parts.weapon) parts.weapon.rotation.z += qSin * 0.75;
        }
        break;
      }
      case 'gorgoma_witch': {
        // Ice Empress haughty head-back laugh & rapid frost-orb whirl!
        if (q >= 0) {
          parts.body.rotation.x -= qSin * 0.24;
          if (parts.head) parts.head.rotation.x -= qSin * 0.28;
          liftY += Math.abs(Math.sin(q * Math.PI * 4)) * 0.12;
        }
        break;
      }
      case 'necromancer_gema': {
        // Necromancer bowed trance -> sudden glowing head snap upward!
        if (parts.head) parts.head.rotation.x += 0.18;
        if (q >= 0) {
          if (parts.head) parts.head.rotation.x -= qSin * 0.48;
          liftY += qSin * 0.26;
        }
        break;
      }
      case 'golden_emperor_gel': {
        // Golden Emperor levitating spin & dazzling halo surge!
        liftY += 0.18;
        if (q >= 0) {
          yawOffset += q * Math.PI * 2;
          liftY += qSin * 0.32;
          if (parts.halo) parts.halo.scale.setScalar(1 + qSin * 0.35);
        } else if (parts.halo) {
          parts.halo.scale.setScalar(1);
        }
        break;
      }
      case 'white_dragon_king': {
        // Sacred White Dragon King majestic slow wing-spread & skyward blessing
        if (q >= 0) {
          liftY += qSin * 0.38;
          if (parts.head) parts.head.rotation.x -= qSin * 0.35;
          if (parts.wingL && parts.wingR) {
            parts.wingL.rotation.z = -0.35 * qSin;
            parts.wingR.rotation.z = 0.35 * qSin;
          }
        }
        break;
      }
      case 'warlord_lugius': {
        // Warlord intimidating ground stomp & overhead greatsword practice cleave!
        if (q >= 0) {
          if (parts.armR) parts.armR.rotation.x = -qSin * 1.15;
          if (parts.weapon) parts.weapon.rotation.x = 0.35 + qSin * 1.05;
          parts.body.rotation.x += qSin * 0.18;
        }
        break;
      }
      case 'kira_golem': {
        // Golden Mech God hydraulic crouch -> cannon lock-on deployment!
        if (q >= 0) {
          if (parts.torso) parts.torso.rotation.x += qSin * 0.22;
          if (parts.armL && parts.armR) {
            parts.armL.rotation.x = -qSin * 0.85;
            parts.armR.rotation.x = -qSin * 0.85;
          }
        }
        break;
      }
      case 'archfiend_bazuzu': {
        // Storm Archfiend high-speed lateral blitz hover!
        shiftX += Math.sin(t * 4.2 + phase) * 0.34;
        if (q >= 0) {
          liftY += qSin * 0.35;
          yawOffset += Math.sin(q * Math.PI * 2) * 0.5;
        }
        break;
      }
      case 'nox_puff': {
        // Cheeky mascot Nox mid-air barrel roll & teasing forward hop!
        if (q >= 0) {
          parts.body.rotation.z = q * Math.PI * 2;
          shiftZ += qSin * 0.32;
          liftY += qSin * 0.32;
        }
        break;
      }
      case 'celestia_roc': {
        // Seraphic Roc ascending in a column of grace with wide-open wings
        if (q >= 0) {
          liftY += qSin * 0.44;
          if (parts.wingL && parts.wingR) {
            parts.wingL.rotation.z = -0.45 * qSin;
            parts.wingR.rotation.z = 0.45 * qSin;
          }
        }
        break;
      }
      case 'pipi_star': {
        // Starlight idol cheerleader "Hooray! Hooray!" double jump & cute left-right pose!
        if (q >= 0) {
          liftY += Math.abs(Math.sin(q * Math.PI * 2)) * 0.42;
          parts.body.rotation.z = Math.sin(q * Math.PI * 2) * 0.28;
        }
        break;
      }
      case 'frost_emperor_zoma': {
        // Absolute-Zero Overlord stoic hover -> sudden cosmic ring overdrive pulse!
        if (q >= 0 && parts.cosmicRing) {
          parts.cosmicRing.rotation.z += q * Math.PI * 4;
          parts.cosmicRing.scale.setScalar(1 + qSin * 0.22);
          liftY += qSin * 0.25;
        } else if (parts.cosmicRing) {
          parts.cosmicRing.scale.setScalar(1);
        }
        break;
      }
      case 'ancient_titan_estark': {
        // Slumbering Titan deep heavy breath -> sudden awakening tremor & blade raise!
        if (q < 0) {
          if (parts.head) parts.head.rotation.x += 0.22;
        } else {
          if (parts.head) parts.head.rotation.x -= qSin * 0.45;
          if (parts.weapon) parts.weapon.rotation.x -= qSin * 0.8;
          shiftX += Math.sin(q * Math.PI * 16) * 0.05 * qSin;
        }
        break;
      }
      case 'lumina_puff': {
        // Genesis Spirit floating waltz arc & blessing twirl!
        shiftX += Math.sin(t * 2.5 + phase) * 0.25;
        liftY += 0.24;
        if (q >= 0) {
          yawOffset += q * Math.PI * 2;
          liftY += qSin * 0.34;
        }
        break;
      }
      case 'cheiron_prime': {
        // Divine Pegasus Centaur winged rear-up & skyward Excalibur salute!
        if (q >= 0) {
          parts.body.rotation.x -= qSin * 0.48;
          liftY += qSin * 0.42;
          if (parts.armR) parts.armR.rotation.x = -qSin * 1.1;
          if (parts.wingL && parts.wingR) {
            parts.wingL.rotation.z = -0.5 * qSin;
            parts.wingR.rotation.z = 0.5 * qSin;
          }
        }
        break;
      }
      case 'dragon_god_sovereign': {
        // Golden Dragon God Sovereign hovering majesty & full-wing sovereign roar!
        if (q >= 0) {
          liftY += qSin * 0.42;
          if (parts.head) parts.head.rotation.x -= qSin * 0.42;
          if (parts.torso) parts.torso.scale.setScalar(1 + qSin * 0.1);
        }
        break;
      }
      case 'dread_nova_lord': {
        // Final Boss Dread Nova Lord menacing levitation & reality-shaking blade stance!
        if (q >= 0) {
          liftY += qSin * 0.36;
          if (parts.weapon) {
            parts.weapon.rotation.x = 0.35 - qSin * 0.95;
            parts.weapon.rotation.z = -0.25 - qSin * 0.4;
          }
          if (parts.cosmicRing) parts.cosmicRing.rotation.y = q * Math.PI * 2;
        }
        break;
      }
      default:
        break;
    }
  }

  // ==================== 3. SEPARATED NORMAL ATTACK vs SKILL MOTIONS ====================
  if (actionKind !== 'none' && actionProgress > 0) {
    const p = actionProgress; // 0..1
    const arc = Math.sin(p * Math.PI);

    if (actionKind === 'basic') {
      // NORMAL ATTACK: Low, snappy forward sprint jab / headbutt tackle!
      shiftZ += arc * 1.95;
      liftY += Math.sin(p * Math.PI) * 0.16;
      parts.body.rotation.x += arc * 0.44;
      if (parts.weapon) {
        parts.weapon.rotation.x = 0.35 + arc * 1.15;
      } else if (parts.armR) {
        parts.armR.rotation.x = -arc * 1.1;
      }
    } else if (actionKind === 'skill_slash') {
      // SKILL (PHYSICAL/SWORD ART): Wind-up crouch -> High Aerial Leap + 360° Dynamic Spin Cleave!
      if (p < 0.22) {
        const crouch = Math.sin((p / 0.22) * (Math.PI / 2));
        parts.body.scale.set(s * (1 + crouch * 0.12), s * (1 - crouch * 0.18), s * (1 + crouch * 0.12));
        shiftZ -= crouch * 0.35;
      } else {
        const k = (p - 0.22) / 0.78;
        const jumpArc = Math.sin(k * Math.PI);
        shiftZ += jumpArc * 2.45;
        liftY += jumpArc * 1.25;
        yawOffset += k * Math.PI * 2;
        parts.body.rotation.x += Math.sin(k * Math.PI) * 0.55;
        if (parts.weapon) {
          parts.weapon.rotation.x = 0.35 + Math.sin(k * Math.PI) * 1.85;
        }
        if (parts.armR) parts.armR.rotation.x = -jumpArc * 1.35;
      }
    } else if (actionKind === 'skill_spell') {
      // SKILL (SPELL): No forward walk! High Arcane Levitation + Skyward Channeling Pose!
      liftY += arc * 1.05;
      parts.body.rotation.x -= arc * 0.28;
      yawOffset += Math.sin(p * Math.PI * 2) * 0.28;
      if (parts.head) parts.head.rotation.x -= arc * 0.38;
      if (parts.armL && parts.armR) {
        parts.armL.rotation.z = -arc * 0.95;
        parts.armR.rotation.z = arc * 0.95;
      }
      if (parts.wingL && parts.wingR) {
        parts.wingL.rotation.z = -arc * 0.6;
        parts.wingR.rotation.z = arc * 0.6;
      }
      if (parts.orbs) {
        parts.orbs.forEach((orb, idx) => {
          orb.position.y = 0.43 + arc * 0.55;
          orb.rotation.y += p * 12 * (idx === 0 ? 1 : -1);
        });
      }
    } else if (actionKind === 'skill_breath') {
      // SKILL (BREATH): Deep chest-inflating inhale -> Fierce forward roar exhale!
      if (p < 0.38) {
        const inhale = Math.sin((p / 0.38) * (Math.PI / 2));
        parts.body.rotation.x -= inhale * 0.35;
        parts.body.scale.set(s * (1 + inhale * 0.22), s * (1 + inhale * 0.16), s * (1 + inhale * 0.22));
        if (parts.head) parts.head.rotation.x -= inhale * 0.4;
      } else {
        const exhale = Math.sin(((p - 0.38) / 0.62) * Math.PI);
        shiftZ += exhale * 0.85;
        parts.body.rotation.x += exhale * 0.42;
        if (parts.head) {
          parts.head.rotation.x += exhale * 0.45;
          parts.head.rotation.y += Math.sin(p * 30) * 0.08 * exhale;
        }
      }
    } else if (actionKind === 'skill_support' || actionKind === 'skill_cover') {
      // SKILL (HEAL / BUFF / COVER): Graceful ascending blessing twirl or resolute shield stance!
      if (actionKind === 'skill_cover') {
        shiftZ += arc * 0.45;
        parts.body.scale.set(s * (1 + arc * 0.14), s * (1 - arc * 0.08), s * (1 + arc * 0.14));
        if (parts.shield) parts.shield.rotation.y += arc * 0.7;
      } else {
        liftY += arc * 0.75;
        yawOffset += p * Math.PI * 2;
      }
    }
  }

  // ==================== 4. HIT RECOIL & GUARD BRACE ====================
  if (hitProgress > 0) {
    const recoil = Math.sin(hitProgress * Math.PI * 3) * (1 - hitProgress) * 0.36;
    parts.body.rotation.x -= Math.sin(hitProgress * Math.PI) * 0.32;
    parts.body.rotation.z += recoil;
    shiftZ -= Math.sin(hitProgress * Math.PI) * 0.25;
    if (parts.shield) {
      parts.shield.rotation.y += Math.sin(hitProgress * Math.PI) * 0.45;
    }
  }

  return { liftY, shiftX, shiftZ, yawOffset };
}
