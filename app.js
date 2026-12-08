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

let packingGroup = 'category';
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
    notify(message);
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
  view.innerHTML = '<a href="#garage">Garage</a><div class="row bike-heading"><h1>' + esc(bike.name) +
    '</h1><button class="secondary" data-edit-bike="' + bike.id + '">Edit bike</button></div>' +
    tabs([[bikeRoute(bike), 'Overview'], [bikeRoute(bike,'build'), 'Build'], [bikeRoute(bike,'history'), 'Ride history']],
      bikeRoute(bike, current === 'trip' ? 'history' : current)) + '<div id="bike-content"></div>';
  const content = document.querySelector('#bike-content');
  if (current === 'build') { build(bike, content); return; }
  if (current === 'history' || current === 'trip') { rides(bike, current, content); return; }
  content.innerHTML = '<p>' + (bike.date ? dateLabel(bike) + ' ' + esc(bike.date) : 'Purchase or assembly date unrecorded') +
    '</p>' + (bike.photos.length ? '<div class="grid bike-gallery">' + bike.photos.map((src, i) =>
      photo(src, bike.name + ' photo ' + (i + 1))).join('') + '</div>' : '<p class="muted">No bike photos yet.</p>');
}

function build(bike, content) {
  const parts = bike.parts;
  content.innerHTML = '<div class="hero"><div class="metrics">' +
    '<div><strong>' + fmt(total(parts, 'weight'), 3) + ' kg</strong><span>Recorded weight</span></div>' +
    '<div><strong>¥' + fmt(total(parts, 'cost')) + '</strong><span>Recorded cost · RMB</span></div></div></div>' +
    '<div class="row"><h2>Parts</h2><button data-edit-part="new">+ Add part</button></div>' +
    '<label>Find a part<input id="parts-search" type="search" placeholder="Search name, model, or spec"></label><div id="parts"></div>';
  searchList('parts-search', 'Find a part', query => {
    document.querySelector('#parts').innerHTML = parts.filter(part =>
      matches([part.name, part.model, part.specs].join(' '), query)).map(part => {
      const bundle = part.bundle && parts.find(item => item.id === part.bundle.end);
      const related = parts.find(item => item.bundle && typeof part.id === 'number' && item.id < part.id && item.bundle.end >= part.id);
      const aliases = {'bottom bracket':'bottom bracket', crankset:'crank', 'brake calipers':'mechanical disc brake',
        'rear derailleur':'rear deraillieur', 'star nut':'starnut', 'brake cables':'cable routing and sizing',
        'derailleur cables':'cable routing and sizing', headset:'headset'};
      const videos = seed.tutorials.filter(([topic]) => aliases[part.name.toLowerCase()] === topic);
      return '<details><summary>' + esc(part.name) + ' <span class="muted">' + esc(part.model) + '</span></summary>' +
        '<p class="prose">' + esc(part.specs) + '</p><p>' +
        (part.weight == null ? 'Weight unrecorded' : fmt(part.weight, 3) + ' kg') + ' · ' +
        (part.cost == null ? 'Cost unrecorded' : '¥' + fmt(part.cost)) + '</p>' +
        (bundle ? '<p>Shared ' + esc(part.bundle.fields.join(' and ')) + ' through ' + esc(bundle.name) + '</p>' : '') +
        (related ? '<p>Shares ' + esc(related.bundle.fields.join(' and ')) + ' with ' + esc(related.name) + '</p>' : '') +
        '<p class="prose">' + linkedText(part.links) + '</p><p class="prose">' + esc(part.note) + '</p>' +
        videos.map(([,url,note], i) => '<p>' + resource(url, note || 'Installation video ' + (i + 1)) + '</p>').join('') +
        '<button class="secondary" data-edit-part="' + part.id + '">Edit part</button></details>';
    }).join('') || '<p>No matching parts.</p>';
  });
}

function rideCard(ride, showDate = true) {
  return '<article class="card"><div class="row"><strong>' + fmt(ride.distance) + ' km</strong><button class="secondary" data-edit-ride="' +
    esc(ride.id) + '">Edit ride</button></div><p class="muted">' + (showDate ? esc(ride.date) + ' · ' : '') + esc(bikeById(ride.bikeId)?.name) +
    '</p><p class="prose">' + esc(ride.note) + '</p></article>';
}

