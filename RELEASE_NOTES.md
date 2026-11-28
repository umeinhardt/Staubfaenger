## 3D Dust Particle Aggregation Simulation

### What's new in v1.2.0

**Physics fixes** (the simulation was wrong in several places):
- Merging particles and conglomerates now conserves momentum and angular momentum
  (it used the wrong geometry and outdated velocities).
- Rotation uses the full moment of inertia tensor; the artificial spin damping and the
  5 rad/s speed limit were removed.
- Conglomerates collide in 3D (their z coordinate was ignored).
- Spawned particles always move into the simulation volume.
- Barnes-Hut no longer lets a particle attract itself and no longer loses particles in
  deep trees.
- Every gravity code path (CPU, Barnes-Hut, workers, GPU) uses the same law.

**Performance:**
- All particles, including those in conglomerates, are drawn with a single instanced
  mesh: a late simulation state with 60 conglomerates of 50 particles went from 7.7 ms
  to 2.2 ms per frame.
- Gravity and collision detection work on flat arrays: gravity for 1000 particles is
  about 5x faster, collision detection more than 10x.
- Measured on an Apple M4 in Chrome (frame rate limit off, median frame time):
  1000 free particles 10.5 ms -> 1.8 ms, 2000 free particles 25.4 ms -> 8.7 ms.
  Times on other machines differ.
- Web Workers are no longer started without SharedArrayBuffer (every worker then did the
  whole job); gravity workers are off by default.

### 📦 Downloads
**Windows:**
- `DustParticleAggregation-Windows-Setup.exe` - Installer (recommended)
- `DustParticleAggregation-Windows-Portable.zip` - No installation required

### 🌐 Try it online
No download needed: https://umeinhardt.github.io/Staubfaenger/

### 📝 Installation
1. Download the Setup.exe file
2. Run it and follow the installer
3. Launch from Start Menu or Desktop

Or use the Portable ZIP (no installation required).
