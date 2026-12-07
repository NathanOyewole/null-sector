export class GameState {
  constructor(audio = null) {
    this.audio = audio;
    this.player = {
      health: 100,
      maxHealth: 100,
      armor: 0,
      maxArmor: 100,
      kills: 0,
      deaths: 0,
      score: 0,
      position: { x: 0, y: 1.7, z: 0 },
      rotation: { x: 0, y: 0 }
    };

    this.weapon = {
      current: 'rifle',
      ammo: 30,
      maxAmmo: 30,
      reserve: 90,
      maxReserve: 180,
      fireRate: 120, // ms between shots
      damage: 28,
      range: 100,
      spread: 0.015,
      recoil: { x: 0.4, y: 0.15 },
      reloadTime: 2000,
      lastFire: 0,
      reloading: false
    };

    this.settings = {
      sensitivity: 0.0022,
      fov: 75,
      invertedY: false,
      showFPS: false
    };

    this.match = {
      time: 0,
      maxTime: 600, // 10 minutes
      state: 'menu' // menu, playing, paused, ended
    };

    this.killfeed = [];
  }

  addKill(killer, victim, weapon, headshot = false) {
    this.killfeed.unshift({ killer, victim, weapon, headshot, time: Date.now() });
    if (this.killfeed.length > 6) this.killfeed.pop();
    if (killer === 'You') {
      this.player.kills++;
      this.player.score += headshot ? 150 : 100;
    }
  }

  addDeath() {
    this.player.deaths++;
    this.player.health = this.player.maxHealth;
    this.player.armor = 0;
  }

  takeDamage(amount, source = 'unknown') {
    let dmg = amount;
    if (this.player.armor > 0) {
      const absorbed = Math.min(this.player.armor, dmg * 0.5);
      this.player.armor -= absorbed;
      dmg -= absorbed;
    }
    this.player.health = Math.max(0, this.player.health - dmg);

    // Audio
    this.audio?.play('damage_taken', { volume: 0.5 });

    if (this.player.health <= 0) this.addDeath();
    return { damage: dmg, health: this.player.health, armor: this.player.armor };
  }

  heal(amount) {
    this.player.health = Math.min(this.player.maxHealth, this.player.health + amount);
  }

  addArmor(amount) {
    this.player.armor = Math.min(this.player.maxArmor, this.player.armor + amount);
  }

  updateWeapon(data) {
    this.weapon = { ...this.weapon, ...data };
  }

  getWeapon() {
    return { ...this.weapon };
  }
}