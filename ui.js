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
    hourlyHtml += `<div class="h-item"><span style="color:var(--muted)">${i===hIdx?'Сейчас':hr}</span><span style="font-size:20px">${hIco}</span><span style="font-size:11px;color:#7dd3fc;height:14px">${pop>15?pop+'%':''}</span><b>${fmtT(d.hourly.temperature_2m[i])}</b></div>`;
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
    dailyHtml += `<div class="day-row" onclick="openDaySheet(${i}, '${key}')"><div class="day-name">${name}</div><div class="day-ico">${dIco}</div><div class="day-pop">${pop>10?pop+'%':''}</div><div class="day-bar-wrap"><span class="t-min">${fmtT(mn)}</span><div class="bar-bg"><div class="bar-fill" style="left:${((mn-allMin)/span)*100}%;width:${Math.max(8,((mx-mn)/span)*100)}%"></div></div><span class="t-max">${fmtT(mx)}</span></div></div>`;
  }

  return `<div class="hero"><div class="hero-temp">${fmtT(cur.temperature_2m)}</div><div class="hero-desc">${ico} ${desc}</div><div class="hero-hl">Макс. ${fmtT(dMax)}, мин. ${fmtT(dMin)} • Ощущается ${fmtT(cur.apparent_temperature)}</div></div>
    <div class="card"><div class="sec-title"><span>Почасовой прогноз (24 ч)</span></div><div class="hourly-row">${hourlyHtml}</div></div>
    <div class="card"><div class="sec-title"><span>Прогноз на 7 дней</span><span>Нажмите на день ↗</span></div>${dailyHtml}</div>
    <div class="grid-2"><div class="stat-box"><div class="stat-lbl">Ветер</div><div class="stat-val">${cur.wind_speed_10m.toFixed(1)} м/с</div></div><div class="stat-box"><div class="stat-lbl">Влажность</div><div class="stat-val">${cur.relative_humidity_2m}%</div></div><div class="stat-box"><div class="stat-lbl">Давление</div><div class="stat-val">${Math.round(cur.surface_pressure*0.75006)} мм</div></div><div class="stat-box"><div class="stat-lbl">Модель</div><div class="stat-val" style="font-size:15px">${MODELS[key].id.split('_')[0].toUpperCase()}</div></div></div>`;
}
function renderSummaryView() {
  const keys = ['apple','gismeteo','yandex'];
  const temps = keys.map(k => STATE.data[k].current.temperature_2m);
  const feels = keys.map(k => STATE.data[k].current.apparent_temperature);
  const winds = keys.map(k => STATE.data[k].current.wind_speed_10m);
  const hums = keys.map(k => STATE.data[k].current.relative_humidity_2m);
  const press = keys.map(k => STATE.data[k].current.surface_pressure * 0.75006);
  const avgT = avg(temps), spread = Math.max(...temps) - Math.min(...temps);
  const conf = Math.max(55, Math.min(99, Math.round(100 - spread * 8)));
  STATE.fxType = wmoInfo(STATE.data.apple.current.weather_code)[2];

  const devRows = keys.map((k, idx) => {
    const diff = temps[idx] - avgT;
    const str = Math.abs(diff) < 0.2 ? 'В среднем' : (diff > 0 ? `+${diff.toFixed(1)}° теплее` : `${diff.toFixed(1)}° холоднее`);
    return `<div class="dev-row"><div style="display:flex;align-items:center;gap:8px"><span style="width:10px;height:10px;border-radius:50%;background:${MODELS[k].color}"></span><b>${MODELS[k].name}</b></div><div><b style="margin-right:8px">${fmtT(temps[idx])}</b><span class="badge">${str}</span></div></div>`;
  }).join('');

  const allMin = Math.min(...STATE.data.apple.daily.temperature_2m_min);
  const allMax = Math.max(...STATE.data.apple.daily.temperature_2m_max);
  const span = Math.max(1, allMax - allMin);
  let daysHtml = '';
  for (let i = 0; i < 7; i++) {
    const dt = new Date(STATE.data.apple.daily.time[i]);
    const name = i === 0 ? 'Сегодня' : dt.toLocaleDateString('ru-RU',{weekday:'short',day:'numeric',month:'short'});
    const mn = Math.round(avg(keys.map(k => STATE.data[k].daily.temperature_2m_min[i])));
    const mx = Math.round(avg(keys.map(k => STATE.data[k].daily.temperature_2m_max[i])));
    const pop = Math.round(avg(keys.map(k => STATE.data[k].daily.precipitation_probability_max[i])));
    const [, dIco] = wmoInfo(STATE.data.apple.daily.weather_code[i]);
    daysHtml += `<div class="day-row" onclick="openDaySheet(${i}, 'summary')"><div class="day-name">${name}</div><div class="day-ico">${dIco}</div><div class="day-pop">${pop>10?pop+'%':''}</div><div class="day-bar-wrap"><span class="t-min">${fmtT(mn)}</span><div class="bar-bg"><div class="bar-fill" style="left:${((mn-allMin)/span)*100}%;width:${Math.max(8,((mx-mn)/span)*100)}%"></div></div><span class="t-max">${fmtT(mx)}</span></div></div>`;
  }

  return `<div class="hero" style="padding-bottom:12px"><div style="font-size:12px;color:#7dd3fc;font-weight:600;margin-bottom:4px">КОНСЕНСУС 3 СЕРВИСОВ • ТОЧНОСТЬ ${conf}%</div><div class="hero-temp">${fmtT(avgT)}</div><div class="hero-hl">Ощущается как ${fmtT(avg(feels))} • Разброс ${spread.toFixed(1)}°</div></div>
    <div class="card"><div class="sec-title"><span>Отклонение сервисов сейчас</span></div>${devRows}</div>
    <div class="card"><div class="sec-title"><span>Сравнение на 24 часа</span><span id="scrub-val" style="color:#fff">Нажмите на график</span></div>
      <div class="seg-btns"><button class="seg-btn ${STATE.metric==='temp'?'active':''}" onclick="setMetric('temp')">Темп °</button><button class="seg-btn ${STATE.metric==='pop'?'active':''}" onclick="setMetric('pop')">Осадки %</button><button class="seg-btn ${STATE.metric==='wind'?'active':''}" onclick="setMetric('wind')">Ветер м/с</button></div>
      ${buildChartSvg(new Date().getHours())}</div>
    <div class="card"><div class="sec-title"><span>Сводка по дням недели</span><span>Детали ↗</span></div>${daysHtml}</div>
    <div class="grid-2"><div class="stat-box"><div class="stat-lbl">Ветер</div><div class="stat-val">${avg(winds).toFixed(1)} м/с</div></div><div class="stat-box"><div class="stat-lbl">Влажность</div><div class="stat-val">${Math.round(avg(hums))}%</div></div><div class="stat-box"><div class="stat-lbl">Давление</div><div class="stat-val">${Math.round(avg(press))} мм</div></div><div class="stat-box"><div class="stat-lbl">Согласие</div><div class="stat-val">${conf}%</div></div></div>`;
}

