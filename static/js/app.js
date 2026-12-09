/* ═══════════════════════════════════════════════
   Каталог сервисов — SPA
   Таблицы с раскрывающимися строками
   ═══════════════════════════════════════════════ */

const API = '';
let currentView = 'dashboard';
const _drillCache = {};
const LOADER = `<div class="loading-spinner"><div class="loader-ring"><svg class="loader-svg" viewBox="0 0 64 64"><circle class="loader-track" cx="32" cy="32" r="28"/><circle class="loader-arc" cx="32" cy="32" r="28"/><path class="loader-pulse-bg" d="M16 32h6l3-8 7 16 3-8h13"/><path class="loader-pulse" d="M16 32h6l3-8 7 16 3-8h13"/></svg></div></div>`;

// ─── Helpers ───

async function api(path) {
    const res = await fetch(`${API}${path}`);
    return res.json();
}

function $(sel) { return document.querySelector(sel); }
function $$(sel) { return document.querySelectorAll(sel); }

// Права проверяет сервер; здесь только скрываем действия, недоступные читателю.
function isAdmin() { return !!(window.catalogAuth && window.catalogAuth.isAdmin()); }

function getTagClass(tag) {
    const map = { web: 'tag-web', proxy: 'tag-web', api: 'tag-api', gateway: 'tag-api',
        auth: 'tag-api', security: 'tag-api', database: 'tag-database', sql: 'tag-database',
        nosql: 'tag-database', cache: 'tag-cache', 'in-memory': 'tag-cache', mq: 'tag-mq',
        amqp: 'tag-mq', streaming: 'tag-mq', monitoring: 'tag-monitoring', metrics: 'tag-monitoring',
        dashboards: 'tag-monitoring', logs: 'tag-monitoring', alerts: 'tag-monitoring',
        infra: 'tag-infra', 'service-discovery': 'tag-infra', exporter: 'tag-monitoring' };
    return map[tag] || '';
}

function statusIcon(status) {
    if (status === 'passing')
        return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M20 6L9 17l-5-5"/></svg>`;
    if (status === 'warning')
        return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 9v4M12 17h.01"/></svg>`;
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M18 6L6 18M6 6l12 12"/></svg>`;
}

function chevronIcon() {
    return `<svg class="expand-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9l6 6 6-6"/></svg>`;
}

function plural(n, one, few, many) {
    const abs = Math.abs(n) % 100;
    const last = abs % 10;
    if (abs > 10 && abs < 20) return many;
    if (last > 1 && last < 5) return few;
    if (last === 1) return one;
    return many;
}

// ─── Навигация ───

function navigate(view) {
    $$('.nav-item').forEach(n => n.classList.remove('active'));
    const navItem = $(`.nav-item[data-view="${view}"]`);
    if (navItem) navItem.classList.add('active');

    $$('.view').forEach(v => v.classList.remove('active'));
    currentView = view;

    if (view === 'dashboard') renderDashboard();
    else if (view === 'servers') renderServers();
    else if (view === 'services') renderServices();
    else if (view === 'monitoring') renderMonitoring();
    else if (view === 'architecture') renderArchitecture();
    else if (view === 'inventory') renderInventory();
    else if (view === 'owners') renderOwnersMgmt();
    else if (view === 'analytics') renderAnalytics();

    const targetView = $(`#view-${view}`);
    if (targetView) targetView.classList.add('active');

    if (window.innerWidth <= 768) {
        $('#sidebar').classList.remove('open');
    }
}

function toggleSidebar() {
    const sb = $('#sidebar');
    if (window.innerWidth <= 768) {
        sb.classList.toggle('open');
    } else {
        sb.classList.toggle('collapsed');
        document.body.classList.toggle('sidebar-collapsed');
    }
}

let _searchTimer = null;
let _searchVersion = 0;
function onGlobalSearch(val) {
    clearTimeout(_searchTimer);
    const version = ++_searchVersion;
    val = val.trim();
    const dropdown = document.getElementById('searchDropdown');
    if (!val || val.length < 2) {
        if (dropdown) dropdown.style.display = 'none';
        return;
    }
    _searchTimer = setTimeout(async () => {
        const data = await api('/api/search?q=' + encodeURIComponent(val));
        if (version === _searchVersion) renderSearchDropdown(data);
    }, 300);
}

function renderSearchDropdown(data) {
    let dropdown = document.getElementById('searchDropdown');
    if (!dropdown) {
        dropdown = document.createElement('div');
        dropdown.id = 'searchDropdown';
        dropdown.className = 'search-dropdown';
        document.querySelector('.search-global').appendChild(dropdown);
    }
    dropdown.replaceChildren();

    function addGroup(title, items, view, field, name, meta) {
        if (!items?.length) return;
        const heading = document.createElement('div');
        heading.className = 'search-group-title';
        heading.textContent = title;
        dropdown.appendChild(heading);
        items.forEach(item => {
            const row = document.createElement('div');
            row.className = 'search-item';
            const label = document.createElement('span');
            label.className = 'search-item-name';
            label.textContent = name(item);
            row.appendChild(label);
            if (meta) {
                const detail = document.createElement('span');
                detail.className = 'search-item-meta';
                detail.textContent = meta(item);
                row.appendChild(detail);
            }
            row.addEventListener('click', () => globalSearchGo(view, name(item), field));
            dropdown.appendChild(row);
        });
    }

    addGroup('Информационные системы', data.systems, 'servers', 'system_name', s => s);
    addGroup('Владельцы', data.owners, 'servers', 'owner', s => s);
    addGroup('Типы сервисов', data.service_types, 'servers', 'system_service_type', s => s);
    addGroup('Серверы', data.servers, 'servers', 'search', n => n.Node,
        n => n.Address + ' · ' + n.system_name);
    addGroup('Экспортеры', data.services, 'services', 'search', s => s.name,
        s => s.instances + ' экз.');
    if (!dropdown.children.length) {
        const empty = document.createElement('div');
        empty.className = 'search-empty';
        empty.textContent = 'Ничего не найдено';
        dropdown.appendChild(empty);
    }
    dropdown.style.display = 'block';
}

function globalSearchGo(view, query, filterField) {
    clearTimeout(_searchTimer);
    ++_searchVersion;
    document.getElementById('searchDropdown').style.display = 'none';
    document.getElementById('globalSearch').value = '';
    // Store pending filter for after render
    window._pendingFilter = { field: filterField || 'search', value: query };
    navigate(view);
}

// Close dropdown on click outside
document.addEventListener('click', function(e) {
    const dd = document.getElementById('searchDropdown');
    if (dd && !e.target.closest('.search-global')) dd.style.display = 'none';
});

async function refreshData() {
    // Clear drill-down cache on manual refresh
    Object.keys(_drillCache).forEach(k => delete _drillCache[k]);
    if (currentView === 'servers') return applyServerFilters({ preserveExpandedRow: true });
    navigate(currentView);
}

// ═══════════════════════════════════════
// Обзор (Dashboard)
// ═══════════════════════════════════════

