const LATITUDE = 10.355;
const LONGITUDE = 107.08;
const TZ = "Asia/Ho_Chi_Minh";
const HOURLY_VARS = [
  "temperature_2m",
  "apparent_temperature",
  "relative_humidity_2m",
  "precipitation_probability",
  "precipitation",
  "weather_code",
  "wind_speed_10m",
  "wind_direction_10m",
  "wind_gusts_10m",
  "cloud_cover",
].join(",");

const CONDITION_CODES = {
  0: { label: "Clear sky", icon: "sun" },
  1: { label: "Mainly clear", icon: "sun" },
  2: { label: "Partly cloudy", icon: "partly" },
  3: { label: "Overcast", icon: "cloud" },
  45: { label: "Fog", icon: "fog" },
  48: { label: "Rime fog", icon: "fog" },
  51: { label: "Light drizzle", icon: "rain" },
  53: { label: "Drizzle", icon: "rain" },
  55: { label: "Dense drizzle", icon: "rain" },
  56: { label: "Freezing drizzle", icon: "rain" },
  57: { label: "Freezing drizzle", icon: "rain" },
  61: { label: "Light rain", icon: "rain" },
  63: { label: "Rain", icon: "rain" },
  65: { label: "Heavy rain", icon: "rain" },
  66: { label: "Freezing rain", icon: "rain" },
  67: { label: "Freezing rain", icon: "rain" },
  71: { label: "Light snow", icon: "snow" },
  73: { label: "Snow", icon: "snow" },
  75: { label: "Heavy snow", icon: "snow" },
  77: { label: "Snow grains", icon: "snow" },
  80: { label: "Rain showers", icon: "rain" },
  81: { label: "Rain showers", icon: "rain" },
  82: { label: "Violent rain showers", icon: "storm" },
  85: { label: "Snow showers", icon: "snow" },
  86: { label: "Snow showers", icon: "snow" },
  95: { label: "Thunderstorm", icon: "storm" },
  96: { label: "Thunderstorm with hail", icon: "storm" },
  99: { label: "Thunderstorm with hail", icon: "storm" },
};

const ICONS = {
  sun: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4.2"></circle><path d="M12 2.4v2.2M12 19.4v2.2M2.4 12h2.2M19.4 12h2.2M5.1 5.1l1.6 1.6M17.3 17.3l1.6 1.6M18.9 5.1l-1.6 1.6M6.7 17.3l-1.6 1.6"></path></svg>`,
  partly: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="9" r="3.6"></circle><path d="M9 2.6v1.8M9 13.6v1.8M2.6 9h1.8M13.6 9h1.8M4.3 4.3l1.3 1.3M14.4 14.4l1.3 1.3M15.4 4.3l-1.3 1.3M5.6 14.4l-1.3 1.3"></path><path d="M16.4 15.2a4.4 4.4 0 1 0-1.2-8.6 5.6 5.6 0 0 0-9.2 2.2 4 4 0 0 0 1.1 6.4h8.3"></path></svg>`,
  cloud: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16.2 18.2H7.8a4.6 4.6 0 0 1-.8-9.1 6.2 6.2 0 0 1 11.8 1.7 4.1 4.1 0 0 1-.8 7.4Z"></path></svg>`,
  rain: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16.2 18.2H7.8a4.6 4.6 0 0 1-.8-9.1 6.2 6.2 0 0 1 11.8 1.7 4.1 4.1 0 0 1-.8 7.4Z"></path><path d="m8.2 18.5-1 3.2M12 18.5l-1 3.2M15.8 18.5l-1 3.2"></path></svg>`,
  storm: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16.2 18.2H7.8a4.6 4.6 0 0 1-.8-9.1 6.2 6.2 0 0 1 11.8 1.7 4.1 4.1 0 0 1-.8 7.4Z"></path><path d="m12 14-2.2 3.4h2.6l-2.2 3.4"></path></svg>`,
  snow: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16.2 18.2H7.8a4.6 4.6 0 0 1-.8-9.1 6.2 6.2 0 0 1 11.8 1.7 4.1 4.1 0 0 1-.8 7.4Z"></path><path d="m12 15-1 2.2h2l-1 2.2M9 17h6M12 9v2.4M9.6 11.2 12 13.2l2.4-2M9.6 13.2 12 15.2l2.4-2"></path></svg>`,
  fog: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9h16M4 13h16M4 17h11"></path></svg>`,
};

export function conditionFor(code) {
  const numeric = Number(code);
  return CONDITION_CODES[numeric] ?? { label: "Unknown", icon: "cloud" };
}

export function conditionIcon(icon) {
  return ICONS[icon] ?? ICONS.cloud;
}

