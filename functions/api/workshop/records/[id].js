import { json, writeAllowed, parseJson, validateRecord, recordFields, positiveId, isOwner } from '../../../../lib/api.js';
export async function onRequestPatch(context) {
  const { env, request, params, data } = context;
  if (!writeAllowed(request)) return json({ error: 'Niedozwolone żądanie.' }, 403);
  const id = positiveId(params.id);
  if (!id) return json({ error: 'Nieprawidłowe ID.' }, 400);
  const values = validateRecord(await parseJson(request));
  if (!values) return json({ error: 'Nieprawidłowe dane klienta lub pojazdu.' }, 400);
  const setters = recordFields.map(key => `${key}=?`).join(',');
  const result = await env.DB.prepare(`UPDATE service_records SET ${setters},updated_by=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND deleted_at IS NULL`)
    .bind(...recordFields.map(key => values[key]),data.staff.id,id).run();
  if (!result.meta.changes) return json({ error: 'Nie znaleziono rekordu.' }, 404);
  await env.DB.prepare('INSERT INTO audit_events(staff_id,action,record_id) VALUES (?,?,?)')
    .bind(data.staff.id,'update',id).run();
  return json({ success: true });
}
export async function onRequestDelete(context) {
  const { env, request, params, data } = context;
  if (!writeAllowed(request)) return json({ error: 'Niedozwolone żądanie.' }, 403);
  if (!isOwner(context)) return json({ error: 'Tylko właściciel może usuwać rekordy.' }, 403);
  const id = positiveId(params.id);
  if (!id) return json({ error: 'Nieprawidłowe ID.' }, 400);
  const result = await env.DB.prepare('UPDATE service_records SET deleted_at=CURRENT_TIMESTAMP,updated_by=? WHERE id=? AND deleted_at IS NULL')
    .bind(data.staff.id,id).run();
  if (!result.meta.changes) return json({ error: 'Nie znaleziono rekordu.' }, 404);
  await env.DB.prepare('INSERT INTO audit_events(staff_id,action,record_id) VALUES (?,?,?)')
    .bind(data.staff.id,'delete',id).run();
  return json({ success: true });
}
