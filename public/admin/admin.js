/* RBcars Panel diagnosty — restored UI, backed by authenticated Cloudflare D1 API.
   No localStorage tokens and no publicly embedded credentials. */
'use strict';
const $ = id => document.getElementById(id);
const form = $('recordForm');
const body = $('recordsBody');
const message = $('msg');
const statusBar = $('statusBar');
let me = null;
let records = [];
let editingId = null;
let editingOriginal = null;
let searchSeq = 0;

function announce(value, error = false) {
  message.textContent = value;
  message.dataset.kind = error ? 'error' : 'success';
}
function showError(error) {
  statusBar.hidden = false;
  statusBar.replaceChildren();
  statusBar.append(document.createTextNode(`Nie można pobrać danych: ${error.message} `));
  const link = document.createElement('a');
  link.href = '/api/workshop/me';
  link.textContent = 'Sprawdź połączenie z API';
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  statusBar.append(link);
}
async function api(path, method = 'GET', data) {
  const opts = { method, credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' } };
  if (data !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(data);
  }
  let response;
  try { response = await fetch('/api/workshop' + path, opts); }
  catch { throw new Error('Brak połączenia z API. Sprawdź połączenie internetowe.'); }
  const type = response.headers.get('Content-Type') || '';
  if (!type.toLowerCase().includes('application/json')) {
    if (response.status === 401 || response.status === 403) {
      throw new Error('Brak autoryzacji. Zaloguj się do Cloudflare Access i sprawdź konto w tabeli staff.');
    }
    throw new Error('Serwer nie zwrócił JSON. Sprawdź, czy ścieżka /api/workshop* jest chroniona w tej samej aplikacji Cloudflare Access, czy działa D1 i czy wdrożono Pages Functions.');
  }
  let result;
  try { result = await response.json(); }
  catch { throw new Error('Odpowiedź API jest nieprawidłowa.'); }
  if (!response.ok) throw new Error(result.error || `Błąd serwera (${response.status}).`);
  return result;
}

function cell(row, value, cssClass = '') {
  const td = document.createElement('td');
  td.textContent = value == null ? '' : String(value);
  if (cssClass) td.className = cssClass;
  row.appendChild(td);
  return td;
}
function action(text, className, handler, disabled = false, hint = '') {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'action-btn ' + className;
  btn.textContent = text;
  btn.disabled = disabled;
  if (hint) btn.title = hint;
  btn.addEventListener('click', handler);
  return btn;
}
function dateDisplay(iso) {
  if (!iso) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return match ? `${match[3]}.${match[2]}.${match[1]}` : iso;
}
function render() {
  body.replaceChildren();
  $('recordCount').textContent = `Znaleziono: ${records.length} ${records.length === 1 ? 'wpis' : 'wpisów'}`;
  $('tableHint').textContent = records.length === 150 ? 'Wyświetlono maksymalnie 150 pozycji. Wpisz nazwisko lub numer rejestracyjny, aby zawęzić wyniki.' : '';
  if (!records.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 7;
    td.className = 'empty-state';
    td.textContent = 'Brak wpisów. Dodaj klienta i auto lub zmień wyszukiwanie.';
    tr.append(td);body.append(tr);
    return;
  }
  for (const record of records) {
    const tr = document.createElement('tr');
    cell(tr, record.full_name);
    cell(tr, record.phone);
    cell(tr, `${record.make || '—'} ${record.model || ''}`.trim());
    cell(tr, record.registration || '—', 'col-registration');
    cell(tr, dateDisplay(record.inspection_date), 'col-date');
    cell(tr, record.diagnostician || '—');
    const td = cell(tr, '', 'col-actions');
    const smsAvailable = Boolean(record.consent_sms && record.phone && record.inspection_date);
    td.append(action('SMS', 'sms', () => showSms(record), !smsAvailable,
      !smsAvailable ? 'Wymagana zgoda na SMS, telefon i termin badania' : 'Przygotuj wiadomość SMS'));
    td.append(action('Edytuj', 'edit', () => beginEdit(record)));
    if (me?.role === 'owner') td.append(action('Usuń', 'delete', () => deleteRecord(record)));
    body.append(tr);
  }
}

async function loadRecords() {
  const sequence = ++searchSeq;
  const search = $('search').value.trim();
  const data = await api('/records?q=' + encodeURIComponent(search));
  if (sequence !== searchSeq) return;
  records = data.records || [];
  render();
  statusBar.hidden = true;
}

function getValues() {
  const input = Object.fromEntries(new FormData(form).entries());
  const first = String(input.first_name || '').trim();
  const last = String(input.last_name || '').trim();
  return {
    full_name: `${first} ${last}`.trim(), phone: String(input.phone || '').trim(),
    email: String(input.email || '').trim(), address: editingOriginal?.address || '',
    make: String(input.make || '').trim(), model: String(input.model || '').trim(),
    registration: String(input.registration || '').trim().toUpperCase(),
    vin: String(input.vin || '').trim().toUpperCase(),
    inspection_date: String(input.inspection_date || ''), notes: String(input.notes || '').trim(),
    consent_sms: Boolean(form.elements.consent_sms.checked)
  };
}
function resetForm() {
  editingId = null;
  editingOriginal = null;
  form.reset();
  $('formTitle').textContent = 'Dodaj klienta i auto';
  $('submitRecord').textContent = 'Zapisz wpis';
  $('cancelEdit').hidden = true;
}
function beginEdit(record) {
  const parts = (record.full_name || '').trim().split(/\s+/);
  form.elements.first_name.value = parts.shift() || '';
  form.elements.last_name.value = parts.join(' ');
  for (const name of ['phone','email','make','model','registration','vin','inspection_date','notes']) {
    form.elements[name].value = record[name] || '';
  }
  form.elements.consent_sms.checked = Boolean(record.consent_sms);
  editingId = record.id;
  editingOriginal = record;
  $('formTitle').textContent = 'Edytuj klienta i auto';
  $('submitRecord').textContent = 'Zapisz zmiany';
  $('cancelEdit').hidden = false;
  announce('Edytujesz wpis z listy. Zapisz zmiany lub anuluj.');
  $('formTitle').scrollIntoView({ behavior: 'smooth', block: 'center' });
}
$('cancelEdit').addEventListener('click', () => { resetForm(); announce('Anulowano edycję.'); });
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (!me) return announce('Nie masz połączenia z panelem.', true);
  const button = $('submitRecord');
  button.disabled = true;
  try {
    const values = getValues();
    if (editingId !== null) {
      await api('/records/' + editingId, 'PATCH', values);
      resetForm();
      announce('Zmieniono wpis.');
    } else {
      await api('/records', 'POST', values);
      resetForm();
      announce('Zapisano wpis.');
    }
    await loadRecords();
  } catch(error) { announce(error.message, true); }
  finally { button.disabled = false; }
});
async function deleteRecord(record) {
  if (me?.role !== 'owner') return;
  if (!confirm(`Czy usunąć wpis: ${record.full_name}, ${record.registration || 'bez rejestracji'}?`)) return;
  try {
    await api('/records/' + record.id, 'DELETE');
    if (editingId === record.id) resetForm();
    announce('Usunięto wpis.');
    await loadRecords();
  } catch(error) { announce(error.message, true); }
}
let searchTimer;
$('search').addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => loadRecords().catch(showError), 280);
});

