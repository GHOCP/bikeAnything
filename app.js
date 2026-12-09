'use strict';
const seed = window.BIKE_DATA;
const view = document.querySelector('#view');
const editor = document.querySelector('#editor');
const form = document.querySelector('#edit-form');
const status = document.querySelector('#status');
const storageKey = 'bikeAnything.v1';
const macStorage = window.webkit?.messageHandlers?.saveWorkspace;
const savedState = macStorage ? window.bikeMacState : localStorage.getItem(storageKey);
const state = JSON.parse(savedState || 'null') || structuredClone({
  parts: seed.parts, rides: seed.rides, packing: seed.packing,
});
if (!state.bikes) {
  const brompton = {id: 'brompton', name: 'Brompton G Line', date: '', dateKind: 'purchase', photos: [], parts: []};
  const blacksnow = {id: 'build', name: 'Blacksnow Granite Pro', date: '', dateKind: 'assembly', photos: [], parts: state.parts};
  state.bikes = [blacksnow, brompton];
  state.rides = state.rides.map(({bike, ...ride}) => ({
    ...ride, bikeId: state.bikes.find(item => item.name === bike)?.id ?? brompton.id,
  }));
  delete state.parts;
}
const newId = () => globalThis.crypto?.randomUUID?.() || String(Date.now());
const bikeRoute = (bike, tab = '') => 'garage/' + bike.id + (tab ? '/' + tab : '');
const bikeById = id => state.bikes.find(bike => bike.id === id);
const ridesFor = bike => state.rides.filter(ride => ride.bikeId === bike.id);
const dateLabel = bike => bike.dateKind === 'assembly' ? 'Assembled' : 'Purchased';
const labels = {
  TERMINOLOGIES: 'Glossary', FRAME: 'Frame geometry', BRAKE: 'Brakes', HUB: 'Hubs',
  WHEEL: 'Wheels & tyres', CHAIN: 'Chain', HEADSET: 'Headset', 'ZERO FRICTION': 'Chain waxing',
  TUTORIALS: 'Installation videos',
};
const esc = value => String(value ?? '').replace(/[&<>"']/g, character =>
  ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[character]);
const fmt = (value, digits = 2) => value.toLocaleString('en', {maximumFractionDigits: digits});
const total = (rows, field) => rows.reduce((sum, row) => sum + (row[field] ?? 0), 0);
const localDate = () => new Date().toLocaleDateString('sv-SE');
const matches = (text, query) => text.toLowerCase().includes(query.trim().toLowerCase());

let noticeTimer;

function notify(message) {
  status.textContent = message;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { status.textContent = ''; }, 3500);
}

function save(message) {
  try {
    const serialized = JSON.stringify(state);
    if (macStorage) macStorage.postMessage(serialized);
    else localStorage.setItem(storageKey, serialized);
    if (message) notify(message);
  } catch {
    notify('Browser storage is unavailable. Changes are only available in this session.');
  }
}

function linkedText(value) {
  return String(value ?? '').split(/(https?:\/\/[^\s<>]+)/g).map((piece, index) => {
    if (index % 2 === 0) return esc(piece);
    return '<a target="_blank" rel="noopener noreferrer" href="' + esc(piece) + '">' + esc(piece) + '</a>';
  }).join('');
}

function searchList(id, label, render) {
  const field = document.querySelector('#' + id);
  function update() { render(field.value); }
  field.addEventListener('input', update);
  field.setAttribute('aria-label', label);
  update();
}

function tabs(items, active) {
  return '<div class="tabs">' + items.map(([route, title]) =>
    '<a class="' + (route === active ? 'active' : '') + '" href="#' + route + '">' + esc(title) + '</a>').join('') + '</div>';
}

function photo(src, alt, className = '') {
  return '<img class="' + className + '" src="' + esc(src) + '" alt="' + esc(alt) + '">';
}

function bikeAge(date, today = localDate()) {
  const days = (Date.parse(today) - Date.parse(date)) / 86400000;
  return Number.isFinite(days) && days >= 0 ? fmt(days, 0) + (days === 1 ? ' day' : ' days') : '—';
}

function bikeSwitcher(bike, tab) {
  const count = state.bikes.length;
  if (count < 2) return '';
  const index = state.bikes.indexOf(bike);
  const actions = [[-1, 'Previous bike', '←'], [1, 'Next bike', '→']];
  return '<div class="bike-switcher" role="group" aria-label="Switch bike">' + actions.map(([step, direction, arrow]) => {
    const target = state.bikes[(index + step + count) % count];
    const label = direction + ': ' + target.name;
    return '<a href="#' + esc(bikeRoute(target, tab)) + '" aria-label="' + esc(label) +
      '" title="' + esc(label) + '">' + arrow + '</a>';
  }).join('') + '</div>';
}

function garage(page, tab) {
  const bike = bikeById(page);
  if (!bike) {
    view.innerHTML = '<div class="row garage-heading"><h1>Garage</h1><button data-edit-bike="new">+ Add bike</button></div>' +
      '<div class="grid bike-grid">' + state.bikes.map(item => {
        const cover = item.photos[0]
          ? photo(item.photos[0], item.name, 'bike-cover')
          : '<div class="bike-cover empty-cover" aria-hidden="true"></div>';
        return '<a class="card bike-card" href="#' + bikeRoute(item) + '">' + cover +
          '<div class="bike-caption"><h2>' + esc(item.name) + '</h2>' +
          (item.date ? '<p class="muted">' + dateLabel(item) + ' <time datetime="' + esc(item.date) + '">' +
            esc(item.date) + '</time></p>' : '') + '</div>' +
          '<dl class="bike-stats"><div><dt>Parts</dt><dd>' + item.parts.length + '</dd></div>' +
          '<div><dt>Rides</dt><dd>' + ridesFor(item).length + '</dd></div></dl></a>';
      }).join('') + '</div>' + (state.bikes.length ? '' : '<p class="muted">Add a bike to start your collection.</p>');
    return;
  }
  const current = ['build', 'history', 'trip'].includes(tab) ? tab : '';
  view.innerHTML = '<header class="bike-heading"><a class="back-link" href="#garage">Garage</a>' +
    '<div class="bike-title-row"><h1>' + esc(bike.name) + '</h1>' +
    bikeSwitcher(bike, current === 'trip' ? 'history' : current) + '</div></header><div class="bike-tabs">' +
    tabs([[bikeRoute(bike), 'Overview'], [bikeRoute(bike,'build'), 'Build'], [bikeRoute(bike,'history'), 'Ride history']],
      bikeRoute(bike, current === 'trip' ? 'history' : current)) +
    (current === 'build'
      ? '<div class="build-actions"><button class="secondary" data-manage-categories>Manage categories</button>' +
        '<button data-edit-part="new">+ Add part</button>' + editBikeButton(bike) + '</div>'
      : current === 'history' || current === 'trip'
        ? '<div class="build-actions"><button data-edit-ride="new">+ Log ride</button>' + editBikeButton(bike) + '</div>'
        : editBikeButton(bike)) + '</div><div id="bike-content"></div>';
  const content = document.querySelector('#bike-content');
  if (current === 'build') { build(bike, content); return; }
  if (current === 'history' || current === 'trip') { rides(bike, content); return; }
  content.innerHTML = '<dl class="bike-overview-facts"><div><dt>' + dateLabel(bike) + '</dt><dd>' +
    (bike.date ? '<time datetime="' + esc(bike.date) + '">' + esc(bike.date) + '</time>' : 'Unrecorded') +
    '</dd></div><div><dt>Age</dt><dd>' + bikeAge(bike.date) + '</dd></div></dl>' +
    '<section class="bike-gallery" aria-label="Bike photos">' +
    (bike.photos.length ? '<div class="grid bike-gallery-grid">' + bike.photos.map((src, index) => {
      const label = bike.name + ' photo ' + (index + 1);
      return '<article><button type="button" class="bike-gallery-photo" data-preview-attachment data-bike-photo ' +
        'aria-label="' + esc('View ' + label) + '">' + photo(src, label) + '</button></article>';
    }).join('') + '</div>' : '<p class="muted">No bike photos.</p>') + '</section>';
}

function deleteBikePhoto(index, viewer) {
  const bike = currentBike();
  if (!bike?.photos[index]) return;
  form.innerHTML = '<h2 id="editor-title">Delete photo ' + (index + 1) + '?</h2>' +
    '<p>Remove this photo from ' + esc(bike.name) + '.</p>' +
    '<div class="row"><button type="button" class="secondary" data-cancel>Cancel</button>' +
    '<button class="danger">Delete photo</button></div>';
  editor.setAttribute('aria-labelledby', 'editor-title');
  form.onsubmit = event => {
    event.preventDefault();
    bike.photos.splice(index, 1);
    save('Photo deleted');
    editor.close();
    viewer.close();
    render();
  };
  editor.showModal();
}

function setBikeCover(index, viewer) {
  const bike = currentBike();
  if (!bike?.photos[index] || index === 0) return;
  bike.photos.unshift(bike.photos.splice(index, 1)[0]);
  save('Bike cover updated');
  viewer.close();
  render();
}

function editBikeButton(bike) {
  return '<button class="secondary" data-edit-bike="' + esc(bike.id) + '">Edit bike</button>';
}

