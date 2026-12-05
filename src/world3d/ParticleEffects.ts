import * as THREE from 'three';

interface ParticleItem {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  gravity: number;
  spinSpeed: number;
  age: number;
  maxAge: number;
  orbitCenter?: THREE.Vector3;
  orbitRadius?: number;
  orbitAngle?: number;
}

/**
 * Gerenciador leve de partículas 3D procedurais (brilhos de coleta, estrelinhas tontas,
 * splash na água e confetes de vitória).
 */
export class ParticleEffects {
  private readonly root: THREE.Group;
  private particles: ParticleItem[] = [];
  private readonly collectGeo = new THREE.OctahedronGeometry(0.065, 0);
  private readonly bumpStarGeo = new THREE.OctahedronGeometry(0.06, 0);
  private readonly splashGeo = new THREE.SphereGeometry(0.055, 6, 6);
  private readonly confettiGeo = new THREE.BoxGeometry(0.08, 0.08, 0.02);
  private readonly meowWaveGeo = new THREE.TorusGeometry(0.14, 0.024, 8, 20);

  constructor(parent: THREE.Object3D) {
    this.root = new THREE.Group();
    parent.add(this.root);
  }

  public getActiveCount(): number {
    return this.particles.length;
  }

  public spawnCollectBurst(position: THREE.Vector3): void {
    const colors = ['#ffd43b', '#ff922b', '#fff3bf'];

    for (let i = 0; i < 10; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(this.collectGeo, mat);
      mesh.position.copy(position).add(new THREE.Vector3(0, 0.35, 0));

      const angle = (i / 10) * Math.PI * 2;
      const speed = 0.8 + (i % 3) * 0.35;
      this.root.add(mesh);
      this.particles.push({
        mesh,
        velocity: new THREE.Vector3(
          Math.cos(angle) * speed,
          1.4 + (i % 2) * 0.45,
          Math.sin(angle) * speed,
        ),
        gravity: 3.6,
        spinSpeed: 6,
        age: 0,
        maxAge: 0.65,
      });
    }
  }

  public spawnBumpStars(position: THREE.Vector3): void {
    const center = position.clone().add(new THREE.Vector3(0, 0.78, 0));

    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#ffd43b',
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(this.bumpStarGeo, mat);
      const angle = (i / 4) * Math.PI * 2;
      mesh.position.set(
        center.x + Math.cos(angle) * 0.28,
        center.y,
        center.z + Math.sin(angle) * 0.28,
      );
      this.root.add(mesh);
      this.particles.push({
        mesh,
        velocity: new THREE.Vector3(0, 0.12, 0),
        gravity: 0,
        spinSpeed: 5,
        age: 0,
        maxAge: 0.85,
        orbitCenter: center.clone(),
        orbitRadius: 0.28,
        orbitAngle: angle,
      });
    }
  }

  public spawnWaterSplash(position: THREE.Vector3): void {
    const colors = ['#74c0fc', '#a5d8ff', '#ffffff'];

    for (let i = 0; i < 12; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        transparent: true,
        opacity: 0.95,
      });
      const mesh = new THREE.Mesh(this.splashGeo, mat);
      mesh.position.copy(position).add(new THREE.Vector3(0, 0.08, 0));
      const angle = (i / 12) * Math.PI * 2;
      const speed = 0.7 + (i % 3) * 0.3;

      this.root.add(mesh);
      this.particles.push({
        mesh,
        velocity: new THREE.Vector3(
          Math.cos(angle) * speed,
          1.8 + (i % 2) * 0.5,
          Math.sin(angle) * speed,
        ),
        gravity: 4.8,
        spinSpeed: 2,
        age: 0,
        maxAge: 0.7,
      });
    }
  }

  public spawnVictoryConfetti(position: THREE.Vector3): void {
    const colors = ['#f28c38', '#4fb477', '#4da6e8', '#f5b700', '#ff6b9d'];

    for (let i = 0; i < 24; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(this.confettiGeo, mat);
      mesh.position.copy(position).add(new THREE.Vector3(0, 0.55, 0));
      const angle = (i / 24) * Math.PI * 2 + (i % 3) * 0.2;
      const speed = 0.65 + (i % 4) * 0.35;

      this.root.add(mesh);
      this.particles.push({
        mesh,
        velocity: new THREE.Vector3(
          Math.cos(angle) * speed,
          2.2 + (i % 3) * 0.6,
          Math.sin(angle) * speed,
        ),
        gravity: 3.2,
        spinSpeed: 8,
        age: 0,
        maxAge: 1.35,
      });
    }
  }

  public spawnMeowWave(position: THREE.Vector3): void {
    const colors = ['#b197fc', '#ffd43b', '#9775fa'];

    for (let i = 0; i < 6; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        transparent: true,
        opacity: 0.95,
      });
      const mesh = new THREE.Mesh(this.meowWaveGeo, mat);
      mesh.rotation.x = Math.PI / 2;
      mesh.position.copy(position).add(new THREE.Vector3(0, 0.48, 0));

      const angle = (i / 6) * Math.PI * 2;
      const speed = 1.05;
      this.root.add(mesh);
      this.particles.push({
        mesh,
        velocity: new THREE.Vector3(Math.cos(angle) * speed, 0.35, Math.sin(angle) * speed),
        gravity: 0,
        spinSpeed: 2.5,
        age: 0,
        maxAge: 0.55,
      });
    }
  }

  public update(dt: number): void {
    if (this.particles.length === 0) return;

    const remaining: ParticleItem[] = [];
    for (const item of this.particles) {
      item.age += dt;
      if (item.age >= item.maxAge) {
        this.disposeParticle(item);
        continue;
      }

      const progress = item.age / item.maxAge;
      if (item.orbitCenter && item.orbitRadius !== undefined && item.orbitAngle !== undefined) {
        item.orbitAngle += dt * 6;
        item.orbitCenter.y += item.velocity.y * dt;
        item.mesh.position.set(
          item.orbitCenter.x + Math.cos(item.orbitAngle) * item.orbitRadius,
          item.orbitCenter.y,
          item.orbitCenter.z + Math.sin(item.orbitAngle) * item.orbitRadius,
        );
      } else {
        item.velocity.y -= item.gravity * dt;
        item.mesh.position.addScaledVector(item.velocity, dt);
      }

      item.mesh.rotation.x += item.spinSpeed * dt;
      item.mesh.rotation.y += item.spinSpeed * dt;

      const mat = item.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, 1 - progress);
      remaining.push(item);
    }

    this.particles = remaining;
  }

  public clear(): void {
    for (const item of this.particles) {
      this.disposeParticle(item);
    }
    this.particles = [];
  }

  public dispose(): void {
    this.clear();
    this.collectGeo.dispose();
    this.bumpStarGeo.dispose();
    this.splashGeo.dispose();
    this.confettiGeo.dispose();
    this.meowWaveGeo.dispose();
  }

  private disposeParticle(item: ParticleItem): void {
    this.root.remove(item.mesh);
    const mat = item.mesh.material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => m.dispose());
    } else {
      mat.dispose();
    }
  }
}
