import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET;

// Pulls a userId out of a request, checking (in order): Authorization header,
// then ?token= query param. Returns null instead of throwing — callers decide
// what "no user" means for their route.
export function verifyBearerToken(req) {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.split(' ')[1] : req.query.token;
  if (!token) return null;
  try {
    return jwt.verify(token, JWT_SECRET).sub;
  } catch {
    return null;
  }
}

export function requireAuth(req, res, next) {
  const userId = verifyBearerToken(req);
  if (!userId) return res.status(401).json({ message: 'No token provided.' });
  req.userId = userId;
  next();
}