const defaultComponentGroups = {
  'Frame & fork': ['Frame', 'Fork', 'Derailleur Hanger'],
  'Wheels & tyres': ['Wheels', 'Rims', 'Spokes', 'Hubs', 'Freehub', 'Skewers', 'Thru Axles', 'Tires', 'Tubes', 'Valves'],
  'Cockpit & steering': ['Headset', 'Handlebar', 'Stem', 'Bartape', 'Grips', 'Star Nut'],
  'Drivetrain': ['Bottom Bracket', 'Crankset', 'Chainring', 'Pedals', 'Rear Derailleur', 'Front Derailleur',
    'Cassette/Cog', 'Freewheel', 'Shift Lever', 'Chain', 'Derailleur Cables', 'Derailleur Cable Housing'],
  'Brakes': ['Brake Rotors', 'Brake Calipers', 'Brake Levers', 'Brake Pads', 'Brake Cables', 'Brake Cable Housing', 'Brake Hose'],
  'Saddle & seatpost': ['Seat Post', 'Seat Post Clamp', 'Saddle'],
  'Accessories': ['Mud Guard', 'Rear Rack', 'Bottle Holders', 'Kickstand', 'Lights', 'Bell'],
};

const componentAliases = {padel: 'pedals', pedal: 'pedals', tyre: 'tires', tyres: 'tires', 'bar tape': 'bartape'};
function suggestedCategory(name) {
  const key = name.trim().toLowerCase();
  const canonical = componentAliases[key] || key;
  return Object.keys(defaultComponentGroups).find(group =>
    defaultComponentGroups[group].some(component => component.toLowerCase() === canonical));
}

const categoryById = id => state.categories.find(category => category.id === id);

function initializeCategories() {
  if (!state.categories) {
    state.categories = Object.keys(defaultComponentGroups).map(name => ({id: newId(), name}));
    for (const bike of state.bikes) {
      for (const part of bike.parts) {
        part.categoryId = state.categories.find(category => category.name === suggestedCategory(part.name))?.id || '';
      }
    }
  }
  for (const category of state.categories) {
    if (category.components) continue;
    const used = state.bikes.flatMap(bike => bike.parts)
      .filter(part => part.categoryId === category.id).map(part => part.name);
    category.components = [...new Set([...(defaultComponentGroups[category.name] || []), ...used])];
  }
}

function option(value, name, selected) {
  return '<option value="' + esc(value) + '"' + (value === selected ? ' selected' : '') + '>' + esc(name) + '</option>';
}

function categoryPicker(selected) {
  return '<label>Category<select name="categoryId">' + option('', 'Uncategorized', selected) +
    state.categories.map(category => option(category.id, category.name, selected)).join('') + '</select></label>';
}

function componentPicker(name) {
  const types = state.categories.flatMap(category => category.components);
  const standard = types.includes(name);
  const custom = Boolean(name && !standard);
  const choices = [...new Set(types)].sort((a, b) => a.localeCompare(b))
    .map(component => option(component, component, name)).join('');
  return '<label>Component<select name="component" required><option value="">Choose a component</option>' +
    choices + '<option value="custom"' + (custom ? ' selected' : '') + '>Other…</option></select></label>' +
    '<div id="custom-component"' + (custom ? '' : ' hidden') + '>' +
    field('Component name', 'customComponent', custom ? name : '', custom ? 'required' : 'disabled') + '</div>';
}

// Artwork depicts the component family and is replaced by a part's own photos when available.
const partIllustrations = {
  'Frame & fork': [
    [[70, 24], [99, 75], [33, 75], [61, 29], [124, 35], [99, 75]],
    [[121, 27], [130, 53], [151, 76]], [[58, 24], [77, 24]], [[29, 75], [37, 75]],
  ],
  'Wheels & tyres': [
    [[54, 47, 34], [54, 47, 29], [54, 47, 5], [130, 47, 34], [130, 47, 29], [130, 47, 5]],
    [[54, 18], [54, 76]], [[25, 47], [83, 47]], [[34, 27], [74, 67]], [[34, 67], [74, 27]],
    [[130, 18], [130, 76]], [[101, 47], [159, 47]], [[110, 27], [150, 67]], [[110, 67], [150, 27]],
  ],
  'Cockpit & steering': [
    [[25, 60], [25, 38], [34, 29], [61, 29], [73, 39], [112, 39], [124, 29], [150, 29], [159, 38], [159, 60]],
    [[82, 39], [82, 68], [103, 68], [103, 39]], [[31, 62], [31, 46]], [[153, 62], [153, 46]],
  ],
  'Drivetrain': [
    [[78, 49, 32], [78, 49, 26], [78, 49, 8], [78, 27, 3], [100, 49, 3], [78, 71, 3], [56, 49, 3]],
    [[78, 49], [130, 34], [153, 34], [153, 40], [133, 40], [84, 54]],
  ],
  'Brakes': [
    [[79, 47, 33], [79, 47, 27], [79, 47, 8], [79, 31, 3], [95, 47, 3], [79, 63, 3], [63, 47, 3]],
    [[112, 19], [139, 19], [153, 34], [153, 59], [143, 69], [118, 69]], [[126, 28], [139, 41], [139, 55]],
  ],
  'Saddle & seatpost': [
    [[29, 29], [52, 22], [74, 24], [105, 33], [151, 35], [155, 42], [147, 46], [109, 46], [82, 52], [50, 50], [30, 42], [29, 29]],
    [[49, 51], [62, 61], [103, 61], [120, 47]], [[80, 61], [80, 77], [98, 77], [98, 61]],
  ],
};
const otherPartIllustration = [
  [[48, 59], [75, 32], [84, 40], [103, 21], [120, 38], [101, 57], [110, 66], [83, 79], [48, 59]],
  [[83, 62, 7], [103, 38, 5]],
];

function drawPartIllustrations(container) {
  for (const canvas of container.querySelectorAll('.part-illustration')) {
    const drawing = partIllustrations[canvas.dataset.family] || otherPartIllustration;
    const context = canvas.getContext('2d');
    context.scale(2, 2);
    context.strokeStyle = '#515151';
    context.lineWidth = 1.7;
    context.lineJoin = 'round';
    context.lineCap = 'round';
    for (const path of drawing) {
      if (path[0].length === 3) {
        for (const [x, y, radius] of path) {
          context.beginPath();
          context.arc(x, y, radius, 0, Math.PI * 2);
          context.stroke();
        }
      } else {
        context.beginPath();
        context.moveTo(...path[0]);
        for (const point of path.slice(1)) context.lineTo(...point);
        context.stroke();
      }
    }
  }
}

function build(bike, content) {
  const parts = bike.parts;
  content.innerHTML = '<dl class="metrics"><div><dt>Recorded weight</dt><dd>' + fmt(total(parts, 'weight'), 3) + ' kg</dd></div>' +
    '<div><dt>Recorded cost · RMB</dt><dd>¥' + fmt(total(parts, 'cost')) + '</dd></div></dl><div id="parts"></div>';
  const groups = new Map();
  for (const part of parts) {
    const category = categoryById(part.categoryId);
    const group = category?.id || '';
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(part);
  }
  function tile(part) {
    const photos = part.photos || [];
    const model = part.model?.trim();
    const hasModel = model && !/^[-—–]+$/.test(model);
    const editLabel = 'Edit ' + part.name;
    const imagery = photos.length
      ? '<div class="part-photos">' + photos.map((src, index) => '<button type="button" class="photo-thumbnail" data-preview-attachment aria-label="' +
        esc('View ' + part.name + ' photo ' + (index + 1)) + '">' + photo(src, part.name + ' photo ' + (index + 1)) + '</button>').join('') + '</div>'
      : '<div class="part-photos part-illustration-frame"><canvas class="part-illustration" width="368" height="188" ' +
        'data-family="' + esc(suggestedCategory(part.name)) + '" aria-hidden="true"></canvas>' +
        '<span>Illustration</span></div>';
    return '<article class="part-tile">' + imagery + '<header class="part-caption"><div class="part-title">' +
      '<h4>' + esc(hasModel ? model : part.name) + '</h4>' +
      (hasModel ? '<p class="muted">' + esc(part.name) + '</p>' : '') + '</div>' +
      '<button class="secondary edit-part-icon" data-edit-part="' + esc(part.id) + '" aria-label="' + esc(editLabel) +
      '" title="' + esc(editLabel) + '"><span aria-hidden="true">✎</span></button></header><div class="part-detail">' +
      '<dl class="part-facts"><div><dt>Weight</dt><dd>' +
      (part.weight == null ? '<span class="part-unrecorded">Unrecorded</span>' : '<span class="part-value">' + fmt(part.weight, 3) + ' kg</span>') + '</dd></div><div><dt>Cost</dt><dd>' +
      (part.cost == null ? '<span class="part-unrecorded">Unrecorded</span>' : '<span class="part-value">¥' + fmt(part.cost) + '</span>') + '</dd></div></dl>' +
      (part.specs ? '<div class="part-text part-specs"><p class="prose">' + esc(part.specs) + '</p></div>' : '') +
      (part.note ? '<div class="part-text"><h5>Notes</h5><p class="prose">' + esc(part.note) + '</p></div>' : '') +
      (part.link ? '<p>' + resource(part.link, part.link) + '</p>' : '') +
      attachmentList(partAttachments(part), part.id) +
      '</div></article>';
  }
  const results = document.querySelector('#parts');
  results.innerHTML = [...state.categories, {id: '', name: 'Uncategorized'}]
    .filter(group => groups.has(group.id)).map(group => '<section class="part-group"><h3>' + esc(group.name) +
      '</h3><div class="part-grid">' + groups.get(group.id).map(tile).join('') + '</div></section>').join('') ||
    '<p class="muted">No parts in this build yet.</p>';
  drawPartIllustrations(results);
}

