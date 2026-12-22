import axios from "axios";
import type { Condition, WeatherData } from "./weatherSlice";

const geocodingUrl = "https://geocoding-api.open-meteo.com/v1/search";
const forecastUrl = "https://api.open-meteo.com/v1/forecast";

const windDirections = [
  "N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE",
  "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW",
];

// WMO weather code -> [text, WeatherAPI code, WeatherAPI icon number]
const conditions: Record<number, [string, number, number]> = {
  0: ["Clear", 1000, 113],
  1: ["Mainly clear", 1003, 116],
  2: ["Partly cloudy", 1003, 116],
  3: ["Overcast", 1009, 122],
  45: ["Fog", 1135, 248],
  48: ["Freezing fog", 1147, 260],
  51: ["Light drizzle", 1153, 266],
  53: ["Drizzle", 1153, 266],
  55: ["Heavy drizzle", 1153, 266],
  56: ["Freezing drizzle", 1168, 281],
  57: ["Heavy freezing drizzle", 1171, 284],
  61: ["Light rain", 1183, 296],
  63: ["Moderate rain", 1189, 302],
  65: ["Heavy rain", 1195, 308],
  66: ["Light freezing rain", 1198, 311],
  67: ["Heavy freezing rain", 1201, 314],
  71: ["Light snow", 1213, 326],
  73: ["Moderate snow", 1219, 332],
  75: ["Heavy snow", 1225, 338],
  77: ["Snow grains", 1213, 326],
  80: ["Light rain shower", 1240, 353],
  81: ["Rain shower", 1243, 356],
  82: ["Violent rain shower", 1246, 359],
  85: ["Light snow showers", 1255, 368],
  86: ["Heavy snow showers", 1258, 371],
  95: ["Thunderstorm", 1276, 389],
  96: ["Thunderstorm with hail", 1276, 389],
  99: ["Thunderstorm with heavy hail", 1276, 389],
};

const toCondition = (wmoCode: number, isDay: boolean): Condition => {
  const [text, code, icon] = conditions[wmoCode] ?? ["Unknown", 1009, 122];
  return {
    text: wmoCode === 0 && isDay ? "Sunny" : text,
    code,
    icon: `//cdn.weatherapi.com/weather/64x64/${isDay ? "day" : "night"}/${icon}.png`,
  };
};

const toFahrenheit = (celsius: number) =>
  Math.round((celsius * 1.8 + 32) * 10) / 10;

const toKilometres = (metres: number | null | undefined) =>
  Math.round((metres ?? 0) / 1000);

const toWindDirection = (degrees: number) =>
  windDirections[Math.round(degrees / 22.5) % 16];

const average = (values: number[]) =>
  Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10;

