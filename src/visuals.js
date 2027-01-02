import * as THREE from '../vendor/three.module.js';
import { ARENA, EXTRACTION_ZONE, OBSTACLES } from './fps-engine.js';

function createGroundTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  context.fillStyle = '#29313d';
  context.fillRect(0, 0, 256, 256);
  for (let index = 0; index < 1800; index += 1) {
    const shade = 35 + Math.floor(Math.random() * 35);
    context.fillStyle = `rgba(${shade}, ${shade + 5}, ${shade + 10}, 0.35)`;
    context.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  context.strokeStyle = 'rgba(15, 23, 42, 0.45)';
  context.lineWidth = 2;
  for (let index = 0; index < 12; index += 1) {
    context.beginPath();
    context.moveTo(Math.random() * 256, 0);
    context.lineTo(Math.random() * 256, 256);
    context.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(8, 12);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function addBox(parent, width, height, depth, color, x, y, z, materialOptions = {}) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, depth),
    new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...materialOptions }),
  );
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addObstacleDetails(obstacle, mesh) {
  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(mesh.geometry),
    new THREE.LineBasicMaterial({ color: 0x0f172a }),
  );
  edges.position.copy(mesh.position);
  mesh.parent.add(edges);

  if (obstacle.kind === 'container') {
    for (let offset = 0.5; offset < obstacle.w; offset += 0.65) {
      addBox(
        mesh.parent,
        0.05,
        obstacle.h * 0.82,
        0.05,
        0x164e63,
        obstacle.x + offset,
        obstacle.h / 2,
        obstacle.z + obstacle.d + 0.03,
      );
    }
  }

  if (obstacle.kind === 'crate') {
    const braceA = addBox(
      mesh.parent,
      obstacle.w * 0.85,
      0.08,
      0.08,
      0x78350f,
      obstacle.x + obstacle.w / 2,
      obstacle.h / 2,
      obstacle.z + obstacle.d + 0.04,
    );
    braceA.rotation.z = 0.55;
    const braceB = addBox(
      mesh.parent,
      obstacle.w * 0.85,
      0.08,
      0.08,
      0x78350f,
      obstacle.x + obstacle.w / 2,
      obstacle.h / 2,
      obstacle.z + obstacle.d + 0.04,
    );
    braceB.rotation.z = -0.55;
  }
}

