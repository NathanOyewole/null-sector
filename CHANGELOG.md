# NULL SECTOR — Changelog

## v0.2.0 — "TACTICAL RECOVERY" (2026-12-07)

### 🎯 Phase 1: Recovery — CRITICAL FIXES

**Black Screen Fixed**
- Fog distance increased: 30m→80m near, 120m→200m far
- Background/fog color: `0x050505` → `0x1a1a18` (was pure black)
- ACESFilmic exposure: 1.1 → 2.0
- World lighting: Ambient 1.2, Sun 2.5, Hemisphere + Rim lights added
- Materials brightened: ground 0.18→0.22, buildings 0.12→0.18

**Player Spawn Fixed**
- Player now spawns at valid world spawn points (not inside central building)
- Camera starts at spawn point with zero velocity

**Loading Screen Fixed**
- Added `.hidden { display: none !important; }` CSS rule
- Loading overlay now properly dismisses after init sequence
- Menu appears correctly after loading

**Deployment Paths Fixed**
- Vite base: `/null-sector/` for GitHub Pages
- Production console logs enabled (`drop_console: false`)
- Top-level error handlers in index.html
- Asset hashing verified on deploy

---

### 🔊 Audio System (NEW)

**AudioManager** — Centralized procedural audio (no external assets needed)
- Weapon sounds: rifle, SMG, sniper, shotgun fire + reload
- Movement: footsteps, jump, land
- Combat: hitmarker, headshot, damage taken, death
- UI: click, weapon switch
- Ambient: subtle environmental hum
- Spatial audio support (HRTF panning, distance attenuation)
- Volume controls: master, SFX, music (persisted in settings)
- Respects browser autoplay policy (initializes on first user interaction)

---

### 🤖 Enemy AI System (NEW)

**EnemyManager + Enemy** — Lightweight tactical AI
- States: idle → patrol → chase → attack → dead
- Patrol routes around spawn points
- Detection: range (50m), FOV (60°), line-of-sight raycasts
- Combat: fires at player with spread, tracer effects, muzzle flash
- Damage: takes damage, headshot multiplier (2.5x), flash feedback
- Death: ragdoll fall, cleanup after 5s
- Respawn system: maintains 6-8 alive enemies, respawns away from player (>30m)

---

### ⚙️ Functional Settings Menu (NEW)

Real controls that actually affect gameplay:
- **Mouse Sensitivity** (0.5x–3x multiplier)
- **Field of View** (60°–110°)
- **Master Volume** (0–1)
- **SFX Volume** (0–1)
- **Show FPS** toggle
- **Show Crosshair** toggle

---

### 🎮 Gameplay Improvements

**Respawn System**
- 2-second respawn delay with death feedback
- Respawns at random valid spawn point
- Health/armor reset, velocity cleared

**Damage Feedback**
- Damage numbers project from 3D hit position to screen
- Headshots: red color, larger text, distinct sound
- Screen shake on hit (0.5–1.0 intensity)
- Hitmarker X with pop animation

**Weapon Audio**
- Each weapon has distinct fire/reload sounds
- Weapon switch sound

**Footsteps**
- Procedural footsteps when moving on ground
- Volume scales with speed

**Enemy Audio**
- Enemy fire has tracers + muzzle flash
- Player takes damage sound when hit by enemies

---

### 🛠 Technical

- Modular architecture: AudioManager, EnemyManager, GameState, UIManager, WeaponSystem, World, Player
- ES modules with Vite
- Three.js r160+ with ACESFilmic tone mapping
- PCFSoft shadows
- Delta-time based updates (frame-rate independent)
- No external audio dependencies (all procedural)
- Source maps generated for debugging

---

### 📦 Build & Deploy

- Build: `npm run build` → outputs to `docs/` (GitHub Pages)
- Deploy: push to `master` branch
- Live: https://nathanoyewole.github.io/null-sector/

---

## v0.1.0 — Initial broken state (pre-recovery)

- Black screen on load
- Player spawn inside building
- No audio
- No enemies
- Settings placeholder
- No respawn
- Loading screen stuck
- Deployment asset path issues

---

## Upcoming (v0.3+)

- [ ] Phase 2: Core gameplay — movement polish, collision, pointer lock
- [ ] Phase 3: Visual overhaul — materials, map layout, weapon presentation
- [ ] Phase 4: Audio polish — more sound variety, spatial improvements
- [ ] Phase 5: Interface — HUD refinement, match results, minimap
- [ ] Phase 6: Multiplayer — WebRTC, matchmaking
- [ ] Bots: improved AI (flanking, cover, grenades)