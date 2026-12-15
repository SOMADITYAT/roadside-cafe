const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { createClient } = require('@supabase/supabase-js');

const url = (process.env.SUPABASE_URL || '').trim();
const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const secret = process.env.AUTH_TOKEN_SECRET || '';
if (!url || !key) console.warn('[auth] Supabase service role credentials are required for staff accounts.');
if (secret.length < 32) console.warn('[auth] Set AUTH_TOKEN_SECRET to a random value of at least 32 characters.');

const db = url && key ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
const ROLES = ['cook', 'admin', 'super_admin'];
const COOKIE = 'kettli_staff_session';
const MAX_AGE = 8 * 60 * 60;

function sign(payload) {
  if (secret.length < 32) throw new Error('AUTH_TOKEN_SECRET is not configured securely.');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  return body + '.' + sig;
}
function verify(token) {
  if (!token || secret.length < 32) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const expected = crypto.createHmac('sha256', secret).update(body).digest();
  let actual;
  try { actual = Buffer.from(sig, 'base64url'); } catch { return null; }
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return null;
  try {
    const data = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!data.exp || data.exp < Math.floor(Date.now() / 1000)) return null;
    return data;
  } catch { return null; }
}
function cookieOptions(req) {
  return { httpOnly: true, secure: process.env.NODE_ENV === 'production' || req.secure || req.headers['x-forwarded-proto'] === 'https', sameSite: 'strict', path: '/', maxAge: MAX_AGE * 1000 };
}
function readCookie(req) {
  const raw = req.headers.cookie || '';
  const item = raw.split(';').map(v => v.trim()).find(v => v.startsWith(COOKIE + '='));
  return item ? decodeURIComponent(item.slice(COOKIE.length + 1)) : '';
}
async function login(req, res) {
  if (!db) return res.status(503).json({ error: 'Staff authentication is not configured. Add Supabase environment variables.' });
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const requestedRole = String(req.body?.role || '');
  if (!email || !password || !ROLES.includes(requestedRole)) return res.status(400).json({ error: 'Email, password and valid role are required.' });
  const { data: user, error } = await db.from('staff_users').select('id,email,full_name,role,password_hash,active').eq('email', email).maybeSingle();
  if (error) return res.status(500).json({ error: 'Unable to verify staff account.' });
  if (!user || !user.active || user.role !== requestedRole || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ error: 'Invalid credentials for this login.' });
  }
  const now = Math.floor(Date.now() / 1000);
  const token = sign({ sub: user.id, email: user.email, name: user.full_name, role: user.role, iat: now, exp: now + MAX_AGE });
  res.cookie(COOKIE, token, cookieOptions(req));
  return res.json({ user: { id: user.id, email: user.email, name: user.full_name, role: user.role } });
}
function requireAuth(req, res, next) {
  const session = verify(readCookie(req));
  if (!session) return res.status(401).json({ error: 'Please sign in to continue.' });
  req.staff = session;
  next();
}
function allowRoles(...roles) {
  return (req, res, next) => {
    if (!req.staff || !roles.includes(req.staff.role)) return res.status(403).json({ error: 'You do not have permission to perform this action.' });
    next();
  };
}
function requirePage(role, loginPath) {
  return (req, res, next) => {
    const session = verify(readCookie(req));
    if (!session) return res.redirect(loginPath);
    if (session.role !== role && session.role !== 'super_admin') {
      return res.redirect(session.role === 'cook' ? '/cook/login' : session.role === 'admin' ? '/admin/login' : '/super-admin/login');
    }
    req.staff = session;
    next();
  };
}
function logout(req, res) {
  res.clearCookie(COOKIE, { httpOnly: true, secure: process.env.NODE_ENV === 'production' || req.secure || req.headers['x-forwarded-proto'] === 'https', sameSite: 'strict', path: '/' });
  res.json({ ok: true });
}
async function createStaff(req, res) {
  if (!db) return res.status(503).json({ error: 'Staff authentication is not configured.' });
  const email = String(req.body?.email || '').trim().toLowerCase();
  const fullName = String(req.body?.fullName || '').trim().slice(0, 100);
  const password = String(req.body?.password || '');
  const role = String(req.body?.role || '');
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !fullName || password.length < 12 || !ROLES.includes(role)) {
    return res.status(400).json({ error: 'Provide a valid email, name, role and a password of at least 12 characters.' });
  }
  const password_hash = await bcrypt.hash(password, 12);
  const { data, error } = await db.from('staff_users').insert({ email, full_name: fullName, role, password_hash, active: true }).select('id,email,full_name,role,active').single();
  if (error) return res.status(error.code === '23505' ? 409 : 500).json({ error: error.code === '23505' ? 'An account with this email already exists.' : 'Could not create staff account.' });
  res.status(201).json({ user: data });
}
module.exports = { login, requireAuth, allowRoles, requirePage, logout, createStaff };
