const router = require('express').Router()
const { query } = require('../db')
const { auth, requireRole } = require('../middleware/auth')

// GET /api/axes — كل المحاور مع مبادراتها
router.get('/', auth, async (req, res) => {
  try {
    const { rows: axes } = await query(
      'SELECT * FROM axes WHERE is_active=true ORDER BY sort_order'
    )

    const { rows: initiatives } = await query(`
      SELECT ini.*,
        u.name AS responsible_name,
        COUNT(a.id) AS total_activities,
        COUNT(CASE WHEN a.status='done' THEN 1 END) AS done_activities,
        COUNT(CASE WHEN a.status='delayed' THEN 1 END) AS delayed_activities
      FROM initiatives ini
      LEFT JOIN users u ON ini.responsible_id = u.id
      LEFT JOIN activities a ON a.initiative_id = ini.id
      WHERE ini.is_active = true
      GROUP BY ini.id, u.name
      ORDER BY ini.sort_order
    `)

    // تجميع المبادرات تحت محاورها
    const result = axes.map(ax => ({
      ...ax,
      initiatives: initiatives.filter(ini => ini.axis_id === ax.id)
    }))

    res.json({ axes: result })
  } catch (err) {
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

// GET /api/axes/:id/initiatives/:iniId/activities
router.get('/:axisId/initiatives/:iniId/activities', auth, async (req, res) => {
  try {
    const { rows } = await query(`
      SELECT a.*, u.name AS owner_name,
        (SELECT COUNT(*) FROM activity_logs WHERE activity_id=a.id) AS log_count
      FROM activities a
      LEFT JOIN users u ON a.owner_id=u.id
      WHERE a.initiative_id=$1
      ORDER BY a.sort_order, a.due_date NULLS LAST
    `, [req.params.iniId])

    res.json({ activities: rows })
  } catch (err) {
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

// POST /api/axes — إنشاء محور
router.post('/', auth, requireRole('admin'), async (req, res) => {
  try {
    const { name, priority, budget, color, sort_order } = req.body
    const { rows } = await query(`
      INSERT INTO axes (name, priority, budget, color, sort_order)
      VALUES ($1,$2,$3,$4,$5) RETURNING *
    `, [name, priority||'متوسطة', budget||0, color||'#1A5C38', sort_order||0])
    res.status(201).json({ axis: rows[0] })
  } catch (err) {
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

// POST /api/axes/:id/initiatives — إنشاء مبادرة
router.post('/:id/initiatives', auth, requireRole('admin', 'manager'), async (req, res) => {
  try {
    const { name, target, budget, kpi_indicator, kpi_target, responsible_id, sort_order } = req.body
    if (!name) return res.status(400).json({ error: 'اسم المبادرة مطلوب' })

    const { rows } = await query(`
      INSERT INTO initiatives
        (axis_id, name, target, budget, kpi_indicator, kpi_target, responsible_id, sort_order)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *
    `, [req.params.id, name, target||null, budget||0,
        kpi_indicator||null, kpi_target||null, responsible_id||null, sort_order||0])

    res.status(201).json({ initiative: rows[0] })
  } catch (err) {
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

// PUT /api/axes/:axisId/initiatives/:iniId — تعديل مبادرة
router.put('/:axisId/initiatives/:iniId', auth, requireRole('admin', 'manager'), async (req, res) => {
  try {
    const { name, target, budget, kpi_indicator, kpi_target, responsible_id } = req.body
    const { rows } = await query(`
      UPDATE initiatives SET
        name=COALESCE($1,name), target=COALESCE($2,target),
        budget=COALESCE($3,budget), kpi_indicator=COALESCE($4,kpi_indicator),
        kpi_target=COALESCE($5,kpi_target), responsible_id=COALESCE($6,responsible_id),
        updated_at=NOW()
      WHERE id=$7 AND axis_id=$8 RETURNING *
    `, [name, target, budget, kpi_indicator, kpi_target, responsible_id,
        req.params.iniId, req.params.axisId])

    if (!rows.length) return res.status(404).json({ error: 'المبادرة غير موجودة' })
    res.json({ initiative: rows[0] })
  } catch (err) {
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

module.exports = router
