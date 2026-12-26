import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { SPECIES_MAP } from '../data/speciesAndRecipes';
import { ElementType, MonsterInstance, MonsterSpecies, Size } from '../types/game';

export interface SceneUnitProp {
  uid: string;
  speciesId: string;
  size: Size;
  alive: boolean;
  covering?: boolean;
}

export interface ActiveVfxProp {
  id: string;
  actorUid?: string;
  targetUids?: string[];
  element?: ElementType;
  category?: string;
}

interface MonsterScene3DProps {
  mode: 'arena' | 'showcase' | 'party_hub' | 'synthesis';
  playerUnits?: SceneUnitProp[];
  enemyUnits?: SceneUnitProp[];
  showcaseSpeciesId?: string;
  showcaseSize?: Size;
  hubParty?: MonsterInstance[];
  synthParents?: [string, string] | null;
  synthChildId?: string | null;
  activeVfx?: ActiveVfxProp | null;
  isBossArena?: boolean;
  className?: string;
}

function createToonGradientTexture(): THREE.DataTexture {
  const colors = new Uint8Array([
    85, 85, 105, 255,
    165, 165, 185, 255,
    235, 235, 245, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(colors, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

function addOutlinedPart(
  parent: THREE.Group,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  pos: [number, number, number],
  rot?: [number, number, number],
  scale: [number, number, number] = [1, 1, 1],
  outlineThickness = 1.06
): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(...pos);
  if (rot) mesh.rotation.set(...rot);
  mesh.scale.set(...scale);
  mesh.castShadow = true;

  if (outlineThickness > 1) {
    const outMat = new THREE.MeshBasicMaterial({ color: 0x090d1a, side: THREE.BackSide });
    const outline = new THREE.Mesh(geo, outMat);
    outline.scale.setScalar(outlineThickness);
    mesh.add(outline);
  }

  parent.add(mesh);
  return mesh;
}

export function buildProceduralMonster(species: MonsterSpecies, size: Size, toonGrad: THREE.DataTexture): THREE.Group {
  const root = new THREE.Group();
  const rig = species.rig;

  const makeMat = (hex: string, emissiveHex?: string) => {
    if ((rig.metallic ?? 0) > 0.65) {
      return new THREE.MeshStandardMaterial({
        color: hex,
        metalness: rig.metallic ?? 0.8,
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
  const matGold = new THREE.MeshStandardMaterial({ color: '#fbbf24', metalness: 0.85, roughness: 0.2 });
  const matSteel = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.88, roughness: 0.18 });

  const body = new THREE.Group();
  root.add(body);

  const addEyes = (y: number, z: number, spread = 0.24, eyeRadius = 0.11) => {
    [-1, 1].forEach((dir) => {
      const ew = new THREE.Mesh(new THREE.SphereGeometry(eyeRadius, 14, 14), matEyeWhite);
      ew.position.set(dir * spread, y, z);
      ew.scale.set(1, 1.15, 0.55);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(eyeRadius * 0.62, 12, 12), matPupil);
      pupil.position.set(0, 0, eyeRadius * 0.55);
      ew.add(pupil);
      body.add(ew);
    });
  };

  // Build distinct 3D silhouette based on RigArchetype
  switch (rig.archetype) {
    case 'blob':
    case 'knight_blob': {
      // Teardrop DQM-style cute droplet body
      addOutlinedPart(body, new THREE.SphereGeometry(0.68, 24, 20), matPrimary, [0, 0.62, 0], undefined, [1.06, 0.88, 1.02]);
      addOutlinedPart(body, new THREE.ConeGeometry(0.32, 0.48, 18), matPrimary, [0, 1.24, 0]);
      // Cute smile curve
      const smile = new THREE.Mesh(
        new THREE.TorusGeometry(0.16, 0.03, 8, 16, Math.PI),
        new THREE.MeshBasicMaterial({ color: 0xf43f5e })
      );
      smile.position.set(0, 0.52, 0.64);
      smile.rotation.z = Math.PI;
      body.add(smile);
      addEyes(0.7, 0.62, 0.24, 0.12);
      if (rig.archetype === 'knight_blob') {
        addOutlinedPart(body, new THREE.CylinderGeometry(0.45, 0.52, 0.26, 16), matSteel, [0, 1.12, 0]);
      }
      break;
    }

    case 'drake':
    case 'wyvern': {
      // Upright / winged dragon with belly plate, snout, tail
      addOutlinedPart(body, new THREE.SphereGeometry(0.55, 20, 18), matPrimary, [0, 0.78, 0], undefined, [0.95, 1.18, 0.95]);
      addOutlinedPart(body, new THREE.SphereGeometry(0.42, 16, 16), matSecondary, [0, 0.75, 0.2], undefined, [0.75, 0.98, 0.7], 1.0);
      // Head & Snout
      addOutlinedPart(body, new THREE.SphereGeometry(0.38, 18, 18), matPrimary, [0, 1.48, 0.12]);
      addOutlinedPart(body, new THREE.BoxGeometry(0.36, 0.24, 0.36), matPrimary, [0, 1.4, 0.4]);
      // Tail & Feet
      addOutlinedPart(body, new THREE.ConeGeometry(0.22, 0.85, 12), matPrimary, [0, 0.48, -0.62], [-1.1, 0, 0]);
      addOutlinedPart(body, new THREE.SphereGeometry(0.22, 12, 12), matSecondary, [-0.32, 0.2, 0.18], undefined, [0.9, 0.6, 1.3]);
      addOutlinedPart(body, new THREE.SphereGeometry(0.22, 12, 12), matSecondary, [0.32, 0.2, 0.18], undefined, [0.9, 0.6, 1.3]);
      addEyes(1.54, 0.44, 0.2, 0.095);
      break;
    }

    case 'spirit_bird':
    case 'seraph': {
      // Elegant floating avian / celestial guardian
      addOutlinedPart(body, new THREE.SphereGeometry(0.48, 20, 18), matPrimary, [0, 1.05, 0], undefined, [0.9, 1.15, 1.05]);
      addOutlinedPart(body, new THREE.SphereGeometry(0.34, 18, 18), matSecondary, [0, 1.64, 0.12]);
      // Beak / Crest
      addOutlinedPart(body, new THREE.ConeGeometry(0.11, 0.28, 10), matGold, [0, 1.6, 0.46], [Math.PI / 2, 0, 0]);
      addOutlinedPart(body, new THREE.ConeGeometry(0.12, 0.45, 10), matAccent, [0, 1.98, -0.05], [-0.35, 0, 0]);
      // Large majestic wings
      [-1, 1].forEach((dir) => {
        addOutlinedPart(body, new THREE.BoxGeometry(0.85, 0.45, 0.1), matPrimary, [dir * 0.78, 1.25, -0.1], [0, 0, dir * 0.35]);
        addOutlinedPart(body, new THREE.BoxGeometry(0.65, 0.28, 0.08), matSecondary, [dir * 0.95, 1.02, -0.14], [0, 0, dir * 0.18]);
      });
      addEyes(1.68, 0.4, 0.18, 0.085);
      break;
    }

    case 'flora': {
      // Floral fairy / Rose nobleman
      addOutlinedPart(body, new THREE.ConeGeometry(0.46, 0.95, 16), matSecondary, [0, 0.58, 0]);
      addOutlinedPart(body, new THREE.SphereGeometry(0.38, 18, 18), matPrimary, [0, 1.24, 0]);
      // Flower petals collar
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        addOutlinedPart(
          body,
          new THREE.SphereGeometry(0.22, 12, 12),
          matPrimary,
          [Math.cos(ang) * 0.36, 0.96, Math.sin(ang) * 0.36],
          undefined,
          [1, 0.4, 1],
          1.03
        );
      }
      addEyes(1.26, 0.35, 0.17, 0.09);
      break;
    }

    case 'wolf_beast': {
      // Fierce quadrupedal / crouching beast with ears & fangs
      addOutlinedPart(body, new THREE.SphereGeometry(0.54, 18, 18), matPrimary, [0, 0.72, -0.05], undefined, [0.95, 0.9, 1.25]);
      addOutlinedPart(body, new THREE.SphereGeometry(0.4, 18, 18), matPrimary, [0, 1.18, 0.34]);
      // Mane & Ears
      addOutlinedPart(body, new THREE.DodecahedronGeometry(0.44), matSecondary, [0, 1.02, 0.14]);
      [-1, 1].forEach((dir) => {
        addOutlinedPart(body, new THREE.ConeGeometry(0.14, 0.38, 8), matPrimary, [dir * 0.24, 1.54, 0.3], [0, 0, -dir * 0.2]);
        addOutlinedPart(body, new THREE.CylinderGeometry(0.12, 0.1, 0.52, 10), matPrimary, [dir * 0.28, 0.28, 0.28]);
        addOutlinedPart(body, new THREE.CylinderGeometry(0.13, 0.1, 0.52, 10), matPrimary, [dir * 0.28, 0.28, -0.35]);
      });
      addEyes(1.24, 0.68, 0.18, 0.085);
      break;
    }

    case 'centaur': {
      // Cheiron / Sargetaus / Lugius four-legged lancer knight!
      addOutlinedPart(body, new THREE.BoxGeometry(0.72, 0.52, 1.1), matPrimary, [0, 0.72, -0.1]);
      addOutlinedPart(body, new THREE.CylinderGeometry(0.32, 0.38, 0.68, 14), matSecondary, [0, 1.22, 0.26]);
      addOutlinedPart(body, new THREE.SphereGeometry(0.32, 16, 16), matPrimary, [0, 1.72, 0.28]);
      [-1, 1].forEach((dir) => {
        addOutlinedPart(body, new THREE.CylinderGeometry(0.11, 0.09, 0.65, 10), matPrimary, [dir * 0.28, 0.33, 0.32]);
        addOutlinedPart(body, new THREE.CylinderGeometry(0.11, 0.09, 0.65, 10), matPrimary, [dir * 0.28, 0.33, -0.45]);
      });
      addEyes(1.74, 0.56, 0.15, 0.075);
      break;
    }

    case 'golem':
    case 'mech_cannon': {
      // Heavy blocky construct / golden guardian
      addOutlinedPart(body, new THREE.BoxGeometry(0.96, 0.85, 0.72), matPrimary, [0, 0.88, 0]);
      addOutlinedPart(body, new THREE.BoxGeometry(0.54, 0.44, 0.5), matSecondary, [0, 1.52, 0.05]);
      [-1, 1].forEach((dir) => {
        addOutlinedPart(body, new THREE.BoxGeometry(0.32, 0.72, 0.34), matSecondary, [dir * 0.68, 0.88, 0.08]);
        addOutlinedPart(body, new THREE.BoxGeometry(0.34, 0.48, 0.42), matPrimary, [dir * 0.28, 0.26, 0]);
      });
      if (rig.archetype === 'mech_cannon') {
        [-1, 1].forEach((dir) => {
          addOutlinedPart(body, new THREE.CylinderGeometry(0.12, 0.14, 0.65, 12), matSteel, [dir * 0.4, 1.42, 0.22], [Math.PI / 3, 0, 0]);
        });
      }
      addEyes(1.54, 0.31, 0.16, 0.08);
      break;
    }

    case 'archdemon':
    case 'reaper':
    case 'cosmic_lord':
    default: {
      // Imposing armored overlord / demon / spectral mage
      addOutlinedPart(body, new THREE.ConeGeometry(0.58, 1.15, 16), matPrimary, [0, 0.65, 0]);
      addOutlinedPart(body, new THREE.SphereGeometry(0.46, 18, 18), matSecondary, [0, 1.12, 0], undefined, [1.2, 0.85, 0.9]);
      addOutlinedPart(body, new THREE.SphereGeometry(0.35, 18, 18), matPrimary, [0, 1.62, 0.06]);
      // Shoulder pauldrons
      [-1, 1].forEach((dir) => {
        addOutlinedPart(body, new THREE.DodecahedronGeometry(0.26), matAccent, [dir * 0.56, 1.28, 0]);
      });
      if (rig.archetype === 'cosmic_lord') {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.92, 0.045, 10, 32),
          new THREE.MeshBasicMaterial({ color: rig.accentColor })
        );
        ring.position.set(0, 1.25, -0.25);
        body.add(ring);
      }
      addEyes(1.64, 0.38, 0.15, 0.08);
      break;
    }
  }

  // Optional Procedural Accessories!
  if (rig.hasCrown) {
    addOutlinedPart(body, new THREE.CylinderGeometry(0.26, 0.2, 0.22, 7), matGold, [0, 1.92, 0.05]);
  }
  if (rig.hasHorns) {
    [-1, 1].forEach((dir) => {
      addOutlinedPart(body, new THREE.ConeGeometry(0.1, 0.44, 10), matGold, [dir * 0.28, 1.86, 0.08], [0.2, 0, -dir * 0.45]);
    });
  }
  if (rig.hasWings && rig.archetype !== 'spirit_bird' && rig.archetype !== 'seraph') {
    [-1, 1].forEach((dir) => {
      addOutlinedPart(body, new THREE.BoxGeometry(0.75, 0.44, 0.08), matAccent, [dir * 0.68, 1.15, -0.22], [0, -dir * 0.25, dir * 0.3]);
    });
  }
  if (rig.hasBlade) {
    const swordGroup = new THREE.Group();
    swordGroup.position.set(0.72, 0.95, 0.28);
    swordGroup.rotation.set(0.35, 0, -0.25);
    addOutlinedPart(swordGroup, new THREE.BoxGeometry(0.09, 0.95, 0.18), matSteel, [0, 0.45, 0]);
    addOutlinedPart(swordGroup, new THREE.BoxGeometry(0.34, 0.09, 0.14), matGold, [0, 0, 0]);
    body.add(swordGroup);
  }
  if (rig.hasShield) {
    addOutlinedPart(body, new THREE.CylinderGeometry(0.38, 0.32, 0.1, 6), matGold, [-0.68, 0.92, 0.28], [Math.PI / 2, 0, 0.3]);
  }
  if (rig.hasHalo) {
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.34, 0.04, 10, 28),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    halo.position.set(0, 2.15, 0);
    halo.rotation.x = Math.PI / 2;
    body.add(halo);
  }

  // Base shadow disc & L-Size Boss Aura Ring
  const baseScale = (rig.scale ?? 1.0) * (size === 'L' ? 1.42 : 1.0);
  body.scale.setScalar(baseScale);

  if (size === 'L') {
    const lRing = new THREE.Mesh(
      new THREE.RingGeometry(0.88, 1.08, 32),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
    );
    lRing.rotation.x = -Math.PI / 2;
    lRing.position.y = 0.03;
    root.add(lRing);
  }

  // Cover Shield Dome (hidden unless covering === true)
  const coverDome = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.18 * baseScale, 1),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      wireframe: true,
      transparent: true,
      opacity: 0.55,
    })
  );
  coverDome.position.y = 0.95 * baseScale;
  coverDome.name = 'coverDome';
  coverDome.visible = false;
  root.add(coverDome);

  return root;
}

