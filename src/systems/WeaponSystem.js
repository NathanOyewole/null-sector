import * as THREE from 'three';
import { gsap } from 'gsap';

export class WeaponSystem {
  constructor(player, scene, world, gameState, ui, audio) {
    this.player = player;
    this.scene = scene;
    this.world = world;
    this.gameState = gameState;
    this.ui = ui;
    this.audio = audio;

    this.currentWeapon = 'rifle';
    this.weapons = {
      rifle: {
        name: 'ASSAULT RIFLE',
        ammo: 30,
        maxAmmo: 30,
        reserve: 90,
        maxReserve: 180,
        fireRate: 100,
        damage: 28,
        range: 120,
        spread: 0.012,
        recoil: { pitch: 0.35, yaw: 0.12 },
        reloadTime: 2200,
        bulletSpeed: 200,
        automatic: true,
        muzzleFlash: true,
        shellEject: true
      },
      smg: {
        name: 'SMG',
        ammo: 35,
        maxAmmo: 35,
        reserve: 105,
        maxReserve: 210,
        fireRate: 70,
        damage: 20,
        range: 60,
        spread: 0.025,
        recoil: { pitch: 0.25, yaw: 0.18 },
        reloadTime: 1800,
        bulletSpeed: 180,
        automatic: true,
        muzzleFlash: true,
        shellEject: true
      },
      sniper: {
        name: 'SNIPER',
        ammo: 5,
        maxAmmo: 5,
        reserve: 15,
        maxReserve: 30,
        fireRate: 1200,
        damage: 120,
        range: 300,
        spread: 0.001,
        recoil: { pitch: 1.2, yaw: 0.3 },
        reloadTime: 3000,
        bulletSpeed: 400,
        automatic: false,
        muzzleFlash: true,
        shellEject: true
      },
      shotgun: {
        name: 'SHOTGUN',
        ammo: 8,
        maxAmmo: 8,
        reserve: 24,
        maxReserve: 48,
        fireRate: 800,
        damage: 14,
        pellets: 8,
        range: 25,
        spread: 0.08,
        recoil: { pitch: 0.8, yaw: 0.25 },
        reloadTime: 2800,
        bulletSpeed: 150,
        automatic: false,
        muzzleFlash: true,
        shellEject: true
      }
    };

    this.state = {
      firing: false,
      reloading: false,
      lastFire: 0,
      reloadStart: 0,
      inspecting: false
    };

    this.bullets = [];
    this.muzzleFlash = null;
    this.createWeaponModel();
    this.bindInputs();

    // ADS position offset
    this.adsOffset = new THREE.Vector3(-0.15, -0.08, -0.15);
    this.hipOffset = new THREE.Vector3(0.25, -0.25, -0.4);
    this.currentOffset = this.hipOffset.clone();
    this.targetOffset = this.hipOffset.clone();
    this.adsSpeed = 12;
  }

  createWeaponModel() {
    this.weaponGroup = new THREE.Group();
    this.weaponGroup.position.set(0.25, -0.25, -0.4);
    this.weaponGroup.rotation.set(0, 0, 0);
    this.player.camera.add(this.weaponGroup);

    this.updateWeaponModel();
  }

