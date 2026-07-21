import { verifyBearerToken } from './auth.middleware.js';
import { User } from '../models/User.js';

export async function requireAdmin(req, res, next) {
  const userId = verifyBearerToken(req);
  if (!userId) return res.status(401).json({ message: 'No token provided.' });

  const user = await User.findById(userId).select('role');
  if (!user || user.role !== 'admin') {
    return res.status(403).json({ message: 'Admin access required.' });
  }
  req.userId = userId;
  next();
}
