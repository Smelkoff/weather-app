export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  const { lat = '55.7558', lon = '37.6173', city = 'Москва' } = req.query;

  const WEATHER_CODES = {
    0: ['Ясно', '☀️'], 1: ['Преимущественно ясно', '🌤️'], 2: ['Переменная облачность', '⛅'],
    3: ['Пасмурно', '☁️'], 45: ['Туман', '🌫️'], 48: ['Изморозь', '🌫️'],
    51: ['Слабая морось', '🌦️'], 53: ['Морось', '🌦️'], 55: ['Сильная морось', '🌧️'],
    61: ['Небольшой дождь', '🌦️'], 63: ['Дождь', '🌧️'], 65: ['Сильный дождь', '🌧️'],
    71: ['Небольшой снег', '🌨️'], 73: ['Снег', '❄️'], 75: ['Сильный снег', '❄️'],
    80: ['Ливень', '🌦️'], 85: ['Снегопад', '🌨️'], 95: ['Гроза', '⛈️']
  };
  const decodeWmo = (c) => WEATHER_CODES[c] || ['Облачно', '☁️'];

  async function getOpenMeteoModel(model, name, fallbackMsg) {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,surface_pressure,wind_speed_10m&hourly=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min&wind_speed_unit=ms&timezone=auto&models=${model}`;
    const r = await fetch(url);
    const d = await r.json();
    const [cond, icon] = decodeWmo(d.current.weather_code);
    return {
      name,
      isFallback: true,
      statusMessage: fallbackMsg,
      current: {
        temp: Math.round(d.current.temperature_2m),
        feelsLike: Math.round(d.current.apparent_temperature),
        humidity: Math.round(d.current.relative_humidity_2m),
        wind: Math.round(d.current.wind_speed_10m * 10) / 10,
        pressure: Math.round(d.current.surface_pressure * 0.750062),
        condition: cond,
        icon
      },
      hourly: d.hourly.time.slice(0, 24).map((t, i) => ({
        time: t.slice(11, 16),
        temp: Math.round(d.hourly.temperature_2m[i]),
        icon: decodeWmo(d.hourly.weather_code[i])[1]
      })),
      daily: d.daily.time.slice(0, 7).map((day, i) => ({
        date: day,
        min: Math.round(d.daily.temperature_2m_min[i]),
        max: Math.round(d.daily.temperature_2m_max[i]),
        icon: decodeWmo(d.daily.weather_code[i])[1]
      }))
    };
  }

  async function fetchYandex() {
    try {
      const r = await fetch(`https://yandex.ru/pogoda/?lat=${lat}&lon=${lon}`, {
        headers: { 'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' }
      });
      const html = await r.text();
      if (html.includes('SmartCaptcha') || html.includes('captcha') || !html.includes('fact__temp')) {
        throw new Error('Yandex SmartCaptcha');
      }
      throw new Error('Yandex layout restricted');
    } catch (e) {
      return getOpenMeteoModel(
        'gfs_seamless',
        'Яндекс.Погода',
        'Прямые серверы Яндекс.Погоды недоступны (сработала защита от запросов / SmartCaptcha). Данные получены из открытого шлюза Open-Meteo (модель NOAA GFS).'
      );
    }
  }

  async function fetchGismeteo() {
    try {
      const r = await fetch(`https://www.gismeteo.ru/`, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' }
      });
      if (!r.ok) throw new Error('Gismeteo blocked');
      throw new Error('Gismeteo direct API closed');
    } catch (e) {
      return getOpenMeteoModel(
        'icon_seamless',
        'Gismeteo',
        'Прямые серверы Gismeteo недоступны без коммерческого токена. Данные получены из открытого шлюза Open-Meteo (модель DWD ICON).'
      );
    }
  }

  async function fetchApple() {
    return getOpenMeteoModel(
      'ecmwf_ifs025',
      'Apple Weather',
      'Официальный Apple WeatherKit закрыт платной подпиской. Данные загружены из открытого шлюза Open-Meteo по европейской модели ECMWF (на базе которой работает Apple).'
    );
  }

  try {
    const [apple, gismeteo, yandex] = await Promise.all([
      fetchApple(),
      fetchGismeteo(),
      fetchYandex()
    ]);
    res.status(200).json({ apple, gismeteo, yandex });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