const workbookRidePhotos = new Map(seed.rides.map(ride => [String(ride.id), ride.photos || []]));

function ridePhotos(ride) {
  return ride.photos ?? (ride.bikeId === 'brompton' ? workbookRidePhotos.get(String(ride.id)) || [] : []);
}

const rideMetricFields = [
  ['activeCalories', 'Active calories', 'kcal'],
  ['totalCalories', 'Total calories', 'kcal'],
  ['averageHeartRate', 'Average heart rate', 'bpm'],
  ['averageSpeed', 'Average speed', 'km/h'],
  ['elevationGain', 'Elevation gain', 'm'],
  ['averageCadence', 'Average cadence', 'rpm'],
  ['averagePower', 'Average power', 'W'],
];

function rideDetails(ride) {
  const metrics = [];
  if (Number.isFinite(ride.durationSeconds)) {
    const seconds = Math.round(ride.durationSeconds);
    const minutes = String(Math.floor(seconds / 60) % 60).padStart(2, '0');
    metrics.push(['Workout time', Math.floor(seconds / 3600) + ':' + minutes + ':' + String(seconds % 60).padStart(2, '0')]);
  }
  for (const [key, label, unit] of rideMetricFields) {
    if (Number.isFinite(ride[key])) metrics.push([label, fmt(ride[key]) + ' ' + unit]);
  }
  return metrics.length ? '<dl class="ride-record-metrics">' +
    metrics.map(([label, value]) => '<div><dt>' + esc(label) + '</dt><dd>' + esc(value) + '</dd></div>').join('') + '</dl>' : '';
}

function rideMetricInputs(ride) {
  const time = Number.isFinite(ride.durationSeconds) ? Math.round(ride.durationSeconds) : null;
  const duration = '<fieldset class="ride-duration-fields"><legend>Workout time</legend><div>' +
    field('Hours', 'rideHours', time == null ? '' : Math.floor(time / 3600), 'type="number" min="0" step="1"') +
    field('Minutes', 'rideMinutes', time == null ? '' : Math.floor(time / 60) % 60, 'type="number" min="0" max="59" step="1"') +
    field('Seconds', 'rideSeconds', time == null ? '' : time % 60, 'type="number" min="0" max="59" step="1"') + '</div></fieldset>';
  return '<fieldset class="ride-metric-fields"><legend>Workout metrics</legend>' + duration + '<div class="field-pair">' +
    rideMetricFields.map(([key, label, unit]) =>
      field(label + ' (' + unit + ')', key, ride[key], 'type="number" min="0" step="any"')).join('') + '</div></fieldset>';
}

function rideCard(ride) {
  const photos = ridePhotos(ride);
  const pictures = photos.map((src, index) =>
    '<button type="button" class="ride-photo" data-preview-attachment data-ride-photo' +
    (index > 0 ? ' hidden' : '') + ' aria-label="' + (index > 0 ? 'Ride photo ' + (index + 1) :
      'View ' + photos.length + (photos.length === 1 ? ' ride photo' : ' ride photos')) + '">' +
    photo(src, 'Ride photo ' + (index + 1)) + '</button>').join('');
  return '<article class="ride-list-row"><time datetime="' + esc(ride.date) + '">' + esc(ride.date) + '</time>' +
    '<strong class="ride-list-distance">' + fmt(ride.distance) + ' km</strong><div class="ride-list-details">' +
    (ride.note ? '<p class="prose">' + esc(ride.note) + '</p>' : '') + rideDetails(ride) + '</div>' +
    '<div class="ride-list-actions">' + (pictures ? '<div class="ride-photos">' + pictures + '</div>' : '') +
    '<button type="button" class="secondary edit-part-icon" data-edit-ride="' + esc(ride.id) +
    '" aria-label="' + esc('Edit ride on ' + ride.date) + '" title="Edit ride"><span aria-hidden="true">✎</span></button></div></article>';
}

const rideViews = {dots: 'Dot graph', line: 'Line chart', bars: 'Bar chart', list: 'List'};
let rideView = 'dots';
const rideYears = new Map();
const rideChartZoom = new Map();
let rideSettingsSaveTimer;
const rideMonths = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function rideChart(records, year, zoom = 1, settings = {}) {
  const start = Date.parse(year + '-01-01');
  const end = Date.parse(year + '-12-31');
  const position = date => (Date.parse(date) - start) / (end - start) * 100;
  const largest = records.reduce((maximum, ride) => Math.max(maximum, ride.distance), 0);
  const minimum = settings.minimum ?? 0;
  const rawStep = Math.max(1, (largest - minimum) / 8);
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const step = [1, 2, 2.5, 5, 10].map(factor => factor * magnitude).find(value => value >= rawStep);
  const maximum = settings.maximum ?? minimum + step * 8;
  const fraction = distance => (distance - minimum) / (maximum - minimum);
  const visible = records.filter(ride => ride.distance >= minimum && ride.distance <= maximum);
  const hiddenCount = records.length - visible.length;
  const ticks = Array.from({length: 9}, (_, index) => '<span>' +
    fmt(minimum + (maximum - minimum) * (8 - index) / 8, 4) + '</span>').join('');
  const placedPhotos = [];
  const plotHeight = 340;

  const monthPositions = rideMonths.map((month, index) => ({
    label: month + ' 1',
    x: position(year + '-' + String(index + 1).padStart(2, '0') + '-01'),
  }));
  const monthQuarters = rideMonths.flatMap((month, index) => {
    const days = new Date(Date.UTC(Number(year), index + 1, 0)).getUTCDate();
    return [1, 2, 3].map(quarter => {
      const day = 1 + Math.floor(days * quarter / 4);
      return {
        label: month + ' ' + day,
        x: position(year + '-' + String(index + 1).padStart(2, '0') + '-' + String(day).padStart(2, '0')),
        className: quarter === 2 ? 'ride-date-midpoint' : 'ride-date-quarter',
      };
    });
  });
  const dates = [...monthPositions, ...monthQuarters, {label: 'Dec 31', x: 100}]
    .sort((a, b) => a.x - b.x).map(({label, x, className = ''}) =>
      '<span class="' + className + '" style="--date:' + x + '%">' + label + '</span>').join('');
  const grid = settings.showGrid === false ? '' : [...monthQuarters, ...monthPositions, {x: 100}].map(({x, className}) =>
    '<span class="ride-chart-gridline' + (className ? ' ride-quarter-gridline' : '') +
    '" aria-hidden="true" style="--date:' + x + '%"></span>').join('');
  const dayCounts = new Map();
  const daySlots = new Map();
  for (const ride of visible) dayCounts.set(ride.date, (dayCounts.get(ride.date) || 0) + 1);
  const chronological = [...records].reverse();
  const line = rideView === 'line' && chronological.length > 1
    ? '<svg class="ride-chart-line" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="' +
      chronological.map(ride => position(ride.date) + ',' + (100 - fraction(ride.distance) * 100)).join(' ') +
      '" vector-effect="non-scaling-stroke"/></svg>' : '';
  const marks = [...visible].reverse().map(ride => {
    const label = ride.date + ' · ' + fmt(ride.distance) + ' km';
    const x = position(ride.date);
    const slot = daySlots.get(ride.date) || 0;
    daySlots.set(ride.date, slot + 1);
    const spacing = rideView === 'bars' ? (settings.barWidth ?? 8) + 2 : settings.dotSize ?? 10;
    const nudge = (slot - (dayCounts.get(ride.date) - 1) / 2) * spacing;
    const distance = fraction(ride.distance);
    const src = rideView === 'dots' && settings.showPhotos !== false ? ridePhotos(ride)[0] : '';
    let picture = '';
    if (src) {
      const dot = Math.max(5, Math.min(plotHeight - 5, distance * plotHeight));
      const anchor = dot + 22;
      const bound = value => Math.max(2, Math.min(plotHeight - 37, value));
      const candidates = [bound(anchor), bound(dot - 42), ...Array.from(
        {length: Math.floor(plotHeight / 37)}, (_, i) => bound(2 + i * 37)
      )].filter(value => value >= dot + 8 || value + 33 <= dot - 7);
      candidates.sort((a, b) => Math.abs(a - anchor) - Math.abs(b - anchor));
      const bottom = candidates.find(value =>
        !placedPhotos.some(item => Math.abs(item.x - x) < 8 && Math.abs(item.bottom - value) < 36)) ?? candidates[0];
      placedPhotos.push({x, bottom});
      picture = '<button type="button" class="ride-chart-photo" data-preview-attachment data-ride-chart-photo="' +
        esc(ride.id) + '" ' +
        'aria-label="' + esc('View ride photo, ' + label) + '" style="--photo-bottom:' + bottom + 'px">' +
        photo(src, 'Ride photo from ' + ride.date) + '</button>';
      const photoEdge = bottom > dot ? bottom : bottom + 33;
      picture += '<span class="ride-photo-leader" aria-hidden="true" style="--leader-bottom:' + Math.min(dot, photoEdge) +
        'px;--leader-height:' + Math.abs(dot - photoEdge) + 'px"></span>';
    }
    return '<div class="ride-chart-slot" style="--date:' + x + '%;--nudge:' + nudge + 'px;--distance:' + (distance * 100) + '%">' + picture +
      '<button type="button" class="ride-chart-mark' + (ride.distance === largest ? ' ride-chart-maximum' : '') +
      '" data-edit-ride="' + esc(ride.id) +
      '" aria-label="' + esc('Edit ride, ' + label) + '"></button>' +
      (settings.showValues === false ? '' : '<span class="ride-distance-label" aria-hidden="true">' +
        fmt(ride.distance) + ' km</span>') + '</div>';
  }).join('');
  return '<figure class="ride-chart' + (settings.showGrid === false ? ' ride-chart-no-grid' : '') + '" data-detail="' + (zoom >= 4 ? 'quarter' : zoom >= 2 ? 'midpoint' : 'month') + '" style="--chart-zoom:' + zoom + ';--plot-height:' + plotHeight + 'px;--dot-size:' + (settings.dotSize ?? 10) +
    'px;--line-width:' + (settings.lineWidth ?? 1.5) + 'px;--bar-width:' + (settings.barWidth ?? 8) + 'px"><figcaption>Distance per ride (km)</figcaption>' +
    '<div class="ride-chart-body"><div class="ride-chart-scale" aria-hidden="true">' + ticks + '</div>' +
    '<div class="ride-chart-scroll"><div class="ride-chart-track"><div class="ride-chart-plot ride-chart-' + rideView + '">' +
    grid + line + marks + '</div><div class="ride-chart-dates">' + dates +
    '</div></div></div></div>' + (hiddenCount ? '<p class="muted">' + hiddenCount +
      (hiddenCount === 1 ? ' ride is' : ' rides are') + ' outside the visible distance range.</p>' : '') +
    '<div class="ride-chart-tooltip" role="tooltip" hidden></div></figure>';
}

