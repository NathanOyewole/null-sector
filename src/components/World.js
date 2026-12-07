import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

export class World {
  constructor(scene, renderer, camera) {
    this.scene = scene;
    this.renderer = renderer;
    this.camera = camera;
    this.colliders = [];
    this.props = [];
    this.spawnPoints = [];
    this.minimapData = null;
    this.composer = null;

    this.build();
    this.setupPostProcessing();
  }

  build() {
    this.createLighting();
    this.createGround();
    this.createMap();
    this.generateMinimap();
  }

  setupPostProcessing() {
    // EffectComposer for post-processing
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));

    // Unreal Bloom Pass
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.4,   // strength
      0.3,   // radius
      0.85   // threshold
    );
    this.composer.addPass(bloomPass);
    this.bloomPass = bloomPass;

    // Custom shader pass for vignette + color grading + film grain
    const vignetteShader = {
      uniforms: {
        tDiffuse: { value: null },
        vignetteAmount: { value: 0.4 },
        grainAmount: { value: 0.02 },
        contrast: { value: 1.1 },
        saturation: { value: 0.9 },
        time: { value: 0 }
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform float vignetteAmount;
        uniform float grainAmount;
        uniform float contrast;
        uniform float saturation;
        uniform float time;
        varying vec2 vUv;

        // Film grain noise
        float rand(vec2 co) {
          return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
        }

        vec3 rgbToHsv(vec3 c) {
          vec4 K = vec4(0.0, -1.0/3.0, 2.0/3.0, -1.0);
          vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
          vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
          float d = q.x - min(q.w, q.y);
          float e = 1.0e-10;
          return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);
        }

        vec3 hsvToRgb(vec3 c) {
          vec4 K = vec4(1.0, 2.0/3.0, 1.0/3.0, 3.0);
          vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
          return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
        }

        void main() {
          vec4 color = texture2D(tDiffuse, vUv);
          
          // Vignette
          vec2 center = vUv - 0.5;
          float dist = length(center) * 1.4;
          float vignette = smoothstep(0.5, 1.0, dist) * vignetteAmount;
          color.rgb *= (1.0 - vignette);
          
          // Contrast
          color.rgb = (color.rgb - 0.5) * contrast + 0.5;
          
          // Saturation
          vec3 hsv = rgbToHsv(color.rgb);
          hsv.y *= saturation;
          color.rgb = hsvToRgb(hsv);
          
          // Film grain
          float grain = (rand(vUv * 1000.0 + time * 100.0) - 0.5) * grainAmount * 2.0;
          color.rgb += grain;
          
          // Subtle color grading - push shadows to teal, highlights to warm
          color.rgb = mix(color.rgb, color.rgb * vec3(1.02, 1.0, 0.98), smoothstep(0.0, 0.3, color.r) * 0.3);
          color.rgb = mix(color.rgb, color.rgb * vec3(0.98, 1.0, 1.02), smoothstep(0.7, 1.0, color.r) * 0.2);
          
          gl_FragColor = color;
        }
      `
    };

    this.vignettePass = new ShaderPass(vignetteShader);
    this.composer.addPass(this.vignettePass);
  }

  createLighting() {
    // Ambient - brighter base
    const ambient = new THREE.AmbientLight(0xffeedd, 1.0);
    this.scene.add(ambient);

    // Main directional (sun) - warm, strong
    const sun = new THREE.DirectionalLight(0xfff8e8, 3.0);
    sun.position.set(60, 100, 40);
    sun.castShadow = true;
    sun.shadow.mapSize.set(4096, 4096);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 250;
    sun.shadow.camera.left = -80;
    sun.shadow.camera.right = 80;
    sun.shadow.camera.top = 80;
    sun.shadow.camera.bottom = -80;
    sun.shadow.bias = -0.0003;
    sun.shadow.normalBias = 0.02;
    sun.shadow.radius = 3;
    this.scene.add(sun);
    this.sun = sun;

    // Fill light - cool, from opposite side
    const fill = new THREE.DirectionalLight(0x88aaff, 1.2);
    fill.position.set(-50, 40, -30);
    this.scene.add(fill);

    // Rim/back light - warm accent
    const rim = new THREE.DirectionalLight(0xffddaa, 0.8);
    rim.position.set(0, -30, -60);
    this.scene.add(rim);

    // Hemisphere for ground bounce
    const hemi = new THREE.HemisphereLight(0xffeedd, 0x444444, 0.6);
    this.scene.add(hemi);

    // Accent lights for visual interest
    this.addAccentLights();
  }

  addAccentLights() {
    // Red accent lights (signal color) on key structures
    const accentPositions = [
      { pos: new THREE.Vector3(-15, 4, -45), color: 0xFF4438, intensity: 1.5 },
      { pos: new THREE.Vector3(15, 4, -45), color: 0xFF4438, intensity: 1.5 },
      { pos: new THREE.Vector3(0, 8, -55), color: 0xFF4438, intensity: 2.0 },
    ];

    accentPositions.forEach(a => {
      const light = new THREE.PointLight(a.color, a.intensity, 15, 2);
      light.position.copy(a.pos);
      light.castShadow = false;
      this.scene.add(light);
      this.props.push(light);
    });

    // Subtle volumetric light shafts (fake with cones)
    this.addLightShafts();
  }

  addLightShafts() {
    // Light shaft meshes - semi-transparent cones from sun direction
    const shaftGeo = new THREE.ConeGeometry(8, 40, 8, 1, true);
    const shaftMat = new THREE.MeshBasicMaterial({
      color: 0xfff8e8,
      transparent: true,
      opacity: 0.02,
      depthWrite: false,
      side: THREE.BackSide
    });

    for (let i = 0; i < 3; i++) {
      const shaft = new THREE.Mesh(shaftGeo, shaftMat);
      shaft.position.set(
        (Math.random() - 0.5) * 60,
        20,
        (Math.random() - 0.5) * 60
      );
      shaft.rotation.x = Math.PI;
      shaft.scale.setScalar(0.5 + Math.random() * 0.5);
      this.scene.add(shaft);
      shaft.userData = { bob: true, baseY: shaft.position.y, rotSpeed: 0.1 + Math.random() * 0.1 };
      this.props.push(shaft);
    }
  }

  createGround() {
    // Main ground with detailed material
    const groundGeo = new THREE.PlaneGeometry(200, 200, 100, 100);
    
    // Add vertex displacement for subtle terrain variation
    const pos = groundGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      // Subtle noise-based height variation
      const noise = Math.sin(x * 0.1) * Math.cos(y * 0.1) * 0.15 +
                    Math.sin(x * 0.05 + 100) * Math.cos(y * 0.05 + 200) * 0.08;
      pos.setZ(i, noise);
    }
    groundGeo.computeVertexNormals();

    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x3d3d35,
      roughness: 0.9,
      metalness: 0.0,
      flatShading: false
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);
    this.colliders.push(ground);
    this.ground = ground;

    // Ground decals / detail meshes
    this.addGroundDetails();

    // Grid lines for visual reference
    const gridGeo = new THREE.BufferGeometry();
    const gridPositions = [];
    const gridSize = 100;
    const step = 5;
    for (let i = -gridSize; i <= gridSize; i += step) {
      gridPositions.push(-gridSize, 0.03, i, gridSize, 0.03, i);
      gridPositions.push(i, 0.03, -gridSize, i, 0.03, gridSize);
    }
    gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(gridPositions, 3));
    const gridMat = new THREE.LineBasicMaterial({ color: 0x2a2a24, transparent: true, opacity: 0.3 });
    const grid = new THREE.LineSegments(gridGeo, gridMat);
    this.scene.add(grid);
  }

  addGroundDetails() {
    // Scattered debris / detail patches
    const patchGeo = new THREE.PlaneGeometry(2, 2);
    const patchMat = new THREE.MeshStandardMaterial({
      color: 0x2a2a24,
      roughness: 0.95,
      metalness: 0.0,
      transparent: true,
      opacity: 0.6,
      side: THREE.DoubleSide
    });

    for (let i = 0; i < 40; i++) {
      const patch = new THREE.Mesh(patchGeo, patchMat);
      const angle = Math.random() * Math.PI * 2;
      const radius = 20 + Math.random() * 70;
      patch.position.set(
        Math.cos(angle) * radius,
        0.02,
        Math.sin(angle) * radius
      );
      patch.rotation.x = -Math.PI / 2;
      patch.rotation.z = Math.random() * Math.PI * 2;
      patch.scale.setScalar(0.5 + Math.random() * 1.5);
      this.scene.add(patch);
      this.props.push(patch);
    }
  }

  createMap() {
    // ===== REDESIGNED MAP LAYOUT =====
    // Three-lane design with clear sightlines and flanking routes

    // --- CENTER STRUCTURE (Main landmark) ---
    this.createStructure(0, 0, 24, 16, 24); // Large central building

    // --- MID COVERS (Symmetrical) ---
    // Left lane
    this.createCover(-35, -20, 4, 5, 4);
    this.createCover(-35, 10, 4, 5, 4);
    this.createCover(-25, -5, 6, 4, 6);
    
    // Right lane
    this.createCover(35, -20, 4, 5, 4);
    this.createCover(35, 10, 4, 5, 4);
    this.createCover(25, -5, 6, 4, 6);

    // Center lane covers
    this.createCover(-8, -35, 4, 4, 3);
    this.createCover(8, -35, 4, 4, 3);
    this.createCover(-8, 35, 4, 4, 3);
    this.createCover(8, 35, 4, 4, 3);

    // --- LONG WALLS (Lane definition) ---
    // Left wall
    this.createWall(-45, -60, 2, 5, 120);
    // Right wall
    this.createWall(43, -60, 2, 5, 120);
    // Top connector
    this.createWall(-45, 60, 90, 4, 2);
    // Bottom connector
    this.createWall(-45, -60, 90, 4, 2);

    // --- ELEVATED POSITIONS ---
    // Left platform
    this.createPlatform(-40, -40, 10, 2, 10, 6);
    // Right platform
    this.createPlatform(40, 40, 10, 2, 10, 6);
    // Center catwalk
    this.createPlatform(0, -10, 6, 2, 20, 4);

    // --- PROP DETAILS (Tactical clutter) ---
    this.addTacticalProps();

    // --- SPAWN POINTS (Balanced, away from center) ---
    this.spawnPoints = [
      new THREE.Vector3(-55, 2, -55),  // Bottom left
      new THREE.Vector3(55, 2, 55),    // Top right
      new THREE.Vector3(-55, 2, 55),   // Top left
      new THREE.Vector3(55, 2, -55),   // Bottom right
      new THREE.Vector3(0, 2, -70),    // Bottom mid
      new THREE.Vector3(0, 2, 70),     // Top mid
      new THREE.Vector3(-70, 2, 0),    // Left mid
      new THREE.Vector3(70, 2, 0)      // Right mid
    ];
  }

  createStructure(x, z, w, h, d) {
    // Main building - multi-part for visual complexity
    const bodyGeo = new THREE.BoxGeometry(w, h * 0.7, d);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x3a3a34,
      roughness: 0.7,
      metalness: 0.1
    });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.set(x, h * 0.35, z);
    body.castShadow = true;
    body.receiveShadow = true;
    this.scene.add(body);
    this.colliders.push(body);
    this.props.push(body);

    // Upper section (smaller footprint)
    const upperGeo = new THREE.BoxGeometry(w * 0.6, h * 0.3, d * 0.6);
    const upper = new THREE.Mesh(upperGeo, bodyMat);
    upper.position.set(x, h * 0.85, z);
    upper.castShadow = true;
    upper.receiveShadow = true;
    this.scene.add(upper);
    this.colliders.push(upper);
    this.props.push(upper);

    // Accent trims
    this.addStructureDetails(x, z, w, h, d);

    // Interior hint lights
    this.addInteriorLights(x, z, w, h, d);
  }

  addStructureDetails(x, z, w, h, d) {
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x2a2a26,
      roughness: 0.6,
      metalness: 0.3
    });

    // Horizontal bands
    for (let i = 1; i < 4; i++) {
      const y = h * 0.2 * i;
      const bandGeo = new THREE.BoxGeometry(w + 0.2, 0.15, d + 0.2);
      const band = new THREE.Mesh(bandGeo, trimMat);
      band.position.set(x, y, z);
      band.castShadow = true;
      this.scene.add(band);
      this.props.push(band);
    }

    // Corner pillars
    const pillarGeo = new THREE.CylinderGeometry(0.4, 0.4, h, 8);
    const corners = [
      [x - w/2, h/2, z - d/2],
      [x + w/2, h/2, z - d/2],
      [x - w/2, h/2, z + d/2],
      [x + w/2, h/2, z + d/2]
    ];
    corners.forEach(pos => {
      const pillar = new THREE.Mesh(pillarGeo, trimMat);
      pillar.position.set(pos[0], pos[1], pos[2]);
      pillar.castShadow = true;
      this.scene.add(pillar);
      this.colliders.push(pillar);
      this.props.push(pillar);
    });
  }

  addInteriorLights(x, z, w, h, d) {
    // Faint interior glow from windows
    const windowGeo = new THREE.PlaneGeometry(2, 1.5);
    const windowMat = new THREE.MeshBasicMaterial({
      color: 0xffddaa,
      transparent: true,
      opacity: 0.3,
      side: THREE.DoubleSide,
      depthWrite: false
    });

    const windowPositions = [
      { pos: [x - w/2 - 0.05, h * 0.3, z], rot: Math.PI/2 },
      { pos: [x + w/2 + 0.05, h * 0.3, z], rot: -Math.PI/2 },
      { pos: [x, h * 0.3, z - d/2 - 0.05], rot: 0 },
      { pos: [x, h * 0.3, z + d/2 + 0.05], rot: Math.PI },
      { pos: [x - w/2 - 0.05, h * 0.7, z], rot: Math.PI/2 },
      { pos: [x + w/2 + 0.05, h * 0.7, z], rot: -Math.PI/2 },
    ];

    windowPositions.forEach(wp => {
      const win = new THREE.Mesh(windowGeo, windowMat);
      win.position.set(wp.pos[0], wp.pos[1], wp.pos[2]);
      win.rotation.y = wp.rot;
      this.scene.add(win);
      this.props.push(win);
    });

    // Point lights inside for subtle glow
    const interiorLight = new THREE.PointLight(0xffddaa, 0.5, 15, 2);
    interiorLight.position.set(x, h * 0.5, z);
    this.scene.add(interiorLight);
    this.props.push(interiorLight);
  }

  createCover(x, z, w, h, d) {
    // Tactical cover with beveled edges
    const geo = new THREE.BoxGeometry(w, h, d);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x4a4a42,
      roughness: 0.8,
      metalness: 0.05
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, h / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.colliders.push(mesh);
    this.props.push(mesh);

    // Add subtle detail strips
    this.addCoverDetails(mesh, x, z, w, h, d);
  }

  addCoverDetails(mesh, x, z, w, h, d) {
    const stripMat = new THREE.MeshStandardMaterial({
      color: 0x2a2a26,
      roughness: 0.5,
      metalness: 0.4
    });

    // Top strip
    const topGeo = new THREE.BoxGeometry(w + 0.1, 0.1, d + 0.1);
    const top = new THREE.Mesh(topGeo, stripMat);
    top.position.set(x, h/2 + 0.05, z);
    top.castShadow = true;
    this.scene.add(top);
    this.props.push(top);

    // Side strips (vertical)
    const sideGeo = new THREE.BoxGeometry(0.1, h - 0.2, 0.1);
    [[x - w/2, z], [x + w/2, z], [x, z - d/2], [x, z + d/2]].forEach(([sx, sz]) => {
      const strip = new THREE.Mesh(sideGeo, stripMat);
      strip.position.set(sx, h/2, sz);
      strip.castShadow = true;
      this.scene.add(strip);
      this.props.push(strip);
    });
  }

  createWall(x, z, w, h, d) {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x353530,
      roughness: 0.85,
      metalness: 0.05
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x + w/2, h/2, z + d/2);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.colliders.push(mesh);
    this.props.push(mesh);

    // Wall details - panels
    this.addWallPanels(mesh, x, z, w, h, d);
  }

  addWallPanels(mesh, x, z, w, h, d) {
    const panelMat = new THREE.MeshStandardMaterial({
      color: 0x252522,
      roughness: 0.7,
      metalness: 0.2
    });

    const isHorizontal = w > d;
    const count = isHorizontal ? Math.floor(w / 8) : Math.floor(d / 8);
    const len = isHorizontal ? w : d;

    for (let i = 0; i < count; i++) {
      const pos = -len/2 + (i + 1) * (len / (count + 1));
      const panelGeo = isHorizontal ? new THREE.BoxGeometry(4, h * 0.8, 0.15) : new THREE.BoxGeometry(0.15, h * 0.8, 4);
      const panel = new THREE.Mesh(panelGeo, panelMat);
      
      if (isHorizontal) {
        panel.position.set(x + w/2 + pos, h/2, z + d/2 + 0.6);
      } else {
        panel.position.set(x + w/2 + 0.6, h/2, z + d/2 + pos);
      }
      panel.castShadow = true;
      this.scene.add(panel);
      this.props.push(panel);
    }
  }

  createPlatform(x, z, w, h, d, height) {
    // Platform base
    const geo = new THREE.BoxGeometry(w, h, d);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x2e2e2a,
      roughness: 0.75,
      metalness: 0.15
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, height + h/2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.colliders.push(mesh);
    this.props.push(mesh);

    // Railings
    this.addRailings(x, z, w, d, height + h);

    // Ramp
    const rampGeo = new THREE.BoxGeometry(w, 0.3, 8);
    const ramp = new THREE.Mesh(rampGeo, mat);
    ramp.position.set(x, height/2, z + d/2 + 4);
    ramp.rotation.x = -Math.atan(height / 8);
    ramp.castShadow = true;
    ramp.receiveShadow = true;
    this.scene.add(ramp);
    this.colliders.push(ramp);
    this.props.push(ramp);
  }

  addRailings(x, z, w, d, height) {
    const railMat = new THREE.MeshStandardMaterial({
      color: 0x2a2a26,
      roughness: 0.5,
      metalness: 0.6
    });
    const railGeo = new THREE.CylinderGeometry(0.08, 0.08, 1.2, 6);

    // Posts at corners and midpoints
    const posts = [
      [x - w/2, z - d/2], [x + w/2, z - d/2],
      [x - w/2, z + d/2], [x + w/2, z + d/2],
      [x, z - d/2], [x, z + d/2]
    ];

    posts.forEach(([px, pz]) => {
      const post = new THREE.Mesh(railGeo, railMat);
      post.position.set(px, height + 0.6, pz);
      post.castShadow = true;
      this.scene.add(post);
      this.colliders.push(post);
      this.props.push(post);
    });

    // Top rails
    const railHGeo = new THREE.BoxGeometry(w, 0.08, 0.08);
    const railVGeo = new THREE.BoxGeometry(0.08, 0.08, d);
    
    [[x, height + 1.2, z - d/2], [x, height + 1.2, z + d/2]].forEach(pos => {
      const rail = new THREE.Mesh(railHGeo, railMat);
      rail.position.set(pos[0], pos[1], pos[2]);
      this.scene.add(rail);
      this.props.push(rail);
    });
    [[x - w/2, height + 1.2, z], [x + w/2, height + 1.2, z]].forEach(pos => {
      const rail = new THREE.Mesh(railVGeo, railMat);
      rail.position.set(pos[0], pos[1], pos[2]);
      this.scene.add(rail);
      this.props.push(rail);
    });
  }

  addTacticalProps() {
    // Barrels
    this.addBarrels();
    // Crates
    this.addCrates();
    // Sandbags
    this.addSandbags();
    // Debris piles
    this.addDebris();
  }

  addBarrels() {
    const barrelGeo = new THREE.CylinderGeometry(0.4, 0.4, 1.2, 12);
    const barrelMat = new THREE.MeshStandardMaterial({
      color: 0x3d3d35,
      roughness: 0.6,
      metalness: 0.4
    });

    const positions = [
      [-20, -30], [20, -30], [-20, 30], [20, 30],
      [-10, -45], [10, -45], [-10, 45], [10, 45]
    ];

    positions.forEach(([x, z]) => {
      const barrel = new THREE.Mesh(barrelGeo, barrelMat);
      barrel.position.set(x, 0.6, z);
      barrel.castShadow = true;
      barrel.receiveShadow = true;
      this.scene.add(barrel);
      this.colliders.push(barrel);
      this.props.push(barrel);
    });
  }

  addCrates() {
    const crateGeo = new THREE.BoxGeometry(1.2, 1.2, 1.2, 2, 2, 2);
    const crateMat = new THREE.MeshStandardMaterial({
      color: 0x4a4238,
      roughness: 0.85,
      metalness: 0.05
    });

    const positions = [
      [-30, -10], [30, -10], [-30, 10], [30, 10],
      [-40, -40], [40, -40], [-40, 40], [40, 40]
    ];

    positions.forEach(([x, z]) => {
      const crate = new THREE.Mesh(crateGeo, crateMat);
      crate.position.set(x, 0.6, z);
      crate.rotation.y = Math.random() * Math.PI / 4;
      crate.castShadow = true;
      crate.receiveShadow = true;
      this.scene.add(crate);
      this.colliders.push(crate);
      this.props.push(crate);
    });
  }

  addSandbags() {
    const bagGeo = new THREE.BoxGeometry(0.8, 0.4, 0.3);
    const bagMat = new THREE.MeshStandardMaterial({
      color: 0x5a5548,
      roughness: 0.95,
      metalness: 0.0
    });

    // Sandbag walls at key positions
    const walls = [
      { x: -20, z: -40, count: 5, rot: 0 },
      { x: 20, z: -40, count: 5, rot: 0 },
      { x: -20, z: 40, count: 5, rot: 0 },
      { x: 20, z: 40, count: 5, rot: 0 },
      { x: -40, z: -10, count: 4, rot: Math.PI/2 },
      { x: 40, z: -10, count: 4, rot: Math.PI/2 },
      { x: -40, z: 10, count: 4, rot: Math.PI/2 },
      { x: 40, z: 10, count: 4, rot: Math.PI/2 },
    ];

    walls.forEach(wall => {
      for (let i = 0; i < wall.count; i++) {
        // Bottom layer
        const bag1 = new THREE.Mesh(bagGeo, bagMat);
        bag1.position.set(
          wall.x + (i - wall.count/2 + 0.5) * 0.85 * Math.cos(wall.rot),
          0.2,
          wall.z + (i - wall.count/2 + 0.5) * 0.85 * Math.sin(wall.rot)
        );
        bag1.rotation.y = wall.rot;
        bag1.castShadow = true;
        bag1.receiveShadow = true;
        this.scene.add(bag1);
        this.colliders.push(bag1);
        this.props.push(bag1);

        // Top layer (staggered)
        const bag2 = new THREE.Mesh(bagGeo, bagMat);
        bag2.position.set(
          wall.x + (i - wall.count/2) * 0.85 * Math.cos(wall.rot),
          0.6,
          wall.z + (i - wall.count/2) * 0.85 * Math.sin(wall.rot)
        );
        bag2.rotation.y = wall.rot;
        bag2.castShadow = true;
        bag2.receiveShadow = true;
        this.scene.add(bag2);
        this.colliders.push(bag2);
        this.props.push(bag2);
      }
    });
  }

  addDebris() {
    // Small debris pieces
    const debrisGeo = new THREE.BoxGeometry(0.5, 0.3, 0.5);
    const debrisMat = new THREE.MeshStandardMaterial({
      color: 0x3a3a34,
      roughness: 0.9,
      metalness: 0.05
    });

    for (let i = 0; i < 30; i++) {
      const debris = new THREE.Mesh(debrisGeo, debrisMat);
      const angle = Math.random() * Math.PI * 2;
      const radius = 10 + Math.random() * 60;
      debris.position.set(
        Math.cos(angle) * radius,
        0.15,
        Math.sin(angle) * radius
      );
      debris.rotation.set(
        Math.random() * 0.5,
        Math.random() * Math.PI * 2,
        Math.random() * 0.5
      );
      debris.scale.setScalar(0.3 + Math.random() * 0.7);
      this.scene.add(debris);
      this.props.push(debris);
    }
  }

  generateMinimap() {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#0d0d0c';
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = '#1a1a18';
    ctx.lineWidth = 1;
    ctx.fillStyle = '#1f1f1c';

    const scale = size / 200;
    const offset = size / 2;

    this.colliders.forEach(obj => {
      if (!obj.geometry || !obj.geometry.parameters) return;
      const { width, depth } = obj.geometry.parameters;
      const x = (obj.position.x - width/2) * scale + offset;
      const z = (obj.position.z - depth/2) * scale + offset;
      const w = width * scale;
      const h = depth * scale;
      ctx.fillRect(x, z, w, h);
      ctx.strokeRect(x, z, w, h);
    });

    // Spawn points
    ctx.fillStyle = '#FF4438';
    this.spawnPoints.forEach(sp => {
      const sx = sp.x * scale + offset;
      const sz = -sp.z * scale + offset;
      ctx.beginPath();
      ctx.arc(sx, sz, 3, 0, Math.PI * 2);
      ctx.fill();
    });

    this.minimapTexture = new THREE.CanvasTexture(canvas);
    this.minimapTexture.needsUpdate = true;
  }

  getRandomSpawn() {
    return this.spawnPoints[Math.floor(Math.random() * this.spawnPoints.length)].clone();
  }

  update(dt, elapsed) {
    // Update post-processing uniforms
    if (this.vignettePass) {
      this.vignettePass.uniforms.time.value = elapsed;
    }

    // Animate props
    this.props.forEach((prop, i) => {
      if (prop.userData?.bob) {
        prop.position.y = prop.userData.baseY + Math.sin(elapsed * (prop.userData.rotSpeed || 2) + i) * 0.05;
        if (prop.userData.rotSpeed) {
          prop.rotation.y += prop.userData.rotSpeed * dt;
        }
      }
    });

    // Subtle sun movement
    if (this.sun) {
      this.sun.position.x = 60 + Math.sin(elapsed * 0.02) * 10;
      this.sun.position.z = 40 + Math.cos(elapsed * 0.02) * 10;
    }
  }

  render() {
    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  onResize() {
    if (this.composer) {
      this.composer.setSize(window.innerWidth, window.innerHeight);
      this.bloomPass.resolution.set(window.innerWidth, window.innerHeight);
    }
  }

  raycast(origin, direction, maxDistance = 100) {
    const raycaster = new THREE.Raycaster(origin, direction, 0, maxDistance);
    return raycaster.intersectObjects(this.colliders, true);
  }
}