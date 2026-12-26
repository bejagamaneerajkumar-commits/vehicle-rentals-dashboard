const { validationResult } = require('express-validator');

module.exports = (req, res, next) => {
  const result = validationResult(req);
  if (!result.isEmpty()) {
    const errors = result.array({ onlyFirstError: true }).map((err) => ({
      field: err.path || err.param,
      message: err.msg
    }));
    return res.status(400).json({
      message: errors[0].message,
      errors
    });
  }
  next();
};