  updateWeaponModel() {
    // Clear existing
    while (this.weaponGroup.children.length) {
      this.weaponGroup.remove(this.weaponGroup.children[0]);
    }

    const w = this.weapons[this.currentWeapon];
    const mat = new THREE.MeshStandardMaterial({ color: 0x1a1a18, roughness: 0.7, metalness: 0.3 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x0d0d0d, roughness: 0.9, metalness: 0.1 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xffaa00, roughness: 0.3, metalness: 0.8 });

    // Receiver
    const receiverGeo = new THREE.BoxGeometry(0.08, 0.12, 0.35);
    const receiver = new THREE.Mesh(receiverGeo, mat);
    receiver.position.set(0, 0, -0.1);
    this.weaponGroup.add(receiver);

    // Barrel
    const barrelLen = this.currentWeapon === 'sniper' ? 0.6 : this.currentWeapon === 'shotgun' ? 0.4 : 0.45;
    const barrelGeo = new THREE.CylinderGeometry(0.025, 0.025, barrelLen, 12);
    const barrel = new THREE.Mesh(barrelGeo, darkMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0, -0.25 - barrelLen / 2);
    this.weaponGroup.add(barrel);

    // Magazine
    const magHeight = this.currentWeapon === 'sniper' ? 0.1 : 0.2;
    const magGeo = new THREE.BoxGeometry(0.07, magHeight, 0.12);
    const mag = new THREE.Mesh(magGeo, darkMat);
    mag.position.set(0, -0.12 - magHeight / 2, 0.05);
    this.weaponGroup.add(mag);

    // Stock
    if (this.currentWeapon !== 'smg') {
      const stockGeo = new THREE.BoxGeometry(0.06, 0.1, 0.25);
      const stock = new THREE.Mesh(stockGeo, mat);
      stock.position.set(0, -0.02, 0.25);
      this.weaponGroup.add(stock);
    }

    // Sight
    const sightGeo = new THREE.BoxGeometry(0.015, 0.04, 0.08);
    const sight = new THREE.Mesh(sightGeo, darkMat);
    sight.position.set(0, 0.1, -0.05);
    this.weaponGroup.add(sight);

    // Accent
    const accentGeo = new THREE.BoxGeometry(0.09, 0.008, 0.08);
    const accent = new THREE.Mesh(accentGeo, goldMat);
    accent.position.set(0, 0.065, -0.15);
    this.weaponGroup.add(accent);
  }

  bindInputs() {
    this.player.input.on('mousedown', (btn) => {
      if (btn === 0) this.startFire();
    });
    this.player.input.on('mouseup', (btn) => {
      if (btn === 0) this.stopFire();
    });
    this.player.input.on('keydown', (code) => {
      if (code === 'KeyR') this.reload();
      if (code === 'Digit1') this.switchWeapon('rifle');
      if (code === 'Digit2') this.switchWeapon('smg');
      if (code === 'Digit3') this.switchWeapon('sniper');
      if (code === 'Digit4') this.switchWeapon('shotgun');
    });
  }

  startFire() {
    const w = this.weapons[this.currentWeapon];
    if (this.state.reloading) return;
    if (w.ammo <= 0) { this.reload(); return; }
    this.state.firing = true;
    if (!w.automatic) this.fire();
  }

  stopFire() {
    this.state.firing = false;
  }

  fire() {
    const now = performance.now();
    const w = this.weapons[this.currentWeapon];
    if (now - this.state.lastFire < w.fireRate) return;
    if (w.ammo <= 0) { this.reload(); return; }

    this.state.lastFire = now;
    w.ammo--;
    this.gameState.updateWeapon({ ammo: w.ammo });

    // ADS modifiers
    const isADS = this.player.isADS();
    const adsProgress = this.player.getADSProgress();
    const spreadMult = THREE.MathUtils.lerp(1, 0.25, adsProgress);
    const recoilMult = THREE.MathUtils.lerp(1, 0.5, adsProgress);

    // Recoil
    this.player.applyRecoil(
      w.recoil.pitch * recoilMult * (Math.random() * 0.5 + 0.75),
      w.recoil.yaw * recoilMult
    );

    // Muzzle flash
    if (w.muzzleFlash) this.createMuzzleFlash();

    // Shell eject
    if (w.shellEject) this.createShellEject();

    // Weapon punch animation
    this.animateWeaponPunch();

    // Fire bullets
    const pellets = w.pellets || 1;
    for (let i = 0; i < pellets; i++) {
      this.spawnBullet(w, spreadMult);
    }

    // Audio
    this.audio?.play(`${this.currentWeapon}_fire`, { volume: 0.6 });

    // Screen shake
    this.ui.screenShake(0.5 + Math.random() * 0.5);
  }