function chartDisplayOptions(settings) {
  const toggle = (label, key) => '<label><input type="checkbox" name="' + key + '"' +
    (settings[key] === false ? '' : ' checked') + '>' + label + '</label>';
  return '<form class="ride-display" id="ride-display-form" aria-label="Chart display options">' +
    '<div class="ride-display-numbers">' +
    field('Y min (km)', 'minimum', settings.minimum, 'type="number" min="0" step="any" placeholder="0"') +
    field('Y max (km)', 'maximum', settings.maximum, 'type="number" min="0" step="any" placeholder="Auto"') +
    field('Dot size', 'dotSize', settings.dotSize ?? 10, 'type="number" min="4" max="24" step="1" required') +
    field('Line width', 'lineWidth', settings.lineWidth ?? 1.5, 'type="number" min="0.5" max="8" step="0.5" required') +
    field('Bar width', 'barWidth', settings.barWidth ?? 8, 'type="number" min="2" max="24" step="1" required') +
    '</div><div class="ride-display-toggles">' + toggle('Values', 'showValues') +
    toggle('Grid', 'showGrid') + toggle('Photos', 'showPhotos') + '</div>' +
    '<button type="button" class="secondary" data-reset-ride-display>Reset</button>' +
    '<p class="ride-display-error" role="status" hidden></p></form>';
}

function rides(bike, content) {
  const records = ridesFor(bike).sort((a,b) => b.date.localeCompare(a.date));
  const chartMode = rideView !== 'list';
  const todayYear = Number(localDate().slice(0, 4));
  const recordedYears = records.map(ride => Number(ride.date.slice(0, 4)));
  const firstYear = Math.min(todayYear - 5, ...recordedYears);
  const lastYear = Math.max(todayYear + 2, ...recordedYears);
  const selectedYear = rideYears.get(bike.id) ?? Number(records[0]?.date.slice(0, 4) ?? todayYear);
  const year = Math.max(firstYear, Math.min(lastYear, selectedYear));
  const yearButton = (step, label, arrow, disabled) =>
    '<button type="button" class="secondary" data-year-step="' + step + '" aria-label="' + label + '"' +
    (disabled ? ' disabled' : '') + '>' + arrow + '</button>';
  const zoom = rideChartZoom.get(bike.id) || 1;
  const settings = bike.rideChartSettings ?? {};
  const annualRecords = records.filter(ride => ride.date.startsWith(year + '-'));
  const distance = total(records, 'distance');
  const longest = records.reduce((max, ride) => Math.max(max, ride.distance), 0);
  const distanceMetric = value => records.length ? fmt(value) + ' km' : '—';
  content.innerHTML = '<dl class="metrics"><div><dt>Total distance</dt><dd>' + fmt(distance) +
    ' km</dd></div><div><dt>Rides</dt><dd>' + records.length + '</dd></div>' +
    '<div><dt>Longest ride</dt><dd>' + distanceMetric(longest) + '</dd></div>' +
    '<div><dt>Average distance per ride</dt><dd>' + distanceMetric(distance / records.length) + '</dd></div></dl>' +
    '<div class="row ride-view-toolbar"><div class="ride-view-options" role="group" aria-label="Ride history view">' +
    Object.entries(rideViews).map(([key, label]) => '<button type="button" class="secondary" data-ride-view="' + key +
      '" aria-pressed="' + (key === rideView) + '">' + label + '</button>').join('') + '</div>' +
    (chartMode ? '<div class="ride-year" role="group" aria-label="Chart year">' +
      yearButton(-1, 'Previous year', '←', year === firstYear) + '<span>' + year + '</span>' +
      yearButton(1, 'Next year', '→', year === lastYear) + '</div>' : '') + '</div>' +
    (chartMode ? chartDisplayOptions(settings) + rideChart(annualRecords, year, zoom, settings) + (annualRecords.length ? '' : '<p>No rides logged in ' + esc(year) + '.</p>') :
      records.length ? '<div class="ride-list">' + records.map(rideCard).join('') + '</div>' : '<p>No rides logged for this bike yet.</p>');
  if (!chartMode) return;
  for (const button of content.querySelectorAll('[data-year-step]')) {
    button.onclick = () => {
      const step = Number(button.dataset.yearStep);
      rideYears.set(bike.id, year + step);
      rides(bike, content);
      const sameArrow = content.querySelector('[data-year-step="' + step + '"]:enabled');
      (sameArrow ?? content.querySelector('[data-year-step]:enabled')).focus();
    };
  }
  const form = content.querySelector('#ride-display-form');
  const {minimum, maximum, dotSize, lineWidth, barWidth, showValues, showGrid, showPhotos} = form.elements;
  const error = form.querySelector('.ride-display-error');
  function saveSettings() {
    clearTimeout(rideSettingsSaveTimer);
    rideSettingsSaveTimer = undefined;
    save();
  }
  function updateChart(settings) {
    const chart = content.querySelector('.ride-chart');
    const scrollLeft = chart.querySelector('.ride-chart-scroll').scrollLeft;
    chart.outerHTML = rideChart(annualRecords, year, rideChartZoom.get(bike.id) || 1, settings);
    content.querySelector('.ride-chart-scroll').scrollLeft = scrollLeft;
  }
  form.onsubmit = event => event.preventDefault();
  form.oninput = () => {
    const low = minimum.value === '' ? null : minimum.valueAsNumber;
    const high = maximum.value === '' ? null : maximum.valueAsNumber;
    const invalidRange = high != null && high <= (low ?? 0);
    maximum.setCustomValidity(invalidRange ? 'The maximum must be greater than the minimum.' : '');
    const invalid = [minimum, maximum, dotSize, lineWidth, barWidth].find(input => !input.validity.valid);
    error.hidden = !invalid;
    error.textContent = invalid?.validationMessage || '';
    if (invalid) return;
    bike.rideChartSettings = {minimum: low, maximum: high, dotSize: dotSize.valueAsNumber, lineWidth: lineWidth.valueAsNumber, barWidth: barWidth.valueAsNumber,
      showValues: showValues.checked, showGrid: showGrid.checked, showPhotos: showPhotos.checked};
    updateChart(bike.rideChartSettings);
    clearTimeout(rideSettingsSaveTimer);
    rideSettingsSaveTimer = setTimeout(saveSettings, 300);
  };
  form.onchange = () => {
    if (rideSettingsSaveTimer !== undefined) saveSettings();
  };
  form.querySelector('[data-reset-ride-display]').onclick = () => {
    delete bike.rideChartSettings;
    form.reset();
    minimum.value = maximum.value = '';
    maximum.setCustomValidity('');
    dotSize.value = '10';
    lineWidth.value = '1.5';
    barWidth.value = '8';
    showValues.checked = showGrid.checked = showPhotos.checked = true;
    error.hidden = true;
    error.textContent = '';
    updateChart({});
    saveSettings();
  };
}

