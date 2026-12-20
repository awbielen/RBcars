import { json, writeAllowed, parseJson, validateRecord, recordFields, positiveId, isOwner } from '../../../../lib/api.js';
export async function onRequestPatch(context) {
  const { env, request, params, data } = context;
  if (!writeAllowed(request)) return json({ error: 'Niedozwolone żądanie.' }, 403);
  const id = positiveId(params.id);
  if (!id) return json({ error: 'Nieprawidłowe ID.' }, 400);
  const values = validateRecord(await parseJson(request));
  if (!values) return json({ error: 'Nieprawidłowe dane klienta lub pojazdu.' }, 400);
  const setters = recordFields.map(key => `${key}=?`).join(',');
  // Tylko konto ustalone przez requireStaff. Rola i autor z D1 w chwili zapisu.
  const staffId = positiveId(data?.staff?.id);
  if (!staffId) return json({ error: 'Brak aktywnego konta.' }, 403);
  const result = await env.DB.prepare(`
    UPDATE service_records SET ${setters}, updated_by=?, updated_at=CURRENT_TIMESTAMP
    WHERE id=? AND deleted_at IS NULL
      AND EXISTS (
        SELECT 1 FROM staff AS actor
        WHERE actor.id=? AND actor.active=1
          AND (actor.role='owner'
            OR (actor.role='employee' AND service_records.created_by=actor.id))
      )`)
    .bind(...recordFields.map(key => values[key]), staffId, id, staffId).run();
  if (!result.meta.changes) {
    // Po odmowie rozróżnij brak wpisu od braku uprawnień.
    const exists = await env.DB.prepare(
      'SELECT 1 FROM service_records WHERE id=? AND deleted_at IS NULL'
    ).bind(id).first();
    if (!exists) return json({ error: 'Nie znaleziono rekordu.' }, 404);
    return json({ error: 'Możesz edytować tylko własne wpisy.' }, 403);
  }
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
