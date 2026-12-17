import { useGLTF } from '@react-three/drei';
import { Component } from 'react';
import { assetUrl } from '../../utils/assetUrl.js';
import { preloadHumanAssets } from './HumanCharacters.jsx';

export const MODEL_PATHS = {
  armChair: assetUrl('/models/modern_arm_chair_01/modern_arm_chair_01_1k.gltf'),
  diningChair: assetUrl('/models/dining_chair_02/dining_chair_02_1k.gltf'),
  floodLights: assetUrl('/models/flood_lights/flood_lights_1k.gltf'),
  ceilingLamp: assetUrl('/models/modern_ceiling_lamp_01/modern_ceiling_lamp_01_1k.gltf'),
  plant: assetUrl('/models/pachira_aquatica_01/pachira_aquatica_01_1k.gltf'),
};

export const TEXTURE_PATHS = {
  walnut: {
    map: assetUrl('/textures/black_walnut_veneer_01/diffuse.jpg'),
    normalMap: assetUrl('/textures/black_walnut_veneer_01/normal.jpg'),
    roughnessMap: assetUrl('/textures/black_walnut_veneer_01/roughness.jpg'),
  },
  floorTiles: {
    map: assetUrl('/textures/concrete_tiles/diffuse.jpg'),
    normalMap: assetUrl('/textures/concrete_tiles/normal.jpg'),
    roughnessMap: assetUrl('/textures/concrete_tiles/roughness.jpg'),
  },
  concreteWall: {
    map: assetUrl('/textures/brushed_concrete_03/diffuse.jpg'),
    normalMap: assetUrl('/textures/brushed_concrete_03/normal.jpg'),
    roughnessMap: assetUrl('/textures/brushed_concrete_03/roughness.jpg'),
  },
};

export function checkWebGLAvailable() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

export function preloadArenaAssets() {
  Object.values(MODEL_PATHS).forEach((path) => {
    try {
      useGLTF.preload(path);
    } catch {
      // Ignore preload errors in headless test runners
    }
  });
  preloadHumanAssets();
}

export class Scene3DErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || '3D rendering unavailable' };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback || null;
    }
    return this.props.children;
  }
}
