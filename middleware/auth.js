const crypto = require('crypto');
const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'change_me_in_env_jwt';
const DOWNLOAD_SECRET = process.env.DOWNLOAD_TOKEN_SECRET || 'change_me_in_env_download';

function signAdminToken(email) {
  return jwt.sign({ role: 'admin', email }, JWT_SECRET, { expiresIn: '12h' });
}

function signUserToken(user) {
  return jwt.sign({ role: 'user', id: user.id, name: user.name, email: user.email }, JWT_SECRET, { expiresIn: '30d' });
}

function readOptionalUser(req) {
  const token = req.cookies?.cx_user_token;
  if (!token) return null;
  try {
    const d = jwt.verify(token, JWT_SECRET);
    return d.role === 'user' ? { id: d.id, name: d.name, email: d.email, initial: String(d.name || 'U')[0].toUpperCase() } : null;
  } catch (_e) {
    return null;
  }
}

function requireAdmin(req, res, next) {
  const token = req.cookies?.cx_admin_token || (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ error: 'Unauthorized: admin login required' });
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    if (decoded.role !== 'admin') return res.status(403).json({ error: 'Forbidden' });
    req.admin = decoded;
    return next();
  } catch (_e) {
    return res.status(401).json({ error: 'Invalid or expired admin session' });
  }
}

function createDownloadToken(orderId, productId) {
  return crypto.createHmac('sha256', DOWNLOAD_SECRET).update(`${orderId}:${productId}`).digest('hex');
}

function verifyDownloadToken(orderId, productId, token) {
  if (!token) return false;
  const expected = createDownloadToken(orderId, productId);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(String(token), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

module.exports = { signAdminToken, signUserToken, readOptionalUser, requireAdmin, createDownloadToken, verifyDownloadToken };
