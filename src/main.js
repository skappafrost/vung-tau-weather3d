import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import "./style.css";
import { buildCity, loadCity } from "./city.js";
import {
  conditionFor,
  conditionIcon,
  currentOffsetHours,
  fallbackModel,
  fetchForecast,
  formatVietnamDate,
  formatVietnamTime,
  stateAt,
} from "./weather.js";
import { normalizeVector, sunDirection, sunState } from "./sun.js";
import { createRain, createWind, createClouds, createCelestial } from "./effects.js";

const LATITUDE = 10.355;
const LONGITUDE = 107.08;
const START_LATITUDE = 10.355;
const START_LONGITUDE = 107.08;
const HOURS_PER_SECOND = 0.05;
const UI_INTERVAL = 0.08;

const canvas = document.querySelector("#scene");
const loading = document.querySelector("#loading");
const loadingStatus = loading.querySelector(".loading-status");
const errorBanner = document.querySelector("#error-banner");
const slider = document.querySelector("#time-slider");
const sliderWrap = document.querySelector(".slider-wrap");
const playPause = document.querySelector("#play-pause");
const nowButton = document.querySelector("#now-button");
const noonButton = document.querySelector("#noon-button");
const resetViewButton = document.querySelector("#reset-view");
const allToggle = document.querySelector("#all-toggle");
const conditionIconEl = document.querySelector("#condition-icon");
const conditionText = document.querySelector("#condition-text");
const conditionDetail = document.querySelector("#condition-detail");
const temperatureEl = document.querySelector("#temperature");
const feelsLikeEl = document.querySelector("#feels-like");
const humidityEl = document.querySelector("#humidity");
const windEl = document.querySelector("#wind");
const rainChanceEl = document.querySelector("#rain-chance");
const timestampEl = document.querySelector("#timestamp");
const dateLabelEl = document.querySelector("#date-label");
const sourceLabel = document.querySelector("#source-label");
const compassDial = document.querySelector(".compass-dial");

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: "high-performance",
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x9dbecb, 9000, 26000);

const DEFAULT_CAMERA = new THREE.Vector3(11568, 11472, 9148);
const DEFAULT_TARGET = new THREE.Vector3(-12, 0, -2432);

const camera = new THREE.PerspectiveCamera(
  45,
  window.innerWidth / window.innerHeight,
  20,
  40000
);
camera.position.copy(DEFAULT_CAMERA);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.copy(DEFAULT_TARGET);
controls.enableDamping = true;
controls.dampingFactor = 0.055;
controls.enablePan = true;
controls.panSpeed = 0.9;
controls.screenSpacePanning = true;
controls.minDistance = 300;
controls.maxDistance = 45000;
controls.minPolarAngle = 0.18;
controls.maxPolarAngle = Math.PI * 0.495;
controls.update();

const skyUniforms = {
  topColor: { value: new THREE.Color(0x1b6f9e) },
  bottomColor: { value: new THREE.Color(0xdcebf1) },
  sunColor: { value: new THREE.Color(0xffe2b0) },
  sunDirection: { value: new THREE.Vector3(0, 1, 0) },
  exponent: { value: 0.72 },
};

const skyMaterial = new THREE.ShaderMaterial({
  uniforms: skyUniforms,
  side: THREE.BackSide,
  depthWrite: false,
  fog: false,
  vertexShader: /* glsl */ `
    varying vec3 vWorldPosition;
    void main() {
      vec4 worldPosition = modelMatrix * vec4(position, 1.0);
      vWorldPosition = worldPosition.xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 topColor;
    uniform vec3 bottomColor;
    uniform vec3 sunColor;
    uniform vec3 sunDirection;
    uniform float exponent;
    varying vec3 vWorldPosition;

    void main() {
      vec3 direction = normalize(vWorldPosition);
      float h = clamp(direction.y, 0.0, 1.0);
      vec3 color = mix(bottomColor, topColor, pow(h, exponent));
      float sun = max(dot(direction, normalize(sunDirection)), 0.0);
      color += sunColor * pow(sun, 32.0) * 1.1;
      color += sunColor * pow(sun, 4.0) * 0.08;
      gl_FragColor = vec4(color, 1.0);
    }
  `,
});

const sky = new THREE.Mesh(new THREE.SphereGeometry(20000, 32, 16), skyMaterial);
sky.name = "sky";
sky.renderOrder = -10;
sky.frustumCulled = false;
scene.add(sky);

