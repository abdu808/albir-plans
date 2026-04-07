const router = require('express').Router()
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const { query } = require('../db')
const { auth } = require('../middleware/auth')

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { phone, password } = req.body
    if (!phone || !password)
      return res.status(400).json({ error: 'رقم الهاتف وكلمة المرور مطلوبان' })

    const { rows } = await query(
      'SELECT * FROM users WHERE phone=$1 AND is_active=true',
      [phone.trim()]
    )
    if (!rows.length)
      return res.status(401).json({ error: 'رقم الهاتف أو كلمة المرور غير صحيحة' })

    const user = rows[0]
    const valid = await bcrypt.compare(password, user.password_hash)
    if (!valid)
      return res.status(401).json({ error: 'رقم الهاتف أو كلمة المرور غير صحيحة' })

    await query('UPDATE users SET last_login=NOW() WHERE id=$1', [user.id])

    const token = jwt.sign(
      { id: user.id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    )

    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        phone: user.phone,
        role: user.role,
        department: user.department,
      }
    })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

// GET /api/auth/me
router.get('/me', auth, async (req, res) => {
  res.json({ user: req.user })
})

// POST /api/auth/change-password
router.post('/change-password', auth, async (req, res) => {
  try {
    const { current_password, new_password } = req.body
    const { rows } = await query('SELECT password_hash FROM users WHERE id=$1', [req.user.id])
    const valid = await bcrypt.compare(current_password, rows[0].password_hash)
    if (!valid) return res.status(400).json({ error: 'كلمة المرور الحالية غير صحيحة' })
    if (new_password.length < 8)
      return res.status(400).json({ error: 'كلمة المرور الجديدة يجب أن تكون 8 أحرف على الأقل' })
    const hash = await bcrypt.hash(new_password, 10)
    await query('UPDATE users SET password_hash=$1, updated_at=NOW() WHERE id=$2', [hash, req.user.id])
    res.json({ message: 'تم تغيير كلمة المرور بنجاح' })
  } catch (err) {
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

module.exports = router