function buildChartSvg(hIdx) {
  const keys = ['apple','gismeteo','yandex'];
  const field = STATE.metric === 'temp' ? 'temperature_2m' : (STATE.metric === 'pop' ? 'precipitation_probability' : 'wind_speed_10m');
  const len = 24, series = {};
  keys.forEach(k => series[k] = STATE.data[k].hourly[field].slice(hIdx, hIdx + len));
  const avgS = Array.from({length:len}, (_,i) => avg(keys.map(k => series[k][i])));
  const allVals = [...avgS, ...series.apple, ...series.gismeteo, ...series.yandex];
  const minV = Math.min(...allVals) - (STATE.metric==='temp'?1:0), maxV = Math.max(...allVals) + (STATE.metric==='temp'?1:5);
  const rng = Math.max(1, maxV - minV), W = 320, H = 120;
  const toPath = arr => arr.map((v, i) => `${i===0?'M':'L'}${((i/(len-1))*W).toFixed(1)},${(H-12-((v-minV)/rng)*(H-24)).toFixed(1)}`).join(' ');
  window._chartMeta = { hIdx, len, series, avgS, W, H };
  return `<svg id="sum-svg" viewBox="0 0 ${W} ${H}" style="width:100%;height:130px;overflow:visible;touch-action:pan-y" onpointermove="scrubChart(event)" onpointerdown="scrubChart(event)">
    <path d="${toPath(series.apple)}" fill="none" stroke="#38bdf8" stroke-width="1.6" stroke-dasharray="4,3"/>
    <path d="${toPath(series.gismeteo)}" fill="none" stroke="#34d399" stroke-width="1.6" stroke-dasharray="4,3"/>
    <path d="${toPath(series.yandex)}" fill="none" stroke="#fbbf24" stroke-width="1.6" stroke-dasharray="4,3"/>
    <path d="${toPath(avgS)}" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/>
    <line id="scrub-line" x1="0" y1="0" x2="0" y2="${H}" stroke="rgba(255,255,255,.6)" stroke-width="1.5" visibility="hidden"/>
  </svg>`;
}
window.scrubChart = function(e) {
  const m = window._chartMeta; if (!m) return;
  const rect = document.getElementById('sum-svg').getBoundingClientRect();
  const idx = Math.round(Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) * (m.len - 1));
  const x = (idx / (m.len - 1)) * m.W;
  const line = document.getElementById('scrub-line');
  line.setAttribute('x1', x); line.setAttribute('x2', x); line.setAttribute('visibility', 'visible');
  const hr = STATE.data.apple.hourly.time[m.hIdx + idx].slice(11,16);
  const f = v => STATE.metric === 'temp' ? fmtT(v) : Math.round(v) + (STATE.metric==='pop'?'%':' м/с');
  document.getElementById('scrub-val').textContent = `${hr} • Ср:${f(m.avgS[idx])} (A:${f(m.series.apple[idx])} G:${f(m.series.gismeteo[idx])} Я:${f(m.series.yandex[idx])})`;
};