async function renderDashboard() {
    const el = $('#view-dashboard');
    el.innerHTML = LOADER;

    const [summary, nodes, services, analytics] = await Promise.all([
        api('/api/health/summary'),
        api('/api/nodes'),
        api('/api/services'),
        api('/api/analytics'),
    ]);
    const isMon = analytics.is_monitoring || {};

    const dcs = {};
    nodes.forEach(n => {
        const dc = n.Datacenter;
        if (!dcs[dc]) dcs[dc] = { total: 0, envs: {} };
        dcs[dc].total++;
        const env = n.Meta.environment || 'unknown';
        dcs[dc].envs[env] = (dcs[dc].envs[env] || 0) + 1;
    });

    el.innerHTML = `
        <h2 class="page-title">Обзор</h2>
        <div class="stats-grid">
            <div class="stat-card accent clickable" onclick="drillDown({})">
                <div class="stat-label">Всего серверов</div>
                <div class="stat-value">${summary.total_nodes}</div>
            </div>
            <div class="stat-card accent clickable" onclick="navigate('monitoring')">
                <div class="stat-label">ИС на мониторинге</div>
                <div class="stat-value">${isMon.monitored_is || 0}<span style="font-size:16px;color:var(--text-muted);font-weight:400"> / ${isMon.total_is || 0}</span></div>
            </div>
            <div class="stat-card passing clickable" onclick="drillDown({status:'passing'})">
                <div class="stat-label">Проверки ОК</div>
                <div class="stat-value">${summary.passing}</div>
            </div>
            <div class="stat-card warning clickable" onclick="drillDown({status:'warning'})">
                <div class="stat-label">Предупреждения</div>
                <div class="stat-value">${summary.warning}</div>
            </div>
            <div class="stat-card critical clickable" onclick="drillDown({status:'critical'})">
                <div class="stat-label">Ошибки</div>
                <div class="stat-value">${summary.critical}</div>
            </div>
        </div>

        <div class="section-title">Серверы по дата-центрам</div>
        <div class="stats-grid" style="margin-bottom:32px">
            ${Object.entries(dcs).map(([dc, data]) => {
                const dcSafe = btoa(unescape(encodeURIComponent(JSON.stringify({dc}))));
                return `
                <div class="stat-card accent clickable" onclick="drillDownB64('${dcSafe}')">
                    <div class="stat-label">${dc}</div>
                    <div class="stat-value">${data.total}</div>
                    <div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap">
                        ${Object.entries(data.envs).map(([env, cnt]) =>
                            '<span class="tag">' + env + ': ' + cnt + '</span>').join('')}
                    </div>
                </div>`;
            }).join('')}
        </div>

        <!-- Drill-down panel -->
        <div id="drillDownPanel" style="display:none"></div>

        <div class="section-title">Обзор экспортеров</div>
        <div class="table-wrapper">
            <table class="data-table">
                <thead>
                    <tr>
                        <th>Экспортер</th>
                        <th>Экземпляры</th>
                        <th>Порты</th>
                        <th>Теги</th>
                    </tr>
                </thead>
                <tbody>
                    ${services.map(s => `
                        <tr onclick="navigate('services')" style="cursor:pointer">
                            <td class="cell-name">${s.name}</td>
                            <td class="cell-mono">${s.instances}</td>
                            <td class="cell-mono">${s.ports.join(', ')}</td>
                            <td>${s.tags.slice(0, 4).map(t => `<span class="tag ${getTagClass(t)}">${t}</span>`).join(' ')}${s.tags.length > 4 ? ` <span class="tag">+${s.tags.length - 4}</span>` : ''}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        </div>
    `;
}

// ═══════════════════════════════════════
// Dashboard Drill-Down (with client cache)
// ═══════════════════════════════════════

function drillDownB64(b64) {
    const filters = JSON.parse(decodeURIComponent(escape(atob(b64))));
    drillDown(filters);
}

async function drillDown(filters) {
    const panel = document.getElementById('drillDownPanel');
    if (!panel) return;

    const key = JSON.stringify(filters);

    // Toggle off if same filter clicked again
    if (panel.style.display !== 'none' && panel.dataset.filter === key) {
        panel.style.display = 'none';
        return;
    }
    panel.dataset.filter = key;
    panel.style.display = 'block';

    let data;
    if (_drillCache[key]) {
        data = _drillCache[key];
    } else {
        panel.innerHTML = LOADER;
        panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        let url = '/api/health/details?';
        if (filters.dc) url += `dc=${encodeURIComponent(filters.dc)}&`;
        if (filters.status) url += `status=${encodeURIComponent(filters.status)}&`;
        if (filters.system_name) url += `system_name=${encodeURIComponent(filters.system_name)}&`;
        data = await api(url);
        _drillCache[key] = data;
    }

    // Build breadcrumbs
    const statusNames = { passing: 'Норма', warning: 'Предупреждения', critical: 'Ошибки' };
    const crumbs = [];
    // Parent crumb (without system_name) — allows going back
    const parentFilters = {};
    if (filters.dc) parentFilters.dc = filters.dc;
    if (filters.status) parentFilters.status = filters.status;

    if (filters.status) {
        const parentB64 = btoa(unescape(encodeURIComponent(JSON.stringify({status: filters.status}))));
        const label = statusNames[filters.status] || filters.status;
        if (filters.system_name || filters.dc) {
            crumbs.push(`<span class="breadcrumb-link" onclick="drillDownB64('${parentB64}')">${label}</span>`);
        } else {
            crumbs.push(`<span class="breadcrumb-current">${label}</span>`);
        }
    }
    if (filters.dc) {
        const dcOnly = Object.assign({}, parentFilters);
        delete dcOnly.system_name;
        const dcB64 = btoa(unescape(encodeURIComponent(JSON.stringify(dcOnly))));
        if (filters.system_name) {
            crumbs.push(`<span class="breadcrumb-link" onclick="drillDownB64('${dcB64}')">ДЦ: ${filters.dc}</span>`);
        } else {
            crumbs.push(`<span class="breadcrumb-current">ДЦ: ${filters.dc}</span>`);
        }
    }
    if (filters.system_name) {
        crumbs.push(`<span class="breadcrumb-current">ИС: ${filters.system_name}</span>`);
    }
    if (crumbs.length === 0) crumbs.push(`<span class="breadcrumb-current">Все серверы</span>`);
    const breadcrumbHtml = crumbs.join('<span class="breadcrumb-sep">/</span>');

    // Collect IS stats
    const isStat = {};
    let totalChecks = 0;
    data.forEach(d => {
        const is = d.system_name || '-';
        if (!isStat[is]) isStat[is] = { servers: 0, checks: 0, passing: 0, warning: 0, critical: 0 };
        isStat[is].servers++;
        d.checks.forEach(c => {
            isStat[is].checks++;
            isStat[is][c.Status]++;
            totalChecks++;
        });
    });

    // Filters for drill-down sub-filter
    const allIS = [...new Set(data.map(d => d.system_name).filter(s => s && s !== '-'))].sort();

    panel.innerHTML = `
        <div class="drilldown-container">
            <div class="drilldown-header">
                <div class="drilldown-title">${breadcrumbHtml}</div>
                <div class="drilldown-summary">
                    ${data.length} ${plural(data.length, 'сервер', 'сервера', 'серверов')}, ${totalChecks} ${plural(totalChecks, 'проверка', 'проверки', 'проверок')}
                </div>
                <button class="btn-icon" onclick="document.getElementById('drillDownPanel').style.display='none'" title="Закрыть" style="margin-left:auto">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12"/></svg>
                </button>
            </div>

            ${allIS.length > 1 ? `
            <div class="drilldown-is-filter">
                <span class="filter-label">ИС</span>
                ${allIS.map(is => {
                    const merged = Object.assign({}, filters, {system_name: is});
                    const safe = btoa(unescape(encodeURIComponent(JSON.stringify(merged))));
                    return `<button class="filter-chip" onclick="drillDownB64('${safe}')">${is}</button>`;
                }).join('')}
            </div>` : ''}

            ${Object.keys(isStat).length > 1 ? `
            <div class="drilldown-is-cards">
                ${Object.entries(isStat).sort((a,b) => b[1].servers - a[1].servers).map(([is, st]) => {
                    const merged = Object.assign({}, filters, {system_name: is});
                    const safe = btoa(unescape(encodeURIComponent(JSON.stringify(merged))));
                    return `
                    <div class="drilldown-is-card clickable" onclick="drillDownB64('${safe}')">
                        <div class="drilldown-is-name">${is}</div>
                        <div class="drilldown-is-stats">
                            <span>${st.servers} ${plural(st.servers, 'сервер', 'сервера', 'серверов')}</span>
                            ${st.passing > 0 ? '<span class="inst-badge inst-passing">' + st.passing + '</span>' : ''}
                            ${st.warning > 0 ? '<span class="inst-badge inst-warning">' + st.warning + '</span>' : ''}
                            ${st.critical > 0 ? '<span class="inst-badge inst-critical">' + st.critical + '</span>' : ''}
                        </div>
                    </div>`;
                }).join('')}
            </div>` : ''}

            <div class="table-wrapper" style="margin-top:12px">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th style="width:32px"></th>
                            <th>Статус</th>
                            <th>Сервер</th>
                            <th>ИС</th>
                            <th>IP</th>
                            <th>ДЦ</th>
                            <th>Среда</th>
                            <th>Проверки</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${data.map((d, i) => {
                            const worst = d.checks.some(c => c.Status === 'critical') ? 'critical'
                                        : d.checks.some(c => c.Status === 'warning') ? 'warning' : 'passing';
                            const ddRowId = `dd-row-${i}`;
                            return `
                            <tr class="expandable-row" onclick="toggleRow('${ddRowId}', this)">
                                <td>${chevronIcon()}</td>
                                <td><span class="status-dot status-${worst}"></span></td>
                                <td class="cell-name">${d.node}</td>
                                <td><span class="badge badge-system">${d.system_name}</span></td>
                                <td class="cell-mono">${d.address}</td>
                                <td><span class="badge badge-dc">${d.datacenter}</span></td>
                                <td><span class="badge badge-env">${d.environment}</span></td>
                                <td class="cell-mono">${d.checks.length}</td>
                            </tr>
                            <tr class="expand-content" id="${ddRowId}">
                                <td colspan="8">
                                    <div class="expand-body">
                                        ${d.checks.map(c => `
                                            <div class="check-item">
                                                <div class="check-status ${c.Status}">${statusIcon(c.Status)}</div>
                                                <div class="check-body">
                                                    <div class="check-name">${c.Name}${c.ServiceName ? ` <span style="color:var(--text-muted);font-weight:400;font-size:12px">(${c.ServiceName})</span>` : ''}</div>
                                                    <div class="check-output">${c.Output || '-'}</div>
                                                </div>
                                            </div>
                                        `).join('')}
                                    </div>
                                </td>
                            </tr>`;
                        }).join('')}
                    </tbody>
                </table>
            </div>
        </div>
    `;
}

// ═══════════════════════════════════════
// Серверы — Таблица с раскрывающимися строками
// ═══════════════════════════════════════

function registrationTime(node) {
    const registration = node.Registration;
    if (!registration || registration.initial_inventory) return 0;
    return Date.parse(registration.first_seen_at) || 0;
}

function registrationDate(node) {
    const timestamp = registrationTime(node);
    return timestamp ? '≈ ' + new Date(timestamp).toLocaleString('ru-RU') : 'Неизвестна';
}

function filterRecentServers(items, days, now = Date.now()) {
    if (!days) return items;
    return items.filter(item => {
        const timestamp = registrationTime(item.node);
        return timestamp > 0 && timestamp <= now && timestamp >= now - Number(days) * 86400000;
    });
}

function bindMissingNodes(panel) {
    const refresh = panel.querySelector('button');
    const status = panel.querySelector('[role="status"]');
    const table = panel.querySelector('.table-wrapper');
    const body = table.querySelector('tbody');
    const formatDate = value => new Date(value).toLocaleString('ru-RU');

    async function load() {
        if (refresh.disabled) return;
        refresh.disabled = true;
        status.textContent = 'Загрузка истории…';
        table.hidden = true;
        try {
            const response = await fetch('/api/missing-nodes');
            if (!response.ok) throw new Error('История недоступна');
            const { events, mode, retention_hours } = await response.json();
            if (mode === 'test') {
                status.textContent = 'История собирается в режиме live.';
                return;
            }
            if (events.length === 0) {
                status.textContent = `За последние ${retention_hours} ч исчезновения не зафиксированы.`;
                return;
            }
            const rows = document.createDocumentFragment();
            for (const event of events) {
                const row = rows.appendChild(document.createElement('tr'));
                for (const value of [
                    event.Node, event.Address, event.cluster, event.Datacenter,
                    formatDate(event.last_seen_at), formatDate(event.missing_at),
                    event.returned_at ? formatDate(event.returned_at) : 'Не обнаружен',
                ]) {
                    row.insertCell().textContent = value || '—';
                }
            }
            body.replaceChildren(rows);
            table.hidden = false;
            status.textContent = 'Время указано в часовом поясе браузера. Исчезновение фиксируется при первой успешной проверке, в которой сервер отсутствует.';
        } catch {
            status.textContent = 'Не удалось загрузить историю исчезновений.';
        } finally {
            refresh.disabled = false;
        }
    }

    panel.addEventListener('toggle', () => {
        if (panel.open) load();
    });
    refresh.addEventListener('click', load);
}

async function renderServers() {
    const el = $('#view-servers');
    el.innerHTML = LOADER;

    const [dcs, envs, owners, systems, serviceTypes] = await Promise.all([
        api('/api/datacenters'),
        api('/api/environments'),
        api('/api/owners_list'),
        api('/api/systems'),
        api('/api/service_types'),
    ]);

    const globalSearch = $('#globalSearch').value || '';

    el.innerHTML = `
        <h2 class="page-title">Серверы <span id="serversCount" class="page-count"></span></h2>
        <details class="missing-nodes">
            <summary>Пропавшие серверы за 72 часа</summary>
            <div class="filter-bar">
                <span class="cell-muted" role="status"></span>
                <button class="btn-export" type="button">Обновить</button>
            </div>
            <div class="table-wrapper" hidden>
                <table class="data-table">
                    <thead><tr>
                        <th scope="col">Сервер</th><th scope="col">IP-адрес</th>
                        <th scope="col">Кластер</th><th scope="col">ДЦ</th>
                        <th scope="col">Последнее наблюдение</th><th scope="col">Обнаружено исчезновение</th>
                        <th scope="col">Возврат обнаружен</th>
                    </tr></thead>
                    <tbody></tbody>
                </table>
            </div>
        </details>
        <div class="filter-bar">
            <div class="filter-group">
                <span class="filter-label">ИС</span>
                <select class="filter-select" id="filterSystem" onchange="applyServerFilters()">
                    <option value="">Все</option>
                    ${systems.map(s => `<option value="${s}">${s}</option>`).join('')}
                </select>
            </div>
            <div class="filter-group">
                <span class="filter-label">ДЦ</span>
                <select class="filter-select" id="filterDc" onchange="applyServerFilters()">
                    <option value="">Все</option>
                    ${dcs.map(d => `<option value="${d}">${d}</option>`).join('')}
                </select>
            </div>
            <div class="filter-group">
                <span class="filter-label">Среда</span>
                <select class="filter-select" id="filterEnv" onchange="applyServerFilters()">
                    <option value="">Все</option>
                    ${envs.map(e => `<option value="${e}">${e}</option>`).join('')}
                </select>
            </div>
            <div class="filter-group">
                <span class="filter-label">Владелец</span>
                <select class="filter-select" id="filterOwner" onchange="applyServerFilters()">
                    <option value="">Все</option>

                </select>
            </div>
            <div class="filter-group">
                <span class="filter-label">Тип сервиса</span>
                <select class="filter-select" id="filterServiceType" onchange="applyServerFilters()">
                    <option value="">Все</option>
                </select>
            </div>
            <div class="filter-group">
                <span class="filter-label">Статус</span>
                <select class="filter-select" id="filterStatus" onchange="applyServerFilters()">
                    <option value="">Все</option>
                    <option value="passing">Норма</option>
                    <option value="warning">Предупреждение</option>
                    <option value="critical">Критичный</option>
                </select>
            </div>
            <input class="filter-search" id="filterServerSearch" placeholder="Поиск серверов..."
                   value="${globalSearch}" oninput="applyServerFilters()">
            <button class="btn-reset" onclick="resetServerFilters()">Сбросить</button>
        </div>
        <div class="filter-bar">
            <div class="filter-group">
                <span class="filter-label">Добавлены</span>
                <select class="filter-select" id="filterRegistration" onchange="applyServerFilters()">
                    <option value="">За всё время</option>
                    <option value="1">За сутки</option>
                    <option value="7">За 7 дней</option>
                    <option value="30">За 30 дней</option>
                </select>
            </div>
            <div class="filter-group">
                <span class="filter-label">Порядок</span>
                <select class="filter-select" id="sortRegistration" onchange="applyServerFilters()">
                    <option value="">По умолчанию</option>
                    <option value="newest">Сначала новые</option>
                    <option value="oldest">Сначала старые</option>
                </select>
            </div>
            <span class="cell-muted">≈ — первое обнаружение каталогом (точность около минуты при непрерывной работе). Для исходных серверов дата регистрации неизвестна.</span>
        </div>
        <div class="table-wrapper" id="serversContainer"></div>
    `;
    bindMissingNodes(el.querySelector('.missing-nodes'));
    const ownerSelect = document.getElementById('filterOwner');
    owners.forEach(owner => ownerSelect.add(new Option(owner, owner)));
    const typeSelect = document.getElementById('filterServiceType');
    serviceTypes.forEach(type => typeSelect.add(new Option(type, type)));
    // Apply pending filter from global search
    if (window._pendingFilter) {
        const pf = window._pendingFilter;
        window._pendingFilter = null;
        if (pf.field === 'system_name') {
            const sel = document.getElementById('filterSystem');
            if (sel) { sel.value = pf.value; }
        } else if (pf.field === 'owner' || pf.field === 'system_service_type') {
            const sel = document.getElementById(pf.field === 'owner' ? 'filterOwner' : 'filterServiceType');
            if (sel) { sel.value = pf.value; }
        } else if (pf.field === 'search') {
            const inp = document.getElementById('filterServerSearch');
            if (inp) { inp.value = pf.value; }
        }
    }
    applyServerFilters();
}

let serverListRequest = 0;

async function applyServerFilters({ preserveExpandedRow = false } = {}) {
    const container = document.getElementById('serversContainer');
    if (!container) return;
    const request = ++serverListRequest;
    if (!preserveExpandedRow || !container.firstElementChild) container.innerHTML = LOADER;

    const dc = document.getElementById('filterDc')?.value || '';
    const env = document.getElementById('filterEnv')?.value || '';
    const team = document.getElementById('filterOwner')?.value || '';
    const serviceType = document.getElementById('filterServiceType')?.value || '';
    const systemName = document.getElementById('filterSystem')?.value || '';
    const search = document.getElementById('filterServerSearch')?.value || '';

    let url = '/api/nodes?';
    if (dc) url += `dc=${encodeURIComponent(dc)}&`;
    if (env) url += `env=${encodeURIComponent(env)}&`;
    if (team) url += `owner=${encodeURIComponent(team)}&`;
    if (serviceType) url += `system_service_type=${encodeURIComponent(serviceType)}&`;
    if (systemName) url += `system_name=${encodeURIComponent(systemName)}&`;
    if (search) url += `search=${encodeURIComponent(search)}&`;

    const nodes = await api(url);
    if (request !== serverListRequest || !container.isConnected) return;

    const allDetails = await Promise.all(nodes.map(n => api(`/api/nodes/${n.Node}`)));
    if (request !== serverListRequest || !container.isConnected) return;

    const statusFilter = document.getElementById('filterStatus')?.value || '';

    // Build filtered list of {node, detail} pairs based on status
    let filtered = allDetails.map((detail, i) => {
        const checks = detail.checks || [];
        const serfCheck = checks.find(c => c.CheckID === 'serfHealth');
        const agentDown = serfCheck?.Status === 'critical';
        const serviceProblem = checks.some(c => c.CheckID !== 'serfHealth'
            && (c.Status === 'critical' || c.Status === 'warning'));
        const status = agentDown ? 'critical' : serviceProblem ? 'warning' : 'passing';
        return { node: nodes[i], detail, status };
    });
    if (statusFilter) {
        filtered = filtered.filter(item => item.status === statusFilter);
    }

    filtered = filterRecentServers(filtered, document.getElementById('filterRegistration')?.value || '');
    const registrationSort = document.getElementById('sortRegistration')?.value;
    if (registrationSort) {
        filtered.sort((a, b) => {
            const left = registrationTime(a.node), right = registrationTime(b.node);
            if (!left || !right) return left ? -1 : right ? 1 : 0;
            return registrationSort === 'newest' ? right - left : left - right;
        });
    }

    const countEl = document.getElementById('serversCount');
    if (countEl) countEl.textContent = filtered.length;

    if (filtered.length === 0) {
        container.innerHTML = `<div class="empty-state"><p>Серверы не найдены</p></div>`;
        return;
    }

    const openRow = preserveExpandedRow ? container.querySelector('.expand-content.open') : null;
    const openNode = openRow?.dataset.node;
    const activeTab = openRow && Array.from(openRow.querySelectorAll('.expand-tabs .tab'))
        .findIndex(tab => tab.classList.contains('active'));

    container.innerHTML = `
        <table class="data-table">
            <colgroup>
                <col class="server-col-toggle">
                <col class="server-col-status">
                <col>
                <col>
                <col class="server-col-address">
                <col class="server-col-dc">
                <col class="server-col-env">
                <col class="server-col-os">
                <col class="server-col-exporters">
                <col class="server-col-registration">
            </colgroup>
            <thead>
                <tr>
                    <th class="server-cell-toggle"></th>
                    <th class="server-cell-status">Статус</th>
                    <th>Сервер</th>
                    <th>ИС</th>
                    <th>IP-адрес</th>
                    <th>Дата-центр</th>
                    <th>Среда</th>
                    <th>ОС</th>
                    <th>Экспортеры</th>
                    <th>Регистрация в Consul</th>
                </tr>
            </thead>
            <tbody>
                ${filtered.map((item, i) => {
                    const node = item.node;
                    const detail = item.detail;
                    const services = detail.services || [];
                    const checks = detail.checks || [];
                    const overallStatus = item.status;
                    const svcChecks = checks.filter(c => c.CheckID !== 'serfHealth');
                    const critCount = svcChecks.filter(c => c.Status === 'critical').length;
                    const warnCount = svcChecks.filter(c => c.Status === 'warning').length;
                    const passCount = svcChecks.filter(c => c.Status === 'passing').length;
                    const rowId = `server-row-${request}-${i}`;

                    return `
                        <tr class="expandable-row" onclick="toggleRow('${rowId}', this)">
                            <td class="server-cell-toggle">${chevronIcon()}</td>
                            <td class="server-cell-status"><span class="status-dot status-${overallStatus} ${overallStatus === 'critical' ? 'status-critical-pulse' : ''}"></span></td>
                            <td class="cell-name" title="${node.Node}">${node.Node}</td>
                            <td title="${node.Meta.system_name || '-'}"><span class="badge badge-system">${node.Meta.system_name || '-'}</span></td>
                            <td class="cell-mono" title="${node.Address}">${node.Address}</td>
                            <td><span class="badge badge-dc">${node.Datacenter}</span></td>
                            <td><span class="badge badge-env">${node.Meta.environment}</span></td>
                            <td class="cell-muted">${node.Meta.os}</td>
                            <td class="cell-mono">${services.length}</td>
                            <td title="Первое обнаружение каталогом; исходная дата регистрации в Consul недоступна">${registrationDate(node)}</td>
                        </tr>
                        <tr class="expand-content" id="${rowId}" data-node="${encodeURIComponent(node.Node)}" data-host="${node.Address}" data-exporters='${JSON.stringify(services.map((s,si) => ({name:s.Service, port:s.Port, idx:si}))).replace(/'/g, "&#39;")}'>
                            <td colspan="10">
                                <div class="expand-body">
                                    <div class="expand-tabs">
                                        <button class="tab active" onclick="event.stopPropagation(); switchExpandTab(this, '${rowId}-overview')">Обзор</button>
                                        <button class="tab" onclick="event.stopPropagation(); switchExpandTab(this, '${rowId}-services')">Экспортеры <span class="tab-count">${services.length}</span></button>
                                        <button class="tab" onclick="event.stopPropagation(); switchExpandTab(this, '${rowId}-health')">Проверки <span class="tab-count">${checks.length}</span></button>
                                        <button class="tab" onclick="event.stopPropagation(); switchExpandTab(this, '${rowId}-network')">Сеть</button>
                                    </div>

                                    <div class="expand-panel active" id="${rowId}-overview">
                                        <div style="margin-bottom:12px;text-align:right">
                                            <button class="btn-export admin-only" style="background:var(--critical);color:#fff;border:none" onclick="event.stopPropagation(); deregisterNode('${node.Node}')">Дерегистрация</button>
                                        </div>
                                        <div class="info-grid">
                                            <div class="info-card">
                                                <div class="info-card-title">Система</div>
                                                <div class="info-row"><span class="info-key">ОС</span><span class="info-value">${node.Meta.os}</span></div>
                                                <div class="info-row"><span class="info-key">Ядро</span><span class="info-value">${node.Meta.kernel}</span></div>
                                                <div class="info-row"><span class="info-key">CPU</span><span class="info-value">${node.Meta.cpu}</span></div>
                                                <div class="info-row"><span class="info-key">RAM</span><span class="info-value">${node.Meta.ram}</span></div>
                                                <div class="info-row"><span class="info-key">Диск</span><span class="info-value">${node.Meta.disk}</span></div>
                                            </div>
                                            <div class="info-card">
                                                <div class="info-card-title">Организация</div>
                                                <div class="info-row"><span class="info-key">Среда</span><span class="info-value">${node.Meta.environment}</span></div>
                                                <div class="info-row"><span class="info-key">Владелец</span><span class="info-value">${node.Meta.system_owner || '-'}</span></div>
                                                <div class="info-row"><span class="info-key">Команда</span><span class="info-value">${node.Meta.team}</span></div>
                                                <div class="info-row"><span class="info-key">Дата-центр</span><span class="info-value">${node.Datacenter}</span></div>
                                                <div class="info-row"><span class="info-key">ИС</span><span class="info-value">${node.Meta.system_name || '-'}</span></div>
                                                <div class="info-row"><span class="info-key">ID узла</span><span class="info-value">${node.ID}</span></div>
                                                <div class="info-row"><span class="info-key">Регистрация в Consul</span><span class="info-value">${registrationDate(node)}</span></div>
                                                <div class="info-row"><span class="info-key">Впервые замечен каталогом</span><span class="info-value">${node.Registration?.first_seen_at ? new Date(node.Registration.first_seen_at).toLocaleString('ru-RU') : 'Нет данных'}</span></div>
                                            </div>
                                            <div class="info-card">
                                                <div class="info-card-title">Состояние</div>
                                                <div class="info-row"><span class="info-key">Норма</span><span class="info-value" style="color:var(--passing)">${passCount}</span></div>
                                                <div class="info-row"><span class="info-key">Предупр.</span><span class="info-value" style="color:var(--warning)">${warnCount}</span></div>
                                                <div class="info-row"><span class="info-key">Критич.</span><span class="info-value" style="color:var(--critical)">${critCount}</span></div>
                                            </div>
                                        </div>
                                        ${services.length > 0 ? `
                                        <div style="margin-top:12px">
                                            <div class="info-card" style="width:100%">
                                                <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
                                                    <div class="info-card-title" style="margin:0">Метрики экспортеров</div>
                                                    <button class="btn-export" onclick="event.stopPropagation(); checkOverviewMetrics('${node.Address}', '${rowId}', ${JSON.stringify(services.map(s => ({name: s.Service, port: s.Port}))).replace(/"/g, '&quot;')})">Проверить</button>
                                                </div>
                                                ${services.map((svc, si) => `
                                                    <div class="info-row">
                                                        <span class="info-key">${svc.Service} :${svc.Port}</span>
                                                        <span class="info-value" id="${rowId}-ov-mc-${si}">—</span>
                                                    </div>
                                                `).join('')}
                                            </div>
                                        </div>` : ''}
                                    </div>

                                    <div class="expand-panel" id="${rowId}-services">
                                        ${services.length === 0 ? '<div class="empty-state"><p>Нет экспортеров</p></div>' :
                                        `<div style="margin-bottom:8px;text-align:right">
                                            <button class="btn-export" onclick="event.stopPropagation(); checkAllMetrics('${node.Address}', '${rowId}')">Проверить все метрики</button>
                                        </div>
                                        <table class="data-table nested-table">
                                            <thead><tr><th>Статус</th><th>Экспортер</th><th>Порт</th><th>Версия</th><th>Теги</th><th>Метрики</th></tr></thead>
                                            <tbody>
                                                ${services.map((svc, si) => {
                                                    return `<tr>
                                                            <td><span id="${rowId}-svc-status-${si}" class="status-dot status-unknown" title="Проверка..."></span></td>
                                                            <td class="cell-name">${svc.Service}</td>
                                                            <td><span class="port-badge">:${svc.Port}</span></td>
                                                            <td class="cell-mono">${svc.Meta?.version || '-'}</td>
                                                            <td>${svc.Tags.slice(0, 5).map(t => `<span class="tag ${getTagClass(t)}">${t}</span>`).join(' ')}</td>
                                                            <td><span id="${rowId}-mc-${si}" class="cell-muted" style="font-size:11px">—</span></td>
                                                        </tr>`;
                                                }).join('')}
                                            </tbody>
                                        </table>`}
                                    </div>

                                    <div class="expand-panel" id="${rowId}-health">
                                        ${checks.map(c => `
                                            <div class="check-item">
                                                <div class="check-status ${c.Status}">${statusIcon(c.Status)}</div>
                                                <div class="check-body">
                                                    <div class="check-name">${c.Name}</div>
                                                    <div class="check-output">${c.Output}</div>
                                                </div>
                                            </div>
                                        `).join('')}
                                    </div>

                                    <div class="expand-panel" id="${rowId}-network">
                                        <div class="info-grid">
                                            <div class="info-card">
                                                <div class="info-card-title">Адреса</div>
                                                <div class="info-row"><span class="info-key">LAN</span><span class="info-value">${node.TaggedAddresses?.lan || node.Address}</span></div>
                                                <div class="info-row"><span class="info-key">WAN</span><span class="info-value">${node.TaggedAddresses?.wan || '-'}</span></div>
                                                <div class="info-row"><span class="info-key">Основной</span><span class="info-value">${node.Address}</span></div>
                                            </div>
                                            <div class="info-card">
                                                <div class="info-card-title">Открытые порты</div>
                                                ${services.map(svc => `
                                                    <div class="info-row"><span class="info-key">${svc.Service}</span><span class="info-value">:${svc.Port}</span></div>
                                                `).join('')}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </td>
                        </tr>`;
                }).join('')}
            </tbody>
        </table>
    `;

    if (openNode) {
        const row = container.querySelector(`.expand-content[data-node="${openNode}"]`);
        if (row) {
            toggleRow(row.id, row.previousElementSibling);
            const tab = row.querySelectorAll('.expand-tabs .tab')[activeTab];
            const panel = row.querySelectorAll('.expand-panel')[activeTab];
            if (tab && panel) switchExpandTab(tab, panel.id);
        }
    }
}

function resetServerFilters() {
    ['filterSystem', 'filterDc', 'filterEnv', 'filterOwner', 'filterServiceType', 'filterStatus', 'filterServerSearch', 'filterRegistration', 'sortRegistration'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });
    applyServerFilters();
}

async function checkExportersAlive(rowId) {
    const row = document.getElementById(rowId);
    if (!row) return;
    const host = row.dataset.host;
    const exporters = JSON.parse(row.dataset.exporters || '[]');
    if (!host || !exporters.length) return;
    checkExportersAliveFor(rowId, host, exporters, 'svc-status');
}

async function checkExportersAliveFor(rowId, host, exporters, prefix) {
    try {
        const resp = await fetch('/api/check-exporters-alive', {
            method: 'POST', headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({ host, exporters: exporters.map(e => ({name: e.name, port: e.port})) })
        });
        const results = await resp.json();
        for (const r of results) {
            const exp = exporters.find(e => e.name === r.name && e.port === r.port);
            if (!exp) continue;
            const dot = document.getElementById(`${rowId}-${prefix}-${exp.idx}`);
            if (dot) {
                dot.className = `status-dot status-${r.alive ? 'passing' : 'critical'}`;
                dot.title = r.alive ? 'Метрики доступны' : 'Метрики недоступны';
            }
        }
    } catch(e) {
        for (const exp of exporters) {
            const dot = document.getElementById(`${rowId}-${prefix}-${exp.idx}`);
            if (dot) { dot.className = 'status-dot status-critical'; dot.title = 'Ошибка проверки'; }
        }
    }
}

async function deregisterNode(nodeName) {
    if (!isAdmin()) return;
    if (!confirm(`Дерегистрировать узел «${nodeName}» из Consul? Это действие необратимо.`)) return;
    try {
        const resp = await fetch(`/api/nodes/${encodeURIComponent(nodeName)}/deregister`, {method: 'POST'});
        const data = await resp.json();
        if (data.ok) {
            alert(`Узел «${nodeName}» успешно дерегистрирован`);
            renderServers();
        } else {
            alert(`Ошибка: ${data.error || 'не удалось дерегистрировать узел'}`);
        }
    } catch (e) {
        alert(`Ошибка сети: ${e.message}`);
    }
}

// ═══════════════════════════════════════
// Экспортеры — Таблица с раскрывающимися строками
// ═══════════════════════════════════════

async function renderServices() {
    const el = $('#view-services');
    el.innerHTML = LOADER;

    const [tags, dcs] = await Promise.all([
        api('/api/tags'),
        api('/api/datacenters'),
    ]);

    const globalSearch = $('#globalSearch').value || '';

    el.innerHTML = `
        <h2 class="page-title">Экспортеры <span id="exportersCount" class="page-count"></span></h2>
        <div class="filter-bar">
            <div class="filter-group">
                <span class="filter-label">ДЦ</span>
                <select class="filter-select" id="filterSvcDc" onchange="applyServiceFilters()">
                    <option value="">Все</option>
                    ${dcs.map(d => `<option value="${d}">${d}</option>`).join('')}
                </select>
            </div>
            <div class="filter-group">
                <span class="filter-label">Тег</span>
                <select class="filter-select" id="filterSvcTag" onchange="applyServiceFilters()">
                    <option value="">Все</option>
                    ${tags.map(t => `<option value="${t}">${t}</option>`).join('')}
                </select>
            </div>
            <input class="filter-search" id="filterSvcSearch" placeholder="Поиск экспортеров..."
                   value="${globalSearch}" oninput="applyServiceFilters()">
            <button class="btn-reset" onclick="resetServiceFilters()">Сбросить</button>
        </div>
        <div class="table-wrapper" id="servicesContainer"></div>
    `;
    applyServiceFilters();
}

async function applyServiceFilters() {
    const container = document.getElementById('servicesContainer');
    if (!container) return;
    container.innerHTML = LOADER;

    const dc = document.getElementById('filterSvcDc')?.value || '';
    const tag = document.getElementById('filterSvcTag')?.value || '';
    const search = document.getElementById('filterSvcSearch')?.value || '';

    let url = '/api/services?';
    if (dc) url += `dc=${encodeURIComponent(dc)}&`;
    if (tag) url += `tag=${encodeURIComponent(tag)}&`;
    if (search) url += `search=${encodeURIComponent(search)}&`;

    const services = await api(url);
    const totalInstances = services.reduce((s, x) => s + (x.instances || 0), 0);
    const countEl = document.getElementById('exportersCount');
    if (countEl) countEl.textContent = services.length + ' / ' + totalInstances + ' экз.';

    if (services.length === 0) {
        container.innerHTML = `<div class="empty-state"><p>Экспортеры не найдены</p></div>`;
        return;
    }

    const allInstances = await Promise.all(services.map(s => api(`/api/services/${s.name}`)));

    container.innerHTML = `
        <table class="data-table">
            <thead>
                <tr>
                    <th style="width:32px"></th>
                    <th>Экспортер</th>
                    <th>Экземпляры</th>
                    <th>Порты</th>
                    <th>Теги</th>
                </tr>
            </thead>
            <tbody>
                ${services.map((svc, i) => {
                    const instances = allInstances[i] || [];
                    const passing = instances.filter(inst => inst.status === 'passing').length;
                    const warning = instances.filter(inst => inst.status === 'warning').length;
                    const critical = instances.filter(inst => inst.status === 'critical').length;
                    const allTags = [...new Set(instances.flatMap(inst => inst.service.Tags))];
                    const meta = instances[0]?.service.Meta || {};
                    const rowId = `svc-row-${i}`;

                    return `
                        <tr class="expandable-row" onclick="toggleRow('${rowId}', this)">
                            <td>${chevronIcon()}</td>
                            <td class="cell-name">${svc.name}</td>
                            <td>
                                <div class="instance-counts">
                                    <span class="inst-total">${svc.instances}</span>
                                    ${passing > 0 ? `<span class="inst-badge inst-passing">${passing}</span>` : ''}
                                    ${warning > 0 ? `<span class="inst-badge inst-warning">${warning}</span>` : ''}
                                    ${critical > 0 ? `<span class="inst-badge inst-critical">${critical}</span>` : ''}
                                </div>
                            </td>
                            <td class="cell-mono">${svc.ports.join(', ')}</td>
                            <td>${svc.tags.slice(0, 4).map(t => `<span class="tag ${getTagClass(t)}">${t}</span>`).join(' ')}${svc.tags.length > 4 ? ` <span class="tag">+${svc.tags.length - 4}</span>` : ''}</td>
                        </tr>
                        <tr class="expand-content" id="${rowId}">
                            <td colspan="5">
                                <div class="expand-body">
                                    <div class="expand-tabs">
                                        <button class="tab active" onclick="event.stopPropagation(); switchExpandTab(this, '${rowId}-instances')">Экземпляры <span class="tab-count">${instances.length}</span></button>
                                        <button class="tab" onclick="event.stopPropagation(); switchExpandTab(this, '${rowId}-health')">Проверки</button>
                                        <button class="tab" onclick="event.stopPropagation(); switchExpandTab(this, '${rowId}-meta')">Метаданные</button>
                                    </div>

                                    <div class="expand-panel active" id="${rowId}-instances">
                                        <table class="data-table nested-table">
                                            <thead><tr>
                                                <th style="width:28px"></th><th>Статус</th><th>Сервер</th><th>IP</th><th>Дата-центр</th><th>Среда</th><th>Порт</th>
                                            </tr></thead>
                                            <tbody>
                                                ${instances.map((inst, j) => {
                                                    const hostId = `${rowId}-host-${j}`;
                                                    return `
                                                    <tr class="expandable-row nested-expandable" onclick="event.stopPropagation(); toggleHostRow('${hostId}', this, '${inst.node.Node}')">
                                                        <td>${chevronIcon()}</td>
                                                        <td><span class="status-dot status-${inst.status}"></span></td>
                                                        <td class="cell-name">${inst.node.Node}</td>
                                                        <td class="cell-mono">${inst.node.Address}</td>
                                                        <td><span class="badge badge-dc">${inst.node.Datacenter}</span></td>
                                                        <td><span class="badge badge-env">${inst.node.Meta.environment}</span></td>
                                                        <td><span class="port-badge">:${inst.service.Port}</span></td>
                                                    </tr>
                                                    <tr class="expand-content nested-expand" id="${hostId}">
                                                        <td colspan="7">
                                                            <div class="expand-body nested-body" id="${hostId}-body">
                                                                ${LOADER}
                                                            </div>
                                                        </td>
                                                    </tr>`;
                                                }).join('')}
                                            </tbody>
                                        </table>
                                    </div>

                                    <div class="expand-panel" id="${rowId}-health">
                                        <div class="health-summary-row">
                                            <span class="health-pill passing">${passing} норма</span>
                                            <span class="health-pill warning">${warning} предупр.</span>
                                            <span class="health-pill critical">${critical} критич.</span>
                                        </div>
                                        ${instances.flatMap(inst => inst.checks.map(c => `
                                            <div class="check-item">
                                                <div class="check-status ${c.Status}">${statusIcon(c.Status)}</div>
                                                <div class="check-body">
                                                    <div class="check-name">${c.Name} <span style="color:var(--text-muted);font-weight:400;font-size:12px">на ${inst.node.Node}</span></div>
                                                    <div class="check-output">${c.Output}</div>
                                                </div>
                                            </div>
                                        `)).join('')}
                                    </div>

                                    <div class="expand-panel" id="${rowId}-meta">
                                        <div class="info-grid">
                                            <div class="info-card">
                                                <div class="info-card-title">Метаданные экспортера</div>
                                                ${Object.entries(meta).map(([k, v]) =>
                                                    `<div class="info-row"><span class="info-key">${k}</span><span class="info-value">${v}</span></div>`
                                                ).join('')}
                                            </div>
                                            <div class="info-card">
                                                <div class="info-card-title">Все теги</div>
                                                <div style="display:flex;flex-wrap:wrap;gap:6px;padding:6px 0">
                                                    ${allTags.map(t => `<span class="tag ${getTagClass(t)}">${t}</span>`).join('')}
                                                </div>
                                            </div>
                                            <div class="info-card">
                                                <div class="info-card-title">Развёрнут на</div>
                                                ${instances.map(inst =>
                                                    `<div class="info-row"><span class="info-key">${inst.node.Node}</span><span class="info-value">${inst.node.Datacenter}</span></div>`
                                                ).join('')}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </td>
                        </tr>`;
                }).join('')}
            </tbody>
        </table>
    `;
}

function resetServiceFilters() {
    ['filterSvcDc', 'filterSvcTag', 'filterSvcSearch'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });
    applyServiceFilters();
}

// ═══════════════════════════════════════
// Аналитика — Графики
// ═══════════════════════════════════════

const CHART_COLORS = [
    '#6366f1', '#8b5cf6', '#a78bfa', '#c084fc',
    '#60a5fa', '#38bdf8', '#22d3ee', '#2dd4bf',
    '#34d399', '#4ade80', '#a3e635', '#facc15',
    '#fb923c', '#f87171', '#fb7185', '#e879f9',
];

// ═══════════════════════════════════════
// Мониторинг ИС — управление
// ═══════════════════════════════════════

async function renderMonitoring() {
    const el = $('#view-monitoring');
    el.innerHTML = LOADER;

    const [data, excludedList] = await Promise.all([
        api('/api/analytics'),
        api('/api/admin/excluded-systems'),
    ]);
    const systems = data.hosts_by_system || {};
    const isMon = data.is_monitoring || {};
    const excludedSet = new Set(excludedList || []);

    // Filter controls
    const allEnvs = [...new Set(Object.values(systems).flatMap(s => s.environments))].sort();
    const allDcs = [...new Set(Object.values(systems).flatMap(s => s.datacenters))].sort();

    el.innerHTML = `
        <h2 class="page-title">Мониторинг информационных систем</h2>

        <div class="stats-grid" style="margin-bottom:24px">
            <div class="stat-card accent">
                <div class="stat-label">Всего ИС</div>
                <div class="stat-value">${isMon.total_is}</div>
            </div>
            <div class="stat-card passing">
                <div class="stat-label">На мониторинге</div>
                <div class="stat-value">${isMon.monitored_is}</div>
            </div>
            <div class="stat-card warning">
                <div class="stat-label">Не на мониторинге</div>
                <div class="stat-value">${isMon.total_is - isMon.monitored_is}</div>
            </div>
            <div class="stat-card accent">
                <div class="stat-label">Покрытие ИС</div>
                <div class="stat-value">${isMon.coverage_pct}%</div>
            </div>
        </div>

        <div class="filter-bar" style="margin-bottom:16px">
            <div class="filter-group">
                <span class="filter-label">Статус</span>
                <select class="filter-select" id="monFilterStatus" onchange="filterMonitoringCards()">
                    <option value="">Все</option>
                    <option value="full">Полный мониторинг</option>
                    <option value="advanced">Продвинутый</option>
                    <option value="basic">Базовый</option>
                    <option value="none">Без мониторинга</option>
                </select>
            </div>
            <div class="filter-group">
                <span class="filter-label">Среда</span>
                <select class="filter-select" id="monFilterEnv" onchange="filterMonitoringCards()">
                    <option value="">Все</option>
                    ${allEnvs.map(e => '<option value="' + e + '">' + e + '</option>').join('')}
                </select>
            </div>
            <div class="filter-group">
                <span class="filter-label">ДЦ</span>
                <select class="filter-select" id="monFilterDc" onchange="filterMonitoringCards()">
                    <option value="">Все</option>
                    ${allDcs.map(d => '<option value="' + d + '">' + d + '</option>').join('')}
                </select>
            </div>
            <input class="filter-search" id="monFilterSearch" placeholder="Поиск ИС..." oninput="filterMonitoringCards()">
            <button class="btn-reset" onclick="resetMonFilters()">Сбросить</button>
        </div>

        <div class="systems-panel" id="monSystemsPanel">
            ${renderMonitoringCards(systems, data.services_by_system)}
        </div>

        ${excludedSet.size > 0 ? `
        <div class="section-title" style="margin-top:32px">Исключённые ИС</div>
        <p style="font-size:12px;color:var(--text-muted);margin-bottom:12px">Эти ИС скрыты из всех разделов портала. Нажмите «Вернуть», чтобы включить обратно.</p>
        <div class="systems-panel">
            ${[...excludedSet].sort().map(name => `
                <div class="system-card" style="border-color:var(--critical-border);opacity:0.7">
                    <div class="system-card-header">
                        <div class="system-card-icon" style="background:var(--critical-bg);border-color:var(--critical-border);color:var(--critical)">X</div>
                        <div class="system-card-info">
                            <div class="system-card-name" style="text-decoration:line-through;color:var(--text-muted)">${name}</div>
                        </div>
                        <button class="btn-restore admin-only" onclick="toggleExcludeSystem('${name.replace(/'/g, "\\'")}')">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 12a9 9 0 119 9"/><polyline points="3 7 3 12 8 12"/></svg>
                            Вернуть
                        </button>
                    </div>
                </div>
            `).join('')}
        </div>` : ''}
    `;
}

function renderMonitoringCards(systems, servicesBySystem) {
    return Object.entries(systems).map(([sysName, info]) => {
        if (sysName === 'Unassigned') return '';
        const svcs = (servicesBySystem || {})[sysName] || [];
        const isFull = info.is_full;
        const covered = info.all_covered;
        const adv = info.mon_advanced || 0;
        const bas = info.mon_basic || 0;
        const none = info.mon_none || 0;
        const barPct = info.count > 0 ? Math.round(((adv + bas) / info.count) * 100) : 0;
        // Determine IS-level: full(manual) > advanced > basic > none
        let level = 'none';
        if (isFull) level = 'full';
        else if (adv > 0) level = 'advanced';
        else if (bas > 0) level = 'basic';
        return `
        <div class="system-card ${isFull ? 'system-monitored' : ''}"
             data-sysname="${sysName}"
             data-monitored="${isFull ? '1' : '0'}"
             data-level="${level}"
             data-envs="${(info.environments || []).join(',')}"
             data-dcs="${(info.datacenters || []).join(',')}"
             id="mon-card-${sysName.replace(/[^a-zA-Z0-9]/g, '_')}">
            <div class="system-card-header">
                <label class="mon-toggle admin-only" onclick="event.stopPropagation()" title="Полный мониторинг (ручная отметка)">
                    <input type="checkbox" ${isFull ? 'checked' : ''} onchange="toggleSystemMon('${sysName.replace(/'/g, "\\'")}', this.checked)">
                    <span class="mon-toggle-slider"></span>
                </label>
                <div class="system-card-info">
                    <div class="system-card-name">${sysName} ${isFull ? '<span class="badge badge-passing" style="font-size:10px;margin-left:6px">полный</span>' : ''}</div>
                    <div class="system-card-meta">
                        ${(info.datacenters || []).map(dc => '<span class="badge badge-dc">' + dc + '</span>').join('')}
                        ${(info.environments || []).map(e => '<span class="badge badge-env">' + e + '</span>').join('')}
                        ${covered ? '<span class="badge badge-env" style="font-size:10px">все хосты покрыты</span>' : ''}
                    </div>
                </div>
                <div class="system-card-count">
                    <span class="system-count-num">${info.count}</span>
                    <span class="system-count-label">${plural(info.count, 'хост', 'хоста', 'хостов')}</span>
                </div>
            </div>
            <div class="system-card-bar">
                <div class="system-card-fill" style="width:${barPct}%"></div>
            </div>
            <div class="system-card-mon-stats">
                ${adv > 0 ? '<span class="inst-badge inst-passing">продвинутый: ' + adv + '</span>' : ''}
                ${bas > 0 ? '<span class="inst-badge inst-warning">базовый: ' + bas + '</span>' : ''}
                ${none > 0 ? '<span class="inst-badge" style="background:rgba(100,116,139,0.1);border:1px solid rgba(100,116,139,0.2);color:var(--text-muted)">нет: ' + none + '</span>' : ''}
            </div>
            <div class="system-card-details">
                <div class="system-detail-group">
                    <span class="system-detail-label">Серверы</span>
                    <div class="system-detail-tags">${info.servers.map(s => '<span class="tag">' + s + '</span>').join('')}</div>
                </div>
                ${svcs.length > 0 ? '<div class="system-detail-group"><span class="system-detail-label">Экспортеры</span><div class="system-detail-tags">' + svcs.map(s => '<span class="tag ' + getTagClass(s) + '">' + s + '</span>').join('') + '</div></div>' : ''}
                <div style="margin-top:10px;text-align:right">
                    <button class="btn-exclude admin-only" onclick="event.stopPropagation();toggleExcludeSystem('${sysName.replace(/'/g, "\\'")}')">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M15 9l-6 6M9 9l6 6"/></svg>
                        Исключить
                    </button>
                </div>
            </div>
        </div>`;
    }).join('');
}

async function toggleSystemMon(sysName, isChecked) {
    if (!isAdmin()) return;
    try {
        await fetch('/api/admin/toggle-monitored-system', {
            method: 'POST', headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({system_name: sysName})
        });
        const cardId = 'mon-card-' + sysName.replace(/[^a-zA-Z0-9]/g, '_');
        const card = document.getElementById(cardId);
        if (card) {
            card.classList.toggle('system-monitored', isChecked);
            card.dataset.monitored = isChecked ? '1' : '0';
        }
    } catch(e) {
        console.error('Toggle error:', e);
    }
}

async function toggleExcludeSystem(sysName) {
    if (!isAdmin()) return;
    if (!confirm('Исключить ИС «' + sysName + '» из каталога? Её хосты не будут отображаться нигде.')) return;
    try {
        await fetch('/api/admin/toggle-excluded-system', {
            method: 'POST', headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({system_name: sysName})
        });
        // Reload the whole tab to reflect changes
        renderMonitoring();
    } catch(e) {
        console.error('Exclude error:', e);
    }
}

function filterMonitoringCards() {
    const status = document.getElementById('monFilterStatus')?.value || '';
    const env = document.getElementById('monFilterEnv')?.value || '';
    const dc = document.getElementById('monFilterDc')?.value || '';
    const search = (document.getElementById('monFilterSearch')?.value || '').toLowerCase();

    document.querySelectorAll('#monSystemsPanel .system-card').forEach(card => {
        const name = (card.dataset.sysname || '').toLowerCase();
        const cardLevel = card.dataset.level || 'none';
        const cardEnvs = card.dataset.envs || '';
        const cardDcs = card.dataset.dcs || '';

        let show = true;
        if (status && cardLevel !== status) show = false;
        if (env && !cardEnvs.split(',').includes(env)) show = false;
        if (dc && !cardDcs.split(',').includes(dc)) show = false;
        if (search && !name.includes(search)) show = false;

        card.style.display = show ? '' : 'none';
    });
}

function resetMonFilters() {
    ['monFilterStatus', 'monFilterEnv', 'monFilterDc', 'monFilterSearch'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });
    filterMonitoringCards();
}

// ═══════════════════════════════════════
// Инвентаризация
// ═══════════════════════════════════════

// ═══════════════════════════════════════
// Архитектура ИС — интерактивная доска
// ═══════════════════════════════════════

async function renderArchitecture() {
    const el = $('#view-architecture');
    el.innerHTML = LOADER;
    const arch = await api('/api/architecture');

    el.innerHTML = `
        <h2 class="page-title">Архитектура информационных систем</h2>
        <div class="arch-toolbar">
            <span style="font-size:12px;color:var(--text-muted)">Колёсико — масштаб. Зажмите пустое место — панорама. Тяните блоки.</span>
            <div style="margin-left:auto;display:flex;gap:8px;flex-wrap:wrap">
                <button class="btn-export admin-only" onclick="archAddIS()">+ ИС</button>
                <button class="btn-export admin-only" id="archDeleteBtn" onclick="archDeleteIS()" disabled style="opacity:.4;cursor:not-allowed">− ИС</button>
                <button class="btn-export admin-only" onclick="archAddLink()">+ Связь</button>
                <button class="btn-export" onclick="archZoom(1.2)">+</button>
                <button class="btn-export" onclick="archZoom(0.8)">−</button>
                <button class="btn-export" onclick="archFitAll()">Вписать</button>
                <button class="btn-export admin-only" onclick="archSave()">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:14px;height:14px"><path d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/></svg>
                    Сохранить
                </button>
            </div>
        </div>
        <div class="arch-container" id="archContainer">
            <canvas id="archCanvas"></canvas>
        </div>
        <div class="arch-legend">
            <span class="arch-leg-item" style="--lc:#ef4444">Внешняя</span>
            <span class="arch-leg-item" style="--lc:#6366f1">Прикладная</span>
            <span class="arch-leg-item" style="--lc:#f59e0b">Back-office</span>
            <span class="arch-leg-item" style="--lc:#10b981">Front-office</span>
            <span class="arch-leg-item" style="--lc:#64748b">Технологическая</span>
            <span style="margin-left:16px;font-size:11px;color:var(--text-muted)">Индикатор:</span>
            <span class="arch-leg-dot" style="--dc:#10b981">Полный мон.</span>
            <span class="arch-leg-dot" style="--dc:#f59e0b">Частичный</span>
            <span class="arch-leg-dot" style="--dc:rgba(239,68,68,0.5)">Нет</span>
        </div>
    `;

    requestAnimationFrame(() => initArchCanvas(arch.nodes || [], arch.links || []));
}

let _archState = null; // global ref for zoom/save

function initArchCanvas(nodes, links) {
    const container = document.getElementById('archContainer');
    const canvas = document.getElementById('archCanvas');
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;

    const W = container.clientWidth;
    const H = Math.max(700, window.innerHeight - 180);
    canvas.width = W * dpr; canvas.height = H * dpr;
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';

    const typeColors = { external: '#ef4444', app: '#6366f1', backoffice: '#f59e0b', frontoffice: '#10b981', tech: '#64748b' };
    const typeLabels = { external: 'Внешняя', app: 'Прикладная', backoffice: 'Back-office', frontoffice: 'Front-office', tech: 'Технологическая' };

    const NW = 170, NH = 56;
    const nodeMap = {};
    nodes.forEach((n, i) => {
        // Use saved position if available, else grid layout
        if (n.x !== undefined && n.y !== undefined) {
            nodeMap[n.id] = { ...n, w: NW, h: NH, vx: 0, vy: 0 };
        } else {
            const cols = Math.ceil(Math.sqrt(nodes.length));
            nodeMap[n.id] = {
                ...n, x: 100 + (i % cols) * (NW + 80), y: 100 + Math.floor(i / cols) * (NH + 80),
                w: NW, h: NH, vx: 0, vy: 0
            };
        }
    });

    // Run force layout only if no saved positions
    const hasSaved = nodes.some(n => n.x !== undefined);
    if (!hasSaved) {
        const CX = W * 2, CY = H * 1.5; // virtual center
        // Spread initial positions wider
        const nArr = Object.values(nodeMap);
        nArr.forEach((n, i) => {
            const angle = (i / nArr.length) * Math.PI * 2;
            const radius = 300 + Math.random() * 200;
            n.x = CX / 2 + Math.cos(angle) * radius;
            n.y = CY / 2 + Math.sin(angle) * radius;
        });
        for (let iter = 0; iter < 150; iter++) {
            for (let i = 0; i < nArr.length; i++) {
                for (let j = i + 1; j < nArr.length; j++) {
                    let dx = nArr[j].x - nArr[i].x, dy = nArr[j].y - nArr[i].y;
                    let dist = Math.sqrt(dx * dx + dy * dy) || 1;
                    let force = 30000 / (dist * dist);
                    nArr[i].vx -= dx / dist * force; nArr[i].vy -= dy / dist * force;
                    nArr[j].vx += dx / dist * force; nArr[j].vy += dy / dist * force;
                }
            }
            links.forEach(l => {
                const a = nodeMap[l.from], b = nodeMap[l.to];
                if (!a || !b) return;
                let dx = b.x - a.x, dy = b.y - a.y;
                let dist = Math.sqrt(dx * dx + dy * dy) || 1;
                let force = (dist - 350) * 0.02;
                a.vx += dx / dist * force; a.vy += dy / dist * force;
                b.vx -= dx / dist * force; b.vy -= dy / dist * force;
            });
            nArr.forEach(n => {
                n.x += n.vx * 0.3; n.y += n.vy * 0.3;
                n.vx *= 0.5; n.vy *= 0.5;
            });
        }
    }

    // Camera state
    let cam = { x: 0, y: 0, zoom: 0.7 };
    let dragNode = null, hoverNode = null, panning = false, selectedNode = null, didDrag = false;
    let panStart = { x: 0, y: 0, cx: 0, cy: 0 };
    let mouseOff = { x: 0, y: 0 };

    _archState = { nodeMap, links, cam, canvas, W, H, draw: null,
        getSelected: () => selectedNode,
        clearSelected: () => { selectedNode = null; }
    };

    function toWorld(sx, sy) {
        return { x: (sx - cam.x) / cam.zoom, y: (sy - cam.y) / cam.zoom };
    }

    function updateDeleteBtn() {
        const btn = document.getElementById('archDeleteBtn');
        if (!btn) return;
        btn.disabled = !selectedNode;
        btn.style.opacity = selectedNode ? '1' : '0.4';
        btn.style.cursor = selectedNode ? 'pointer' : 'not-allowed';
    }

    _archState.draw = draw;
    function draw() {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);
        // Grid dots
        ctx.fillStyle = 'rgba(255,255,255,0.03)';
        const gs = 40 * cam.zoom;
        const ox = cam.x % gs, oy = cam.y % gs;
        for (let gx = ox; gx < W; gx += gs) for (let gy = oy; gy < H; gy += gs) {
            ctx.fillRect(gx, gy, 1, 1);
        }
        ctx.setTransform(dpr * cam.zoom, 0, 0, dpr * cam.zoom, dpr * cam.x, dpr * cam.y);

        // Links
        links.forEach(l => {
            const a = nodeMap[l.from], b = nodeMap[l.to];
            if (!a || !b) return;
            const focusId = selectedNode?.id || hoverNode?.id;
            const isOut = focusId && focusId === l.from; // исходящая от выбранной
            const isIn  = focusId && focusId === l.to;   // входящая к выбранной
            const color = isOut ? 'rgba(99,102,241,0.85)'   // синяя — «от»
                        : isIn  ? 'rgba(16,185,129,0.85)'   // зелёная — «до»
                        : 'rgba(255,255,255,0.1)';
            ctx.beginPath();
            ctx.moveTo(a.x + a.w / 2, a.y + a.h / 2);
            ctx.lineTo(b.x + b.w / 2, b.y + b.h / 2);
            ctx.strokeStyle = color;
            ctx.lineWidth = (isOut || isIn) ? 2.5 / cam.zoom : 1 / cam.zoom;
            ctx.stroke();
            const angle = Math.atan2(b.y + b.h / 2 - a.y - a.h / 2, b.x + b.w / 2 - a.x - a.w / 2);
            const mx = (a.x + b.x + a.w) / 2, my = (a.y + b.y + a.h) / 2;
            ctx.save(); ctx.translate(mx, my); ctx.rotate(angle);
            const as = 7 / cam.zoom;
            ctx.beginPath(); ctx.moveTo(as, 0); ctx.lineTo(-as * 0.6, -as * 0.6); ctx.lineTo(-as * 0.6, as * 0.6); ctx.closePath();
            ctx.fillStyle = color; ctx.fill(); ctx.restore();
        });

        // Nodes
        // Build related set for selected/hovered node
        const focusId = selectedNode?.id || hoverNode?.id;
        const relatedIds = new Set();
        if (focusId) {
            relatedIds.add(focusId);
            links.forEach(l => {
                if (l.from === focusId) relatedIds.add(l.to);
                if (l.to === focusId) relatedIds.add(l.from);
            });
        }

        Object.values(nodeMap).forEach(n => {
            const color = typeColors[n.type] || '#6366f1';
            const isH = hoverNode && hoverNode.id === n.id;
            const isSel = selectedNode && selectedNode.id === n.id;
            const dimmed = focusId && !relatedIds.has(n.id);
            const alpha = dimmed ? 0.25 : 1;
            if (isH || isSel) { ctx.shadowColor = color; ctx.shadowBlur = 20 / cam.zoom; }
            ctx.globalAlpha = alpha;
            ctx.fillStyle = (isH || isSel) ? 'rgba(30,38,66,0.97)' : 'rgba(26,32,53,0.92)';
            ctx.strokeStyle = color;
            ctx.lineWidth = ((isH || isSel) ? 2.5 : 1.2) / cam.zoom;
            ctx.beginPath(); ctx.roundRect(n.x, n.y, n.w, n.h, 10); ctx.fill(); ctx.stroke();
            ctx.shadowBlur = 0;
            ctx.fillStyle = '#e2e8f0';
            ctx.font = `600 ${13 / cam.zoom}px 'Inter', sans-serif`;
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            const label = n.label.length > 22 ? n.label.substring(0, 20) + '...' : n.label;
            ctx.fillText(label, n.x + n.w / 2, n.y + n.h / 2 - 8);
            ctx.fillStyle = color;
            ctx.font = `500 ${10 / cam.zoom}px 'Inter', sans-serif`;
            ctx.fillText(typeLabels[n.type] || n.type, n.x + n.w / 2, n.y + n.h / 2 + 12);
            // Monitoring indicator
            if (n.mon_status && n.mon_status !== 'none') {
                const r = 5 / cam.zoom;
                const ix = n.x + n.w - 8 / cam.zoom;
                const iy = n.y + 8 / cam.zoom;
                ctx.beginPath(); ctx.arc(ix, iy, r, 0, Math.PI * 2);
                ctx.fillStyle = n.mon_status === 'full' ? '#10b981' : '#f59e0b';
                ctx.fill();
                // Server count badge
                if (n.mon_servers > 0) {
                    ctx.font = `600 ${8 / cam.zoom}px 'JetBrains Mono', monospace`;
                    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                    ctx.fillText(n.mon_servers, ix - r * 3, iy);
                }
            } else if (n.mon_servers === 0 && n.type !== 'external') {
                // No monitoring — red dot
                const r = 4 / cam.zoom;
                ctx.beginPath(); ctx.arc(n.x + n.w - 8 / cam.zoom, n.y + 8 / cam.zoom, r, 0, Math.PI * 2);
                ctx.fillStyle = 'rgba(239,68,68,0.5)'; ctx.fill();
            }
            ctx.globalAlpha = 1;
        });

        // Tooltip
        const tooltipNode = selectedNode || (hoverNode && !dragNode ? hoverNode : null);
        if (tooltipNode) {
            const related = links.filter(l => l.from === tooltipNode.id || l.to === tooltipNode.id);
            const ins = related.filter(l => l.to === tooltipNode.id).map(l => nodeMap[l.from]?.label || l.from);
            const outs = related.filter(l => l.from === tooltipNode.id).map(l => nodeMap[l.to]?.label || l.to);
            const monLabel = tooltipNode.mon_servers > 0
                ? ' | ' + tooltipNode.mon_servers + ' серв.'
                : '';
            const lines = [tooltipNode.label + ' (' + related.length + ' связей' + monLabel + ')'];
            if (tooltipNode.mon_tags && tooltipNode.mon_tags.length) {
                const statusText = tooltipNode.mon_status === 'full' ? 'Полный' : 'Частичный';
                lines.push('Мониторинг [' + statusText + ']: ' + tooltipNode.mon_tags.join(', '));
            } else if (tooltipNode.mon_status === 'none' && tooltipNode.type !== 'external') {
                lines.push('Мониторинг: не настроен');
            }
            if (ins.length) lines.push('← ' + ins.join(', '));
            if (outs.length) lines.push('→ ' + outs.join(', '));
            const fs = 12 / cam.zoom;
            ctx.font = `500 ${fs}px 'Inter', sans-serif`;
            const tw = Math.max(...lines.map(l => ctx.measureText(l).width)) + 20;
            const th = lines.length * (fs + 4) + 10;
            const tx = tooltipNode.x + tooltipNode.w / 2 - tw / 2;
            const ty = tooltipNode.y - th - 8;
            ctx.fillStyle = 'rgba(0,0,0,0.9)';
            ctx.beginPath(); ctx.roundRect(tx, ty, tw, th, 6); ctx.fill();
            ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
            lines.forEach((line, i) => {
                ctx.fillStyle = i === 0 ? '#fff' : '#94a3b8';
                ctx.fillText(line, tx + tw / 2, ty + 6 + i * (fs + 4));
            });
        }
    }

    function findNode(sx, sy) {
        const w = toWorld(sx, sy);
        for (const n of Object.values(nodeMap)) {
            if (w.x >= n.x && w.x <= n.x + n.w && w.y >= n.y && w.y <= n.y + n.h) return n;
        }
        return null;
    }

    canvas.addEventListener('mousedown', e => {
        didDrag = false;
        const rect = canvas.getBoundingClientRect();
        const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
        const n = findNode(sx, sy);
        if (n && isAdmin()) {
            dragNode = n;
            const w = toWorld(sx, sy);
            mouseOff = { x: w.x - n.x, y: w.y - n.y };
            canvas.style.cursor = 'grabbing';
        } else {
            panning = true;
            panStart = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y };
            canvas.style.cursor = 'move';
        }
    });
    canvas.addEventListener('mousemove', e => {
        const rect = canvas.getBoundingClientRect();
        const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
        if (dragNode) {
            const w = toWorld(sx, sy);
            dragNode.x = w.x - mouseOff.x; dragNode.y = w.y - mouseOff.y; didDrag = true; draw();
        } else if (panning) {
            cam.x = panStart.cx + (e.clientX - panStart.x);
            cam.y = panStart.cy + (e.clientY - panStart.y);
            if (Math.abs(e.clientX - panStart.x) > 3 || Math.abs(e.clientY - panStart.y) > 3) didDrag = true;
            draw();
        } else {
            const prev = hoverNode;
            hoverNode = findNode(sx, sy);
            canvas.style.cursor = hoverNode ? (isAdmin() ? 'grab' : 'pointer') : 'default';
            if (prev !== hoverNode) draw();
        }
    });
    canvas.addEventListener('mouseup', e => {
        if (dragNode && !didDrag) {
            // Click without drag — toggle selection
            selectedNode = (selectedNode?.id === dragNode.id) ? null : dragNode;
            updateDeleteBtn(); draw();
        } else if (panning && !didDrag) {
            // Click on empty — deselect
            selectedNode = null; updateDeleteBtn(); draw();
        }
        dragNode = null; panning = false;
        canvas.style.cursor = hoverNode ? (isAdmin() ? 'grab' : 'pointer') : 'default';
    });
    canvas.addEventListener('mouseleave', () => { dragNode = null; panning = false; hoverNode = null; draw(); });
    canvas.addEventListener('wheel', e => {
        e.preventDefault();
        const rect = canvas.getBoundingClientRect();
        const mx = e.clientX - rect.left, my = e.clientY - rect.top;
        const factor = e.deltaY < 0 ? 1.12 : 0.89;
        cam.x = mx - (mx - cam.x) * factor;
        cam.y = my - (my - cam.y) * factor;
        cam.zoom *= factor;
        cam.zoom = Math.max(0.15, Math.min(3, cam.zoom));
        draw();
    }, { passive: false });

    // Fit all on load
    archFitAll();
}

function archZoom(factor) {
    if (!_archState) return;
    const { cam, W, H } = _archState;
    cam.x = W / 2 - (W / 2 - cam.x) * factor;
    cam.y = H / 2 - (H / 2 - cam.y) * factor;
    cam.zoom *= factor;
    cam.zoom = Math.max(0.15, Math.min(3, cam.zoom));
    const ctx = _archState.canvas.getContext('2d');
    initArchRedraw();
}

function archFitAll() {
    if (!_archState) return;
    const { nodeMap, cam, W, H } = _archState;
    const nArr = Object.values(nodeMap);
    if (!nArr.length) return;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    nArr.forEach(n => { minX = Math.min(minX, n.x); minY = Math.min(minY, n.y); maxX = Math.max(maxX, n.x + n.w); maxY = Math.max(maxY, n.y + n.h); });
    const pad = 60;
    const bw = maxX - minX + pad * 2, bh = maxY - minY + pad * 2;
    cam.zoom = Math.min(W / bw, H / bh);
    cam.x = (W - bw * cam.zoom) / 2 - (minX - pad) * cam.zoom;
    cam.y = (H - bh * cam.zoom) / 2 - (minY - pad) * cam.zoom;
    initArchRedraw();
}

function initArchRedraw() {
    if (_archState && _archState.draw) _archState.draw();
}

async function archSave() {
    if (!isAdmin()) return;
    if (!_archState) return;
    const { nodeMap, links } = _archState;
    const nodes = Object.values(nodeMap).map(n => ({
        id: n.id, label: n.label, type: n.type, x: Math.round(n.x), y: Math.round(n.y)
    }));
    await fetch('/api/architecture', {
        method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({ nodes, links })
    });
    // Toast
    const t = document.createElement('div');
    t.className = 'toast toast-ok'; t.textContent = 'Схема сохранена';
    document.body.appendChild(t); setTimeout(() => t.remove(), 2000);
}

// ── Arch edit helpers ──

function archModalClose() {
    document.getElementById('archModal')?.remove();
}

function archShowModal(title, body, onConfirm) {
    archModalClose();
    const modal = document.createElement('div');
    modal.id = 'archModal';
    modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.6);display:flex;align-items:center;justify-content:center;z-index:9999';
    modal.innerHTML = `
        <div style="background:var(--bg-card);border:1px solid var(--border);border-radius:12px;padding:24px;width:380px;max-width:90vw">
            <h3 style="margin:0 0 16px;font-size:16px;color:var(--text)">${title}</h3>
            ${body}
            <div style="display:flex;gap:8px;margin-top:20px;justify-content:flex-end">
                <button class="btn-export" onclick="archModalClose()">Отмена</button>
                <button class="btn-export" id="archModalOk" style="background:var(--accent);color:#fff">Добавить</button>
            </div>
        </div>`;
    document.body.appendChild(modal);
    modal.addEventListener('click', e => { if (e.target === modal) archModalClose(); });
    document.getElementById('archModalOk').onclick = onConfirm;
}

function archAddIS() {
    if (!isAdmin()) return;
    archShowModal('Добавить ИС',
        `<div style="display:flex;flex-direction:column;gap:12px">
            <div>
                <label style="font-size:12px;color:var(--text-muted);display:block;margin-bottom:4px">Название / ID</label>
                <input id="amId" placeholder="Например: MySystem" style="width:100%;box-sizing:border-box;background:var(--bg);border:1px solid var(--border);border-radius:6px;padding:8px 10px;color:var(--text);font-size:14px">
            </div>
            <div>
                <label style="font-size:12px;color:var(--text-muted);display:block;margin-bottom:4px">Тип</label>
                <select id="amType" style="width:100%;box-sizing:border-box;background:var(--bg);border:1px solid var(--border);border-radius:6px;padding:8px 10px;color:var(--text);font-size:14px">
                    <option value="app">Прикладная</option>
                    <option value="external">Внешняя</option>
                    <option value="backoffice">Back-office</option>
                    <option value="frontoffice">Front-office</option>
                    <option value="tech">Технологическая</option>
                </select>
            </div>
        </div>`,
        () => {
            const id = document.getElementById('amId').value.trim();
            if (!id) { document.getElementById('amId').focus(); return; }
            if (_archState.nodeMap[id]) { alert('ИС с таким ID уже существует'); return; }
            const type = document.getElementById('amType').value;
            const { nodeMap, cam, W, H } = _archState;
            const cx = (W / 2 - cam.x) / cam.zoom;
            const cy = (H / 2 - cam.y) / cam.zoom;
            nodeMap[id] = { id, label: id, type, x: cx - 85, y: cy - 28, w: 170, h: 56, vx: 0, vy: 0, mon_status: 'none', mon_servers: 0, mon_tags: [] };
            archModalClose();
            initArchRedraw();
        }
    );
    setTimeout(() => document.getElementById('amId')?.focus(), 50);
}

function archDeleteIS() {
    if (!isAdmin()) return;
    if (!_archState) return;
    const sel = _archState.getSelected();
    if (!sel) return;
    if (!confirm(`Удалить ИС «${sel.label}» и все её связи?`)) return;
    delete _archState.nodeMap[sel.id];
    const arr = _archState.links;
    arr.splice(0, arr.length, ...arr.filter(l => l.from !== sel.id && l.to !== sel.id));
    _archState.clearSelected();
    const btn = document.getElementById('archDeleteBtn');
    if (btn) { btn.disabled = true; btn.style.opacity = '0.4'; btn.style.cursor = 'not-allowed'; }
    initArchRedraw();
}

function archAddLink() {
    if (!isAdmin()) return;
    if (!_archState) return;
    const ids = Object.keys(_archState.nodeMap);
    if (ids.length < 2) { alert('Нужно минимум 2 ИС на схеме'); return; }
    const opts = ids.map(id => `<option value="${id}">${_archState.nodeMap[id].label}</option>`).join('');
    const sel = _archState.getSelected();
    archShowModal('Добавить связь',
        `<div style="display:flex;flex-direction:column;gap:12px">
            <div>
                <label style="font-size:12px;color:var(--text-muted);display:block;margin-bottom:4px">От ИС</label>
                <select id="amFrom" style="width:100%;box-sizing:border-box;background:var(--bg);border:1px solid var(--border);border-radius:6px;padding:8px 10px;color:var(--text);font-size:14px">${opts}</select>
            </div>
            <div>
                <label style="font-size:12px;color:var(--text-muted);display:block;margin-bottom:4px">К ИС</label>
                <select id="amTo" style="width:100%;box-sizing:border-box;background:var(--bg);border:1px solid var(--border);border-radius:6px;padding:8px 10px;color:var(--text);font-size:14px">${opts}</select>
            </div>
        </div>`,
        () => {
            const from = document.getElementById('amFrom').value;
            const to = document.getElementById('amTo').value;
            if (from === to) { alert('Нельзя создать связь ИС с самой собой'); return; }
            if (_archState.links.some(l => l.from === from && l.to === to)) { alert('Такая связь уже существует'); return; }
            _archState.links.push({ from, to });
            archModalClose();
            initArchRedraw();
        }
    );
    if (sel) setTimeout(() => { const s = document.getElementById('amFrom'); if (s) s.value = sel.id; }, 50);
}

async function renderInventory() {
    const el = $('#view-inventory');
    el.innerHTML = LOADER;

    const [owners, sla, heatmap, history, systems, invFilters] = await Promise.all([
        api('/api/owners'),
        api('/api/sla'),
        api('/api/heatmap'),
        api('/api/history'),
        api('/api/systems'),
        api('/api/inventory-filters'),
    ]);

    // SLA table with expandable problem details
    let slaIdx = 0;
    const slaRows = Object.entries(sla)
        .sort((a, b) => a[1].sla_pct - b[1].sla_pct)
        .map(([name, d]) => {
            const color = d.sla_pct >= 99 ? 'var(--passing)' : d.sla_pct >= 95 ? 'var(--warning)' : 'var(--critical)';
            const problems = d.problems || [];
            const hasProblems = problems.length > 0;
            const rid = 'sla-row-' + (slaIdx++);
            let row = '<tr' + (hasProblems ? ' class="expandable-row" onclick="toggleRow(\'' + rid + '\',this)"' : '') + '>' +
                (hasProblems ? '<td>' + chevronIcon() + '</td>' : '<td></td>') +
                '<td class="cell-name">' + name + '</td>' +
                '<td class="cell-mono">' + d.total + '</td>' +
                '<td class="cell-mono">' + d.passing + '</td>' +
                '<td class="cell-mono" style="color:' + color + '">' + d.sla_pct + '%</td>' +
                '<td class="cell-mono" style="color:var(--critical)">' + problems.length + '</td></tr>';
            if (hasProblems) {
                row += '<tr class="expand-content" id="' + rid + '"><td colspan="6"><div class="expand-body">' +
                    problems.map(p =>
                        '<div class="check-item">' +
                        '<div class="check-status ' + p.status + '">' + statusIcon(p.status) + '</div>' +
                        '<div class="check-body">' +
                        '<div class="check-name">' + p.check + (p.service ? ' <span style="color:var(--text-muted);font-weight:400;font-size:12px">(' + p.service + ')</span>' : '') +
                        ' <span style="color:var(--text-muted);font-weight:400;font-size:11px">на ' + p.node + '</span></div>' +
                        '<div class="check-output">' + (p.output || '-') + '</div>' +
                        '</div></div>'
                    ).join('') +
                    '</div></td></tr>';
            }
            return row;
        }).join('');

    // Owners table
    const ownerRows = Object.entries(owners)
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([name, d]) =>
            '<tr><td class="cell-name">' + name + '</td>' +
            '<td>' + (d.owner || '<span style="color:var(--text-muted)">не указан</span>') + '</td>' +
            '<td>' + d.team + '</td>' +
            '<td class="cell-mono">' + d.servers + '</td></tr>'
        ).join('');

    // Heatmap
    const hDcs = heatmap.datacenters || [];
    const hSys = (heatmap.systems || []).filter(s => s !== 'Unassigned').slice(0, 50);
    const hMatrix = heatmap.matrix || {};
    const maxVal = Math.max(1, ...Object.values(hMatrix));
    const heatRows = hSys.map(sys =>
        '<tr><td class="cell-name" title="' + sys + '">' + sys + '</td>' +
        hDcs.map(dc => {
            const v = hMatrix[dc + '|' + sys] || 0;
            const intensity = v > 0 ? Math.max(0.15, v / maxVal) : 0;
            const bg = v > 0 ? 'rgba(99,102,241,' + intensity.toFixed(2) + ')' : 'transparent';
            return '<td class="cell-mono" style="background:' + bg + ';text-align:center">' + (v || '') + '</td>';
        }).join('') + '</tr>'
    ).join('');

    // History
    const historyRows = (history || []).slice().reverse().slice(0, 30).map(h =>
        '<tr><td class="cell-mono" style="font-size:11px">' + h.time + '</td>' +
        '<td>' + h.action + '</td>' +
        '<td class="cell-muted">' + (h.details || '') + '</td>' +
        '<td class="cell-muted">' + (h.user || '—') + '</td></tr>'
    ).join('');

    // Comparison selects
    const sysOpts = systems.map(s => '<option value="' + s + '">' + s + '</option>').join('');

    el.innerHTML = `
        <h2 class="page-title">Инвентаризация</h2>

        <div style="display:flex;gap:12px;margin-bottom:24px;flex-wrap:wrap">
            <a href="/api/export/csv" download class="btn-export">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                Скачать CSV-отчёт
            </a>
            <a href="/api/export/inventory" download class="btn-export">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                Ansible inventory.ini
            </a>
            <a href="/api/export/systems-csv" download class="btn-export">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                Список ИС (CSV)
            </a>
        </div>

        <!-- Custom inventory builder -->
        <div class="section-title">Конструктор инвентаря</div>
        <div class="admin-section" style="margin-bottom:24px">
            <div class="filter-bar" style="margin-bottom:12px">
                <div class="filter-group">
                    <span class="filter-label">Тип ОС</span>
                    <select class="filter-select" id="invOsType">
                        <option value="">Все</option>
                        <option value="linux">Linux</option>
                        <option value="windows">Windows</option>
                    </select>
                </div>
                <div class="filter-group">
                    <span class="filter-label">ИС</span>
                    <select class="filter-select" id="invSystemName" multiple style="min-height:36px">
                        ${(invFilters.system_names || []).map(s => '<option value="' + s + '">' + s + '</option>').join('')}
                    </select>
                </div>
                <div class="filter-group">
                    <span class="filter-label">Тип сервиса</span>
                    <select class="filter-select" id="invServiceType" multiple style="min-height:36px">
                        ${(invFilters.service_types || []).map(s => '<option value="' + s + '">' + s + '</option>').join('')}
                    </select>
                </div>
                <button class="btn-export" onclick="generateCustomInventory()">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:14px;height:14px"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                    Сгенерировать
                </button>
                <button class="btn-reset" onclick="previewCustomInventory()">Предпросмотр</button>
            </div>
            <div id="inventoryPreview"></div>
        </div>

        <!-- SLA -->
        <div class="section-title">SLA по информационным системам</div>
        <div class="table-wrapper" style="margin-bottom:24px">
            <table class="data-table">
                <thead><tr><th style="width:32px"></th><th style="width:35%">ИС</th><th>Проверки</th><th>Passing</th><th>SLA %</th><th>Ошибки</th></tr></thead>
                <tbody>${slaRows}</tbody>
            </table>
        </div>

        <!-- Heatmap -->
        <div class="section-title">Тепловая карта: ДЦ × ИС</div>
        <div class="table-wrapper" style="margin-bottom:24px;overflow-x:auto">
            <table class="data-table" style="table-layout:auto">
                <thead><tr><th>ИС</th>${hDcs.map(dc => '<th style="text-align:center">' + dc + '</th>').join('')}</tr></thead>
                <tbody>${heatRows}</tbody>
            </table>
        </div>

        <!-- Owners -->
        <div class="section-title">Ответственные за ИС</div>
        <div class="table-wrapper" style="margin-bottom:24px">
            <table class="data-table">
                <thead><tr><th style="width:30%">ИС</th><th>Ответственный</th><th>Команда</th><th>Серверы</th></tr></thead>
                <tbody>${ownerRows}</tbody>
            </table>
        </div>

        <!-- Comparison -->
        <div class="section-title">Сравнение ИС</div>
        <div class="admin-section" style="margin-bottom:24px">
            <div class="form-row">
                <select class="filter-select" id="compareIs1" style="flex:1"><option value="">Выберите ИС...</option>${sysOpts}</select>
                <span style="color:var(--text-muted);font-size:18px">vs</span>
                <select class="filter-select" id="compareIs2" style="flex:1"><option value="">Выберите ИС...</option>${sysOpts}</select>
                <button class="btn-export" onclick="runComparison()">Сравнить</button>
            </div>
            <div id="comparisonResult"></div>
        </div>

        <!-- History -->
        <div class="section-title">История изменений</div>
        <div class="table-wrapper">
            <table class="data-table" style="table-layout:auto">
                <thead><tr><th style="width:160px">Время</th><th style="width:180px">Действие</th><th>Детали</th><th style="width:160px">Пользователь</th></tr></thead>
                <tbody>${historyRows || '<tr><td colspan="4" class="cell-muted" style="text-align:center">Пока нет записей</td></tr>'}</tbody>
            </table>
        </div>
    `;
}

function _collapsibleTags(items, limit, id) {
    if (items.length <= limit) {
        return items.map(s => '<span class="tag">' + s + '</span>').join(' ');
    }
    const visible = items.slice(0, limit).map(s => '<span class="tag">' + s + '</span>').join(' ');
    const hidden = items.slice(limit).map(s => '<span class="tag">' + s + '</span>').join(' ');
    return visible +
        ' <span class="cmp-toggle" onclick="document.getElementById(\'' + id + '\').style.display=this.style.display=\'none\'?\'flex\':\'flex\';this.style.display=\'none\'">... ещё ' + (items.length - limit) + '</span>' +
        '<div id="' + id + '" class="cmp-hidden">' + hidden + '</div>';
}

async function runComparison() {
    const is1 = document.getElementById('compareIs1')?.value;
    const is2 = document.getElementById('compareIs2')?.value;
    const el = document.getElementById('comparisonResult');
    if (!is1 || !is2) { el.innerHTML = '<p style="color:var(--text-muted);margin-top:12px">Выберите обе ИС</p>'; return; }
    el.innerHTML = LOADER;
    const data = await api('/api/compare?is1=' + encodeURIComponent(is1) + '&is2=' + encodeURIComponent(is2));
    const d1 = data.is1, d2 = data.is2;
    const rows = [
        ['Серверы', d1.servers, d2.servers],
        ['ДЦ', d1.dcs.join(', '), d2.dcs.join(', ')],
        ['Среды', d1.envs.join(', '), d2.envs.join(', ')],
        ['ОС', d1.os.join(', '), d2.os.join(', ')],
        ['Экспортеры', d1.exporters.length, d2.exporters.length],
        ['Проверки', d1.checks_total, d2.checks_total],
        ['SLA', d1.sla_pct + '%', d2.sla_pct + '%'],
    ];
    el.innerHTML = '<table class="data-table" style="margin-top:16px;table-layout:auto"><thead><tr><th>Параметр</th><th>' + d1.name + '</th><th>' + d2.name + '</th></tr></thead><tbody>' +
        rows.map(r => '<tr><td class="cell-muted">' + r[0] + '</td><td class="cell-mono">' + r[1] + '</td><td class="cell-mono">' + r[2] + '</td></tr>').join('') +
        '<tr><td class="cell-muted">Серверы</td><td class="cmp-cell">' + _collapsibleTags(d1.server_list, 3, 'cmp-srv1') + '</td><td class="cmp-cell">' + _collapsibleTags(d2.server_list, 3, 'cmp-srv2') + '</td></tr>' +
        '<tr><td class="cell-muted">Экспортеры</td><td class="cmp-cell">' + _collapsibleTags(d1.exporters, 4, 'cmp-exp1') + '</td><td class="cmp-cell">' + _collapsibleTags(d2.exporters, 4, 'cmp-exp2') + '</td></tr>' +
        '</tbody></table>';
}

// ═══════════════════════════════════════
// Custom inventory builder
// ═══════════════════════════════════════

function _buildCustomInventoryUrl() {
    const osType = document.getElementById('invOsType')?.value || '';
    const sysSelect = document.getElementById('invSystemName');
    const stSelect = document.getElementById('invServiceType');

    let url = '/api/export/custom-inventory?';
    if (osType) url += `os_type=${encodeURIComponent(osType)}&`;
    if (sysSelect) {
        Array.from(sysSelect.selectedOptions).forEach(o => {
            url += `system_name=${encodeURIComponent(o.value)}&`;
        });
    }
    if (stSelect) {
        Array.from(stSelect.selectedOptions).forEach(o => {
            url += `system_service_type=${encodeURIComponent(o.value)}&`;
        });
    }
    return url;
}

function generateCustomInventory() {
    const url = _buildCustomInventoryUrl();
    const a = document.createElement('a');
    a.href = url;
    a.download = 'custom_inventory.ini';
    a.click();
}

async function previewCustomInventory() {
    const el = document.getElementById('inventoryPreview');
    if (!el) return;
    el.innerHTML = LOADER;
    const url = _buildCustomInventoryUrl();
    try {
        const resp = await fetch(url);
        const text = await resp.text();
        const lines = text.split('\n');
        el.innerHTML = '<pre style="background:var(--bg-primary);border:1px solid var(--border);border-radius:8px;padding:16px;overflow-x:auto;font-size:13px;font-family:var(--font-mono);color:var(--text-primary);max-height:400px;overflow-y:auto;margin:0">' +
            lines.map(line => {
                if (line.startsWith('#')) return '<span style="color:var(--text-muted)">' + line + '</span>';
                if (line.startsWith('[')) return '<span style="color:var(--primary);font-weight:600">' + line + '</span>';
                return line;
            }).join('\n') +
            '</pre>';
    } catch (e) {
        el.innerHTML = '<p style="color:var(--critical)">Ошибка загрузки</p>';
    }
}

// ═══════════════════════════════════════
// ═══════════════════════════════════════
// Проверка метрик экспортеров
// ═══════════════════════════════════════

async function checkExporterMetrics(host, port, service, targetEl) {
    const el = document.getElementById(targetEl);
    if (!el) return;
    el.innerHTML = '<span style="color:var(--text-muted)">⏳</span>';
    try {
        const res = await fetch('/api/check-metrics', {
            method: 'POST', headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({ host, port, service })
        });
        const d = await res.json();
        if (d.status === 'error') {
            el.innerHTML = `<span title="${d.reason}" style="color:var(--critical);cursor:help">⚠ ${d.reason === 'timeout' ? 'таймаут' : d.reason === 'connection_refused' ? 'нет связи' : 'ошибка'}</span>`;
            return;
        }
        if (d.expected_prefixes) {
            if (d.all_expected_found) {
                el.innerHTML = `<span title="Найдены: ${d.found_prefixes.join(', ')}  (${d.target_metrics} целевых из ${d.total_metrics})" style="color:var(--passing);cursor:help">✔ ${d.target_metrics} целевых</span>`;
            } else {
                const missing = d.expected_prefixes.filter(p => !d.found_prefixes.includes(p));
                el.innerHTML = `<span title="Нет метрик: ${missing.join(', ')}  Найдено: ${d.found_prefixes.join(', ') || 'нет'}" style="color:var(--critical);cursor:help">✘ нет ${missing.join(', ')}</span>`;
            }
        } else if (d.has_target_metrics) {
            el.innerHTML = `<span title="Примеры: ${d.sample_target.slice(0,5).join(', ')}" style="color:var(--passing);cursor:help">✔ ${d.target_metrics} метрик</span>`;
        } else {
            el.innerHTML = `<span title="Только self-метрики (process_*, go_*)" style="color:var(--warning);cursor:help">⚠ только self</span>`;
        }
    } catch(e) {
        el.innerHTML = `<span style="color:var(--critical)">ошибка</span>`;
    }
}

async function checkOverviewMetrics(host, rowId, services) {
    await Promise.all(services.map((svc, i) =>
        checkExporterMetrics(host, svc.port, svc.name, `${rowId}-ov-mc-${i}`)
    ));
}

async function checkAllMetrics(host, rowId) {
    const tbody = document.querySelector(`#${rowId}-services tbody`);
    if (!tbody) return;
    const rows = tbody.querySelectorAll('tr');
    const promises = [];
    rows.forEach((row, i) => {
        const cells = row.querySelectorAll('td');
        if (cells.length < 6) return;
        const service = cells[1].textContent.trim();
        const port = parseInt(cells[2].textContent.replace(/[^0-9]/g, ''), 10);
        if (!port) return;
        promises.push(checkExporterMetrics(host, port, service, `${rowId}-mc-${i}`));
    });
    await Promise.all(promises);
}