export const MonsterScene3D: React.FC<MonsterScene3DProps> = ({
  mode,
  playerUnits = [],
  enemyUnits = [],
  showcaseSpeciesId,
  showcaseSize = 'S',
  hubParty = [],
  synthParents = null,
  synthChildId = null,
  activeVfx = null,
  isBossArena = false,
  className = '',
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    monstersGroup: THREE.Group;
    vfxGroup: THREE.Group;
    toonGrad: THREE.DataTexture;
    unitMeshes: Map<string, { group: THREE.Group; basePos: THREE.Vector3; baseRotY: number; alive: boolean }>;
    animState: { lungeUid?: string; lungeStart?: number; vfxParticles: { mesh: THREE.Mesh; vel: THREE.Vector3; life: number }[] };
  } | null>(null);

  // Initialize Three.js WebGL Renderer & Arena / Shrine Environment once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 450;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(isBossArena ? '#160b24' : '#0b152c');
    scene.fog = new THREE.FogExp2(isBossArena ? '#160b24' : '#0b152c', 0.032);

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 120);
    camera.position.set(0, 5.2, 11.5);
    camera.lookAt(0, 1.2, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const toonGrad = createToonGradientTexture();

    // Lighting
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e1b4b, 1.25);
    scene.add(hemi);

    const dirLight = new THREE.DirectionalLight(0xfffbeb, 1.65);
    dirLight.position.set(6, 12, 8);
    dirLight.castShadow = true;
    scene.add(dirLight);

    const rimLight = new THREE.PointLight(isBossArena ? 0xe11d48 : 0x38bdf8, 2.2, 26);
    rimLight.position.set(-6, 5, -6);
    scene.add(rimLight);

    // Arena Colosseum Floor & Glowing Magic Circle
    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(11.5, 12.2, 0.6, 48),
      new THREE.MeshStandardMaterial({ color: isBossArena ? '#2e1065' : '#1e293b', roughness: 0.75, metalness: 0.15 })
    );
    floor.position.y = -0.3;
    floor.receiveShadow = true;
    scene.add(floor);

    const outerRing = new THREE.Mesh(
      new THREE.RingGeometry(8.8, 9.2, 48),
      new THREE.MeshBasicMaterial({ color: isBossArena ? 0xf43f5e : 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.45 })
    );
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = 0.015;
    scene.add(outerRing);

    const innerRing = new THREE.Mesh(
      new THREE.RingGeometry(3.2, 3.38, 40),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide, transparent: true, opacity: 0.4 })
    );
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.y = 0.02;
    scene.add(innerRing);

    // Colosseum Pillars & Flame Braziers around perimeter
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2;
      if (Math.sin(ang) > 0.55) continue; // Keep camera view unobstructed
      const px = Math.cos(ang) * 10.2;
      const pz = Math.sin(ang) * 10.2;
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.55, 4.4, 12),
        new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.8 })
      );
      pillar.position.set(px, 2.1, pz);
      scene.add(pillar);

      const flame = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.32),
        new THREE.MeshBasicMaterial({ color: isBossArena ? 0xf43f5e : 0xfbbf24 })
      );
      flame.position.set(px, 4.55, pz);
      scene.add(flame);
    }

    const monstersGroup = new THREE.Group();
    const vfxGroup = new THREE.Group();
    scene.add(monstersGroup);
    scene.add(vfxGroup);

    const stateObj = {
      scene,
      camera,
      renderer,
      monstersGroup,
      vfxGroup,
      toonGrad,
      unitMeshes: new Map<string, { group: THREE.Group; basePos: THREE.Vector3; baseRotY: number; alive: boolean }>(),
      animState: {
        lungeUid: undefined as string | undefined,
        lungeStart: undefined as number | undefined,
        vfxParticles: [] as { mesh: THREE.Mesh; vel: THREE.Vector3; life: number }[],
      },
    };
    sceneRef.current = stateObj;

    let animFrameId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      animFrameId = requestAnimationFrame(animate);
      const elapsed = clock.getElapsedTime();
      const now = performance.now();

      // Gentle camera motion
      if (mode === 'showcase') {
        camera.position.set(Math.sin(elapsed * 0.55) * 4.2, 2.35, Math.cos(elapsed * 0.55) * 4.2);
        camera.lookAt(0, 1.15, 0);
      } else if (mode === 'party_hub') {
        camera.position.set(Math.sin(elapsed * 0.25) * 1.4, 3.6, 8.2);
        camera.lookAt(0, 1.15, 0);
      } else if (mode === 'synthesis') {
        camera.position.set(Math.sin(elapsed * 0.45) * 2.2, 3.5, 7.6);
        camera.lookAt(0, 1.2, 0);
      } else {
        // Arena dynamic camera
        camera.position.set(Math.sin(elapsed * 0.22) * 0.85, 5.1, 11.2);
        camera.lookAt(0, 1.15, -0.4);
      }

      // Animate monsters (idle bobbing, attack lunges, KO state, cover shield rotation)
      stateObj.unitMeshes.forEach((entry, uid) => {
        const { group, basePos, baseRotY, alive } = entry;
        if (!alive) {
          group.scale.lerp(new THREE.Vector3(0.01, 0.01, 0.01), 0.12);
          group.position.y = THREE.MathUtils.lerp(group.position.y, -0.4, 0.1);
          return;
        }
        group.scale.lerp(new THREE.Vector3(1, 1, 1), 0.15);

        const bob = Math.sin(elapsed * 3.4 + basePos.x * 1.7) * 0.07;
        let lungeZ = 0;
        let lungeX = 0;
        if (stateObj.animState.lungeUid === uid && stateObj.animState.lungeStart) {
          const dt = (now - stateObj.animState.lungeStart) / 420;
          if (dt < 1) {
            const thrust = Math.sin(dt * Math.PI) * 1.65;
            lungeX = Math.sin(baseRotY) * thrust;
            lungeZ = Math.cos(baseRotY) * thrust;
          }
        }

        group.position.set(basePos.x + lungeX, basePos.y + Math.max(0, bob), basePos.z + lungeZ);
        if (mode === 'showcase') {
          group.rotation.y = elapsed * 0.8;
        } else {
          group.rotation.y = baseRotY;
        }

        const dome = group.getObjectByName('coverDome');
        if (dome && dome.visible) {
          dome.rotation.y = elapsed * 1.8;
          dome.rotation.x = elapsed * 0.9;
        }
      });

      // Update active VFX particles
      for (let i = stateObj.animState.vfxParticles.length - 1; i >= 0; i--) {
        const p = stateObj.animState.vfxParticles[i];
        p.mesh.position.add(p.vel);
        p.mesh.rotation.x += 0.12;
        p.mesh.rotation.y += 0.14;
        p.life -= 0.035;
        p.mesh.scale.setScalar(Math.max(0.01, p.life));
        if (p.life <= 0) {
          vfxGroup.remove(p.mesh);
          stateObj.animState.vfxParticles.splice(i, 1);
        }
      }

      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 450;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);
    const resizeObs = new ResizeObserver(handleResize);
    resizeObs.observe(container);

    return () => {
      cancelAnimationFrame(animFrameId);
      window.removeEventListener('resize', handleResize);
      resizeObs.disconnect();
      renderer.dispose();
    };
  }, [mode, isBossArena]);

  // Sync Scene Monsters whenever mode / units change
  useEffect(() => {
    const ctx = sceneRef.current;
    if (!ctx) return;
    ctx.scene.background = new THREE.Color(isBossArena ? '#160b24' : '#0b152c');

    // Clear and rebuild monster meshes cleanly when roster composition changes
    ctx.monstersGroup.clear();
    ctx.unitMeshes.clear();

    if (mode === 'showcase' && showcaseSpeciesId) {
      const sp = SPECIES_MAP[showcaseSpeciesId];
      if (sp) {
        const mesh = buildProceduralMonster(sp, showcaseSize, ctx.toonGrad);
        const pos = new THREE.Vector3(0, 0, 0);
        ctx.monstersGroup.add(mesh);
        ctx.unitMeshes.set('showcase', { group: mesh, basePos: pos, baseRotY: 0, alive: true });
      }
    } else if (mode === 'party_hub') {
      const count = hubParty.length;
      hubParty.forEach((mon, idx) => {
        const sp = SPECIES_MAP[mon.speciesId];
        if (!sp) return;
        const mesh = buildProceduralMonster(sp, mon.size, ctx.toonGrad);
        const spacing = 2.35;
        const x = (idx - (count - 1) / 2) * spacing;
        const pos = new THREE.Vector3(x, 0, 0.2);
        mesh.position.copy(pos);
        ctx.monstersGroup.add(mesh);
        ctx.unitMeshes.set(mon.uid, { group: mesh, basePos: pos, baseRotY: 0, alive: true });
      });
    } else if (mode === 'synthesis') {
      if (synthChildId && SPECIES_MAP[synthChildId]) {
        const sp = SPECIES_MAP[synthChildId];
        const mesh = buildProceduralMonster(sp, sp.defaultSize, ctx.toonGrad);
        const pos = new THREE.Vector3(0, 0.25, 0.4);
        ctx.monstersGroup.add(mesh);
        ctx.unitMeshes.set('synth_child', { group: mesh, basePos: pos, baseRotY: 0, alive: true });
      }
      if (synthParents) {
        synthParents.forEach((pid, idx) => {
          const sp = SPECIES_MAP[pid];
          if (!sp) return;
          const mesh = buildProceduralMonster(sp, 'S', ctx.toonGrad);
          const x = idx === 0 ? -2.9 : 2.9;
          const pos = new THREE.Vector3(x, 0, -1.2);
          ctx.monstersGroup.add(mesh);
          ctx.unitMeshes.set(`synth_p_${idx}`, { group: mesh, basePos: pos, baseRotY: idx === 0 ? 0.35 : -0.35, alive: true });
        });
      }
    } else if (mode === 'arena') {
      // Player Party (Front-Left arc facing Back-Right)
      const pCount = playerUnits.length;
      playerUnits.forEach((u, idx) => {
        const sp = SPECIES_MAP[u.speciesId];
        if (!sp) return;
        const mesh = buildProceduralMonster(sp, u.size, ctx.toonGrad);
        const spread = 2.25;
        const x = -2.4 + (idx - (pCount - 1) / 2) * spread * 0.82;
        const z = 2.9 + (idx % 2) * 0.55;
        const pos = new THREE.Vector3(x, 0, z);
        const dome = mesh.getObjectByName('coverDome');
        if (dome) dome.visible = Boolean(u.covering && u.alive);
        ctx.monstersGroup.add(mesh);
        ctx.unitMeshes.set(u.uid, { group: mesh, basePos: pos, baseRotY: Math.PI * 0.88, alive: u.alive });
      });

      // Enemy Party (Back-Right arc facing Front-Left)
      const eCount = enemyUnits.length;
      enemyUnits.forEach((u, idx) => {
        const sp = SPECIES_MAP[u.speciesId];
        if (!sp) return;
        const mesh = buildProceduralMonster(sp, u.size, ctx.toonGrad);
        const spread = 2.35;
        const x = 2.1 + (idx - (eCount - 1) / 2) * spread * 0.85;
        const z = -2.8 - (idx % 2) * 0.55;
        const pos = new THREE.Vector3(x, 0, z);
        const dome = mesh.getObjectByName('coverDome');
        if (dome) dome.visible = Boolean(u.covering && u.alive);
        ctx.monstersGroup.add(mesh);
        ctx.unitMeshes.set(u.uid, { group: mesh, basePos: pos, baseRotY: -Math.PI * 0.14, alive: u.alive });
      });
    }
  }, [
    mode,
    showcaseSpeciesId,
    showcaseSize,
    hubParty,
    synthParents,
    synthChildId,
    playerUnits,
    enemyUnits,
    isBossArena,
  ]);

  // Trigger 3D Attack Lunge & Elemental Particle Burst when activeVfx updates
  useEffect(() => {
    const ctx = sceneRef.current;
    if (!ctx || !activeVfx) return;

    if (activeVfx.actorUid) {
      ctx.animState.lungeUid = activeVfx.actorUid;
      ctx.animState.lungeStart = performance.now();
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

    const targets = activeVfx.targetUids && activeVfx.targetUids.length > 0 ? activeVfx.targetUids : [];
    for (const tUid of targets) {
      const targetEntry = ctx.unitMeshes.get(tUid);
      if (!targetEntry) continue;
      const origin = targetEntry.basePos.clone().add(new THREE.Vector3(0, 1.1, 0));

      for (let i = 0; i < 16; i++) {
        const pMesh = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.16),
          new THREE.MeshBasicMaterial({ color })
        );
        pMesh.position.copy(origin);
        const vel = new THREE.Vector3(
          (Math.random() - 0.5) * 0.22,
          Math.random() * 0.18 + 0.03,
          (Math.random() - 0.5) * 0.22
        );
        ctx.vfxGroup.add(pMesh);
        ctx.animState.vfxParticles.push({ mesh: pMesh, vel, life: 1.0 });
      }
    }
  }, [activeVfx]);

  return <div ref={mountRef} className={`w-full h-full overflow-hidden ${className}`} />;
};