function showSms(record) {
  if (!record.consent_sms || !record.phone || !record.inspection_date) return;
  const text = `RBcars: Przypominamy o terminie badania technicznego pojazdu ${record.registration || `${record.make} ${record.model}`}: ${dateDisplay(record.inspection_date)}. Kontakt: 604 128 426.`;
  $('smsContent').value = text;
  $('smsRecipient').textContent = `Numer odbiorcy: ${record.phone}`;
  $('openSms').href = `sms:${record.phone.replace(/[^\d+]/g, '')}?body=${encodeURIComponent(text)}`;
  $('smsDialog').showModal();
}
$('copySms').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('smsContent').value);
    $('copySms').textContent = 'Skopiowano';
    setTimeout(() => { $('copySms').textContent = 'Kopiuj treść'; }, 1400);
  } catch { $('smsContent').focus(); $('smsContent').select(); }
});
for (const id of ['closeSms','dismissSms']) $(id).addEventListener('click', () => $('smsDialog').close());

async function init() {
  try {
    const data = await api('/me');
    me = data.user;
    if (!me || !['owner','employee'].includes(me.role)) throw new Error('Brak roli diagnosty lub właściciela.');
    $('userInfo').textContent = `${me.full_name || me.email} (${me.role === 'owner' ? 'właściciel' : 'diagnosta'})`;
    await loadRecords();
  } catch(error) {
    $('userInfo').textContent = 'Brak połączenia z panelem';
    showError(error);
    $('submitRecord').disabled = true;
  }
}
init();