export function buildEnvironment(scene, renderer) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  scene.background = new THREE.Color(0x0b1220);
  scene.fog = new THREE.Fog(0x0b1220, 22, 70);

  scene.add(new THREE.HemisphereLight(0xcbd5e1, 0x1f2937, 1.15));
  const sun = new THREE.DirectionalLight(0xfff7ed, 2.1);
  sun.position.set(18, 30, 12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -30;
  sun.shadow.camera.right = 30;
  sun.shadow.camera.top = 30;
  sun.shadow.camera.bottom = -30;
  scene.add(sun);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(ARENA.width, ARENA.depth),
    new THREE.MeshStandardMaterial({ map: createGroundTexture(), color: 0x94a3b8, roughness: 0.95 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(5, ARENA.depth),
    new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.9 }),
  );
  road.rotation.x = -Math.PI / 2;
  road.position.y = 0.015;
  road.receiveShadow = true;
  scene.add(road);
  for (let z = -28; z <= 28; z += 4) {
    addBox(scene, 0.12, 0.025, 2, 0xfbbf24, 0, 0.035, z, { roughness: 0.5 });
  }

  addBox(scene, ARENA.width, 2, 0.4, 0x1f2937, 0, 1, -ARENA.depth / 2);
  addBox(scene, ARENA.width, 2, 0.4, 0x1f2937, 0, 1, ARENA.depth / 2);
  addBox(scene, 0.4, 2, ARENA.depth, 0x1f2937, -ARENA.width / 2, 1, 0);
  addBox(scene, 0.4, 2, ARENA.depth, 0x1f2937, ARENA.width / 2, 1, 0);

  const colors = {
    wall: 0x475569,
    container: 0x0e7490,
    crate: 0x92400e,
    barrier: 0x64748b,
  };
  for (const obstacle of OBSTACLES) {
    const mesh = addBox(
      scene,
      obstacle.w,
      obstacle.h,
      obstacle.d,
      colors[obstacle.kind] || 0x475569,
      obstacle.x + obstacle.w / 2,
      obstacle.h / 2,
      obstacle.z + obstacle.d / 2,
      { metalness: obstacle.kind === 'container' ? 0.45 : 0.08 },
    );
    addObstacleDetails(obstacle, mesh);
  }

  const barrelPositions = [
    [-17, 2],
    [17, 14],
    [-6, -24],
    [6, -24],
  ];
  for (const [x, z] of barrelPositions) {
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 1, 12),
      new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.65, metalness: 0.35 }),
    );
    barrel.position.set(x, 0.5, z);
    barrel.castShadow = true;
    barrel.receiveShadow = true;
    scene.add(barrel);
  }

  for (const [x, z] of [[-6, 4], [6, -4], [-16, -12]]) {
    for (let index = 0; index < 3; index += 1) {
      addBox(scene, 0.7, 0.25, 0.35, 0x78716c, x + index * 0.65, 0.15, z, { roughness: 1 });
    }
  }

  for (const [x, z] of [[-17, 10], [17, -10], [4, 24]]) {
    const tire = new THREE.Mesh(
      new THREE.TorusGeometry(0.35, 0.12, 8, 16),
      new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 }),
    );
    tire.rotation.x = Math.PI / 2;
    tire.position.set(x, 0.12, z);
    tire.castShadow = true;
    scene.add(tire);
  }

  const dustPositions = new Float32Array(180 * 3);
  for (let index = 0; index < 180; index += 1) {
    dustPositions[index * 3] = (Math.random() - 0.5) * ARENA.width;
    dustPositions[index * 3 + 1] = Math.random() * 5;
    dustPositions[index * 3 + 2] = (Math.random() - 0.5) * ARENA.depth;
  }
  const dustGeometry = new THREE.BufferGeometry();
  dustGeometry.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  const dust = new THREE.Points(
    dustGeometry,
    new THREE.PointsMaterial({ color: 0x94a3b8, size: 0.035, transparent: true, opacity: 0.25 }),
  );
  scene.add(dust);
  scene.userData.dust = dust;

  for (const [x, z] of [[-18, -26], [18, 26], [-18, 26], [18, -26]]) {
    addBox(scene, 0.12, 4, 0.12, 0x334155, x, 2, z, { metalness: 0.6 });
    addBox(scene, 0.55, 0.16, 0.28, 0xfbbf24, x, 4, z, {
      emissive: 0xfbbf24,
      emissiveIntensity: 0.8,
    });
  }

  const extraction = new THREE.Mesh(
    new THREE.CylinderGeometry(EXTRACTION_ZONE.r, EXTRACTION_ZONE.r, 0.08, 32),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.28 }),
  );
  extraction.position.set(EXTRACTION_ZONE.x, 0.06, EXTRACTION_ZONE.z);
  scene.add(extraction);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(EXTRACTION_ZONE.r - 0.25, EXTRACTION_ZONE.r, 32),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(EXTRACTION_ZONE.x, 0.09, EXTRACTION_ZONE.z);
  scene.add(ring);
  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.14, 5, 8),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.16 }),
  );
  beacon.position.set(EXTRACTION_ZONE.x, 2.5, EXTRACTION_ZONE.z);
  scene.add(beacon);
}

export function createWeaponRig(camera) {
  const group = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.3, metalness: 0.85 });
  const polymer = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.8 });

  function part(geometry, material, x, y, z) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  }

  part(new THREE.BoxGeometry(0.14, 0.14, 0.55), metal, 0, 0, 0);
  part(new THREE.BoxGeometry(0.1, 0.1, 0.32), polymer, 0, -0.02, 0.35);
  const barrel = part(new THREE.CylinderGeometry(0.025, 0.025, 0.5, 10), metal, 0, 0.03, -0.48);
  barrel.rotation.x = Math.PI / 2;
  const scope = part(new THREE.CylinderGeometry(0.055, 0.055, 0.22, 12), metal, 0, 0.13, -0.05);
  scope.rotation.x = Math.PI / 2;
  part(new THREE.BoxGeometry(0.04, 0.08, 0.04), metal, 0, 0.07, -0.05);
  const muzzle = part(
    new THREE.SphereGeometry(0.065, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24 }),
    0,
    0.03,
    -0.76,
  );
  muzzle.visible = false;
  const flashLight = new THREE.PointLight(0xfbbf24, 0, 3);
  flashLight.position.set(0, 0.03, -0.76);
  group.add(flashLight);
  group.position.set(0.32, -0.28, -0.65);
  group.rotation.y = -0.08;
  camera.add(group);
  return { group, muzzle, flashLight };
}

