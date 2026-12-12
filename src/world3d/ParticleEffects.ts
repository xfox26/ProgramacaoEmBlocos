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
  scaleStart?: number;
  scaleEnd?: number;
  maxOpacity?: number;
  drag?: number;
  flutterAmp?: number;
  flutterFreq?: number;
  flutterPhase?: number;
}

function buildTintPalette(baseHex: string, lightHex = '#ffffff'): [string, string, string] {
  const base = new THREE.Color(baseHex);
  const bright = base.clone().lerp(new THREE.Color(lightHex), 0.35);
  const soft = base.clone().lerp(new THREE.Color(lightHex), 0.72);
  return [`#${base.getHexString()}`, `#${bright.getHexString()}`, `#${soft.getHexString()}`];
}

/**
 * Gerenciador leve de partículas 3D procedurais (brilhos de coleta, estrelinhas tontas,
 * splash na água com anéis de onda, susto do cão, ondas sonoras do miado, poeira tátil
 * colorida por bioma e confetes com flutter de papel).
 */
export class ParticleEffects {
  private readonly root: THREE.Group;
  private particles: ParticleItem[] = [];
  private readonly collectGeo = new THREE.OctahedronGeometry(0.065, 0);
  private readonly bumpStarGeo = new THREE.OctahedronGeometry(0.06, 0);
  private readonly splashGeo = new THREE.SphereGeometry(0.055, 6, 6);
  private readonly waterRippleGeo = new THREE.RingGeometry(0.14, 0.21, 24);
  private readonly startleRayGeo = new THREE.BoxGeometry(0.032, 0.22, 0.032);
  private readonly confettiGeo = new THREE.BoxGeometry(0.08, 0.08, 0.02);
  private readonly meowWaveGeo = new THREE.TorusGeometry(0.28, 0.024, 8, 28);
  private readonly dustGeo = new THREE.SphereGeometry(0.065, 6, 6);
  private readonly fireworkStarGeo = new THREE.OctahedronGeometry(0.075, 0);
  private readonly fireworkSparkGeo = new THREE.BoxGeometry(0.028, 0.16, 0.028);

  constructor(parent: THREE.Object3D) {
    this.root = new THREE.Group();
    parent.add(this.root);
  }

  public getActiveCount(): number {
    return this.particles.length;
  }

  public spawnCollectBurst(position: THREE.Vector3, colorHex?: string): void {
    const colors = colorHex
      ? buildTintPalette(colorHex, '#fff8dc')
      : ['#ffd43b', '#ff922b', '#fff3bf'];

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

  /**
   * VFX dedicado de susto (raios amarelos e brancos irradiando em estrela ao redor do gatinho
   * quando é avistado pelo cão de guarda).
   */
  public spawnStartleBurst(position: THREE.Vector3): void {
    const colors = ['#ffe066', '#ffffff', '#ffd43b'];
    const rayCount = 8;
    const up = new THREE.Vector3(0, 1, 0);

    for (let i = 0; i < rayCount; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        transparent: true,
        opacity: 0.98,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.startleRayGeo, mat);

      const angle = (i / rayCount) * Math.PI * 2;
      const elevation = i % 2 === 0 ? 0.55 : 0.22;
      const dir = new THREE.Vector3(
        Math.cos(angle),
        elevation,
        Math.sin(angle),
      ).normalize();

      mesh.position
        .copy(position)
        .add(new THREE.Vector3(0, 0.52, 0))
        .addScaledVector(dir, 0.24);
      mesh.quaternion.setFromUnitVectors(up, dir);
      mesh.scale.setScalar(0.65);

      const speed = 1.65 + (i % 2) * 0.35;
      this.root.add(mesh);
      this.particles.push({
        mesh,
        velocity: dir.clone().multiplyScalar(speed),
        gravity: 0,
        spinSpeed: 0,
        age: 0,
        maxAge: 0.45,
        scaleStart: 0.65,
        scaleEnd: 1.35,
        maxOpacity: 0.98,
        drag: 3.2,
      });
    }
  }

