import * as THREE from 'three';

export class Enemy {
  constructor(scene, world, position, gameState, audioManager, ui) {
    this.scene = scene;
    this.world = world;
    this.gameState = gameState;
    this.audio = audioManager;
    this.ui = ui;

    this.health = 100;
    this.maxHealth = 100;
    this.alive = true;

    this.position = position.clone();
    this.velocity = new THREE.Vector3();
    this.direction = new THREE.Vector3();

    this.state = 'idle'; // idle, patrol, chase, attack
    this.patrolPoints = [];
    this.currentPatrol = 0;
    this.patrolWait = 0;

    this.detectionRange = 50;
    this.attackRange = 35;
    this.fov = Math.PI / 3; // 60 degrees
    this.lastKnownPlayerPos = null;

    this.fireRate = 800;
    this.lastFire = 0;
    this.accuracy = 0.15;
    this.damage = 15;

    this.mesh = null;
    this.head = null;
    this.body = null;

    this.createModel();
    this.generatePatrolPoints();

    // User data for raycast detection
    this.mesh.userData.entity = this;
    this.head.userData.entity = this;
    this.body.userData.entity = this;
  }

  createModel() {
    this.mesh = new THREE.Group();

    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x2a2a26, roughness: 0.8, metalness: 0.1 });
    const headMat = new THREE.MeshStandardMaterial({ color: 0x3a3a34, roughness: 0.7, metalness: 0.15 });
    const accentMat = new THREE.MeshStandardMaterial({ color: 0xFF4438, roughness: 0.3, metalness: 0.7 });

    // Body
    this.body = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, 0.8, 8, 16), bodyMat);
    this.body.position.y = 1.2;
    this.body.castShadow = true;
    this.body.receiveShadow = true;
    this.mesh.add(this.body);

    // Head
    this.head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 16), headMat);
    this.head.position.y = 1.9;
    this.head.castShadow = true;
    this.head.receiveShadow = true;
    this.mesh.add(this.head);

    // Visor/eyes
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.04), accentMat);
    visor.position.set(0, 1.92, 0.22);
    this.mesh.add(visor);

    // Weapon (simple)
    const weapMat = new THREE.MeshStandardMaterial({ color: 0x1a1a18, roughness: 0.7, metalness: 0.3 });
    const weapon = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, 0.6), weapMat);
    weapon.position.set(0.4, 1.3, -0.1);
    weapon.rotation.z = -Math.PI / 8;
    this.mesh.add(weapon);

    this.mesh.position.copy(this.position);
    this.scene.add(this.mesh);
  }

  generatePatrolPoints() {
    const base = this.position.clone();
    for (let i = 0; i < 4; i++) {
      const angle = (Math.PI * 2 / 4) * i + Math.random() * 0.5;
      const dist = 8 + Math.random() * 12;
      const pt = new THREE.Vector3(
        base.x + Math.cos(angle) * dist,
        base.y,
        base.z + Math.sin(angle) * dist
      );
      // Validate patrol point isn't inside a wall
      const ray = new THREE.Raycaster(pt.clone().add(new THREE.Vector3(0, 10, 0)), new THREE.Vector3(0, -1, 0), 0, 20);
      const hits = ray.intersectObjects(this.world.colliders, true);
      if (hits.length > 0) {
        pt.y = hits[0].point.y + 0.1;
      }
      this.patrolPoints.push(pt);
    }
  }

  takeDamage(amount, hitPoint) {
    if (!this.alive) return { damage: 0, headshot: false };

    const isHeadshot = hitPoint && hitPoint.y > this.position.y + 1.5;
    const dmg = isHeadshot ? amount * 2.5 : amount;

    this.health -= dmg;

    if (this.health <= 0) {
      this.die(isHeadshot);
      return { damage: dmg, headshot: isHeadshot, killed: true };
    }

    // React to damage
    if (this.state === 'idle' || this.state === 'patrol') {
      this.state = 'chase';
      this.lastKnownPlayerPos = hitPoint ? new THREE.Vector3().subVectors(this.position, hitPoint).normalize().multiplyScalar(-30).add(this.position) : null;
    }

    this.flashRed();
    return { damage: dmg, headshot: isHeadshot, killed: false };
  }

  flashRed() {
    const originalColor = this.body.material.color.clone();
    this.body.material.color.set(0xFF4438);
    setTimeout(() => {
      if (this.body && this.body.material) this.body.material.color.copy(originalColor);
    }, 100);
  }

  die(headshot) {
    this.alive = false;
    this.state = 'dead';

    this.audio?.play(headshot ? 'headshot' : 'death', { volume: 0.6 });

    // Ragdoll effect - simple fall
    const fall = () => {
      if (!this.mesh) return;
      this.velocity.y -= 20 * (1/60);
      this.mesh.position.y += this.velocity.y * (1/60);
      if (this.mesh.position.y > 0.5) {
        requestAnimationFrame(fall);
      } else {
        this.mesh.position.y = 0.5;
        // Remove after delay
        setTimeout(() => this.remove(), 5000);
      }
    };
    fall();

    this.gameState.addKill('Enemy', 'You', 'rifle', false);
  }

  remove() {
    if (this.mesh) {
      this.scene.remove(this.mesh);
      this.mesh.traverse(obj => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) obj.material.dispose();
      });
      this.mesh = null;
    }
    this.head = null;
    this.body = null;
  }

  update(dt, playerPosition) {
    if (!this.alive) return;

    const distToPlayer = this.position.distanceTo(playerPosition);

    // State machine
    switch (this.state) {
      case 'idle':
        if (distToPlayer < this.detectionRange && this.canSeePlayer(playerPosition)) {
          this.state = 'chase';
        } else if (this.patrolPoints.length > 0) {
          this.state = 'patrol';
        }
        break;

      case 'patrol':
        if (distToPlayer < this.detectionRange && this.canSeePlayer(playerPosition)) {
          this.state = 'chase';
          break;
        }
        this.patrol(dt);
        break;

      case 'chase':
        if (distToPlayer < this.attackRange && this.canSeePlayer(playerPosition)) {
          this.state = 'attack';
        } else if (distToPlayer > this.detectionRange * 1.5) {
          this.state = 'patrol';
        } else {
          this.moveTowards(playerPosition, dt);
        }
        break;

      case 'attack':
        if (distToPlayer > this.attackRange * 1.2 || !this.canSeePlayer(playerPosition)) {
          this.state = 'chase';
        } else {
          this.attack(playerPosition, dt);
        }
        break;
    }

    // Apply gravity
    this.velocity.y -= 28 * dt;
    this.mesh.position.addScaledVector(this.velocity, dt);

    // Ground check
    const ray = new THREE.Raycaster(this.mesh.position.clone().add(new THREE.Vector3(0, 0.5, 0)), new THREE.Vector3(0, -1, 0), 0, 1.5);
    const hits = ray.intersectObjects(this.world.colliders, true);
    if (hits.length > 0 && hits[0].distance < 0.6) {
      this.mesh.position.y = hits[0].point.y + 1.2;
      this.velocity.y = 0;
    }

    this.position.copy(this.mesh.position);
  }

  canSeePlayer(playerPos) {
    const toPlayer = new THREE.Vector3().subVectors(playerPos, this.position);
    const dist = toPlayer.length();
    if (dist > this.detectionRange) return false;

    toPlayer.normalize();
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(this.mesh.quaternion);
    const dot = forward.dot(toPlayer);

    if (dot < Math.cos(this.fov)) return false;

    // Raycast for line of sight
    const ray = new THREE.Raycaster(this.position.clone().add(new THREE.Vector3(0, 1.5, 0)), toPlayer, 0, dist);
    const hits = ray.intersectObjects(this.world.colliders, true);
    return hits.length === 0;
  }

  patrol(dt) {
    if (this.patrolPoints.length === 0) return;

    const target = this.patrolPoints[this.currentPatrol];
    const toTarget = new THREE.Vector3().subVectors(target, this.position);
    toTarget.y = 0;
    const dist = toTarget.length();

    if (dist < 1.5) {
      this.patrolWait += dt;
      if (this.patrolWait > 2 + Math.random() * 3) {
        this.patrolWait = 0;
        this.currentPatrol = (this.currentPatrol + 1) % this.patrolPoints.length;
      }
      this.velocity.x *= 0.9;
      this.velocity.z *= 0.9;
    } else {
      toTarget.normalize();
      this.moveTowards(target, dt);
    }
  }

  moveTowards(target, dt) {
    const dir = new THREE.Vector3().subVectors(target, this.position);
    dir.y = 0;
    if (dir.length() < 0.1) return;
    dir.normalize();

    const speed = 4;
    this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, dir.x * speed, 1 - Math.exp(-15 * dt));
    this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, dir.z * speed, 1 - Math.exp(-15 * dt));

    // Face movement direction
    const targetQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, -1), dir);
    this.mesh.quaternion.slerp(targetQuat, 1 - Math.exp(-8 * dt));
  }

  attack(playerPos, dt) {
    // Face player
    const toPlayer = new THREE.Vector3().subVectors(playerPos, this.position);
    toPlayer.y = 0;
    if (toPlayer.length() > 0.1) {
      toPlayer.normalize();
      const targetQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, -1), toPlayer);
      this.mesh.quaternion.slerp(targetQuat, 1 - Math.exp(-10 * dt));
    }

    // Fire
    const now = performance.now();
    if (now - this.lastFire > this.fireRate) {
      this.lastFire = now;
      this.fire(playerPos);
    }
  }

  fire(playerPos) {
    const dir = new THREE.Vector3().subVectors(playerPos, this.position.clone().add(new THREE.Vector3(0, 1.5, 0)));
    dir.y += (Math.random() - 0.5) * this.accuracy;
    dir.x += (Math.random() - 0.5) * this.accuracy;
    dir.z += (Math.random() - 0.5) * this.accuracy;
    dir.normalize();

    // Muzzle flash
    const flashGeo = new THREE.SphereGeometry(0.08, 6, 6);
    const flashMat = new THREE.MeshBasicMaterial({ color: 0xffaa00, transparent: true, opacity: 1 });
    const flash = new THREE.Mesh(flashGeo, flashMat);
    flash.position.copy(this.position).add(new THREE.Vector3(0, 1.5, 0)).addScaledVector(dir, 0.5);
    this.scene.add(flash);
    setTimeout(() => { this.scene.remove(flash); flashGeo.dispose(); flashMat.dispose(); }, 50);

    // Tracer
    const tracerGeo = new THREE.BufferGeometry();
    const positions = new Float32Array([
      flash.position.x, flash.position.y, flash.position.z,
      flash.position.x + dir.x * this.attackRange, flash.position.y + dir.y * this.attackRange, flash.position.z + dir.z * this.attackRange
    ]);
    tracerGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const tracerMat = new THREE.LineBasicMaterial({ color: 0xff4438, transparent: true, opacity: 0.8 });
    const tracer = new THREE.Line(tracerGeo, tracerMat);
    this.scene.add(tracer);
    setTimeout(() => { this.scene.remove(tracer); tracerGeo.dispose(); tracerMat.dispose(); }, 100);

    // Hit detection
    const ray = new THREE.Raycaster(flash.position.clone(), dir, 0, this.attackRange);
    const hits = ray.intersectObjects(this.world.colliders, true);
    // Check if player hit (simplified - in real game would check player collider)
    // For now, apply damage to player through gameState
    if (hits.length === 0 || hits[0].distance > this.position.distanceTo(playerPos)) {
      this.gameState.takeDamage(this.damage, 'enemy');
      this.ui?.screenShake(1);
    }
  }
}

