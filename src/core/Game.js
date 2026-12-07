import * as THREE from 'three';
import * as QRCode from 'qrcode';
import { Input } from './Input.js';
import { Player } from '../entities/Player.js';
import { BulletSystem } from '../systems/BulletSystem.js';
import { EnemySystem } from '../systems/EnemySystem.js';
import { WaveManager } from '../systems/WaveManager.js';
import { CollisionSystem } from '../systems/CollisionSystem.js';
import { ScoreSystem } from '../systems/ScoreSystem.js';
import { MissionSystem } from '../systems/MissionSystem.js';
import { AchievementSystem } from '../systems/AchievementSystem.js';
import { ScoreService } from '../systems/ScoreService.js';
import { AimSystem } from '../systems/AimSystem.js';
import { AudioSystem } from '../systems/AudioSystem.js';
import { PowerUpSystem } from '../systems/PowerUpSystem.js';
import { BossSystem } from '../systems/BossSystem.js';
import { ParticleSystem } from '../entities/ParticleSystem.js';
import {
  POWERUP_LABELS,
  POWERUP_KEYS,
  POWERUP_TYPES,
  POWERUP_ICONS,
} from '../entities/PowerUp.js';
import { CONFIG } from '../config.js';
import { damp, rand, randInt, setSeed, getSeed } from './Utils.js';
import { BOSS_VARIANTS, BOSS_VARIANT_NAMES } from '../entities/Boss.js';

const ITEM_KEYS = {
  KeyZ: 'shield',
  KeyX: 'weapon',
  KeyC: 'speed',
  KeyV: 'heal',
  KeyB: 'bomb',
};

const WEAPON_KEYS = {
  Digit1: 1,
  Digit2: 2,
  Digit3: 3,
};

const WEAPON_NAMES = ['单发', '三连发', '散射'];

const ENVIRONMENT_NAMES = {
  normal: '标准',
  fog: '低能见度',
  rapid: '超载弹道',
  rich: '资源富集',
};

export class Game {
  constructor(canvas, hud) {
    this.canvas = canvas;
    this.hud = hud;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x05070f);
    this.scene.fog = new THREE.Fog(0x05070f, 28, 95);

    this.camera = new THREE.PerspectiveCamera(CONFIG.camera.fov, 1, 0.1, 200);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.input = new Input(canvas);
    this._addLights();
    this._addStarfield();

    this.player = new Player(this.input);
    this.scene.add(this.player.object);

    this.bulletSystem = new BulletSystem(this.scene);
    this.particleSystem = new ParticleSystem(this.scene);
    this.enemySystem = new EnemySystem(this.scene);
    this.scoreSystem = new ScoreSystem();
    this.missionSystem = new MissionSystem();
    this.achievementSystem = new AchievementSystem();
    this.scoreService = new ScoreService();
    this._boardOpen = false;
    this._submitting = false;
    this._lastRun = null;
    this.aimSystem = new AimSystem();
    this.audioSystem = new AudioSystem();
    this._wasAimLocked = false;
    this._lastMissAt = -1;
    this._focusPointer = false;
    this.powerUpSystem = new PowerUpSystem(this.scene);
    this.bossSystem = new BossSystem(this.scene);
    this.level = 1;
    this.unlockedWeaponLevel = 1;
    this.nextBossScore = CONFIG.score.bossFirstAt;
    this.inventory = Object.fromEntries(POWERUP_TYPES.map((type) => [type, 0]));
    this.itemCooldown = 0;
    this.itemCooldownMax = 6;
    this.weaponDamageMultiplier = 1;
    this.shakeTimer = 0;
    this.slowTimer = 0;
    this.rewardPending = false;
    this.shieldJustUsedTimer = 0;
    this.lastPickedType = null;
    this.nextComboChest = 10;
    this.environment = 'normal';
    this.routeModifier = null;
    this.stats = {
      maxCombo: 0,
      kills: 0,
      bossDamage: 0,
      bestHit: 0,
      bossKills: 0,
      noHitMissions: 0,
      bombKills: 0,
      maxWeapon: 1,
    };

    this.gameOver = false;
    this.paused = false;
    this._boardTimer = null;

    this._cacheHud();
    this._bindHudEvents();
    if (this.input.orientation.supported && window.isSecureContext === false) {
      if (this._tiltToggleEl) this._tiltToggleEl.textContent = '需HTTPS';
    }
    this.waveManager = new WaveManager(
      this.enemySystem,
      (wave, level, isBossWave, isBufferWave) => {
        this._applyEnvironment(wave);
        if (this.routeModifier === 'safe') {
          this.waveManager.toSpawn = Math.max(2, Math.floor(this.waveManager.toSpawn * 0.7));
        } else if (this.routeModifier === 'danger') {
          this.waveManager.toSpawn = Math.ceil(this.waveManager.toSpawn * 1.3);
        }
        this.missionSystem.startWave(wave, isBossWave);
        this._showBanner(
          isBossWave
            ? `第 ${wave} 波 · BOSS 关卡`
            : isBufferWave
              ? `第 ${wave} 波 · 补给缓冲`
              : `第 ${wave} 波 · 难度 ${level}`,
        );
      },
      (level) => this._spawnBoss(level, BOSS_VARIANTS[(level - 1) % BOSS_VARIANTS.length]),
    );
    this.collisionSystem = new CollisionSystem({
      bulletSystem: this.bulletSystem,
      enemySystem: this.enemySystem,
      bossSystem: this.bossSystem,
      particleSystem: this.particleSystem,
      onEnemyHit: (enemy, bullet, killed) => this._onHit(enemy, bullet, killed),
      onEnemyKilled: (enemy, reason) => this._onEnemyKilled(enemy, reason),
      onBossHit: (boss, bullet, killed) => this._onHit(boss, bullet, killed),
      onBossKilled: () => this._onBossKilled(),
      onPlayerHit: (damage) => this._hitPlayer(damage),
      onHeroMiss: () => this._onMiss(),
    });
    this.collisionSystem.setPlayerPosition(this.player.position);
    this.waveManager.start();