export function buildModel(data) {
  const hourly = data.hourly;
  if (!hourly || !Array.isArray(hourly.time) || hourly.time.length === 0) {
    throw new Error("Forecast response has no hourly data");
  }

  const times = hourly.time.map((iso) => new Date(`${iso}+07:00`).getTime());
  const get = (key) => hourly[key] ?? new Array(hourly.time.length).fill(0);

  return {
    times,
    temperature: get("temperature_2m"),
    apparent: get("apparent_temperature"),
    humidity: get("relative_humidity_2m"),
    precipitationProbability: get("precipitation_probability"),
    precipitation: get("precipitation"),
    weatherCode: get("weather_code"),
    windSpeed: get("wind_speed_10m"),
    windDirection: get("wind_direction_10m"),
    windGusts: get("wind_gusts_10m"),
    cloudCover: get("cloud_cover"),
    units: data.hourly_units ?? {},
    location: data,
  };
}

export function fallbackModel() {
  const now = new Date();
  const vm = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const y = vm.getUTCFullYear();
  const m = vm.getUTCMonth();
  const d = vm.getUTCDate();
  const times = [];
  const temperature = [];
  const apparent = [];
  const humidity = [];
  const precipitationProbability = [];
  const precipitation = [];
  const weatherCode = [];
  const windSpeed = [];
  const windDirection = [];
  const windGusts = [];
  const cloudCover = [];

  for (let hour = 0; hour < 48; hour += 1) {
    const when = new Date(Date.UTC(y, m, d, hour, 0, 0));
    times.push(when.getTime());
    const daily = Math.sin(((hour - 9) / 24) * Math.PI * 2);
    temperature.push(28.5 + daily * 2.2 + Math.sin(hour / 3) * 0.4);
    apparent.push(temperature[hour] + 2.4);
    humidity.push(78 + Math.sin(hour / 5) * 5);
    precipitationProbability.push(hour >= 12 && hour <= 16 ? 75 : 10);
    precipitation.push(hour >= 13 && hour <= 15 ? 0.4 : 0);
    weatherCode.push(hour >= 13 && hour <= 15 ? 61 : 2);
    windSpeed.push(24 + Math.sin(hour / 4) * 7);
    windDirection.push(88);
    windGusts.push(windSpeed[hour] * 1.7);
    cloudCover.push(hour >= 12 && hour <= 17 ? 85 : 35);
  }

  return {
    times,
    temperature,
    apparent,
    humidity,
    precipitationProbability,
    precipitation,
    weatherCode,
    windSpeed,
    windDirection,
    windGusts,
    cloudCover,
    units: {},
    location: null,
    fallback: true,
  };
}

export async function fetchForecast() {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(LATITUDE));
  url.searchParams.set("longitude", String(LONGITUDE));
  url.searchParams.set("hourly", HOURLY_VARS);
  url.searchParams.set("forecast_days", "2");
  url.searchParams.set("timezone", TZ);

  const response = await fetch(url.toString(), { headers: { Accept: "application/json" } });
  if (!response.ok) {
    throw new Error(`Open-Meteo responded with ${response.status}`);
  }
  const data = await response.json();
  return buildModel(data);
}

export function currentOffsetHours(model) {
  if (!model.times.length) return 0;
  const start = model.times[0];
  const offset = (Date.now() - start) / 3_600_000;
  return Math.min(24, Math.max(0, offset));
}

function interpolate(values, index) {
  const i0 = Math.max(0, Math.min(values.length - 1, Math.floor(index)));
  const i1 = Math.max(0, Math.min(values.length - 1, i0 + 1));
  const f = Math.max(0, Math.min(1, index - i0));
  return values[i0] * (1 - f) + values[i1] * f;
}

export function stateAt(model, offsetHours, baseIndex = 0) {
  const offset = Math.max(0, Math.min(24, offsetHours));
  const exact = offset + baseIndex;
  const nearest = Math.max(0, Math.min(model.times.length - 1, Math.round(exact)));
  const codeIndex = Math.max(0, Math.min(model.weatherCode.length - 1, nearest));

  const temperature = interpolate(model.temperature, exact);
  const apparent = interpolate(model.apparent, exact);
  const humidity = interpolate(model.humidity, exact);
  const precipitationProbability = interpolate(model.precipitationProbability, exact);
  const precipitation = interpolate(model.precipitation, exact);
  const windSpeed = interpolate(model.windSpeed, exact);
  const windDirection = interpolate(model.windDirection, exact);
  const windGusts = interpolate(model.windGusts, exact);
  const cloudCover = interpolate(model.cloudCover, exact);

  // The forecast occasionally reports "high chance, 0 mm" for showers. Use
  // probability as a minimum so the visual weather is not always dry.
  const rainAmount = Math.max(precipitation, precipitationProbability * 0.008);
  const windIntensity = Math.max(0, windSpeed) / 60;
  const cloudAmount = Math.max(0, Math.min(1, cloudCover / 100));

  return {
    offsetHours: offset,
    timeMs: model.times[nearest],
    temperature,
    apparent,
    humidity,
    precipitationProbability,
    precipitation,
    rainAmount,
    weatherCode: model.weatherCode[codeIndex],
    windSpeed,
    windDirection,
    windGusts,
    cloudCover,
    cloudAmount,
    windIntensity,
  };
}

export function formatVietnamTime(ms) {
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: TZ,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(ms));
}

export function formatVietnamDate(ms) {
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: TZ,
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(ms));
}