export class EnemyManager {
  constructor(scene, world, gameState, audioManager, ui) {
    this.scene = scene;
    this.world = world;
    this.gameState = gameState;
    this.audio = audioManager;
    this.ui = ui;
    this.enemies = [];
    this.spawnTimer = 0;
    this.maxEnemies = 8;
  }

  spawnInitial(count = 5) {
    const spawns = this.world.spawnPoints.filter((_, i) => i > 3); // Use spawns away from player
    for (let i = 0; i < Math.min(count, spawns.length); i++) {
      const spawn = spawns[i].clone();
      spawn.y += 0.5;
      this.enemies.push(new Enemy(this.scene, this.world, spawn, this.gameState, this.audio, this.ui));
    }
  }

  update(dt, playerPosition) {
    // Remove dead enemies
    this.enemies = this.enemies.filter(e => {
      if (!e.alive && e.mesh === null) return false;
      return true;
    });

    // Update alive enemies
    this.enemies.forEach(e => e.update(dt, playerPosition));

    // Respawn logic
    this.spawnTimer += dt;
    if (this.spawnTimer > 10 && this.enemies.filter(e => e.alive).length < this.maxEnemies) {
      this.spawnTimer = 0;
      const spawn = this.world.getRandomSpawn().clone();
      spawn.y += 0.5;
      // Don't spawn too close to player
      if (spawn.distanceTo(playerPosition) > 30) {
        this.enemies.push(new Enemy(this.scene, this.world, spawn, this.gameState, this.audio, this.ui));
      }
    }
  }

  getAliveEnemies() {
    return this.enemies.filter(e => e.alive);
  }

  dispose() {
    this.enemies.forEach(e => e.remove());
    this.enemies = [];
  }
}