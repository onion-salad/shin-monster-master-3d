import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RANK_COLORS } from '../data/skillsAndTraits';
import { SPECIES_MAP } from '../data/speciesAndRecipes';
import { ElementType, MonsterInstance, MonsterSpecies, Rank, RigArchetype, Size } from '../types/game';

export type SceneMode = 'title' | 'draft' | 'party_hub' | 'synthesis' | 'arena' | 'codex' | 'result';
export type CameraPreset = 'auto' | 'wide' | 'closeup' | 'dramatic' | 'top';

export interface SceneUnitProp {
  uid: string;
  speciesId: string;
  nickname?: string;
  level?: number;
  rank?: Rank;
  size: Size;
  alive: boolean;
  hp?: number;
  maxHp?: number;
  covering?: boolean;
}

export interface FloatingPopupProp {
  id: string;
  uid: string;
  text: string;
  subText?: string;
  kind: 'damage' | 'crit' | 'weak' | 'heal' | 'block' | 'buff';
}

export interface ActiveVfxProp {
  id: string;
  actorUid?: string;
  targetUids?: string[];
  element?: ElementType;
  category?: string;
  cameraPhase?: 'actor' | 'target' | 'wide' | 'aura';
  isCrit?: boolean;
  popups?: FloatingPopupProp[];
}

interface MonsterScene3DProps {
  mode: SceneMode;
  cameraPreset?: CameraPreset;
  autoCameraCuts?: boolean;
  playerUnits?: SceneUnitProp[];
  enemyUnits?: SceneUnitProp[];
  showcaseSpeciesId?: string;
  showcaseSize?: Size;
  titleHeroIds?: string[];
  hubParty?: MonsterInstance[];
  focusedMonster?: MonsterInstance | null;
  focusedUid?: string;
  synthParents?: [string, string] | null;
  synthChildId?: string | null;
  synthChildSize?: Size;
  synthCeremonyKey?: number;
  activeVfx?: ActiveVfxProp | null;
  selectedTargetUid?: string;
  onSelectUnit?: (uid: string, side: 'player' | 'enemy') => void;
  isBossArena?: boolean;
  panelOpen?: boolean;
  className?: string;
}

interface MonsterAnimParts {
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

let sharedToonGrad: THREE.DataTexture | null = null;
export function getSharedToonGradient(): THREE.DataTexture {
  if (!sharedToonGrad) {
    const colors = new Uint8Array([
      75, 82, 110, 255,
      155, 162, 190, 255,
      230, 235, 248, 255,
      255, 255, 255, 255,
    ]);
    const tex = new THREE.DataTexture(colors, 4, 1, THREE.RGBAFormat);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.needsUpdate = true;
    sharedToonGrad = tex;
  }
  return sharedToonGrad;
}

function addOutlinedPart(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  pos: [number, number, number],
  rot?: [number, number, number],
  scale: [number, number, number] = [1, 1, 1],
  outlineThickness = 1.065
): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(...pos);
  if (rot) mesh.rotation.set(...rot);
  mesh.scale.set(...scale);
  mesh.castShadow = true;

  if (outlineThickness > 1) {
    const outMat = new THREE.MeshBasicMaterial({ color: 0x070b17, side: THREE.BackSide });
    const outline = new THREE.Mesh(geo, outMat);
    outline.scale.setScalar(outlineThickness);
    mesh.add(outline);
  }

  parent.add(mesh);
  return mesh;
}

