export class InputManager {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, dx: 0, dy: 0, down: new Set() };
    this.pointerLocked = false;
    this.pointerLockLost = false; // for visual feedback
    this.listeners = new Map();

    this.bindEvents();
  }

  bindEvents() {
    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      this.emit('keydown', e.code);
      if (e.code === 'Escape' && this.pointerLocked) this.exitPointerLock();
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      this.emit('keyup', e.code);
    });

    this.canvas.addEventListener('mousedown', (e) => {
      this.mouse.down.add(e.button);
      this.emit('mousedown', e.button);
      if (!this.pointerLocked && e.button === 0) this.requestPointerLock();
    });

    this.canvas.addEventListener('mouseup', (e) => {
      this.mouse.down.delete(e.button);
      this.emit('mouseup', e.button);
    });

    this.canvas.addEventListener('mousemove', (e) => {
      if (this.pointerLocked) {
        this.mouse.dx += e.movementX;
        this.mouse.dy += e.movementY;
      }
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    document.addEventListener('pointerlockchange', () => {
      const wasLocked = this.pointerLocked;
      this.pointerLocked = document.pointerLockElement === this.canvas;
      this.pointerLockLost = wasLocked && !this.pointerLocked;
      this.emit('pointerlockchange', this.pointerLocked);
    });

    // Click to regain pointer lock when lost
    this.canvas.addEventListener('click', () => {
      if (!this.pointerLocked) {
        this.requestPointerLock();
      }
    });

    // Touch support for mobile
    this.canvas.addEventListener('touchstart', (e) => {
      e.preventDefault();
      if (e.touches.length === 1) {
        this.touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        this.mouse.down.add(0);
      }
    }, { passive: false });

    this.canvas.addEventListener('touchmove', (e) => {
      e.preventDefault();
      if (e.touches.length === 1 && this.touchStart) {
        const dx = e.touches[0].clientX - this.touchStart.x;
        const dy = e.touches[0].clientY - this.touchStart.y;
        this.mouse.dx += dx * 0.5;
        this.mouse.dy += dy * 0.5;
        this.touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      }
    }, { passive: false });

    this.canvas.addEventListener('touchend', (e) => {
      e.preventDefault();
      this.mouse.down.delete(0);
      this.touchStart = null;
    });
  }

  requestPointerLock() {
    this.canvas.requestPointerLock().catch(() => {});
  }

  exitPointerLock() {
    document.exitPointerLock();
  }

  consumeMouseDelta() {
    const dx = this.mouse.dx;
    const dy = this.mouse.dy;
    this.mouse.dx = 0;
    this.mouse.dy = 0;
    return { dx, dy };
  }

  consumePointerLockLost() {
    const lost = this.pointerLockLost;
    this.pointerLockLost = false;
    return lost;
  }

  isKeyDown(code) { return this.keys.has(code); }
  isMouseDown(button) { return this.mouse.down.has(button); }

  on(event, callback) {
    if (!this.listeners.has(event)) this.listeners.set(event, []);
    this.listeners.get(event).push(callback);
  }

  off(event, callback) {
    if (!this.listeners.has(event)) return;
    this.listeners.set(event, this.listeners.get(event).filter(cb => cb !== callback));
  }

  emit(event, ...args) {
    if (!this.listeners.has(event)) return;
    this.listeners.get(event).forEach(cb => cb(...args));
  }

  getMovementVector() {
    const dir = { x: 0, z: 0 };
    if (this.isKeyDown('KeyW') || this.isKeyDown('ArrowUp')) dir.z -= 1;
    if (this.isKeyDown('KeyS') || this.isKeyDown('ArrowDown')) dir.z += 1;
    if (this.isKeyDown('KeyA') || this.isKeyDown('ArrowLeft')) dir.x -= 1;
    if (this.isKeyDown('KeyD') || this.isKeyDown('ArrowRight')) dir.x += 1;
    return dir;
  }

  isSprinting() { return this.isKeyDown('ShiftLeft') || this.isKeyDown('ShiftRight'); }
  isCrouching() { return this.isKeyDown('ControlLeft') || this.isKeyDown('ControlRight'); }
  isJumping() { return this.isKeyDown('Space'); }
  isReloading() { return this.isKeyDown('KeyR'); }
  isInteracting() { return this.isKeyDown('KeyE'); }
}