// ═══════════════════════════════════════
// Владельцы — управление
// ═══════════════════════════════════════

let _ownerData = {}; // { ownerName: [serverName, ...], ... }

async function renderOwnersMgmt() {
    const el = $('#view-owners');
    el.innerHTML = LOADER;

    const [assignments, nodes] = await Promise.all([
        api('/api/owner_assignments'),
        api('/api/nodes'),
    ]);
    _ownerData = assignments || {};

    const allServers = nodes.map(n => n.Node).sort();
    // Build node→system_name map
    const _nodeSystem = {};
    nodes.forEach(n => { _nodeSystem[n.Node] = n.Meta?.system_name || '-'; });

    function assignedServers() {
        const s = new Set();
        Object.values(_ownerData).forEach(arr => arr.forEach(sv => s.add(sv)));
        return s;
    }

    function renderContent() {
        const owners = Object.keys(_ownerData).sort();
        const assigned = assignedServers();
        const freeServers = allServers.filter(s => !assigned.has(s));

        let html = `
            <h2 class="page-title">Владельцы</h2>
            <div class="arch-toolbar">
                <span style="font-size:12px;color:var(--text-muted)">Назначение владельцев серверам. Синхронизация с Consul.</span>
                <div style="margin-left:auto;display:flex;gap:8px">
                    <button class="btn-export admin-only" onclick="ownerAdd()">+ Владелец</button>
                    <button class="btn-export admin-only" onclick="ownerSave()">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:14px;height:14px"><path d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/></svg>
                        Сохранить
                    </button>
                </div>
            </div>`;

        if (owners.length === 0) {
            html += `<div class="empty-state"><p>Нет владельцев. Нажмите «+ Владелец» чтобы добавить.</p></div>`;
        } else {
            html += `<div class="table-wrapper"><table class="data-table"><thead><tr>
                <th style="width:30px"></th>
                <th style="width:22%">Владелец</th>
                <th>ИС / Серверы</th>
                <th style="width:320px">Добавить сервер</th>
                <th style="width:90px"></th>
            </tr></thead><tbody>`;

            owners.forEach((owner, oi) => {
                const servers = _ownerData[owner] || [];
                // Group servers by system_name
                const bySystem = {};
                servers.forEach(s => {
                    const sys = _nodeSystem[s] || '-';
                    if (!bySystem[sys]) bySystem[sys] = [];
                    bySystem[sys].push(s);
                });
                const systemCount = Object.keys(bySystem).length;
                const summaryText = servers.length === 0
                    ? '<span style="color:var(--text-muted);font-size:12px">нет серверов</span>'
                    : `<span style="font-size:12px;color:var(--text-muted)">${systemCount} ИС, ${servers.length} серверов</span>`;

                const freeOpts = freeServers.map(s => `<option value="${s}">${s}</option>`).join('');
                const ownerRowId = `owner-row-${oi}`;
                html += `<tr class="expandable-row" onclick="toggleOwnerRow('${ownerRowId}', this)" style="cursor:pointer">
                    <td>${chevronIcon()}</td>
                    <td class="cell-name">${owner}</td>
                    <td>${summaryText}</td>
                    <td onclick="event.stopPropagation()">
                        <div class="admin-only" style="display:flex;gap:6px">
                            <select id="ownerSel-${owner.replace(/\s/g, '_')}" style="flex:1;background:var(--bg);border:1px solid var(--border);border-radius:6px;padding:6px 8px;color:var(--text);font-size:13px" onclick="event.stopPropagation()">
                                <option value="">— выберите —</option>
                                ${freeOpts}
                            </select>
                            <button class="btn-export" style="padding:6px 14px;font-size:13px" onclick="event.stopPropagation(); ownerAssignServer('${owner}')">Добавить</button>
                        </div>
                    </td>
                    <td onclick="event.stopPropagation()"><button class="btn-export admin-only" style="padding:6px 14px;font-size:13px;color:var(--critical);border-color:var(--critical)" onclick="event.stopPropagation(); ownerDelete('${owner}')" title="Удалить владельца">Удалить</button></td>
                </tr>
                <tr class="expand-content" id="${ownerRowId}">
                    <td colspan="5">
                        <div class="expand-body" style="padding:12px 16px">
                            ${servers.length === 0 ? '<div style="color:var(--text-muted);font-size:13px">Нет привязанных серверов</div>' :
                            `<table class="data-table nested-table">
                                <thead><tr><th style="width:200px">ИС</th><th>Серверы</th></tr></thead>
                                <tbody>
                                    ${Object.keys(bySystem).sort().map((sys, si) => {
                                        const sorted = bySystem[sys].sort();
                                        const limit = 3;
                                        const hasMore = sorted.length > limit;
                                        const listId = `${ownerRowId}-sys-${si}`;
                                        return `<tr>
                                            <td style="vertical-align:top;padding:10px 12px"><span class="badge badge-system">${sys}</span><br><span style="color:var(--text-muted);font-size:11px">${sorted.length} серв.</span></td>
                                            <td style="padding:10px 12px">
                                                <div style="display:flex;flex-wrap:wrap;gap:6px 10px">
                                                    ${sorted.slice(0, limit).map(s => `<span class="badge badge-dc" style="${isAdmin() ? 'cursor:pointer;' : ''}padding:5px 10px" title="${isAdmin() ? 'Убрать' : ''}" onclick="event.stopPropagation(); ownerRemoveServer('${owner}', '${s}')">${s}${isAdmin() ? ' &times;' : ''}</span>`).join('')}
                                                </div>
                                                ${hasMore ? `<div id="${listId}-extra" style="display:none;flex-wrap:wrap;gap:6px 10px;margin-top:8px">
                                                    ${sorted.slice(limit).map(s => `<span class="badge badge-dc" style="${isAdmin() ? 'cursor:pointer;' : ''}padding:5px 10px" title="${isAdmin() ? 'Убрать' : ''}" onclick="event.stopPropagation(); ownerRemoveServer('${owner}', '${s}')">${s}${isAdmin() ? ' &times;' : ''}</span>`).join('')}
                                                </div>
                                                <button class="btn-export" style="padding:3px 12px;font-size:11px;margin-top:8px;width:fit-content" onclick="event.stopPropagation(); toggleOwnerServers('${listId}', this)">ещё ${sorted.length - limit} ▼</button>` : ''}
                                            </td>
                                        </tr>`;
                                    }).join('')}
                                </tbody>
                            </table>`}
                        </div>
                    </td>
                </tr>`;
            });
            html += `</tbody></table></div>`;
        }

        // Unassigned servers
        const unassigned = freeServers;
        if (unassigned.length > 0) {
            html += `<div style="margin-top:24px">
                <h3 style="font-size:14px;color:var(--text-muted);margin-bottom:8px">Серверы без владельца (${unassigned.length})</h3>
                <div style="display:flex;flex-wrap:wrap;gap:4px">
                    ${unassigned.map(s => `<span class="badge badge-env" style="font-size:11px">${s}</span>`).join(' ')}
                </div>
            </div>`;
        }

        el.innerHTML = html;
    }

    window._ownersRender = renderContent;
    window._ownersAllServers = allServers;
    renderContent();
}

