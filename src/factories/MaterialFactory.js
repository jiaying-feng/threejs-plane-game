import * as THREE from 'three';

export class MaterialFactory {
  static standard(color, emissive = 0x000000, emissiveIntensity = 0) {
    return new THREE.MeshStandardMaterial({
      color,
      metalness: 0.55,
      roughness: 0.35,
      emissive,
      emissiveIntensity,
    });
  }

  static glow(color) {
    return new THREE.MeshBasicMaterial({
      color,
      toneMapped: false,
    });
  }
}
