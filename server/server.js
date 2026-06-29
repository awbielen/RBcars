import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import nodemailer from 'nodemailer';
import twilio from 'twilio';
import dotenv from 'dotenv';
import { db, initDb } from './db.js';

dotenv.config();
await initDb();

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret_change_me';

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

function signToken(user) {
  return jwt.sign({ id: user.id, email: user.email, role: user.role }, JWT_SECRET, { expiresIn: '8h' });
}

function auth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Brak logowania.' });
  try { req.user = jwt.verify(token, JWT_SECRET); next(); }
  catch { return res.status(401).json({ error: 'Sesja wygasła. Zaloguj się ponownie.' }); }
}

function adminOnly(req, res, next) {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Brak uprawnień admina.' });
  next();
}

function mailer() {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: false,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined
  });
}

app.post('/api/register', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password || password.length < 8) return res.status(400).json({ error: 'Podaj email i hasło min. 8 znaków.' });
  try {
    const hash = await bcrypt.hash(password, 12);
    const result = await db.run('INSERT INTO users (email, password_hash, role) VALUES (?, ?, ?)', email.toLowerCase(), hash, 'diagnosta');
    const user = await db.get('SELECT id, email, role FROM users WHERE id = ?', result.lastID);
    res.json({ token: signToken(user), user });
  } catch {
    res.status(409).json({ error: 'Konto z tym adresem email już istnieje.' });
  }
});

app.post('/api/login', async (req, res) => {
  const { email, password } = req.body;
  const user = await db.get('SELECT * FROM users WHERE email = ?', String(email || '').toLowerCase());
  if (!user || !(await bcrypt.compare(password || '', user.password_hash))) return res.status(401).json({ error: 'Nieprawidłowy email lub hasło.' });
  res.json({ token: signToken(user), user: { id: user.id, email: user.email, role: user.role } });
});

app.post('/api/forgot-password', async (req, res) => {
  const user = await db.get('SELECT id, email FROM users WHERE email = ?', String(req.body.email || '').toLowerCase());
  if (user) {
    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const expires = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    await db.run('INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?, ?, ?)', user.id, tokenHash, expires);
    const link = `${process.env.APP_URL || 'http://localhost:3000'}/reset.html?token=${token}`;
    if (process.env.SMTP_USER) {
      await mailer().sendMail({ from: process.env.SMTP_FROM, to: user.email, subject: 'Reset hasła', text: `Kliknij link, aby ustawić nowe hasło: ${link}` });
    } else {
      console.log('Link resetu hasła:', link);
    }
  }
  res.json({ ok: true, message: 'Jeżeli konto istnieje, wysłaliśmy link resetowania hasła.' });
});

app.post('/api/reset-password', async (req, res) => {
  const { token, password } = req.body;
  if (!token || !password || password.length < 8) return res.status(400).json({ error: 'Nieprawidłowe dane.' });
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const reset = await db.get('SELECT * FROM password_resets WHERE token_hash = ? AND used_at IS NULL', tokenHash);
  if (!reset || new Date(reset.expires_at) < new Date()) return res.status(400).json({ error: 'Link jest nieprawidłowy albo wygasł.' });
  const hash = await bcrypt.hash(password, 12);
  await db.run('UPDATE users SET password_hash = ? WHERE id = ?', hash, reset.user_id);
  await db.run('UPDATE password_resets SET used_at = CURRENT_TIMESTAMP WHERE id = ?', reset.id);
  res.json({ ok: true });
});

app.get('/api/me', auth, (req, res) => res.json({ user: req.user }));

app.get('/api/records', auth, async (req, res) => {
  const where = req.user.role === 'admin' ? '' : 'WHERE c.owner_user_id = ?';
  const params = req.user.role === 'admin' ? [] : [req.user.id];
  const rows = await db.all(`SELECT c.id customer_id, c.first_name, c.last_name, c.phone, c.email, c.consent_sms, cars.id car_id, cars.make, cars.model, cars.registration, cars.vin, cars.inspection_date, cars.notes, u.email owner_email FROM cars JOIN customers c ON c.id = cars.customer_id JOIN users u ON u.id = c.owner_user_id ${where} ORDER BY cars.inspection_date ASC`, params);
  res.json(rows);
});

