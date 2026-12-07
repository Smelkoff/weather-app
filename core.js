window.WeatherApp = window.WeatherApp || {};

(function(app) {
  const STORAGE_KEY = 'weather_app_state_v2';

  const DEFAULT_CITIES = [
    { id: 'moscow', name: 'Москва', lat: 55.7558, lon: 37.6173 },
    { id: 'spb', name: 'Санкт-Петербург', lat: 59.9343, lon: 30.3351 }
  ];

  app.MODELS = {
    apple: { key: 'apple', name: 'Apple', model: 'ecmwf_ifs025', color: '#0A84FF' },
    gismeteo: { key: 'gismeteo', name: 'Gismeteo', model: 'icon_seamless', color: '#38BDF8' },
    yandex: { key: 'yandex', name: 'Яндекс', model: 'gfs_seamless', color: '#FFCC00' }
  };

  app.state = {
    activeTab: 'apple',
    metric: 'temp',
    useGps: true,
    activeCityId: 'gps',
    cities: [...DEFAULT_CITIES],
    gpsCoords: null,
    gpsName: 'Текущее место',
    data: null,
    loading: false,
    error: null
  };

  app.loadState = function() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.cities) && parsed.cities.length) {
          app.state.cities = parsed.cities;
        }
        if (parsed.activeCityId) app.state.activeCityId = parsed.activeCityId;
        if (typeof parsed.useGps === 'boolean') app.state.useGps = parsed.useGps;
        if (parsed.activeTab) app.state.activeTab = parsed.activeTab;
      }
    } catch (e) {}
  };

  app.saveState = function() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        cities: app.state.cities,
        activeCityId: app.state.activeCityId,
        useGps: app.state.useGps,
        activeTab: app.state.activeTab
      }));
    } catch (e) {}
  };

  app.getWeatherInfo = function(code, isDay = 1) {
    if (code === 0) return { text: 'Ясно', icon: isDay ? '☀️' : '🌙', type: 'clear' };
    if (code === 1 || code === 2) return { text: 'Малооблачно', icon: isDay ? '🌤️' : '☁️', type: 'clear' };
    if (code === 3) return { text: 'Пасмурно', icon: '☁️', type: 'cloudy' };
    if (code === 45 || code === 48) return { text: 'Туман', icon: '🌫️', type: 'cloudy' };
    if ([51, 53, 55, 56, 57].includes(code)) return { text: 'Морось', icon: '🌦️', type: 'rain' };
    if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return { text: 'Дождь', icon: '🌧️', type: 'rain' };
    if ([71, 73, 75, 77, 85, 86].includes(code)) return { text: 'Снег', icon: '❄️', type: 'snow' };
    if ([95, 96, 99].includes(code)) return { text: 'Гроза', icon: '⛈️', type: 'rain' };
    return { text: 'Облачно', icon: '⛅', type: 'cloudy' };
  };

  app.getCurrentLocation = function() {
    return new Promise((resolve) => {
      if (!navigator.geolocation) {
        resolve({ lat: 55.7558, lon: 37.6173, name: 'Москва (по умолчанию)' });
        return;
      }
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const lat = pos.coords.latitude;
          const lon = pos.coords.longitude;
          let name = 'Моё местоположение';
          try {
            const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&accept-language=ru`);
            if (res.ok) {
              const geo = await res.json();
              const addr = geo.address || {};
              name = addr.city || addr.town || addr.village || addr.state || name;
            }
          } catch (e) {}
          resolve({ lat, lon, name });
        },
        () => {
          const fallback = app.state.cities[0] || DEFAULT_CITIES[0];
          resolve({ lat: fallback.lat, lon: fallback.lon, name: fallback.name });
        },
        { timeout: 6000, maximumAge: 300000 }
      );
    });
  };

  app.searchCity = async function(query) {
    if (!query || query.trim().length < 2) return [];
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query.trim())}&count=6&language=ru&format=json`;
    const res = await fetch(url);
    if (!res.ok) return [];
    const json = await res.json();
    return (json.results || []).map(item => ({
      id: `${item.latitude.toFixed(3)}_${item.longitude.toFixed(3)}`,
      name: item.name,
      region: [item.admin1, item.country].filter(Boolean).join(', '),
      lat: item.latitude,
      lon: item.longitude
    }));
  };

  app.addCity = function(city) {
    if (!app.state.cities.some(c => c.id === city.id)) {
      app.state.cities.push({ id: city.id, name: city.name, lat: city.lat, lon: city.lon });
    }
    app.state.activeCityId = city.id;
    app.saveState();
  };

  app.removeCity = function(id) {
    app.state.cities = app.state.cities.filter(c => c.id !== id);
    if (app.state.activeCityId === id) {
      app.state.activeCityId = app.state.useGps ? 'gps' : (app.state.cities[0]?.id || 'gps');
    }
    app.saveState();
  };

  async function fetchModel(lat, lon, modelName) {
    const params = new URLSearchParams({
      latitude: lat,
      longitude: lon,
      models: modelName,
      current: 'temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,surface_pressure,wind_speed_10m,wind_gusts_10m,is_day',
      hourly: 'temperature_2m,apparent_temperature,precipitation_probability,precipitation,weather_code,wind_speed_10m,surface_pressure,relative_humidity_2m',
      daily: 'weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,sunrise,sunset',
      wind_speed_unit: 'ms',
      timezone: 'auto',
      forecast_days: 7
    });
    const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params.toString()}`);
    if (!res.ok) throw new Error('Ошибка сети');
    const raw = await res.json();

    const cur = raw.current || {};
    const h = raw.hourly || {};
    const d = raw.daily || {};

    const hourlyList = (h.time || []).map((t, i) => ({
      time: t,
      hour: t.slice(11, 16),
      date: t.slice(0, 10),
      temp: Math.round(h.temperature_2m?.[i] ?? 0),
      feels: Math.round(h.apparent_temperature?.[i] ?? 0),
      pop: Math.round(h.precipitation_probability?.[i] ?? 0),
      precip: +(h.precipitation?.[i] ?? 0).toFixed(1),
      code: h.weather_code?.[i] ?? 0,
      wind: Math.round(h.wind_speed_10m?.[i] ?? 0),
      pressure: Math.round((h.surface_pressure?.[i] ?? 1013) * 0.750062),
      humidity: Math.round(h.relative_humidity_2m?.[i] ?? 0)
    }));

    const dailyList = (d.time || []).map((dateStr, i) => ({
      date: dateStr,
      code: d.weather_code?.[i] ?? 0,
      tMax: Math.round(d.temperature_2m_max?.[i] ?? 0),
      tMin: Math.round(d.temperature_2m_min?.[i] ?? 0),
      feelsMax: Math.round(d.apparent_temperature_max?.[i] ?? 0),
      feelsMin: Math.round(d.apparent_temperature_min?.[i] ?? 0),
      precipSum: +(d.precipitation_sum?.[i] ?? 0).toFixed(1),
      popMax: Math.round(d.precipitation_probability_max?.[i] ?? 0),
      windMax: Math.round(d.wind_speed_10m_max?.[i] ?? 0),
      gustMax: Math.round(d.wind_gusts_10m_max?.[i] ?? 0),
      sunrise: (d.sunrise?.[i] || '').slice(11, 16),
      sunset: (d.sunset?.[i] || '').slice(11, 16)
    }));

    return {
      current: {
        temp: Math.round(cur.temperature_2m ?? 0),
        tempExact: +(cur.temperature_2m ?? 0).toFixed(1),
        feels: Math.round(cur.apparent_temperature ?? 0),
        humidity: Math.round(cur.relative_humidity_2m ?? 0),
        precip: +(cur.precipitation ?? 0).toFixed(1),
        code: cur.weather_code ?? 0,
        pressure: Math.round((cur.surface_pressure ?? 1013) * 0.750062),
        wind: Math.round(cur.wind_speed_10m ?? 0),
        gusts: Math.round(cur.wind_gusts_10m ?? 0),
        isDay: cur.is_day ?? 1,
        time: cur.time || ''
      },
      hourly: hourlyList,
      daily: dailyList
    };
  }

  function buildSummary(modelsData) {
    const keys = ['apple', 'gismeteo', 'yandex'];
    const list = keys.map(k => modelsData[k]);
    const avg = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;

    const temps = list.map(m => m.current.tempExact);
    const meanTemp = +avg(temps).toFixed(1);
    const minT = Math.min(...temps);
    const maxT = Math.max(...temps);
    const spread = +(maxT - minT).toFixed(1);
    const confidence = Math.max(40, Math.min(99, Math.round(100 - spread * 9)));

    const deviations = keys.map(k => {
      const val = modelsData[k].current.tempExact;
      const diff = +(val - meanTemp).toFixed(1);
      return {
        key: k,
        name: app.MODELS[k].name,
        color: app.MODELS[k].color,
        temp: Math.round(val),
        tempExact: val,
        diff,
        absDiff: Math.abs(diff)
      };
    });

    const curHourIdx = Math.max(0, list[0].hourly.findIndex(item => item.time >= list[0].current.time));
    const hourly24 = [];
    for (let offset = 0; offset < 24; offset++) {
      const idx = curHourIdx + offset;
      if (!list[0].hourly[idx]) break;
      const items = list.map(m => m.hourly[idx]);
      hourly24.push({
        time: items[0].time,
        hour: items[0].hour,
        date: items[0].date,
        avgTemp: +avg(items.map(x => x.temp)).toFixed(1),
        appleTemp: items[0].temp,
        gismeteoTemp: items[1].temp,
        yandexTemp: items[2].temp,
        avgPop: Math.round(avg(items.map(x => x.pop))),
        applePop: items[0].pop,
        gismeteoPop: items[1].pop,
        yandexPop: items[2].pop,
        avgWind: Math.round(avg(items.map(x => x.wind))),
        appleWind: items[0].wind,
        gismeteoWind: items[1].wind,
        yandexWind: items[2].wind
      });
    }

    const daily7 = list[0].daily.map((d0, idx) => {
      const dItems = list.map(m => m.daily[idx] || d0);
      const rainVotes = dItems.filter(x => x.popMax >= 40 || x.precipSum >= 0.5).length;
      return {
        date: d0.date,
        code: dItems[0].code,
        avgMax: Math.round(avg(dItems.map(x => x.tMax))),
        avgMin: Math.round(avg(dItems.map(x => x.tMin))),
        avgFeelsMax: Math.round(avg(dItems.map(x => x.feelsMax))),
        avgFeelsMin: Math.round(avg(dItems.map(x => x.feelsMin))),
        avgPop: Math.round(avg(dItems.map(x => x.popMax))),
        avgPrecip: +avg(dItems.map(x => x.precipSum)).toFixed(1),
        avgWind: Math.round(avg(dItems.map(x => x.windMax))),
        avgGust: Math.round(avg(dItems.map(x => x.gustMax))),
        sunrise: d0.sunrise,
        sunset: d0.sunset,
        rainVotes,
        byService: {
          apple: dItems[0],
          gismeteo: dItems[1],
          yandex: dItems[2]
        }
      };
    });

    return {
      current: {
        temp: Math.round(meanTemp),
        tempExact: meanTemp,
        feels: Math.round(avg(list.map(m => m.current.feels))),
        humidity: Math.round(avg(list.map(m => m.current.humidity))),
        pressure: Math.round(avg(list.map(m => m.current.pressure))),
        wind: Math.round(avg(list.map(m => m.current.wind))),
        gusts: Math.round(avg(list.map(m => m.current.gusts))),
        pop: hourly24[0]?.avgPop ?? 0,
        code: list[0].current.code,
        isDay: list[0].current.isDay,
        minT,
        maxT,
        spread,
        confidence
      },
      deviations,
      hourly24,
      daily7
    };
  }

  app.refreshWeather = async function() {
    app.state.loading = true;
    app.state.error = null;
    if (typeof app.render === 'function') app.render();

    try {
      let target = null;
      if (app.state.activeCityId === 'gps') {
        const loc = await app.getCurrentLocation();
        app.state.gpsCoords = { lat: loc.lat, lon: loc.lon };
        app.state.gpsName = loc.name;
        target = { name: loc.name, lat: loc.lat, lon: loc.lon };
      } else {
        target = app.state.cities.find(c => c.id === app.state.activeCityId) || app.state.cities[0];
      }

      const [apple, gismeteo, yandex] = await Promise.all([
        fetchModel(target.lat, target.lon, app.MODELS.apple.model),
        fetchModel(target.lat, target.lon, app.MODELS.gismeteo.model),
        fetchModel(target.lat, target.lon, app.MODELS.yandex.model)
      ]);

      const modelsData = { apple, gismeteo, yandex };
      app.state.data = {
        locationName: target.name,
        updatedAt: new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }),
        models: modelsData,
        summary: buildSummary(modelsData)
      };
    } catch (err) {
      app.state.error = 'Не удалось загрузить данные. Проверьте подключение к сети.';
    } finally {
      app.state.loading = false;
      if (typeof app.render === 'function') app.render();
    }
  };
})(window.WeatherApp);
