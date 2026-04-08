const router = require('express').Router()
const bcrypt = require('bcryptjs')
const { query } = require('../db')
const { auth, requireRole } = require('../middleware/auth')

router.get('/', auth, requireRole('planning_manager','execution_manager'), async (req, res) => {
  try {
    const { rows } = await query(`
      SELECT u.id, u.name, u.phone, u.role, u.department, u.is_active, u.last_login,
        COUNT(t.id) AS total_tasks,
        COUNT(t.id) FILTER (WHERE t.status='done') AS done_tasks,
        COUNT(t.id) FILTER (WHERE t.status='delayed') AS delayed_tasks,
        ROUND(COUNT(t.id) FILTER (WHERE t.status='done')::numeric/NULLIF(COUNT(t.id),0)*100,1) AS completion_rate
      FROM users u
      LEFT JOIN tasks t ON t.owner_id = u.id
      GROUP BY u.id
      ORDER BY u.role, u.name
    `)
    res.json({ users: rows })
  } catch (err) {
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

router.post('/', auth, requireRole('planning_manager'), async (req, res) => {
  try {
    const { name, phone, password, role, department } = req.body
    if (!name || !phone || !password)
      return res.status(400).json({ error: 'الاسم والهاتف وكلمة المرور مطلوبة' })
    if (password.length < 8)
      return res.status(400).json({ error: 'كلمة المرور 8 أحرف على الأقل' })

    const hash = await bcrypt.hash(password, 10)
    const { rows } = await query(`
      INSERT INTO users (name, phone, password_hash, role, department)
      VALUES ($1,$2,$3,$4,$5)
      RETURNING id, name, phone, role, department
    `, [name, phone, hash, role||'employee', department||null])

    res.status(201).json({ user: rows[0] })
  } catch (err) {
    if (err.code === '23505')
      return res.status(400).json({ error: 'رقم الهاتف مستخدم بالفعل' })
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

router.put('/:id', auth, requireRole('planning_manager'), async (req, res) => {
  try {
    const { name, phone, role, department, is_active } = req.body
    const { rows } = await query(`
      UPDATE users SET
        name=COALESCE($1,name), phone=COALESCE($2,phone),
        role=COALESCE($3,role), department=COALESCE($4,department),
        is_active=COALESCE($5,is_active), updated_at=NOW()
      WHERE id=$6 RETURNING id, name, phone, role, department, is_active
    `, [name, phone, role, department, is_active, req.params.id])
    if (!rows.length) return res.status(404).json({ error: 'المستخدم غير موجود' })
    res.json({ user: rows[0] })
  } catch (err) {
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

router.post('/:id/reset-password', auth, requireRole('planning_manager'), async (req, res) => {
  try {
    const { new_password } = req.body
    if (!new_password || new_password.length < 8)
      return res.status(400).json({ error: 'كلمة المرور 8 أحرف على الأقل' })
    await query('UPDATE users SET password_hash=$1 WHERE id=$2',
      [await bcrypt.hash(new_password, 10), req.params.id])
    res.json({ message: 'تم إعادة تعيين كلمة المرور' })
  } catch (err) {
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

module.exports = router
