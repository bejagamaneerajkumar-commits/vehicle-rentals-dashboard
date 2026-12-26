const jwt = require('jsonwebtoken');

// Verify JWT token from Authorization: Bearer <token> header
module.exports = (req, res, next) => {
  const header = req.get('Authorization') || '';
  if (!header.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Please log in' });
  }

  const token = header.slice(7).trim();
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    next();
  } catch {
    res.status(401).json({ message: 'Please log in' });
  }
};
