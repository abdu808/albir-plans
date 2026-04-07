const router = require('express').Router()
const { query } = require('../db')
const { auth, requireRole } = require('../middleware/auth')

// GET /api/activities — قائمة الأنشطة (مفلترة حسب الدور)
router.get('/', auth, async (req, res) => {
  try {
    const { status, owner_id, initiative_id, quarter, due_before } = req.query

    let where = ['1=1']
    let params = []
    let i = 1

    // الموظف يرى مهامه فقط
    if (req.user.role === 'employee') {
      where.push(`a.owner_id = $${i++}`)
      params.push(req.user.id)
    } else if (owner_id) {
      where.push(`a.owner_id = $${i++}`)
      params.push(owner_id)
    }

    if (status) { where.push(`a.status = $${i++}`); params.push(status) }
    if (initiative_id) { where.push(`a.initiative_id = $${i++}`); params.push(initiative_id) }
    if (quarter) { where.push(`a.quarter = $${i++}`); params.push(quarter) }
    if (due_before) { where.push(`a.due_date <= $${i++}`); params.push(due_before) }

    const { rows } = await query(`
      SELECT
        a.*,
        u.name AS owner_name,
        u.department AS owner_department,
        ini.name AS initiative_name,
        ax.name AS axis_name,
        ax.color AS axis_color,
        (SELECT COUNT(*) FROM activity_logs al WHERE al.activity_id = a.id) AS log_count,
        (SELECT note FROM activity_logs al WHERE al.activity_id = a.id
         ORDER BY al.created_at DESC LIMIT 1) AS last_note
      FROM activities a
      LEFT JOIN users u ON a.owner_id = u.id
      LEFT JOIN initiatives ini ON a.initiative_id = ini.id
      LEFT JOIN axes ax ON ini.axis_id = ax.id
      WHERE ${where.join(' AND ')}
      ORDER BY
        CASE a.status
          WHEN 'delayed' THEN 1
          WHEN 'in_progress' THEN 2
          WHEN 'pending' THEN 3
          WHEN 'done' THEN 4
          WHEN 'cancelled' THEN 5
        END,
        a.due_date ASC NULLS LAST,
        a.sort_order ASC
    `, params)

    res.json({ activities: rows, total: rows.length })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

// GET /api/activities/my — مهام الموظف الحالي
router.get('/my', auth, async (req, res) => {
  try {
    const { rows } = await query(`
      SELECT
        a.*,
        ini.name AS initiative_name,
        ax.name AS axis_name,
        ax.color AS axis_color
      FROM activities a
      LEFT JOIN initiatives ini ON a.initiative_id = ini.id
      LEFT JOIN axes ax ON ini.axis_id = ax.id
      WHERE a.owner_id = $1
      ORDER BY
        CASE a.status WHEN 'delayed' THEN 1 WHEN 'in_progress' THEN 2
        WHEN 'pending' THEN 3 ELSE 4 END,
        a.due_date ASC NULLS LAST
    `, [req.user.id])

    // تصنيف
    const today = new Date()
    const overdue = rows.filter(r => r.due_date && new Date(r.due_date) < today && r.status !== 'done')
    const today_tasks = rows.filter(r => {
      if (!r.due_date) return false
      const d = new Date(r.due_date)
      return d.toDateString() === today.toDateString()
    })
    const upcoming = rows.filter(r => {
      if (!r.due_date) return false
      const d = new Date(r.due_date)
      const diff = (d - today) / (1000 * 60 * 60 * 24)
      return diff > 0 && diff <= 7 && r.status !== 'done'
    })

    res.json({ all: rows, overdue, today_tasks, upcoming, total: rows.length })
  } catch (err) {
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

// GET /api/activities/:id
router.get('/:id', auth, async (req, res) => {
  try {
    const { rows } = await query(`
      SELECT a.*, u.name AS owner_name,
        ini.name AS initiative_name, ax.name AS axis_name, ax.color AS axis_color
      FROM activities a
      LEFT JOIN users u ON a.owner_id = u.id
      LEFT JOIN initiatives ini ON a.initiative_id = ini.id
      LEFT JOIN axes ax ON ini.axis_id = ax.id
      WHERE a.id = $1
    `, [req.params.id])

    if (!rows.length) return res.status(404).json({ error: 'النشاط غير موجود' })

    // سجل التحديثات
    const { rows: logs } = await query(`
      SELECT al.*, u.name AS user_name
      FROM activity_logs al
      LEFT JOIN users u ON al.user_id = u.id
      WHERE al.activity_id = $1
      ORDER BY al.created_at DESC
    `, [req.params.id])

    res.json({ activity: rows[0], logs })
  } catch (err) {
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

// PATCH /api/activities/:id/status — تحديث حالة النشاط
router.patch('/:id/status', auth, async (req, res) => {
  try {
    const { status, note, attachment_url } = req.body
    const validStatuses = ['pending', 'in_progress', 'done', 'delayed', 'cancelled']
    if (!validStatuses.includes(status))
      return res.status(400).json({ error: 'حالة غير صحيحة' })

    // تحقق من الصلاحية
    const { rows: actRows } = await query(
      'SELECT owner_id FROM activities WHERE id=$1', [req.params.id]
    )
    if (!actRows.length) return res.status(404).json({ error: 'النشاط غير موجود' })

    const isOwner = actRows[0].owner_id === req.user.id
    const isManager = ['admin', 'manager'].includes(req.user.role)
    if (!isOwner && !isManager)
      return res.status(403).json({ error: 'يمكنك تحديث مهامك فقط' })

    const old = actRows[0].status

    // تحديث الحالة
    await query(
      'UPDATE activities SET status=$1, updated_at=NOW() WHERE id=$2',
      [status, req.params.id]
    )

    // تسجيل في السجل
    await query(`
      INSERT INTO activity_logs (activity_id, user_id, old_status, new_status, note, attachment_url)
      VALUES ($1, $2, $3, $4, $5, $6)
    `, [req.params.id, req.user.id, old, status, note || null, attachment_url || null])

    res.json({ message: 'تم تحديث الحالة بنجاح', status })
  } catch (err) {
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

// POST /api/activities — إنشاء نشاط جديد
router.post('/', auth, requireRole('admin', 'manager'), async (req, res) => {
  try {
    const { initiative_id, owner_id, title, first_step, success_measure,
      due_date, recurrence, quarter, notes, sort_order } = req.body

    if (!initiative_id || !title)
      return res.status(400).json({ error: 'المبادرة والعنوان مطلوبان' })

    const { rows } = await query(`
      INSERT INTO activities
        (initiative_id, owner_id, title, first_step, success_measure,
         due_date, recurrence, quarter, notes, sort_order)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
      RETURNING *
    `, [initiative_id, owner_id||null, title, first_step||null,
        success_measure||null, due_date||null, recurrence||'once',
        quarter||null, notes||null, sort_order||0])

    res.status(201).json({ activity: rows[0] })
  } catch (err) {
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

// PUT /api/activities/:id — تعديل نشاط
router.put('/:id', auth, requireRole('admin', 'manager'), async (req, res) => {
  try {
    const { title, first_step, success_measure, due_date,
      recurrence, owner_id, quarter, notes } = req.body

    const { rows } = await query(`
      UPDATE activities SET
        title=COALESCE($1,title),
        first_step=COALESCE($2,first_step),
        success_measure=COALESCE($3,success_measure),
        due_date=COALESCE($4,due_date),
        recurrence=COALESCE($5,recurrence),
        owner_id=COALESCE($6,owner_id),
        quarter=COALESCE($7,quarter),
        notes=COALESCE($8,notes),
        updated_at=NOW()
      WHERE id=$9 RETURNING *
    `, [title, first_step, success_measure, due_date, recurrence, owner_id, quarter, notes, req.params.id])

    if (!rows.length) return res.status(404).json({ error: 'النشاط غير موجود' })
    res.json({ activity: rows[0] })
  } catch (err) {
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

module.exports = router
