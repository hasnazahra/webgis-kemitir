/* AquaGIS — WebGIS statis Desa Kemitir. Data GeoJSON dikonversi dari SHP EPSG:32749 ke WGS 84. */
(() => {
  'use strict';

  const DATA = {
    boundary: './data/batas_rt.geojson',
    sources: './data/titik_sumber_air.geojson',
    buffers: {
      100: './data/buffer_100m.geojson',
      200: './data/buffer_200m.geojson',
      400: './data/buffer_400m.geojson',
      600: './data/buffer_600m.geojson',
      1000: './data/buffer_1km.geojson'
    }
  };
  const BUFFER_STYLE = {
    100: { color: '#1d6fb0', fillColor: '#1d6fb0' },
    200: { color: '#20a7b6', fillColor: '#20a7b6' },
    400: { color: '#42a47a', fillColor: '#42a47a' },
    600: { color: '#e5a34b', fillColor: '#e5a34b' },
    1000: { color: '#9678c8', fillColor: '#9678c8' }
  };
  const CLASS_STYLE = {
    'Kelas 1': { color: '#48a77b', fill: '#65bd91', label: 'Rendah', key: 'low' },
    'Kelas 2': { color: '#d3a337', fill: '#f0ca69', label: 'Sedang', key: 'mid' },
    'Kelas 3': { color: '#ca625e', fill: '#e98980', label: 'Tinggi', key: 'high' }
  };
  const fmt = (value, digits = 0) => Number(value || 0).toLocaleString('id-ID', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const safe = (value) => String(value ?? '—').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const clean = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();
  const byId = (id) => document.getElementById(id);
  let map;
  let boundaryLayer;
  let sourceLayer;
  let bufferLayers = {};
  let boundaryFeatures = [];
  let sourceFeatures = [];
  let selectedReset = null;
  let rtRows = [];
  let toastTimer;

  function toast(message) {
    const node = byId('toast');
    node.textContent = message;
    node.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => node.classList.remove('show'), 2600);
  }

  function classInfo(value) {
    const key = String(value || '').trim();
    return CLASS_STYLE[key] || { color: '#91a1a5', fill: '#c4cece', label: 'Tidak diklasifikasikan', key: 'neutral' };
  }

  function isPopulated(properties) {
    return Number(properties.Jml_warga || 0) > 0;
  }

  function setMapStatus(text) {
    byId('mapStatus').textContent = text;
  }

  function baseBoundaryStyle(feature) {
    const p = feature.properties || {};
    if (!isPopulated(p)) {
      return { color: '#83949b', weight: 1.25, opacity: .9, fillColor: '#ffffff', fillOpacity: 0, dashArray: '4 4', lineCap: 'round' };
    }
    const c = classInfo(p.kelas_keb);
    return { color: '#ffffff', weight: 1.4, opacity: .98, fillColor: c.fill, fillOpacity: .48, lineJoin: 'round' };
  }

  function selectLayer(layer, reset) {
    if (selectedReset) selectedReset();
    selectedReset = reset;
    if (layer && typeof layer.setStyle === 'function') {
      layer.setStyle({ color: '#123e55', weight: 3, opacity: 1, fillOpacity: .86 });
      if (layer.bringToFront) layer.bringToFront();
    }
  }

  function detailStat(label, value) {
    return `<div class="detail-stat"><span>${safe(label)}</span><strong>${safe(value)}</strong></div>`;
  }

  function showRTDetail(properties, layer) {
    const p = properties || {};
    const populated = isPopulated(p);
    const cls = classInfo(p.kelas_keb);
    const name = clean(p.nmsls) || 'Area tanpa nama';
    const clsMarkup = populated ? `<span class="detail-class ${cls.key}">${safe(p.kelas_keb)} · ${safe(cls.label)}</span>` : '<span class="detail-class">Area nonpenduduk</span>';
    byId('detailContent').className = '';
    byId('detailContent').innerHTML = `
      <span class="detail-object-tag">▰ ${populated ? 'WILAYAH RT' : 'AREA NONPENDUDUK'}</span>
      <div class="detail-object-name">${safe(name)}</div>
      <p class="detail-object-sub">Desa ${safe(p.nmdesa || 'Kemitir')} · ${safe(p.nmdusun || 'Nama dusun tidak tersedia')}</p>
      ${populated ? `<div class="detail-highlight"><span>Total kebutuhan air harian</span><strong>${fmt(p.air_RT_l_d, 2)} <small style="font-size:10px;font-weight:650">liter/hari</small></strong></div>` : `<div class="detail-highlight"><span>Status data penduduk</span><strong>0 <small style="font-size:10px;font-weight:650">jiwa</small></strong></div>`}
      ${detailStat('Jumlah penduduk', `${fmt(p.Jml_warga)} jiwa`)}
      ${detailStat('Kebutuhan per kapita', populated ? `${fmt(p.air_l_day, 2)} liter/orang/hari` : '—')}
      ${detailStat('Kelas kebutuhan', '')}<div style="margin:-3px 0 10px">${clsMarkup}</div>
      ${detailStat('Kecamatan', p.nmkec || 'Sumowono')}
      ${detailStat('Kabupaten', p.nmkab || 'Semarang')}
      ${detailStat('Sumber data', p.sumber || '—')}
    `;
    if (layer) selectLayer(layer, () => boundaryLayer && boundaryLayer.resetStyle(layer));
  }

  function typeKey(type) {
    const value = clean(type).toLowerCase();
    if (value.includes('tandon')) return 'tandon';
    if (value.includes('sumur')) return 'sumur';
    if (value.includes('mata air')) return 'mata-air';
    if (value.includes('sungai')) return 'sungai';
    if (value.includes('pamsima')) return 'pamsimas';
    return 'other';
  }

  function showSourceDetail(properties, layer) {
    const p = properties || {};
    const name = clean(p.Lokasi) || clean(p.Jenis) || 'Sumber air';
    const jenis = clean(p.Jenis) || 'Sumber air';
    const kondisi = clean(p.Kondisi) || 'Tidak diketahui';
    const lokasi = clean(p['RT/RW']) || 'Tidak tercatat';
    const asal = clean(p.Sumber) || 'Tidak tercatat';
    const x = p.X !== undefined && p.X !== null ? fmt(p.X, 2) : '—';
    const y = p.Y !== undefined && p.Y !== null ? fmt(p.Y, 2) : '—';

    const detailMarkup = `
      <span class="detail-object-tag">● TITIK SUMBER AIR</span>
      <div class="detail-object-name">${safe(name)}</div>
      <p class="detail-object-sub">${safe(p.ID || 'Tanpa ID')} · ${safe(jenis)}</p>
      <div class="detail-highlight"><span>Kondisi sumber air</span><strong style="font-size:17px">${safe(kondisi)}</strong></div>
      ${detailStat('ID sumber air', p.ID || '—')}
      ${detailStat('Jenis sumber air', jenis)}
      ${detailStat('Nama / lokasi', name)}
      ${detailStat('Wilayah RT/RW', lokasi)}
      ${detailStat('Asal / sumber air', asal)}
      ${detailStat('Kondisi', kondisi)}
      ${detailStat('Koordinat X (UTM)', x)}
      ${detailStat('Koordinat Y (UTM)', y)}
      <div class="detail-footnote" style="margin-top:10px"><span>i</span><p>Informasi ditampilkan berdasarkan atribut titik sumber air pada data SHP yang digunakan.</p></div>
    `;
    byId('detailContent').className = '';
    byId('detailContent').innerHTML = detailMarkup;

    if (layer) {
      const old = layer.options.radius || 7;
      selectLayer(layer, () => layer.setStyle({ radius: old, weight: 2, color: '#fff', fillOpacity: .98 }));
      layer.setStyle({ radius: 10, weight: 3, color: '#14394b', fillOpacity: 1 });
      const popupMarkup = `
        <div class="source-popup">
          <strong>${safe(name)}</strong>
          <div><b>ID:</b> ${safe(p.ID || '—')}</div>
          <div><b>Jenis:</b> ${safe(jenis)}</div>
          <div><b>Lokasi:</b> ${safe(lokasi)}</div>
          <div><b>Asal:</b> ${safe(asal)}</div>
          <div><b>Kondisi:</b> ${safe(kondisi)}</div>
        </div>`;
      layer.bindPopup(popupMarkup, { maxWidth: 260, autoPan: true }).openPopup();
    }
  }

  function showBufferDetail(properties, radius, layer) {
    const p = properties || {};
    const color = BUFFER_STYLE[radius].color;
    byId('detailContent').className = '';
    byId('detailContent').innerHTML = `
      <span class="detail-object-tag" style="color:${color};background:${color}16">◌ ZONA BUFFER ${fmt(radius)} M</span>
      <div class="detail-object-name">${safe(p.ID || 'Sumber air')}</div>
      <p class="detail-object-sub">${safe(clean(p.Lokasi) || clean(p.Jenis) || 'Zona jangkauan sumber air')}</p>
      <div class="detail-highlight"><span>Atribut waktu pada SHP</span><strong style="color:${color}">${safe(clean(p.t_tempuh) || 'Tidak tersedia')}</strong></div>
      ${detailStat('Radius buffer', `${fmt(radius)} meter`)}
      ${detailStat('Jenis sumber', clean(p.Jenis) || '—')}
      ${detailStat('Lokasi', clean(p['RT/RW']) || '—')}
      ${detailStat('Kondisi', clean(p.Kondisi) || '—')}
      ${detailStat('Sumber air', clean(p.Sumber) || '—')}
      <div class="detail-footnote" style="margin-top:10px"><span>i</span><p>Nilai waktu ditampilkan dari field t_tempuh pada layer buffer, bukan hasil pengukuran rute jalan.</p></div>
    `;
    if (layer) selectLayer(layer, () => bufferLayers[radius] && bufferLayers[radius].resetStyle(layer));
  }

  function initMap() {
    if (!window.L) throw new Error('Leaflet tidak berhasil dimuat. Periksa koneksi internet lalu muat ulang halaman.');
    map = L.map('map', { zoomControl: false, preferCanvas: true, scrollWheelZoom: true });
    L.control.zoom({ position: 'topright' }).addTo(map);

    // Urutan tumpukan sesuai permintaan: titik sumber air > buffer > administrasi RT.
    map.createPane('boundaryPane');
    map.getPane('boundaryPane').style.zIndex = 390;
    map.createPane('bufferPane');
    map.getPane('bufferPane').style.zIndex = 420;
    map.createPane('sourcePane');
    map.getPane('sourcePane').style.zIndex = 650;

    // Basemap citra satelit Esri World Imagery.
    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 19,
      attribution: 'Tiles &copy; Esri — Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community'
    }).addTo(map);
    // Label referensi ditambahkan di atas citra agar nama tempat tetap terbaca.
    L.tileLayer('https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 19,
      pane: 'overlayPane',
      opacity: 0.9,
      attribution: '&copy; Esri'
    }).addTo(map);
    map.setView([-7.24, 110.33], 14);
  }

  function createBoundaryLayer(geojson) {
    boundaryFeatures = geojson.features || [];
    boundaryLayer = L.geoJSON(geojson, {
      pane: 'boundaryPane',
      style: baseBoundaryStyle,
      onEachFeature: (feature, layer) => {
        const p = feature.properties || {};
        const label = clean(p.nmsls) || 'Area tanpa nama';
        layer.bindTooltip(label, { sticky: true, direction: 'top' });
        layer.on('click', () => showRTDetail(p, layer));
      }
    });
    boundaryLayer.addTo(map);
    byId('toggleBoundary').checked = true;
  }

  function createSourceLayer(geojson) {
    sourceFeatures = geojson.features || [];
    sourceLayer = L.geoJSON(geojson, {
      pane: 'sourcePane',
      pointToLayer: (feature, latlng) => {
        const key = typeKey(feature.properties && feature.properties.Jenis);
        return L.circleMarker(latlng, { radius: 7, color: '#fff', weight: 2, fillColor: ({ tandon:'#258ab5', sumur:'#4f9b77', 'mata-air':'#1aa7a7', sungai:'#687fc0', pamsimas:'#9a75bc' })[key] || '#758c94', fillOpacity: .98 });
      },
      onEachFeature: (feature, layer) => {
        const p = feature.properties || {};
        layer.bindTooltip(`${clean(p.ID)} · ${clean(p.Jenis)}`, { sticky: true, direction: 'top' });
        layer.on('click', () => showSourceDetail(p, layer));
      }
    });
    sourceLayer.addTo(map);
    byId('toggleSources').checked = true;
  }

  function createBufferLayer(geojson, radius) {
    const style = BUFFER_STYLE[radius];
    const layer = L.geoJSON(geojson, {
      pane: 'bufferPane',
      style: () => ({ color: style.color, weight: 1.05, opacity: .78, fillColor: style.fillColor, fillOpacity: .13, dashArray: '3 3', lineJoin: 'round' }),
      onEachFeature: (feature, featureLayer) => {
        const p = feature.properties || {};
        featureLayer.bindTooltip(`${fmt(radius)} m · ${clean(p.ID)} · ${clean(p.t_tempuh)}`, { sticky: true });
        featureLayer.on('click', () => showBufferDetail(p, radius, featureLayer));
      }
    });
    bufferLayers[radius] = layer;
    // Semua zona buffer ditampilkan secara default dengan fill transparan.
    layer.addTo(map);
    const checkbox = document.querySelector(`[data-buffer="${radius}"]`);
    if (checkbox) checkbox.checked = true;
  }

  function renderStats() {
    // Simpan feature utuh (geometry + properties), karena tabel/grafik juga
    // membutuhkan geometri untuk menyorot RT terpilih pada peta.
    const populatedFeatures = boundaryFeatures.filter(feature => isPopulated(feature.properties || {}));
    const populated = populatedFeatures.map(feature => feature.properties || {});
    const population = populated.reduce((sum, p) => sum + Number(p.Jml_warga || 0), 0);
    const demand = populated.reduce((sum, p) => sum + Number(p.air_RT_l_d || 0), 0);
    byId('statPopulation').textContent = fmt(population);
    byId('statWater').textContent = `${fmt(demand, 2)} L`;
    byId('statRT').textContent = fmt(populatedFeatures.length);
    byId('statSources').textContent = fmt(sourceFeatures.length);
    const permanent = sourceFeatures.filter(f => clean(f.properties && f.properties.Kondisi).toLowerCase() === 'permanen').length;
    byId('statSourceFoot').textContent = `${permanent} permanen · ${sourceFeatures.length - permanent} musiman`;
    rtRows = populatedFeatures.sort((a,b) => clean(a.properties && a.properties.nmsls).localeCompare(clean(b.properties && b.properties.nmsls), 'id'));
  }

  function renderDemandChart() {
    const rows = rtRows.slice().sort((a,b) => Number(b.properties.air_RT_l_d || 0) - Number(a.properties.air_RT_l_d || 0));
    const max = Math.max(...rows.map(f => Number(f.properties.air_RT_l_d || 0)), 1);
    byId('demandChart').innerHTML = rows.map(f => {
      const p = f.properties;
      const cls = classInfo(p.kelas_keb);
      const width = Math.max(2, Number(p.air_RT_l_d || 0) / max * 100);
      return `<div class="bar-row" role="button" tabindex="0" data-rt="${safe(p.nmsls)}" title="Lihat ${safe(p.nmsls)} pada peta"><span class="bar-label">${safe(p.nmsls)}</span><span class="bar-track"><i class="bar-fill" style="display:block;width:${width}%;background:${cls.fill}"></i></span><span class="bar-value">${fmt(p.air_RT_l_d, 0)} L</span></div>`;
    }).join('');
    byId('demandChart').querySelectorAll('.bar-row').forEach(node => {
      const activate = () => focusRT(node.dataset.rt);
      node.addEventListener('click', activate);
      node.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); activate(); } });
    });
  }

  function renderClassSummary() {
    const counts = { 'Kelas 1': 0, 'Kelas 2': 0, 'Kelas 3': 0 };
    rtRows.forEach(f => { const key = clean(f.properties.kelas_keb); if (counts[key] !== undefined) counts[key] += 1; });
    const total = rtRows.length || 1;
    byId('classSummary').innerHTML = Object.entries(counts).map(([key, count]) => {
      const cls = classInfo(key);
      return `<div class="class-summary-row"><span>${cls.label}</span><div class="class-track"><i style="width:${count / total * 100}%;background:${cls.fill}"></i></div><strong>${count} RT</strong></div>`;
    }).join('');
  }

  function renderTable(query = '') {
    const normalized = query.trim().toLowerCase();
    const rows = rtRows.filter(f => {
      const p = f.properties;
      return !normalized || [p.nmsls, p.nmdusun, p.kelas_keb].some(v => clean(v).toLowerCase().includes(normalized));
    });
    byId('rtTableBody').innerHTML = rows.length ? rows.map(f => {
      const p = f.properties;
      const cls = classInfo(p.kelas_keb);
      return `<tr data-rt="${safe(p.nmsls)}"><td>${safe(p.nmsls)}</td><td>${safe(p.nmdusun || '—')}</td><td class="num">${fmt(p.Jml_warga)}</td><td class="num">${fmt(p.air_l_day, 2)}</td><td class="num">${fmt(p.air_RT_l_d, 2)}</td><td><span class="class-badge ${cls.key}">${safe(cls.label)}</span></td></tr>`;
    }).join('') : '<tr><td colspan="6" class="table-loading">Tidak ada data yang cocok dengan pencarian.</td></tr>';
    byId('tableCount').textContent = `Menampilkan ${rows.length} dari ${rtRows.length} RT berpenduduk`;
    byId('rtTableBody').querySelectorAll('tr[data-rt]').forEach(row => row.addEventListener('click', () => focusRT(row.dataset.rt)));
  }

  function focusRT(name) {
    const feature = boundaryFeatures.find(f => clean(f.properties && f.properties.nmsls).toLowerCase() === clean(name).toLowerCase());
    if (!feature || !boundaryLayer) return;
    if (!byId('toggleBoundary').checked) {
      byId('toggleBoundary').checked = true;
      map.addLayer(boundaryLayer);
    }
    const target = boundaryLayer.getLayers().find(layer => clean(layer.feature && layer.feature.properties && layer.feature.properties.nmsls).toLowerCase() === clean(name).toLowerCase());
    if (target) {
      map.fitBounds(target.getBounds(), { padding: [65, 65], maxZoom: 16 });
      showRTDetail(feature.properties, target);
      toast(`Menampilkan ${name}`);
    }
  }

  function focusSource(feature) {
    const id = clean(feature.properties && feature.properties.ID).toLowerCase();
    if (!byId('toggleSources').checked) {
      byId('toggleSources').checked = true;
      map.addLayer(sourceLayer);
    }
    const target = sourceLayer.getLayers().find(layer => clean(layer.feature && layer.feature.properties && layer.feature.properties.ID).toLowerCase() === id);
    if (target) {
      map.setView(target.getLatLng(), 17);
      showSourceDetail(feature.properties, target);
      toast(`Menampilkan ${feature.properties.ID}`);
    }
  }

  function runSearch() {
    const query = clean(byId('mapSearch').value).toLowerCase();
    const message = byId('searchMessage');
    if (!query) { message.textContent = 'Masukkan nama RT, ID, atau lokasi sumber air.'; return; }
    const rt = boundaryFeatures.find(f => clean(f.properties && f.properties.nmsls).toLowerCase().includes(query));
    if (rt) { message.textContent = `Ditemukan: ${rt.properties.nmsls}`; focusRT(rt.properties.nmsls); return; }
    const source = sourceFeatures.find(f => [f.properties && f.properties.ID, f.properties && f.properties.Lokasi, f.properties && f.properties.Jenis, f.properties && f.properties['RT/RW']].some(v => clean(v).toLowerCase().includes(query)));
    if (source) { message.textContent = `Ditemukan: ${source.properties.ID}`; focusSource(source); return; }
    message.textContent = 'Objek tidak ditemukan pada data yang tersedia.';
  }

  function downloadCSV() {
    const header = ['Wilayah_RT','Dusun','Jumlah_warga','Kebutuhan_liter_orang_hari','Kebutuhan_air_liter_hari','Kelas_kebutuhan'];
    const lines = [header, ...rtRows.map(f => {
      const p = f.properties;
      return [p.nmsls, p.nmdusun, p.Jml_warga, p.air_l_day, p.air_RT_l_d, p.kelas_keb];
    })];
    const csv = '\ufeff' + lines.map(row => row.map(value => `"${String(value ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'kebutuhan_air_per_RT_desa_kemitir.csv'; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
    toast('Data kebutuhan air per RT berhasil disiapkan untuk diunduh.');
  }

  function wireControls() {
    const bindToggle = (id, layerGetter, label) => {
      const input = byId(id);
      if (!input) return;
      input.addEventListener('change', event => {
        const layer = layerGetter();
        if (!layer) { toast(`Layer ${label} belum tersedia.`); event.target.checked = false; return; }
        if (event.target.checked) layer.addTo(map);
        else map.removeLayer(layer);
      });
    };
    bindToggle('toggleBoundary', () => boundaryLayer, 'batas RT');
    bindToggle('toggleSources', () => sourceLayer, 'titik sumber air');

    document.querySelectorAll('[data-buffer]').forEach(input => {
      input.addEventListener('change', event => {
        const radius = Number(event.target.dataset.buffer);
        const layer = bufferLayers[radius];
        if (!layer) { toast(`Buffer ${radius} m belum berhasil dimuat.`); event.target.checked = false; return; }
        if (event.target.checked) layer.addTo(map);
        else map.removeLayer(layer);
      });
    });
    byId('clearBuffers')?.addEventListener('click', () => {
      document.querySelectorAll('[data-buffer]').forEach(input => {
        input.checked = false;
        const layer = bufferLayers[Number(input.dataset.buffer)];
        if (layer) map.removeLayer(layer);
      });
      toast('Semua layer buffer dimatikan.');
    });
    byId('searchButton')?.addEventListener('click', runSearch);
    byId('mapSearch')?.addEventListener('keydown', event => { if (event.key === 'Enter') runSearch(); });
    byId('mapSearch')?.addEventListener('input', () => { if (!byId('mapSearch').value) byId('searchMessage').textContent = ''; });
    byId('resetMap')?.addEventListener('click', () => { if (boundaryLayer && boundaryLayer.getBounds().isValid()) map.fitBounds(boundaryLayer.getBounds(), { padding: [25, 25] }); });
    byId('downloadCsv')?.addEventListener('click', downloadCSV);
    byId('tableCsv')?.addEventListener('click', downloadCSV);
    byId('tableSearch')?.addEventListener('input', event => renderTable(event.target.value));
    document.querySelectorAll('.nav-link').forEach(link => link.addEventListener('click', () => {
      document.querySelectorAll('.nav-link').forEach(item => item.classList.remove('active'));
      link.classList.add('active');
      document.querySelector('.topnav')?.classList.remove('open');
    }));
    byId('mobileMenu')?.addEventListener('click', () => document.querySelector('.topnav')?.classList.toggle('open'));
  }

  async function fetchGeoJSON(url) {
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status} saat membaca ${url}`);
    const data = await response.json();
    if (!data || !Array.isArray(data.features)) throw new Error(`Format GeoJSON tidak valid: ${url}`);
    return data;
  }

  async function loadData() {
    const [boundary, sources] = await Promise.all([
      fetchGeoJSON(DATA.boundary),
      fetchGeoJSON(DATA.sources)
    ]);
    const buffers = {};
    const bufferErrors = [];
    await Promise.all(Object.entries(DATA.buffers).map(async ([radius, url]) => {
      try { buffers[radius] = await fetchGeoJSON(url); }
      catch (error) { bufferErrors.push({ radius, message: error.message }); }
    }));
    return { boundary, sources, buffers, bufferErrors };
  }

  function showTableError(message) {
    const body = byId('rtTableBody');
    if (body) body.innerHTML = `<tr><td colspan="6" class="table-loading">Data atribut gagal dimuat: ${safe(message)}</td></tr>`;
    if (byId('tableCount')) byId('tableCount').textContent = 'Data belum tersedia';
  }

  async function start() {
    try {
      initMap();
      const data = await loadData();
      createBoundaryLayer(data.boundary);
      createSourceLayer(data.sources);

      const loadedBuffers = [];
      for (const [radius, url] of Object.entries(DATA.buffers)) {
        const geojson = data.buffers[radius];
        if (!geojson) continue;
        try {
          createBufferLayer(geojson, Number(radius));
          loadedBuffers.push(radius);
        } catch (error) {
          console.error(`Gagal membuat buffer ${radius} m`, error);
          data.bufferErrors.push({ radius, message: error.message });
        }
      }

      // Pasang event kontrol sebelum komponen statistik dirender agar checkbox tetap responsif.
      wireControls();
      renderStats();
      renderDemandChart();
      renderClassSummary();
      renderTable();

      if (boundaryLayer.getBounds().isValid()) map.fitBounds(boundaryLayer.getBounds(), { padding: [30, 30] });
      const statusParts = [`${boundaryFeatures.length} poligon wilayah`, `${sourceFeatures.length} titik sumber air`, `${loadedBuffers.length} zona buffer`];
      if (data.bufferErrors.length) statusParts.push(`${data.bufferErrors.length} buffer gagal`);
      setMapStatus(statusParts.join(' · '));
      byId('detailContent').className = 'detail-empty';
      byId('detailContent').innerHTML = '<div class="empty-map-icon">⌖</div><strong>Belum ada objek dipilih</strong><p>Klik poligon RT, titik sumber air, atau zona buffer untuk melihat informasi lengkap.</p>';
      if (data.bufferErrors.length) {
        console.warn('Sebagian layer buffer gagal dimuat:', data.bufferErrors);
        toast('Peta dan data utama berhasil dimuat, tetapi ada buffer yang perlu diperiksa.');
      }
      setTimeout(() => map.invalidateSize(), 180);
    } catch (error) {
      console.error('Kesalahan saat memuat WebGIS:', error);
      setMapStatus('Gagal memuat data utama');
      showTableError(error.message);
      byId('detailContent').innerHTML = `<div class="detail-empty"><strong>Data belum berhasil dimuat</strong><p>${safe(error.message)}. Pastikan folder data berada di samping index.html dan jalankan melalui Live Server.</p></div>`;
      toast('Data utama gagal dimuat. Periksa folder data dan koneksi internet.');
    }
  }

  document.addEventListener('DOMContentLoaded', start);
})();
