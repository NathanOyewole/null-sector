import * as THREE from 'three';

export class Player {
  constructor(camera, scene, input, world) {
    this.camera = camera;
    this.scene = scene;
    this.input = input;
    this.world = world;

    // Movement
    this.velocity = new THREE.Vector3();
    this.direction = new THREE.Vector3();
    this.moveSpeed = 5.5;
    this.sprintMultiplier = 1.6;
    this.crouchMultiplier = 0.45;
    this.acceleration = 55;        // increased for snappier response
    this.deceleration = 35;        // increased for faster stops
    this.airAcceleration = 20;     // increased air control
    this.airControl = 0.4;         // increased from 0.3
    this.groundFriction = 20;      // new: friction when not moving on ground

    // Jumping
    this.jumpForce = 10;           // slightly higher
    this.gravity = 30;             // slightly higher gravity
    this.grounded = false;
    this.coyoteTime = 0;
    this.coyoteMax = 0.12;
    this.jumpBuffer = 0;
    this.jumpBufferMax = 0.15;
    this.wasGrounded = false;      // for landing detection

    // Stance
    this.stance = 'stand'; // stand, crouch, prone
    this.standHeight = 1.7;
    this.crouchHeight = 1.1;
    this.proneHeight = 0.4;
    this.currentHeight = this.standHeight;
    this.targetHeight = this.standHeight;
    this.heightLerp = 15;

    // Camera bob
    this.bobCycle = 0;
    this.bobIntensity = 0.018;
    this.bobFrequency = 8;

    // Lean
    this.lean = 0;
    this.targetLean = 0;
    this.leanSpeed = 8;
    this.maxLean = 0.25;

    // Recoil
    this.recoilPitch = 0;
    this.recoilYaw = 0;
    this.recoilRecovery = 12;

    // ADS (Aim Down Sights)
    this.ads = false;
    this.adsTarget = false;
    this.adsSpeed = 10;
    this.adsFovMultiplier = 0.6;
    this.baseFov = 75;

    // Collision - capsule approximation with multiple raycasts
    this.colliderRadius = 0.35;
    this.colliderHalfHeight = 1.7;
    this.feetRaycaster = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0), 0, 1.05);
    this.sideRaycasters = []; // for capsule collision
    this.stepHeight = 0.18; // max step up height
    this.slopeLimit = Math.cos(Math.PI / 3); // ~60 degrees

    // Interaction
    this.interactRaycaster = new THREE.Raycaster();
    this.interactDistance = 3;

    // Audio reference (set by main.js)
    this.audio = null;

    // Camera reference for weapon
    this.cameraTarget = new THREE.Vector3();

    // Initialize side raycasters for capsule collision
    this.initSideRaycasters();
  }

  initSideRaycasters() {
    // 8 rays around the capsule for better collision detection
    const segments = 8;
    for (let i = 0; i < segments; i++) {
      const angle = (Math.PI * 2 / segments) * i;
      const dir = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
      const origin = new THREE.Vector3();
      this.sideRaycasters.push(new THREE.Raycaster(origin, dir, 0, this.colliderRadius + 0.05));
    }
  }

  update(dt, elapsed) {
    this.handleStance(dt);
    this.handleMovement(dt);
    this.handleJump(dt);
    this.applyGravity(dt);
    this.handleCollisions(dt);
    this.handleADS(dt);
    this.updateCamera(dt, elapsed);
    this.handleLean(dt);
    this.handleRecoilRecovery(dt);
    this.updateHeight(dt);
    this.wasGrounded = this.grounded;
  }

  handleStance(dt) {
    if (this.input.isCrouching()) {
      if (this.stance !== 'crouch' && this.stance !== 'prone') {
        this.stance = 'crouch';
        this.targetHeight = this.crouchHeight;
      }
    } else if (this.stance === 'crouch' || this.stance === 'prone') {
      // Check if we can stand up
      if (this.canStand()) {
        this.stance = 'stand';
        this.targetHeight = this.standHeight;
      }
    }
  }

  canStand() {
    const check = new THREE.Raycaster(this.camera.position.clone(), new THREE.Vector3(0, 1, 0), 0, this.standHeight + 0.1);
    const hits = check.intersectObjects(this.world.colliders, true);
    return hits.length === 0;
  }

  handleMovement(dt) {
    const inputDir = this.input.getMovementVector();
    const hasInput = inputDir.x !== 0 || inputDir.z !== 0;

    if (hasInput) {
      // Convert to world space based on camera yaw
      const yaw = this.camera.rotation.y;
      this.direction.set(inputDir.x, 0, inputDir.z).normalize();
      this.direction.applyAxisAngle(new THREE.Vector3(0, 1, 0), -yaw);

      const speed = this.getCurrentSpeed();
      const accel = this.grounded ? this.acceleration : this.airAcceleration * this.airControl;

      this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, this.direction.x * speed, 1 - Math.exp(-accel * dt));
      this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, this.direction.z * speed, 1 - Math.exp(-accel * dt));
    } else if (this.grounded) {
      // Apply ground friction when no input
      const friction = this.groundFriction;
      this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, 0, 1 - Math.exp(-friction * dt));
      this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, 0, 1 - Math.exp(-friction * dt));
    }

    // Camera bob when moving
    const horizontalSpeed = new THREE.Vector2(this.velocity.x, this.velocity.z).length();
    const speedRatio = horizontalSpeed / this.getCurrentSpeed();
    if (speedRatio > 0.1 && this.grounded) {
      this.bobCycle += dt * this.bobFrequency * speedRatio;
    }
  }

  getCurrentSpeed() {
    let mult = 1;
    if (this.input.isSprinting() && this.stance === 'stand' && this.grounded && !this.ads) mult = this.sprintMultiplier;
    else if (this.stance === 'crouch') mult = this.crouchMultiplier;
    else if (this.stance === 'prone') mult = this.crouchMultiplier * 0.5;

    // Slow down when ADS
    if (this.ads > 0.1) {
      mult *= THREE.MathUtils.lerp(1, 0.4, this.ads);
    }

    return this.moveSpeed * mult;
  }

  handleJump(dt) {
    if (this.input.isJumping()) this.jumpBuffer = this.jumpBufferMax;
    else this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);

    if (this.grounded) this.coyoteTime = this.coyoteMax;
    else this.coyoteTime = Math.max(0, this.coyoteTime - dt);

    if (this.jumpBuffer > 0 && this.coyoteTime > 0 && this.stance !== 'prone') {
      this.velocity.y = this.jumpForce;
      this.grounded = false;
      this.coyoteTime = 0;
      this.jumpBuffer = 0;
    }
  }

  handleADS(dt) {
    // Right mouse button for ADS
    this.adsTarget = this.input.isMouseDown(2); // Right click

    this.ads = THREE.MathUtils.lerp(this.ads, this.adsTarget ? 1 : 0, 1 - Math.exp(-this.adsSpeed * dt));

    // Adjust FOV when ADS
    if (this.camera) {
      const targetFov = this.baseFov * (this.ads * (this.adsFovMultiplier - 1) + 1);
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 1 - Math.exp(-this.adsSpeed * dt));
      this.camera.updateProjectionMatrix();
    }
  }

  applyGravity(dt) {
    this.velocity.y -= this.gravity * dt;
  }

  handleCollisions(dt) {
    // Store original position for rollback
    const originalPos = this.camera.position.clone();

    // Apply horizontal movement with capsule collision
    const horizontalVel = new THREE.Vector3(this.velocity.x, 0, this.velocity.z);
    if (horizontalVel.length() > 0.001) {
      this.resolveHorizontalCollisions(horizontalVel, dt);
    }

    // Vertical collision with step-up support
    this.resolveVerticalCollisions(dt);

    // Ceiling check
    if (this.velocity.y > 0) {
      const ceilingRay = new THREE.Raycaster(this.camera.position.clone(), new THREE.Vector3(0, 1, 0), 0, this.currentHeight * 0.5 + 0.1);
      const ceilingHits = ceilingRay.intersectObjects(this.world.colliders, true);
      if (ceilingHits.length > 0) {
        this.velocity.y = 0;
      }
    }

    // Check if we're stuck (collision didn't resolve)
    const stuckCheck = new THREE.Raycaster(this.camera.position.clone(), new THREE.Vector3(0, -1, 0), 0, this.currentHeight * 0.5 + 0.05);
    const stuckHits = stuckCheck.intersectObjects(this.world.colliders, true);
    if (stuckHits.length > 0 && stuckHits[0].distance < this.currentHeight * 0.5) {
      // Stuck in geometry, restore position
      this.camera.position.copy(originalPos);
      this.velocity.set(0, 0, 0);
    }
  }

  resolveHorizontalCollisions(horizontalVel, dt) {
    const speed = horizontalVel.length();
    const dir = horizontalVel.clone().normalize();
    const distance = speed * dt + this.colliderRadius + 0.02;

    // Cast multiple rays around capsule for robust collision
    let hitNormal = null;
    let hitDistance = Infinity;
    let hitPoint = null;

    for (const raycaster of this.sideRaycasters) {
      raycaster.ray.origin.copy(this.camera.position);
      raycaster.ray.direction.copy(dir);
      raycaster.far = distance;

      const hits = raycaster.intersectObjects(this.world.colliders, true);
      if (hits.length > 0 && hits[0].distance < hitDistance) {
        hitDistance = hits[0].distance;
        hitNormal = hits[0].face.normal.clone();
        hitPoint = hits[0].point.clone();
      }
    }

    if (hitNormal) {
      // Check if surface is too steep (slope limit)
      const up = new THREE.Vector3(0, 1, 0);
      if (hitNormal.dot(up) < this.slopeLimit) {
        // Slide along wall
        const slideDir = new THREE.Vector3().crossVectors(hitNormal, up).normalize();
        if (slideDir.length() > 0.001) {
          // Project velocity onto slide direction
          const velAlongSlide = horizontalVel.dot(slideDir);
          if (velAlongSlide > 0) {
            this.velocity.x = slideDir.x * velAlongSlide;
            this.velocity.z = slideDir.z * velAlongSlide;
          } else {
            this.velocity.x = 0;
            this.velocity.z = 0;
          }
        } else {
          this.velocity.x = 0;
          this.velocity.z = 0;
        }
      } else {
        // Walkable slope - allow movement but adjust position
        this.velocity.x = horizontalVel.x;
        this.velocity.z = horizontalVel.z;
      }

      // Push out of wall if penetrating
      if (hitDistance < this.colliderRadius) {
        const push = this.colliderRadius - hitDistance + 0.01;
        this.camera.position.addScaledVector(hitNormal, push);
      }
    } else {
      // No collision, apply full velocity
      this.camera.position.addScaledVector(horizontalVel, dt);
    }
  }

  resolveVerticalCollisions(dt) {
    // Ground check with step-up support
    const groundRay = new THREE.Raycaster(
      this.camera.position.clone().add(new THREE.Vector3(0, this.stepHeight, 0)),
      new THREE.Vector3(0, -1, 0),
      0,
      this.currentHeight * 0.5 + this.stepHeight + Math.abs(Math.min(0, this.velocity.y * dt))
    );
    const groundHits = groundRay.intersectObjects(this.world.colliders, true);

    if (this.velocity.y <= 0 && groundHits.length > 0) {
      const hit = groundHits[0];
      const groundY = hit.point.y;

      // Check if we can step up
      const heightDiff = groundY - (this.camera.position.y - this.currentHeight * 0.5);
      if (heightDiff > 0 && heightDiff <= this.stepHeight) {
        // Step up smoothly
        this.camera.position.y = groundY + this.currentHeight * 0.5;
        this.velocity.y = 0;
        this.grounded = true;
      } else if (hit.distance <= this.currentHeight * 0.5 + this.stepHeight + 0.1) {
        // Normal landing
        this.camera.position.y = groundY + this.currentHeight * 0.5;
        this.velocity.y = 0;
        this.grounded = true;

        // Landing sound/feedback
        if (!this.wasGrounded && this.audio) {
          this.audio.play('land', { volume: 0.3 });
        }
      }
    } else {
      this.grounded = false;
    }
  }

  updateCamera(dt, elapsed) {
    // Bob - reduced when ADS
    const adsMult = THREE.MathUtils.lerp(1, 0.1, this.ads);
    const bobX = Math.sin(this.bobCycle) * this.bobIntensity * adsMult * (this.stance === 'crouch' ? 0.5 : 1);
    const bobY = Math.abs(Math.sin(this.bobCycle * 2)) * this.bobIntensity * 0.5 * adsMult * (this.stance === 'crouch' ? 0.5 : 1);

    // Lean
    this.cameraTarget.copy(this.camera.position);
    this.cameraTarget.x += this.lean;
    this.cameraTarget.y += bobY;
    this.cameraTarget.z += bobX;

    this.camera.position.lerp(this.cameraTarget, 0.15);

    // Recoil - reduced when ADS
    const recoilMult = THREE.MathUtils.lerp(1, 0.5, this.ads);
    this.camera.rotation.x += this.recoilPitch * recoilMult;
    this.camera.rotation.y += this.recoilYaw * recoilMult;
    this.camera.rotation.z = this.lean * 0.8;

    // Clamp pitch
    this.camera.rotation.x = THREE.MathUtils.clamp(this.camera.rotation.x, -Math.PI / 2 + 0.01, Math.PI / 2 - 0.01);
  }

  handleLean(dt) {
    this.targetLean = 0;
    if (this.input.isKeyDown('KeyQ')) this.targetLean = -this.maxLean;
    if (this.input.isKeyDown('KeyE')) this.targetLean = this.maxLean;
    this.lean = THREE.MathUtils.lerp(this.lean, this.targetLean, 1 - Math.exp(-this.leanSpeed * dt));
  }

  handleRecoilRecovery(dt) {
    this.recoilPitch = THREE.MathUtils.lerp(this.recoilPitch, 0, 1 - Math.exp(-this.recoilRecovery * dt));
    this.recoilYaw = THREE.MathUtils.lerp(this.recoilYaw, 0, 1 - Math.exp(-this.recoilRecovery * dt));
  }

  updateHeight(dt) {
    this.currentHeight = THREE.MathUtils.lerp(this.currentHeight, this.targetHeight, 1 - Math.exp(-this.heightLerp * dt));
    this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, this.currentHeight * 0.5 + (this.grounded ? 0 : 0), 0.1);
  }

  applyRecoil(pitch, yaw) {
    this.recoilPitch -= pitch;
    this.recoilYaw += (Math.random() - 0.5) * yaw * 2;
  }

  rotateCamera(dx, dy) {
    const sensitivity = 0.0022;
    this.camera.rotation.y -= dx * sensitivity;
    this.camera.rotation.x -= dy * sensitivity;
    this.camera.rotation.x = THREE.MathUtils.clamp(this.camera.rotation.x, -Math.PI / 2 + 0.01, Math.PI / 2 - 0.01);
  }

  getForwardVector() {
    const dir = new THREE.Vector3(0, 0, -1);
    dir.applyQuaternion(this.camera.quaternion);
    dir.y = 0;
    dir.normalize();
    return dir;
  }

  getRightVector() {
    const dir = new THREE.Vector3(1, 0, 0);
    dir.applyQuaternion(this.camera.quaternion);
    dir.y = 0;
    dir.normalize();
    return dir;
  }

  getCameraPosition() {
    return this.camera.position.clone();
  }

  getCameraDirection() {
    const dir = new THREE.Vector3(0, 0, -1);
    dir.applyQuaternion(this.camera.quaternion);
    return dir;
  }

  isADS() {
    return this.ads > 0.5;
  }

  getADSProgress() {
    return this.ads;
  }
}