  spawnBullet(weapon, spreadMult = 1) {
    const spread = weapon.spread * spreadMult;
    const dir = this.player.getCameraDirection();
    const right = this.player.getRightVector();
    const up = new THREE.Vector3(0, 1, 0);

    // Apply spread
    const spreadX = (Math.random() - 0.5) * spread * 2;
    const spreadY = (Math.random() - 0.5) * spread * 2;
    dir.addScaledVector(right, spreadX);
    dir.addScaledVector(up, spreadY);
    dir.normalize();

    const origin = this.player.getCameraPosition().clone().addScaledVector(dir, 0.5);

    const bullet = {
      position: origin,
      velocity: dir.clone().multiplyScalar(weapon.bulletSpeed),
      damage: weapon.damage,
      range: weapon.range,
      distance: 0,
      weapon: this.currentWeapon,
      time: performance.now()
    };

    this.bullets.push(bullet);

    // Tracer
    this.createTracer(origin, dir, weapon.range, weapon.bulletSpeed);
  }

  createTracer(origin, direction, range, speed) {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array([origin.x, origin.y, origin.z, origin.x + direction.x * range, origin.y + direction.y * range, origin.z + direction.z * range]);
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.LineBasicMaterial({ color: 0xffaa00, transparent: true, opacity: 0.8 });
    const tracer = new THREE.Line(geo, mat);
    this.scene.add(tracer);

    // Animate
    let progress = 0;
    const animate = () => {
      progress += 0.15;
      if (progress >= 1) {
        this.scene.remove(tracer);
        geo.dispose();
        mat.dispose();
        return;
      }
      const p = positions;
      p[0] = origin.x + direction.x * range * (progress - 0.1);
      p[1] = origin.y + direction.y * range * (progress - 0.1);
      p[2] = origin.z + direction.z * range * (progress - 0.1);
      p[3] = origin.x + direction.x * range * progress;
      p[4] = origin.y + direction.y * range * progress;
      p[5] = origin.z + direction.z * range * progress;
      geo.attributes.position.needsUpdate = true;
      mat.opacity = 0.8 * (1 - progress);
      requestAnimationFrame(animate);
    };
    animate();
  }