function toggleOwnerServers(listId, btn) {
    const extra = document.getElementById(listId + '-extra');
    if (!extra) return;
    if (!btn.dataset.label) btn.dataset.label = btn.textContent;
    const hidden = extra.style.display === 'none';
    extra.style.display = hidden ? 'flex' : 'none';
    btn.textContent = hidden ? 'свернуть ▲' : btn.dataset.label;
}

function toggleOwnerRow(rowId, triggerRow) {
    const expandRow = document.getElementById(rowId);
    if (!expandRow) return;
    const isOpen = expandRow.classList.contains('open');
    const table = triggerRow.closest('table');
    table.querySelectorAll('.expand-content.open').forEach(r => { r.classList.remove('open'); r.previousElementSibling?.classList.remove('expanded'); });
    if (!isOpen) { expandRow.classList.add('open'); triggerRow.classList.add('expanded'); }
}

function ownerAdd() {
    if (!isAdmin()) return;
    const name = prompt('Имя владельца:');
    if (!name || !name.trim()) return;
    const n = name.trim();
    if (_ownerData[n]) { alert('Владелец уже существует'); return; }
    _ownerData[n] = [];
    window._ownersRender();
}

function ownerDelete(name) {
    if (!isAdmin()) return;
    if (!confirm(`Удалить владельца «${name}» и отвязать все серверы?`)) return;
    delete _ownerData[name];
    window._ownersRender();
}