const dayTop = new THREE.Color(0x1b6f9e);
const dayBottom = new THREE.Color(0xdcebf1);
const nightTop = new THREE.Color(0x02060e);
const nightBottom = new THREE.Color(0x0a1a2a);
const dayFog = new THREE.Color(0x9dbecb);
const nightFog = new THREE.Color(0x071018);
const daySun = new THREE.Color(0xffe2b0);
const nightSun = new THREE.Color(0x1b3550);

const hemisphere = new THREE.HemisphereLight(0xc6e6ff, 0x3b3228, 0.95);
scene.add(hemisphere);

const sunLight = new THREE.DirectionalLight(0xfff0d0, 2.1);
sunLight.position.set(0, 5000, 0);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.left = -8000;
sunLight.shadow.camera.right = 8000;
sunLight.shadow.camera.top = 8000;
sunLight.shadow.camera.bottom = -8000;
sunLight.shadow.camera.near = 1;
sunLight.shadow.camera.far = 20000;
sunLight.shadow.bias = -0.0002;
sunLight.shadow.normalBias = 1.5;
scene.add(sunLight);
scene.add(sunLight.target);

const fillLight = new THREE.DirectionalLight(0x8fb8d9, 0.35);
fillLight.position.set(-5000, 2200, -3500);
scene.add(fillLight);

const moonLight = new THREE.DirectionalLight(0x8fb8ff, 0.0);
moonLight.position.set(-4000, 2500, -4000);
scene.add(moonLight);

let city = null;
let model = null;
let offset = 0;
let baseIndex = 0;
let playing = true;
let layers = { rain: true, wind: true, clouds: true, sun: true };
let currentState = null;
let uiAccumulator = 0;
let startMs = 0;
const keys = new Set();
let frozen = false;

const rainEffect = createRain(scene);
const windEffect = createWind(scene);
const cloudsEffect = createClouds(scene);
const celestialEffect = createCelestial(scene);

function setPlaying(value) {
  playing = value;
  playPause.classList.toggle("is-playing", playing);
  playPause.setAttribute("aria-label", playing ? "Pause timeline" : "Play timeline");
}

function setOffset(value, { keepPlaying = false } = {}) {
  offset = Math.max(0, Math.min(24, value));
  slider.value = String(offset);
  updateSliderProgress();
  if (keepPlaying) setPlaying(true);
}

function updateSliderProgress() {
  sliderWrap.style.setProperty("--progress", `${(offset / 24) * 100}%`);
}

function updateAllToggle() {
  const allOn = layers.rain && layers.wind && layers.clouds && layers.sun;
  allToggle.classList.toggle("active", allOn);
  allToggle.setAttribute("aria-pressed", String(allOn));
}

function updateWeatherDisplay() {
  if (!currentState || !model) return;

  const condition = conditionFor(currentState.weatherCode);
  conditionIconEl.innerHTML = conditionIcon(condition.icon);
  conditionText.textContent = condition.label;
  conditionDetail.textContent = `${currentState.temperature.toFixed(1)}°C · ${currentState.humidity.toFixed(0)}% humidity`;

  temperatureEl.textContent = currentState.temperature.toFixed(1);
  feelsLikeEl.textContent = `${currentState.apparent.toFixed(1)}°`;
  humidityEl.textContent = `${currentState.humidity.toFixed(0)}%`;
  const dir = cardinalDirection(currentState.windDirection);
  windEl.textContent = `${currentState.windSpeed.toFixed(0)} km/h ${dir}`;
  rainChanceEl.textContent = `${currentState.precipitationProbability.toFixed(0)}%`;

  const displayMs = startMs + (baseIndex + offset) * 3_600_000;
  timestampEl.textContent = formatVietnamTime(displayMs);
  const displayDate = formatVietnamDate(displayMs);
  const startDate = formatVietnamDate(startMs);
  dateLabelEl.textContent = displayDate === startDate ? displayDate : `${displayDate} · +1 day`;
}

function cardinalDirection(degrees) {
  const directions = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  const index = Math.round(((degrees % 360) + 360) % 360 / 45) % 8;
  return directions[index];
}

function updateLayers() {
  rainEffect.setIntensity(currentState ? currentState.rainAmount : 0);
  windEffect.setIntensity(currentState ? currentState.windIntensity : 0);
  cloudsEffect.setIntensity(
    layers.clouds && currentState ? currentState.cloudAmount : 0
  );
  updateAllToggle();
}