window.setMetric = m => { STATE.metric = m; render(); };

window.openDaySheet = function(dayIdx, mode) {
  const keys = ['apple','gismeteo','yandex'], base = mode === 'summary' ? STATE.data.apple : STATE.data[mode];
  const dt = new Date(base.daily.time[dayIdx]);
  const title = dayIdx === 0 ? 'Сегодня' : dt.toLocaleDateString('ru-RU',{weekday:'long',day:'numeric',month:'long'});
  let rows = '';
  for (let h = 0; h < 24; h += 3) {
    const idx = dayIdx * 24 + h, hr = base.hourly.time[idx].slice(11,16);
    if (mode === 'summary') {
      const tAvg = fmtT(avg(keys.map(k => STATE.data[k].hourly.temperature_2m[idx])));
      rows += `<div class="dev-row"><span style="width:48px;color:var(--muted)">${hr}</span><b>Ср: ${tAvg}</b><span style="font-size:12px;color:var(--muted)"> ${fmtT(STATE.data.apple.hourly.temperature_2m[idx])} • G ${fmtT(STATE.data.gismeteo.hourly.temperature_2m[idx])} • Я ${fmtT(STATE.data.yandex.hourly.temperature_2m[idx])}</span></div>`;
    } else {
      const [, ico] = wmoInfo(base.hourly.weather_code[idx]), pop = base.hourly.precipitation_probability[idx];
      rows += `<div class="dev-row"><span style="width:48px;color:var(--muted)">${hr}</span><span>${ico} <b>${fmtT(base.hourly.temperature_2m[idx])}</b></span><span style="font-size:12px;color:#7dd3fc">${pop>10?'💧'+pop+'%':''}</span><span style="font-size:12px;color:var(--muted)">💨 ${base.hourly.wind_speed_10m[idx].toFixed(1)} м/с</span></div>`;
    }
  }
  const cmpBlock = mode === 'summary' ? `<div class="card" style="margin-bottom:12px"><div class="sec-title"><span>Прогноз сервисов на день</span></div>${keys.map(k => `<div class="dev-row"><b>${MODELS[k].name}</b><span>${fmtT(STATE.data[k].daily.temperature_2m_min[dayIdx])} ... <b>${fmtT(STATE.data[k].daily.temperature_2m_max[dayIdx])}</b> • 💧${STATE.data[k].daily.precipitation_probability_max[dayIdx]}%</span></div>`).join('')}</div>` : '';
  document.getElementById('sheet-body').innerHTML = `<div class="sheet-head"><div style="font-size:20px;font-weight:700;text-transform:capitalize">${title}</div><button class="icon-btn" onclick="closeSheet()">✕</button></div>${cmpBlock}<div class="card"><div class="sec-title"><span>Подробно по часам</span></div>${rows}</div>`;
  document.getElementById('sheet-bg').classList.add('open');
};

