export const json = (obj, status = 200) => Response.json(obj, {
  status,
  headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }
});
export const isOwner = ({ data }) => data.staff?.role === 'owner';
export function writeAllowed(request) {
  const origin = request.headers.get('Origin');
  const ownOrigin = new URL(request.url).origin;
  const contentType = request.headers.get('Content-Type') || '';
  return origin === ownOrigin && /^application\/json(?:\s*;|$)/i.test(contentType);
}
export async function parseJson(request) {
  try { return await request.json(); } catch { return null; }
}
function str(value, maxLength) {
  return typeof value === 'string' && value.length <= maxLength ? value.trim() : null;
}
export function validateRecord(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const fields = {
    full_name: str(body.full_name, 140), phone: str(body.phone, 60),
    email: str(body.email ?? '', 160), address: str(body.address ?? '', 240),
    make: str(body.make ?? '', 80), model: str(body.model ?? '', 80),
    registration: str(body.registration ?? '', 25), vin: str(body.vin ?? '', 35),
    inspection_date: str(body.inspection_date ?? '', 10), notes: str(body.notes ?? '', 3000)
  };
  if (Object.values(fields).some(value => value === null) || !fields.full_name || !fields.phone) return null;
  if (fields.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email)) return null;
  if (fields.inspection_date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fields.inspection_date)) return null;
    const date = new Date(`${fields.inspection_date}T00:00:00Z`);
    if (Number.isNaN(date.valueOf()) || date.toISOString().slice(0,10) !== fields.inspection_date) return null;
  }
  fields.registration = fields.registration.toUpperCase();
  fields.vin = fields.vin.toUpperCase();
  fields.consent_sms = body.consent_sms === true ? 1 : 0;
  return fields;
}
export const recordFields = ['full_name','phone','email','address','make','model','registration','vin','inspection_date','consent_sms','notes'];
export function positiveId(value) {
  const result = Number(value);
  return /^\d+$/.test(String(value)) && Number.isSafeInteger(result) && result > 0 ? result : null;
}
export function validEmployee(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const name = str(body.full_name, 120);
  const email = str(body.email, 160)?.toLowerCase();
  if (!name || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return { full_name: name, email };
}
