const $ = id => document.getElementById(id);
const base = '/api/workshop';
let currentUser;
let records = new Map();
let timer;
let searchCount = 0;

async function api(path, method = 'GET', data) {
  const opts = { method, credentials: 'same-origin', headers: { Accept: 'application/json' } };
  if (method !== 'GET') {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(data || {});
  }
  let response;
  try { response = await fetch(base + path, opts); }
  catch { throw new Error('Brak połączenia z serwerem.'); }
  const mime = response.headers.get('content-type') || '';
  const payload = mime.includes('application/json') ? await response.json() : null;
  if (!response.ok) {
    const error = payload?.error || `Błąd serwera (${response.status}). Sprawdź D1, Cloudflare Access oraz konto pracownika.`;
    throw new Error(error);
  }
  if (!payload) throw new Error('Serwer nie zwrócił JSON. Sprawdź ustawienia Cloudflare Access.');
  return payload;
}
function toast(message, error = false) {
  const el = $('toast');
  el.textContent = message;
  el.classList.toggle('error', error);
  el.classList.remove('hidden');
  clearTimeout(timer);
  timer = setTimeout(() => el.classList.add('hidden'), 4200);
}
function fail(error) { toast(error?.message || 'Wystąpił błąd.', true); }
function textCell(row, text, additional = '') {
  const td = document.createElement('td');
  const strong = document.createElement('strong');
  strong.textContent = text || '—';
  td.append(strong);
  if (additional) { const small = document.createElement('small'); small.textContent = additional; td.append(small); }
  row.append(td);
}
function simpleCell(row, content) {
  const td = document.createElement('td');
  td.textContent = content || '—';
  row.append(td);
  return td;
}
function button(text, className, fn) {
  const el = document.createElement('button');
  el.type = 'button'; el.className = className; el.textContent = text;
  el.addEventListener('click', fn);
  return el;
}
function inspectionBadge(row, value) {
  const td = document.createElement('td');
  const span = document.createElement('span');
  span.className = 'date-badge';
  span.textContent = value || 'Nie podano';
  if (!value) span.classList.add('none');
  else {
    const day = Date.parse(value + 'T00:00:00Z');
    const current = new Date();
    const today = Date.UTC(current.getUTCFullYear(), current.getUTCMonth(), current.getUTCDate());
    if (day < today) span.classList.add('late');
    else if (day <= today + 30 * 86400000) span.classList.add('soon');
  }
  td.append(span); row.append(td);
}
async function loadRecords() {
  const number = ++searchCount;
  const result = await api('/records?q=' + encodeURIComponent($('searchRecords').value.trim()));
  if (number !== searchCount) return;
  records = new Map(result.records.map(r => [Number(r.id), r]));
  $('totalCount').textContent = result.stats.total;
  $('dueSoonCount').textContent = result.stats.dueSoon;
  $('overdueCount').textContent = result.stats.overdue;
  $('recordsRows').replaceChildren();
  $('recordsEmpty').classList.toggle('hidden', result.records.length !== 0);
  $('recordsFooter').textContent = `Wyświetlono ${result.records.length} wpisów. ${result.records.length === result.limit ? 'Pokazujemy maksymalnie 150 rekordów — zawęź wyszukiwanie.' : ''}`;
  for (const entry of result.records) {
    const row = document.createElement('tr');
    textCell(row, entry.full_name, entry.email);
    textCell(row, [entry.make, entry.model].filter(Boolean).join(' '), entry.vin);
    simpleCell(row, entry.registration);
    inspectionBadge(row, entry.inspection_date);
    simpleCell(row, entry.phone);
    const td = document.createElement('td');
    const actions = document.createElement('div'); actions.className = 'record-actions';
    actions.append(button('Edytuj', 'tiny', () => showRecord(entry)));
    if (currentUser.role === 'owner') {
      actions.append(button('Usuń', 'danger-btn', () => removeRecord(entry)));
    }
    td.append(actions); row.append(td); $('recordsRows').append(row);
  }
}
function showRecord(entry = null) {
  const form = $('recordForm');
  form.reset();
  form.elements.namedItem('id').value = entry?.id || '';
  for (const field of ['full_name','phone','email','address','make','model','registration','vin','inspection_date','notes']) {
    form.elements.namedItem(field).value = entry?.[field] || '';
  }
  form.elements.namedItem('consent_sms').checked = Boolean(entry?.consent_sms);
  $('recordDialogTitle').textContent = entry ? 'Edytuj klienta / pojazd' : 'Dodaj klienta i pojazd';
  $('recordDialog').showModal();
}
async function removeRecord(entry) {
  if (!confirm(`Usunąć wpis klienta ${entry.full_name} (${entry.registration || 'bez nr rejestracyjnego'})?`)) return;
  try { await api('/records/' + entry.id, 'DELETE'); toast('Rekord został usunięty.'); await loadRecords(); }
  catch (error) { fail(error); }
}
$('recordForm').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const values = Object.fromEntries(new FormData(form).entries());
  const id = values.id;
  delete values.id;
  values.consent_sms = form.elements.namedItem('consent_sms').checked;
  const submitButton = form.querySelector('[type=submit]');
  submitButton.disabled = true;
  try {
    await api(id ? '/records/' + id : '/records', id ? 'PATCH' : 'POST', values);
    $('recordDialog').close(); toast('Dane klienta zapisane.'); await loadRecords();
  } catch(error) { fail(error); } finally { submitButton.disabled = false; }
});