function ownerAssignServer(owner) {
    if (!isAdmin()) return;
    const selId = `ownerSel-${owner.replace(/\s/g, '_')}`;
    const sel = document.getElementById(selId);
    if (!sel || !sel.value) return;
    _ownerData[owner].push(sel.value);
    window._ownersRender();
}

function ownerRemoveServer(owner, server) {
    if (!isAdmin()) return;
    _ownerData[owner] = (_ownerData[owner] || []).filter(s => s !== server);
    window._ownersRender();
}

async function ownerSave() {
    if (!isAdmin()) return;
    const res = await fetch('/api/owner_assignments', {
        method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(_ownerData)
    });
    const result = await res.json();
    const t = document.createElement('div');
    if (result.consul_errors && result.consul_errors.length) {
        t.className = 'toast toast-warn';
        t.textContent = `Сохранено, но Consul не обновлён для: ${result.consul_errors.join(', ')}`;
        document.body.appendChild(t); setTimeout(() => t.remove(), 5000);
    } else {
        t.className = 'toast toast-ok'; t.textContent = 'Владельцы сохранены и синхронизированы с Consul';
        document.body.appendChild(t); setTimeout(() => t.remove(), 2000);
    }
}

async function renderAnalytics() {
    const el = $('#view-analytics');
    el.innerHTML = LOADER;

    const data = await api('/api/analytics');
    const mon = data.monitoring;
    const isMon = data.is_monitoring || {};
    const unassigned = data.unassigned_servers || [];
    const expBySys = data.exporters_by_system || {};


    el.innerHTML = `
        <h2 class="page-title">Аналитика</h2>

        <!-- Сводка -->
        <div class="stats-grid">
            <div class="stat-card accent">
                <div class="stat-label">Всего серверов</div>
                <div class="stat-value">${mon.total}</div>
            </div>
            <div class="stat-card accent">
                <div class="stat-label">Всего ИС</div>
                <div class="stat-value">${isMon.total_is}</div>
            </div>
            <div class="stat-card passing">
                <div class="stat-label">Продвинутый мон.</div>
                <div class="stat-value">${mon.advanced}</div>
            </div>
            <div class="stat-card warning">
                <div class="stat-label">Базовый мон.</div>
                <div class="stat-value">${mon.basic}</div>
            </div>
            <div class="stat-card critical">
                <div class="stat-label">Без метаданных</div>
                <div class="stat-value">${unassigned.length}</div>
            </div>
        </div>

        <!-- Серверы без system_name -->
        ${unassigned.length > 0 ? `
        <div class="section-title" style="margin-top:24px">
            Серверы без метаданных (system_name не указан) — ${unassigned.length}
            <a href="/api/export/inventory" download="inventory.ini" class="btn-export" title="Скачать Ansible inventory.ini" onclick="event.stopPropagation()">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                inventory.ini
            </a>
        </div>
        <div class="table-wrapper">
            <table class="data-table">
                <thead><tr><th style="width:32px"></th><th>Серверы (${unassigned.length})</th></tr></thead>
                <tbody>
                    <tr class="expandable-row" onclick="toggleRow('unassigned-row', this)">
                        <td>${chevronIcon()}</td>
                        <td class="cell-muted">${unassigned.slice(0, 5).join(', ')}${unassigned.length > 5 ? ' и ещё ' + (unassigned.length - 5) + '...' : ''}</td>
                    </tr>
                    <tr class="expand-content" id="unassigned-row">
                        <td colspan="2">
                            <div class="expand-body" style="display:flex;flex-wrap:wrap;gap:6px;padding:12px">
                                ${unassigned.map(s => '<span class="tag">' + s + '</span>').join('')}
                            </div>
                        </td>
                    </tr>
                </tbody>
            </table>
        </div>` : ''}

        <!-- Графики -->
        <div class="section-title" style="margin-top:24px">Распределение</div>
        <div class="charts-grid">
            <div class="chart-card">
                <div class="chart-card-title">Серверы по ОС</div>
                <canvas id="chart-os"></canvas>
                <div class="chart-legend" id="legend-os"></div>
            </div>
            <div class="chart-card">
                <div class="chart-card-title">Серверы по дата-центрам</div>
                <canvas id="chart-dc"></canvas>
                <div class="chart-legend" id="legend-dc"></div>
            </div>
            <div class="chart-card">
                <div class="chart-card-title">Серверы по средам</div>
                <canvas id="chart-env"></canvas>
                <div class="chart-legend" id="legend-env"></div>
            </div>
            <div class="chart-card">
                <div class="chart-card-title">Мониторинг по средам</div>
                <canvas id="chart-mon-env"></canvas>
            </div>
            <div class="chart-card chart-card-wide">
                <div class="chart-card-title">Хосты по ИС</div>
                <canvas id="chart-hosts-system"></canvas>
            </div>
        </div>
    `;

    requestAnimationFrame(() => {
        const hostsBySystemCounts = {};
        Object.entries(data.hosts_by_system).forEach(([name, info]) => { if (name !== 'Unassigned') hostsBySystemCounts[name] = info.count; });
        drawBarChart('chart-hosts-system', hostsBySystemCounts, ['#6366f1', '#8b5cf6', '#a78bfa', '#22d3ee', '#34d399']);
        drawDonut('chart-dc', 'legend-dc', data.servers_by_dc, CHART_COLORS);
        drawDonut('chart-env', 'legend-env', data.servers_by_env, ['#6366f1', '#22d3ee', '#facc15', '#fb7185']);
        drawDonut('chart-os', 'legend-os', data.servers_by_os, ['#60a5fa', '#34d399', '#fb923c', '#e879f9']);
        drawMonitoringStackedBar('chart-mon-env', data.monitoring_by_env);
    });
}

