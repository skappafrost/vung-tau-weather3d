import * as THREE from "three";

const WIND_BOUNDS = 5200;
const CLOUD_BOUNDS = 4800;

function windVector(degrees) {
  const radians = (degrees * Math.PI) / 180;
  return {
    x: Math.sin(radians),
    z: -Math.cos(radians),
  };
}

function makeGlowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  const gradient = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  gradient.addColorStop(0, "rgba(255,245,210,1)");
  gradient.addColorStop(0.18, "rgba(255,214,130,0.75)");
  gradient.addColorStop(0.45, "rgba(255,170,80,0.18)");
  gradient.addColorStop(1, "rgba(255,170,80,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 256);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeCloudTexture() {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, size, size);

  for (let i = 0; i < 46; i += 1) {
    const x = size * (0.22 + Math.random() * 0.56);
    const y = size * (0.3 + Math.random() * 0.4);
    const radius = 28 + Math.random() * 115;
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, "rgba(255,255,255,0.9)");
    gradient.addColorStop(0.45, "rgba(255,255,255,0.42)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createRain(scene) {
  const count = 3000;
  const positions = new Float32Array(count * 6);
  const drops = [];

  for (let i = 0; i < count; i += 1) {
    drops.push({
      x: (Math.random() - 0.5) * WIND_BOUNDS * 2,
      y: Math.random() * 1300,
      z: (Math.random() - 0.5) * WIND_BOUNDS * 2,
      speed: 9 + Math.random() * 4,
      length: 1.2 + Math.random() * 1.8,
    });
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const material = new THREE.LineBasicMaterial({
    color: 0xd6f4ff,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const lines = new THREE.LineSegments(geometry, material);
  lines.frustumCulled = false;
  lines.visible = false;
  scene.add(lines);

  function setIntensity(amount) {
    const visible = amount > 0.015;
    lines.visible = visible;
    material.opacity = Math.max(0, Math.min(0.72, amount * 0.95));
  }

  function update(dt, windDirection, windSpeed, amount) {
    if (amount <= 0.015) return;
    const wind = windVector(windDirection);
    const drift = windSpeed * 0.22;
    const speed = 9 + Math.min(amount, 1) * 5;

    for (let i = 0; i < count; i += 1) {
      const drop = drops[i];
      drop.y -= speed * dt;
      drop.x += wind.x * drift * dt;
      drop.z += wind.z * drift * dt;

      if (drop.y < -5) {
        drop.y = 700 + Math.random() * 800;
        drop.x = (Math.random() - 0.5) * WIND_BOUNDS * 2;
        drop.z = (Math.random() - 0.5) * WIND_BOUNDS * 2;
      }

      if (drop.x > WIND_BOUNDS) drop.x = -WIND_BOUNDS;
      if (drop.x < -WIND_BOUNDS) drop.x = WIND_BOUNDS;
      if (drop.z > WIND_BOUNDS) drop.z = -WIND_BOUNDS;
      if (drop.z < -WIND_BOUNDS) drop.z = WIND_BOUNDS;

      const offset = i * 6;
      positions[offset] = drop.x;
      positions[offset + 1] = drop.y;
      positions[offset + 2] = drop.z;
      positions[offset + 3] = drop.x + wind.x * drift * 0.5;
      positions[offset + 4] = drop.y - drop.length;
      positions[offset + 5] = drop.z + wind.z * drift * 0.5;
    }

    geometry.attributes.position.needsUpdate = true;
  }

  return { lines, setIntensity, update };
}

export function createWind(scene) {
  const count = 1400;
  const positions = new Float32Array(count * 6);
  const streaks = [];

  for (let i = 0; i < count; i += 1) {
    streaks.push({
      x: (Math.random() - 0.5) * WIND_BOUNDS * 2,
      y: 30 + Math.random() * 900,
      z: (Math.random() - 0.5) * WIND_BOUNDS * 2,
      speed: 14 + Math.random() * 26,
    });
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const material = new THREE.LineBasicMaterial({
    color: 0xbfefff,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const lines = new THREE.LineSegments(geometry, material);
  lines.frustumCulled = false;
  lines.visible = false;
  scene.add(lines);

  function setIntensity(amount) {
    const visible = amount > 0.02;
    lines.visible = visible;
    material.opacity = Math.max(0, Math.min(0.55, amount * 0.7));
  }

  function update(dt, windDirection, windSpeed, amount) {
    if (amount <= 0.02) return;
    const wind = windVector(windDirection);
    const speed = 12 + windSpeed * 1.15;
    const length = Math.max(4, Math.min(38, 4 + windSpeed * 0.9));

    for (let i = 0; i < count; i += 1) {
      const streak = streaks[i];
      streak.x += wind.x * speed * dt;
      streak.z += wind.z * speed * dt;

      if (streak.x > WIND_BOUNDS) streak.x = -WIND_BOUNDS;
      if (streak.x < -WIND_BOUNDS) streak.x = WIND_BOUNDS;
      if (streak.z > WIND_BOUNDS) streak.z = -WIND_BOUNDS;
      if (streak.z < -WIND_BOUNDS) streak.z = WIND_BOUNDS;

      const offset = i * 6;
      positions[offset] = streak.x;
      positions[offset + 1] = streak.y;
      positions[offset + 2] = streak.z;
      positions[offset + 3] = streak.x + wind.x * length;
      positions[offset + 4] = streak.y;
      positions[offset + 5] = streak.z + wind.z * length;
    }

    geometry.attributes.position.needsUpdate = true;
  }

  return { lines, setIntensity, update };
}

export function createClouds(scene) {
  const texture = makeCloudTexture();
  const count = 22;
  const clouds = [];

  for (let i = 0; i < count; i += 1) {
    const material = new THREE.SpriteMaterial({
      map: texture,
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(material);
    sprite.position.set(
      (Math.random() - 0.5) * CLOUD_BOUNDS * 2,
      1400 + Math.random() * 1800,
      (Math.random() - 0.5) * CLOUD_BOUNDS * 2
    );
    const scale = 1800 + Math.random() * 2400;
    sprite.scale.set(scale, scale * (0.32 + Math.random() * 0.22), 1);
    sprite.renderOrder = 2;
    scene.add(sprite);
    clouds.push({ sprite, speed: 0.4 + Math.random() * 0.8 });
  }

  function setIntensity(amount) {
    for (const cloud of clouds) {
      cloud.sprite.material.opacity = Math.max(0, Math.min(0.5, amount * 0.55));
      cloud.sprite.visible = amount > 0.02;
    }
  }

  function update(dt, windDirection, windSpeed, amount) {
    if (amount <= 0.02) return;
    const wind = windVector(windDirection);
    const drift = windSpeed * 0.35;

    for (const cloud of clouds) {
      cloud.sprite.position.x += wind.x * drift * cloud.speed * dt;
      cloud.sprite.position.z += wind.z * drift * cloud.speed * dt;

      if (cloud.sprite.position.x > CLOUD_BOUNDS) cloud.sprite.position.x = -CLOUD_BOUNDS;
      if (cloud.sprite.position.x < -CLOUD_BOUNDS) cloud.sprite.position.x = CLOUD_BOUNDS;
      if (cloud.sprite.position.z > CLOUD_BOUNDS) cloud.sprite.position.z = -CLOUD_BOUNDS;
      if (cloud.sprite.position.z < -CLOUD_BOUNDS) cloud.sprite.position.z = CLOUD_BOUNDS;
    }
  }

  return { sprites: clouds, setIntensity, update };
}

export function createCelestial(scene) {
  const group = new THREE.Group();
  group.name = "celestial";
  scene.add(group);

  const glowTexture = makeGlowTexture();
  const sun = new THREE.Mesh(
    new THREE.SphereGeometry(70, 32, 32),
    new THREE.MeshBasicMaterial({ color: 0xfff1c9 })
  );
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture,
      color: 0xffd79a,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  glow.scale.set(1800, 1800, 1);
  group.add(sun, glow);

  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(30, 24, 24),
    new THREE.MeshBasicMaterial({ color: 0xdde6ff })
  );
  group.add(moon);

  function update(direction, visible) {
    const distance = 7000;
    sun.position.set(direction.x * distance, direction.y * distance, direction.z * distance);
    glow.position.copy(sun.position);
    const sunUp = direction.y > 0.02;
    sun.visible = visible && sunUp;
    glow.visible = visible && sunUp;

    moon.position.set(-direction.x * distance, -direction.y * distance, -direction.z * distance);
    moon.visible = visible && !sunUp;
  }

  return { group, sun, moon, glow, update };
}
