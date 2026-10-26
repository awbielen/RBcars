import { json, writeAllowed, parseJson, validEmployee, isOwner } from '../../../../lib/api.js';
export async function onRequestGet(context) {
  if (!isOwner(context)) return json({ error: 'Brak uprawnień właściciela.' }, 403);
  const staff = await context.env.DB.prepare('SELECT id,full_name,email,role,active,created_at FROM staff ORDER BY role DESC,active DESC,id').all();
  return json({ staff: staff.results || [] });
}
export async function onRequestPost(context) {
  const { request, env, data } = context;
  if (!isOwner(context)) return json({ error: 'Brak uprawnień właściciela.' }, 403);
  if (!writeAllowed(request)) return json({ error: 'Niedozwolone żądanie.' }, 403);
  const employee = validEmployee(await parseJson(request));
  if (!employee) return json({ error: 'Podaj imię, nazwisko i poprawny e-mail.' }, 400);
  try {
    const result = await env.DB.prepare("INSERT INTO staff(full_name,email,role,active) VALUES (?,?,'employee',1)")
      .bind(employee.full_name,employee.email).run();
    await env.DB.prepare('INSERT INTO audit_events(staff_id,action,record_id) VALUES (?,?,?)')
      .bind(data.staff.id,'employee_add',result.meta.last_row_id).run();
    return json({ success: true, id: result.meta.last_row_id }, 201);
  } catch(error) {
    if (error.message?.includes('UNIQUE')) return json({ error: 'Ten e-mail już jest na liście pracowników.' }, 409);
    throw error;
  }
}
