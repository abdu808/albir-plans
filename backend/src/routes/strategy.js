const router = require('express').Router()
const { query } = require('../db')
const { auth, requireRole } = require('../middleware/auth')

// ── الخطط الاستراتيجية
router.get('/plans', auth, async (req, res) => {
  try {
    const { rows } = await query(`
      SELECT sp.*,
        COUNT(DISTINCT op.id) AS operational_plans_count,
        COUNT(DISTINCT sg.id) AS goals_count
      FROM strategic_plans sp
      LEFT JOIN operational_plans op ON op.strategic_plan_id = sp.id
      LEFT JOIN strategic_goals sg ON sg.strategic_plan_id = sp.id
      GROUP BY sp.id
      ORDER BY sp.start_year DESC, sp.created_at DESC
    `)
    res.json({ plans: rows })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

// ── إنشاء خطة استراتيجية
router.post('/plans', auth, requireRole('planning_manager'), async (req, res) => {
  try {
    const { name, vision, start_year, end_year, status } = req.body
    if (!name) return res.status(400).json({ error: 'اسم الخطة مطلوب' })
    const { rows } = await query(`
      INSERT INTO strategic_plans (name, vision, start_year, end_year, status)
      VALUES ($1,$2,$3,$4,$5) RETURNING *
    `, [name, vision||null, start_year||null, end_year||null, status||'draft'])
    res.status(201).json({ plan: rows[0] })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

// ── تعديل خطة استراتيجية
router.put('/plans/:id', auth, requireRole('planning_manager'), async (req, res) => {
  try {
    const { name, vision, start_year, end_year, status } = req.body
    const { rows } = await query(`
      UPDATE strategic_plans SET
        name=COALESCE($1,name),
        vision=COALESCE($2,vision),
        start_year=COALESCE($3,start_year),
        end_year=COALESCE($4,end_year),
        status=COALESCE($5,status)
      WHERE id=$6 RETURNING *
    `, [name, vision, start_year, end_year, status, req.params.id])
    if (!rows.length) return res.status(404).json({ error: 'الخطة غير موجودة' })
    res.json({ plan: rows[0] })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

// ── الأهداف الاستراتيجية لخطة معينة
router.get('/plans/:planId/goals', auth, async (req, res) => {
  try {
    const { rows } = await query(`
      SELECT sg.*,
        COUNT(DISTINCT ini.id) AS initiatives_count
      FROM strategic_goals sg
      LEFT JOIN initiatives ini ON ini.strategic_goal_id = sg.id
      WHERE sg.strategic_plan_id=$1
      GROUP BY sg.id
      ORDER BY sg.sort_order
    `, [req.params.planId])
    res.json({ goals: rows })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

// ── إنشاء هدف استراتيجي
router.post('/plans/:planId/goals', auth, requireRole('planning_manager'), async (req, res) => {
  try {
    const { name, description, sort_order } = req.body
    if (!name) return res.status(400).json({ error: 'اسم الهدف مطلوب' })
    const { rows } = await query(`
      INSERT INTO strategic_goals (strategic_plan_id, name, description, sort_order)
      VALUES ($1,$2,$3,$4) RETURNING *
    `, [req.params.planId, name, description||null, sort_order||0])
    res.status(201).json({ goal: rows[0] })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

// ── الخطط التشغيلية لخطة استراتيجية
router.get('/plans/:planId/operational', auth, async (req, res) => {
  try {
    const { rows } = await query(`
      SELECT op.*,
        COUNT(DISTINCT ax.id) AS axes_count,
        COUNT(DISTINCT ini.id) AS initiatives_count,
        COUNT(t.id) AS total_tasks,
        COUNT(t.id) FILTER (WHERE t.status='done') AS done_tasks,
        ROUND(COUNT(t.id) FILTER (WHERE t.status='done')::numeric /
          NULLIF(COUNT(t.id),0) * 100, 1) AS completion_rate
      FROM operational_plans op
      LEFT JOIN axes ax ON ax.operational_plan_id = op.id AND ax.is_active=true
      LEFT JOIN initiatives ini ON ini.axis_id = ax.id AND ini.is_active=true
      LEFT JOIN tasks t ON t.initiative_id = ini.id
      WHERE op.strategic_plan_id=$1
      GROUP BY op.id
      ORDER BY op.year DESC
    `, [req.params.planId])
    res.json({ operational_plans: rows })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

// ── إنشاء خطة تشغيلية
router.post('/plans/:planId/operational', auth, requireRole('planning_manager'), async (req, res) => {
  try {
    const { name, year, status } = req.body
    if (!name || !year) return res.status(400).json({ error: 'الاسم والسنة مطلوبان' })
    const { rows } = await query(`
      INSERT INTO operational_plans (strategic_plan_id, name, year, status)
      VALUES ($1,$2,$3,$4) RETURNING *
    `, [req.params.planId, name, year, status||'draft'])
    res.status(201).json({ operational_plan: rows[0] })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

module.exports = router