// ─── Кольцевая диаграмма мониторинга ───

function drawMonitoringRing(canvasId, mon) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const size = 180;
    canvas.width = size * dpr; canvas.height = size * dpr;
    canvas.style.width = size + 'px'; canvas.style.height = size + 'px';
    ctx.scale(dpr, dpr);
    const cx = size / 2, cy = size / 2, outerR = size / 2 - 6, innerR = outerR * 0.72;
    const total = mon.total || 1;
    const segments = [{ val: mon.advanced, color: '#10b981' }, { val: mon.basic, color: '#f59e0b' }, { val: mon.none, color: '#334155' }];
    ctx.beginPath(); ctx.arc(cx, cy, outerR, 0, Math.PI * 2); ctx.arc(cx, cy, innerR, Math.PI * 2, 0, true); ctx.closePath(); ctx.fillStyle = 'rgba(255,255,255,0.03)'; ctx.fill();
    let startAngle = -Math.PI / 2;
    segments.forEach(seg => { if (seg.val === 0) return; const a = (seg.val / total) * Math.PI * 2; ctx.beginPath(); ctx.arc(cx, cy, outerR, startAngle, startAngle + a); ctx.arc(cx, cy, innerR, startAngle + a, startAngle, true); ctx.closePath(); ctx.fillStyle = seg.color; ctx.fill(); startAngle += a; });
}

