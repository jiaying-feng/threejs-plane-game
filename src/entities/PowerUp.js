import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { MaterialFactory } from '../factories/MaterialFactory.js';
import { rand } from '../core/Utils.js';

export const POWERUP_TYPES = ['shield', 'weapon', 'speed', 'heal', 'bomb'];

export const POWERUP_LABELS = {
  shield: '护盾',
  weapon: '武器升级',
  speed: '加速',
  heal: '回血',
  bomb: '炸弹',
};

export const POWERUP_KEYS = {
  shield: 'Z',
  weapon: 'X',
  speed: 'C',
  heal: 'V',
  bomb: 'B',
};

export const POWERUP_ICONS = {
  shield: '盾',
  weapon: '武',
  speed: '速',
  heal: '血',
  bomb: '炸',
};

const COLORS = {
  shield: 0x4fe0ff,
  weapon: 0xffd34f,
  speed: 0x7dff9c,
  heal: 0xff77b0,
  bomb: 0xff6a4f,
};

const FLOOR_Y = -CONFIG.world.boundY;

function createCoreMesh(type) {
  const color = COLORS[type];
  const material = MaterialFactory.glow(color);
  material.fog = false;

  const group = new THREE.Group();
  let core;

  if (type === 'shield') {
    core = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.09, 8, 16), material);
  } else if (type === 'weapon') {
    core = new THREE.Mesh(new THREE.OctahedronGeometry(0.36), material);
  } else if (type === 'speed') {
    core = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.62, 8), material);
  } else if (type === 'bomb') {
    core = new THREE.Mesh(new THREE.DodecahedronGeometry(0.34), material);
  } else {
    core = new THREE.Group();
    core.add(new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.16, 0.16), material));
    core.add(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.6, 0.16), material));
  }

  group.add(core);

  const orbit = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.025, 6, 24), material);
  orbit.rotation.x = Math.PI / 2;
  group.add(orbit);
  group.userData.orbit = orbit;

  return group;
}

export class PowerUp {
  constructor(scene, type) {
    this.type = type;
    this.object = createCoreMesh(type);
    this.object.visible = false;
    scene.add(this.object);

    const color = COLORS[type];
    this.floorMarker = new THREE.Mesh(
      new THREE.RingGeometry(0.65, 0.85, 24),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.4,
        side: THREE.DoubleSide,
        depthWrite: false,
        fog: false,
      }),
    );
    this.floorMarker.rotation.x = -Math.PI / 2;
    this.floorMarker.visible = false;
    scene.add(this.floorMarker);

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    this.tether = new THREE.Line(
      geometry,
      new THREE.LineBasicMaterial({
        color,
        transparent: true,
        opacity: 0.35,
        fog: false,
      }),
    );
    this.tether.visible = false;
    scene.add(this.tether);

    this.velocity = new THREE.Vector3();
    this.radius = 0.55;
    this.alive = false;
    this.age = 0;
  }

  activate(position) {
    this.object.position.copy(position);
    this.velocity.set(rand(-0.7, 0.7), rand(-0.4, 0.4), rand(0.5, 1.2));
    this.age = 0;
    this.alive = true;
    this.object.visible = true;
    this.floorMarker.visible = true;
    this.tether.visible = true;
    this._syncDepthCues();
  }

  update(dt, playerPosition) {
    this.age += dt;
    const position = this.object.position;
    position.addScaledVector(this.velocity, dt);

    this.object.rotation.y += dt * 2.1;
    this.object.rotation.x += dt * 1.3;
    const orbit = this.object.userData.orbit;
    if (orbit) orbit.rotation.z += dt * 1.8;

    const distance = position.distanceTo(playerPosition);
    if (distance < 12 && distance > 0.01) {
      const pull = playerPosition.clone().sub(position).normalize();
      position.addScaledVector(pull, dt * (7 + (12 - distance) * 1.6));
    }

    this.floorMarker.position.set(position.x, FLOOR_Y, position.z);
    this.floorMarker.material.opacity = 0.25 + Math.sin(this.age * 4) * 0.12;
    this._syncDepthCues();

    if (
      position.z > CONFIG.world.despawnZ + 2 ||
      Math.abs(position.x) > 18 ||
      Math.abs(position.y) > 12
    ) {
      return false;
    }
    return true;
  }

  _syncDepthCues() {
    const position = this.object.position;
    const array = this.tether.geometry.attributes.position.array;
    array[0] = position.x;
    array[1] = position.y;
    array[2] = position.z;
    array[3] = position.x;
    array[4] = FLOOR_Y;
    array[5] = position.z;
    this.tether.geometry.attributes.position.needsUpdate = true;
  }

  deactivate() {
    this.object.visible = false;
    this.floorMarker.visible = false;
    this.tether.visible = false;
    this.alive = false;
  }

  get position() {
    return this.object.position;
  }
}