export function updateWeaponRig(rig, { aiming, shooting, dt, time, movement = 0 }) {
  const targetX = aiming ? 0 : 0.32;
  const targetY = aiming ? -0.18 : -0.28;
  const targetZ = aiming ? -0.48 : -0.65;
  const smoothing = Math.min(1, dt * 12);
  const bob = Math.sin(time * 10) * 0.008 * movement;
  rig.group.position.x = THREE.MathUtils.lerp(rig.group.position.x, targetX, smoothing);
  rig.group.position.y = THREE.MathUtils.lerp(rig.group.position.y, targetY + bob, smoothing);
  rig.group.position.z = THREE.MathUtils.lerp(rig.group.position.z, targetZ + (shooting ? 0.025 : 0), smoothing);
  rig.group.rotation.y = THREE.MathUtils.lerp(rig.group.rotation.y, aiming ? 0 : -0.08, smoothing);
  rig.group.rotation.z = THREE.MathUtils.lerp(rig.group.rotation.z, Math.sin(time * 5) * 0.02 * movement, smoothing);
  const flash = shooting && Math.sin(time * 70) > 0;
  rig.muzzle.visible = flash;
  rig.flashLight.intensity = flash ? 2 : 0;
}

export function createDetailedActorMesh(actor) {
  const group = new THREE.Group();
  const variant = actor.isBot ? actor.variant || 'rifle' : 'player';
  const colors = { rifle: 0xbe123c, scout: 0xf59e0b, heavy: 0x7c3aed, player: 0x818cf8 };
  const scale = actor.isBot && variant === 'heavy' ? 1.15 : actor.isBot && variant === 'scout' ? 0.9 : 1;
  const uniform = new THREE.MeshStandardMaterial({ color: colors[variant] || 0xbe123c, roughness: 0.8 });
  const armor = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.45, metalness: 0.45 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xd6a17a, roughness: 0.85 });

  function part(geometry, material, x, y, z) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }

  const leftLeg = part(new THREE.BoxGeometry(0.18, 0.65, 0.22), armor, -0.16, 0.35, 0);
  const rightLeg = part(new THREE.BoxGeometry(0.18, 0.65, 0.22), armor, 0.16, 0.35, 0);
  group.userData.legs = [leftLeg, rightLeg];
  group.userData.phase = Math.random() * Math.PI * 2;
  part(new THREE.BoxGeometry(0.65, 0.75, 0.35), uniform, 0, 1.0, 0);
  part(new THREE.BoxGeometry(0.55, 0.45, 0.12), armor, 0, 1.05, -0.22);
  part(new THREE.BoxGeometry(0.45, 0.5, 0.2), armor, 0, 1.05, 0.25);
  part(new THREE.SphereGeometry(0.24, 12, 8), skin, 0, 1.55, 0);
  part(new THREE.SphereGeometry(0.28, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), armor, 0, 1.62, 0);
  part(new THREE.BoxGeometry(0.08, 0.08, 0.65), armor, 0.35, 1.1, -0.35);
  const barrel = part(new THREE.CylinderGeometry(0.025, 0.025, 0.35, 8), armor, 0.35, 1.1, -0.75);
  barrel.rotation.x = Math.PI / 2;

  const healthBack = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x111827 }));
  healthBack.scale.set(1.1, 0.12, 1);
  healthBack.position.set(0, 1.95, 0);
  group.add(healthBack);
  const healthFill = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x22c55e }));
  healthFill.scale.set(1, 0.07, 1);
  healthFill.position.set(0, 1.95, 0.001);
  group.add(healthFill);
  group.userData.healthFill = healthFill;
  group.scale.setScalar(scale);
  return group;
}
