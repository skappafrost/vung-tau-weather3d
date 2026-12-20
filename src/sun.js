import SunCalc from "suncalc";

export function sunState(date, latitude, longitude) {
  const position = SunCalc.getPosition(date, latitude, longitude);
  const altitude = position.altitude;
  const azimuth = position.azimuth;
  return {
    altitude,
    azimuth,
    altitudeDegrees: altitude * 180 / Math.PI,
    azimuthDegrees: ((azimuth * 180 / Math.PI) + 360) % 360,
    aboveHorizon: altitude > 0,
  };
}

export function sunDirection(state) {
  const cosAltitude = Math.cos(state.altitude);
  return {
    x: cosAltitude * Math.sin(state.azimuth),
    y: Math.sin(state.altitude),
    z: -cosAltitude * Math.cos(state.azimuth),
  };
}

export function normalizeVector(v) {
  const length = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / length, y: v.y / length, z: v.z / length };
}

export function oppositeDirection(direction) {
  return { x: -direction.x, y: -direction.y, z: -direction.z };
}
