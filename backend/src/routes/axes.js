const router = require('express').Router()
const { query } = require('../db')
const { auth, requireRole } = require('../middleware/auth')

// ── المحاور مع المبادرات والإحصاء
router.get('/', auth, async (req, res) => {
  try {
    const { plan_id } = req.query

    const planFilter = plan_id ? 'AND ax.operational_plan_id=$1' : ''
    const planParams = plan_id ? [plan_id] : []

    const { rows: axes } = await query(`
      SELECT ax.*,
        COUNT(DISTINCT ini.id) AS initiatives_count,
        COUNT(t.id) AS total_tasks,
        COUNT(t.id) FILTER (WHERE t.status='done') AS done_tasks,
        COUNT(t.id) FILTER (WHERE t.status='delayed') AS delayed_tasks,
        ROUND(COUNT(t.id) FILTER (WHERE t.status='done')::numeric /
          NULLIF(COUNT(t.id),0) * 100, 1) AS completion_rate
      FROM axes ax
      LEFT JOIN initiatives ini ON ini.axis_id=ax.id AND ini.is_active=true
      LEFT JOIN tasks t ON t.initiative_id=ini.id
      WHERE ax.is_active=true ${planFilter}
      GROUP BY ax.id
      ORDER BY ax.sort_order
    `, planParams)

    const axisIds = axes.map(ax => ax.id)
    if (!axisIds.length) return res.json({ axes: [] })

    const { rows: initiatives } = await query(`
      SELECT ini.*,
        u.name AS responsible_name,
        ax.color AS axis_color,
        COUNT(t.id) AS total_tasks,
        COUNT(t.id) FILTER (WHERE t.status='done') AS done_tasks,
        COUNT(t.id) FILTER (WHERE t.status='delayed') AS delayed_tasks,
        COUNT(t.id) FILTER (WHERE t.status='in_progress') AS inprogress_tasks,
        ROUND(COUNT(t.id) FILTER (WHERE t.status='done')::numeric /
          NULLIF(COUNT(t.id),0) * 100, 1) AS completion_rate,
        -- آخر قراءة للمؤشر
        (SELECT actual_value FROM kpi_readings WHERE initiative_id=ini.id
         ORDER BY recorded_at DESC LIMIT 1) AS last_kpi_value,
        (SELECT period FROM kpi_readings WHERE initiative_id=ini.id
         ORDER BY recorded_at DESC LIMIT 1) AS last_kpi_period
      FROM initiatives ini
      LEFT JOIN users u ON ini.responsible_id=u.id
      LEFT JOIN axes ax ON ini.axis_id=ax.id
      LEFT JOIN tasks t ON t.initiative_id=ini.id
      WHERE ini.is_active=true AND ini.axis_id = ANY($1::uuid[])
      GROUP BY ini.id, u.name, ax.color
      ORDER BY ini.sort_order
    `, [axisIds])

    // دمج المبادرات مع محاورها
    const result = axes.map(ax => ({
      ...ax,
      initiatives: initiatives.filter(ini => ini.axis_id === ax.id)
    }))

    res.json({ axes: result })
  } catch (err) {
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

// ── مهام مبادرة محددة
router.get('/:axisId/initiatives/:iniId/tasks', auth, async (req, res) => {
  try {
    const { rows } = await query(`
      SELECT t.*, u.name AS owner_name, u.department,
        (SELECT COUNT(*) FROM task_logs WHERE task_id=t.id) AS log_count,
        (SELECT note FROM task_logs WHERE task_id=t.id
         ORDER BY created_at DESC LIMIT 1) AS last_note
      FROM tasks t
      LEFT JOIN users u ON t.owner_id=u.id
      WHERE t.initiative_id=$1
      ORDER BY
        CASE t.task_type WHEN 'fixed' THEN 1 ELSE 2 END,
        t.fixed_day ASC NULLS LAST,
        t.due_date ASC NULLS LAST,
        t.sort_order
    `, [req.params.iniId])

    res.json({ tasks: rows })
  } catch (err) {
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

// ── إنشاء محور
router.post('/', auth, requireRole('planning_manager'), async (req, res) => {
  try {
    const { operational_plan_id, name, priority, budget, color, sort_order } = req.body
    if (!operational_plan_id) return res.status(400).json({ error: 'operational_plan_id مطلوب' })
    const { rows } = await query(`
      INSERT INTO axes (operational_plan_id, name, priority, budget, color, sort_order)
      VALUES ($1,$2,$3,$4,$5,$6) RETURNING *
    `, [operational_plan_id, name, priority||'medium', budget||0, color||'#1A5C38', sort_order||0])
    res.status(201).json({ axis: rows[0] })
  } catch (err) {
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

// ── إنشاء مبادرة
router.post('/:id/initiatives', auth, requireRole('planning_manager','execution_manager'), async (req, res) => {
  try {
    const { name, target_desc, budget, kpi_name, kpi_target_value, kpi_unit, responsible_id } = req.body
    if (!name) return res.status(400).json({ error: 'اسم المبادرة مطلوب' })
    const { rows } = await query(`
      INSERT INTO initiatives
        (axis_id, name, target_desc, budget, kpi_name, kpi_target_value, kpi_unit, responsible_id)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *
    `, [req.params.id, name, target_desc||null, budget||0,
        kpi_name||null, kpi_target_value||null, kpi_unit||null, responsible_id||null])
    res.status(201).json({ initiative: rows[0] })
  } catch (err) {
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

// ── إضافة قراءة مؤشر
router.post('/:axisId/initiatives/:iniId/kpi', auth, async (req, res) => {
  try {
    const { period, actual_value, target_value, notes } = req.body
    const { rows } = await query(`
      INSERT INTO kpi_readings (initiative_id, recorded_by, period, actual_value, target_value, notes)
      VALUES ($1,$2,$3,$4,$5,$6) RETURNING *, achievement_pct
    `, [req.params.iniId, req.user.id, period, actual_value, target_value||null, notes||null])
    res.status(201).json({ reading: rows[0] })
  } catch (err) {
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

module.exports = router
