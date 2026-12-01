const jwt = require('jsonwebtoken');

// Verifies the JWT locally (same JWT_SECRET in every service), no call to Auth needed.
function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'missing token' });
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET); // { id, username }
    next();
  } catch {
    res.status(401).json({ error: 'invalid token' });
  }
}

// Express 4 does not catch async errors, so wrap every async handler.
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  if (err.code === 11000) return res.status(409).json({ error: 'already exists' });
  if (err.name === 'CastError' || err.name === 'ValidationError') {
    return res.status(400).json({ error: err.message });
  }
  console.error(err);
  res.status(500).json({ error: 'internal error' });
}

module.exports = { requireAuth, wrap, errorHandler };
