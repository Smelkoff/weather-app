// charts.js — Интерактивные SVG-графики со скраббером и шкала отклонений

window.WeatherCharts = (function() {
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  function buildSmoothPath(pts) {
    if (!pts.length) return '';
    if (pts.length === 1) return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i === 0 ? i : i - 1];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[i + 2 < pts.length ? i + 2 : i + 1];
      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = p1.y + (p2.y - p0.y) / 6;
      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = p2.y - (p3.y - p1.y) / 6;
      d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    }
    return d;
  }

  function renderSummaryChart(containerId, hourlyData, metric = 'temp') {
    const el = document.getElementById(containerId);
    if (!el || !hourlyData || !hourlyData.length) return;

    const hours = hourlyData.slice(0, 24);
    const W = 340, H = 148;
    const padL = 12, padR = 12, padT = 22, padB = 22;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const seriesKeys = metric === 'temp'
      ? ['avgTemp', 'appleTemp', 'gisTemp', 'yaTemp']
      : metric === 'precip'
        ? ['avgPrecip', 'applePrecip', 'gisPrecip', 'yaPrecip']
        : ['avgWind', 'appleWind', 'gisWind', 'yaWind'];

    let allVals = [];
    hours.forEach(h => seriesKeys.forEach(k => {
      if (typeof h[k] === 'number' && !isNaN(h[k])) allVals.push(h[k]);
    }));
    if (!allVals.length) allVals = [0, 10];

    let minV = Math.min(...allVals);
    let maxV = Math.max(...allVals);
    if (metric === 'precip') { minV = 0; maxV = Math.max(100, maxV); }
    else if (metric === 'wind') { minV = 0; maxV = Math.max(10, maxV + 2); }
    else {
      const span = Math.max(4, maxV - minV);
      minV = Math.floor(minV - span * 0.15);
      maxV = Math.ceil(maxV + span * 0.18);
    }
    const range = Math.max(1, maxV - minV);

    const getX = idx => padL + (idx / Math.max(1, hours.length - 1)) * plotW;
    const getY = val => padT + plotH - ((val - minV) / range) * plotH;

    const ptsAvg = hours.map((h, i) => ({ x: getX(i), y: getY(h[seriesKeys[0]]) }));
    const ptsApp = hours.map((h, i) => ({ x: getX(i), y: getY(h[seriesKeys[1]]) }));
    const ptsGis = hours.map((h, i) => ({ x: getX(i), y: getY(h[seriesKeys[2]]) }));
    const ptsYa  = hours.map((h, i) => ({ x: getX(i), y: getY(h[seriesKeys[3]]) }));

    const pathAvg = buildSmoothPath(ptsAvg);
    const areaAvg = `${pathAvg} L ${ptsAvg[ptsAvg.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${ptsAvg[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;

    const unit = metric === 'temp' ? '°' : metric === 'precip' ? '%' : ' м/с';

    let ticksHtml = '';
    [0, 6, 12, 18, 23].forEach(i => {
      if (!hours[i]) return;
      const x = getX(i);
      const label = i === 0 ? 'Сейчас' : hours[i].timeLabel;
      ticksHtml += `<text x="${x.toFixed(1)}" y="${H - 4}" text-anchor="middle" fill="rgba(255,255,255,0.48)" font-size="10" font-family="-apple-system,sans-serif">${esc(label)}</text>`;
    });

    el.innerHTML = `
      <div class="chart-tooltip" id="${containerId}-tip">
        <span class="tip-time">Проведите по графику</span>
        <span class="tip-vals"></span>
      </div>
      <div class="chart-svg-wrap" id="${containerId}-wrap">
        <svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" preserveAspectRatio="none" style="overflow:visible;touch-action:pan-y;">
          <defs>
            <linearGradient id="${containerId}-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="rgba(255,255,255,0.28)"/>
              <stop offset="100%" stop-color="rgba(255,255,255,0.0)"/>
            </linearGradient>
          </defs>
          <line x1="${padL}" y1="${padT}" x2="${W - padR}" y2="${padT}" stroke="rgba(255,255,255,0.08)" stroke-dasharray="3 3"/>
          <line x1="${padL}" y1="${padT + plotH / 2}" x2="${W - padR}" y2="${padT + plotH / 2}" stroke="rgba(255,255,255,0.08)" stroke-dasharray="3 3"/>
          <line x1="${padL}" y1="${padT + plotH}" x2="${W - padR}" y2="${padT + plotH}" stroke="rgba(255,255,255,0.12)"/>

          <path d="${areaAvg}" fill="url(#${containerId}-grad)"/>
          <path d="${buildSmoothPath(ptsApp)}" fill="none" stroke="#60a5fa" stroke-width="1.5" stroke-dasharray="3 3" opacity="0.85"/>
          <path d="${buildSmoothPath(ptsGis)}" fill="none" stroke="#38bdf8" stroke-width="1.5" stroke-dasharray="3 3" opacity="0.85"/>
          <path d="${buildSmoothPath(ptsYa)}"  fill="none" stroke="#facc15" stroke-width="1.5" stroke-dasharray="3 3" opacity="0.85"/>
          <path d="${pathAvg}" fill="none" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round"/>

          ${ticksHtml}

          <line id="${containerId}-cursor" x1="0" y1="${padT - 4}" x2="0" y2="${padT + plotH}" stroke="rgba(255,255,255,0.75)" stroke-width="1.2" opacity="0"/>
          <circle id="${containerId}-dot" cx="0" cy="0" r="4.5" fill="#ffffff" stroke="#0f172a" stroke-width="2" opacity="0"/>
        </svg>
      </div>
      <div class="chart-legend">
        <span><i style="background:#fff"></i>Среднее</span>
        <span><i style="background:#60a5fa"></i>Apple</span>
        <span><i style="background:#38bdf8"></i>Gismeteo</span>
        <span><i style="background:#facc15"></i>Яндекс</span>
      </div>
    `;

    const wrap = document.getElementById(`${containerId}-wrap`);
    const cursor = document.getElementById(`${containerId}-cursor`);
    const dot = document.getElementById(`${containerId}-dot`);
    const tip = document.getElementById(`${containerId}-tip`);

    const updateScrub = clientX => {
      const rect = wrap.getBoundingClientRect();
      const relX = Math.max(0, Math.min(rect.width, clientX - rect.left));
      const idx = Math.round((relX / rect.width) * (hours.length - 1));
      const item = hours[idx];
      if (!item) return;

      const x = getX(idx);
      const y = getY(item[seriesKeys[0]]);
      cursor.setAttribute('x1', x);
      cursor.setAttribute('x2', x);
      cursor.setAttribute('opacity', '1');
      dot.setAttribute('cx', x);
      dot.setAttribute('cy', y);
      dot.setAttribute('opacity', '1');

      const fmt = v => metric === 'temp' ? `${v > 0 ? '+' : ''}${Math.round(v)}°` : `${Math.round(v)}${unit}`;
      tip.querySelector('.tip-time').textContent = idx === 0 ? 'Сейчас' : item.timeLabel;
      tip.querySelector('.tip-vals').innerHTML = `
        <b>Ср: ${fmt(item[seriesKeys[0]])}</b> ·
        <span style="color:#93c5fd"> ${fmt(item[seriesKeys[1]])}</span> ·
        <span style="color:#7dd3fc">G ${fmt(item[seriesKeys[2]])}</span> ·
        <span style="color:#fde047">Я ${fmt(item[seriesKeys[3]])}</span>
      `;
    };

    wrap.addEventListener('pointerdown', e => updateScrub(e.clientX));
    wrap.addEventListener('pointermove', e => { if (e.buttons || e.pointerType === 'touch') updateScrub(e.clientX); });
  }

  function renderDayMiniChart(hours) {
    if (!hours || !hours.length) return '';
    const W = 320, H = 96, padX = 10, padY = 18;
    const temps = hours.map(h => h.temp);
    const minT = Math.min(...temps);
    const maxT = Math.max(...temps);
    const span = Math.max(3, maxT - minT);

    const pts = hours.map((h, i) => ({
      x: padX + (i / Math.max(1, hours.length - 1)) * (W - padX * 2),
      y: padY + (H - padY * 2) - ((h.temp - minT) / span) * (H - padY * 2),
      h
    }));

    const path = buildSmoothPath(pts);
    const area = `${path} L ${pts[pts.length - 1].x.toFixed(1)} ${H - 14} L ${pts[0].x.toFixed(1)} ${H - 14} Z`;

    let labels = '';
    [0, 6, 12, 18, hours.length - 1].forEach(idx => {
      const p = pts[idx];
      if (!p) return;
      const tStr = `${p.h.temp > 0 ? '+' : ''}${Math.round(p.h.temp)}°`;
      labels += `
        <text x="${p.x.toFixed(1)}" y="${Math.max(11, p.y - 6).toFixed(1)}" text-anchor="middle" fill="#fff" font-size="10" font-weight="600">${tStr}</text>
        <text x="${p.x.toFixed(1)}" y="${H - 2}" text-anchor="middle" fill="rgba(255,255,255,0.5)" font-size="9">${esc(p.h.timeLabel)}</text>
      `;
    });

    return `
      <svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" style="overflow:visible;">
        <defs>
          <linearGradient id="dayMiniGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="rgba(96,165,250,0.35)"/>
            <stop offset="100%" stop-color="rgba(96,165,250,0.0)"/>
          </linearGradient>
        </defs>
        <path d="${area}" fill="url(#dayMiniGrad)"/>
        <path d="${path}" fill="none" stroke="#60a5fa" stroke-width="2.4" stroke-linecap="round"/>
        ${labels}
      </svg>
    `;
  }

  function renderDeviationScale(services, avgTemp) {
    if (!services || !services.length) return '';
    const temps = services.map(s => s.temp);
    const minT = Math.min(...temps, avgTemp) - 1;
    const maxT = Math.max(...temps, avgTemp) + 1;
    const span = Math.max(2, maxT - minT);
    const pct = v => Math.max(4, Math.min(96, ((v - minT) / span) * 100));

    const markers = services.map(s => {
      const diff = +(s.temp - avgTemp).toFixed(1);
      const diffLabel = diff === 0 ? 'точно в среднее' : (diff > 0 ? `+${diff}° теплее` : `${diff}° холоднее`);
      return `
        <div class="dev-row">
          <div class="dev-head">
            <span><i class="dot" style="background:${s.color}"></i>${esc(s.name)}</span>
            <b>${s.temp > 0 ? '+' : ''}${Math.round(s.temp)}° <small>(${diffLabel})</small></b>
          </div>
          <div class="dev-track">
            <div class="dev-avg-mark" style="left:${pct(avgTemp).toFixed(1)}%"></div>
            <div class="dev-pin" style="left:${pct(s.temp).toFixed(1)}%;background:${s.color}"></div>
          </div>
        </div>
      `;
    }).join('');

    return `<div class="dev-scale-wrap">${markers}</div>`;
  }

  return { renderSummaryChart, renderDayMiniChart, renderDeviationScale };
})();