function updateCelestial(time) {
  const state = sunState(time, START_LATITUDE, START_LONGITUDE);
  const raw = sunDirection(state);
  const direction = normalizeVector(raw);

  skyUniforms.sunDirection.value.set(direction.x, direction.y, direction.z);

  const dayFactor = Math.max(0, Math.min(1, state.altitude / 0.5));
  skyUniforms.topColor.value.copy(dayTop).lerp(nightTop, 1 - dayFactor);
  skyUniforms.bottomColor.value.copy(dayBottom).lerp(nightBottom, 1 - dayFactor);
  skyUniforms.sunColor.value.copy(daySun).lerp(nightSun, 1 - dayFactor);
  scene.fog.color.copy(dayFog).lerp(nightFog, 1 - dayFactor);

  const sunUp = state.altitude > 0;
  const sunOn = layers.sun;
  sunLight.intensity = sunUp ? (sunOn ? 2.1 : 1.15) : 0.2;
  hemisphere.intensity = sunOn ? 0.95 : 1.35;
  moonLight.intensity = sunUp ? 0.0 : 1.15;
  sunLight.position.set(direction.x * 9000, Math.max(80, direction.y * 9000), direction.z * 9000);
  moonLight.position.set(-direction.x * 9000, Math.max(80, -direction.y * 9000), -direction.z * 9000);
  sunLight.target.position.set(0, 0, 0);
  moonLight.target.position.set(0, 0, 0);

  celestialEffect.update(direction, layers.sun);

  return { state, direction };
}

async function loadCityData() {
  try {
    return await loadCity(`${import.meta.env.BASE_URL}data/city-20km.json`);
  } catch (error) {
    console.warn("20 km dataset unavailable, falling back to core city", error);
    return loadCity(`${import.meta.env.BASE_URL}data/city-core.json`);
  }
}

async function init() {
  try {
    loadingStatus.textContent = "Loading 20 km OpenStreetMap city…";
    city = await loadCityData();
    buildCity(city, scene);
    loadingStatus.textContent = "Fetching the 24-hour forecast…";
  } catch (error) {
    console.error(error);
    showError("Could not load the city map. Check public/data/city-20km.json or city-core.json.");
    loading.classList.add("is-hidden");
    return;
  }

  try {
    model = await fetchForecast();
    sourceLabel.textContent = "Open-Meteo · OSM";
  } catch (error) {
    console.warn(error);
    model = fallbackModel();
    sourceLabel.textContent = "Open-Meteo unavailable · fallback";
    showError("Live forecast unavailable — showing a built-in fallback instead.");
  }

  startMs = model.times[0];
  baseIndex = currentOffsetHours(model);
  offset = 0;
  setOffset(0);
  currentState = stateAt(model, offset, baseIndex);
  updateWeatherDisplay();
  updateLayers();

  bindEvents();
  updateCelestial(new Date(startMs + (baseIndex + offset) * 3_600_000));

  // First frame, then reveal the scene.
  requestAnimationFrame(() => {
    renderer.render(scene, camera);
    loading.classList.add("is-hidden");
    setPlaying(true);
    const clock = new THREE.Clock();
    animate(clock);
  });
}

function showError(message) {
  errorBanner.querySelector("span").textContent = message;
  errorBanner.hidden = false;
}

function offsetToNoon() {
  if (!model) return 0;
  const currentMs = startMs + baseIndex * 3_600_000;
  const wall = new Date(currentMs + 7 * 3_600_000);
  const targetUtc = Date.UTC(
    wall.getUTCFullYear(),
    wall.getUTCMonth(),
    wall.getUTCDate(),
    12,
    0,
    0
  ) - 7 * 3_600_000;
  const targetMs = targetUtc > currentMs ? targetUtc : targetUtc + 24 * 3_600_000;
  return Math.max(0, Math.min(24, (targetMs - currentMs) / 3_600_000));
}

function resetView() {
  camera.position.copy(DEFAULT_CAMERA);
  controls.target.copy(DEFAULT_TARGET);
  controls.update();
}

function updateCompass() {
  if (!compassDial) return;
  const target = controls.target;
  const northPoint = new THREE.Vector3(target.x, target.y, target.z + 10000);
  camera.updateMatrixWorld();
  const ndc = northPoint.project(camera);
  const angle = Math.atan2(ndc.x, ndc.y);
  compassDial.style.transform = `rotate(${(angle * 180) / Math.PI}deg)`;
}