function rides(bike, page, content) {
  content.innerHTML = tabs([[bikeRoute(bike,'history'), 'Log'], [bikeRoute(bike,'trip'), 'Guilin trip']], bikeRoute(bike,page)) +
    '<div id="ride-content"></div>';
  content = document.querySelector('#ride-content');
  if (page === 'trip') {
    const packed = state.packing.filter(item => item.packed).length;
    const groups = new Map();
    for (const item of state.packing) {
      const group = item[packingGroup] || 'Unassigned';
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group).push(item);
    }
    content.innerHTML = '<h2>Guilin trip</h2><details><summary>Route overview</summary><p class="prose">' +
      esc(seed.tripOverview) + '</p></details><h3>Itinerary</h3>' + seed.days.map(day => {
        const linked = ridesFor(bike).filter(ride => ride.tripDay === day.date);
        return '<details><summary>' + esc(day.date) + ' · ' + esc(day.route || 'Return travel') + '</summary>' +
          '<p>' + esc(day.distance) + ' planned · Overnight ' + esc(day.overnight) + '</p><p class="prose">' +
          esc(day.transport) + '</p><p class="prose">' + esc(day.details) + '</p>' +
          (linked.length ? '<h3>Recorded rides</h3>' + linked.map(ride => rideCard(ride, false)).join('') : '') + '</details>';
      }).join('') + '<div class="row"><h2>Packing checklist</h2><span id="packed-count">' + packed + ' of ' + state.packing.length +
      ' packed</span></div><label>Group by<select id="packing-group"><option value="category">Category</option><option value="bag">Bag</option></select></label>' +
      [...groups].map(([title, items]) => '<section class="card"><h3>' + esc(title) + '</h3>' + items.map(item =>
        '<label class="check"><input type="checkbox" data-pack="' + esc(item.id) + '"' + (item.packed ? ' checked' : '') +
        '><span>' + esc(item.item) + '<small>' + esc(packingGroup === 'bag' ? item.category : item.bag) +
        '</small></span></label>').join('') + '</section>').join('');
    document.querySelector('#packing-group').value = packingGroup;
    return;
  }
  const filtered = ridesFor(bike).sort((a,b) => b.date.localeCompare(a.date));
  content.innerHTML = '<div class="row"><h2>Ride log</h2><button data-edit-ride="new">+ Log ride</button></div>' +
    '<div class="hero"><div class="metrics"><div><strong>' + fmt(total(filtered, 'distance')) +
    ' km</strong><span>Recorded distance</span></div><div><strong>' + filtered.length +
    '</strong><span>Rides</span></div></div></div>' +
    (filtered.map(ride => rideCard(ride)).join('') || '<p>No rides logged for this bike yet.</p>');
}

