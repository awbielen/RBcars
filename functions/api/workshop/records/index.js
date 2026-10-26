import { json, writeAllowed, parseJson, validateRecord, recordFields } from '../../../../lib/api.js';
const select = `SELECT id, full_name, phone, email, address, make, model, registration, vin,
 inspection_date, consent_sms, notes, created_at, updated_at FROM service_records`;
export async function onRequestGet({ env, request }) {
  const query = (new URL(request.url).searchParams.get('q') || '').trim().slice(0, 80);
  const pattern = '%' + query.replace(/[\\%_]/g, '\\$&') + '%';
  const condition = String.raw`deleted_at IS NULL AND (full_name LIKE ? ESCAPE '\' OR
    phone LIKE ? ESCAPE '\' OR registration LIKE ? ESCAPE '\' OR
    make LIKE ? ESCAPE '\' OR model LIKE ? ESCAPE '\' OR vin LIKE ? ESCAPE '\')`;
  const [result, totals] = await Promise.all([
    env.DB.prepare(`${select} WHERE ${condition} ORDER BY updated_at DESC, id DESC LIMIT 150`)
      .bind(...Array(6).fill(pattern)).all(),
    env.DB.prepare(`SELECT COUNT(*) total,
      SUM(CASE WHEN inspection_date <> '' AND date(inspection_date) < date('now') THEN 1 ELSE 0 END) overdue,
      SUM(CASE WHEN inspection_date <> '' AND date(inspection_date) BETWEEN date('now') AND date('now','+30 days') THEN 1 ELSE 0 END) due_soon
      FROM service_records WHERE deleted_at IS NULL`).first()
  ]);
  return json({ records: result.results || [],
    stats: { total: totals.total || 0, overdue: totals.overdue || 0, dueSoon: totals.due_soon || 0 },
    limit: 150 });
}
export async function onRequestPost({ env, request, data }) {
  if (!writeAllowed(request)) return json({ error: 'Niedozwolone żądanie.' }, 403);
  const values = validateRecord(await parseJson(request));
  if (!values) return json({ error: 'Sprawdź dane klienta i pojazdu (imię/nazwisko i telefon są wymagane).' }, 400);
  const placeholders = recordFields.map(() => '?').join(',');
  const statement = `INSERT INTO service_records (${recordFields.join(',')},created_by,updated_by) VALUES (${placeholders},?,?)`;
  const result = await env.DB.prepare(statement).bind(...recordFields.map(k => values[k]),data.staff.id,data.staff.id).run();
  await env.DB.prepare('INSERT INTO audit_events(staff_id,action,record_id) VALUES (?,?,?)')
    .bind(data.staff.id,'create',result.meta.last_row_id).run();
  return json({ success: true, id: result.meta.last_row_id }, 201);
}
