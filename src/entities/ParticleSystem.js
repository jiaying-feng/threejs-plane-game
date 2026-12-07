import * as THREE from 'three';
import { ObjectPool } from '../core/ObjectPool.js';
import { rand } from '../core/Utils.js';

class Particle {
  constructor(scene) {
    this.mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 6, 5),
      new THREE.MeshBasicMaterial({
        color: 0xffaa55,
        transparent: true,
        opacity: 1,
        toneMapped: false,
      }),
    );
    this.mesh.visible = false;
    scene.add(this.mesh);

    this.velocity = new THREE.Vector3();
    this.life = 0;
    this.maxLife = 1;
  }

  activate(position, color, speed) {
    this.mesh.position.copy(position);
    this.mesh.material.color.setHex(color);
    this.mesh.material.opacity = 1;
    this.mesh.scale.setScalar(1);
    this.velocity.set(rand(-1, 1), rand(-1, 1), rand(-1, 1))
      .normalize()
      .multiplyScalar(rand(speed * 0.4, speed));
    this.maxLife = rand(0.45, 0.95);
    this.life = this.maxLife;
    this.mesh.visible = true;
  }

  update(dt) {
    this.mesh.position.addScaledVector(this.velocity, dt);
    this.velocity.multiplyScalar(Math.exp(-2.2 * dt));
    this.life -= dt;
    if (this.life <= 0) return false;

    const ratio = this.life / this.maxLife;
    this.mesh.material.opacity = ratio;
    this.mesh.scale.setScalar(0.3 + ratio * 0.9);
    return true;
  }

  deactivate() {
    this.mesh.visible = false;
    this.life = 0;
  }
}

export class ParticleSystem {
  constructor(scene, maxParticles = 220) {
    this.maxParticles = maxParticles;
    this.pool = new ObjectPool({
      create: () => new Particle(scene),
      onSpawn: (particle, options) => particle.activate(...options),
      onDespawn: (particle) => particle.deactivate(),
    });
  }

  explode(position, color = 0xff8a3c, count = 22) {
    for (let i = 0; i < count; i++) {
      if (this.pool.activeCount >= this.maxParticles) return;
      this.pool.spawn([position, color, 6]);
    }
  }

  spark(position, color = 0xffe08a) {
    this.explode(position, color, 8);
  }

  update(dt) {
    this.pool.update(dt, (particle, delta) => particle.update(delta));
  }

  clear() {
    this.pool.clear();
  }
}
