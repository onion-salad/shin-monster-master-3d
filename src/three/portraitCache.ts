import * as THREE from 'three';
import { SPECIES_MAP } from '../data/speciesAndRecipes';
import { buildProceduralMonster, getSharedToonGradient } from './MonsterScene3D';

const portraitCache = new Map<string, string>();
let offscreenRenderer: THREE.WebGLRenderer | null = null;
let offscreenScene: THREE.Scene | null = null;
let offscreenCamera: THREE.PerspectiveCamera | null = null;

function ensureOffscreen() {
  if (typeof window === 'undefined') return false;
  if (!offscreenRenderer) {
    try {
      offscreenRenderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        preserveDrawingBuffer: true,
      });
      offscreenRenderer.setSize(136, 136);
      offscreenRenderer.setPixelRatio(1);

      offscreenScene = new THREE.Scene();
      const hemi = new THREE.HemisphereLight(0xffffff, 0x1e1b4b, 1.55);
      offscreenScene.add(hemi);
      const dir = new THREE.DirectionalLight(0xfffbeb, 1.9);
      dir.position.set(3, 6, 5);
      offscreenScene.add(dir);

      offscreenCamera = new THREE.PerspectiveCamera(38, 1, 0.1, 30);
      offscreenCamera.position.set(0.45, 1.52, 3.55);
      offscreenCamera.lookAt(0, 1.05, 0);
    } catch {
      return false;
    }
  }
  return Boolean(offscreenRenderer && offscreenScene && offscreenCamera);
}

export function getMonsterPortrait(speciesId: string): string {
  const cached = portraitCache.get(speciesId);
  if (cached) return cached;

  const sp = SPECIES_MAP[speciesId];
  if (!sp) return '';

  if (ensureOffscreen() && offscreenRenderer && offscreenScene && offscreenCamera) {
    const holder = new THREE.Group();
    const mesh = buildProceduralMonster(sp, 'S', getSharedToonGradient());
    mesh.rotation.y = -0.22;
    holder.add(mesh);
    offscreenScene.add(holder);

    // Adjust camera slightly for tall vs compact archetypes
    const isShort = sp.rig.archetype === 'blob' || sp.rig.archetype === 'knight_blob' || sp.rig.archetype === 'flora';
    offscreenCamera.position.set(0.38, isShort ? 1.25 : 1.58, isShort ? 3.1 : 3.75);
    offscreenCamera.lookAt(0, isShort ? 0.85 : 1.12, 0);

    offscreenRenderer.clear();
    offscreenRenderer.render(offscreenScene, offscreenCamera);
    const dataUrl = offscreenRenderer.domElement.toDataURL('image/png');
    offscreenScene.remove(holder);
    portraitCache.set(speciesId, dataUrl);
    return dataUrl;
  }

  return '';
}