// ─── Stacked bar мониторинга ───

function drawMonitoringStackedBar(canvasId, dataObj) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const entries = Object.entries(dataObj);
    const barH = 36, gap = 14, labelW = 140, padTop = 8, padBottom = 30;
    const totalH = padTop + entries.length * (barH + gap) - gap + padBottom;
    const levelColors = { advanced: '#10b981', basic: '#f59e0b', none: '#334155' };
    const levelLabels = { advanced: 'Продвинутый', basic: 'Базовый', none: 'Нет' };
    const parentW = canvas.parentElement.clientWidth - 40;
    canvas.width = parentW * dpr; canvas.height = totalH * dpr;
    canvas.style.width = parentW + 'px'; canvas.style.height = totalH + 'px';
    ctx.scale(dpr, dpr);
    const barArea = parentW - labelW - 20;
    entries.forEach(([label, levels], i) => {
        const y = padTop + i * (barH + gap);
        const total = Object.values(levels).reduce((s, v) => s + v, 0);
        if (total === 0) return;
        ctx.fillStyle = '#94a3b8'; ctx.font = "500 12px 'Inter', sans-serif"; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText(label, labelW - 10, y + barH / 2);
        ctx.fillStyle = 'rgba(255,255,255,0.03)'; roundRect(ctx, labelW, y, barArea, barH, 6); ctx.fill();
        let x = labelW;
        ['advanced', 'basic', 'none'].forEach(level => { const val = levels[level] || 0; if (val === 0) return; const w = (val / total) * barArea; ctx.fillStyle = levelColors[level]; roundRect(ctx, x, y, w, barH, x === labelW ? 6 : 0); ctx.fill(); if (w > 28) { ctx.fillStyle = level === 'none' ? '#94a3b8' : '#fff'; ctx.font = "700 12px 'JetBrains Mono', monospace"; ctx.textAlign = 'center'; ctx.fillText(val, x + w / 2, y + barH / 2); } x += w; });
    });
    const ly = totalH - 18; let lx = labelW;
    ['advanced', 'basic', 'none'].forEach(level => { ctx.fillStyle = levelColors[level]; roundRect(ctx, lx, ly, 12, 12, 3); ctx.fill(); ctx.fillStyle = '#94a3b8'; ctx.font = "500 11px 'Inter', sans-serif"; ctx.textAlign = 'left'; ctx.fillText(levelLabels[level], lx + 16, ly + 6); lx += ctx.measureText(levelLabels[level]).width + 30; });
}

