import * as THREE from 'three';
import { CONFIG } from '../config.js';

const TRAIL_SEGMENTS = 8;
const BASE_RADIUS = 0.09;

export class Bullet {
  constructor(scene) {
    this.scene = scene;

    this.mesh = new THREE.Mesh(
      new THREE.SphereGeometry(BASE_RADIUS, 10, 8),
      new THREE.MeshBasicMaterial({
        color: CONFIG.colors.bullet,
        toneMapped: false,
      }),
    );
    this.mesh.visible = false;
    scene.add(this.mesh);

    const positions = new Float32Array(TRAIL_SEGMENTS * 3);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.trail = new THREE.Line(
      geometry,
      new THREE.LineBasicMaterial({
        color: CONFIG.colors.bullet,
        transparent: true,
        opacity: 0.65,
        toneMapped: false,
      }),
    );
    this.trail.visible = false;
    scene.add(this.trail);

    this.velocity = new THREE.Vector3();
    this.previousPosition = new THREE.Vector3();
    this.missReported = false;
    this.fromHero = true;
    this.damage = 1;
    this.radius = BASE_RADIUS;
    this._trailPositions = positions;
  }

  activate({ position, velocity, fromHero = true, damage = 1, color, radius = BASE_RADIUS }) {
    this.mesh.position.copy(position);
    this.previousPosition.copy(position);
    this.velocity.copy(velocity);
    this.missReported = false;
    this.fromHero = fromHero;
    this.damage = damage;
    this.radius = radius;

    const finalColor = color ?? (fromHero ? CONFIG.colors.bullet : CONFIG.colors.enemyBullet);
    this.mesh.material.color.setHex(finalColor);
    this.trail.material.color.setHex(finalColor);
    this.mesh.scale.setScalar(radius / BASE_RADIUS);

    this._resetTrail();
    this.mesh.visible = true;
    this.trail.visible = true;
  }

  _resetTrail() {
    const positions = this._trailPositions;
    const { x, y, z } = this.mesh.position;
    for (let i = 0; i < TRAIL_SEGMENTS; i++) {
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z + i * 0.12;
    }
    this.trail.geometry.attributes.position.needsUpdate = true;
  }

  deactivate() {
    this.mesh.visible = false;
    this.trail.visible = false;
  }

  update(dt) {
    this.previousPosition.copy(this.mesh.position);
    this.mesh.position.addScaledVector(this.velocity, dt);

    const positions = this._trailPositions;
    for (let i = TRAIL_SEGMENTS - 1; i > 0; i--) {
      positions[i * 3] = positions[(i - 1) * 3];
      positions[i * 3 + 1] = positions[(i - 1) * 3 + 1];
      positions[i * 3 + 2] = positions[(i - 1) * 3 + 2];
    }
    positions[0] = this.mesh.position.x;
    positions[1] = this.mesh.position.y;
    positions[2] = this.mesh.position.z;
    this.trail.geometry.attributes.position.needsUpdate = true;

    const p = this.mesh.position;
    if (
      p.z < (this.fromHero ? -180 : CONFIG.world.spawnZ - 10) ||
      p.z > CONFIG.world.despawnZ + 8 ||
      Math.abs(p.x) > 22 ||
      Math.abs(p.y) > 16
    ) {
      return false;
    }
    return true;
  }

  get position() {
    return this.mesh.position;
  }
}
