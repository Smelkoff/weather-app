const STATE = {
  tab: 'apple',
  metric: 'temp',
  cities: JSON.parse(localStorage.getItem('w3_cities') || '[{"id":"gps","name":"Рядом","gps":true},{"id":"msk","name":"Москва","lat":55.7558,"lon":37.6173},{"id":"spb","name":"Санкт-Петербург","lat":59.9343,"lon":30.3351}]'),
  activeId: localStorage.getItem('w3_active') || 'msk',
  data: null,
  fxType: 'none'
};

const MODELS = {
        apple: { id: 'best_match', name: 'Apple', color: '#38bdf8' },
  gismeteo: { id: 'icon_seamless', name: 'Gismeteo', color: '#34d399' },
  yandex: { id: 'gfs_seamless', name: 'Яндекс', color: '#fbbf24' }
};

const WMO = {
  0:['Ясно','☀️','none'],1:['Преимущ. ясно','🌤️','none'],2:['Перем. облачность','⛅','none'],3:['Пасмурно','☁️','none'],
  45:['Туман','🌫️','none'],48:['Изморозь','🌫️','none'],51:['Морось','🌦️','rain'],53:['Морось','🌦️','rain'],55:['Сильная морось','🌧️','rain'],
  61:['Небольшой дождь','🌦️','rain'],63:['Дождь','🌧️','rain'],65:['Ливень','🌧️','rain'],66:['Ледяной дождь','🌧️','rain'],67:['Ледяной дождь','🌧️','rain'],
  71:['Небольшой снег','🌨️','snow'],73:['Снег','❄️','snow'],75:['Снегопад','❄️','snow'],77:['Снежные зёрна','❄️','snow'],
  80:['Ливневый дождь','🌦️','rain'],81:['Сильный ливень','🌧️','rain'],82:['Шквал с дождём','⛈️','rain'],
  85:['Снежный заряд','🌨️','snow'],86:['Сильный снегопад','❄️','snow'],95:['Гроза','⛈️','rain'],96:['Гроза с градом','⛈️','rain'],99:['Сильная гроза','⛈️','rain']
};

const wmoInfo = c => WMO[c] || ['Облачно','☁️','none'];
const avg = arr => arr.reduce((s, v) => s + v, 0) / arr.length;
const fmtT = v => { const r = Math.round(v); return r > 0 ? `+${r}°` : `${r}°`; };

function makeAppIcon() {
  const c = document.createElement('canvas'); c.width = 180; c.height = 180;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 180, 180);
  g.addColorStop(0, '#0f2350'); g.addColorStop(1, '#2563eb');
  x.fillStyle = g; x.fillRect(0, 0, 180, 180);
  x.fillStyle = '#fbbf24'; x.beginPath(); x.arc(118, 58, 28, 0, Math.PI * 2); x.fill();
  x.fillStyle = 'rgba(255,255,255,0.9)';
  x.beginPath(); x.arc(68, 96, 26, 0, Math.PI * 2); x.arc(96, 88, 32, 0, Math.PI * 2); x.arc(124, 98, 22, 0, Math.PI * 2); x.fill();
  x.fillRect(66, 96, 60, 26);
  ['#fff', '#38bdf8', '#fc3f1d'].forEach((col, i) => {
    x.fillStyle = col; x.beginPath(); x.arc(66 + i * 24, 146, 8, 0, Math.PI * 2); x.fill();
  });
  const el = document.getElementById('app-icon');
  if (el) el.href = c.toDataURL('image/png');
}

function saveCities() {
  localStorage.setItem('w3_cities', JSON.stringify(STATE.cities));
  localStorage.setItem('w3_active', STATE.activeId);
}

async function getCoords() {
  const city = STATE.cities.find(c => c.id === STATE.activeId) || STATE.cities[0];
  if (!city.gps) return { lat: city.lat, lon: city.lon, label: city.name };
  return new Promise(res => {
    if (!navigator.geolocation) return res({ lat: 55.7558, lon: 37.6173, label: 'Москва (нет GPS)' });
    navigator.geolocation.getCurrentPosition(
      p => res({ lat: p.coords.latitude, lon: p.coords.longitude, label: 'Текущее место' }),
      () => res({ lat: 55.7558, lon: 37.6173, label: 'Москва (GPS откл.)' }),
      { timeout: 5000 }
    );
  });
}

async function fetchModel(lat, lon, modelId) {
    const h = 'api.' + 'open-meteo.' + 'com';
  const p = '/v1/forecast?latitude=' + lat + '&longitude=' + lon + '&models=' + modelId;
  const q = '&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,surface_pressure&hourly=temperature_2m,precipitation_probability,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max&wind_speed_unit=ms&timezone=auto&forecast_days=7';
  const url = 'https://' + h + p + q;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

async function loadWeather() {
  document.getElementById('hdr-sub').textContent = 'Обновление моделей...';
  const loc = await getCoords();
  document.getElementById('hdr-city').textContent = loc.label;
  try {
    const [a, g, y] = await Promise.all([
      fetchModel(loc.lat, loc.lon, MODELS.apple.id),
      fetchModel(loc.lat, loc.lon, MODELS.gismeteo.id),
      fetchModel(loc.lat, loc.lon, MODELS.yandex.id)
    ]);
    STATE.data = { apple: a, gismeteo: g, yandex: y };
    const now = new Date();
    document.getElementById('hdr-sub').textContent = `Обновлено в ${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;
    if (window.render) window.render();
  } catch (e) {
    document.getElementById('app-view').innerHTML = `<div class="card">Ошибка загрузки: ${e.message}. Проверьте соединение.</div>`;
  }
}

(function initFx() {
  const c = document.getElementById('fx-canvas'), x = c.getContext('2d');
  let W, H, pts = [];
  const resize = () => { W = c.width = innerWidth; H = c.height = innerHeight; };
  resize(); addEventListener('resize', resize);
  for (let i = 0; i < 65; i++) pts.push({ x: Math.random()*1000, y: Math.random()*1000, s: 1 + Math.random()*2.5, v: 2 + Math.random()*4 });
  function loop() {
    x.clearRect(0, 0, W, H);
    if (STATE.fxType !== 'none') {
      x.fillStyle = 'rgba(255,255,255,0.45)';
      x.strokeStyle = 'rgba(186,230,253,0.35)';
      x.lineWidth = 1.2;
      pts.forEach(p => {
        if (STATE.fxType === 'snow') {
          p.y += p.v * 0.45; p.x += Math.sin(p.y * 0.02) * 0.6;
          x.beginPath(); x.arc(p.x % W, p.y % H, p.s, 0, Math.PI * 2); x.fill();
        } else {
          p.y += p.v * 2.4; p.x -= 0.8;
          x.beginPath(); x.moveTo(p.x % W, p.y % H); x.lineTo((p.x % W) - 3, (p.y % H) + 12); x.stroke();
        }
      });
    }
    requestAnimationFrame(loop);
  }
  loop();
})();