function makePivot(parent: THREE.Object3D, x: number, y: number, z: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

export function buildProceduralMonster(
  species: MonsterSpecies,
  size: Size,
  toonGrad: THREE.DataTexture = getSharedToonGradient()
): THREE.Group {
  const root = new THREE.Group();
  const rig = species.rig;

  const makeMat = (hex: string, emissiveHex?: string) => {
    if ((rig.metallic ?? 0) > 0.65) {
      return new THREE.MeshStandardMaterial({
        color: hex,
        metalness: rig.metallic ?? 0.82,
        roughness: 0.18,
        emissive: emissiveHex ? new THREE.Color(emissiveHex) : new THREE.Color(0x000000),
        emissiveIntensity: emissiveHex ? 0.35 : 0,
      });
    }
    return new THREE.MeshToonMaterial({
      color: hex,
      gradientMap: toonGrad,
      emissive: emissiveHex ? new THREE.Color(emissiveHex) : new THREE.Color(0x000000),
      emissiveIntensity: emissiveHex ? 0.28 : 0,
    });
  };

  const matPrimary = makeMat(rig.primaryColor, rig.glowColor);
  const matSecondary = makeMat(rig.secondaryColor);
  const matAccent = makeMat(rig.accentColor, rig.glowColor);
  const matEyeWhite = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const matPupil = new THREE.MeshBasicMaterial({ color: rig.eyeColor });
  const matHighlight = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const matGold = new THREE.MeshStandardMaterial({ color: '#fbbf24', metalness: 0.85, roughness: 0.2 });
  const matSteel = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.88, roughness: 0.18 });

  const body = new THREE.Group();
  body.name = 'monsterBody';
  root.add(body);

  const baseScale = (rig.scale ?? 1.0) * (size === 'L' ? 1.42 : 1.0);
  const parts: MonsterAnimParts = {
    archetype: rig.archetype,
    baseScale,
    body,
    eyes: [],
  };

  const addEyes = (targetParent: THREE.Object3D, y: number, z: number, spread = 0.24, eyeRadius = 0.115) => {
    [-1, 1].forEach((dir) => {
      const ew = new THREE.Mesh(new THREE.SphereGeometry(eyeRadius, 14, 14), matEyeWhite);
      ew.position.set(dir * spread, y, z);
      ew.scale.set(1, 1.18, 0.58);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(eyeRadius * 0.64, 12, 12), matPupil);
      pupil.position.set(0, 0, eyeRadius * 0.55);
      const glint = new THREE.Mesh(new THREE.SphereGeometry(eyeRadius * 0.24, 8, 8), matHighlight);
      glint.position.set(dir * 0.025, eyeRadius * 0.22, eyeRadius * 0.92);
      ew.add(pupil);
      ew.add(glint);
      targetParent.add(ew);
      parts.eyes.push(ew);
    });
  };

  switch (rig.archetype) {
    case 'blob':
    case 'knight_blob': {
      const torso = makePivot(body, 0, 0.62, 0);
      parts.torso = torso;
      addOutlinedPart(torso, new THREE.SphereGeometry(0.68, 24, 20), matPrimary, [0, 0, 0], undefined, [1.08, 0.9, 1.04]);
      const tip = makePivot(torso, 0, 0.52, 0);
      parts.head = tip;
      addOutlinedPart(tip, new THREE.ConeGeometry(0.32, 0.5, 18), matPrimary, [0, 0.11, 0]);
      const smile = new THREE.Mesh(
        new THREE.TorusGeometry(0.17, 0.032, 8, 16, Math.PI),
        new THREE.MeshBasicMaterial({ color: 0xf43f5e })
      );
      smile.position.set(0, -0.1, 0.65);
      smile.rotation.z = Math.PI;
      torso.add(smile);
      addEyes(torso, 0.1, 0.63, 0.24, 0.125);
      if (rig.archetype === 'knight_blob') {
        addOutlinedPart(tip, new THREE.CylinderGeometry(0.46, 0.53, 0.26, 16), matSteel, [0, 0.0, 0]);
      }
      break;
    }

    case 'drake':
    case 'wyvern': {
      const torso = makePivot(body, 0, 0.78, 0);
      parts.torso = torso;
      addOutlinedPart(torso, new THREE.SphereGeometry(0.56, 20, 18), matPrimary, [0, 0, 0], undefined, [0.96, 1.18, 0.96]);
      addOutlinedPart(torso, new THREE.SphereGeometry(0.42, 16, 16), matSecondary, [0, -0.03, 0.2], undefined, [0.76, 0.98, 0.7], 1.0);

      const head = makePivot(torso, 0, 0.7, 0.12);
      parts.head = head;
      addOutlinedPart(head, new THREE.SphereGeometry(0.39, 18, 18), matPrimary, [0, 0, 0]);
      addOutlinedPart(head, new THREE.BoxGeometry(0.36, 0.24, 0.38), matPrimary, [0, -0.08, 0.28]);
      addEyes(head, 0.06, 0.33, 0.2, 0.098);

      const tail = makePivot(torso, 0, -0.25, -0.42);
      parts.tail = tail;
      addOutlinedPart(tail, new THREE.ConeGeometry(0.22, 0.88, 12), matPrimary, [0, -0.05, -0.24], [-1.1, 0, 0]);

      const armL = makePivot(torso, -0.46, 0.18, 0.15);
      const armR = makePivot(torso, 0.46, 0.18, 0.15);
      parts.armL = armL;
      parts.armR = armR;
      addOutlinedPart(armL, new THREE.ConeGeometry(0.12, 0.36, 10), matSecondary, [-0.08, -0.1, 0.12], [0.7, 0, 0.4]);
      addOutlinedPart(armR, new THREE.ConeGeometry(0.12, 0.36, 10), matSecondary, [0.08, -0.1, 0.12], [0.7, 0, -0.4]);

      const legFL = makePivot(body, -0.32, 0.32, 0.18);
      const legFR = makePivot(body, 0.32, 0.32, 0.18);
      parts.legFL = legFL;
      parts.legFR = legFR;
      addOutlinedPart(legFL, new THREE.SphereGeometry(0.22, 12, 12), matSecondary, [0, -0.12, 0], undefined, [0.9, 0.6, 1.3]);
      addOutlinedPart(legFR, new THREE.SphereGeometry(0.22, 12, 12), matSecondary, [0, -0.12, 0], undefined, [0.9, 0.6, 1.3]);
      break;
    }

    case 'spirit_bird':
    case 'seraph': {
      const torso = makePivot(body, 0, 1.05, 0);
      parts.torso = torso;
      addOutlinedPart(torso, new THREE.SphereGeometry(0.48, 20, 18), matPrimary, [0, 0, 0], undefined, [0.92, 1.16, 1.05]);

      const head = makePivot(torso, 0, 0.59, 0.12);
      parts.head = head;
      addOutlinedPart(head, new THREE.SphereGeometry(0.35, 18, 18), matSecondary, [0, 0, 0]);
      addOutlinedPart(head, new THREE.ConeGeometry(0.11, 0.3, 10), matGold, [0, -0.04, 0.34], [Math.PI / 2, 0, 0]);
      addOutlinedPart(head, new THREE.ConeGeometry(0.13, 0.46, 10), matAccent, [0, 0.34, -0.17], [-0.35, 0, 0]);
      addEyes(head, 0.04, 0.29, 0.18, 0.09);

      const wingL = makePivot(torso, -0.34, 0.2, -0.08);
      const wingR = makePivot(torso, 0.34, 0.2, -0.08);
      parts.wingL = wingL;
      parts.wingR = wingR;
      addOutlinedPart(wingL, new THREE.BoxGeometry(0.88, 0.46, 0.1), matPrimary, [-0.44, 0.02, 0], [0, 0, -0.28]);
      addOutlinedPart(wingL, new THREE.BoxGeometry(0.68, 0.28, 0.08), matSecondary, [-0.62, -0.2, -0.04], [0, 0, -0.14]);
      addOutlinedPart(wingR, new THREE.BoxGeometry(0.88, 0.46, 0.1), matPrimary, [0.44, 0.02, 0], [0, 0, 0.28]);
      addOutlinedPart(wingR, new THREE.BoxGeometry(0.68, 0.28, 0.08), matSecondary, [0.62, -0.2, -0.04], [0, 0, 0.14]);

      const tail = makePivot(torso, 0, -0.32, -0.36);
      parts.tail = tail;
      addOutlinedPart(tail, new THREE.BoxGeometry(0.44, 0.1, 0.52), matAccent, [0, 0, -0.2], [-0.35, 0, 0]);
      break;
    }

    case 'flora': {
      const torso = makePivot(body, 0, 0.58, 0);
      parts.torso = torso;
      addOutlinedPart(torso, new THREE.ConeGeometry(0.46, 0.96, 16), matSecondary, [0, 0, 0]);

      const petals = makePivot(torso, 0, 0.38, 0);
      parts.petals = petals;
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        addOutlinedPart(
          petals,
          new THREE.SphereGeometry(0.23, 12, 12),
          matPrimary,
          [Math.cos(ang) * 0.38, 0, Math.sin(ang) * 0.38],
          undefined,
          [1, 0.4, 1],
          1.03
        );
      }

      const head = makePivot(torso, 0, 0.66, 0);
      parts.head = head;
      addOutlinedPart(head, new THREE.SphereGeometry(0.39, 18, 18), matPrimary, [0, 0, 0]);
      addEyes(head, 0.02, 0.36, 0.17, 0.095);

      const armL = makePivot(torso, -0.36, 0.12, 0.08);
      const armR = makePivot(torso, 0.36, 0.12, 0.08);
      parts.armL = armL;
      parts.armR = armR;
      addOutlinedPart(armL, new THREE.SphereGeometry(0.18, 10, 10), matSecondary, [-0.14, 0, 0], [0, 0, 0.4], [1.4, 0.45, 0.8]);
      addOutlinedPart(armR, new THREE.SphereGeometry(0.18, 10, 10), matSecondary, [0.14, 0, 0], [0, 0, -0.4], [1.4, 0.45, 0.8]);
      break;
    }

    case 'wolf_beast': {
      const torso = makePivot(body, 0, 0.72, -0.05);
      parts.torso = torso;
      addOutlinedPart(torso, new THREE.SphereGeometry(0.55, 18, 18), matPrimary, [0, 0, 0], undefined, [0.96, 0.92, 1.26]);
      addOutlinedPart(torso, new THREE.DodecahedronGeometry(0.45), matSecondary, [0, 0.3, 0.19]);

      const head = makePivot(torso, 0, 0.46, 0.39);
      parts.head = head;
      addOutlinedPart(head, new THREE.SphereGeometry(0.41, 18, 18), matPrimary, [0, 0, 0]);
      [-1, 1].forEach((dir) => {
        addOutlinedPart(head, new THREE.ConeGeometry(0.14, 0.4, 8), matPrimary, [dir * 0.24, 0.36, -0.04], [0, 0, -dir * 0.2]);
      });
      addEyes(head, 0.06, 0.35, 0.18, 0.09);

      const tail = makePivot(torso, 0, 0.14, -0.58);
      parts.tail = tail;
      addOutlinedPart(tail, new THREE.ConeGeometry(0.16, 0.65, 10), matSecondary, [0, 0.18, -0.24], [-0.85, 0, 0]);

      const legFL = makePivot(body, -0.28, 0.52, 0.28);
      const legFR = makePivot(body, 0.28, 0.52, 0.28);
      const legBL = makePivot(body, -0.28, 0.52, -0.35);
      const legBR = makePivot(body, 0.28, 0.52, -0.35);
      parts.legFL = legFL;
      parts.legFR = legFR;
      parts.legBL = legBL;
      parts.legBR = legBR;
      addOutlinedPart(legFL, new THREE.CylinderGeometry(0.12, 0.1, 0.52, 10), matPrimary, [0, -0.24, 0]);
      addOutlinedPart(legFR, new THREE.CylinderGeometry(0.12, 0.1, 0.52, 10), matPrimary, [0, -0.24, 0]);
      addOutlinedPart(legBL, new THREE.CylinderGeometry(0.13, 0.1, 0.52, 10), matPrimary, [0, -0.24, 0]);
      addOutlinedPart(legBR, new THREE.CylinderGeometry(0.13, 0.1, 0.52, 10), matPrimary, [0, -0.24, 0]);
      break;
    }

    case 'centaur': {
      const horseBase = makePivot(body, 0, 0.72, -0.1);
      addOutlinedPart(horseBase, new THREE.BoxGeometry(0.74, 0.52, 1.12), matPrimary, [0, 0, 0]);

      const torso = makePivot(horseBase, 0, 0.5, 0.36);
      parts.torso = torso;
      addOutlinedPart(torso, new THREE.CylinderGeometry(0.32, 0.38, 0.68, 14), matSecondary, [0, 0, 0]);

      const head = makePivot(torso, 0, 0.5, 0.02);
      parts.head = head;
      addOutlinedPart(head, new THREE.SphereGeometry(0.33, 16, 16), matPrimary, [0, 0, 0]);
      addEyes(head, 0.02, 0.29, 0.15, 0.08);

      const armL = makePivot(torso, -0.4, 0.18, 0.05);
      const armR = makePivot(torso, 0.4, 0.18, 0.05);
      parts.armL = armL;
      parts.armR = armR;
      addOutlinedPart(armL, new THREE.CylinderGeometry(0.1, 0.09, 0.52, 10), matSecondary, [-0.08, -0.2, 0.06], [0.25, 0, 0.25]);
      addOutlinedPart(armR, new THREE.CylinderGeometry(0.1, 0.09, 0.52, 10), matSecondary, [0.08, -0.2, 0.06], [0.25, 0, -0.25]);

      const tail = makePivot(horseBase, 0, 0.1, -0.56);
      parts.tail = tail;
      addOutlinedPart(tail, new THREE.ConeGeometry(0.15, 0.62, 10), matAccent, [0, -0.15, -0.2], [-0.65, 0, 0]);

      const legFL = makePivot(body, -0.28, 0.64, 0.32);
      const legFR = makePivot(body, 0.28, 0.64, 0.32);
      const legBL = makePivot(body, -0.28, 0.64, -0.45);
      const legBR = makePivot(body, 0.28, 0.64, -0.45);
      parts.legFL = legFL;
      parts.legFR = legFR;
      parts.legBL = legBL;
      parts.legBR = legBR;
      addOutlinedPart(legFL, new THREE.CylinderGeometry(0.11, 0.09, 0.65, 10), matPrimary, [0, -0.31, 0]);
      addOutlinedPart(legFR, new THREE.CylinderGeometry(0.11, 0.09, 0.65, 10), matPrimary, [0, -0.31, 0]);
      addOutlinedPart(legBL, new THREE.CylinderGeometry(0.11, 0.09, 0.65, 10), matPrimary, [0, -0.31, 0]);
      addOutlinedPart(legBR, new THREE.CylinderGeometry(0.11, 0.09, 0.65, 10), matPrimary, [0, -0.31, 0]);
      break;
    }

    case 'golem':
    case 'mech_cannon': {
      const torso = makePivot(body, 0, 0.88, 0);
      parts.torso = torso;
      addOutlinedPart(torso, new THREE.BoxGeometry(0.96, 0.86, 0.74), matPrimary, [0, 0, 0]);

      const head = makePivot(torso, 0, 0.64, 0.05);
      parts.head = head;
      addOutlinedPart(head, new THREE.BoxGeometry(0.55, 0.45, 0.52), matSecondary, [0, 0, 0]);
      addEyes(head, 0.02, 0.27, 0.16, 0.085);

      const armL = makePivot(torso, -0.68, 0.28, 0.08);
      const armR = makePivot(torso, 0.68, 0.28, 0.08);
      parts.armL = armL;
      parts.armR = armR;
      addOutlinedPart(armL, new THREE.BoxGeometry(0.32, 0.74, 0.35), matSecondary, [0, -0.28, 0]);
      addOutlinedPart(armR, new THREE.BoxGeometry(0.32, 0.74, 0.35), matSecondary, [0, -0.28, 0]);

      const legFL = makePivot(body, -0.28, 0.48, 0);
      const legFR = makePivot(body, 0.28, 0.48, 0);
      parts.legFL = legFL;
      parts.legFR = legFR;
      addOutlinedPart(legFL, new THREE.BoxGeometry(0.34, 0.48, 0.42), matPrimary, [0, -0.22, 0]);
      addOutlinedPart(legFR, new THREE.BoxGeometry(0.34, 0.48, 0.42), matPrimary, [0, -0.22, 0]);

      if (rig.archetype === 'mech_cannon') {
        [-1, 1].forEach((dir) => {
          addOutlinedPart(torso, new THREE.CylinderGeometry(0.12, 0.14, 0.68, 12), matSteel, [dir * 0.4, 0.54, 0.22], [Math.PI / 3, 0, 0]);
        });
      }
      break;
    }

    case 'archdemon':
    case 'reaper':
    case 'cosmic_lord':
    default: {
      const torso = makePivot(body, 0, 0.85, 0);
      parts.torso = torso;
      addOutlinedPart(torso, new THREE.ConeGeometry(0.58, 1.16, 16), matPrimary, [0, -0.2, 0]);
      addOutlinedPart(torso, new THREE.SphereGeometry(0.46, 18, 18), matSecondary, [0, 0.27, 0], undefined, [1.2, 0.85, 0.9]);

      const head = makePivot(torso, 0, 0.77, 0.06);
      parts.head = head;
      addOutlinedPart(head, new THREE.SphereGeometry(0.36, 18, 18), matPrimary, [0, 0, 0]);
      addEyes(head, 0.02, 0.33, 0.15, 0.085);

      parts.orbs = [];
      [-1, 1].forEach((dir) => {
        const orbPivot = makePivot(torso, dir * 0.62, 0.43, 0.08);
        addOutlinedPart(orbPivot, new THREE.DodecahedronGeometry(0.26), matAccent, [0, 0, 0]);
        parts.orbs!.push(orbPivot);
      });

      if (rig.archetype === 'cosmic_lord') {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.96, 0.05, 10, 32),
          new THREE.MeshBasicMaterial({ color: rig.accentColor })
        );
        ring.position.set(0, 0.4, -0.25);
        torso.add(ring);
        parts.cosmicRing = ring;
      }
      break;
    }
  }

  const headMount = parts.head ?? body;
  const headBaseY = parts.head ? 0.34 : 1.92;

  if (rig.hasCrown) {
    addOutlinedPart(headMount, new THREE.CylinderGeometry(0.27, 0.2, 0.23, 7), matGold, [0, headBaseY, 0]);
  }
  if (rig.hasHorns) {
    [-1, 1].forEach((dir) => {
      addOutlinedPart(
        headMount,
        new THREE.ConeGeometry(0.1, 0.45, 10),
        matGold,
        [dir * 0.26, headBaseY - 0.04, 0.02],
        [0.2, 0, -dir * 0.45]
      );
    });
  }
  if (rig.hasWings && !parts.wingL && !parts.wingR) {
    const wingMount = parts.torso ?? body;
    const wy = parts.torso ? 0.32 : 1.15;
    const wingL = makePivot(wingMount, -0.3, wy, -0.2);
    const wingR = makePivot(wingMount, 0.3, wy, -0.2);
    parts.wingL = wingL;
    parts.wingR = wingR;
    addOutlinedPart(wingL, new THREE.BoxGeometry(0.82, 0.48, 0.08), matAccent, [-0.4, 0.06, 0], [0, 0.22, -0.28]);
    addOutlinedPart(wingR, new THREE.BoxGeometry(0.82, 0.48, 0.08), matAccent, [0.4, 0.06, 0], [0, -0.22, 0.28]);
  }
  if (rig.hasBlade) {
    const swordParent = parts.armR ?? parts.torso ?? body;
    const swordGroup = new THREE.Group();
    if (parts.armR) {
      swordGroup.position.set(0.1, -0.24, 0.22);
    } else if (parts.torso) {
      swordGroup.position.set(0.72, 0.15, 0.28);
    } else {
      swordGroup.position.set(0.72, 0.95, 0.28);
    }
    swordGroup.rotation.set(0.35, 0, -0.25);
    addOutlinedPart(swordGroup, new THREE.BoxGeometry(0.09, 0.98, 0.18), matSteel, [0, 0.46, 0]);
    addOutlinedPart(swordGroup, new THREE.BoxGeometry(0.35, 0.09, 0.14), matGold, [0, 0, 0]);
    swordParent.add(swordGroup);
    parts.weapon = swordGroup;
  }
  if (rig.hasShield) {
    const shieldParent = parts.armL ?? parts.torso ?? body;
    const shieldPivot = new THREE.Group();
    if (parts.armL) {
      shieldPivot.position.set(-0.14, -0.2, 0.24);
    } else if (parts.torso) {
      shieldPivot.position.set(-0.68, 0.12, 0.28);
    } else {
      shieldPivot.position.set(-0.68, 0.92, 0.28);
    }
    addOutlinedPart(shieldPivot, new THREE.CylinderGeometry(0.39, 0.33, 0.1, 6), matGold, [0, 0, 0], [Math.PI / 2, 0, 0.3]);
    shieldParent.add(shieldPivot);
    parts.shield = shieldPivot;
  }
  if (rig.hasHalo) {
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.35, 0.045, 10, 28),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    halo.position.set(0, 2.18, 0);
    halo.rotation.x = Math.PI / 2;
    body.add(halo);
    parts.halo = halo;
  }

  body.scale.setScalar(baseScale);
  root.userData.animParts = parts;

  // Ground contact shadow circle
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.72 * baseScale, 24),
    new THREE.MeshBasicMaterial({ color: 0x020617, transparent: true, opacity: 0.48 })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  shadowDisc.name = 'shadowDisc';
  root.add(shadowDisc);

  if (size === 'L') {
    const lRing = new THREE.Mesh(
      new THREE.RingGeometry(0.88, 1.08, 32),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide, transparent: true, opacity: 0.78 })
    );
    lRing.rotation.x = -Math.PI / 2;
    lRing.position.y = 0.03;
    root.add(lRing);
  }

  // Focus selection ring under monster
  const focusRing = new THREE.Mesh(
    new THREE.RingGeometry(0.76 * baseScale, 0.94 * baseScale, 32),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
  );
  focusRing.rotation.x = -Math.PI / 2;
  focusRing.position.y = 0.035;
  focusRing.name = 'focusRing';
  focusRing.visible = false;
  root.add(focusRing);

  const coverDome = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.18 * baseScale, 1),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      wireframe: true,
      transparent: true,
      opacity: 0.58,
    })
  );
  coverDome.position.y = 0.95 * baseScale;
  coverDome.name = 'coverDome';
  coverDome.visible = false;
  root.add(coverDome);

  return root;
}

