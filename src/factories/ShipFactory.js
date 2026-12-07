import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { MaterialFactory } from './MaterialFactory.js';

export class ShipFactory {
  static createPlayer() {
    const group = new THREE.Group();

    const bodyMat = MaterialFactory.standard(
      CONFIG.colors.playerBody,
      0x003355,
      0.35,
    );
    const accentMat = MaterialFactory.standard(
      CONFIG.colors.playerAccent,
      0x006677,
      0.7,
    );
    const darkMat = MaterialFactory.standard(0x14243a);
    const flameMat = MaterialFactory.glow(CONFIG.colors.engine);

    const fuselage = new THREE.Mesh(new THREE.ConeGeometry(0.34, 1.7, 10), bodyMat);
    fuselage.rotation.x = -Math.PI / 2;
    group.add(fuselage);

    const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 10), accentMat);
    cockpit.position.set(0, 0.16, -0.22);
    cockpit.scale.set(1, 0.7, 1.5);
    group.add(cockpit);

    const wings = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.08, 0.55), bodyMat);
    wings.position.set(0, -0.02, 0.2);
    group.add(wings);

    const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.5), accentMat);
    tailFin.position.set(0, 0.22, 0.55);
    group.add(tailFin);

    const flames = [];
    for (const x of [-0.24, 0.24]) {
      const engine = new THREE.Mesh(
        new THREE.CylinderGeometry(0.17, 0.21, 0.55, 10),
        darkMat,
      );
      engine.rotation.x = Math.PI / 2;
      engine.position.set(x, 0, 0.86);
      group.add(engine);

      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.75, 10), flameMat);
      flame.rotation.x = Math.PI / 2;
      flame.position.set(x, 0, 1.32);
      group.add(flame);
      flames.push(flame);
    }

    group.userData.flames = flames;
    return group;
  }

  static createEnemy(type) {
    const group = new THREE.Group();

    if (type === 'charger') {
      const mat = MaterialFactory.standard(CONFIG.colors.enemy, 0x551020, 0.4);
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.4, 8), mat);
      body.rotation.x = Math.PI / 2;
      group.add(body);
      const wing = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.06, 0.35), mat);
      wing.position.z = -0.25;
      group.add(wing);
      return group;
    }

    if (type === 'snake') {
      const mat = MaterialFactory.standard(0xffa64d, 0x663300, 0.35);
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, 0.7), mat);
      group.add(body);
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.7, 8), mat);
      nose.rotation.x = Math.PI / 2;
      nose.position.z = 0.6;
      group.add(nose);
      const tipMat = MaterialFactory.glow(0xffd27a);
      for (const x of [-0.8, 0.8]) {
        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), tipMat);
        tip.position.set(x, 0, 0);
        group.add(tip);
      }
      return group;
    }

    const mat = MaterialFactory.standard(0x8affc1, 0x0b5522, 0.35);
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.35, 1.1), mat);
    group.add(body);
    const cockpit = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 12, 8),
      MaterialFactory.standard(0xd8ffe8, 0x226633, 0.4),
    );
    cockpit.position.set(0, 0.22, -0.1);
    group.add(cockpit);
    const cannonMat = MaterialFactory.standard(0x224433);
    for (const x of [-0.35, 0.35]) {
      const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.6, 8), cannonMat);
      cannon.rotation.x = Math.PI / 2;
      cannon.position.set(x, -0.05, 0.7);
      group.add(cannon);
    }
    return group;
  }

  static createBoss() {
    const group = new THREE.Group();
    const bodyMat = MaterialFactory.standard(0x6a1f3a, 0x330010, 0.5);
    const armorMat = MaterialFactory.standard(0x2b3550, 0x101a33, 0.4);
    const glowMat = MaterialFactory.glow(0xff4d6d);

    const body = new THREE.Mesh(new THREE.DodecahedronGeometry(1.5), bodyMat);
    body.scale.set(1.6, 0.7, 1.1);
    group.add(body);

    const core = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 12), glowMat);
    core.position.set(0, 0, 0.8);
    group.add(core);

    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.18, 1.0), armorMat);
      wing.position.set(side * 2.1, 0, -0.2);
      wing.rotation.z = side * 0.12;
      group.add(wing);

      const cannon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.2, 0.26, 1.1, 10),
        armorMat,
      );
      cannon.rotation.x = Math.PI / 2;
      cannon.position.set(side * 1.6, -0.15, 0.9);
      group.add(cannon);

      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), glowMat);
      tip.position.set(side * 1.6, -0.15, 1.45);
      group.add(tip);
    }

    group.userData.core = core;
    return group;
  }
}
