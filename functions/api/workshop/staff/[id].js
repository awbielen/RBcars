import { json, writeAllowed, parseJson, positiveId, isOwner } from '../../../../lib/api.js';
export async function onRequestPatch(context) {
  const { env, request, params, data } = context;
  if (!isOwner(context)) return json({ error: 'Brak uprawnień właściciela.' }, 403);
  if (!writeAllowed(request)) return json({ error: 'Niedozwolone żądanie.' }, 403);
  const id = positiveId(params.id);
  if (!id) return json({ error: 'Nieprawidłowe ID.' }, 400);
  const input = await parseJson(request);
  if (!input || typeof input.active !== 'boolean') return json({ error: 'Podaj active=true albo active=false.' }, 400);
  if (id === data.staff.id) return json({ error: 'Nie możesz samodzielnie zablokować własnego konta.' }, 400);
  const result = await env.DB.prepare("UPDATE staff SET active=? WHERE id=? AND role='employee'")
    .bind(input.active ? 1 : 0, id).run();
  if (!result.meta.changes) return json({ error: 'Nie znaleziono pracownika (kont właściciela nie można wyłączyć).' }, 404);
  await env.DB.prepare('INSERT INTO audit_events(staff_id,action,record_id) VALUES (?,?,?)')
    .bind(data.staff.id,input.active ? 'employee_enable' : 'employee_disable',id).run();
  return json({ success:true });
}
