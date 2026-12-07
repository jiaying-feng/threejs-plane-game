import { damp } from './Utils.js';
import { CONFIG } from '../config.js';

const PREVENT_CODES = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space',
]);

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set();
    this.mouse = { x: 0, y: 0, active: false };
    this.pointerDown = false;
    this.touchPointerId = null;
    this.wheelDelta = 0;

    this.orientation = {
      active: false,
      x: 0,
      y: 0,
      targetX: 0,
      targetY: 0,
      rawPitch: null,
      rawRoll: null,
      basePitch: null,
      baseRoll: null,
      angle: null,
      samples: 0,
      supported: typeof window !== 'undefined' && 'DeviceOrientationEvent' in window,
      reason: '',
    };

    this._onKeyDown = (event) => {
      if (!this.keys.has(event.code)) this.pressed.add(event.code);
      this.keys.add(event.code);
      if (PREVENT_CODES.has(event.code)) event.preventDefault();
    };
    this._onKeyUp = (event) => {
      this.keys.delete(event.code);
    };
    this._updatePointerPosition = (event, rect) => {
      this.mouse.x = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width) * 2 - 1));
      this.mouse.y = Math.max(-1, Math.min(1, 1 - ((event.clientY - rect.top) / rect.height) * 2));
      this.mouse.active = true;
    };
    this._onPointerMove = (event) => {
      if (event.pointerType !== 'mouse' && this.touchPointerId !== null && event.pointerId !== this.touchPointerId) return;
      const rect = this.canvas.getBoundingClientRect();
      const coalesced = event.getCoalescedEvents?.() || [];
      const samples = coalesced.length ? coalesced : [event];
      this._updatePointerPosition(samples[samples.length - 1], rect);
    };
    this._onPointerDown = (event) => {
      if (event.pointerType === 'mouse') {
        this.pointerDown = true;
      } else {
        this.touchPointerId = event.pointerId;
        this.pointerDown = true;
        if (this.canvas.setPointerCapture) {
          try { this.canvas.setPointerCapture(event.pointerId); } catch { /* 忽略捕获失败 */ }
        }
      }
      this._updatePointerPosition(event, this.canvas.getBoundingClientRect());
      event.preventDefault();
    };
    this._onPointerUp = (event) => {
      if (event.pointerType === 'mouse' || event.pointerId === this.touchPointerId) {
        this.pointerDown = false;
        this.touchPointerId = null;
      }
    };
    this._onWheel = (event) => {
      this.wheelDelta += Math.sign(event.deltaY);
    };
    this._onOrientation = (event) => {
      if (event.gamma == null || event.beta == null) return;
      const state = this.orientation;
      const angle = this._screenAngle();
      if (state.angle !== angle) {
        state.angle = angle;
        state.basePitch = null;
        state.baseRoll = null;
      }
      const axes = this._mapToScreenAxes(event.beta, event.gamma, angle);
      state.rawPitch = axes.pitch;
      state.rawRoll = axes.roll;
      state.samples++;
      if (state.basePitch === null || state.baseRoll === null) {
        state.basePitch = axes.pitch;
        state.baseRoll = axes.roll;
      }
    };

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    canvas.addEventListener('pointermove', this._onPointerMove);
    canvas.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('pointercancel', this._onPointerUp);
    canvas.addEventListener('wheel', this._onWheel, { passive: true });
  }

  async enableOrientation() {
    this.orientation.reason = '';
    if (!this.orientation.supported) {
      this.orientation.reason = '设备不支持方向感应';
      return false;
    }
    if (window.isSecureContext === false) {
      this.orientation.reason = '需要 HTTPS 或 localhost';
      return false;
    }
    try {
      const orientationEvent = window.DeviceOrientationEvent;
      if (typeof orientationEvent.requestPermission === 'function') {
        const result = await orientationEvent.requestPermission();
        if (result !== 'granted') {
          this.orientation.reason = '用户拒绝授权';
          return false;
        }
      }
      this.orientation.rawPitch = null;
      this.orientation.rawRoll = null;
      this.orientation.basePitch = null;
      this.orientation.baseRoll = null;
      this.orientation.angle = null;
      this.orientation.samples = 0;
      this.orientation.targetX = 0;
      this.orientation.targetY = 0;
      this.orientation.x = 0;
      this.orientation.y = 0;
      window.addEventListener('deviceorientation', this._onOrientation, { passive: true });
      this.orientation.active = true;
      return true;
    } catch {
      this.orientation.reason = '授权失败，请检查浏览器设置';
      return false;
    }
  }

  disableOrientation() {
    window.removeEventListener('deviceorientation', this._onOrientation);
    this.orientation.active = false;
    this.orientation.x = 0;
    this.orientation.y = 0;
    this.orientation.targetX = 0;
    this.orientation.targetY = 0;
    this.orientation.rawPitch = null;
    this.orientation.rawRoll = null;
    this.orientation.basePitch = null;
    this.orientation.baseRoll = null;
    this.orientation.angle = null;
    this.orientation.samples = 0;
  }

  async toggleOrientation() {
    if (this.orientation.active) {
      this.disableOrientation();
      return false;
    }
    return this.enableOrientation();
  }

  _screenAngle() {
    let angle = 0;
    if (typeof screen !== 'undefined' && screen.orientation?.angle != null) {
      angle = screen.orientation.angle;
    } else if (typeof window.orientation === 'number') {
      angle = window.orientation;
    }
    return ((angle % 360) + 360) % 360;
  }

  _mapToScreenAxes(beta, gamma, angle) {
    switch (angle) {
      case 90:
        return { pitch: gamma, roll: -beta };
      case 180:
        return { pitch: -beta, roll: -gamma };
      case 270:
        return { pitch: -gamma, roll: beta };
      default:
        return { pitch: beta, roll: gamma };
    }
  }

  recalibrateOrientation() {
    if (!this.orientation.active) return;
    this.orientation.basePitch = this.orientation.rawPitch;
    this.orientation.baseRoll = this.orientation.rawRoll;
    this.orientation.targetX = 0;
    this.orientation.targetY = 0;
  }

  _tiltAxis(delta) {
    const magnitude = Math.abs(delta);
    const deadZone = CONFIG.player.tiltDeadZone;
    const fullAngle = CONFIG.player.tiltFullAngle;
    if (magnitude <= deadZone) return 0;
    const normalized = Math.min(1, (magnitude - deadZone) / (fullAngle - deadZone));
    const strength = Math.pow(normalized, CONFIG.player.tiltResponseCurve);
    return Math.sign(delta) * strength;
  }

  update(dt) {
    const state = this.orientation;
    if (!state.active || state.rawPitch === null || state.rawRoll === null) return;
    if (state.basePitch === null || state.baseRoll === null) {
      state.basePitch = state.rawPitch;
      state.baseRoll = state.rawRoll;
    }
    state.targetX = this._tiltAxis(state.rawRoll - state.baseRoll);
    state.targetY = this._tiltAxis(state.basePitch - state.rawPitch);
    state.x = damp(state.x, state.targetX, CONFIG.player.tiltLambda, dt);
    state.y = damp(state.y, state.targetY, CONFIG.player.tiltLambda, dt);
  }

  isDown(...codes) {
    return codes.some((code) => this.keys.has(code));
  }

  consumePressed(code) {
    if (!this.pressed.has(code)) return false;
    this.pressed.delete(code);
    return true;
  }

  clearPressed() {
    this.pressed.clear();
  }

  consumeWheel() {
    const delta = this.wheelDelta;
    this.wheelDelta = 0;
    return delta;
  }

  destroy() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    this.canvas.removeEventListener('pointermove', this._onPointerMove);
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('pointercancel', this._onPointerUp);
    this.canvas.removeEventListener('wheel', this._onWheel);
    window.removeEventListener('deviceorientation', this._onOrientation);
  }
}