function resource(url, title) {
  if (!/^https?:\/\//i.test(url)) return esc(title);
  return '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(title) + '</a>';
}

function reference(page) {
  const key = Object.keys(labels).find(name => name.toLowerCase().replaceAll(' ', '-') === page) || 'TERMINOLOGIES';
  view.innerHTML = '<h1>Reference</h1><label class="search-field">Search all topics<input id="reference-search" type="search" placeholder="Try 20 inch, 碗组, or ETRTO"></label>' +
    tabs(Object.entries(labels).map(([name, label]) => ['reference/' + name.toLowerCase().replaceAll(' ', '-'), label]),
      'reference/' + key.toLowerCase().replaceAll(' ', '-')) + '<div id="reference-results"></div>';
  searchList('reference-search', 'Search all topics', query => {
    const sources = {...seed.reference, TUTORIALS: seed.tutorials};
    document.querySelector('#reference-results').innerHTML = Object.entries(sources)
      .filter(([name]) => query.trim() || name === key).map(([name, entries]) => {
        const terms = query.trim().toLowerCase().replace(/inch(?:es)?/g, '').split(/\s+/).filter(Boolean);
        const found = entries.filter(entry => terms.every(term => matches(Object.values(entry).join(' '), term)));
        if (!found.length) return '';
        const rows = found.map(row => name === 'TUTORIALS' ?
          '<tr><td>' + esc(row[0]) + '</td><td>' + resource(row[1], row[2] || 'Watch video') + '</td></tr>' :
          '<tr>' + Object.values(row).map(cell => '<td>' + linkedText(cell) + '</td>').join('') + '</tr>').join('');
        const images = query.trim() ? [] : seed.diagrams[name] || [];
        const gallery = images.length ? '<details><summary>Diagrams</summary><div class="grid">' +
          images.map((src, index) => '<a href="' + esc(src) + '" target="_blank" rel="noopener"><img loading="lazy" src="' +
            esc(src) + '" alt="' + esc(labels[name]) + ' diagram ' + (index + 1) + '"></a>').join('') + '</div></details>' : '';
        return '<section class="card reference"><h2>' + labels[name] + '</h2>' + gallery +
          '<table><tbody>' + rows + '</tbody></table></section>';
      }).join('') || '<p>No matching reference entries.</p>';
  });
}

function render() {
  const [section, page, tab] = location.hash.slice(1).split('/');
  const active = ['garage','reference'].includes(section) ? section : 'garage';
  document.querySelectorAll('nav a').forEach(link => {
    if (link.hash === '#' + active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  ({garage, reference})[active](page, tab);
}

function field(label, name, value = '', attributes = '') {
  return '<label>' + label + '<input name="' + name + '" value="' + esc(value) + '" ' + attributes + '></label>';
}

function area(label, name, value = '') {
  return '<label>' + label + '<textarea name="' + name + '" rows="3">' + esc(value) + '</textarea></label>';
}

function currentBike() {
  return bikeById(location.hash.split('/')[1]);
}

function manageCategories(openCategory = null) {
  form.innerHTML = '<h2 id="editor-title">Component categories</h2>' +
    '<div class="category-list">' + state.categories.map(category => {
      const count = state.bikes.reduce((sum, bike) => sum + bike.parts.filter(part => part.categoryId === category.id).length, 0);
      return '<div class="category-row"><span><strong>' + esc(category.name) + '</strong><small>' +
        count + (count === 1 ? ' part' : ' parts') + '</small></span><div class="build-actions">' +
        '<button type="button" class="secondary" data-category-edit="' + esc(category.id) +
        '">Rename</button><button type="button" class="secondary" data-category-delete="' +
        esc(category.id) + '">Delete</button></div><details class="category-types"' +
        (category.id === openCategory ? ' open' : '') + '><summary>Component types (' + category.components.length +
        ')</summary><ul class="category-components">' +
        category.components.map((name, index) => '<li><span>' + esc(name) + '</span><div class="build-actions">' +
          '<button type="button" class="secondary" data-type-category="' + esc(category.id) + '" data-type-index="' + index +
          '" aria-label="' + esc('Rename ' + name) + '">Rename</button>' +
          '<button type="button" class="secondary" data-type-category="' + esc(category.id) + '" data-type-index="' + index +
          '" data-type-delete aria-label="' + esc('Remove ' + name) + '">Remove</button></div></li>').join('') +
        '</ul><button type="button" class="secondary" data-type-category="' + esc(category.id) + '">+ Add component type</button></details></div>';
    }).join('') + '</div><div class="row"><button type="button" class="secondary" data-cancel>Done</button>' +
    '<button type="button" data-category-edit="new">+ Add category</button></div>';
  form.onsubmit = event => event.preventDefault();
  editor.setAttribute('aria-labelledby', 'editor-title');
  if (!editor.open) editor.showModal();
}

function editCategory(id) {
  const category = categoryById(id);
  form.innerHTML = '<h2 id="editor-title">' + (category ? 'Rename category' : 'Add category') + '</h2>' +
    field('Category name', 'categoryName', category?.name, 'required') +
    '<div class="row"><button type="button" class="secondary" data-manage-categories>Cancel</button><button>Save category</button></div>';
  const input = form.elements.categoryName;
  input.oninput = () => input.setCustomValidity('');
  form.onsubmit = event => {
    event.preventDefault();
    const name = input.value.trim();
    if (!name || name.toLowerCase() === 'uncategorized' ||
        state.categories.some(item => item.id !== id && item.name.toLowerCase() === name.toLowerCase())) {
      input.setCustomValidity(name ? 'Choose a unique category name.' : 'Enter a category name.');
      input.reportValidity();
      return;
    }
    if (category) category.name = name;
    else state.categories.push({id: newId(), name, components: []});
    save('Category saved');
    render();
    manageCategories();
  };
}

function editComponentType(id, index, remove) {
  const category = categoryById(id);
  if (!category) return;
  const previous = category.components[index];
  const title = remove ? 'Remove component type' : previous ? 'Rename component type' : 'Add component type';
  form.innerHTML = '<h2 id="editor-title">' + title + '</h2><p>' + esc(category.name) + '</p>' +
    (remove ? '<p>Remove ' + esc(previous) + ' from the picker? Existing bike parts will stay in their builds.</p>' :
      field('Component type', 'typeName', previous, 'required')) +
    '<div class="row"><button type="button" class="secondary" data-manage-categories>Cancel</button>' +
    (remove ? '<button class="danger">Remove type</button>' : '<button>Save type</button>') + '</div>';
  const input = form.elements.typeName;
  if (input) {
    input.oninput = () => input.setCustomValidity('');
  }
  form.onsubmit = event => {
    event.preventDefault();
    if (remove) {
      category.components.splice(index, 1);
    } else {
      const name = input.value.trim();
      if (!name || name === 'custom' ||
          category.components.some((item, position) => position !== index && item.toLowerCase() === name.toLowerCase())) {
        input.setCustomValidity(!name ? 'Enter a component type.' : 'Choose a unique component type name.');
        input.reportValidity();
        return;
      }
      if (previous) {
        category.components[index] = name;
        for (const bike of state.bikes) {
          for (const part of bike.parts) {
            if (part.categoryId === id && part.name === previous) part.name = name;
          }
        }
      } else category.components.push(name);
    }
    save(remove ? 'Component type removed' : 'Component type saved');
    render();
    manageCategories(id);
  };
}

function deleteCategory(id) {
  const category = categoryById(id);
  if (!category) return;
  form.innerHTML = '<h2 id="editor-title">Delete ' + esc(category.name) + '?</h2>' +
    '<p>Its components will move to Uncategorized in every bike build.</p>' +
    '<div class="row"><button type="button" class="secondary" data-manage-categories>Cancel</button><button class="danger">Delete category</button></div>';
  form.onsubmit = event => {
    event.preventDefault();
    state.categories = state.categories.filter(item => item.id !== id);
    for (const bike of state.bikes) {
      for (const part of bike.parts) {
        if (part.categoryId === id) part.categoryId = '';
      }
    }
    save('Category deleted');
    render();
    manageCategories();
  };
}

function partAttachments(part) {
  return part.attachments ?? (part.attachment ? [part.attachment] : []);
}

const imageAttachmentTypes = {
  jpg: 'jpeg', jpeg: 'jpeg', png: 'png', gif: 'gif', webp: 'webp', avif: 'avif', heic: 'heic', heif: 'heif',
  bmp: 'bmp', tif: 'tiff', tiff: 'tiff',
};

function attachmentList(files, partId) {
  if (!files.length) return '';
  return '<ul class="part-attachments">' + files.map((file, index) => {
    const extension = file.name.split('.').at(-1).toLowerCase();
    const format = imageAttachmentTypes[extension] || Object.values(imageAttachmentTypes)
      .find(type => file.type === 'image/' + type);
    const saveAttributes = partId == null ? '' : ' data-save-attachment="' + esc(partId) + '" data-file-index="' + index + '"';
    const name = esc(file.name);
    const filename = format
      ? '<button type="button" class="secondary" data-preview-attachment data-preview-src="' +
        esc('data:image/' + format + ';base64,' + file.base64) + '"' + saveAttributes + '>' + name + '</button>'
      : partId == null ? '<span>' + name + '</span>'
        : '<button type="button" class="secondary"' + saveAttributes + '>' + name + '</button>';
    const remove = partId == null ? '<button type="button" class="secondary" data-remove-attachment="' + index +
      '" aria-label="' + esc('Remove ' + file.name) + '">Remove</button>' : '';
    return '<li><div class="attachment-actions">' + filename + remove + '</div></li>';
  }).join('') + '</ul>';
}

function readAttachment(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({name: file.name, type: file.type, base64: reader.result.split(',')[1]});
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function bindPasteboardButton(button, kind, input, status, addFiles) {
  if (!button) return;
  button.onclick = async () => {
    if (input.disabled) return;
    button.disabled = true;
    try {
      const native = window.webkit?.messageHandlers?.readPasteboard;
      let files = [];
      let skipped = 0;
      if (native) {
        const result = await native.postMessage(kind);
        skipped = result.skipped;
        files = result.files.map(file => new File(
          [Uint8Array.from(atob(file.base64), value => value.charCodeAt(0))], file.name, {type: file.type}
        ));
      } else {
        const items = await navigator.clipboard.read();
        for (const item of items) {
          const type = item.types.find(value => value.startsWith('image/'));
          if (type) files.push(new File([await item.getType(type)], 'Pasted image.' + type.split('/')[1], {type}));
        }
      }
      if (!input.isConnected) return;
      if (files.length) await addFiles(files);
      else status.textContent = kind === 'photos' ? 'No usable image on the pasteboard.' : 'No usable file or image on the pasteboard.';
      if (skipped) status.textContent += ' Some items were unsupported or exceeded 10 MB.';
    } catch {
      status.textContent = 'Could not read the pasteboard.';
    } finally {
      button.disabled = false;
    }
  };
}

function bindAttachments(existing) {
  const attachments = [...existing];
  const input = form.querySelector('#part-file');
  const output = form.querySelector('#part-file-status');
  const list = form.querySelector('#part-file-list');
  const saveButton = form.querySelector('#save-record');
  function update() {
    list.innerHTML = attachmentList(attachments);
    output.textContent = attachments.length ? '' : 'No files attached.';
  }
  list.onclick = event => {
    const button = event.target.closest('[data-remove-attachment]');
    if (!button || input.disabled) return;
    attachments.splice(Number(button.dataset.removeAttachment), 1);
    update();
  };
  async function addFiles(files) {
    if (!files.length || input.disabled) return;
    input.disabled = saveButton.disabled = true;
    output.textContent = 'Reading files…';
    const failures = [];
    for (const file of files) {
      if (file.size > 10 * 1024 * 1024) {
        failures.push(file.name + ': exceeds 10 MB.');
        continue;
      }
      try { attachments.push(await readAttachment(file)); }
      catch { failures.push(file.name + ': could not read file.'); }
    }
    input.disabled = false;
    saveButton.disabled = form.querySelector('#record-photos')?.disabled ?? false;
    update();
    if (failures.length) output.textContent = failures.join(' ');
  }
  input.onchange = () => {
    const files = Array.from(input.files);
    input.value = '';
    void addFiles(files);
  };
  form.onpaste = event => {
    if (!editor.open || !input.isConnected) return;
    const clipboard = event.clipboardData;
    if (!clipboard) return;
    const files = Array.from(clipboard.files || []);
    if (!files.length) {
      for (const item of Array.from(clipboard.items || [])) {
        const file = item.kind === 'file' ? item.getAsFile() : null;
        if (file) files.push(file);
      }
    }
    if (!files.length) return;
    event.preventDefault();
    void addFiles(files);
  };
  bindPasteboardButton(form.querySelector('#paste-part-files'), 'files', input, output, addFiles);
  update();
  return attachments;
}

function saveAttachment(id, index) {
  const part = currentBike()?.parts.find(item => String(item.id) === id);
  const attachment = part && partAttachments(part)[index];
  if (!attachment) return;
  const native = window.webkit?.messageHandlers?.saveAttachment;
  if (native) {
    native.postMessage(attachment);
    return;
  }
  const bytes = Uint8Array.from(atob(attachment.base64), value => value.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], {type: 'application/octet-stream'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = attachment.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function edit(kind, id) {
  const bike = currentBike();
  if (!bike) return;
  const isRide = kind === 'ride';
  const records = isRide ? state.rides : bike.parts;
  const existing = records.find(item => String(item.id) === id);
  const item = existing || {};
  const inputs = isRide
    ?
      field('Date', 'date', item.date || localDate(), 'type="date" required') +
      field('Distance (km)', 'distance', item.distance, 'type="number" min="0" step="any" required') +
      rideMetricInputs(item) +
      area('Notes', 'note', item.note) + photoFields('Add ride photos', true)
    : componentPicker(item.name) + categoryPicker(item.categoryId || '') + area('Model or alternatives', 'model', item.model) +
      area('Specifications', 'specs', item.specs) + '<div class="field-pair">' +
      field('Weight (kg)', 'weight', item.weight, 'type="number" min="0" step="any"') +
      field('Cost (RMB)', 'cost', item.cost, 'type="number" min="0" step="any"') + '</div>' +
      field('Reference link', 'link', item.link, 'type="url"') +
      '<div class="file-picker-row"><label>Attach files<input id="part-file" type="file" multiple aria-describedby="part-file-hint"></label>' +
      '<button type="button" class="secondary" id="paste-part-files">From pasteboard</button></div>' +
      '<p id="part-file-hint" class="muted">Press ⌘V to attach a copied image or file.</p><p id="part-file-status" class="muted" role="status"></p>' +
      '<div id="part-file-list"></div>' +
      area('Notes', 'note', item.note) + photoFields('Add part photos', true);
  form.innerHTML = '<h2 id="editor-title">' + (existing ? 'Edit ' + kind : isRide ? 'Log ride' : 'Add part') +
    '</h2>' + inputs + '<div class="row"><button type="button" class="secondary" data-cancel>Cancel</button><button id="save-record">Save</button></div>';
  editor.setAttribute('aria-labelledby', 'editor-title');
  const photos = bindPhotoPicker(isRide ? ridePhotos(item) : item.photos, isRide ? Infinity : 2, isRide ? '' : 'Add one or two photos.', false);
  const attachments = isRide ? [] : bindAttachments(partAttachments(item));
  if (!isRide) {
    const component = form.elements.component;
    const category = form.elements.categoryId;
    let categoryChosen = Boolean(existing);
    category.onchange = () => { categoryChosen = true; };
    form.elements.link.oninput = () => form.elements.link.setCustomValidity('');
    component.onchange = () => {
      const custom = form.elements.component.value === 'custom';
      form.querySelector('#custom-component').hidden = !custom;
      form.elements.customComponent.disabled = !custom;
      form.elements.customComponent.required = custom;
      if (!categoryChosen) {
        category.value = state.categories.find(item => item.components.includes(component.value))?.id || '';
        dropdownUpdates.get(category)?.();
      }
    };
  }
  form.onsubmit = event => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form));
    if (isRide) {
      values.distance = Number(values.distance);
      const timeFields = ['rideHours', 'rideMinutes', 'rideSeconds'];
      const units = [3600, 60, 1];
      values.durationSeconds = timeFields.some(key => values[key] !== '')
        ? timeFields.reduce((seconds, key, index) => seconds + Number(values[key]) * units[index], 0) : null;
      for (const key of timeFields) delete values[key];
      for (const [key] of rideMetricFields) values[key] = values[key] === '' ? null : Number(values[key]);
      values.bikeId = bike.id;
      values.photos = photos;
    } else {
      values.name = values.component === 'custom' ? values.customComponent.trim() : values.component;
      if (!values.name) {
        form.elements.customComponent.value = '';
        form.reportValidity();
        return;
      }
      delete values.component;
      delete values.customComponent;
      values.link = values.link.trim();
      if (values.link && !/^https?:\/\//i.test(values.link)) {
        form.elements.link.setCustomValidity('Enter an http or https link.');
        form.elements.link.reportValidity();
        return;
      }
      values.attachments = attachments;
      if (existing) delete existing.attachment;
      values.photos = photos;
      for (const field of ['weight', 'cost']) values[field] = values[field] === '' ? null : Number(values[field]);
    }
    if (existing) Object.assign(existing, values);
    else records.push({id: newId(), ...values});
    save(isRide ? 'Ride saved' : 'Part saved');
    editor.close();
    render();
  };
  editor.showModal();
}

async function preparePhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function photoFields(label, pasteboard = false) {
  return '<div class="file-picker-row"><label>' + label + '<input type="file" id="record-photos" accept="image/*" multiple></label>' +
    (pasteboard ? '<button type="button" class="secondary" id="paste-part-photos">From pasteboard</button>' : '') + '</div>' +
    '<p class="muted" id="photo-status" role="status"></p><div id="photo-list"></div>';
}

function bindPhotoPicker(existing, limit, hint, allowCover) {
  const photos = [...(existing || [])];
  const photoList = form.querySelector('#photo-list');
  const photoStatus = form.querySelector('#photo-status');
  const saveButton = form.querySelector('#save-record');
  const picker = form.querySelector('#record-photos');
  function renderPhotos() {
    photoList.innerHTML = photos.map((src, index) => '<div class="photo-row">' + photo(src, 'Photo ' + (index + 1)) +
      (allowCover ? (index === 0 ? '<span>Cover photo</span>' :
        '<button type="button" class="secondary" data-cover="' + index + '">Make cover</button>') : '') +
      '<button type="button" class="secondary" data-remove-photo="' + index + '" aria-label="Remove photo ' + (index + 1) +
      '">Remove</button></div>').join('');
  }
  renderPhotos();
  photoList.onclick = event => {
    const target = event.target.closest('button');
    if (!target) return;
    if (target.dataset.cover !== undefined) photos.unshift(photos.splice(Number(target.dataset.cover), 1)[0]);
    if (target.dataset.removePhoto !== undefined) photos.splice(Number(target.dataset.removePhoto), 1);
    photoStatus.textContent = hint;
    renderPhotos();
  };
  async function addPhotos(files) {
    if (!files.length || picker.disabled) return;
    saveButton.disabled = picker.disabled = true;
    photoStatus.textContent = 'Preparing photos…';
    let failures = 0;
    let skipped = false;
    for (const file of files) {
      if (photos.length >= limit) { skipped = true; break; }
      try { photos.push(await preparePhoto(file)); }
      catch { failures++; }
    }
    picker.value = '';
    picker.disabled = false;
    saveButton.disabled = form.querySelector('#part-file')?.disabled ?? false;
    const messages = [];
    if (failures) messages.push('Some photos could not be read. Try a JPEG or PNG.');
    if (skipped) messages.push('This part can hold up to two photos. Remove one to add another.');
    photoStatus.textContent = messages.join(' ') || hint;
    renderPhotos();
  }
  picker.onchange = () => void addPhotos(Array.from(picker.files));
  bindPasteboardButton(form.querySelector('#paste-part-photos'), 'photos', picker, photoStatus, addPhotos);
  photoStatus.textContent = hint;
  return photos;
}

function editBike(id) {
  const bike = bikeById(id);
  form.innerHTML = '<h2 id="editor-title">' + (bike ? 'Edit bike' : 'Add bike') + '</h2>' +
    field('Bike name', 'name', bike?.name, 'required') +
    '<label>Date type<select name="dateKind"><option value="purchase">Purchase</option><option value="assembly">Assembly</option></select></label>' +
    field('Date', 'date', bike?.date, 'type="date"') +
    photoFields('Add bike photos') +
    '<div class="row"><button type="button" class="secondary" data-cancel>Cancel</button><button id="save-record">Save bike</button></div>' +
    (bike ? '<button type="button" id="delete-bike" class="danger">Delete bike</button>' : '');
  form.elements.dateKind.value = bike?.dateKind ?? 'purchase';
  editor.setAttribute('aria-labelledby', 'editor-title');
  const photos = bindPhotoPicker(bike?.photos, Infinity, 'The first photo appears in Garage.', true);
  form.onsubmit = event => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form));
    const name = values.name.trim();
    if (!name) {
      form.elements.name.value = '';
      form.reportValidity();
      return;
    }
    const updated = {name, date: values.date, dateKind: values.dateKind, photos};
    if (bike) Object.assign(bike, updated);
    else state.bikes.push({id: newId(), parts: [], ...updated});
    save('Bike saved');
    editor.close();
    render();
  };
  if (bike) form.querySelector('#delete-bike').onclick = () => {
    form.innerHTML = '<h2 id="editor-title">Delete ' + esc(bike.name) + '?</h2>' +
      '<p>This permanently removes its photos, build, and ride history.</p>' +
      '<div class="row"><button type="button" class="secondary" data-cancel>Cancel</button><button class="danger">Delete bike</button></div>';
    form.onsubmit = event => {
      event.preventDefault();
      state.bikes = state.bikes.filter(item => item.id !== bike.id);
      state.rides = state.rides.filter(ride => ride.bikeId !== bike.id);
      save('Bike deleted');
      editor.close();
      if (location.hash === '#garage') render();
      else location.hash = 'garage';
    };
  };
  editor.showModal();
}

document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.editBike) editBike(button.dataset.editBike);
  if (button.dataset.editRide) edit('ride', button.dataset.editRide);
  if (Object.hasOwn(rideViews, button.dataset.rideView)) {
    const bike = currentBike();
    if (!bike) return;
    rideView = button.dataset.rideView;
    const content = document.querySelector('#bike-content');
    rides(bike, content);
    content.querySelector('[aria-pressed="true"]').focus();
  }
  if (button.dataset.editPart) edit('part', button.dataset.editPart);
  if ('manageCategories' in button.dataset) manageCategories();
  if (button.dataset.categoryEdit) editCategory(button.dataset.categoryEdit);
  if (button.dataset.typeCategory) editComponentType(button.dataset.typeCategory, Number(button.dataset.typeIndex), 'typeDelete' in button.dataset);
  if (button.dataset.categoryDelete) deleteCategory(button.dataset.categoryDelete);
  if ('previewAttachment' in button.dataset) {
    if ('bikePhoto' in button.dataset) {
      bikePhotoViewer(button, button.closest('.bike-gallery-grid'));
    } else if ('rideChartPhoto' in button.dataset) {
      ridePhotoViewer(button, button.closest('.ride-chart-slot'));
    } else if ('ridePhoto' in button.dataset) {
      ridePhotoViewer(button, button.closest('.ride-photos'));
    } else if (button.classList.contains('photo-thumbnail')) {
      componentPhotoViewer(button, button.closest('.part-photos'));
    } else {
      attachmentImageViewer(button, button.closest('.part-attachments'));
    }
    return;
  }
  if (button.dataset.saveAttachment) saveAttachment(button.dataset.saveAttachment, Number(button.dataset.fileIndex));
  if ('cancel' in button.dataset) editor.close();
});

