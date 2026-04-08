const router = require('express').Router()
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const { query } = require('../db')
const { auth } = require('../middleware/auth')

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
      return res.status(401).json({ error: 'بيانات الدخول غير صحيحة' })

    const valid = await bcrypt.compare(password, rows[0].password_hash)
    if (!valid)
      return res.status(401).json({ error: 'بيانات الدخول غير صحيحة' })

    await query('UPDATE users SET last_login=NOW() WHERE id=$1', [rows[0].id])

    const token = jwt.sign(
      { id: rows[0].id, role: rows[0].role },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    )

    res.json({
      token,
      user: {
        id: rows[0].id, name: rows[0].name,
        phone: rows[0].phone, role: rows[0].role,
        department: rows[0].department
      }
    })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

router.get('/me', auth, (req, res) => res.json({ user: req.user }))

router.post('/change-password', auth, async (req, res) => {
  try {
    const { current_password, new_password } = req.body
    const { rows } = await query('SELECT password_hash FROM users WHERE id=$1', [req.user.id])
    if (!await bcrypt.compare(current_password, rows[0].password_hash))
      return res.status(400).json({ error: 'كلمة المرور الحالية غير صحيحة' })
    if (new_password.length < 8)
      return res.status(400).json({ error: 'كلمة المرور يجب أن تكون 8 أحرف على الأقل' })
    await query('UPDATE users SET password_hash=$1 WHERE id=$2',
      [await bcrypt.hash(new_password, 10), req.user.id])
    res.json({ message: 'تم تغيير كلمة المرور بنجاح' })
  } catch { res.status(500).json({ error: 'خطأ في الخادم' }) }
})

module.exports = router
