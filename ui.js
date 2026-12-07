// ui.js — Интерфейс 4 вкладок, лента городов, шторка дня и настройки

const UI = {
    tabOrder: ['apple', 'gismeteo', 'yandex', 'summary'],
    selectedDayIndex: null,

    init() {
        this.bindEvents();
        this.renderCityChips();
        this.updateDockPill(Core.state.activeTab);
        this.renderCurrentTab();
    },

    bindEvents() {
        // Переключение вкладок в доке
        document.querySelectorAll('.dock-item').forEach(btn => {
            btn.addEventListener('click', () => {
                const tab = btn.dataset.tab;
                if (!tab || tab === Core.state.activeTab) return;
                Core.state.activeTab = tab;
                this.updateDockPill(tab);
                this.renderCurrentTab();
            });
        });

        // Кнопка настроек
        const settingsBtn = document.getElementById('settings-btn');
        if (settingsBtn) {
            settingsBtn.addEventListener('click', () => this.openSettings());
        }

        // Кнопка обновления
        const refreshBtn = document.getElementById('refresh-btn');
        if (refreshBtn) {
            refreshBtn.addEventListener('click', async () => {
                refreshBtn.classList.add('spinning');
                await Core.fetchAllWeather();
                this.renderCurrentTab();
                setTimeout(() => refreshBtn.classList.remove('spinning'), 500);
            });
        }

        // Закрытие модалок по фону или крестику
        document.querySelectorAll('.modal-backdrop, .modal-close').forEach(el => {
            el.addEventListener('click', (e) => {
                if (e.target === el || el.classList.contains('modal-close')) {
                    this.closeModals();
                }
            });
        });

        // Поиск города в настройках
        const searchInput = document.getElementById('city-search-input');
        let searchTimer = null;
        if (searchInput) {
            searchInput.addEventListener('input', (e) => {
                clearTimeout(searchTimer);
                const q = e.target.value.trim();
                const resBox = document.getElementById('city-search-results');
                if (q.length < 2) {
                    if (resBox) resBox.innerHTML = '';
                    return;
                }
                searchTimer = setTimeout(async () => {
                    const list = await Core.searchCities(q);
                    if (!resBox) return;
                    if (!list.length) {
                        resBox.innerHTML = '<div class="search-empty">Ничего не найдено</div>';
                        return;
                    }
                    resBox.innerHTML = list.map((c, idx) => `
                        <button class="search-result-item" data-idx="${idx}">
                            <span>${c.name}</span>
                            <small>${[c.admin1, c.country].filter(Boolean).join(', ')}</small>
                        </button>
                    `).join('');
                    resBox.querySelectorAll('.search-result-item').forEach(btn => {
                        btn.addEventListener('click', async () => {
                            const city = list[Number(btn.dataset.idx)];
                            Core.addCity(city);
                            searchInput.value = '';
                            resBox.innerHTML = '';
                            this.renderCityChips();
                            this.renderSavedCitiesList();
                            await Core.fetchAllWeather();
                            this.renderCurrentTab();
                        });
                    });
                }, 350);
            });
        }

        // Тумблер GPS в настройках
        const gpsBtn = document.getElementById('use-gps-btn');
        if (gpsBtn) {
            gpsBtn.addEventListener('click', async () => {
                await Core.selectLocation('gps');
                this.renderCityChips();
                this.renderSavedCitiesList();
                this.closeModals();
                this.renderCurrentTab();
            });
        }
    },

    updateDockPill(tab) {
        const idx = this.tabOrder.indexOf(tab);
        const pill = document.getElementById('dock-pill');
        document.querySelectorAll('.dock-item').forEach(b => {
            b.classList.toggle('active', b.dataset.tab === tab);
        });
        if (pill && idx >= 0) {
            pill.style.transform = `translateX(${idx * 100}%)`;
        }
    },

    renderCityChips() {
        const container = document.getElementById('city-chips');
        const titleEl = document.getElementById('current-city-name');
        if (!container) return;

        const activeId = Core.state.selectedLocationId;
        const cities = Core.state.savedCities || [];

        if (titleEl) {
            if (activeId === 'gps') {
                titleEl.textContent = Core.state.gpsCityName || 'Текущее место';
            } else {
                const found = cities.find(c => c.id === activeId);
                titleEl.textContent = found ? found.name : 'Город';
            }
        }

        let html = `
            <button class="city-chip ${activeId === 'gps' ? 'active' : ''}" data-loc="gps">
                📍 Рядом
            </button>
        `;

        cities.forEach(city => {
            html += `
                <button class="city-chip ${activeId === city.id ? 'active' : ''}" data-loc="${city.id}">
                    ${city.name}
                </button>
            `;
        });

        container.innerHTML = html;

        container.querySelectorAll('.city-chip').forEach(chip => {
            chip.addEventListener('click', async () => {
                const locId = chip.dataset.loc;
                if (locId === Core.state.selectedLocationId) return;
                await Core.selectLocation(locId);
                this.renderCityChips();
                this.renderCurrentTab();
            });
        });
    },

    renderCurrentTab() {
        const main = document.getElementById('app-content');
        if (!main) return;

        const data = Core.state.weatherData;
        if (!data) {
            main.innerHTML = '<div class="glass-card loading-box">Загрузка прогноза...</div>';
            return;
        }

        this.updateWeatherEffects(data);

        const tab = Core.state.activeTab;
        if (tab === 'summary') {
            main.innerHTML = this.buildSummaryHTML(data);
            if (typeof Charts !== 'undefined' && Charts.initSummaryChart) {
                Charts.initSummaryChart(data);
            }
        } else {
            const serviceData = data[tab];
            main.innerHTML = this.buildServiceHTML(tab, serviceData);
        }

        // Кликабельные дни недели во всех 4 вкладках
        main.querySelectorAll('.day-row[data-day-idx]').forEach(row => {
            row.addEventListener('click', () => {
                const dayIdx = Number(row.dataset.dayIdx);
                this.openDayModal(dayIdx);
            });
        });
    },

    updateWeatherEffects(data) {
        const layer = document.getElementById('weather-particles');
        if (!layer) return;
        const code = data.summary?.current?.code ?? data.apple?.current?.code ?? 0;
        const isSnow = (code >= 71 && code <= 77) || code === 85 || code === 86;
        const isRain = (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95;

        layer.className = 'weather-particles';
        if (isSnow) {
            layer.classList.add('snow-active');
        } else if (isRain) {
            layer.classList.add('rain-active');
        }
    },

    formatTemp(t) {
        if (t === null || t === undefined || Number.isNaN(t)) return '--°';
        const r = Math.round(t);
        return (r > 0 ? `+${r}` : `${r}`) + '°';
    },

    getWeatherMeta(code) {
        if (code === 0) return { icon: '☀️', text: 'Ясно' };
        if (code <= 3) return { icon: '⛅️', text: 'Переменная облачность' };
        if (code <= 48) return { icon: '🌫️', text: 'Туман' };
        if (code <= 57) return { icon: '🌦️', text: 'Морось' };
        if (code <= 67) return { icon: '🌧️', text: 'Дождь' };
        if (code <= 77) return { icon: '❄️', text: 'Снег' };
        if (code <= 82) return { icon: '🌦️', text: 'Ливень' };
        if (code <= 86) return { icon: '🌨️', text: 'Снегопад' };
        return { icon: '⛈️', text: 'Гроза' };
    },

    buildServiceHTML(serviceKey, srv) {
        if (!srv || !srv.current) {
            return '<div class="glass-card">Нет данных по источнику</div>';
        }
        const names = { apple: 'Apple Погода', gismeteo: 'Gismeteo', yandex: 'Яндекс Погода' };
        const meta = this.getWeatherMeta(srv.current.code);

        const hourlyHTML = (srv.hourly || []).slice(0, 24).map(h => {
            const hm = this.getWeatherMeta(h.code);
            return `
                <div class="hour-item">
                    <span class="hour-time">${h.time}</span>
                    <span class="hour-icon">${hm.icon}</span>
                    <span class="hour-pop">${h.pop > 15 ? h.pop + '%' : ''}</span>
                    <span class="hour-temp">${this.formatTemp(h.temp)}</span>
                </div>
            `;
        }).join('');

        const dailyHTML = (srv.daily || []).slice(0, 7).map((d, idx) => {
            const dm = this.getWeatherMeta(d.code);
            return `
                <div class="day-row clickable" data-day-idx="${idx}">
                    <div class="day-name">${d.dayName}</div>
                    <div class="day-cond">
                        <span>${dm.icon}</span>
                        ${d.pop > 15 ? `<small class="pop-badge">${d.pop}%</small>` : ''}
                    </div>
                    <div class="day-temps">
                        <span class="t-min">${this.formatTemp(d.min)}</span>
                        <div class="temp-bar-track"><div class="temp-bar-fill" style="left:${d.barLeft || 15}%;width:${d.barWidth || 60}%"></div></div>
                        <span class="t-max">${this.formatTemp(d.max)}</span>
                    </div>
                </div>
            `;
        }).join('');

        return `
            <div class="hero-card glass-card">
                <div class="service-badge">${names[serviceKey] || serviceKey}</div>
                <div class="hero-temp">${this.formatTemp(srv.current.temp)}</div>
                <div class="hero-desc">${meta.icon} ${meta.text}</div>
                <div class="hero-feels">Ощущается как ${this.formatTemp(srv.current.feels)} • Макс ${this.formatTemp(srv.daily?.[0]?.max)}, Мин ${this.formatTemp(srv.daily?.[0]?.min)}</div>
            </div>

            <div class="glass-card">
                <div class="card-title">Почасовой прогноз</div>
                <div class="hourly-scroll">${hourlyHTML}</div>
            </div>

            <div class="glass-card">
                <div class="card-title">Прогноз на 7 дней <span class="hint-tap">нажмите на день</span></div>
                <div class="daily-list">${dailyHTML}</div>
            </div>

            <div class="metrics-grid">
                <div class="glass-card metric-box">
                    <div class="metric-label">Ветер</div>
                    <div class="metric-val">${srv.current.wind} м/с</div>
                </div>
                <div class="glass-card metric-box">
                    <div class="metric-label">Влажность</div>
                    <div class="metric-val">${srv.current.humidity}%</div>
                </div>
                <div class="glass-card metric-box">
                    <div class="metric-label">Давление</div>
                    <div class="metric-val">${srv.current.pressure} мм</div>
                </div>
                <div class="glass-card metric-box">
                    <div class="metric-label">Осадки</div>
                    <div class="metric-val">${srv.daily?.[0]?.pop ?? 0}%</div>
                </div>
            </div>
        `;
    },

    buildSummaryHTML(data) {
        const sum = data.summary;
        if (!sum) return '<div class="glass-card">Сводка формируется...</div>';

        const meta = this.getWeatherMeta(sum.current.code);
        const diffs = sum.diffs || [];

        const diffsHTML = diffs.map(item => `
            <div class="diff-row">
                <span class="diff-srv">${item.label}</span>
                <span class="diff-temp">${this.formatTemp(item.temp)}</span>
                <span class="diff-badge ${item.delta > 0 ? 'warm' : item.delta < 0 ? 'cold' : 'exact'}">
                    ${item.note}
                </span>
            </div>
        `).join('');

        const dailyHTML = (sum.daily || []).slice(0, 7).map((d, idx) => {
            const dm = this.getWeatherMeta(d.code);
            return `
                <div class="day-row clickable" data-day-idx="${idx}">
                    <div class="day-name">${d.dayName}</div>
                    <div class="day-cond">
                        <span>${dm.icon}</span>
                        ${d.pop > 15 ? `<small class="pop-badge">${d.pop}%</small>` : ''}
                    </div>
                    <div class="day-mini-compare">
                        <span title="Apple"> ${this.formatTemp(d.byService?.apple)}</span>
                        <span title="Gismeteo">G ${this.formatTemp(d.byService?.gismeteo)}</span>
                        <span title="Яндекс">Я ${this.formatTemp(d.byService?.yandex)}</span>
                    </div>
                    <div class="day-temps compact">
                        <span class="t-min">${this.formatTemp(d.min)}</span>
                        <span class="t-max">${this.formatTemp(d.max)}</span>
                    </div>
                </div>
            `;
        }).join('');

        return `
            <div class="hero-card glass-card summary-hero">
                <div class="service-badge">Консенсус 3 сервисов • Точность ${sum.confidence || 88}%</div>
                <div class="hero-temp">${this.formatTemp(sum.current.temp)}</div>
                <div class="hero-desc">${meta.icon} ${meta.text}</div>
                <div class="hero-feels">Среднее ощущение ${this.formatTemp(sum.current.feels)} • Разброс ${this.formatTemp(sum.current.minTemp)}…${this.formatTemp(sum.current.maxTemp)}</div>
            </div>

            <div class="glass-card">
                <div class="card-title">Отклонения от среднего сейчас</div>
                <div class="diffs-list">${diffsHTML}</div>
            </div>

            <div class="glass-card" id="summary-chart-card">
                <div class="card-title-row">
                    <span class="card-title">Сравнение на 24 часа</span>
                    <div class="chart-pills" id="chart-metric-pills">
                        <button class="chart-pill active" data-metric="temp">Темп °</button>
                        <button class="chart-pill" data-metric="pop">Осадки %</button>
                        <button class="chart-pill" data-metric="wind">Ветер</button>
                    </div>
                </div>
                <div id="summary-chart-container"></div>
            </div>

            <div class="glass-card">
                <div class="card-title">Сводка на 7 дней <span class="hint-tap">детали по клику</span></div>
                <div class="daily-list">${dailyHTML}</div>
            </div>
        `;
    },

    openDayModal(dayIdx) {
        const modal = document.getElementById('day-detail-modal');
        const body = document.getElementById('day-detail-body');
        const data = Core.state.weatherData;
        if (!modal || !body || !data) return;

        const tab = Core.state.activeTab;
        const source = tab === 'summary' ? data.summary : data[tab];
        const day = source?.daily?.[dayIdx];
        if (!day) return;

        const dm = this.getWeatherMeta(day.code);
        const aDay = data.apple?.daily?.[dayIdx];
        const gDay = data.gismeteo?.daily?.[dayIdx];
        const yDay = data.yandex?.daily?.[dayIdx];

        const compareBlock = `
            <div class="modal-compare-grid">
                <div class="modal-srv-card">
                    <small>Apple</small>
                    <strong>${this.formatTemp(aDay?.min)} … ${this.formatTemp(aDay?.max)}</strong>
                    <span>Осадки: ${aDay?.pop ?? 0}%</span>
                </div>
                <div class="modal-srv-card">
                    <small>Gismeteo</small>
                    <strong>${this.formatTemp(gDay?.min)} … ${this.formatTemp(gDay?.max)}</strong>
                    <span>Осадки: ${gDay?.pop ?? 0}%</span>
                </div>
                <div class="modal-srv-card">
                    <small>Яндекс</small>
                    <strong>${this.formatTemp(yDay?.min)} … ${this.formatTemp(yDay?.max)}</strong>
                    <span>Осадки: ${yDay?.pop ?? 0}%</span>
                </div>
            </div>
        `;

        const dayHours = (source.hourlyByDay && source.hourlyByDay[dayIdx]) || [];
        const miniHoursHTML = dayHours.map(h => `
            <div class="hour-item">
                <span class="hour-time">${h.time}</span>
                <span class="hour-icon">${this.getWeatherMeta(h.code).icon}</span>
                <span class="hour-pop">${h.pop > 15 ? h.pop + '%' : ''}</span>
                <span class="hour-temp">${this.formatTemp(h.temp)}</span>
            </div>
        `).join('');

        body.innerHTML = `
            <div class="modal-day-header">
                <h3>${day.fullDate || day.dayName}</h3>
                <div class="modal-day-sub">${dm.icon} ${dm.text} • ${this.formatTemp(day.min)} … ${this.formatTemp(day.max)}</div>
            </div>
            ${compareBlock}
            ${miniHoursHTML ? `<div class="card-title" style="margin-top:14px">Почасовой ход суток</div><div class="hourly-scroll">${miniHoursHTML}</div>` : ''}
            <div class="metrics-grid" style="margin-top:14px">
                <div class="glass-card metric-box">
                    <div class="metric-label">Макс. ветер</div>
                    <div class="metric-val">${day.windMax ?? '--'} м/с</div>
                </div>
                <div class="glass-card metric-box">
                    <div class="metric-label">Вероятность осадков</div>
                    <div class="metric-val">${day.pop ?? 0}%</div>
                </div>
            </div>
        `;

        modal.classList.add('open');
    },

    openSettings() {
        const modal = document.getElementById('settings-modal');
        if (!modal) return;
        this.renderSavedCitiesList();
        modal.classList.add('open');
    },

    renderSavedCitiesList() {
        const listEl = document.getElementById('saved-cities-list');
        if (!listEl) return;
        const cities = Core.state.savedCities || [];
        const activeId = Core.state.selectedLocationId;

        if (!cities.length) {
            listEl.innerHTML = '<div class="search-empty">Пока нет сохранённых городов</div>';
            return;
        }

        listEl.innerHTML = cities.map(c => `
            <div class="saved-city-row ${activeId === c.id ? 'active' : ''}">
                <button class="saved-city-select" data-id="${c.id}">
                    <span>${c.name}</span>
                    <small>${c.country || ''}</small>
                </button>
                <button class="saved-city-del" data-del="${c.id}" title="Удалить">✕</button>
            </div>
        `).join('');

        listEl.querySelectorAll('.saved-city-select').forEach(btn => {
            btn.addEventListener('click', async () => {
                await Core.selectLocation(btn.dataset.id);
                this.renderCityChips();
                this.renderSavedCitiesList();
                this.closeModals();
                this.renderCurrentTab();
            });
        });

        listEl.querySelectorAll('.saved-city-del').forEach(btn => {
            btn.addEventListener('click', async () => {
                Core.removeCity(btn.dataset.del);
                this.renderCityChips();
                this.renderSavedCitiesList();
                await Core.fetchAllWeather();
                this.renderCurrentTab();
            });
        });
    },

    closeModals() {
        document.querySelectorAll('.modal-backdrop').forEach(m => m.classList.remove('open'));
    }
};

document.addEventListener('DOMContentLoaded', async () => {
    if (typeof Core !== 'undefined') {
        await Core.init();
        UI.init();
    }
});