function resizeRideChart(chart, nextZoom, clientX) {
  const bike = currentBike();
  if (!bike) return;
  const scroller = chart.querySelector('.ride-chart-scroll');
  const track = chart.querySelector('.ride-chart-track');
  const previous = track.getBoundingClientRect();
  const anchor = Number.isFinite(clientX) ? clientX : scroller.getBoundingClientRect().left + scroller.clientWidth / 2;
  const fraction = Math.max(0, Math.min(1, (anchor - previous.left) / previous.width));
  const zoom = Math.max(1, Math.min(12, nextZoom));
  chart.style.setProperty('--chart-zoom', zoom);
  chart.dataset.detail = zoom >= 4 ? 'quarter' : zoom >= 2 ? 'midpoint' : 'month';
  scroller.scrollLeft += fraction * (track.getBoundingClientRect().width - previous.width);
  rideChartZoom.set(bike.id, zoom);
}

let ridePinch = null;
document.addEventListener('wheel', event => {
  const chart = event.target.closest('.ride-chart');
  if (!chart || (!event.metaKey && !event.ctrlKey)) return;
  event.preventDefault();
  if (ridePinch) return;
  const current = rideChartZoom.get(currentBike()?.id) || 1;
  const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 200 : 1);
  resizeRideChart(chart, current * Math.exp(-delta / 180), event.clientX);
}, {passive: false});
document.addEventListener('gesturestart', event => {
  const chart = event.target.closest('.ride-chart');
  if (!chart) return;
  event.preventDefault();
  ridePinch = {chart, zoom: rideChartZoom.get(currentBike()?.id) || 1};
}, {passive: false});
document.addEventListener('gesturechange', event => {
  if (!ridePinch) return;
  event.preventDefault();
  resizeRideChart(ridePinch.chart, ridePinch.zoom * event.scale, event.clientX);
}, {passive: false});
document.addEventListener('gestureend', () => { ridePinch = null; });

