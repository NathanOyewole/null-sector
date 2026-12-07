import * as THREE from 'three';

export class World {
  constructor(scene) {
    this.scene = scene;
    this.colliders = [];
    this.props = [];
    this.spawnPoints = [];
    this.minimapData = null;

    this.build();
  }

  build() {
    this.createLighting();
    this.createGround();
    this.createMap();
    this.generateMinimap();
  }

  createLighting() {
    // Ambient - much brighter
    const ambient = new THREE.AmbientLight(0xffffff, 1.2);
    this.scene.add(ambient);

    // Main directional (sun) - brighter
    const sun = new THREE.DirectionalLight(0xfff5e6, 2.5);
    sun.position.set(50, 80, 30);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 200;
    sun.shadow.camera.left = -60;
    sun.shadow.camera.right = 60;
    sun.shadow.camera.top = 60;
    sun.shadow.camera.bottom = -60;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun);

    // Fill light - stronger
    const fill = new THREE.DirectionalLight(0x88aaff, 0.8);
    fill.position.set(-40, 30, -20);
    this.scene.add(fill);

    // Rim light - stronger
    const rim = new THREE.DirectionalLight(0xffddaa, 0.6);
    rim.position.set(0, -20, -50);
    this.scene.add(rim);

    // Additional hemisphere light for ground bounce
    const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 0.5);
    this.scene.add(hemi);
  }

  createGround() {
    const groundGeo = new THREE.PlaneGeometry(200, 200, 50, 50);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x4a4a40,
      roughness: 0.85,
      metalness: 0.05
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);
    this.colliders.push(ground);

    // Grid lines for visual reference
    const gridGeo = new THREE.BufferGeometry();
    const gridPositions = [];
    const gridSize = 100;
    const step = 5;
    for (let i = -gridSize; i <= gridSize; i += step) {
      gridPositions.push(-gridSize, 0.02, i, gridSize, 0.02, i);
      gridPositions.push(i, 0.02, -gridSize, i, 0.02, gridSize);
    }
    gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(gridPositions, 3));
    const gridMat = new THREE.LineBasicMaterial({ color: 0x3a3a30, transparent: true, opacity: 0.4 });
    const grid = new THREE.LineSegments(gridGeo, gridMat);
    this.scene.add(grid);
  }

  createMap() {
    // Central structure - moved away from spawn
    this.createBuilding(0, -30, 20, 3, 20, 8);

    // Cover objects around center (now at 0, -30)
    const covers = [
      { x: -15, z: -45, w: 3, h: 4, d: 3 },
      { x: 15, z: -45, w: 3, h: 4, d: 3 },
      { x: -15, z: -15, w: 3, h: 4, d: 3 },
      { x: 15, z: -15, w: 3, h: 4, d: 3 },
      { x: 0, z: -55, w: 4, h: 3, d: 2 },
      { x: 0, z: -5, w: 4, h: 3, d: 2 },
      { x: -25, z: -30, w: 2, h: 3, d: 4 },
      { x: 25, z: -30, w: 2, h: 3, d: 4 }
    ];

    covers.forEach(c => this.createCover(c.x, c.z, c.w, c.h, c.d));

    // Long walls for lanes (around new center)
    this.createWall(-30, -60, 60, 4, 1);
    this.createWall(-30, 0, 60, 4, 1);
    this.createWall(-30, -60, 1, 4, 60);
    this.createWall(30, -60, 1, 4, 60);

    // Elevated platforms (around new center)
    this.createPlatform(-20, -10, 8, 2, 8, 5);
    this.createPlatform(20, -50, 8, 2, 8, 5);

    // Spawn points (around new center)
    this.spawnPoints = [
      new THREE.Vector3(-40, 2, -70),
      new THREE.Vector3(40, 2, 10),
      new THREE.Vector3(-40, 2, 10),
      new THREE.Vector3(40, 2, -70),
      new THREE.Vector3(0, 2, -75),
      new THREE.Vector3(0, 2, 15),
      new THREE.Vector3(-45, 2, -30),
      new THREE.Vector3(45, 2, -30)
    ];
  }

  createBuilding(x, z, w, h, d, height) {
    const geo = new THREE.BoxGeometry(w, height, d);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x4e4e46,
      roughness: 0.65,
      metalness: 0.15
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, height / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.colliders.push(mesh);
    this.props.push(mesh);

    // Add windows/doors cutouts visually
    this.addBuildingDetails(mesh, x, z, w, d, height);
  }

  addBuildingDetails(mesh, x, z, w, d, height) {
    const detailMat = new THREE.MeshStandardMaterial({ color: 0x1a1a18, roughness: 0.9 });
    const windowGeo = new THREE.BoxGeometry(1.5, 1.2, 0.15);

    // Windows on each side
    for (let side = 0; side < 4; side++) {
      const count = side % 2 === 0 ? Math.floor(w / 3) : Math.floor(d / 3);
      const len = side % 2 === 0 ? w : d;
      for (let i = 0; i < count; i++) {
        const pos = -len / 2 + (i + 1) * (len / (count + 1));
        const win = new THREE.Mesh(windowGeo, detailMat);
        if (side === 0) win.position.set(x + pos, height * 0.3, z + d / 2 + 0.05);
        else if (side === 1) win.position.set(x + pos, height * 0.3, z - d / 2 - 0.05);
        else if (side === 2) { win.rotation.y = Math.PI / 2; win.position.set(x + w / 2 + 0.05, height * 0.3, z + pos); }
        else { win.rotation.y = Math.PI / 2; win.position.set(x - w / 2 - 0.05, height * 0.3, z + pos); }
        this.scene.add(win);
        this.props.push(win);
      }
    }
  }

  createCover(x, z, w, h, d) {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x5a5a50,
      roughness: 0.75,
      metalness: 0.1
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, h / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.colliders.push(mesh);
    this.props.push(mesh);
  }

  createWall(x, z, w, h, d) {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x42423c,
      roughness: 0.85,
      metalness: 0.05
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x + w / 2, h / 2, z + d / 2);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.colliders.push(mesh);
    this.props.push(mesh);
  }

  createPlatform(x, z, w, h, d, height) {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x3c3c36,
      roughness: 0.75,
      metalness: 0.1
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, height + h / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.colliders.push(mesh);
    this.props.push(mesh);

    // Ramp
    const rampGeo = new THREE.BoxGeometry(w, 0.3, 6);
    const ramp = new THREE.Mesh(rampGeo, mat);
    ramp.position.set(x, height / 2, z + (d / 2) + 3);
    ramp.rotation.x = -Math.atan(height / 6);
    ramp.castShadow = true;
    ramp.receiveShadow = true;
    this.scene.add(ramp);
    this.colliders.push(ramp);
    this.props.push(ramp);
  }

  generateMinimap() {
    // Create a simple top-down texture for minimap
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    // Dark background
    ctx.fillStyle = '#1a1a18';
    ctx.fillRect(0, 0, size, size);

    // Draw colliders as rectangles
    ctx.strokeStyle = '#232320';
    ctx.lineWidth = 1;
    ctx.fillStyle = '#2a2a26';

    const scale = size / 200; // world 200x200
    const offset = size / 2;

    this.colliders.forEach(obj => {
      if (!obj.geometry || !obj.geometry.parameters) return;
      const { width, depth } = obj.geometry.parameters;
      const x = (obj.position.x - width / 2) * scale + offset;
      const z = (obj.position.z - depth / 2) * scale + offset;
      const w = width * scale;
      const h = depth * scale;
      ctx.fillRect(x, z, w, h);
      ctx.strokeRect(x, z, w, h);
    });

    this.minimapTexture = new THREE.CanvasTexture(canvas);
    this.minimapTexture.needsUpdate = true;
  }

  getRandomSpawn() {
    return this.spawnPoints[Math.floor(Math.random() * this.spawnPoints.length)].clone();
  }

  update(dt, elapsed) {
    // Animate props if needed
    this.props.forEach((prop, i) => {
      // Subtle idle animation for some props
      if (prop.userData?.bob) {
        prop.position.y = prop.userData.baseY + Math.sin(elapsed * 2 + i) * 0.05;
      }
    });
  }

  raycast(origin, direction, maxDistance = 100) {
    const raycaster = new THREE.Raycaster(origin, direction, 0, maxDistance);
    return raycaster.intersectObjects(this.colliders, true);
  }
}