async function loadStaff() {
  const payload = await api('/staff');
  const tbody = $('staffRows');
  tbody.replaceChildren();
  for (const member of payload.staff) {
    const row = document.createElement('tr');
    textCell(row, member.full_name);
    simpleCell(row, member.email);
    simpleCell(row, member.role === 'owner' ? 'Właściciel' : 'Pracownik');
    simpleCell(row, member.active ? 'Aktywne' : 'Zablokowane');
    const td = document.createElement('td');
    if (member.role === 'employee') {
      td.append(button(member.active ? 'Zablokuj' : 'Aktywuj', member.active ? 'danger-btn' : 'tiny', async () => {
        if (member.active && !confirm(`Zablokować konto ${member.email}?`)) return;
        try { await api('/staff/' + member.id, 'PATCH', { active: !member.active }); toast('Uprawnienia zostały zmienione.'); await loadStaff(); }
        catch(error) { fail(error); }
      }));
    } else td.textContent = '—';
    row.append(td); tbody.append(row);
  }
}
$('staffForm').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = Object.fromEntries(new FormData(form).entries());
  const submitButton = form.querySelector('[type=submit]'); submitButton.disabled = true;
  try {
    await api('/staff','POST',data);
    $('staffDialog').close(); form.reset();
    toast('Pracownik dodany. Dodaj też jego e-mail do Cloudflare Access.');
    await loadStaff();
  } catch(error) { fail(error); } finally { submitButton.disabled = false; }
});

function switchView(view) {
  if (view === 'staff' && currentUser?.role !== 'owner') return;
  $('recordsView').classList.toggle('hidden', view !== 'records');
  $('staffView').classList.toggle('hidden', view !== 'staff');
  document.querySelectorAll('[data-view]').forEach(btn => btn.classList.toggle('active', btn.dataset.view === view));
  if (view === 'staff') loadStaff().catch(fail);
}
document.querySelectorAll('[data-view]').forEach(btn => btn.addEventListener('click', () => switchView(btn.dataset.view)));
for (const btn of document.querySelectorAll('[data-close]')) {
  btn.addEventListener('click', () => $(btn.dataset.close).close());
}
$('addRecord').addEventListener('click', () => showRecord());
$('addStaff').addEventListener('click', () => $('staffDialog').showModal());
let searchTimer;
$('searchRecords').addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => loadRecords().catch(fail), 240);
});

async function init() {
  try {
    const { user } = await api('/me');
    currentUser = user;
    $('identity').textContent = `${user.full_name} · ${user.role === 'owner' ? 'Właściciel' : 'Pracownik'}`;
    $('staffNav').hidden = user.role !== 'owner';
    await loadRecords();
  } catch(error) {
    $('setupError').textContent = `Nie można otworzyć panelu: ${error.message} W razie potrzeby skontaktuj się z właścicielem lub administratorem Cloudflare.`;
    $('setupError').classList.remove('hidden');
    $('addRecord').disabled = true;
  }
}
init();