function showRideTooltip(event) {
  const mark = event.target.closest('.ride-chart-photo, .ride-chart-mark');
  if (!mark) return;
  const ride = state.rides.find(item => String(item.id) === (mark.dataset.rideChartPhoto || mark.dataset.editRide));
  if (!ride) return;
  const tooltip = mark.closest('.ride-chart').querySelector('.ride-chart-tooltip');
  const src = ridePhotos(ride)[0];
  tooltip.innerHTML = '<p><strong>' + esc(ride.date) + '</strong> · ' + fmt(ride.distance) + ' km</p>' +
    (src ? photo(src, 'Ride photo') : '') + (ride.note ? '<p class="prose">' + esc(ride.note) + '</p>' : '');
  tooltip.hidden = false;
  const rect = mark.getBoundingClientRect();
  const right = window.innerWidth - tooltip.offsetWidth - 8;
  tooltip.style.left = Math.max(8, Math.min(right, rect.right + 8)) + 'px';
  tooltip.style.top = Math.max(8, Math.min(window.innerHeight - tooltip.offsetHeight - 8, rect.top)) + 'px';
}

function hideRideTooltip(event) {
  const mark = event.target.closest('.ride-chart-photo, .ride-chart-mark');
  if (mark && !(event.relatedTarget instanceof Node && mark.contains(event.relatedTarget))) {
    mark.closest('.ride-chart').querySelector('.ride-chart-tooltip').hidden = true;
  }
}

for (const event of ['pointerover', 'focusin']) document.addEventListener(event, showRideTooltip);
for (const event of ['pointerout', 'focusout', 'click']) document.addEventListener(event, hideRideTooltip);
document.addEventListener('scroll', () => {
  const tooltip = document.querySelector('.ride-chart-tooltip');
  if (tooltip) tooltip.hidden = true;
}, true);