function animateMonsterParts(
  parts: MonsterAnimParts,
  t: number,
  phase: number,
  attackProgress: number,
  hitProgress: number
): number {
  const s = parts.baseScale;
  let liftY = 0;

  // Periodic natural eye blink across all monsters!
  const blinkCycle = (t * 0.85 + phase * 1.37) % 4.2;
  const blinkScaleY = blinkCycle > 4.04 ? 0.12 : 1.18;
  for (let i = 0; i < parts.eyes.length; i++) {
    parts.eyes[i].scale.y = blinkScaleY;
  }

  // Reset baseline body transform before applying archetype motion
  parts.body.scale.set(s, s, s);
  parts.body.rotation.set(0, 0, 0);

  switch (parts.archetype) {
    case 'blob':
    case 'knight_blob': {
      // Bouncy jelly squash-and-stretch + joyful hop + wiggling tip!
      const bounceWave = Math.sin(t * 4.4 + phase);
      const jump = Math.max(0, bounceWave);
      liftY = jump * 0.24;
      const squash = 1 - jump * 0.12 + (bounceWave < 0 ? bounceWave * 0.08 : 0);
      const stretch = 1 + jump * 0.18 + (bounceWave < 0 ? bounceWave * 0.1 : 0);
      parts.body.scale.set(s * squash, s * stretch, s * squash);
      parts.body.rotation.z = Math.sin(t * 2.2 + phase) * 0.07;
      if (parts.head) {
        parts.head.rotation.z = Math.sin(t * 5.2 + phase + 0.6) * 0.22;
        parts.head.rotation.x = Math.cos(t * 3.6 + phase) * 0.12;
      }
      break;
    }

    case 'spirit_bird':
    case 'seraph': {
      // Full airborne hovering + energetic wing flapping + tail feather pitch
      const flap = Math.sin(t * 7.4 + phase);
      liftY = 0.24 + Math.sin(t * 3.7 + phase) * 0.16;
      if (parts.wingL) {
        parts.wingL.rotation.z = flap * 0.58 - 0.12;
        parts.wingL.rotation.y = Math.cos(t * 7.4 + phase) * 0.22;
      }
      if (parts.wingR) {
        parts.wingR.rotation.z = -flap * 0.58 + 0.12;
        parts.wingR.rotation.y = -Math.cos(t * 7.4 + phase) * 0.22;
      }
      if (parts.head) {
        parts.head.rotation.x = Math.sin(t * 3.7 + phase + 0.8) * 0.12;
        parts.head.rotation.y = Math.sin(t * 1.9 + phase) * 0.18;
      }
      if (parts.tail) {
        parts.tail.rotation.x = Math.sin(t * 3.7 + phase) * 0.22;
      }
      parts.body.rotation.x = Math.sin(t * 2.5 + phase) * 0.06;
      break;
    }

    case 'drake':
    case 'wyvern': {
      // Fierce dragon breathing + tail whip + head scan + claw flex + wing flap
      const breath = Math.sin(t * 3.4 + phase);
      liftY = Math.max(0, breath) * 0.1;
      if (parts.torso) {
        parts.torso.scale.set(1 + breath * 0.04, 1 + breath * 0.03, 1 + breath * 0.04);
        parts.torso.rotation.x = breath * 0.06;
      }
      if (parts.head) {
        parts.head.rotation.y = Math.sin(t * 2.1 + phase) * 0.24;
        parts.head.rotation.x = -0.06 + Math.sin(t * 3.4 + phase + 0.7) * 0.12;
      }
      if (parts.tail) {
        parts.tail.rotation.y = Math.sin(t * 4.6 + phase) * 0.42;
        parts.tail.rotation.x = Math.cos(t * 2.8 + phase) * 0.12;
      }
      if (parts.armL && parts.armR) {
        parts.armL.rotation.x = Math.sin(t * 3.8 + phase) * 0.25;
        parts.armR.rotation.x = -Math.sin(t * 3.8 + phase) * 0.25;
      }
      if (parts.legFL && parts.legFR) {
        parts.legFL.rotation.x = Math.sin(t * 2.8 + phase) * 0.14;
        parts.legFR.rotation.x = -Math.sin(t * 2.8 + phase) * 0.14;
      }
      break;
    }

    case 'flora': {
      // Spinning flower collar + rhythmic dance sway + leaf-hand wave!
      const sway = Math.sin(t * 3.2 + phase);
      liftY = Math.abs(sway) * 0.09;
      parts.body.rotation.z = sway * 0.1;
      if (parts.petals) {
        parts.petals.rotation.y = t * 1.45 + phase;
        const bloom = 1 + Math.sin(t * 3.2 + phase) * 0.08;
        parts.petals.scale.set(bloom, 1, bloom);
      }
      if (parts.head) {
        parts.head.rotation.z = -sway * 0.14;
        parts.head.rotation.y = Math.cos(t * 2.1 + phase) * 0.2;
      }
      if (parts.armL && parts.armR) {
        parts.armL.rotation.z = Math.sin(t * 4.4 + phase) * 0.35;
        parts.armR.rotation.z = -Math.sin(t * 4.4 + phase + 0.6) * 0.35;
      }
      break;
    }

    case 'wolf_beast':
    case 'centaur': {
      // Agile prancing gait + alert head tracking + energetic tail wag!
      const stride = Math.sin(t * 4.8 + phase);
      liftY = Math.abs(stride) * 0.1;
      if (parts.legFL && parts.legBR && parts.legFR && parts.legBL) {
        parts.legFL.rotation.x = stride * 0.32;
        parts.legBR.rotation.x = stride * 0.32;
        parts.legFR.rotation.x = -stride * 0.32;
        parts.legBL.rotation.x = -stride * 0.32;
      }
      if (parts.torso) {
        parts.torso.rotation.x = Math.cos(t * 4.8 + phase) * 0.06;
      }
      if (parts.head) {
        parts.head.rotation.y = Math.sin(t * 2.3 + phase) * 0.24;
        parts.head.rotation.x = Math.sin(t * 3.6 + phase) * 0.1;
      }
      if (parts.tail) {
        parts.tail.rotation.y = Math.sin(t * 7.2 + phase) * 0.45;
      }
      if (parts.armL && parts.armR) {
        parts.armL.rotation.x = -stride * 0.26;
        parts.armR.rotation.x = stride * 0.26;
      }
      break;
    }

    case 'golem':
    case 'mech_cannon': {
      // Heavy mechanical power stomp + hydraulic torso pump + radar head scan + arm swing
      const march = Math.sin(t * 2.8 + phase);
      liftY = Math.abs(march) * 0.07;
      if (parts.torso) {
        parts.torso.position.y = 0.88 + Math.sin(t * 5.6 + phase) * 0.045;
        parts.torso.rotation.y = march * 0.09;
      }
      if (parts.head) {
        parts.head.rotation.y = Math.sin(t * 1.7 + phase) * 0.32;
      }
      if (parts.armL && parts.armR) {
        parts.armL.rotation.x = march * 0.38;
        parts.armR.rotation.x = -march * 0.38;
      }
      if (parts.legFL && parts.legFR) {
        parts.legFL.rotation.x = -march * 0.24;
        parts.legFR.rotation.x = march * 0.24;
      }
      break;
    }

    case 'archdemon':
    case 'reaper':
    case 'cosmic_lord':
    default: {
      // Sinister levitation + orbiting shoulder crystals + gyroscopic cosmic ring
      liftY = 0.18 + Math.sin(t * 2.9 + phase) * 0.14;
      parts.body.rotation.z = Math.sin(t * 1.8 + phase) * 0.06;
      if (parts.torso) {
        parts.torso.rotation.y = Math.sin(t * 1.6 + phase) * 0.14;
      }
      if (parts.head) {
        parts.head.rotation.y = Math.sin(t * 2.2 + phase + 0.5) * 0.22;
        parts.head.rotation.x = Math.cos(t * 2.7 + phase) * 0.09;
      }
      if (parts.orbs) {
        parts.orbs.forEach((orb, idx) => {
          const dir = idx === 0 ? -1 : 1;
          orb.position.y = 0.43 + Math.sin(t * 4.2 + phase + idx * Math.PI) * 0.14;
          orb.position.z = 0.08 + Math.cos(t * 3.1 + phase + idx * Math.PI) * 0.16;
          orb.rotation.x = t * 2.2 * dir;
          orb.rotation.y = t * 2.8;
        });
      }
      if (parts.cosmicRing) {
        parts.cosmicRing.rotation.z = t * 1.6;
        parts.cosmicRing.rotation.x = Math.sin(t * 1.4 + phase) * 0.35;
      }
      break;
    }
  }

  // Secondary accessory motions (Wings on dragons/demons, Weapons, Shields, Halos)
  if (parts.wingL && parts.wingR && parts.archetype !== 'spirit_bird' && parts.archetype !== 'seraph') {
    const wf = Math.sin(t * 5.2 + phase);
    parts.wingL.rotation.y = 0.2 + wf * 0.36;
    parts.wingR.rotation.y = -0.2 - wf * 0.36;
    parts.wingL.rotation.z = wf * 0.22;
    parts.wingR.rotation.z = -wf * 0.22;
  }

  if (parts.weapon) {
    const slashSwing = attackProgress > 0 ? Math.sin(attackProgress * Math.PI) * 1.45 : 0;
    parts.weapon.rotation.x = 0.35 + Math.sin(t * 3.2 + phase) * 0.14 + slashSwing;
  }

  if (parts.shield) {
    const guardBrace = hitProgress > 0 ? Math.sin(hitProgress * Math.PI) * 0.45 : 0;
    parts.shield.rotation.y = Math.sin(t * 2.6 + phase) * 0.12 + guardBrace;
  }

  if (parts.halo) {
    parts.halo.rotation.z = t * 2.0;
    parts.halo.position.y = 2.18 + Math.sin(t * 3.6 + phase) * 0.06;
  }

  // Attack forward pitch & Hit recoil flinch!
  if (attackProgress > 0) {
    parts.body.rotation.x += Math.sin(attackProgress * Math.PI) * 0.34;
  }
  if (hitProgress > 0) {
    const recoil = Math.sin(hitProgress * Math.PI * 3) * (1 - hitProgress) * 0.36;
    parts.body.rotation.x -= Math.sin(hitProgress * Math.PI) * 0.32;
    parts.body.rotation.z += recoil;
  }

  return liftY;
}

