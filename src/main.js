import * as THREE from 'three';
import { InputManager } from './systems/InputManager.js';
import { Player } from './components/Player.js';
import { World } from './components/World.js';
import { WeaponSystem } from './systems/WeaponSystem.js';
import { UIManager } from './systems/UIManager.js';
import { GameState } from './utils/GameState.js';
import { AudioManager } from './systems/AudioManager.js';
import { EnemyManager } from './systems/EnemySystem.js';

console.log('[NULL SECTOR] Module loaded, starting game init...');

class Game {
  constructor() {
    console.log('[NULL SECTOR] Game constructor called');
    this.canvas = document.createElement('canvas');
    document.getElementById('app').appendChild(this.canvas);

    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: false });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 2.0;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1a1a18);
    this.scene.fog = new THREE.Fog(0x1a1a18, 80, 200);

    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 200);
    this.camera.position.set(0, 1.7, 0);

    this.clock = new THREE.Clock();
    this.deltaTime = 0;
    this.running = false;

    this.input = new InputManager(this.canvas);
    this.audio = new AudioManager();
    this.gameState = new GameState(this.audio);
    this.ui = new UIManager(this.gameState, this.camera);

    this.world = new World(this.scene);
    this.player = new Player(this.camera, this.scene, this.input, this.world);
    this.weapons = new WeaponSystem(this.player, this.scene, this.world, this.gameState, this.ui, this.audio);
    this.enemies = new EnemyManager(this.scene, this.world, this.gameState, this.audio, this.ui);

    // Spawn player at a valid spawn point
    const spawn = this.world.getRandomSpawn();
    this.camera.position.copy(spawn);
    this.player.velocity.set(0, 0, 0);

    this.setupEventListeners();
    this.initLoading();
  }

  setupEventListeners() {
    window.addEventListener('resize', () => this.onResize());
    document.getElementById('btn-play').addEventListener('click', () => this.start());
    document.getElementById('btn-settings').addEventListener('click', () => this.openSettings());

    this.input.on('pointerlockchange', (locked) => {
      if (!locked && this.running) this.pause();
    });

    // Global error handler
    window.addEventListener('error', (e) => {
      console.error('[NULL SECTOR] Uncaught error:', e.error);
    });
    window.addEventListener('unhandledrejection', (e) => {
      console.error('[NULL SECTOR] Unhandled rejection:', e.reason);
    });
  }

  async initLoading() {
    const fill = document.getElementById('loading-fill');
    const text = document.getElementById('loading-text');
    const steps = [
      { p: 10, t: 'LOADING ASSETS...' },
      { p: 30, t: 'BUILDING WORLD...' },
      { p: 60, t: 'INITIALIZING PLAYER...' },
      { p: 80, t: 'SETTING UP WEAPONS...' },
      { p: 90, t: 'SPAWNING ENEMIES...' },
      { p: 100, t: 'READY' }
    ];
    for (const s of steps) {
      fill.style.width = s.p + '%';
      text.textContent = s.t;
      await new Promise(r => setTimeout(r, 100));
    }
    console.log('[NULL SECTOR] Loading complete, showing menu');
    document.getElementById('loading').classList.add('hidden');
    document.getElementById('menu').classList.remove('hidden');
  }

  start() {
    console.log('[NULL SECTOR] Start clicked, requesting pointer lock');
    document.getElementById('menu').classList.add('hidden');
    document.getElementById('hud').classList.remove('hidden');
    this.input.requestPointerLock();
    this.running = true;
    this.lastTime = performance.now();

    // Spawn enemies
    this.enemies.spawnInitial(6);

    // Reset player state
    this.gameState.player.health = this.gameState.player.maxHealth;
    this.gameState.player.armor = 0;
    this.gameState.player.kills = 0;
    this.gameState.player.deaths = 0;
    this.gameState.player.score = 0;
    this.gameState.match.state = 'playing';

    this.animate();
  }

  pause() {
    this.running = false;
    this.input.exitPointerLock();
    document.getElementById('menu').classList.remove('hidden');
    document.getElementById('hud').classList.add('hidden');
    this.gameState.match.state = 'paused';
  }

  openSettings() {
    this.showSettingsMenu();
  }

  showSettingsMenu() {
    const overlay = document.createElement('div');
    overlay.className = 'menu';
    overlay.style.zIndex = '200';
    overlay.innerHTML = `
      <div class="menu-title">SETTINGS</div>
      <div class="menu-controls" style="grid-template-columns: 1fr; max-width: 400px;">
        <div class="control-row">
          <span>Mouse Sensitivity</span>
          <input type="range" id="set-sens" min="0.5" max="3" step="0.1" value="${this.gameState.settings.sensitivity / 0.0022}" style="flex:1; accent-color: var(--signal);">
        </div>
        <div class="control-row">
          <span>Field of View</span>
          <input type="range" id="set-fov" min="60" max="110" step="1" value="${this.gameState.settings.fov}" style="flex:1; accent-color: var(--signal);">
        </div>
        <div class="control-row">
          <span>Master Volume</span>
          <input type="range" id="set-master" min="0" max="1" step="0.05" value="${this.audio.masterVolume}" style="flex:1; accent-color: var(--signal);">
        </div>
        <div class="control-row">
          <span>SFX Volume</span>
          <input type="range" id="set-sfx" min="0" max="1" step="0.05" value="${this.audio.sfxVolume}" style="flex:1; accent-color: var(--signal);">
        </div>
        <div class="control-row">
          <label style="display:flex; align-items:center; gap:8px; width:100%;">
            <input type="checkbox" id="set-fps" ${this.gameState.settings.showFPS ? 'checked' : ''} style="accent-color: var(--signal);">
            <span>Show FPS</span>
          </label>
        </div>
        <div class="control-row">
          <label style="display:flex; align-items:center; gap:8px; width:100%;">
            <input type="checkbox" id="set-crosshair" checked style="accent-color: var(--signal);">
            <span>Show Crosshair</span>
          </label>
        </div>
      </div>
      <button class="btn btn-primary" id="settings-close">DONE</button>
    `;
    document.getElementById('app').appendChild(overlay);

    const close = () => {
      overlay.remove();
    };

    document.getElementById('settings-close').addEventListener('click', close);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });

    // Apply settings
    document.getElementById('set-sens').addEventListener('input', (e) => {
      this.gameState.settings.sensitivity = parseFloat(e.target.value) * 0.0022;
    });
    document.getElementById('set-fov').addEventListener('input', (e) => {
      this.gameState.settings.fov = parseInt(e.target.value);
      this.camera.fov = this.gameState.settings.fov;
      this.camera.updateProjectionMatrix();
    });
    document.getElementById('set-master').addEventListener('input', (e) => {
      this.audio.setMasterVolume(parseFloat(e.target.value));
    });
    document.getElementById('set-sfx').addEventListener('input', (e) => {
      this.audio.setSfxVolume(parseFloat(e.target.value));
    });
    document.getElementById('set-fps').addEventListener('change', (e) => {
      this.gameState.settings.showFPS = e.target.checked;
    });
  }

  onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  respawn() {
    const spawn = this.world.getRandomSpawn();
    this.camera.position.copy(spawn);
    this.player.velocity.set(0, 0, 0);
    this.gameState.player.health = this.gameState.player.maxHealth;
    this.gameState.player.armor = 0;
    this.running = true;
    this.lastTime = performance.now();
    this.animate();
  }

  animate() {
    if (!this.running) return;
    requestAnimationFrame(() => this.animate());

    this.deltaTime = this.clock.getDelta();
    const elapsed = this.clock.getElapsedTime();

    // Update player
    this.player.update(this.deltaTime, elapsed);

    // Update weapons
    this.weapons.update(this.deltaTime, elapsed);

    // Update enemies
    this.enemies.update(this.deltaTime, this.camera.position);

    // Update world
    this.world.update(this.deltaTime, elapsed);

    // Update UI
    this.ui.update(this.deltaTime, this.player);

    // Check player death
    if (this.gameState.player.health <= 0 && this.running) {
      this.running = false;
      this.gameState.addDeath();
      this.audio.play('death', { volume: 0.5 });
      this.ui.screenShake(3);
      setTimeout(() => this.respawn(), 2000);
    }

    // Audio: footsteps when moving
    const speed = new THREE.Vector2(this.player.velocity.x, this.player.velocity.z).length();
    if (speed > 1 && this.player.grounded && Math.random() < this.deltaTime * 8) {
      this.audio.play('footstep', { volume: 0.3 });
    }

    this.renderer.render(this.scene, this.camera);
  }
}

new Game();