/** Open-Meteo needs no API key. Its answer is reshaped to the WeatherAPI format the screens use. */
export const fetchOpenMeteoWeather = async (city: string): Promise<WeatherData> => {
  const { data: search } = await axios.get(geocodingUrl, {
    params: { name: city.trim(), count: 1, language: "en" },
  });
  const place = search.results?.[0];
  if (!place) {
    throw new Error("No matching location found.");
  }

  const { data } = await axios.get(forecastUrl, {
    params: {
      latitude: place.latitude,
      longitude: place.longitude,
      timezone: "auto",
      forecast_days: 3,
      current:
        "temperature_2m,apparent_temperature,relative_humidity_2m,is_day,precipitation,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,visibility",
      hourly:
        "temperature_2m,apparent_temperature,relative_humidity_2m,is_day,precipitation,precipitation_probability,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,visibility,uv_index",
      daily:
        "weather_code,temperature_2m_max,temperature_2m_min,wind_speed_10m_max,precipitation_sum,snowfall_sum,precipitation_probability_max,uv_index_max",
    },
  });

  const { current, hourly, daily } = data;
  const toEpoch = (localTime: string) =>
    Date.parse(`${localTime}Z`) / 1000 - data.utc_offset_seconds;
  const toLocalTime = (time: string) => time.replace("T", " ");

  const hours = hourly.time.map((time: string, i: number) => ({
    time: toLocalTime(time),
    temp_c: hourly.temperature_2m[i],
    temp_f: toFahrenheit(hourly.temperature_2m[i]),
    condition: toCondition(hourly.weather_code[i], hourly.is_day[i] === 1),
    wind_kph: hourly.wind_speed_10m[i],
    wind_dir: toWindDirection(hourly.wind_direction_10m[i]),
    pressure_mb: hourly.pressure_msl[i],
    precip_mm: hourly.precipitation[i],
    humidity: hourly.relative_humidity_2m[i],
    cloud: hourly.cloud_cover[i],
    feelslike_c: hourly.apparent_temperature[i],
    feelslike_f: toFahrenheit(hourly.apparent_temperature[i]),
    chance_of_rain: hourly.precipitation_probability[i] ?? 0,
    vis_km: toKilometres(hourly.visibility[i]),
    gust_kph: hourly.wind_gusts_10m[i],
    uv: hourly.uv_index[i] ?? 0,
  }));

  return {
    location: {
      name: place.name,
      region: place.admin1 ?? "",
      country: place.country ?? "",
      lat: place.latitude,
      lon: place.longitude,
      tz_id: data.timezone,
      localtime: toLocalTime(current.time),
      localtime_epoch: toEpoch(current.time),
    },
    current: {
      cloud: current.cloud_cover,
      condition: toCondition(current.weather_code, current.is_day === 1),
      temp_c: current.temperature_2m,
      temp_f: toFahrenheit(current.temperature_2m),
      feelslike_c: current.apparent_temperature,
      feelslike_f: toFahrenheit(current.apparent_temperature),
      humidity: current.relative_humidity_2m,
      is_day: current.is_day,
      last_updated: toLocalTime(current.time),
      last_updated_epoch: toEpoch(current.time),
      precip_mm: current.precipitation,
      pressure_mb: current.pressure_msl,
      wind_kph: current.wind_speed_10m,
      wind_dir: toWindDirection(current.wind_direction_10m),
      gust_kph: current.wind_gusts_10m,
      uv: daily.uv_index_max[0] ?? 0,
      vis_km: toKilometres(current.visibility),
    },
    forecast: {
      forecastday: daily.time.map((date: string, i: number) => {
        const hour = hours.slice(i * 24, (i + 1) * 24);
        const averageTemp = average(hour.map((h: { temp_c: number }) => h.temp_c));
        const chance = daily.precipitation_probability_max[i] ?? 0;
        const snowfall = daily.snowfall_sum[i] ?? 0;
        return {
          date,
          date_epoch: Date.parse(`${date}T00:00Z`) / 1000,
          day: {
            maxtemp_c: daily.temperature_2m_max[i],
            maxtemp_f: toFahrenheit(daily.temperature_2m_max[i]),
            mintemp_c: daily.temperature_2m_min[i],
            mintemp_f: toFahrenheit(daily.temperature_2m_min[i]),
            avgtemp_c: averageTemp,
            avgtemp_f: toFahrenheit(averageTemp),
            maxwind_kph: daily.wind_speed_10m_max[i],
            totalprecip_mm: daily.precipitation_sum[i],
            totalsnow_cm: snowfall,
            avgvis_km: average(hour.map((h: { vis_km: number }) => h.vis_km)),
            avghumidity: average(hour.map((h: { humidity: number }) => h.humidity)),
            daily_will_it_rain: snowfall === 0 && chance >= 50 ? 1 : 0,
            daily_chance_of_rain: chance,
            daily_will_it_snow: snowfall > 0 ? 1 : 0,
            daily_chance_of_snow: snowfall > 0 ? chance : 0,
            condition: toCondition(daily.weather_code[i], true),
            uv: daily.uv_index_max[i] ?? 0,
          },
          hour,
        };
      }),
    },
  };
};