function buildPedestal(colorHex = 0x38bdf8, radius = 1.05): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius * 1.16, 0.24, 24),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.55, roughness: 0.35 })
  );
  base.position.y = 0.12;
  base.receiveShadow = true;
  g.add(base);

  const glowRing = new THREE.Mesh(
    new THREE.RingGeometry(radius * 0.78, radius * 0.96, 32),
    new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
  );
  glowRing.rotation.x = -Math.PI / 2;
  glowRing.position.y = 0.25;
  g.add(glowRing);
  return g;
}

interface ScreenOverlayLabel {
  uid: string;
  side?: 'player' | 'enemy';
  name: string;
  level?: number;
  rank?: Rank;
  hp?: number;
  maxHp?: number;
  alive: boolean;
  covering?: boolean;
  x: number;
  y: number;
  visible: boolean;
}

interface ActiveFloatingPop extends FloatingPopupProp {
  createdAt: number;
}

export const MonsterScene3D: React.FC<MonsterScene3DProps> = ({
  mode,
  cameraPreset = 'auto',
  autoCameraCuts = true,
  playerUnits = [],
  enemyUnits = [],
  showcaseSpeciesId,
  showcaseSize = 'S',
  titleHeroIds = ['dread_nova_lord', 'cheiron_prime', 'lumina_puff'],
  hubParty = [],
  focusedMonster = null,
  focusedUid,
  synthParents = null,
  synthChildId = null,
  synthChildSize = 'S',
  synthCeremonyKey = 0,
  activeVfx = null,
  selectedTargetUid,
  onSelectUnit,
  isBossArena = false,
  panelOpen = true,
  className = '',
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [unitOverlays, setUnitOverlays] = useState<ScreenOverlayLabel[]>([]);
  const [floatingPops, setFloatingPops] = useState<ActiveFloatingPop[]>([]);

  const livePropsRef = useRef({
    mode,
    cameraPreset,
    autoCameraCuts,
    focusedUid,
    panelOpen,
    isBossArena,
    selectedTargetUid,
  });
  livePropsRef.current = {
    mode,
    cameraPreset,
    autoCameraCuts,
    focusedUid,
    panelOpen,
    isBossArena,
    selectedTargetUid,
  };

  const sceneRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    monstersGroup: THREE.Group;
    pedestalsGroup: THREE.Group;
    vfxGroup: THREE.Group;
    outerRing: THREE.Mesh;
    innerRing: THREE.Mesh;
    rimLight: THREE.PointLight;
    floorMat: THREE.MeshStandardMaterial;
    unitMeshes: Map<
      string,
      {
        group: THREE.Group;
        basePos: THREE.Vector3;
        baseRotY: number;
        phase: number;
        alive: boolean;
        headHeight: number;
        meta: { name: string; level?: number; rank?: Rank; side?: 'player' | 'enemy'; hp?: number; maxHp?: number; covering?: boolean };
      }
    >;
    camRig: {
      currentPos: THREE.Vector3;
      currentLook: THREE.Vector3;
      targetPos: THREE.Vector3;
      targetLook: THREE.Vector3;
      orbitYaw: number;
      orbitPitch: number;
      zoomScale: number;
      isDragging: boolean;
      lastPointerX: number;
      lastPointerY: number;
      shakeAmount: number;
      cutMode: 'none' | 'actor' | 'target' | 'aura' | 'intro' | 'synth';
      cutUid?: string;
      cutUntil: number;
    };
    animState: {
      lungeUid?: string;
      lungeStart?: number;
      hitUids: Map<string, number>;
      hopUid?: string;
      hopStart?: number;
      synthStart?: number;
      vfxParticles: { mesh: THREE.Mesh; vel: THREE.Vector3; life: number }[];
    };
  } | null>(null);

  useEffect(() => {
    const ctx = sceneRef.current;
    if (!ctx) return;
    ctx.camRig.orbitYaw = 0;
    ctx.camRig.orbitPitch = 0;
    ctx.camRig.zoomScale = 1.0;
    if (mode === 'arena') {
      ctx.camRig.cutMode = 'intro';
      ctx.camRig.cutUntil = performance.now() + 1050;
    }
  }, [mode, cameraPreset]);

  useEffect(() => {
    const ctx = sceneRef.current;
    if (!ctx) return;
    const targetKey =
      mode === 'draft' || mode === 'codex' || mode === 'result'
        ? 'showcase'
        : focusedUid;
    if (targetKey) {
      ctx.animState.hopUid = targetKey;
      ctx.animState.hopStart = performance.now();
    }
  }, [focusedUid, showcaseSpeciesId, mode]);

  useEffect(() => {
    const ctx = sceneRef.current;
    if (!ctx || !synthCeremonyKey) return;
    ctx.animState.synthStart = performance.now();
    ctx.camRig.cutMode = 'synth';
    ctx.camRig.cutUntil = performance.now() + 1500;
    ctx.camRig.shakeAmount = 0.22;

    for (let i = 0; i < 36; i++) {
      const pMesh = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.18),
        new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xfbbf24 : 0x38bdf8 })
      );
      pMesh.position.set(0, 1.3, 0.2);
      const ang = (i / 36) * Math.PI * 2;
      const spd = 0.08 + Math.random() * 0.16;
      const vel = new THREE.Vector3(Math.cos(ang) * spd, Math.random() * 0.22 + 0.04, Math.sin(ang) * spd);
      ctx.vfxGroup.add(pMesh);
      ctx.animState.vfxParticles.push({ mesh: pMesh, vel, life: 1.35 });
    }
  }, [synthCeremonyKey]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#081126');
    scene.fog = new THREE.FogExp2('#081126', 0.018);

    // Slightly wider FOV (50deg) + backed-up camera distances so full arena & parties breathe comfortably!
    const camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 180);
    camera.position.set(0, 6.2, 13.8);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x1e1b4b, 1.35);
    scene.add(hemi);

    const dirLight = new THREE.DirectionalLight(0xfffbeb, 1.75);
    dirLight.position.set(6, 13, 9);
    dirLight.castShadow = true;
    scene.add(dirLight);

    const rimLight = new THREE.PointLight(0x38bdf8, 2.6, 36);
    rimLight.position.set(-7, 6.0, -7);
    scene.add(rimLight);

    const warmFill = new THREE.PointLight(0xfbbf24, 1.4, 28);
    warmFill.position.set(7, 4.5, 6);
    scene.add(warmFill);

    const floorMat = new THREE.MeshStandardMaterial({
      color: '#172554',
      roughness: 0.72,
      metalness: 0.2,
    });
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(16.5, 17.5, 0.7, 56), floorMat);
    floor.position.y = -0.35;
    floor.receiveShadow = true;
    scene.add(floor);

    const midGridRing = new THREE.Mesh(
      new THREE.RingGeometry(6.6, 6.75, 48),
      new THREE.MeshBasicMaterial({ color: 0x60a5fa, side: THREE.DoubleSide, transparent: true, opacity: 0.28 })
    );
    midGridRing.rotation.x = -Math.PI / 2;
    midGridRing.position.y = 0.012;
    scene.add(midGridRing);

    const outerRing = new THREE.Mesh(
      new THREE.RingGeometry(11.4, 11.9, 56),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.5 })
    );
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = 0.016;
    scene.add(outerRing);

    const innerRing = new THREE.Mesh(
      new THREE.RingGeometry(3.2, 3.42, 6),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide, transparent: true, opacity: 0.45 })
    );
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.y = 0.02;
    scene.add(innerRing);

    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      if (Math.sin(ang) > 0.62) continue;
      const px = Math.cos(ang) * 13.8;
      const pz = Math.sin(ang) * 13.8;
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.5, 0.64, 5.2, 12),
        new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.78 })
      );
      pillar.position.set(px, 2.5, pz);
      scene.add(pillar);

      const archCap = new THREE.Mesh(
        new THREE.BoxGeometry(1.45, 0.38, 1.45),
        new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.7 })
      );
      archCap.position.set(px, 5.15, pz);
      scene.add(archCap);

      const flame = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.36),
        new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xfbbf24 : 0x38bdf8 })
      );
      flame.position.set(px, 5.75, pz);
      scene.add(flame);
    }

    const starCount = 150;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      starPositions[i * 3] = (Math.random() - 0.5) * 30;
      starPositions[i * 3 + 1] = Math.random() * 9 + 0.4;
      starPositions[i * 3 + 2] = (Math.random() - 0.5) * 30;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0x93c5fd,
      size: 0.15,
      transparent: true,
      opacity: 0.65,
    });
    const manaPoints = new THREE.Points(starGeo, starMat);
    scene.add(manaPoints);

    const pedestalsGroup = new THREE.Group();
    const monstersGroup = new THREE.Group();
    const vfxGroup = new THREE.Group();
    scene.add(pedestalsGroup);
    scene.add(monstersGroup);
    scene.add(vfxGroup);

    const stateObj = {
      scene,
      camera,
      renderer,
      monstersGroup,
      pedestalsGroup,
      vfxGroup,
      outerRing,
      innerRing,
      rimLight,
      floorMat,
      unitMeshes: new Map<
        string,
        {
          group: THREE.Group;
          basePos: THREE.Vector3;
          baseRotY: number;
          phase: number;
          alive: boolean;
          headHeight: number;
          meta: { name: string; level?: number; rank?: Rank; side?: 'player' | 'enemy'; hp?: number; maxHp?: number; covering?: boolean };
        }
      >(),
      camRig: {
        currentPos: new THREE.Vector3(0, 6.2, 13.8),
        currentLook: new THREE.Vector3(0, 1.0, 0),
        targetPos: new THREE.Vector3(0, 6.2, 13.8),
        targetLook: new THREE.Vector3(0, 1.0, 0),
        orbitYaw: 0,
        orbitPitch: 0,
        zoomScale: 1.0,
        isDragging: false,
        lastPointerX: 0,
        lastPointerY: 0,
        shakeAmount: 0,
        cutMode: 'none' as 'none' | 'actor' | 'target' | 'aura' | 'intro' | 'synth',
        cutUid: undefined as string | undefined,
        cutUntil: 0,
      },
      animState: {
        lungeUid: undefined as string | undefined,
        lungeStart: undefined as number | undefined,
        hitUids: new Map<string, number>(),
        hopUid: undefined as string | undefined,
        hopStart: undefined as number | undefined,
        synthStart: undefined as number | undefined,
        vfxParticles: [] as { mesh: THREE.Mesh; vel: THREE.Vector3; life: number }[],
      },
    };
    sceneRef.current = stateObj;

    const dom = renderer.domElement;
    const onPointerDown = (e: PointerEvent) => {
      stateObj.camRig.isDragging = true;
      stateObj.camRig.lastPointerX = e.clientX;
      stateObj.camRig.lastPointerY = e.clientY;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!stateObj.camRig.isDragging) return;
      const dx = e.clientX - stateObj.camRig.lastPointerX;
      const dy = e.clientY - stateObj.camRig.lastPointerY;
      stateObj.camRig.lastPointerX = e.clientX;
      stateObj.camRig.lastPointerY = e.clientY;
      stateObj.camRig.orbitYaw -= dx * 0.0075;
      stateObj.camRig.orbitPitch = THREE.MathUtils.clamp(
        stateObj.camRig.orbitPitch + dy * 0.005,
        -0.38,
        0.55
      );
    };
    const onPointerUp = () => {
      stateObj.camRig.isDragging = false;
    };
    const onWheel = (e: WheelEvent) => {
      stateObj.camRig.zoomScale = THREE.MathUtils.clamp(
        stateObj.camRig.zoomScale + e.deltaY * 0.0008,
        0.6,
        1.85
      );
    };

    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: true });

    let animFrameId = 0;
    const clock = new THREE.Clock();
    let lastOverlaySync = 0;

    const animate = () => {
      animFrameId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.elapsedTime;
      const now = performance.now();
      const props = livePropsRef.current;
      const isMobile = (container.clientWidth || window.innerWidth) < 768;
      // Frame monsters comfortably in the upper unobstructed viewport when drawer is open
      const verticalDrawerBias = props.panelOpen ? (isMobile ? -1.05 : -0.42) : 0.0;

      innerRing.rotation.z = elapsed * 0.35;
      manaPoints.rotation.y = elapsed * 0.05;

      if (stateObj.camRig.cutMode !== 'none' && now > stateObj.camRig.cutUntil) {
        stateObj.camRig.cutMode = 'none';
      }

      // Backed-up, spacious CameraDirector presets across every mode (mobile & desktop)
      const basePos = new THREE.Vector3(0, 6.2, 13.8);
      const baseLook = new THREE.Vector3(0, 1.05 + verticalDrawerBias, 0);

      if (props.mode === 'title') {
        const ang = elapsed * 0.28;
        const rad = isMobile ? 11.8 : 9.6;
        basePos.set(Math.sin(ang) * rad, isMobile ? 3.85 : 3.4, Math.cos(ang) * rad);
        baseLook.set(0, 0.95 - (isMobile ? 0.55 : 0.15), 0);
      } else if (props.mode === 'draft' || props.mode === 'codex' || props.mode === 'result') {
        const hasSingle = stateObj.unitMeshes.has('showcase');
        if (hasSingle) {
          const dist =
            props.cameraPreset === 'closeup'
              ? isMobile ? 6.2 : 5.2
              : props.cameraPreset === 'wide'
              ? isMobile ? 9.8 : 8.2
              : isMobile ? 7.8 : 6.4;
          const sway = Math.sin(elapsed * 0.55) * 0.95;
          basePos.set(sway, isMobile ? 2.95 : 2.55, dist);
          baseLook.set(0, 0.95 + verticalDrawerBias * 0.85, 0);
        } else {
          // Squad 4-monster preview in draft
          basePos.set(Math.sin(elapsed * 0.3) * 0.95, isMobile ? 4.4 : 3.8, isMobile ? 13.4 : 10.6);
          baseLook.set(0, 0.85 + verticalDrawerBias * 0.9, 0);
        }
      } else if (props.mode === 'synthesis') {
        if (stateObj.camRig.cutMode === 'synth') {
          basePos.set(Math.sin(elapsed * 3.2) * 1.8, 2.9, isMobile ? 6.8 : 5.8);
          baseLook.set(0, 1.15 + verticalDrawerBias * 0.6, 0.4);
        } else if (props.cameraPreset === 'closeup') {
          basePos.set(0, 2.9, isMobile ? 7.2 : 6.0);
          baseLook.set(0, 1.1 + verticalDrawerBias * 0.7, 0.4);
        } else {
          basePos.set(Math.sin(elapsed * 0.35) * 1.25, isMobile ? 4.3 : 3.7, isMobile ? 11.8 : 9.6);
          baseLook.set(0, 0.95 + verticalDrawerBias * 0.85, -0.1);
        }
      } else if (props.mode === 'party_hub') {
        const focusEntry = props.focusedUid ? stateObj.unitMeshes.get(props.focusedUid) : undefined;
        if (props.cameraPreset === 'closeup' && focusEntry) {
          basePos.set(
            focusEntry.basePos.x + Math.sin(elapsed * 0.4) * 0.55,
            2.75,
            focusEntry.basePos.z + (isMobile ? 6.6 : 5.5)
          );
          baseLook.set(focusEntry.basePos.x, 1.0 + verticalDrawerBias * 0.75, focusEntry.basePos.z);
        } else if (props.cameraPreset === 'dramatic') {
          basePos.set(-4.8, 3.3, isMobile ? 10.8 : 8.8);
          baseLook.set(0.2, 0.95 + verticalDrawerBias * 0.8, 0);
        } else if (props.cameraPreset === 'top') {
          basePos.set(0, 11.2, isMobile ? 9.6 : 8.2);
          baseLook.set(0, 0.5 + verticalDrawerBias * 0.7, 0);
        } else {
          // Spacious formation view showing all 4 pedestals & full bodies clearly!
          const biasX = focusEntry ? focusEntry.basePos.x * 0.2 : 0;
          basePos.set(biasX + Math.sin(elapsed * 0.28) * 0.7, isMobile ? 4.35 : 3.75, isMobile ? 12.8 : 10.2);
          baseLook.set(biasX * 0.4, 0.85 + verticalDrawerBias * 0.9, 0.15);
        }
      } else if (props.mode === 'arena') {
        const cut = props.autoCameraCuts ? stateObj.camRig.cutMode : 'none';
        const cutEntry = stateObj.camRig.cutUid ? stateObj.unitMeshes.get(stateObj.camRig.cutUid) : undefined;

        if (cut === 'intro') {
          basePos.set(4.5, 4.1, isMobile ? 7.8 : 6.4);
          baseLook.set(1.1, 1.1 + verticalDrawerBias * 0.45, -2.4);
        } else if (cut === 'actor' && cutEntry) {
          const isPlayerSide = cutEntry.meta.side === 'player';
          const offsetZ = isPlayerSide ? (isMobile ? 6.2 : 5.2) : (isMobile ? 6.4 : 5.4);
          const offsetX = isPlayerSide ? 2.0 : -2.0;
          basePos.set(cutEntry.basePos.x + offsetX, 2.95, cutEntry.basePos.z + offsetZ);
          baseLook.set(cutEntry.basePos.x, 1.05 + verticalDrawerBias * 0.5, cutEntry.basePos.z);
        } else if (cut === 'target' && cutEntry) {
          basePos.set(cutEntry.basePos.x * 0.6 + 2.4, 3.5, cutEntry.basePos.z + (isMobile ? 8.0 : 6.8));
          baseLook.set(cutEntry.basePos.x, 1.0 + verticalDrawerBias * 0.55, cutEntry.basePos.z);
        } else if (cut === 'aura') {
          basePos.set(-2.2, 3.3, isMobile ? 9.6 : 8.2);
          baseLook.set(-1.4, 1.1 + verticalDrawerBias * 0.5, 2.4);
        } else if (props.cameraPreset === 'closeup') {
          basePos.set(-3.8, 3.5, isMobile ? 10.6 : 9.0);
          baseLook.set(0.5, 1.0 + verticalDrawerBias * 0.65, -0.6);
        } else if (props.cameraPreset === 'dramatic') {
          const orbit = Math.sin(elapsed * 0.35) * 2.8;
          basePos.set(-5.2 + orbit, 3.9, isMobile ? 12.2 : 10.4);
          baseLook.set(0.3, 0.95 + verticalDrawerBias * 0.7, -0.4);
        } else if (props.cameraPreset === 'top') {
          basePos.set(0, 14.2, isMobile ? 11.4 : 9.8);
          baseLook.set(0, 0.3 + verticalDrawerBias * 0.6, 0);
        } else {
          // Wide tactical DQM arena camera: full 4v4 battlefield & animations clearly in frame!
          basePos.set(
            -1.6 + Math.sin(elapsed * 0.24) * 0.85,
            isMobile ? 7.1 : 5.9,
            isMobile ? 15.8 : 13.2
          );
          baseLook.set(0.1, 0.8 + verticalDrawerBias * 0.9, -0.3);
        }
      }

      const offset = basePos.clone().sub(baseLook);
      offset.multiplyScalar(stateObj.camRig.zoomScale);
      if (stateObj.camRig.orbitYaw !== 0 || stateObj.camRig.orbitPitch !== 0) {
        const spherical = new THREE.Spherical().setFromVector3(offset);
        spherical.theta += stateObj.camRig.orbitYaw;
        spherical.phi = THREE.MathUtils.clamp(spherical.phi - stateObj.camRig.orbitPitch, 0.25, 1.48);
        offset.setFromSpherical(spherical);
      }
      stateObj.camRig.targetPos.copy(baseLook).add(offset);
      stateObj.camRig.targetLook.copy(baseLook);

      const smooth = 1 - Math.exp(-6.8 * dt);
      stateObj.camRig.currentPos.lerp(stateObj.camRig.targetPos, smooth);
      stateObj.camRig.currentLook.lerp(stateObj.camRig.targetLook, smooth);

      if (stateObj.camRig.shakeAmount > 0.002) {
        const sx = (Math.random() - 0.5) * stateObj.camRig.shakeAmount;
        const sy = (Math.random() - 0.5) * stateObj.camRig.shakeAmount;
        camera.position.set(
          stateObj.camRig.currentPos.x + sx,
          stateObj.camRig.currentPos.y + sy,
          stateObj.camRig.currentPos.z
        );
        stateObj.camRig.shakeAmount *= 0.86;
      } else {
        camera.position.copy(stateObj.camRig.currentPos);
      }
      camera.lookAt(stateObj.camRig.currentLook);

      // Animate Every Monster with Full Articulated Motions!
      stateObj.unitMeshes.forEach((entry, uid) => {
        const { group, basePos: uPos, baseRotY, phase, alive } = entry;
        if (!alive) {
          group.scale.lerp(new THREE.Vector3(0.01, 0.01, 0.01), 0.14);
          group.position.y = THREE.MathUtils.lerp(group.position.y, -0.4, 0.12);
          return;
        }
        group.scale.lerp(new THREE.Vector3(1, 1, 1), 0.16);

        let attackProgress = 0;
        let lungeZ = 0;
        let lungeX = 0;
        let hopY = 0;
        let extraSpinY = 0;

        if (stateObj.animState.lungeUid === uid && stateObj.animState.lungeStart) {
          const ldt = (now - stateObj.animState.lungeStart) / 440;
          if (ldt < 1) {
            attackProgress = ldt;
            const thrust = Math.sin(ldt * Math.PI) * 1.85;
            lungeX = Math.sin(baseRotY) * thrust;
            lungeZ = Math.cos(baseRotY) * thrust;
            hopY += Math.sin(ldt * Math.PI) * 0.36;
          }
        }

        let hitProgress = 0;
        const hitStart = stateObj.animState.hitUids.get(uid);
        if (hitStart) {
          const hdt = (now - hitStart) / 420;
          if (hdt < 1) {
            hitProgress = hdt;
          } else {
            stateObj.animState.hitUids.delete(uid);
          }
        }

        if (stateObj.animState.hopUid === uid && stateObj.animState.hopStart) {
          const hdt = (now - stateObj.animState.hopStart) / 480;
          if (hdt < 1) {
            hopY += Math.sin(hdt * Math.PI) * 0.55;
            extraSpinY += Math.sin(hdt * Math.PI) * 0.35;
          }
        }

        if (uid === 'synth_child' && stateObj.animState.synthStart) {
          const sdt = (now - stateObj.animState.synthStart) / 1100;
          if (sdt < 1) {
            hopY += Math.sin(sdt * Math.PI) * 1.1;
            extraSpinY += (1 - sdt) * Math.PI * 3;
          }
        }

        // Run articulated limb/wing/tail/squash/blink motion rig!
        const animParts = group.userData.animParts as MonsterAnimParts | undefined;
        let rigLiftY = 0;
        if (animParts) {
          rigLiftY = animateMonsterParts(animParts, elapsed, phase, attackProgress, hitProgress);
          animParts.body.position.y = rigLiftY;
        }

        // Scale ground shadow dynamically as monster hops/flies
        const shadowDisc = group.getObjectByName('shadowDisc');
        if (shadowDisc) {
          const sFactor = Math.max(0.55, 1 - (rigLiftY + hopY) * 0.25);
          shadowDisc.scale.set(sFactor, sFactor, 1);
        }

        group.position.set(uPos.x + lungeX, uPos.y + hopY, uPos.z + lungeZ);

        if (uid === 'showcase') {
          group.rotation.y = elapsed * 0.6 + extraSpinY;
        } else {
          group.rotation.y = baseRotY + Math.sin(elapsed * 1.5 + phase) * 0.05 + extraSpinY;
        }

        const focusRing = group.getObjectByName('focusRing');
        if (focusRing) {
          const isFocused =
            (props.focusedUid && props.focusedUid === uid) ||
            (props.selectedTargetUid && props.selectedTargetUid === uid);
          focusRing.visible = Boolean(isFocused);
          if (isFocused) focusRing.rotation.z = elapsed * 2.2;
        }

        const dome = group.getObjectByName('coverDome');
        if (dome && dome.visible) {
          dome.rotation.y = elapsed * 1.8;
          dome.rotation.x = elapsed * 0.9;
        }
      });

      for (let i = stateObj.animState.vfxParticles.length - 1; i >= 0; i--) {
        const p = stateObj.animState.vfxParticles[i];
        p.mesh.position.add(p.vel);
        p.mesh.rotation.x += 0.14;
        p.mesh.rotation.y += 0.16;
        p.life -= 0.035;
        p.mesh.scale.setScalar(Math.max(0.01, p.life));
        if (p.life <= 0) {
          vfxGroup.remove(p.mesh);
          stateObj.animState.vfxParticles.splice(i, 1);
        }
      }

      renderer.render(scene, camera);

      if (now - lastOverlaySync > 50) {
        lastOverlaySync = now;
        const w = container.clientWidth || window.innerWidth;
        const h = container.clientHeight || window.innerHeight;
        const nextLabels: ScreenOverlayLabel[] = [];

        if (props.mode === 'arena' || props.mode === 'party_hub' || props.mode === 'synthesis') {
          stateObj.unitMeshes.forEach((entry, uid) => {
            const worldHead = entry.group.position.clone().add(new THREE.Vector3(0, entry.headHeight, 0));
            const projected = worldHead.project(camera);
            const visible = projected.z < 1 && projected.z > -1;
            const sx = (projected.x * 0.5 + 0.5) * w;
            const sy = (-projected.y * 0.5 + 0.5) * h;
            nextLabels.push({
              uid,
              side: entry.meta.side,
              name: entry.meta.name,
              level: entry.meta.level,
              rank: entry.meta.rank,
              hp: entry.meta.hp,
              maxHp: entry.meta.maxHp,
              alive: entry.alive,
              covering: entry.meta.covering,
              x: sx,
              y: sy,
              visible,
            });
          });
        }
        setUnitOverlays(nextLabels);
      }
    };
    animate();

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);
    const resizeObs = new ResizeObserver(handleResize);
    resizeObs.observe(container);

    return () => {
      cancelAnimationFrame(animFrameId);
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('wheel', onWheel);
      window.removeEventListener('resize', handleResize);
      resizeObs.disconnect();
      renderer.dispose();
    };
  }, []);

  useEffect(() => {
    const ctx = sceneRef.current;
    if (!ctx) return;

    const bgHex =
      mode === 'arena' && isBossArena
        ? '#1a0926'
        : mode === 'synthesis'
        ? '#0d1033'
        : '#08142c';
    ctx.scene.background = new THREE.Color(bgHex);
    ctx.scene.fog = new THREE.FogExp2(bgHex, 0.018);
    ctx.floorMat.color.set(
      mode === 'arena' && isBossArena ? '#2e1065' : mode === 'synthesis' ? '#1e1b4b' : '#172554'
    );
    ctx.rimLight.color.set(mode === 'arena' && isBossArena ? 0xf43f5e : mode === 'synthesis' ? 0xc084fc : 0x38bdf8);

    ctx.monstersGroup.clear();
    ctx.pedestalsGroup.clear();
    ctx.unitMeshes.clear();

    const toon = getSharedToonGradient();

    if (mode === 'title') {
      titleHeroIds.slice(0, 3).forEach((sid, idx) => {
        const sp = SPECIES_MAP[sid];
        if (!sp) return;
        const x = idx === 0 ? 0 : idx === 1 ? -2.6 : 2.6;
        const z = idx === 0 ? 0.6 : -1.0;
        const ped = buildPedestal(idx === 0 ? 0xfbbf24 : 0x38bdf8, idx === 0 ? 1.25 : 0.95);
        ped.position.set(x, 0, z);
        ctx.pedestalsGroup.add(ped);

        const mesh = buildProceduralMonster(sp, 'S', toon);
        const pos = new THREE.Vector3(x, 0.25, z);
        mesh.position.copy(pos);
        ctx.monstersGroup.add(mesh);
        ctx.unitMeshes.set(`hero_${idx}`, {
          group: mesh,
          basePos: pos,
          baseRotY: idx === 1 ? 0.25 : idx === 2 ? -0.25 : 0,
          phase: idx * 1.9,
          alive: true,
          headHeight: 2.3,
          meta: { name: sp.name, rank: sp.rank },
        });
      });
    } else if (mode === 'draft' || mode === 'codex' || mode === 'result') {
      if (showcaseSpeciesId && SPECIES_MAP[showcaseSpeciesId]) {
        const sp = SPECIES_MAP[showcaseSpeciesId];
        const ped = buildPedestal(0xfbbf24, showcaseSize === 'L' ? 1.45 : 1.15);
        ctx.pedestalsGroup.add(ped);

        const mesh = buildProceduralMonster(sp, showcaseSize, toon);
        const pos = new THREE.Vector3(0, 0.25, 0);
        mesh.position.copy(pos);
        ctx.monstersGroup.add(mesh);
        ctx.unitMeshes.set('showcase', {
          group: mesh,
          basePos: pos,
          baseRotY: 0,
          phase: 0.4,
          alive: true,
          headHeight: showcaseSize === 'L' ? 2.9 : 2.25,
          meta: { name: sp.name, rank: sp.rank },
        });
      } else if (hubParty.length > 0) {
        const count = hubParty.length;
        hubParty.forEach((mon, idx) => {
          const sp = SPECIES_MAP[mon.speciesId];
          if (!sp) return;
          const x = (idx - (count - 1) / 2) * 2.35;
          const ped = buildPedestal(0x38bdf8, 0.9);
          ped.position.set(x, 0, 0);
          ctx.pedestalsGroup.add(ped);

          const mesh = buildProceduralMonster(sp, mon.size, toon);
          const pos = new THREE.Vector3(x, 0.25, 0);
          ctx.monstersGroup.add(mesh);
          ctx.unitMeshes.set(mon.uid, {
            group: mesh,
            basePos: pos,
            baseRotY: 0,
            phase: idx * 1.45,
            alive: true,
            headHeight: 2.2,
            meta: { name: mon.nickname, level: mon.level, rank: sp.rank },
          });
        });
      }
    } else if (mode === 'party_hub') {
      const isFocusedInMain = !focusedMonster || hubParty.some((m) => m.uid === focusedMonster.uid);
      if (!isFocusedInMain && focusedMonster) {
        const sp = SPECIES_MAP[focusedMonster.speciesId];
        if (sp) {
          const ped = buildPedestal(0x38bdf8, focusedMonster.size === 'L' ? 1.35 : 1.05);
          ped.position.set(0, 0, 0.5);
          ctx.pedestalsGroup.add(ped);

          const mesh = buildProceduralMonster(sp, focusedMonster.size, toon);
          const pos = new THREE.Vector3(0, 0.25, 0.5);
          ctx.monstersGroup.add(mesh);
          ctx.unitMeshes.set(focusedMonster.uid, {
            group: mesh,
            basePos: pos,
            baseRotY: 0,
            phase: 0.7,
            alive: true,
            headHeight: focusedMonster.size === 'L' ? 2.85 : 2.25,
            meta: { name: focusedMonster.nickname, level: focusedMonster.level, rank: sp.rank },
          });
        }
      } else {
        const count = hubParty.length;
        hubParty.forEach((mon, idx) => {
          const sp = SPECIES_MAP[mon.speciesId];
          if (!sp) return;
          const spacing = count >= 4 ? 2.25 : 2.5;
          const x = (idx - (count - 1) / 2) * spacing;
          const z = idx === 1 || idx === 2 ? 0.3 : -0.2;
          const ped = buildPedestal(focusedUid === mon.uid ? 0xfbbf24 : 0x38bdf8, mon.size === 'L' ? 1.25 : 0.88);
          ped.position.set(x, 0, z);
          ctx.pedestalsGroup.add(ped);

          const mesh = buildProceduralMonster(sp, mon.size, toon);
          const pos = new THREE.Vector3(x, 0.25, z);
          ctx.monstersGroup.add(mesh);
          ctx.unitMeshes.set(mon.uid, {
            group: mesh,
            basePos: pos,
            baseRotY: (idx - (count - 1) / 2) * -0.14,
            phase: idx * 1.6,
            alive: true,
            headHeight: mon.size === 'L' ? 2.8 : 2.2,
            meta: { name: mon.nickname, level: mon.level, rank: sp.rank },
          });
        });
      }
    } else if (mode === 'synthesis') {
      const pedL = buildPedestal(0x38bdf8, 0.95);
      pedL.position.set(-2.75, 0, -0.8);
      ctx.pedestalsGroup.add(pedL);

      const pedR = buildPedestal(0xf43f5e, 0.95);
      pedR.position.set(2.75, 0, -0.8);
      ctx.pedestalsGroup.add(pedR);

      const pedC = buildPedestal(0xfbbf24, 1.25);
      pedC.position.set(0, 0.2, 0.55);
      ctx.pedestalsGroup.add(pedC);

      if (synthParents) {
        synthParents.forEach((pid, idx) => {
          if (!pid || !SPECIES_MAP[pid]) return;
          const sp = SPECIES_MAP[pid];
          const mesh = buildProceduralMonster(sp, 'S', toon);
          const x = idx === 0 ? -2.75 : 2.75;
          const pos = new THREE.Vector3(x, 0.25, -0.8);
          ctx.monstersGroup.add(mesh);
          ctx.unitMeshes.set(`synth_p_${idx}`, {
            group: mesh,
            basePos: pos,
            baseRotY: idx === 0 ? 0.42 : -0.42,
            phase: idx * 2.1,
            alive: true,
            headHeight: 2.2,
            meta: { name: idx === 0 ? `親1: ${sp.name}` : `親2: ${sp.name}`, rank: sp.rank },
          });
        });
      }

      if (synthChildId && SPECIES_MAP[synthChildId]) {
        const sp = SPECIES_MAP[synthChildId];
        const mesh = buildProceduralMonster(sp, synthChildSize, toon);
        const pos = new THREE.Vector3(0, 0.45, 0.55);
        ctx.monstersGroup.add(mesh);
        ctx.unitMeshes.set('synth_child', {
          group: mesh,
          basePos: pos,
          baseRotY: 0,
          phase: 1.1,
          alive: true,
          headHeight: synthChildSize === 'L' ? 2.95 : 2.35,
          meta: { name: `誕生候補: ${sp.name}`, rank: sp.rank },
        });
      }
    } else if (mode === 'arena') {
      const pCount = playerUnits.length;
      playerUnits.forEach((u, idx) => {
        const sp = SPECIES_MAP[u.speciesId];
        if (!sp) return;
        const mesh = buildProceduralMonster(sp, u.size, toon);
        const x = -2.2 + (idx - (pCount - 1) / 2) * 2.05;
        const z = 2.9 + (idx % 2) * 0.55;
        const pos = new THREE.Vector3(x, 0, z);
        const dome = mesh.getObjectByName('coverDome');
        if (dome) dome.visible = Boolean(u.covering && u.alive);
        ctx.monstersGroup.add(mesh);
        ctx.unitMeshes.set(u.uid, {
          group: mesh,
          basePos: pos,
          baseRotY: Math.PI * 0.88,
          phase: idx * 1.5,
          alive: u.alive,
          headHeight: u.size === 'L' ? 2.85 : 2.15,
          meta: {
            name: u.nickname ?? sp.name,
            level: u.level,
            rank: sp.rank,
            side: 'player',
            hp: u.hp,
            maxHp: u.maxHp,
            covering: u.covering,
          },
        });
      });

      const eCount = enemyUnits.length;
      enemyUnits.forEach((u, idx) => {
        const sp = SPECIES_MAP[u.speciesId];
        if (!sp) return;
        const mesh = buildProceduralMonster(sp, u.size, toon);
        const x = 1.95 + (idx - (eCount - 1) / 2) * 2.15;
        const z = -2.9 - (idx % 2) * 0.55;
        const pos = new THREE.Vector3(x, 0, z);
        const dome = mesh.getObjectByName('coverDome');
        if (dome) dome.visible = Boolean(u.covering && u.alive);
        ctx.monstersGroup.add(mesh);
        ctx.unitMeshes.set(u.uid, {
          group: mesh,
          basePos: pos,
          baseRotY: -Math.PI * 0.14,
          phase: 0.8 + idx * 1.7,
          alive: u.alive,
          headHeight: u.size === 'L' ? 2.95 : 2.25,
          meta: {
            name: u.nickname ?? sp.name,
            level: u.level,
            rank: sp.rank,
            side: 'enemy',
            hp: u.hp,
            maxHp: u.maxHp,
            covering: u.covering,
          },
        });
      });
    }
  }, [
    mode,
    titleHeroIds,
    showcaseSpeciesId,
    showcaseSize,
    hubParty,
    focusedMonster,
    focusedUid,
    synthParents,
    synthChildId,
    synthChildSize,
    playerUnits,
    enemyUnits,
    isBossArena,
  ]);

  useEffect(() => {
    const ctx = sceneRef.current;
    if (!ctx || !activeVfx) return;

    const now = performance.now();
    if (activeVfx.actorUid) {
      ctx.animState.lungeUid = activeVfx.actorUid;
      ctx.animState.lungeStart = now;
    }

    // Trigger hit recoil flinch on damaged targets!
    if (
      activeVfx.targetUids &&
      activeVfx.category !== 'heal' &&
      activeVfx.category !== 'buff' &&
      activeVfx.category !== 'aura'
    ) {
      for (const tUid of activeVfx.targetUids) {
        if (tUid !== activeVfx.actorUid) {
          ctx.animState.hitUids.set(tUid, now);
        }
      }
    }

    if (livePropsRef.current.autoCameraCuts) {
      if (activeVfx.cameraPhase === 'aura') {
        ctx.camRig.cutMode = 'aura';
        ctx.camRig.cutUntil = now + 950;
      } else if (activeVfx.cameraPhase === 'actor' && activeVfx.actorUid) {
        ctx.camRig.cutMode = 'actor';
        ctx.camRig.cutUid = activeVfx.actorUid;
        ctx.camRig.cutUntil = now + 450;
      } else if (activeVfx.targetUids && activeVfx.targetUids.length === 1) {
        ctx.camRig.cutMode = 'target';
        ctx.camRig.cutUid = activeVfx.targetUids[0];
        ctx.camRig.cutUntil = now + 620;
      } else if (activeVfx.actorUid && (!activeVfx.targetUids || activeVfx.targetUids.length > 1)) {
        ctx.camRig.cutMode = 'actor';
        ctx.camRig.cutUid = activeVfx.actorUid;
        ctx.camRig.cutUntil = now + 340;
      }
    }

    if (activeVfx.isCrit) {
      ctx.camRig.shakeAmount = 0.36;
    } else if (activeVfx.category === 'slash' || activeVfx.category === 'spell' || activeVfx.category === 'breath') {
      ctx.camRig.shakeAmount = 0.14;
    }

    const elemColorMap: Record<string, number> = {
      physical: 0xf8fafc,
      fire: 0xf97316,
      ice: 0x38bdf8,
      wind: 0x34d399,
      earth: 0xd97706,
      thunder: 0xfacc15,
      explosion: 0xfb7185,
      light: 0xfef08a,
      dark: 0xa855f7,
      heal: 0x4ade80,
      support: 0x60a5fa,
    };
    const color = elemColorMap[activeVfx.element ?? 'physical'] ?? 0xfbbf24;

    const targets = activeVfx.targetUids ?? [];
    for (const tUid of targets) {
      const targetEntry = ctx.unitMeshes.get(tUid);
      if (!targetEntry) continue;
      const origin = targetEntry.basePos.clone().add(new THREE.Vector3(0, 1.15, 0));

      for (let i = 0; i < 20; i++) {
        const pMesh = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.18),
          new THREE.MeshBasicMaterial({ color })
        );
        pMesh.position.copy(origin);
        const vel = new THREE.Vector3(
          (Math.random() - 0.5) * 0.26,
          Math.random() * 0.22 + 0.04,
          (Math.random() - 0.5) * 0.26
        );
        ctx.vfxGroup.add(pMesh);
        ctx.animState.vfxParticles.push({ mesh: pMesh, vel, life: 1.05 });
      }
    }

    if (activeVfx.popups && activeVfx.popups.length > 0) {
      const ts = Date.now();
      const added = activeVfx.popups.map((p) => ({ ...p, createdAt: ts }));
      setFloatingPops((prev) => [...prev.filter((x) => ts - x.createdAt < 1050), ...added]);
    }
  }, [activeVfx]);

  return (
    <div className={`relative w-full h-full overflow-hidden ${className}`}>
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Diegetic 3D-Projected Monster Nameplates, Enemy HP Bars & Floating Damage Numbers */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden z-10">
        {unitOverlays.map((ov) => {
          if (!ov.visible || !ov.alive) return null;
          const isEnemy = ov.side === 'enemy';
          const isSelectedTarget = selectedTargetUid === ov.uid;
          const hpPct =
            ov.hp !== undefined && ov.maxHp
              ? Math.max(0, Math.min(100, Math.round((ov.hp / Math.max(1, ov.maxHp)) * 100)))
              : null;

          return (
            <div
              key={ov.uid}
              style={{ left: `${ov.x}px`, top: `${ov.y}px` }}
              onClick={() => {
                if (onSelectUnit && ov.side) onSelectUnit(ov.uid, ov.side);
              }}
              className={`-translate-x-1/2 -translate-y-full flex flex-col items-center gap-0.5 transition-transform duration-75 ${
                onSelectUnit && ov.side ? 'pointer-events-auto cursor-pointer' : ''
              }`}
            >
              {ov.covering && (
                <span className="px-1.5 py-0.5 rounded bg-sky-500 text-slate-950 font-black text-[9px] shadow">
                  🛡みがわり中
                </span>
              )}
              <div
                className={`px-2 py-0.5 rounded-full border backdrop-blur-sm flex items-center gap-1 shadow-md whitespace-nowrap ${
                  isSelectedTarget
                    ? 'bg-amber-400/95 text-slate-950 border-white scale-105'
                    : isEnemy
                    ? 'bg-slate-950/80 text-white border-rose-400/75'
                    : 'bg-slate-950/75 text-white border-sky-400/60'
                }`}
              >
                {ov.rank && (
                  <span className={`px-1 text-[9px] rounded border leading-tight ${RANK_COLORS[ov.rank]}`}>
                    {ov.rank}
                  </span>
                )}
                <span className="text-[10px] font-black">{ov.name}</span>
                {ov.level && !isEnemy && (
                  <span className="text-[9px] text-amber-300 font-bold">Lv.{ov.level}</span>
                )}
              </div>
              {isEnemy && hpPct !== null && (
                <div className="w-16 h-1.5 bg-slate-950/90 rounded-full overflow-hidden border border-slate-700">
                  <div
                    className="h-full bg-gradient-to-r from-rose-500 to-amber-400 transition-all duration-300"
                    style={{ width: `${hpPct}%` }}
                  />
                </div>
              )}
            </div>
          );
        })}

        {floatingPops.map((pop) => {
          const anchor = unitOverlays.find((u) => u.uid === pop.uid);
          if (!anchor || !anchor.visible) return null;
          const colorCls =
            pop.kind === 'heal'
              ? 'text-emerald-300 drop-shadow-[0_2px_6px_rgba(16,185,129,0.9)]'
              : pop.kind === 'crit'
              ? 'text-amber-300 text-2xl drop-shadow-[0_2px_8px_rgba(245,158,11,1)]'
              : pop.kind === 'weak'
              ? 'text-rose-300 text-xl drop-shadow-[0_2px_8px_rgba(244,63,94,0.95)]'
              : pop.kind === 'block'
              ? 'text-slate-300'
              : 'text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]';

          return (
            <div
              key={pop.id}
              style={{ left: `${anchor.x}px`, top: `${anchor.y + 18}px` }}
              className={`absolute animate-dmg-pop flex flex-col items-center font-black text-lg ${colorCls}`}
            >
              {pop.subText && (
                <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-950/85 border border-current leading-tight mb-0.5">
                  {pop.subText}
                </span>
              )}
              <span>{pop.text}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
