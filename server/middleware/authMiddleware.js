import jwt from 'jsonwebtoken';
import User from '../models/User.js';  // import User model if fetching full user

const protect = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'No token provided' });
    }

    const token = authHeader.split(' ')[1];

    // Verify token and decode payload
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Option 1: Attach user info from token directly
    req.user = {
      id: decoded.id,
      role: decoded.role,
    };

    // Option 2: If you want full user from DB, uncomment:
    // const user = await User.findById(decoded.id).select('-password');
    // if (!user) return res.status(401).json({ message: 'User not found' });
    // req.user = user;

    next();
  } catch (err) {
    console.error('Authentication middleware error:', err);
    return res.status(403).json({ message: 'Invalid or expired token' });
  }
};

export default protect;