function openSettings() {
  const listHtml = STATE.cities.map(c => `<div class="dev-row"><span>${c.gps?'📍 ':''}<b>${c.name}</b></span>${c.gps?'<span class="badge">Авто GPS</span>':`<button class="badge" style="border:none;color:#fca5a5;cursor:pointer" onclick="delCity('${c.id}')">Удалить</button>`}</div>`).join('');
  document.getElementById('sheet-body').innerHTML = `<div class="sheet-head"><div style="font-size:20px;font-weight:700">Города и локация</div><button class="icon-btn" onclick="closeSheet()">✕</button></div><div style="margin-bottom:14px"><input class="inp" placeholder="Введите город (Сочи, Казань)..." oninput="searchCity(this.value)"><div id="search-res"></div></div><div class="card"><div class="sec-title"><span>Сохранённые локации</span></div>${listHtml}</div>`;
  document.getElementById('sheet-bg').classList.add('open');
}

let searchTimer;
window.searchCity = function(q) {
  clearTimeout(searchTimer);
  const box = document.getElementById('search-res');
  if (q.trim().length < 2) { box.innerHTML = ''; return; }
  searchTimer = setTimeout(async () => {
    const gUrl = ['https:/', 'https://open-meteo.com', 'v1', 'search?name='].join('/') + encodeURIComponent(q) + '&count=5&language=ru&format=json';
        const gh = 'geocoding-api.' + 'open-meteo.' + 'com';
    const gu = 'https://' + gh + '/v1/search?name=' + encodeURIComponent(q) + '&count=5&language=ru&format=json';
    const r = await fetch(gu);
    const j = await r.json();
    box.innerHTML = !j.results ? '<div style="padding:10px;color:var(--muted)">Ничего не найдено</div>' : j.results.map(it => `<div class="res-item" onclick="addCity('${it.name}',${it.latitude},${it.longitude})"><div><b>${it.name}</b> <span style="font-size:12px;color:var(--muted)">${it.admin1||''} ${it.country||''}</span></div><span class="badge">+ Добавить</span></div>`).join('');
  }, 350);
};

window.addCity = (name, lat, lon) => { const id = 'c_' + Date.now(); STATE.cities.push({ id, name, lat, lon }); STATE.activeId = id; saveCities(); renderCitiesBar(); closeSheet(); loadWeather(); };
window.delCity = id => { STATE.cities = STATE.cities.filter(c => c.id !== id); if (STATE.activeId === id) STATE.activeId = STATE.cities[0].id; saveCities(); renderCitiesBar(); openSettings(); loadWeather(); };
window.closeSheet = () => document.getElementById('sheet-bg').classList.remove('open');
document.getElementById('sheet-bg').onclick = e => { if (e.target.id === 'sheet-bg') closeSheet(); };
document.getElementById('btn-settings').onclick = openSettings;

document.querySelectorAll('.tab-btn').forEach((btn, idx) => {
  btn.onclick = () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('dock-pill').style.transform = `translateX(${idx * 100}%)`;
    STATE.tab = btn.dataset.tab;
    render();
  };
});

window.render = function() {
  if (!STATE.data) return;
  document.getElementById('app-view').innerHTML = STATE.tab === 'summary' ? renderSummaryView() : renderServiceView(STATE.tab);
};

makeAppIcon();
renderCitiesBar();
loadWeather();