  createMuzzleFlash() {
    if (this.muzzleFlash) this.scene.remove(this.muzzleFlash);

    const group = new THREE.Group();
    
    // Core flash
    const coreGeo = new THREE.SphereGeometry(0.12, 8, 8);
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1 });
    const core = new THREE.Mesh(coreGeo, coreMat);
    group.add(core);

    // Outer flame flare (crossed planes)
    const flareMat = new THREE.MeshBasicMaterial({ color: 0xffaa00, transparent: true, opacity: 0.8, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
    const planeGeo1 = new THREE.PlaneGeometry(0.4, 0.4);
    const plane1 = new THREE.Mesh(planeGeo1, flareMat);
    group.add(plane1);

    const plane2 = new THREE.Mesh(planeGeo1, flareMat);
    plane2.rotation.z = Math.PI / 2;
    group.add(plane2);

    this.muzzleFlash = group;

    const barrelEnd = this.player.getCameraPosition().clone().addScaledVector(this.player.getCameraDirection(), 0.6);
    this.muzzleFlash.position.copy(barrelEnd);
    this.scene.add(this.muzzleFlash);

    // Dynamic point light for muzzle flash illumination
    const flashLight = new THREE.PointLight(0xffaa00, 3, 5);
    flashLight.position.copy(barrelEnd);
    this.scene.add(flashLight);
    setTimeout(() => {
      this.scene.remove(flashLight);
    }, 40);

    gsap.to(this.muzzleFlash.scale, { x: 0.2, y: 0.2, z: 0.2, duration: 0.05, ease: 'power2.out', onComplete: () => {
      if (this.muzzleFlash) { this.scene.remove(this.muzzleFlash); this.muzzleFlash = null; }
    }});
  }

  createShellEject() {
    const geo = new THREE.CylinderGeometry(0.01, 0.01, 0.03, 6);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffd700, roughness: 0.3, metalness: 0.8 });
    const shell = new THREE.Mesh(geo, mat);
    shell.rotation.x = Math.PI / 2;

    const right = this.player.getRightVector();
    const up = new THREE.Vector3(0, 1, 0);
    const forward = this.player.getCameraDirection();

    shell.position.copy(this.player.getCameraPosition())
      .addScaledVector(right, 0.15)
      .addScaledVector(up, -0.1)
      .addScaledVector(forward, -0.1);

    this.scene.add(shell);

    const vel = right.clone().multiplyScalar(2 + Math.random() * 2).addScaledVector(up, 1 + Math.random() * 2);
    const angVel = new THREE.Vector3(Math.random() * 20, Math.random() * 20, Math.random() * 20);

    const animate = (t) => {
      if (!shell.parent) return;
      const dt = 1/60;
      shell.position.addScaledVector(vel, dt);
      vel.y -= 9.8 * dt;
      vel.multiplyScalar(0.99);
      shell.rotation.x += angVel.x * dt;
      shell.rotation.y += angVel.y * dt;
      shell.rotation.z += angVel.z * dt;
      if (shell.position.y < 0.05 || t > 3000) {
        this.scene.remove(shell);
        geo.dispose();
        mat.dispose();
        return;
      }
      requestAnimationFrame(animate);
    };
    animate(0);
  }

  animateWeaponPunch() {
    const punch = new THREE.Vector3(
      (Math.random() - 0.5) * 0.02,
      -(Math.random() * 0.015 + 0.005),
      -(Math.random() * 0.03 + 0.015)
    );
    const rotPunch = new THREE.Euler(
      (Math.random() - 0.5) * 0.02,
      (Math.random() - 0.5) * 0.01,
      (Math.random() - 0.5) * 0.015
    );

    gsap.to(this.weaponGroup.position, {
      x: this.weaponGroup.position.x + punch.x,
      y: this.weaponGroup.position.y + punch.y,
      z: this.weaponGroup.position.z + punch.z,
      duration: 0.04,
      ease: 'power2.out',
      yoyo: true,
      repeat: 1
    });
    gsap.to(this.weaponGroup.rotation, {
      x: this.weaponGroup.rotation.x + rotPunch.x,
      y: this.weaponGroup.rotation.y + rotPunch.y,
      z: this.weaponGroup.rotation.z + rotPunch.z,
      duration: 0.04,
      ease: 'power2.out',
      yoyo: true,
      repeat: 1
    });
  }

  reload() {
    const w = this.weapons[this.currentWeapon];
    if (this.state.reloading || w.ammo === w.maxAmmo || w.reserve === 0) return;

    this.state.reloading = true;
    this.state.reloadStart = performance.now();

    // Audio
    this.audio?.play(`${this.currentWeapon}_reload`, { volume: 0.5 });

    // Reload animation
    gsap.to(this.weaponGroup.position, { y: -0.5, duration: 0.3, ease: 'power2.inOut' });
    gsap.to(this.weaponGroup.rotation, { x: 0.5, duration: 0.3, ease: 'power2.inOut' });

    setTimeout(() => {
      gsap.to(this.weaponGroup.position, { y: -0.25, duration: 0.2, ease: 'power2.out' });
      gsap.to(this.weaponGroup.rotation, { x: 0, duration: 0.2, ease: 'power2.out' });
    }, w.reloadTime * 0.5);

    setTimeout(() => {
      const needed = w.maxAmmo - w.ammo;
      const taken = Math.min(needed, w.reserve);
      w.ammo += taken;
      w.reserve -= taken;
      this.gameState.updateWeapon({ ammo: w.ammo, reserve: w.reserve });
      this.state.reloading = false;
    }, w.reloadTime);
  }

  switchWeapon(name) {
    if (this.state.reloading || this.currentWeapon === name) return;
    this.currentWeapon = name;
    this.updateWeaponModel();
    this.gameState.updateWeapon(this.weapons[name]);

    // Audio
    this.audio?.play('weapon_switch', { volume: 0.4 });
  }

  update(dt, elapsed) {
    // ADS position interpolation
    const adsProgress = this.player.getADSProgress();
    this.targetOffset.lerpVectors(this.hipOffset, this.adsOffset, adsProgress);
    this.currentOffset.lerp(this.targetOffset, 1 - Math.exp(-this.adsSpeed * dt));
    this.weaponGroup.position.lerp(this.currentOffset, 0.15);

    // Auto fire
    if (this.state.firing) {
      const w = this.weapons[this.currentWeapon];
      if (w.automatic) this.fire();
    }

    // Update bullets
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.position.addScaledVector(b.velocity, dt);
      b.distance += b.velocity.length() * dt;

      if (b.distance > b.range) {
        this.bullets.splice(i, 1);
        continue;
      }

      // Hit detection
      const hits = this.world.raycast(b.position.clone().subScaledVector(b.velocity, dt * 2), b.velocity.clone().normalize(), b.velocity.length() * dt * 2);
      if (hits.length > 0) {
        const hit = hits[0];
        this.onBulletHit(hit, b);
        this.bullets.splice(i, 1);
      }
    }

    // Idle sway - reduced when ADS
    const adsMult = THREE.MathUtils.lerp(1, 0.1, adsProgress);
    const swayX = Math.sin(elapsed * 1.3) * 0.003 * adsMult;
    const swayY = Math.sin(elapsed * 1.7) * 0.002 * adsMult;
    this.weaponGroup.position.x += (swayX - this.weaponGroup.position.x) * 0.02;
    this.weaponGroup.position.y += (swayY - this.weaponGroup.position.y) * 0.02;
  }

  onBulletHit(hit, bullet) {
    // Impact effect
    this.createImpact(hit.point, hit.face.normal);

    // Damage number (if hit entity with health)
    const target = hit.object.userData?.entity;
    if (target && target.takeDamage) {
      const result = target.takeDamage(bullet.damage);
      this.ui.showHitmarker(result.headshot || false);
      this.ui.showDamageNumber(hit.point, bullet.damage, result.headshot);

      // Audio feedback
      if (result.headshot) {
        this.audio?.play('headshot', { volume: 0.6 });
      } else {
        this.audio?.play('hitmarker', { volume: 0.4 });
      }
    } else {
      this.ui.showHitmarker(false);
    }
  }

  createImpact(point, normal) {
    // Spark particles
    const count = 12;
    const geo = new THREE.SphereGeometry(0.025, 4, 4);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffcc33, transparent: true, opacity: 1 });

    for (let i = 0; i < count; i++) {
      const particle = new THREE.Mesh(geo, mat.clone());
      particle.position.copy(point);
      this.scene.add(particle);

      const vel = normal.clone().multiplyScalar(1.5).add(new THREE.Vector3(
        (Math.random() - 0.5) * 4,
        Math.random() * 4,
        (Math.random() - 0.5) * 4
      ));

      const animate = (t) => {
        if (!particle.parent) return;
        const dt = 1/60;
        particle.position.addScaledVector(vel, dt);
        vel.y -= 15 * dt;
        vel.multiplyScalar(0.92);
        particle.material.opacity = Math.max(0, 1 - t / 400);
        particle.scale.multiplyScalar(0.96);
        if (t > 400 || particle.position.y < -1) {
          this.scene.remove(particle);
          particle.geometry.dispose();
          particle.material.dispose();
          return;
        }
        requestAnimationFrame(animate);
      };
      animate(0);
    }

    // Impact smoke puff
    const smokeGeo = new THREE.SphereGeometry(0.1, 6, 6);
    const smokeMat = new THREE.MeshBasicMaterial({ color: 0x888888, transparent: true, opacity: 0.5, depthWrite: false });
    const smoke = new THREE.Mesh(smokeGeo, smokeMat);
    smoke.position.copy(point).addScaledVector(normal, 0.05);
    this.scene.add(smoke);
    gsap.to(smoke.scale, { x: 2.5, y: 2.5, z: 2.5, duration: 0.3, ease: 'power1.out' });
    gsap.to(smokeMat, { opacity: 0, duration: 0.3, onComplete: () => {
      this.scene.remove(smoke);
      smokeGeo.dispose();
      smokeMat.dispose();
    }});

    // Decal
    this.createDecal(point, normal);
  }

  createDecal(point, normal) {
    const geo = new THREE.PlaneGeometry(0.2, 0.2);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x050505,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const decal = new THREE.Mesh(geo, mat);
    decal.position.copy(point).addScaledVector(normal, 0.02);
    decal.lookAt(point.clone().add(normal));
    decal.rotateZ(Math.random() * Math.PI * 2);
    this.scene.add(decal);

    setTimeout(() => {
      gsap.to(mat, { opacity: 0, duration: 1.5, onComplete: () => {
        this.scene.remove(decal);
        geo.dispose();
        mat.dispose();
      }});
    }, 45000);
  }
}