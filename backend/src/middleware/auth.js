const jwt = require('jsonwebtoken')
const { query } = require('../db')

const auth = async (req, res, next) => {
  try {
    const header = req.headers.authorization
    if (!header?.startsWith('Bearer '))
      return res.status(401).json({ error: 'غير مصرح — يرجى تسجيل الدخول' })

    const token = header.split(' ')[1]
    const decoded = jwt.verify(token, process.env.JWT_SECRET)

    const { rows } = await query(
      'SELECT id, name, phone, role, department FROM users WHERE id=$1 AND is_active=true',
      [decoded.id]
    )
    if (!rows.length)
      return res.status(401).json({ error: 'المستخدم غير موجود أو غير نشط' })

    req.user = rows[0]
    next()
  } catch {
    return res.status(401).json({ error: 'جلسة منتهية — يرجى تسجيل الدخول مجدداً' })
  }
}

const requireRole = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role))
    return res.status(403).json({ error: 'ليس لديك صلاحية لهذا الإجراء' })
  next()
}

const isPlanningManager = (req) => req.user.role === 'planning_manager'
const isManager = (req) => ['planning_manager', 'execution_manager'].includes(req.user.role)

module.exports = { auth, requireRole, isPlanningManager, isManager }