// ─── Кольцевая диаграмма (Donut) ───

function drawDonut(canvasId, legendId, dataObj, colors) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.parentElement;
    const size = Math.min(rect.clientWidth - 40, 220);
    canvas.width = size * dpr; canvas.height = size * dpr;
    canvas.style.width = size + 'px'; canvas.style.height = size + 'px';
    ctx.scale(dpr, dpr);
    const entries = Object.entries(dataObj);
    const total = entries.reduce((s, [, v]) => s + v, 0);
    if (total === 0) return;
    const cx = size / 2, cy = size / 2, outerR = size / 2 - 8, innerR = outerR * 0.6;
    let startAngle = -Math.PI / 2;
    entries.forEach(([, value], i) => { const a = (value / total) * Math.PI * 2; ctx.beginPath(); ctx.arc(cx, cy, outerR, startAngle, startAngle + a); ctx.arc(cx, cy, innerR, startAngle + a, startAngle, true); ctx.closePath(); ctx.fillStyle = colors[i % colors.length]; ctx.fill(); startAngle += a; });
    ctx.fillStyle = '#e2e8f0'; ctx.font = `700 ${Math.round(size * 0.14)}px 'JetBrains Mono', monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(total, cx, cy - 6);
    ctx.fillStyle = '#64748b'; ctx.font = `500 ${Math.round(size * 0.06)}px 'Inter', sans-serif`; ctx.fillText('ВСЕГО', cx, cy + 14);
    const legendEl = document.getElementById(legendId);
    if (legendEl) {
        legendEl.innerHTML = entries.map(([label, value], i) => {
            const pct = Math.round((value / total) * 100);
            return `<div class="legend-item"><span class="legend-color" style="background:${colors[i % colors.length]}"></span><span class="legend-label">${label}</span><span class="legend-value">${value} <span class="legend-pct">(${pct}%)</span></span></div>`;
        }).join('');
    }
}

// ─── Горизонтальная столбчатая диаграмма ───

function drawBarChart(canvasId, dataObj, colors) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const entries = Object.entries(dataObj);
    const maxVal = Math.max(...entries.map(([, v]) => v), 1);
    const barH = 28, gap = 8, labelW = 160, valueW = 50, padTop = 8, padBottom = 8;
    const totalH = padTop + entries.length * (barH + gap) - gap + padBottom;
    const parentW = canvas.parentElement.clientWidth - 40;
    canvas.width = parentW * dpr; canvas.height = totalH * dpr;
    canvas.style.width = parentW + 'px'; canvas.style.height = totalH + 'px';
    ctx.scale(dpr, dpr);
    const barArea = parentW - labelW - valueW - 20;
    entries.forEach(([label, value], i) => {
        const y = padTop + i * (barH + gap); const barW = Math.max((value / maxVal) * barArea, 4);
        ctx.fillStyle = '#94a3b8'; ctx.font = "500 12px 'Inter', sans-serif"; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText(label, labelW - 10, y + barH / 2);
        ctx.fillStyle = 'rgba(255,255,255,0.03)'; roundRect(ctx, labelW, y, barArea, barH, 4); ctx.fill();
        ctx.fillStyle = colors[i % colors.length]; roundRect(ctx, labelW, y, barW, barH, 4); ctx.fill();
        ctx.fillStyle = '#e2e8f0'; ctx.font = "600 13px 'JetBrains Mono', monospace"; ctx.textAlign = 'left'; ctx.fillText(value, labelW + barArea + 10, y + barH / 2);
    });
}

// ─── Stacked bar (состояние по ДЦ) ───

function drawStackedBar(canvasId, dataObj) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const entries = Object.entries(dataObj);
    const barH = 32, gap = 12, labelW = 140, padTop = 8, padBottom = 8;
    const totalH = padTop + entries.length * (barH + gap) - gap + padBottom;
    const statusColors = { passing: '#10b981', warning: '#f59e0b', critical: '#ef4444' };
    const parentW = canvas.parentElement.clientWidth - 40;
    canvas.width = parentW * dpr; canvas.height = totalH * dpr;
    canvas.style.width = parentW + 'px'; canvas.style.height = totalH + 'px';
    ctx.scale(dpr, dpr);
    const barArea = parentW - labelW - 20;
    entries.forEach(([dc, statuses], i) => {
        const y = padTop + i * (barH + gap); const total = Object.values(statuses).reduce((s, v) => s + v, 0); if (total === 0) return;
        ctx.fillStyle = '#94a3b8'; ctx.font = "500 12px 'Inter', sans-serif"; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText(dc, labelW - 10, y + barH / 2);
        ctx.fillStyle = 'rgba(255,255,255,0.03)'; roundRect(ctx, labelW, y, barArea, barH, 4); ctx.fill();
        let x = labelW;
        ['passing', 'warning', 'critical'].forEach(status => { const val = statuses[status] || 0; if (val === 0) return; const w = (val / total) * barArea; ctx.fillStyle = statusColors[status]; roundRect(ctx, x, y, w, barH, x === labelW ? 4 : 0); ctx.fill(); if (w > 30) { ctx.fillStyle = '#fff'; ctx.font = "600 11px 'JetBrains Mono', monospace"; ctx.textAlign = 'center'; ctx.fillText(val, x + w / 2, y + barH / 2); } x += w; });
    });
}

// ─── Canvas: скруглённый прямоугольник ───

function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r); ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}

// ═══════════════════════════════════════
// Раскрытие / Сворачивание строк
// ═══════════════════════════════════════

function toggleRow(rowId, triggerRow) {
    const expandRow = document.getElementById(rowId);
    if (!expandRow) return;
    const isOpen = expandRow.classList.contains('open');
    const table = triggerRow.closest('table');
    table.querySelectorAll('.expand-content.open').forEach(r => { r.classList.remove('open'); r.previousElementSibling?.classList.remove('expanded'); });
    if (!isOpen) {
        expandRow.classList.add('open'); triggerRow.classList.add('expanded');
        // Auto-check exporter liveness if not checked yet
        if (!expandRow.dataset.aliveChecked) {
            expandRow.dataset.aliveChecked = '1';
            checkExportersAlive(rowId);
        }
    }
}

async function toggleHostRow(rowId, triggerRow, nodeName) {
    const expandRow = document.getElementById(rowId);
    if (!expandRow) return;
    const isOpen = expandRow.classList.contains('open');
    const table = triggerRow.closest('tbody');
    table.querySelectorAll('.nested-expand.open').forEach(r => { r.classList.remove('open'); r.previousElementSibling?.classList.remove('expanded'); });
    if (!isOpen) {
        expandRow.classList.add('open'); triggerRow.classList.add('expanded');
        const bodyEl = document.getElementById(`${rowId}-body`);
        if (bodyEl.dataset.loaded) return;
        bodyEl.dataset.loaded = '1';
        const data = await api(`/api/nodes/${nodeName}`);
        const node = data.node, services = data.services || [], checks = data.checks || [];
        const critCount = checks.filter(c => c.Status === 'critical').length;
        const warnCount = checks.filter(c => c.Status === 'warning').length;
        const passCount = checks.filter(c => c.Status === 'passing').length;

        bodyEl.innerHTML = `
            <div class="expand-tabs">
                <button class="tab active" onclick="event.stopPropagation(); switchExpandTab(this, '${rowId}-overview')">Обзор</button>
                <button class="tab" onclick="event.stopPropagation(); switchExpandTab(this, '${rowId}-services')">Экспортеры <span class="tab-count">${services.length}</span></button>
                <button class="tab" onclick="event.stopPropagation(); switchExpandTab(this, '${rowId}-health')">Проверки <span class="tab-count">${checks.length}</span></button>
                <button class="tab" onclick="event.stopPropagation(); switchExpandTab(this, '${rowId}-network')">Сеть</button>
            </div>
            <div class="expand-panel active" id="${rowId}-overview">
                <div class="info-grid">
                    <div class="info-card">
                        <div class="info-card-title">Система</div>
                        <div class="info-row"><span class="info-key">ОС</span><span class="info-value">${node.Meta.os}</span></div>
                        <div class="info-row"><span class="info-key">Ядро</span><span class="info-value">${node.Meta.kernel}</span></div>
                        <div class="info-row"><span class="info-key">CPU</span><span class="info-value">${node.Meta.cpu}</span></div>
                        <div class="info-row"><span class="info-key">RAM</span><span class="info-value">${node.Meta.ram}</span></div>
                        <div class="info-row"><span class="info-key">Диск</span><span class="info-value">${node.Meta.disk}</span></div>
                    </div>
                    <div class="info-card">
                        <div class="info-card-title">Организация</div>
                        <div class="info-row"><span class="info-key">Среда</span><span class="info-value">${node.Meta.environment}</span></div>
                        <div class="info-row"><span class="info-key">Команда</span><span class="info-value">${node.Meta.team}</span></div>
                        <div class="info-row"><span class="info-key">Дата-центр</span><span class="info-value">${node.Datacenter}</span></div>
                        <div class="info-row"><span class="info-key">ИС</span><span class="info-value">${node.Meta.system_name || '-'}</span></div>
                        <div class="info-row"><span class="info-key">ID узла</span><span class="info-value">${node.ID}</span></div>
                    </div>
                    <div class="info-card">
                        <div class="info-card-title">Состояние</div>
                        <div class="info-row"><span class="info-key">Норма</span><span class="info-value" style="color:var(--passing)">${passCount}</span></div>
                        <div class="info-row"><span class="info-key">Предупр.</span><span class="info-value" style="color:var(--warning)">${warnCount}</span></div>
                        <div class="info-row"><span class="info-key">Критич.</span><span class="info-value" style="color:var(--critical)">${critCount}</span></div>
                    </div>
                </div>
            </div>
            <div class="expand-panel" id="${rowId}-services">
                ${services.length === 0 ? '<div class="empty-state"><p>Нет экспортеров</p></div>' :
                `<table class="data-table nested-table">
                    <thead><tr><th>Статус</th><th>Экспортер</th><th>Порт</th><th>Версия</th><th>Теги</th></tr></thead>
                    <tbody>${services.map((svc, si) => {
                        return `<tr><td><span id="${rowId}-hsvc-status-${si}" class="status-dot status-unknown" title="Проверка..."></span></td><td class="cell-name">${svc.Service}</td><td><span class="port-badge">:${svc.Port}</span></td><td class="cell-mono">${svc.Meta?.version || '-'}</td><td>${svc.Tags.slice(0, 5).map(t => `<span class="tag ${getTagClass(t)}">${t}</span>`).join(' ')}</td></tr>`;
                    }).join('')}</tbody>
                </table>`}
            </div>
            <div class="expand-panel" id="${rowId}-health">
                ${checks.map(c => `<div class="check-item"><div class="check-status ${c.Status}">${statusIcon(c.Status)}</div><div class="check-body"><div class="check-name">${c.Name}</div><div class="check-output">${c.Output}</div></div></div>`).join('')}
            </div>
            <div class="expand-panel" id="${rowId}-network">
                <div class="info-grid">
                    <div class="info-card">
                        <div class="info-card-title">Адреса</div>
                        <div class="info-row"><span class="info-key">LAN</span><span class="info-value">${node.TaggedAddresses?.lan || node.Address}</span></div>
                        <div class="info-row"><span class="info-key">WAN</span><span class="info-value">${node.TaggedAddresses?.wan || '-'}</span></div>
                        <div class="info-row"><span class="info-key">Основной</span><span class="info-value">${node.Address}</span></div>
                    </div>
                    <div class="info-card">
                        <div class="info-card-title">Открытые порты</div>
                        ${services.map(svc => `<div class="info-row"><span class="info-key">${svc.Service}</span><span class="info-value">:${svc.Port}</span></div>`).join('')}
                    </div>
                </div>
            </div>`;
        // Auto-check exporter liveness
        if (services.length > 0) {
            checkExportersAliveFor(rowId, node.Address, services.map((s,si) => ({name:s.Service, port:s.Port, idx:si})), 'hsvc-status');
        }
    }
}

function switchExpandTab(tabEl, panelId) {
    const parent = tabEl.closest('.expand-body');
    parent.querySelectorAll('.expand-tabs .tab').forEach(t => t.classList.remove('active'));
    tabEl.classList.add('active');
    parent.querySelectorAll('.expand-panel').forEach(p => p.classList.remove('active'));
    document.getElementById(panelId)?.classList.add('active');
}

// ─── Загрузка индикатора режима ───
async function toggleSystemMonitoring(sysName, isChecked) {
    try {
        await fetch('/api/admin/toggle-monitored-system', {
            method: 'POST', headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({system_name: sysName})
        });
        // Update card visually
        const cardId = 'sys-card-' + sysName.replace(/[^a-zA-Z0-9]/g, '_');
        const card = document.getElementById(cardId);
        if (card) {
            card.classList.toggle('system-monitored', isChecked);
        }
    } catch(e) {
        console.error('Toggle monitoring error:', e);
    }
}

async function loadModeIndicator() {
    try {
        const data = await api('/api/mode');
        const el = document.getElementById('connectionStatus');
        if (!el) return;
        if (data.mode === 'live') {
            el.innerHTML = '<span class="status-dot status-passing"></span><span>Consul API (боевой)</span>';
        } else {
            el.innerHTML = '<span class="status-dot status-warning"></span><span>Тестовый режим</span>';
        }
    } catch(e) {}
}

// ─── Инициализация ───
document.addEventListener('DOMContentLoaded', () => {
    // Сначала узнаём пользователя и роль, чтобы не показать читателю кнопки изменения.
    const ready = window.catalogAuth ? window.catalogAuth.ready : Promise.resolve();
    ready.finally(() => {
        navigate('dashboard');
        loadModeIndicator();
    });
});

window.addEventListener('catalog-permissions-changed', () => navigate(currentView));