function resource(url, title) {
  if (!/^https?:\/\//i.test(url)) return esc(title);
  return '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(title) + '</a>';
}

function reference(page) {
  const key = Object.keys(labels).find(name => name.toLowerCase().replaceAll(' ', '-') === page) || 'TERMINOLOGIES';
  view.innerHTML = '<h1>Reference</h1><label>Search all topics<input id="reference-search" type="search" placeholder="Try 20 inch, 碗组, or ETRTO"></label>' +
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

function edit(kind, id) {
  const bike = currentBike();
  if (!bike) return;
  const isRide = kind === 'ride';
  const records = isRide ? state.rides : bike.parts;
  const existing = records.find(item => String(item.id) === id);
  const item = existing || {};
  const dayOptions = seed.days.map(day => '<option value="' + esc(day.date) + '"' + (day.date === item.tripDay ? ' selected' : '') +
    '>' + esc(day.date + ' · ' + (day.route || 'Return travel')) + '</option>');
  const inputs = isRide
    ?
      field('Date', 'date', item.date || localDate(), 'type="date" required') +
      field('Distance (km)', 'distance', item.distance, 'type="number" min="0" step="any" required') +
      '<label>Guilin trip day<select name="tripDay"><option value="">None</option>' + dayOptions + '</select></label>' +
      area('Notes', 'note', item.note)
    : field('Component', 'name', item.name, 'required') + area('Model or alternatives', 'model', item.model) +
      area('Specifications', 'specs', item.specs) + field('Weight (kg)', 'weight', item.weight, 'type="number" min="0" step="any"') +
      field('Cost (RMB)', 'cost', item.cost, 'type="number" min="0" step="any"') +
      area('Installation links', 'links', item.links) + area('Notes', 'note', item.note);
  form.innerHTML = '<h2 id="editor-title">' + (existing ? 'Edit ' + kind : isRide ? 'Log ride' : 'Add part') +
    '</h2>' + inputs + '<div class="row"><button type="button" class="secondary" data-cancel>Cancel</button><button>Save</button></div>';
  editor.setAttribute('aria-labelledby', 'editor-title');
  form.onsubmit = event => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form));
    if (isRide) {
      values.distance = Number(values.distance);
      values.bikeId = bike.id;
    } else {
      values.name = values.name.trim();
      if (!values.name) {
        form.elements.name.value = '';
        form.reportValidity();
        return;
      }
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

function editBike(id) {
  const bike = bikeById(id);
  const photos = [...(bike?.photos ?? [])];
  form.innerHTML = '<h2 id="editor-title">' + (bike ? 'Edit bike' : 'Add bike') + '</h2>' +
    field('Bike name', 'name', bike?.name, 'required') +
    '<label>Date type<select name="dateKind"><option value="purchase">Purchase</option><option value="assembly">Assembly</option></select></label>' +
    field('Date', 'date', bike?.date, 'type="date"') +
    '<label>Add photos<input type="file" id="bike-photos" accept="image/*" multiple></label>' +
    '<p class="muted" id="photo-status" role="status">The first photo appears in Garage.</p><div id="photo-list"></div>' +
    '<div class="row"><button type="button" class="secondary" data-cancel>Cancel</button><button id="save-bike">Save bike</button></div>' +
    (bike ? '<button type="button" id="delete-bike" class="danger">Delete bike</button>' : '');
  form.elements.dateKind.value = bike?.dateKind ?? 'purchase';
  editor.setAttribute('aria-labelledby', 'editor-title');
  const photoList = form.querySelector('#photo-list');
  const photoStatus = form.querySelector('#photo-status');
  const saveButton = form.querySelector('#save-bike');
  const picker = form.querySelector('#bike-photos');
  function renderPhotos() {
    photoList.innerHTML = photos.map((src, index) => '<div class="photo-row">' + photo(src, 'Photo ' + (index + 1)) +
      (index === 0 ? '<span>Cover photo</span>' : '<button type="button" class="secondary" data-cover="' + index + '">Make cover</button>') +
      '<button type="button" class="secondary" data-remove-photo="' + index + '" aria-label="Remove photo ' + (index + 1) +
      '">Remove</button></div>').join('');
  }
  renderPhotos();
  photoList.onclick = event => {
    const target = event.target.closest('button');
    if (!target) return;
    if (target.dataset.cover !== undefined) photos.unshift(photos.splice(Number(target.dataset.cover), 1)[0]);
    if (target.dataset.removePhoto !== undefined) photos.splice(Number(target.dataset.removePhoto), 1);
    renderPhotos();
  };
  picker.onchange = async () => {
    saveButton.disabled = picker.disabled = true;
    photoStatus.textContent = 'Preparing photos…';
    let failures = 0;
    for (const file of picker.files) {
      try { photos.push(await preparePhoto(file)); }
      catch { failures++; }
    }
    picker.value = '';
    saveButton.disabled = picker.disabled = false;
    photoStatus.textContent = failures ? 'Some photos could not be read. Try a JPEG or PNG.' : 'The first photo appears in Garage.';
    renderPhotos();
  };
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
  if (button.dataset.editPart) edit('part', button.dataset.editPart);
  if ('cancel' in button.dataset) editor.close();
});

document.addEventListener('change', event => {
  const target = event.target;
  if (target.id === 'packing-group') {
    packingGroup = target.value;
    render();
    document.querySelector('#packing-group').focus();
  }
  if (target.dataset.pack) {
    const item = state.packing.find(item => item.id === target.dataset.pack);
    item.packed = target.checked;
    document.querySelector('#packed-count').textContent =
      state.packing.filter(item => item.packed).length + ' of ' + state.packing.length + ' packed';
    save('Packing list updated');
  }
});

window.addEventListener('hashchange', render);
render();