function closeOnBackdrop(dialog) {
  function outside(event) {
    const bounds = dialog.getBoundingClientRect();
    return event.target === dialog && (event.clientX < bounds.left || event.clientX >= bounds.right ||
      event.clientY < bounds.top || event.clientY >= bounds.bottom);
  }
  let startedOutside = false;
  dialog.addEventListener('pointerdown', event => {
    startedOutside = event.isPrimary && event.button === 0 && outside(event);
  });
  dialog.addEventListener('click', event => {
    if (startedOutside && outside(event)) dialog.close();
    startedOutside = false;
  });
}

function createPictureViewer(id, label, {deletePhoto, setCover} = {}) {
  const dialog = document.querySelector('#picture-viewer-template').content.firstElementChild.cloneNode(true);
  dialog.id = id;
  dialog.setAttribute('aria-label', label);
  const image = dialog.querySelector('img');
  const heading = dialog.querySelector('[data-picture-title]');
  const count = dialog.querySelector('[data-picture-count]');
  const saveButton = dialog.querySelector('[data-picture-save]');
  const coverButton = dialog.querySelector('[data-picture-cover]');
  if (setCover) coverButton.onclick = () => setCover(index, dialog);
  else coverButton.remove();
  const deleteButton = dialog.querySelector('[data-picture-delete]');
  if (deletePhoto) deleteButton.onclick = () => deletePhoto(index, dialog);
  else deleteButton.remove();
  const steps = dialog.querySelectorAll('[data-picture-step]');
  let gallery = [];
  let index = 0;

  function showPicture(position) {
    index = (position + gallery.length) % gallery.length;
    const button = gallery[index];
    const thumbnail = button.querySelector('img');
    const name = thumbnail?.alt || button.textContent;
    image.src = thumbnail?.src || button.dataset.previewSrc;
    image.alt = heading.textContent = name;
    count.textContent = (index + 1) + ' / ' + gallery.length;
    saveButton.hidden = !button.dataset.saveAttachment;
    if (setCover) {
      coverButton.disabled = index === 0;
      coverButton.textContent = index === 0 ? 'Cover photo' : 'Add as cover';
    }
  }

  for (const step of steps) step.onclick = () => showPicture(index + Number(step.dataset.pictureStep));
  dialog.querySelector('[data-picture-close]').onclick = () => dialog.close();
  saveButton.onclick = () => {
    const {saveAttachment: partId, fileIndex} = gallery[index].dataset;
    saveAttachment(partId, Number(fileIndex));
  };
  dialog.addEventListener('keydown', event => {
    const step = {ArrowLeft: -1, ArrowRight: 1}[event.key];
    if (!step || gallery.length < 2) return;
    event.preventDefault();
    showPicture(index + step);
  });
  dialog.addEventListener('close', () => {
    gallery = [];
    image.removeAttribute('src');
  });
  closeOnBackdrop(dialog);
  document.body.append(dialog);

  return (button, scope) => {
    gallery = [...scope.querySelectorAll('[data-preview-attachment]')];
    for (const step of steps) step.disabled = gallery.length < 2;
    showPicture(gallery.indexOf(button));
    dialog.showModal();
  };
}

const ridePhotoViewer = createPictureViewer('ride-photo-viewer', 'Ride photos');
const bikePhotoViewer = createPictureViewer('bike-photo-viewer', 'Bike photos', {deletePhoto: deleteBikePhoto, setCover: setBikeCover});
const componentPhotoViewer = createPictureViewer('component-photo-viewer', 'Component photos');
const attachmentImageViewer = createPictureViewer('attachment-image-viewer', 'Image attachments');
closeOnBackdrop(editor);

const dropdownUpdates = new WeakMap();
let openDropdown;
let dropdownNumber = 0;

function enhanceDropdown(select) {
  if (dropdownUpdates.has(select)) return;
  const label = select.labels[0]?.firstChild?.textContent.trim() || 'Choose an option';
  const wrapper = document.createElement('span');
  wrapper.className = 'app-dropdown';
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'dropdown-trigger';
  trigger.setAttribute('role', 'combobox');
  trigger.setAttribute('aria-label', label);
  trigger.setAttribute('aria-expanded', 'false');
  const menu = document.createElement('div');
  menu.className = 'dropdown-menu';
  menu.id = 'app-options-' + ++dropdownNumber;
  menu.setAttribute('popover', 'manual');
  menu.setAttribute('role', 'listbox');
  menu.setAttribute('aria-label', label);
  trigger.setAttribute('aria-controls', menu.id);
  wrapper.append(trigger, menu);
  select.hidden = true;
  select.after(wrapper);

  const choices = Array.from(select.options);
  const entries = choices.map((option, index) => {
    const entry = document.createElement('div');
    entry.className = 'dropdown-option';
    entry.id = menu.id + '-' + index;
    entry.setAttribute('role', 'option');
    entry.textContent = option.textContent;
    if (option.disabled) entry.setAttribute('aria-disabled', 'true');
    entry.addEventListener('pointerdown', event => event.preventDefault());
    entry.addEventListener('click', event => {
      event.preventDefault();
      choose(index);
    });
    menu.append(entry);
    return entry;
  });
  let active = select.selectedIndex;
  let expanded = false;
  let search = '';
  let searchTime = 0;

  function sync() {
    trigger.textContent = select.selectedOptions[0]?.textContent || 'Choose an option';
    trigger.removeAttribute('aria-invalid');
    entries.forEach((entry, index) => entry.setAttribute('aria-selected', String(index === select.selectedIndex)));
  }

  function highlight(index) {
    if (index < 0 || choices[index]?.disabled) return;
    active = index;
    entries.forEach((entry, position) => entry.classList.toggle('is-active', position === index));
    trigger.setAttribute('aria-activedescendant', entries[index].id);
    entries[index].scrollIntoView({block: 'nearest'});
  }

  function close() {
    if (!expanded) return;
    expanded = false;
    if (menu.matches(':popover-open')) menu.hidePopover();
    trigger.setAttribute('aria-expanded', 'false');
    trigger.removeAttribute('aria-activedescendant');
    if (openDropdown?.close === close) openDropdown = null;
  }

  function open() {
    if (expanded) return;
    openDropdown?.close();
    const bounds = trigger.getBoundingClientRect();
    const decisionSpace = window.innerHeight - bounds.bottom;
    const above = decisionSpace < 180 && bounds.top > decisionSpace;
    const space = (above ? bounds.top : decisionSpace) - 8;
    menu.style.width = bounds.width + 'px';
    menu.style.left = bounds.left + 'px';
    menu.style.maxHeight = Math.max(40, Math.min(300, space)) + 'px';
    menu.style.top = above ? 'auto' : (bounds.bottom + 3) + 'px';
    menu.style.bottom = above ? (window.innerHeight - bounds.top + 3) + 'px' : 'auto';
    menu.showPopover();
    expanded = true;
    openDropdown = {wrapper, close};
    trigger.setAttribute('aria-expanded', 'true');
    highlight(select.selectedIndex);
  }

  function choose(index) {
    if (!choices[index] || choices[index].disabled) return;
    const changed = select.selectedIndex !== index;
    select.selectedIndex = index;
    close();
    sync();
    if (changed) select.dispatchEvent(new Event('change', {bubbles: true}));
  }

  trigger.onclick = () => expanded ? close() : open();
  trigger.addEventListener('keydown', event => {
    const key = event.key;
    if (key === 'Tab') { close(); return; }
    if (key === 'Escape' && expanded) {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    if (key === 'Enter' || key === ' ') {
      event.preventDefault();
      if (expanded) choose(active);
      else open();
      return;
    }
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(key)) {
      event.preventDefault();
      const direction = key === 'ArrowUp' || key === 'End' ? -1 : 1;
      if (!expanded) open();
      let index = key === 'Home' ? 0 : key === 'End' ? choices.length - 1 : active + direction;
      while (index >= 0 && index < choices.length && choices[index].disabled) index += direction;
      highlight(index);
    } else if (key.length === 1 && !event.metaKey && !event.ctrlKey && !event.altKey) {
      if (Date.now() - searchTime > 650) search = '';
      search += key.toLowerCase();
      searchTime = Date.now();
      const index = choices.findIndex(option => !option.disabled && option.textContent.toLowerCase().startsWith(search));
      if (index >= 0) {
        event.preventDefault();
        if (!expanded) open();
        highlight(index);
      }
    }
  });
  select.addEventListener('invalid', event => {
    event.preventDefault();
    trigger.setAttribute('aria-invalid', 'true');
    trigger.focus();
    open();
  });
  dropdownUpdates.set(select, sync);
  sync();
}

new MutationObserver(() => {
  if (openDropdown && !openDropdown.wrapper.isConnected) openDropdown.close();
  document.querySelectorAll('select').forEach(enhanceDropdown);
}).observe(document.body, {childList: true, subtree: true});
document.addEventListener('pointerdown', event => {
  if (openDropdown && !openDropdown.wrapper.contains(event.target)) openDropdown.close();
}, true);
document.addEventListener('scroll', event => {
  if (openDropdown && !openDropdown.wrapper.contains(event.target)) openDropdown.close();
}, true);
window.addEventListener('resize', () => openDropdown?.close());

initializeCategories();
window.addEventListener('hashchange', event => {
  const rideRoute = /^#garage\/[^/]+\/(history|trip)$/;
  if (!rideRoute.test(new URL(event.oldURL).hash) && rideRoute.test(location.hash)) rideView = 'dots';
  render();
});
render();