    this.camera.position.set(...CONFIG.camera.offset);
    this._camDesired = new THREE.Vector3();
    this.clock = new THREE.Clock();
    this.elapsed = 0;

    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    this._onVisibility = () => {
      if (document.visibilityState === 'hidden') this._persistCurrentRun();
    };
    this._onBeforeUnload = () => this._persistCurrentRun();
    document.addEventListener('visibilitychange', this._onVisibility);
    window.addEventListener('beforeunload', this._onBeforeUnload);
    this.resize();
  }

  _persistCurrentRun() {
    if (this.gameOver || this._lastRun) return;
    const score = this.scoreSystem.score;
    if (score <= 0) return;
    this.scoreService.saveLocal({
      score,
      wave: this.waveManager.wave,
      level: this.level,
      kills: this.stats.kills,
      combo: this.scoreSystem.multiplier,
    });
  }

  _bindHudEvents() {
    this._itemToggleEl?.addEventListener('click', () => this._setPaused(!this.paused));
    this._tiltToggleEl?.addEventListener('click', () => this._toggleOrientation());
    this._itemResumeEl?.addEventListener('click', () => this._setPaused(false));
    for (const card of this._itemCards) {
      card.addEventListener('click', () => this._tryUseItem(card.dataset.item));
    }
    for (const button of this._bossRewardButtons) {
      button.addEventListener('click', () => this._resolveBossReward(button.dataset.reward));
    }
    this._resultRestartEl?.addEventListener('click', () => this.restart());
    this._seedToggleEl?.addEventListener('click', () => this._toggleSeed());
    for (const button of this._routeButtons) {
      button.addEventListener('click', () => this._chooseRoute(button.dataset.route));
    }
    this._soundToggleEl?.addEventListener('click', () => {
      const muted = this.audioSystem.toggleMute();
      this._soundToggleEl.textContent = muted ? '音效关' : '音效开';
      this._soundToggleEl.classList.toggle('muted', muted);
      this.audioSystem.ui();
    });
    const focusEl = this._focusToggleEl;
    if (focusEl) {
      const press = (event) => {
        event.preventDefault();
        this._focusPointer = true;
        focusEl.classList.add('active');
      };
      const release = () => {
        this._focusPointer = false;
        focusEl.classList.remove('active');
      };
      focusEl.addEventListener('pointerdown', press);
      focusEl.addEventListener('pointerup', release);
      focusEl.addEventListener('pointerleave', release);
      focusEl.addEventListener('pointercancel', release);
    }
    this._boardToggleEl?.addEventListener('click', () => this._showBoard());
    this._boardCloseEl?.addEventListener('click', () => this._closeBoard());
    this._boardRefreshEl?.addEventListener('click', () => this._refreshBoard());
    this._resultBoardEl?.addEventListener('click', () => this._showBoard());
    this._scoreSubmitEl?.addEventListener('click', () => this._submitScore());
    this._copyLinkEl?.addEventListener('click', () => this._copyGameLink());
    this._qrToggleEl?.addEventListener('click', () => this._showQr());
    this._qrCloseEl?.addEventListener('click', () => this._closeQr());
    this._qrCopyEl?.addEventListener('click', () => this._copyQrUrl());
  }

  _setPaused(value) {
    if (this.gameOver) return;
    if (this.rewardPending || this._boardOpen || this._routePanelEl?.classList.contains('show')) return;
    this.paused = value;
    this._itemPanelEl?.classList.toggle('show', value);
    if (this._itemToggleLabelEl) {
      this._itemToggleLabelEl.textContent = value ? '继续' : '道具';
    }
  }

  async _toggleOrientation() {
    clearTimeout(this._tiltWatchTimer);
    const enabled = await this.input.toggleOrientation();
    const reason = this.input.orientation.reason;
    if (this._tiltToggleEl) {
      this._tiltToggleEl.textContent = enabled ? '体感已开' : reason ? '体感不可用' : '体感关闭';
      this._tiltToggleEl.classList.toggle('active', enabled);
    }
    this._showBanner(
      enabled
        ? '体感控制已启用 · 倾斜手机操控'
        : reason
          ? `体感不可用：${reason}`
          : '体感控制已关闭',
    );
    if (enabled) {
      this._tiltWatchTimer = setTimeout(() => {
        if (this.input.orientation.active && this.input.orientation.samples === 0) {
          this.input.orientation.reason = '未收到方向数据';
          if (this._tiltToggleEl) {
            this._tiltToggleEl.textContent = '体感无数据';
            this._tiltToggleEl.classList.remove('active');
          }
          this._showBanner('体感无数据：请检查浏览器传感器权限');
        }
      }, 1800);
    }
    if (enabled && this._tiltMeterEl) {
      this._tiltMeterEl.classList.add('show');
      clearTimeout(this._tiltMeterTimer);
      this._tiltMeterTimer = setTimeout(() => this._tiltMeterEl.classList.remove('show'), 3000);
    }
  }

  _addLights() {
    this.scene.add(new THREE.AmbientLight(0x9ab4ff, 0.65));

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.7);
    keyLight.position.set(6, 9, 5);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x4fc3ff, 0.7);
    rimLight.position.set(-5, -2, -6);
    this.scene.add(rimLight);
  }

  _addStarfield() {
    const count = 700;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = rand(-32, 32);
      positions[i * 3 + 1] = rand(-22, 22);
      positions[i * 3 + 2] = rand(-85, 8);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({
      color: 0x9ec5ff,
      size: 0.075,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.starfield = new THREE.Points(geometry, material);
    this.scene.add(this.starfield);
  }

  start() {
    this.clock.start();
    this._loop();
  }

  _loop = () => {
    requestAnimationFrame(this._loop);
    const realDt = Math.min(this.clock.getDelta(), 0.05);
    this.slowTimer = Math.max(0, this.slowTimer - realDt);
    this.shakeTimer = Math.max(0, this.shakeTimer - realDt);
    const dt = this.slowTimer > 0 ? realDt * 0.35 : realDt;
    this.elapsed += dt;

    if (this.input.isDown('KeyR')) this.restart();

    this.input.update(dt);
    this._handleItemInput();
    this._updateFov(realDt);
    this._updateCamera(dt);

    if (!this.gameOver && !this.paused) {
      this.itemCooldown = Math.max(0, this.itemCooldown - dt);
      this.shieldJustUsedTimer = Math.max(0, this.shieldJustUsedTimer - dt);
      this.player.update(dt, this.elapsed);
      this.aimSystem.update(dt, {
        player: this.player,
        camera: this.camera,
        enemies: this.enemySystem.active,
        boss: this.bossSystem.entity,
        width: this.canvas.clientWidth || window.innerWidth,
        height: this.canvas.clientHeight || window.innerHeight,
      });
      if (this.aimSystem.locked && !this._wasAimLocked) this.audioSystem.lock();
      this._wasAimLocked = this.aimSystem.locked;
      if (this.player.shouldFire) {
        // 首次开火即视为“已登录并开始游玩”，登记累计玩家数
        this.scoreService.registerPlay();
        this.bulletSystem.fireHero(
          this.player,
          this.player.weaponLevel,
          this.weaponDamageMultiplier,
          this.environment === 'rapid' ? 1.2 : 1,
          this.aimSystem,
        );
      }
      this.bulletSystem.update(dt);

      const context = {
        player: this.player,
        bulletSystem: this.bulletSystem,
        enemySystem: this.enemySystem,
        particleSystem: this.particleSystem,
        level: this.level,
        routeModifier: this.routeModifier,
        onPhaseChange: (phase) => this._onBossPhase(phase),
      };
      this.enemySystem.update(dt, context);
      this.bossSystem.update(dt, context);
      this.waveManager.update(dt, {
        ...context,
        onWaveClear: (wave) => {
          if (this.missionSystem.onWaveClear()) this._completeMission();
          this.routeModifier = null;
          if (wave % 5 === 0) {
            this._showRouteChoice();
          } else {
            this._showBanner(`第 ${wave} 波完成`);
          }
        },
      });
      this.collisionSystem.update();
      this.scoreSystem.update(dt);
      if (this.scoreSystem.combo === 0) this.nextComboChest = CONFIG.score.comboChestEvery;
      if (this.scoreSystem.combo >= this.nextComboChest) {
        this.powerUpSystem.spawnRandom(this.player.position, this.player.position, 2);
        this.scoreSystem.onBonus(CONFIG.score.comboChestBonus);
        this._showBanner(
          `连击 ${this.nextComboChest} 宝箱！+${CONFIG.score.comboChestBonus}`,
        );
        this.nextComboChest += CONFIG.score.comboChestEvery;
      }
      if (this.missionSystem.onCombo(this.scoreSystem.multiplier)) this._completeMission();
      const freshAchievements = this.achievementSystem.update(this.stats);
      if (freshAchievements.length) {
        this._showBanner(`成就解锁：${freshAchievements.join('、')}`);
      }
      this._updateWeaponUnlocks();
      if (!this.bossSystem.active && this.scoreSystem.score >= this.nextBossScore) {
        this.nextBossScore += CONFIG.score.bossScoreStep;
        this._spawnBoss(
          this.level,
          BOSS_VARIANTS[(this.level - 1) % BOSS_VARIANTS.length],
        );
      }
      this.powerUpSystem.update(dt, this.player.position, (type) =>
        this._collectPowerUp(type),
      );
    }

    this.particleSystem.update(dt);
    this._updateHud();
    this._updateStarfield(dt);
    this.input.clearPressed();

    this.renderer.render(this.scene, this.camera);
  };

  _updateFov(realDt) {
    const cfg = CONFIG.camera;
    const focusHeld = this.input.isDown('KeyF') || this._focusPointer;
    const target = focusHeld ? cfg.focusFov : cfg.fov;
    const before = this.camera.fov;
    this.camera.fov = damp(before, target, cfg.fovLambda, realDt);
    if (Math.abs(this.camera.fov - target) < 0.02) this.camera.fov = target;
    if (this.camera.fov !== before) this.camera.updateProjectionMatrix();
    this._focusing = focusHeld;
  }

  _updateCamera(dt) {
    const offset = CONFIG.camera.offset;
    const boss = this.bossSystem.entity;
    const push = boss.active && boss.entering ? -3 : 0;
    this._camDesired.set(
      this.player.position.x + offset[0],
      this.player.position.y + offset[1],
      this.player.position.z + offset[2] + push,
    );
    const alpha = 1 - Math.exp(-CONFIG.camera.lambda * dt);
    this.camera.position.lerp(this._camDesired, alpha);
    this.camera.lookAt(
      this.player.position.x * 0.35,
      this.player.position.y * 0.35,
      this.player.position.z - CONFIG.camera.lookAhead,
    );
    if (this.shakeTimer > 0) {
      this.camera.position.x += rand(-0.18, 0.18);
      this.camera.position.y += rand(-0.18, 0.18);
    }
  }

  _updateStarfield(dt) {
    const position = this.starfield.geometry.attributes.position;
    const array = position.array;
    for (let i = 2; i < array.length; i += 3) {
      array[i] += dt * 3.5;
      if (array[i] > 8) array[i] = -85;
    }
    position.needsUpdate = true;
  }

  _cacheHud() {
    this._scoreEl = this.hud.querySelector('#score');
    this._bestScoreEl = this.hud.querySelector('#best-score');
    this._waveEl = this.hud.querySelector('#wave');
    this._enemiesEl = this.hud.querySelector('#enemies');
    this._hpEl = this.hud.querySelector('#hp');
    this._comboEl = this.hud.querySelector('#combo');
    this._powerEl = this.hud.querySelector('#powerups');
    this._itemsEl = this.hud.querySelector('#items');
    this._comboPopEl = this.hud.querySelector('#combo-pop');
    this._bannerEl = this.hud.querySelector('#banner');
    this._bossBarEl = this.hud.querySelector('#bossbar');
    this._bossFillEl = this.hud.querySelector('#bossbar-fill');
    this._bossPhaseEl = this.hud.querySelector('#bossbar-phase');
    this._itemToggleEl = this.hud.querySelector('#item-toggle');
    this._itemToggleLabelEl = this.hud.querySelector('.item-toggle-label');
    this._itemBadgesEl = this.hud.querySelector('#item-badges');
    this._tiltToggleEl = this.hud.querySelector('#tilt-toggle');
    this._itemPanelEl = this.hud.querySelector('#item-panel');
    this._itemPanelCdEl = this.hud.querySelector('#item-panel-cd');
    this._itemResumeEl = this.hud.querySelector('#item-resume');
    this._itemCards = [...this.hud.querySelectorAll('.item-card')];
    this._missionEl = this.hud.querySelector('#mission');
    this._tiltMeterEl = this.hud.querySelector('#tilt-meter');
    this._tiltDotEl = this.hud.querySelector('#tilt-dot');
    this._bossRewardEl = this.hud.querySelector('#boss-reward');
    this._bossRewardButtons = [...this.hud.querySelectorAll('[data-reward]')];
    this._hitFlashEl = this.hud.querySelector('#hit-flash');
    this._resultPanelEl = this.hud.querySelector('#result-panel');
    this._resultHighlightsEl = this.hud.querySelector('#result-highlights');
    this._resultRestartEl = this.hud.querySelector('#result-restart');
    this._environmentEl = this.hud.querySelector('#environment');
    this._seedToggleEl = this.hud.querySelector('#seed-toggle');
    this._routePanelEl = this.hud.querySelector('#route-panel');
    this._routeButtons = [...this.hud.querySelectorAll('[data-route]')];
    this._achievementsEl = this.hud.querySelector('#achievements');
    this._bossNameEl = this.hud.querySelector('#bossbar-name');
    this._crosshairEl = this.hud.querySelector('#crosshair');
    this._crossHitEl = this.hud.querySelector('.cross-hit');
    this._crossDistanceEl = this.hud.querySelector('#crosshair-distance');
    this._soundToggleEl = this.hud.querySelector('#sound-toggle');
    this._focusToggleEl = this.hud.querySelector('#focus-toggle');
    this._boardToggleEl = this.hud.querySelector('#board-toggle');
    this._boardPanelEl = this.hud.querySelector('#board-panel');
    this._boardCloseEl = this.hud.querySelector('#board-close');
    this._boardRefreshEl = this.hud.querySelector('#board-refresh');
    this._boardCountEl = this.hud.querySelector('#board-count');
    this._boardStatusEl = this.hud.querySelector('#board-status');
    this._boardMeEl = this.hud.querySelector('#board-me');
    this._boardListEl = this.hud.querySelector('#board-list');
    this._resultBoardEl = this.hud.querySelector('#result-board');
    this._playerNameEl = this.hud.querySelector('#player-name');
    this._scoreSubmitEl = this.hud.querySelector('#score-submit');
    this._submitStatusEl = this.hud.querySelector('#submit-status');
    this._localBestEl = this.hud.querySelector('#local-best');
    this._copyLinkEl = this.hud.querySelector('#copy-link');
    this._qrToggleEl = this.hud.querySelector('#qr-toggle');
    this._qrPanelEl = this.hud.querySelector('#qr-panel');
    this._qrCloseEl = this.hud.querySelector('#qr-close');
    this._qrImageEl = this.hud.querySelector('#qr-image');
    this._qrUrlEl = this.hud.querySelector('#qr-url');
    this._qrNoteEl = this.hud.querySelector('#qr-note');
    this._qrCopyEl = this.hud.querySelector('#qr-copy');
    this._qrUrl = '';
  }

  _updateHud() {
    if (this._scoreEl) this._scoreEl.textContent = `分数: ${this.scoreSystem.score}`;
    if (this._bestScoreEl) {
      const best = this.scoreService.localBest.score || 0;
      const isRecord = this.scoreSystem.score > best;
      this._bestScoreEl.textContent = `历史最高: ${Math.max(best, this.scoreSystem.score)}${isRecord ? ' · 新纪录' : ''}`;
      this._bestScoreEl.classList.toggle('new-record', isRecord);
    }
    if (this._waveEl) {
      this._waveEl.textContent = `波次: ${this.waveManager.wave} · 难度: ${this.waveManager.level}`;
    }
    if (this._enemiesEl) this._enemiesEl.textContent = `敌机: ${this.enemySystem.activeCount}`;
    if (this._hpEl) this._hpEl.textContent = `生命: ${Math.max(0, this.player.hp)}`;
    if (this._comboEl) {
      this._comboEl.textContent = `连击: x${this.scoreSystem.multiplier.toFixed(1)} (${this.scoreSystem.combo})`;
      this._comboEl.classList.toggle('hot', this.scoreSystem.multiplier >= 2);
    }
    if (this._powerEl) {
      const damage = CONFIG.weapon.damage[this.player.weaponLevel - 1];
      this._powerEl.textContent = `武器: ${this._weaponName()}(伤害${damage}) · 护盾: ${this.player.shield} · 加速: ${Math.max(0, this.player.speedBoostTimer).toFixed(1)}s`;
    }
    if (this._itemsEl) {
      const slots = POWERUP_TYPES.map(
        (type) => `${POWERUP_KEYS[type]}${POWERUP_LABELS[type]}:${this.inventory[type]}`,
      ).join(' ');
      const cooldown = this.itemCooldown > 0 ? `${this.itemCooldown.toFixed(1)}s` : '就绪';
      this._itemsEl.textContent = `道具 ${slots} · 冷却:${cooldown}`;
      this._itemsEl.classList.toggle('cooling', this.itemCooldown > 0);
    }
    if (this._itemBadgesEl) {
      this._itemBadgesEl.innerHTML = POWERUP_TYPES
        .filter((type) => this.inventory[type] > 0)
        .map(
          (type) =>
            `<span class="pickup-badge badge-${type}">${POWERUP_ICONS[type]}<i>${this.inventory[type]}</i></span>`,
        )
        .join('');
    }
    for (const card of this._itemCards) {
      const type = card.dataset.item;
      const countEl = card.querySelector('.count');
      if (countEl) countEl.textContent = this.inventory[type];
      card.classList.toggle('empty', this.inventory[type] === 0);
      card.classList.toggle('locked', this.itemCooldown > 0);
    }
    if (this._itemPanelCdEl) {
      this._itemPanelCdEl.textContent = this.itemCooldown > 0
        ? `冷却 ${this.itemCooldown.toFixed(1)}s`
        : '可选择一个道具';
    }
    if (this._bossBarEl && this._bossFillEl && this._bossPhaseEl) {
      const boss = this.bossSystem.entity;
      if (boss.active) {
        this._bossBarEl.classList.add('show');
        const ratio = Math.max(0, boss.hp / boss.maxHp);
        this._bossFillEl.style.width = `${ratio * 100}%`;
        this._bossPhaseEl.textContent = `阶段 ${boss.phase}`;
        if (this._bossNameEl) {
          this._bossNameEl.textContent = `BOSS · ${BOSS_VARIANT_NAMES[boss.variant] || BOSS_VARIANT_NAMES.standard}`;
        }
      } else {
        this._bossBarEl.classList.remove('show');
      }
    }
    if (this._missionEl) this._missionEl.textContent = this.missionSystem.hudText;
    if (this._environmentEl) {
      this._environmentEl.textContent = `环境: ${ENVIRONMENT_NAMES[this.environment]}`;
    }
    if (this._tiltDotEl && this.input.orientation.active) {
      this._tiltDotEl.style.left = `${50 + this.input.orientation.x * 38}%`;
      this._tiltDotEl.style.top = `${50 - this.input.orientation.y * 38}%`;
    }
    if (this._crosshairEl) {
      const visible = !this.gameOver && !this.paused;
      this._crosshairEl.classList.toggle('hidden', !visible);
      if (visible) {
        this._crosshairEl.style.transform =
          `translate(${this.aimSystem.screenX.toFixed(1)}px, ${this.aimSystem.screenY.toFixed(1)}px) translate(-50%, -50%)`;
        this._crosshairEl.style.setProperty(
          '--cross-size',
          `${this.aimSystem.crossSize.toFixed(1)}px`,
        );
        this._crosshairEl.classList.toggle('locked', this.aimSystem.locked);
        this._crosshairEl.classList.toggle('focusing', !!this._focusing);
        if (this._crossDistanceEl) {
          this._crossDistanceEl.textContent = this.aimSystem.locked
            ? `${Math.round(this.aimSystem.targetDistance)}m`
            : '';
        }
      }
    }
  }

  _weaponName() {
    return WEAPON_NAMES[this.player.weaponLevel - 1] || WEAPON_NAMES[0];
  }

  _showBanner(text) {
    if (!this._bannerEl) return;
    this._bannerEl.textContent = text;
    this._bannerEl.classList.add('show');
    clearTimeout(this._bannerTimer);
    this._bannerTimer = setTimeout(() => this._bannerEl.classList.remove('show'), 1600);
  }

  _onHit(target, bullet, killed) {
    if (target === this.bossSystem.entity) {
      this.stats.bossDamage += bullet.damage;
    }
    const multiplier = this.scoreSystem.multiplier;
    const tier =
      multiplier >= CONFIG.score.comboMax - 0.25
        ? 3
        : multiplier >= CONFIG.score.comboMax - 0.5
          ? 2
          : 1;
    const color = tier === 3 ? 0xff2e5f : tier === 2 ? 0xffd34f : 0xffe08a;
    if (tier >= 2) this.particleSystem.explode(bullet.position, color, tier * 3);
    if (tier === 3) this.shakeTimer = 0.12;
    this._showHitmarker(killed);
    this.audioSystem.hit(tier, killed);
  }

  _showHitmarker(killed) {
    if (!this._crosshairEl || !this._crossHitEl) return;
    this._crossHitEl.classList.toggle('kill', killed);
    this._crosshairEl.classList.remove('hit');
    void this._crosshairEl.offsetWidth;
    this._crosshairEl.classList.add('hit');
    clearTimeout(this._hitMarkerTimer);
    this._hitMarkerTimer = setTimeout(() => this._crosshairEl?.classList.remove('hit'), 260);
  }

  _onMiss() {
    if (this.elapsed - this._lastMissAt < 0.18) return;
    this._lastMissAt = this.elapsed;
    if (this._crosshairEl) {
      this._crosshairEl.classList.remove('miss');
      void this._crosshairEl.offsetWidth;
      this._crosshairEl.classList.add('miss');
      clearTimeout(this._missMarkerTimer);
      this._missMarkerTimer = setTimeout(() => this._crosshairEl?.classList.remove('miss'), 320);
    }
    this.audioSystem.miss();
  }

  _completeMission() {
    if (this.missionSystem.mission?.type === 'noHit') this.stats.noHitMissions++;
    this.scoreSystem.onBonus(CONFIG.score.missionBonus);
    this.powerUpSystem.spawnRandom(this.player.position, this.player.position, 1);
    this._showBanner(`任务完成 +${CONFIG.score.missionBonus} · 奖励道具`);
  }

  _onBossPhase(phase) {
    this.slowTimer = 0.35;
    this._showBanner(`BOSS 阶段 ${phase} · ${phase === 2 ? '召唤增援' : '狂暴加速'}`);
  }

  _applyEnvironment(wave) {
    if (wave > 1 && (wave - 1) % 3 === 0) {
      const environments = ['normal', 'fog', 'rapid', 'rich'];
      this.environment = environments[randInt(0, environments.length - 1)];
      if (this.environment === 'fog') {
        this.scene.fog.near = 18;
        this.scene.fog.far = 60;
      } else {
        this.scene.fog.near = 28;
        this.scene.fog.far = 95;
      }
      this._showBanner(`章节环境：${ENVIRONMENT_NAMES[this.environment]}`);
    }
  }

  _toggleSeed() {
    const current = getSeed();
    if (current) {
      setSeed(null);
      this.restart(true);
      this._showBanner('已退出种子模式');
    } else {
      const input = window.prompt('输入种子（相同种子生成相同波次）:', 'ace');
      if (input === null || !input.trim()) return;
      setSeed(input.trim());
      this.restart(true);
      this._showBanner(`种子模式：${input}`);
    }
    if (this._seedToggleEl) {
      const active = getSeed() !== null;
      this._seedToggleEl.classList.toggle('active', active);
      this._seedToggleEl.textContent = active ? '种子已开' : '种子模式';
    }
  }

  _showRouteChoice() {
    this.paused = true;
    this._itemPanelEl?.classList.remove('show');
    this._bossRewardEl?.classList.remove('show');
    this._routePanelEl?.classList.add('show');
  }

  _chooseRoute(route) {
    this.routeModifier = route;
    this.paused = false;
    this._routePanelEl?.classList.remove('show');
    this._showBanner(route === 'safe' ? '已选择安全航线' : '已选择危险航线');
  }

  _showBossReward() {
    this.rewardPending = true;
    this.paused = true;
    this._itemPanelEl?.classList.remove('show');
    this._bossRewardEl?.classList.add('show');
  }

  _resolveBossReward(type) {
    if (!this.rewardPending) return;
    let message = '';
    if (type === 'weapon') {
      this.weaponDamageMultiplier += 0.1;
      message = '武器伤害 +10%';
    } else if (type === 'shield') {
      this.player.addShield();
      this.player.addShield();
      message = '护盾 +2';
    } else if (type === 'score') {
      const bonus = CONFIG.score.bossScoreReward;
      this.scoreSystem.onBonus(bonus);
      message = `分数 +${bonus}`;
    }
    this.rewardPending = false;
    this.paused = false;
    this._bossRewardEl?.classList.remove('show');
    this._showBanner(`已选择：${message}`);
  }

  _onEnemyKilled(enemy, reason) {
    if (reason === 'shot') {
      const gained = this.scoreSystem.onKill(enemy.score);
      this.scoreService.registerPlay();
      this.stats.kills++;
      this.stats.maxCombo = Math.max(this.stats.maxCombo, this.scoreSystem.multiplier);
      this.stats.bestHit = Math.max(this.stats.bestHit, gained);
      if (enemy.affix === 'splitter') {
        for (let i = 0; i < 2; i++) {
          this.enemySystem.spawn('charger', {
            x: enemy.position.x + (i === 0 ? -0.7 : 0.7),
            y: enemy.position.y,
            z: enemy.position.z,
            level: this.level,
            playerX: this.player.position.x,
          });
        }
        this._showBanner('分裂敌机出现！');
      }
      if (this.missionSystem.onEnemyKilled(enemy)) this._completeMission();
      const multiplier = this.scoreSystem.multiplier;
      const tier =
        multiplier >= CONFIG.score.comboMax - 0.25
          ? 3
          : multiplier >= CONFIG.score.comboMax - 0.5
            ? 2
            : 1;
      const color = tier === 3 ? 0xff2e5f : tier === 2 ? 0xffd34f : 0xff6a3c;
      this.particleSystem.explode(enemy.position, color, 24 + tier * 4);
      const dropChance = enemy.type === 'shooter' ? 0.4 : 0.22;
      const dropMultiplier =
        (this.environment === 'rich' ? 1.6 : 1) *
        (this.routeModifier === 'danger' ? 1.3 : this.routeModifier === 'safe' ? 0.8 : 1);
      this.powerUpSystem.maybeDrop(
        enemy.position,
        this.player.position,
        Math.min(0.95, dropChance * dropMultiplier),
      );
      this._showCombo(gained);
    }
  }

  _spawnBoss(level, variant = 'standard') {
    if (!this.bossSystem.spawn(level, variant)) return;
    this.bulletSystem.clearEnemyBullets();
    this._showBanner(`BOSS 来袭 · ${BOSS_VARIANT_NAMES[variant]}`);
  }

  _onBossKilled() {
    const boss = this.bossSystem.entity;
    this.stats.bossKills++;
    this.audioSystem.boss();
    this.particleSystem.explode(boss.position, 0xffd34f, 60);
    this.scoreSystem.onBonus(CONFIG.score.bossBonusPerLevel * this.level);
    if (this.missionSystem.onBossKilled()) this._completeMission();
    this.powerUpSystem.spawnRandom(boss.position, this.player.position, 6 + this.level);
    this.level++;
    this.waveManager.level = this.level;
    this.waveManager.pauseSpawning(8);
    this.nextBossScore = this.scoreSystem.score + CONFIG.score.bossAfterBonus;
    this._showBossReward();
  }

  _hitPlayer(damage) {
    if (this.gameOver || this.player.invulnerable > 0) return;
    if (this.player.shield > 0) {
      const perfect = this.shieldJustUsedTimer > 0;
      this.player.shield--;
      this.player.invulnerable = 0.6;
      this.particleSystem.explode(this.player.position, 0x4fe0ff, 14);
      if (perfect) {
        this.scoreSystem.onBonus(CONFIG.score.perfectBlockBonus);
        this._showBanner(`完美格挡 +${CONFIG.score.perfectBlockBonus}`);
      } else {
        this._showBanner('护盾抵消');
      }
      return;
    }
    this.missionSystem.onPlayerHit();
    this.player.hp -= damage;
    this.audioSystem.hurt();
    this.player.invulnerable = 1.2;
    this.slowTimer = Math.max(this.slowTimer, 0.25);
    this.particleSystem.explode(this.player.position, 0x66ccff, 18);
    if (this._hitFlashEl) {
      this._hitFlashEl.classList.remove('show');
      void this._hitFlashEl.offsetWidth;
      this._hitFlashEl.classList.add('show');
    }
    if (this.player.hp <= 0) {
      this.gameOver = true;
      this._showResult();
    } else {
      this._showBanner('被击中！');
    }
  }

  _showResult() {
    this.paused = true;
    this._itemPanelEl?.classList.remove('show');
    this._bossRewardEl?.classList.remove('show');
    this._routePanelEl?.classList.remove('show');
    this._boardPanelEl?.classList.remove('show');
    this._boardOpen = false;
    this._stopBoardRefresh();

    this._lastRun = {
      score: this.scoreSystem.score,
      wave: this.waveManager.wave,
      level: this.level,
      kills: this.stats.kills,
      combo: this.scoreSystem.multiplier,
    };
    const local = this.scoreService.saveLocal(this._lastRun);
    if (this._localBestEl) {
      this._localBestEl.textContent = `本地最高：${local.best.score} 分${local.isNew ? ' · 新纪录！' : ''}`;
    }
    if (this._playerNameEl) this._playerNameEl.value = this.scoreService.name;
    this._setSubmitStatus('');
    if (this._scoreSubmitEl) this._scoreSubmitEl.disabled = false;

    this.achievementSystem.update(this.stats);
    if (this._achievementsEl) {
      const names = this.achievementSystem.names;
      this._achievementsEl.textContent = names.length
        ? `已解锁成就 (${names.length})：${names.join('、')}`
        : '尚未解锁成就 · 继续挑战！';
    }
    if (this._resultHighlightsEl) {
      this._resultHighlightsEl.innerHTML = `
        <div>最高倍率: x${this.stats.maxCombo.toFixed(1)}</div>
        <div>击落总数: ${this.stats.kills}</div>
        <div>Boss 伤害: ${Math.round(this.stats.bossDamage)}</div>
        <div>单次最高分: ${this.stats.bestHit}</div>
        <div>最终得分: ${this.scoreSystem.score}</div>
        <div>到达关卡: ${this.level}</div>
      `;
    }
    this._resultPanelEl?.classList.add('show');
  }

  async _copyGameLink() {
    const url = `${window.location.origin}${window.location.pathname}`;
    try {
      await navigator.clipboard.writeText(url);
      this._showBanner('游戏链接已复制，可直接分享');
    } catch {
      window.prompt('复制以下链接分享游戏：', url);
    }
  }

  _isPublicSecureHost() {
    const host = window.location.hostname;
    if (window.location.protocol !== 'https:') return false;
    if (host === 'localhost' || host === '127.0.0.1' || host === '::1') return false;
    if (/^10\./.test(host)) return false;
    if (/^192\.168\./.test(host)) return false;
    if (/^172\.(1[6-9]|2\d|3[01])\./.test(host)) return false;
    if (/^169\.254\./.test(host)) return false;
    return true;
  }

  _resolvePhoneUrl() {
    const url = `${window.location.origin}${window.location.pathname}`;
    this._qrUrl = url;
    if (this._qrUrlEl) this._qrUrlEl.textContent = url;
    if (this._qrNoteEl) {
      this._qrNoteEl.textContent = this._isPublicSecureHost()
        ? '这是当前游戏页面的公网 HTTPS 地址，手机扫码或复制链接即可打开，体感控制可用。'
        : '请用手机扫描当前页面地址；若本机不是 HTTPS，体感控制可能不可用。';
    }
    return url;
  }

  async _showQr() {
    this._qrPanelEl?.classList.add('show');
    const url = await this._resolvePhoneUrl();
    if (!this._qrImageEl) return;
    try {
      const dataUrl = await QRCode.toDataURL(url, {
        width: 220,
        margin: 1,
        color: { dark: '#0b1220', light: '#ffffff' },
      });
      this._qrImageEl.src = dataUrl;
    } catch {
      this._qrImageEl.src = '';
      this._showBanner('二维码生成失败，请复制地址手动打开');
    }
  }

  _closeQr() {
    this._qrPanelEl?.classList.remove('show');
  }

  async _copyQrUrl() {
    const url = this._qrUrl || window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      this._showBanner('手机访问地址已复制');
    } catch {
      window.prompt('复制以下地址在手机打开：', url);
    }
  }

  _setSubmitStatus(text, error = false) {
    if (!this._submitStatusEl) return;
    this._submitStatusEl.textContent = text;
    this._submitStatusEl.classList.toggle('error', error);
  }

  async _submitScore() {
    if (this._submitting || !this._lastRun) return;
    this._submitting = true;
    if (this._scoreSubmitEl) this._scoreSubmitEl.disabled = true;
    this._setSubmitStatus('正在提交…');
    try {
      await this.scoreService.registerPlay();
      const data = await this.scoreService.submit(
        this._lastRun,
        this._playerNameEl?.value || '',
      );
      const scope = data.source === 'online' ? '全球' : '本地';
      const total = data.totalPlayers ? ` · 累计 ${data.totalPlayers} 位玩家` : '';
      this._setSubmitStatus(
        (data.updated
          ? `提交成功 · ${scope}第 ${data.rank ?? 1} 名`
          : `已保留历史最高分 · ${scope}第 ${data.rank ?? '-'} 名`) + total,
      );
      this.audioSystem.ui();
      if (this._boardOpen) this._refreshBoard();
    } catch {
      this._setSubmitStatus(`提交失败：${this.scoreService.lastError || '离线'}`, true);
    } finally {
      this._submitting = false;
      if (this._scoreSubmitEl) this._scoreSubmitEl.disabled = false;
    }
  }

  _stopBoardRefresh() {
    if (this._boardTimer) {
      clearInterval(this._boardTimer);
      this._boardTimer = null;
    }
  }

  _scheduleBoardRefresh() {
    this._stopBoardRefresh();
    // 在线服务不可用时停止自动轮询，避免持续产生失败请求
    if (this.scoreService.source !== 'online') return;
    this._boardTimer = setInterval(() => {
      if (this._boardOpen) this._refreshBoard();
    }, 5000);
  }

  _showBoard() {
    if (this.rewardPending || this._routePanelEl?.classList.contains('show')) return;
    this._boardOpen = true;
    this.paused = true;
    this._itemPanelEl?.classList.remove('show');
    this._boardPanelEl?.classList.add('show');
    this.audioSystem.ui();
    this._refreshBoard();
    this._scheduleBoardRefresh();
  }

  _closeBoard() {
    if (!this._boardOpen) return;
    this._boardOpen = false;
    this._stopBoardRefresh();
    this._boardPanelEl?.classList.remove('show');
    this.paused = this.gameOver;
  }

  async _refreshBoard() {
    if (!this._boardStatusEl) return;
    this._boardStatusEl.textContent = '正在读取全球排行榜…';
    this._boardStatusEl.classList.remove('error');
    try {
      const [stats, board, me] = await Promise.all([
        this.scoreService.fetchStats(),
        this.scoreService.fetchBoard(20),
        this.scoreService.fetchMe(),
      ]);
      this._renderBoard(board, me, stats);
      this._scheduleBoardRefresh();
    } catch {
      this._boardStatusEl.textContent = `排行榜读取失败（${this.scoreService.lastError || '服务不可用'}），仅显示本次最高分`;
      this._boardStatusEl.classList.add('error');
      const local = this.scoreService.localBest;
      this._renderBoard(
        { source: 'local', totalPlayers: 0, totalScores: 0, scores: [] },
        { entry: local.score ? local : null, rank: null },
        { totalPlayers: 0 },
      );
    }
  }

  _renderBoard(board, me, stats = {}) {
    const online = board.source === 'online';
    const scope = online ? '全球排行榜' : '本地模式（在线服务不可用）';
    const totalPlayers = Number(stats.totalPlayers ?? board.totalPlayers ?? 0);
    if (this._boardCountEl) {
      this._boardCountEl.textContent = `累计玩家：${totalPlayers} 人${online ? '' : ' · 仅本机'}`;
    }
    if (this._boardStatusEl && !this._boardStatusEl.classList.contains('error')) {
      const totalScores = Number(board.totalScores ?? (board.scores || []).length);
      const suffix = online ? ' · 每 5 秒自动刷新' : ' · 在线服务恢复后自动切换';
      this._boardStatusEl.textContent = totalScores
        ? `${scope} · ${totalScores} 条最高记录${suffix}`
        : `${scope} · 暂无记录，成为第一名${suffix}`;
    }
    const local = this.scoreService.localBest;
    if (this._boardMeEl) {
      this._boardMeEl.textContent = '';
      const label = document.createElement('strong');
      label.textContent = '我的记录：';
      const best = me?.entry?.score || 0;
      this._boardMeEl.append(
        label,
        document.createTextNode(
          `本次最高 ${local.score || 0} 分 · ${online ? '全球' : '本地'}最高 ${best} 分` +
            (me?.rank ? ` · 第 ${me.rank} 名` : '') +
            (me?.entry?.playerId ? ` · 标识 ${me.entry.playerId}` : ''),
        ),
      );
    }
    const list = this._boardListEl;
    if (!list) return;
    list.textContent = '';
    const rows = board.scores || [];
    if (!rows.length) {
      const empty = document.createElement('div');
      empty.className = 'board-empty';
      empty.textContent = online ? '还没有全球记录，成为第一名' : '还没有本地记录';
      list.append(empty);
      return;
    }
    const myId =
      me?.entry?.playerId || String(this.scoreService.clientId || '').slice(0, 8);
    for (const row of rows) {
      const element = document.createElement('div');
      element.className = 'board-row';
      if (row.rank <= 3) element.classList.add('top');
      if (row.playerId === myId) element.classList.add('self');
      const cells = [
        ['board-rank', `#${row.rank}`],
        ['board-name', `${row.playerId || '匿名'} · ${row.name}`],
        ['board-score', String(row.score)],
        ['board-wave', `W${row.wave}`],
      ];
      for (const [className, text] of cells) {
        const cell = document.createElement('span');
        cell.className = className;
        cell.textContent = text;
        if (className === 'board-name') cell.title = `${row.name} · ${row.device || '浏览器'}`;
        element.append(cell);
      }
      list.append(element);
    }
  }

  _collectPowerUp(type) {
    this.lastPickedType = type;
    this.audioSystem.pickup();
    this.inventory[type] = Math.min(3, this.inventory[type] + 1);
    this.scoreSystem.onBonus(CONFIG.score.pickupBonus);
    this.particleSystem.spark(this.player.position, 0xffffff);
    this._showBanner(`${POWERUP_LABELS[type]} 已收纳 · 按 ${POWERUP_KEYS[type]} 使用`);
    if (this._itemToggleEl) {
      this._itemToggleEl.dataset.last = type;
      this._itemToggleEl.classList.remove('pickup');
      void this._itemToggleEl.offsetWidth;
      this._itemToggleEl.classList.add('pickup');
    }
  }

  _updateWeaponUnlocks() {
    let unlocked = 1;
    for (let level = 2; level <= 3; level++) {
      const byWave = this.waveManager.wave >= CONFIG.weapon.unlockWave[level - 1];
      const byScore = this.scoreSystem.score >= CONFIG.weapon.unlockScore[level - 1];
      if (byWave || byScore) unlocked = level;
    }
    this.stats.maxWeapon = Math.max(this.stats.maxWeapon, unlocked);
    if (unlocked > this.unlockedWeaponLevel) {
      this.unlockedWeaponLevel = unlocked;
      this.player.weaponLevel = unlocked;
      this._showBanner(`${WEAPON_NAMES[unlocked - 1]} 已解锁！按 ${unlocked} 可切换`);
    }
  }

  _selectWeapon(level) {
    if (level > this.unlockedWeaponLevel) {
      const needWave = CONFIG.weapon.unlockWave[level - 1];
      const needScore = CONFIG.weapon.unlockScore[level - 1];
      this._showBanner(`${WEAPON_NAMES[level - 1]} 未解锁：第 ${needWave} 波或 ${needScore} 分`);
      return;
    }
    this.player.weaponLevel = level;
    this.audioSystem.ui();
    this._showBanner(`切换为 ${WEAPON_NAMES[level - 1]} · 伤害 ${CONFIG.weapon.damage[level - 1]}`);
  }

  _handleItemInput() {
    if (
      this.gameOver ||
      this.rewardPending ||
      this._boardOpen ||
      this._routePanelEl?.classList.contains('show')
    ) {
      return;
    }
    if (this.input.consumePressed('KeyP')) {
      this._setPaused(!this.paused);
      return;
    }
    if (this.input.consumePressed('Space')) {
      const type =
        this.lastPickedType && this.inventory[this.lastPickedType] > 0
          ? this.lastPickedType
          : POWERUP_TYPES.find((item) => this.inventory[item] > 0);
      if (type) this._tryUseItem(type);
      else this._showBanner('暂无道具');
      return;
    }
    const wheel = this.input.consumeWheel();
    if (wheel) {
      const next =
        ((this.player.weaponLevel - 1 + wheel + this.unlockedWeaponLevel) %
          this.unlockedWeaponLevel) + 1;
      this._selectWeapon(next);
      return;
    }
    for (const [code, level] of Object.entries(WEAPON_KEYS)) {
      if (this.input.consumePressed(code)) {
        this._selectWeapon(level);
        break;
      }
    }
    for (const [code, type] of Object.entries(ITEM_KEYS)) {
      if (this.input.consumePressed(code)) {
        this._tryUseItem(type);
        break;
      }
    }
  }

  _tryUseItem(type) {
    if (
      this.gameOver ||
      this.rewardPending ||
      this._boardOpen ||
      this._routePanelEl?.classList.contains('show')
    ) return;
    if (this.itemCooldown > 0) {
      this._showBanner(`道具冷却中 ${this.itemCooldown.toFixed(1)}s`);
      return;
    }
    if (this.inventory[type] <= 0) {
      this._showBanner('没有该道具');
      return;
    }
    this.inventory[type]--;
    this.itemCooldown = this.itemCooldownMax;
    this.audioSystem.ui();
    this._applyPowerUp(type);
    this._setPaused(false);
  }

  _applyPowerUp(type) {
    let message = POWERUP_LABELS[type];
    if (type === 'shield') {
      this.player.addShield();
      this.shieldJustUsedTimer = 0.6;
    } else if (type === 'weapon') {
      const next = Math.min(3, this.player.weaponLevel + 1, this.unlockedWeaponLevel);
      if (next > this.player.weaponLevel) {
        this.player.weaponLevel = next;
      } else {
        this.scoreSystem.onBonus(CONFIG.score.weaponCapBonus);
        message = `武器已达解锁上限 +${CONFIG.score.weaponCapBonus}`;
      }
    } else if (type === 'speed') {
      this.player.speedBoostTimer = 6;
    } else if (type === 'heal') {
      if (this.player.hp === this.player.maxHp) {
        this.player.addShield();
        message = '满血回血转护盾';
      } else {
        this.player.heal();
      }
    } else if (type === 'bomb') {
      if (this.player.hp <= 2) {
        this.scoreSystem.onBonus(CONFIG.score.desperateBombBonus);
        message = `绝境炸弹 +${CONFIG.score.desperateBombBonus}`;
      }
      this._useBomb();
    }
    this.particleSystem.spark(this.player.position, 0xffffff);
    this._showBanner(`${message} 已使用`);
  }

  _showCombo(gained) {
    if (!this._comboPopEl) return;
    const multiplier = this.scoreSystem.multiplier;
    this._comboPopEl.textContent = `x${multiplier.toFixed(1)} COMBO  +${gained}`;
    this._comboPopEl.classList.toggle('hot', multiplier >= CONFIG.score.comboMax - 0.5);
    this._comboPopEl.classList.remove('pop');
    void this._comboPopEl.offsetWidth;
    this._comboPopEl.classList.add('pop');
  }

  _useBomb() {
    this.bulletSystem.clearEnemyBullets();
    const killed = this.enemySystem.damageAll(99);
    this.stats.bombKills += killed.length;
    for (const enemy of killed) {
      this.particleSystem.explode(enemy.position, 0xffd34f, 20);
      this.scoreSystem.onBonus(Math.floor(enemy.score * CONFIG.score.bombKillFactor));
    }
  }

  restart(force = false) {
    if (!force && !this.gameOver && this.player.hp === this.player.maxHp && this.player.shield === 0) {
      return;
    }
    this.bulletSystem.clear();
    this.enemySystem.clear();
    this.particleSystem.clear();
    this.powerUpSystem.clear();
    this.bossSystem.clear();
    this.scoreSystem.reset();
    this.inventory = Object.fromEntries(POWERUP_TYPES.map((type) => [type, 0]));
    this.itemCooldown = 0;
    this.weaponDamageMultiplier = 1;
    this.shakeTimer = 0;
    this.slowTimer = 0;
    this.rewardPending = false;
    this.shieldJustUsedTimer = 0;
    this.lastPickedType = null;
    this.nextComboChest = 10;
    this.aimSystem.reset();
    this._wasAimLocked = false;
    this._lastMissAt = -1;
    this._crosshairEl?.classList.remove('hit', 'miss');
    this._crossHitEl?.classList.remove('kill');
    this.stats = {
      maxCombo: 0,
      kills: 0,
      bossDamage: 0,
      bestHit: 0,
      bossKills: 0,
      noHitMissions: 0,
      bombKills: 0,
      maxWeapon: 1,
    };
    this.missionSystem.reset();
    this.environment = 'normal';
    this.routeModifier = null;
    this.scene.fog.near = 28;
    this.scene.fog.far = 95;
    this.level = 1;
    this.unlockedWeaponLevel = 1;
    this.nextBossScore = CONFIG.score.bossFirstAt;
    this.gameOver = false;
    this._boardOpen = false;
    this._stopBoardRefresh();
    this._submitting = false;
    this._lastRun = null;
    this._boardPanelEl?.classList.remove('show');
    this._qrPanelEl?.classList.remove('show');
    this._routePanelEl?.classList.remove('show');
    this._itemPanelEl?.classList.remove('show');
    this._bossRewardEl?.classList.remove('show');
    this._resultPanelEl?.classList.remove('show');
    this._hitFlashEl?.classList.remove('show');
    if (this._bossNameEl) this._bossNameEl.textContent = 'BOSS';
    this._setPaused(false);
    this.player.hp = this.player.maxHp;
    this.player.shield = 0;
    this.player.speedBoostTimer = 0;
    this.player.weaponLevel = 1;
    this.player.invulnerable = 0;
    this.player.object.visible = true;
    this.player.object.position.set(0, 0, 0);
    this.player.target.set(0, 0, 0);
    this.player.desiredTarget.set(0, 0, 0);
    this.player.controlSource = 'none';
    this.waveManager.start();
    this._showBanner('重新开始');
  }

  resize() {
    const width = this.canvas.clientWidth || window.innerWidth;
    const height = this.canvas.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }
}