function bindEvents() {
  playPause.addEventListener("click", () => setPlaying(!playing));

  slider.addEventListener("input", () => {
    setOffset(parseFloat(slider.value));
    setPlaying(false);
    currentState = stateAt(model, offset, baseIndex);
    updateWeatherDisplay();
    updateCelestial(new Date(startMs + (baseIndex + offset) * 3_600_000));
    updateLayers();
  });

  nowButton.addEventListener("click", () => {
    setOffset(0);
    setPlaying(true);
    currentState = stateAt(model, offset, baseIndex);
    updateWeatherDisplay();
    updateCelestial(new Date(startMs + (baseIndex + offset) * 3_600_000));
    updateLayers();
  });

  noonButton.addEventListener("click", () => {
    setOffset(offsetToNoon());
    setPlaying(false);
    currentState = stateAt(model, offset, baseIndex);
    updateWeatherDisplay();
    updateCelestial(new Date(startMs + (baseIndex + offset) * 3_600_000));
    updateLayers();
  });

  resetViewButton.addEventListener("click", resetView);

  window.addEventListener("keydown", (event) => {
    const tag = event.target?.tagName;
    if (tag === "INPUT" || tag === "BUTTON") return;
    const key = event.key.toLowerCase();
    if (!["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key)) return;
    keys.add(key);
    if (key.startsWith("arrow")) event.preventDefault();
  });

  window.addEventListener("keyup", (event) => {
    keys.delete(event.key.toLowerCase());
  });

  window.addEventListener("blur", () => keys.clear());

  document.querySelectorAll("[data-layer]").forEach((button) => {
    button.addEventListener("click", () => {
      const layer = button.dataset.layer;
      layers[layer] = !layers[layer];
      button.classList.toggle("active", layers[layer]);
      button.setAttribute("aria-pressed", String(layers[layer]));
      updateLayers();
    });
  });

  allToggle.addEventListener("click", () => {
    layers = { rain: true, wind: true, clouds: true, sun: true };
    document.querySelectorAll("[data-layer]").forEach((button) => {
      button.classList.add("active");
      button.setAttribute("aria-pressed", "true");
    });
    updateLayers();
  });

  document.querySelector("#retry-button").addEventListener("click", () => window.location.reload());

  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });
}

function animate(clock) {
  const tick = () => {
    if (frozen) return;
    const dt = Math.min(0.05, clock.getDelta());

    if (playing) {
      offset += dt * HOURS_PER_SECOND;
      if (offset >= 24) offset -= 24;
      slider.value = String(offset);
      updateSliderProgress();
    }

    currentState = stateAt(model, offset, baseIndex);
    const time = new Date(startMs + (baseIndex + offset) * 3_600_000);
    updateCelestial(time);

    rainEffect.update(dt, currentState.windDirection, currentState.windSpeed, currentState.rainAmount);
    windEffect.update(dt, currentState.windDirection, currentState.windSpeed, currentState.windIntensity);
    cloudsEffect.update(
      dt,
      currentState.windDirection,
      currentState.windSpeed,
      layers.clouds ? currentState.cloudAmount : 0
    );

    uiAccumulator += dt;
    if (uiAccumulator >= UI_INTERVAL) {
      uiAccumulator = 0;
      updateWeatherDisplay();
    }

    if (keys.size > 0) {
      const forwardInput =
        (keys.has("w") || keys.has("arrowup") ? 1 : 0) -
        (keys.has("s") || keys.has("arrowdown") ? 1 : 0);
      const rightInput =
        (keys.has("d") || keys.has("arrowright") ? 1 : 0) -
        (keys.has("a") || keys.has("arrowleft") ? 1 : 0);

      if (forwardInput !== 0 || rightInput !== 0) {
        const forward = new THREE.Vector3();
        camera.getWorldDirection(forward);
        forward.y = 0;
        if (forward.lengthSq() < 1e-6) forward.set(0, 0, -1);
        forward.normalize();
        const right = new THREE.Vector3().crossVectors(forward, camera.up).normalize();
        const delta = 140 * dt;
        camera.position.addScaledVector(forward, forwardInput * delta);
        camera.position.addScaledVector(right, rightInput * delta);
        controls.target.addScaledVector(forward, forwardInput * delta);
        controls.target.addScaledVector(right, rightInput * delta);
      }
    }

    controls.update();
    updateCompass();
    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  };

  requestAnimationFrame(tick);
}

window.__APP = {
  scene,
  camera,
  renderer,
  controls,
  getState: () => currentState,
  getOffset: () => offset,
  getModel: () => model,
  getErrors: () => window.__APP_ERRORS,
  setFrozen: (value) => {
    frozen = Boolean(value);
    if (!frozen) {
      const clock = new THREE.Clock();
      animate(clock);
    }
  },
};

init();
