import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const DEFAULT_CENTER = { lon: 107.08, lat: 10.355 };
const METERS_PER_DEGREE_LAT = 110540;
const METERS_PER_DEGREE_LON_AT_EQUATOR = 111320;

function cleanRing(ring) {
  const cleaned = [];
  for (const point of ring) {
    const last = cleaned[cleaned.length - 1];
    if (!last || Math.abs(last[0] - point[0]) > 1e-10 || Math.abs(last[1] - point[1]) > 1e-10) {
      cleaned.push([point[0], point[1]]);
    }
  }
  while (cleaned.length > 1 && cleaned[0][0] === cleaned[cleaned.length - 1][0] && cleaned[0][1] === cleaned[cleaned.length - 1][1]) {
    cleaned.pop();
  }
  return cleaned;
}

function signedArea(points) {
  let area = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    area += a[0] * b[1] - b[0] * a[1];
  }
  return area / 2;
}

function makeShape(points) {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i += 1) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();
  return shape;
}

function flattenGeometry(geometry) {
  geometry.rotateX(-Math.PI / 2);
  geometry.computeVertexNormals();
  return geometry;
}

export function project(lon, lat, center) {
  const lonScale = Math.cos((center.lat * Math.PI) / 180) * METERS_PER_DEGREE_LON_AT_EQUATOR;
  return {
    x: (lon - center.lon) * lonScale,
    z: (lat - center.lat) * METERS_PER_DEGREE_LAT,
  };
}

export async function loadCity(url = `${import.meta.env.BASE_URL}data/city.json`) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not load city data (${response.status})`);
  return response.json();
}

export function buildCity(city, scene) {
  const bbox = city.meta?.bbox ?? {
    min_lon: DEFAULT_CENTER.lon - 0.05,
    max_lon: DEFAULT_CENTER.lon + 0.05,
    min_lat: DEFAULT_CENTER.lat - 0.05,
    max_lat: DEFAULT_CENTER.lat + 0.05,
  };
  const center = {
    lon: (bbox.min_lon + bbox.max_lon) / 2,
    lat: (bbox.min_lat + bbox.max_lat) / 2,
  };

  const group = new THREE.Group();
  group.name = "vung-tau-city";
  scene.add(group);

  // Ground plane.
  const groundGeometry = new THREE.PlaneGeometry(44000, 44000, 1, 1);
  groundGeometry.rotateX(-Math.PI / 2);
  const groundMaterial = new THREE.MeshStandardMaterial({
    color: 0x7f8b80,
    roughness: 1,
    metalness: 0,
  });
  const ground = new THREE.Mesh(groundGeometry, groundMaterial);
  ground.name = "ground";
  ground.position.y = -0.6;
  ground.receiveShadow = true;
  group.add(ground);

  const grid = new THREE.GridHelper(44000, 220, 0x5b7b8b, 0x263b48);
  grid.position.y = -0.55;
  grid.material.transparent = true;
  grid.material.opacity = 0.18;
  grid.material.depthWrite = false;
  group.add(grid);

  // Roads, split into a minor and a major layer for visual hierarchy.
  const minorVertices = [];
  const majorVertices = [];
  const majorClasses = new Set(["motorway", "trunk", "primary", "primary_link", "trunk_link"]);

  for (const road of city.roads ?? []) {
    const points = road.points.map(([lon, lat]) => project(lon, lat, center));
    const major = majorClasses.has(road.class);
    const target = major ? majorVertices : minorVertices;
    for (let i = 0; i < points.length - 1; i += 1) {
      target.push(points[i].x, 0.12, points[i].z, points[i + 1].x, 0.12, points[i + 1].z);
    }
  }

  function makeLines(vertices, color) {
    if (vertices.length === 0) return null;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
    const material = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.75 });
    return new THREE.LineSegments(geometry, material);
  }

  const minorRoads = makeLines(minorVertices, 0x9d9b92);
  if (minorRoads) {
    minorRoads.name = "minor-roads";
    group.add(minorRoads);
  }
  const majorRoads = makeLines(majorVertices, 0xd0b48a);
  if (majorRoads) {
    majorRoads.name = "major-roads";
    group.add(majorRoads);
  }

  // Buildings. Each footprint is extruded and merged into one geometry.
  const buildingGeometries = [];
  for (const building of city.buildings ?? []) {
    const ring = cleanRing(building.ring);
    if (ring.length < 3) continue;

    // Shape coordinates are (x, -z) so the extrude maps to +Y after rotation.
    const shapePoints = ring.map(([lon, lat]) => {
      const p = project(lon, lat, center);
      return [p.x, -p.z];
    });

    if (signedArea(shapePoints) < 0) shapePoints.reverse();

    // Remove collinear / duplicate points that can break triangulation.
    const simplified = [shapePoints[0]];
    for (let i = 1; i < shapePoints.length; i += 1) {
      const prev = simplified[simplified.length - 1];
      const next = shapePoints[i];
      if (Math.abs(prev[0] - next[0]) > 1e-7 || Math.abs(prev[1] - next[1]) > 1e-7) {
        simplified.push(next);
      }
    }
    if (simplified.length < 3) continue;
    if (simplified[0][0] === simplified[simplified.length - 1][0] && simplified[0][1] === simplified[simplified.length - 1][1]) {
      simplified.pop();
    }
    if (simplified.length < 3) continue;

    const shape = makeShape(simplified);
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(0.5, building.height ?? 10),
      bevelEnabled: false,
      curveSegments: 1,
      steps: 1,
    });
    flattenGeometry(geometry);
    buildingGeometries.push(geometry);
  }

  if (buildingGeometries.length > 0) {
    const merged = mergeGeometries(buildingGeometries, false);
    for (const geometry of buildingGeometries) geometry.dispose();
    if (merged) {
      const material = new THREE.MeshStandardMaterial({
        color: 0xcdb9a0,
        roughness: 0.94,
        metalness: 0.02,
      });
      const buildings = new THREE.Mesh(merged, material);
      buildings.name = "buildings";
      buildings.castShadow = true;
      buildings.receiveShadow = true;
      group.add(buildings);
    }
  }

  // Water polygons.
  const waterGeometries = [];
  for (const body of city.water ?? []) {
    const ring = cleanRing(body.ring);
    if (ring.length < 4) continue;
    const shapePoints = ring.map(([lon, lat]) => {
      const p = project(lon, lat, center);
      return [p.x, -p.z];
    });
    if (signedArea(shapePoints) < 0) shapePoints.reverse();
    const shape = makeShape(shapePoints);
    const geometry = new THREE.ShapeGeometry(shape, 1);
    geometry.rotateX(-Math.PI / 2);
    waterGeometries.push(geometry);
  }

  if (waterGeometries.length > 0) {
    const mergedWater = mergeGeometries(waterGeometries, false);
    for (const geometry of waterGeometries) geometry.dispose();
    if (mergedWater) {
      const material = new THREE.MeshStandardMaterial({
        color: 0x2f7f9f,
        roughness: 0.28,
        metalness: 0.1,
        transparent: true,
        opacity: 0.92,
      });
      const water = new THREE.Mesh(mergedWater, material);
      water.name = "water";
      water.position.y = 0.02;
      water.receiveShadow = true;
      group.add(water);
    }
  }

  return {
    group,
    center,
    buildingCount: city.buildings?.length ?? 0,
    roadCount: city.roads?.length ?? 0,
    waterCount: city.water?.length ?? 0,
  };
}
