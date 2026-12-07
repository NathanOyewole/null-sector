export class UIManager {
  constructor(gameState, camera) {
    this.gameState = gameState;
    this.camera = camera;
    this.hitmarker = document.getElementById('hitmarker');
    this.killfeed = document.getElementById('killfeed');
    this.minimapCanvas = document.getElementById('minimap');
    this.minimapCtx = this.minimapCanvas.getContext('2d');
    this.minimapCanvas.width = 180;
    this.minimapCanvas.height = 180;

    this.shakeIntensity = 0;
    this.shakeDecay = 0.9;

    this.crosshair = document.getElementById('crosshair');
    this.crosshairBaseSize = 24;
  }

  update(dt, player) {
    // Update HUD
    this.updateHUD();
    this.updateMinimap(player);
    this.updateCrosshair();
    this.applyScreenShake(dt);
  }

  updateHUD() {
    const { player, weapon } = this.gameState;
    const p = player.player;
    const w = weapon;

    // Health
    const hpEl = document.getElementById('hp');
    hpEl.textContent = Math.max(0, Math.floor(p.health));
    hpEl.className = 'stat-value' + (p.health < 30 ? ' low' : p.health > 70 ? ' good' : '');

    // Armor
    document.getElementById('armor').textContent = Math.floor(p.armor);

    // Kills/Deaths
    document.getElementById('kills').textContent = p.kills;
    document.getElementById('deaths').textContent = p.deaths;

    // Score
    document.getElementById('score').textContent = p.score;

    // Match timer
    const timeEl = document.getElementById('match-time');
    if (timeEl) {
      const minutes = Math.floor(this.gameState.match.timeRemaining / 60);
      const seconds = Math.floor(this.gameState.match.timeRemaining % 60);
      timeEl.textContent = `${minutes}:${seconds.toString().padStart(2, '0')}`;
      if (this.gameState.match.timeRemaining < 60) {
        timeEl.style.color = '#FF4438';
      }
    }

    // Weapon
    document.getElementById('weapon-name').textContent = w.name || 'RIFLE';
    document.getElementById('ammo').textContent = w.ammo;
    document.getElementById('reserve').textContent = '/ ' + w.reserve;

    // Killfeed
    this.updateKillfeed();
  }

  updateKillfeed() {
    this.killfeed.innerHTML = '';
    this.gameState.killfeed.forEach(entry => {
      const el = document.createElement('div');
      el.className = 'killfeed-entry';
      el.innerHTML = `<span style="color:var(--green)">${entry.killer}</span> <span style="color:var(--signal)">ELIMINATED</span> <span style="color:var(--amber)">${entry.victim}</span> ${entry.headshot ? '<span style="color:var(--signal)">[HEADSHOT]</span>' : ''} <span style="color:var(--muted)">[${entry.weapon}]</span>`;
      this.killfeed.appendChild(el);
    });
  }

  updateMinimap(player) {
    const ctx = this.minimapCtx;
    const size = 180;
    const worldSize = 200;
    const scale = size / worldSize;
    const center = size / 2;

    // Clear
    ctx.fillStyle = '#050505';
    ctx.fillRect(0, 0, size, size);

    // Grid
    ctx.strokeStyle = '#1a1a18';
    ctx.lineWidth = 0.5;
    for (let i = 0; i <= size; i += 18) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, size); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(size, i); ctx.stroke();
    }

    // Player position
    const px = player.camera.position.x * scale + center;
    const pz = -player.camera.position.z * scale + center; // Flip Z for minimap

    // Player dot
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.arc(px, pz, 4, 0, Math.PI * 2);
    ctx.fill();

    // Player direction
    const dir = player.getCameraDirection();
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px, pz);
    ctx.lineTo(px + dir.x * 12, pz - dir.z * 12);
    ctx.stroke();

    // Spawn points (small dots)
    ctx.fillStyle = '#8a8a85';
    this.gameState.world?.spawnPoints?.forEach(sp => {
      const sx = sp.x * scale + center;
      const sz = -sp.z * scale + center;
      ctx.beginPath();
      ctx.arc(sx, sz, 2, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  updateCrosshair() {
    const w = this.gameState.getWeapon();
    let size = this.crosshairBaseSize;
    let gap = 6;

    if (w.name && w.name.includes('SNIPER')) {
      size = 1;
      gap = 0;
      this.crosshair.style.opacity = '0';
      return;
    } else {
      this.crosshair.style.opacity = '1';
    }

    if (this.gameState.player.health < 30) {
      this.crosshair.style.borderColor = '#FF4438';
    } else {
      this.crosshair.style.borderColor = '';
    }

    this.crosshair.style.width = size + 'px';
    this.crosshair.style.height = size + 'px';
  }

  showHitmarker(headshot) {
    this.hitmarker.classList.remove('show');
    void this.hitmarker.offsetWidth; // Force reflow
    this.hitmarker.classList.add('show');

    if (headshot) {
      this.hitmarker.querySelector('svg').style.stroke = '#FF4438';
      gsap.to(this.hitmarker.querySelector('svg'), { scale: 1.5, duration: 0.05, yoyo: true, repeat: 1 });
    } else {
      this.hitmarker.querySelector('svg').style.stroke = '#FF4438';
    }
  }

  showDamageNumber(position, damage, headshot) {
    const el = document.createElement('div');
    el.className = 'damage-number';
    el.textContent = damage;
    if (headshot) {
      el.style.color = '#FF4438';
      el.style.fontSize = '28px';
      el.style.textShadow = '0 0 8px #FF4438';
    }
    document.getElementById('app').appendChild(el);

    // Project 3D position to screen
    const vector = position.clone().project(this.camera);
    const x = (vector.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-vector.y * 0.5 + 0.5) * window.innerHeight;
    el.style.left = x + 'px';
    el.style.top = y + 'px';

    setTimeout(() => el.remove(), 800);
  }

  screenShake(intensity) {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
  }

  applyScreenShake(dt) {
    if (this.shakeIntensity <= 0.01) return;

    const shakeX = (Math.random() - 0.5) * this.shakeIntensity * 2;
    const shakeY = (Math.random() - 0.5) * this.shakeIntensity * 2;

    document.getElementById('hud').style.transform = `translate(${shakeX}px, ${shakeY}px)`;
    this.crosshair.style.transform = `translate(-50%, -50%) translate(${shakeX * 0.5}px, ${shakeY * 0.5}px)`;

    this.shakeIntensity *= this.shakeDecay;

    if (this.shakeIntensity < 0.01) {
      document.getElementById('hud').style.transform = 'none';
      this.crosshair.style.transform = 'translate(-50%, -50%)';
    }
  }

  addKillFeed(killer, victim, weapon, headshot) {
    this.gameState.addKill(killer, victim, weapon, headshot);
  }
}