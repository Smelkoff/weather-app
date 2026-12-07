function renderCitiesBar() {
  const bar = document.getElementById('cities-bar');
  bar.innerHTML = STATE.cities.map(c =>
    `<div class="chip ${c.id===STATE.activeId?'active':''}" onclick="selectCity('${c.id}')">${c.gps?'📍 ':''}${c.name}</div>`
  ).join('');
}

window.selectCity = async function(id) {
  STATE.activeId = id;
  saveCities();
  renderCitiesBar();
  await loadWeather();
};

function renderServiceView(key) {
  const d = STATE.data[key];
  const cur = d.current;
  const [desc, ico, fx] = wmoInfo(cur.weather_code);
  STATE.fxType = fx;
  const dMin = Math.round(d.daily.temperature_2m_min[0]);
  const dMax = Math.round(d.daily.temperature_2m_max[0]);
  const hIdx = new Date().getHours();

  let hourlyHtml = '';
  for (let i = hIdx; i < Math.min(hIdx + 24, d.hourly.time.length); i++) {
    const hr = d.hourly.time[i].slice(11,16);
    const [, hIco] = wmoInfo(d.hourly.weather_code[i]);
    const pop = d.hourly.precipitation_probability[i];
    hourlyHtml += `<div class="h-item">
      <span style="color:var(--muted)">${i===hIdx?'Сейчас':hr}</span>
      <span style="font-size:20px">${hIco}</span>
      <span style="font-size:11px;color:#7dd3fc;height:14px">${pop>15?pop+'%':''}</span>
      <b>${fmtT(d.hourly.temperature_2m[i])}</b>
    </div>`;
  }

  const allMin = Math.min(...d.daily.temperature_2m_min);
  const allMax = Math.max(...d.daily.temperature_2m_max);
  const span = Math.max(1, allMax - allMin);

  let dailyHtml = '';
  for (let i = 0; i < 7; i++) {
    const dt = new Date(d.daily.time[i]);
    const name = i === 0 ? 'Сегодня' : dt.toLocaleDateString('ru-RU',{weekday:'short',day:'numeric',month:'short'});
    const [, dIco] = wmoInfo(d.daily.weather_code[i]);
    const pop = d.daily.precipitation_probability_max[i];
    const mn = Math.round(d.daily.temperature_2m_min[i]);
    const mx = Math.round(d.daily.temperature_2m_max[i]);
    const left = ((mn - allMin) / span) * 100;
    const width = Math.max(8, ((mx - mn) / span) * 100);
    dailyHtml += `<div class="day-row" onclick="openDaySheet(${i}, '${key}')">
      <div class="day-name">${name}</div>
      <div class="day-ico">${dIco}</div>
      <div class="day-pop">${pop>10?pop+'%':''}</div>
      <div class="day-bar-wrap">
        <span class="t-min">${fmtT(mn)}</span>
        <div class="bar-bg"><div class="bar-fill" style="left:${left}%;width:${width}%"></div></div>
        <span class="t-max">${fmtT(mx)}</span>
      </div>
    </div>`;
  }

  return `
    <div class="hero">
      <div class="hero-temp">${fmtT(cur.temperature_2m)}</div>
      <div class="hero-desc">${ico} ${desc}</div>
      <div class="hero-hl">Макс. ${fmtT(dMax)}, мин. ${fmtT(dMin)} • Ощущается ${fmtT(cur.apparent_temperature)}</div>
    </div>
    <div class="card">
      <div class="sec-title"><span>Почасовой прогноз (24 ч)</span></div>
      <div class="hourly-row">${hourlyHtml}</div>
    </div>
    <div class="card">
      <div class="sec-title"><span>Прогноз на 7 дней</span><span>Нажмите на день ↗</span></div>
      ${dailyHtml}
    </div>
    <div class="grid-2">
      <div class="stat-box"><div class="stat-lbl">Ветер</div><div class="stat-val">${cur.wind_speed_10m.toFixed(1)} м/с</div></div>
      <div class="stat-box"><div class="stat-lbl">Влажность</div><div class="stat-val">${cur.relative_humidity_2m}%</div></div>
      <div class="stat-box"><div class="stat-lbl">Давление</div><div class="stat-val">${Math.round(cur.surface_pressure*0.75006)} мм</div></div>
      <div class="stat-box"><div class="stat-lbl">Модель</div><div class="stat-val" style="font-size:15px">${MODELS[key].id.split('_')[0].toUpperCase()}</div></div>
    </div>`;
}

