import { json, writeAllowed, parseJson, validateRecord, recordFields } from '../../../../lib/api.js';
const select = `SELECT sr.id, sr.created_by, sr.full_name, sr.phone, sr.email, sr.address, sr.make, sr.model,
 sr.registration, sr.vin, sr.inspection_date, sr.consent_sms, sr.notes, sr.created_at, sr.updated_at,
 COALESCE(s.full_name,s.email,'') AS diagnostician
 FROM service_records sr LEFT JOIN staff s ON s.id=sr.created_by`;
export async function onRequestGet({ env, request }) {
  const query = (new URL(request.url).searchParams.get('q') || '').trim().slice(0, 80);
  const pattern = '%' + query.replace(/[\\%_]/g, '\\$&') + '%';
  const condition = String.raw`sr.deleted_at IS NULL AND (sr.full_name LIKE ? ESCAPE '\' OR
    sr.phone LIKE ? ESCAPE '\' OR sr.registration LIKE ? ESCAPE '\' OR
    sr.make LIKE ? ESCAPE '\' OR sr.model LIKE ? ESCAPE '\' OR sr.vin LIKE ? ESCAPE '\')`;
  const [result, totals] = await Promise.all([
    env.DB.prepare(`${select} WHERE ${condition} ORDER BY sr.updated_at DESC, sr.id DESC LIMIT 150`)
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