app.post('/api/records', auth, async (req, res) => {
  const r = req.body;
  if (!r.first_name || !r.last_name || !r.phone || !r.make || !r.model || !r.registration || !r.inspection_date) return res.status(400).json({ error: 'Uzupełnij wymagane pola.' });
  const customer = await db.run('INSERT INTO customers (owner_user_id, first_name, last_name, phone, email, consent_sms) VALUES (?, ?, ?, ?, ?, ?)', req.user.id, r.first_name, r.last_name, r.phone, r.email || null, r.consent_sms ? 1 : 0);
  const car = await db.run('INSERT INTO cars (customer_id, make, model, registration, vin, inspection_date, notes) VALUES (?, ?, ?, ?, ?, ?, ?)', customer.lastID, r.make, r.model, r.registration.toUpperCase(), r.vin || null, r.inspection_date, r.notes || null);
  res.json({ ok: true, car_id: car.lastID });
});

app.put('/api/records/:carId', auth, async (req, res) => {
  const record = await db.get('SELECT cars.*, customers.owner_user_id FROM cars JOIN customers ON customers.id = cars.customer_id WHERE cars.id = ?', req.params.carId);
  if (!record) return res.status(404).json({ error: 'Nie znaleziono wpisu.' });
  if (req.user.role !== 'admin' && record.owner_user_id !== req.user.id) return res.status(403).json({ error: 'Brak uprawnień.' });
  const r = req.body;
  await db.run('UPDATE customers SET first_name=?, last_name=?, phone=?, email=?, consent_sms=? WHERE id=?', r.first_name, r.last_name, r.phone, r.email || null, r.consent_sms ? 1 : 0, record.customer_id);
  await db.run('UPDATE cars SET make=?, model=?, registration=?, vin=?, inspection_date=?, notes=? WHERE id=?', r.make, r.model, r.registration.toUpperCase(), r.vin || null, r.inspection_date, r.notes || null, req.params.carId);
  res.json({ ok: true });
});

app.delete('/api/records/:carId', auth, adminOnly, async (req, res) => {
  await db.run('DELETE FROM cars WHERE id=?', req.params.carId);
  res.json({ ok: true });
});

app.post('/api/records/:carId/send-sms', auth, async (req, res) => {
  const row = await db.get('SELECT cars.*, customers.* FROM cars JOIN customers ON customers.id = cars.customer_id WHERE cars.id = ?', req.params.carId);
  if (!row) return res.status(404).json({ error: 'Nie znaleziono wpisu.' });
  if (req.user.role !== 'admin' && row.owner_user_id !== req.user.id) return res.status(403).json({ error: 'Brak uprawnień.' });
  if (!row.consent_sms) return res.status(400).json({ error: 'Klient nie ma zgody SMS.' });
  const message = `Przypomnienie: badanie techniczne auta ${row.make} ${row.model} ${row.registration} wypada ${row.inspection_date}. Mechanika Pojazdowa Roman Bieleń`;
  let status = 'demo';
  if (process.env.TWILIO_ACCOUNT_SID) {
    const client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
    const sent = await client.messages.create({ body: message, from: process.env.TWILIO_FROM, to: row.phone });
    status = sent.status;
  } else console.log('SMS demo:', row.phone, message);
  await db.run('INSERT INTO sms_logs (car_id, phone, message, status) VALUES (?, ?, ?, ?)', row.id, row.phone, message, status);
  res.json({ ok: true, status, message });
});

app.get('/api/admin/users', auth, adminOnly, async (req, res) => {
  res.json(await db.all('SELECT id, email, role, created_at FROM users ORDER BY created_at DESC'));
});

app.listen(PORT, () => console.log(`Panel działa: http://localhost:${PORT}`));