  /**
   * Splash na água: 2 anéis de onda concêntricos (`RingGeometry`) expandindo na superfície
   * + gotículas em arco.
   */
  public spawnWaterSplash(position: THREE.Vector3): void {
    const colors = ['#74c0fc', '#a5d8ff', '#ffffff'];

    // 2 anéis concêntricos de onda na superfície da água
    const rippleColors = ['#ffffff', '#a5d8ff'];
    for (let r = 0; r < 2; r++) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: rippleColors[r % rippleColors.length],
        transparent: true,
        opacity: 0.85 - r * 0.12,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ringMesh = new THREE.Mesh(this.waterRippleGeo, ringMat);
      ringMesh.rotation.x = -Math.PI / 2;
      const startScale = 0.45 + r * 0.25;
      ringMesh.scale.setScalar(startScale);
      ringMesh.position.copy(position).add(new THREE.Vector3(0, 0.035 + r * 0.008, 0));

      this.root.add(ringMesh);
      this.particles.push({
        mesh: ringMesh,
        velocity: new THREE.Vector3(0, 0, 0),
        gravity: 0,
        spinSpeed: 0,
        age: 0,
        maxAge: 0.58 + r * 0.16,
        scaleStart: startScale,
        scaleEnd: 2.8 + r * 0.8,
        maxOpacity: 0.85 - r * 0.12,
      });
    }

    // Gotículas em arco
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
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(this.confettiGeo, mat);
      mesh.position.copy(position).add(new THREE.Vector3(0, 0.55, 0));
      const angle = (i / 24) * Math.PI * 2 + (i % 3) * 0.2;
      const speed = 0.85 + (i % 4) * 0.35;