function buildChartSvg(hIdx) {
  const keys = ['apple','gismeteo','yandex'];
  const field = STATE.metric === 'temp' ? 'temperature_2m' : (STATE.metric === 'pop' ? 'precipitation_probability' : 'wind_speed_10m');
  const len = 24;
  const series = {};
  keys.forEach(k => series[k] = STATE.data[k].hourly[field].slice(hIdx, hIdx + len));
  const avgS = Array.from({length:len}, (_,i) => avg(keys.map(k => series[k][i])));

  const allVals = [...avgS, ...series.apple, ...series.gismeteo, ...series.yandex];
  const minV = Math.min(...allVals) - (STATE.metric==='temp'?1:0);
  const maxV = Math.max(...allVals) + (STATE.metric==='temp'?1:5);
  const rng = Math.max(1, maxV - minV);
  const W = 320, H = 120;

  const toPath = arr => arr.map((v, i) => {
    const x = (i / (len - 1)) * W;
    const y = H - 12 - ((v - minV) / rng) * (H - 24);
    return `${i===0?'M':'L'}${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');

  window._chartMeta = { hIdx, len, series, avgS, W, H };

  return `<svg id="sum-svg" viewBox="0 0 ${W} ${H}" style="width:100%;height:130px;overflow:visible;touch-action:pan-y" onpointermove="scrubChart(event)" onpointerdown="scrubChart(event)">
    <path d="${toPath(series.apple)}" fill="none" stroke="#38bdf8" stroke-width="1.6" stroke-dasharray="4,3" opacity=".85"/>
    <path d="${toPath(series.gismeteo)}" fill="none" stroke="#34d399" stroke-width="1.6" stroke-dasharray="4,3" opacity=".85"/>
    <path d="${toPath(series.yandex)}" fill="none" stroke="#fbbf24" stroke-width="1.6" stroke-dasharray="4,3" opacity=".85"/>
    <path d="${toPath(avgS)}" fill="none" stroke="#ffffff" stroke-width="2.8" stroke-linecap="round"/>
    <line id="scrub-line" x1="0" y1="0" x2="0" y2="${H}" stroke="rgba(255,255,255,.6)" stroke-width="1.5" visibility="hidden"/>
  </svg>`;
}

window.scrubChart = function(e) {
  const m = window._chartMeta; if (!m) return;
  const svg = document.getElementById('sum-svg');
  const rect = svg.getBoundingClientRect();
  const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
  const idx = Math.round(ratio * (m.len - 1));
  const x = (idx / (m.len - 1)) * m.W;
  const line = document.getElementById('scrub-line');
  line.setAttribute('x1', x); line.setAttribute('x2', x); line.setAttribute('visibility', 'visible');

  const hr = STATE.data.apple.hourly.time[m.hIdx + idx].slice(11,16);
  const unit = STATE.metric === 'temp' ? '°' : (STATE.metric === 'pop' ? '%' : ' м/с');
  const f = v => STATE.metric === 'temp' ? fmtT(v) : Math.round(v) + unit;
  document.getElementById('scrub-val').textContent = `${hr} • Ср: ${f(m.avgS[idx])} (A:${f(m.series.apple[idx])} G:${f(m.series.gismeteo[idx])} Я:${f(m.series.yandex[idx])})`;
};

window.setMetric = function(m) {
  STATE.metric = m;
  render();
};

function renderSummaryView() {
  const keys = ['apple','gismeteo','yandex'];
  const temps = keys.map(k => STATE.data[k].current.temperature_2m);
  const feels = keys.map(k => STATE.data[k].current.apparent_temperature);
  const winds = keys.map(k => STATE.data[k].current.wind_speed_10m);
  const hums = keys.map(k => STATE.data[k].current.relative_humidity_2m);
  const press = keys.map(k => STATE.data[k].current.surface_pressure * 0.75006);

  const avgT = avg(temps);
  const spread = Math.max(...temps) - Math.min(...temps);
  const conf = Math.max(55, Math.min(99, Math.round(100 - spread * 8)));
  const [, , fx] = wmoInfo(STATE.data.apple.current.weather_code);
  STATE.fxType = fx;

  const devRows = keys.map((k, idx) => {
    const diff = temps[idx] - avgT;
    const diffStr = Math.abs(diff) < 0.2 ? 'Точно в среднем' : (diff > 0 ? `+${diff.toFixed(1)}° теплее` : `${diff.toFixed(1)}° холоднее`);
    return `<div class="dev-row">
      <div style="display:flex;align-items:center;gap:8px">
        <span style="width:10px;height:10px;border-radius:50%;background:${MODELS[k].color}"></span>
        <b>${MODELS[k].name}</b>
      </div>
      <div><span style="font-weight:700;margin-right:8px">${fmtT(temps[idx])}</span><span class="badge">${diffStr}</span></div>
    </div>`;
  }).join('');

  const hIdx = new Date().getHours();
  const chartSvg = buildChartSvg(hIdx);

  const allMin = Math.min(...STATE.data.apple.daily.temperature_2m_min);
  const allMax = Math.max(...STATE.data.apple.daily.temperature_2m_max);
  const span = Math.max(1, allMax - allMin);

  let daysHtml = '';
  for (let i = 0; i < 7; i++) {
    const dt = new Date(STATE.data.apple.daily.time[i]);
    const name = i === 0 ? 'Сегодня' : dt.toLocaleDateString('ru-RU',{weekday:'short',day:'numeric',month:'short'});
    const mins = keys.map(k => STATE.data[k].daily.temperature_2m_min[i]);
    const maxs = keys.map(k => STATE.data[k].daily.temperature_2m_max[i]);
    const pops = keys.map(k => STATE.data[k].daily.precipitation_probability_max[i]);
    const mn = Math.round(avg(mins)), mx = Math.round(avg(maxs)), pop = Math.round(avg(pops));
    const [, dIco] = wmoInfo(STATE.data.apple.daily.weather_code[i]);
    const left = ((mn - allMin) / span) * 100;
    const width = Math.max(8, ((mx - mn) / span) * 100);
    daysHtml += `<div class="day-row" onclick="openDaySheet(${i}, 'summary')">
      <div class="day-name">${name}</div>
      <div class="day-ico">${dIco}</div>
      <div class="day-pop">${pop>10?pop+'%':''}</div>
      <div class="day-bar-wrap">
        <span class="t-min">${fmtT(mn)}</span>
        <div class="bar-bg"><div class="bar-fill" style="left:${left}%;width:${width}%"></div></div>
        <span class="t-max">${fmtT(mx)}</span>
      </div>
    </div>`;
  }

  return `
    <div class="hero" style="padding-bottom:12px">
      <div style="font-size:12px;color:#7dd3fc;font-weight:600;margin-bottom:4px">КОНСЕНСУС 3 СЕРВИСОВ • ТОЧНОСТЬ ${conf}%</div>
      <div class="hero-temp">${fmtT(avgT)}</div>
      <div class="hero-hl">Ощущается как ${fmtT(avg(feels))} • Разброс ${spread.toFixed(1)}°</div>
    </div>
    <div class="card">
      <div class="sec-title"><span>Отклонение сервисов сейчас</span></div>
      ${devRows}
    </div>
    <div class="card">
      <div class="sec-title"><span>Сравнение на 24 часа</span><span id="scrub-val" style="color:#fff;font-weight:600">Нажмите на график</span></div>
      <div class="seg-btns">