      this.root.add(mesh);
      this.particles.push({
        mesh,
        velocity: new THREE.Vector3(
          Math.cos(angle) * speed,
          2.35 + (i % 3) * 0.55,
          Math.sin(angle) * speed,
        ),
        gravity: 2.6,
        spinSpeed: 7.5,
        age: 0,
        maxAge: 1.55,
        drag: 1.65,
        flutterAmp: 0.75 + (i % 3) * 0.2,
        flutterFreq: 6.5 + (i % 4) * 1.4,
        flutterPhase: i * 0.85,
      });
    }
  }

  /**
   * 2ª onda celebratória de fogos de artifício: explosão esférica radial de estrelas
   * e faíscas coloridas com brilho aditivo a partir de `origin`.
   */
  public spawnFireworkBurst(origin: THREE.Vector3): void {
    const colors = ['#ffd43b', '#ff6b9d', '#4dabf7', '#69db7c', '#ffa94d', '#da77f2', '#fff3bf'];
    const up = new THREE.Vector3(0, 1, 0);
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));

    // 10 estrelinhas radiais em distribuição esférica 3D
    const starCount = 10;
    for (let i = 0; i < starCount; i++) {
      const yNorm = 1 - ((i + 0.5) / starCount) * 1.45; // ligeiramente inclinado para cima
      const radiusAtY = Math.sqrt(Math.max(0.05, 1 - yNorm * yNorm));
      const theta = goldenAngle * i;
      const dir = new THREE.Vector3(
        Math.cos(theta) * radiusAtY,
        yNorm,
        Math.sin(theta) * radiusAtY,
      ).normalize();

      const mat = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.fireworkStarGeo, mat);
      mesh.position.copy(origin);
      mesh.scale.setScalar(1.05);

      const speed = 2.1 + (i % 3) * 0.45;
      this.root.add(mesh);
      this.particles.push({
        mesh,
        velocity: dir.multiplyScalar(speed),
        gravity: 1.85,
        spinSpeed: 7.5,
        age: 0,
        maxAge: 0.95 + (i % 3) * 0.1,
        scaleStart: 1.05,
        scaleEnd: 0.25,
        maxOpacity: 1,
        drag: 2.1,
      });
    }

    // 8 faíscas radiais alongadas apontando para fora do núcleo da explosão
    const sparkCount = 8;
    for (let i = 0; i < sparkCount; i++) {
      const angle = (i / sparkCount) * Math.PI * 2 + 0.35;
      const elev = i % 2 === 0 ? 0.42 : -0.12;
      const dir = new THREE.Vector3(Math.cos(angle), elev, Math.sin(angle)).normalize();

      const mat = new THREE.MeshBasicMaterial({
        color: colors[(i + 2) % colors.length],
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.fireworkSparkGeo, mat);
      mesh.position.copy(origin).addScaledVector(dir, 0.12);
      mesh.quaternion.setFromUnitVectors(up, dir);
      mesh.scale.setScalar(0.75);

      const speed = 2.75 + (i % 2) * 0.5;
      this.root.add(mesh);
      this.particles.push({
        mesh,
        velocity: dir.multiplyScalar(speed),
        gravity: 1.2,
        spinSpeed: 0,
        age: 0,
        maxAge: 0.68 + (i % 2) * 0.12,
        scaleStart: 0.75,
        scaleEnd: 1.25,
        maxOpacity: 0.96,
        drag: 3.1,
      });
    }
  }

  /**
   * 3 anéis sonoros concêntricos em expansão para o comando `miar` (V-07c).
   */
  public spawnMeowWave(position: THREE.Vector3): void {
    const colors = ['#b197fc', '#d0bfff', '#ffd43b'];

    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.meowWaveGeo, mat);
      mesh.rotation.x = Math.PI / 2;
      const startScale = 0.35 + i * 0.22;
      mesh.scale.setScalar(startScale);
      mesh.position.copy(position).add(new THREE.Vector3(0, 0.44 + i * 0.05, 0));

      this.root.add(mesh);
      this.particles.push({
        mesh,
        velocity: new THREE.Vector3(0, 0.14, 0),
        gravity: 0,
        spinSpeed: 0,
        age: 0,
        maxAge: 0.52 + i * 0.12,
        scaleStart: startScale,
        scaleEnd: 2.35 + i * 0.55,
        maxOpacity: 0.9,
      });
    }
  }

  /**
   * Puff leve de poeira ao andar, virar, decolar/pousar de um salto ou arrastar caixas (V-07d / Onda 1).
   */
  public spawnDustPuff(position: THREE.Vector3, colorHex?: string, count = 5): void {
    const safeCount = Math.max(1, Math.round(count));
    const colors = colorHex
      ? buildTintPalette(colorHex, '#ffffff')
      : ['#f3e7d3', '#e5d4bc', '#ffffff'];

    for (let i = 0; i < safeCount; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.dustGeo, mat);
      const angle = (i / safeCount) * Math.PI * 2 + 0.3;
      mesh.position
        .copy(position)
        .add(new THREE.Vector3(Math.cos(angle) * 0.12, 0.08, Math.sin(angle) * 0.12));
      mesh.scale.setScalar(0.55);

      this.root.add(mesh);
      this.particles.push({
        mesh,
        velocity: new THREE.Vector3(Math.cos(angle) * 0.45, 0.32, Math.sin(angle) * 0.45),
        gravity: 0.4,
        spinSpeed: 0,
        age: 0,
        maxAge: 0.42,
        scaleStart: 0.55,
        scaleEnd: 1.45,
        maxOpacity: 0.72,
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
        if (item.drag && item.drag > 0) {
          const damp = Math.exp(-item.drag * dt);
          item.velocity.x *= damp;
          item.velocity.z *= damp;
          if (item.gravity > 0 && item.velocity.y < 0) {
            item.velocity.y *= Math.exp(-item.drag * 0.7 * dt);
          } else if (item.gravity === 0) {
            item.velocity.y *= damp;
          }
        }
        item.mesh.position.addScaledVector(item.velocity, dt);

        if (item.flutterAmp && item.flutterAmp > 0) {
          const phase = (item.flutterPhase ?? 0) + item.age * (item.flutterFreq ?? 7);
          item.mesh.position.x += Math.sin(phase) * item.flutterAmp * dt;
          item.mesh.position.z += Math.cos(phase * 0.85) * item.flutterAmp * 0.7 * dt;
        }
      }

      if (item.spinSpeed !== 0) {
        item.mesh.rotation.x += item.spinSpeed * dt;
        item.mesh.rotation.y += item.spinSpeed * dt;
      }

      if (item.scaleStart !== undefined && item.scaleEnd !== undefined) {
        const s = item.scaleStart + (item.scaleEnd - item.scaleStart) * progress;
        item.mesh.scale.setScalar(s);
      }

      const mat = item.mesh.material as THREE.MeshBasicMaterial;
      const baseOpacity = item.maxOpacity ?? 1;
      mat.opacity = Math.max(0, baseOpacity * (1 - progress));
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
    this.waterRippleGeo.dispose();
    this.startleRayGeo.dispose();
    this.confettiGeo.dispose();
    this.meowWaveGeo.dispose();
    this.dustGeo.dispose();
    this.fireworkStarGeo.dispose();
    this.fireworkSparkGeo.dispose();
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
