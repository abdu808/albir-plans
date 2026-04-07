const router = require('express').Router()
const { query } = require('../db')
const { auth, requireRole } = require('../middleware/auth')

// GET /api/dashboard — لوحة المدير الشاملة
router.get('/', auth, requireRole('admin', 'manager'), async (req, res) => {
  try {
    // إجمالي الأنشطة حسب الحالة
    const { rows: statusSummary } = await query(`
      SELECT status, COUNT(*) as count
      FROM activities
      GROUP BY status
    `)

    // أداء كل محور
    const { rows: axisPerformance } = await query(`
      SELECT
        ax.id, ax.name, ax.color, ax.budget,
        COUNT(a.id) AS total_activities,
        COUNT(CASE WHEN a.status='done' THEN 1 END) AS done,
        COUNT(CASE WHEN a.status='in_progress' THEN 1 END) AS in_progress,
        COUNT(CASE WHEN a.status='delayed' THEN 1 END) AS delayed,
        COUNT(CASE WHEN a.status='pending' THEN 1 END) AS pending,
        ROUND(
          COUNT(CASE WHEN a.status='done' THEN 1 END)::numeric /
          NULLIF(COUNT(a.id),0) * 100, 1
        ) AS completion_rate
      FROM axes ax
      LEFT JOIN initiatives ini ON ini.axis_id = ax.id
      LEFT JOIN activities a ON a.initiative_id = ini.id
      GROUP BY ax.id, ax.name, ax.color, ax.budget
      ORDER BY ax.sort_order
    `)

    // الأنشطة المتأخرة
    const { rows: overdue } = await query(`
      SELECT a.id, a.title, a.due_date, a.status,
        u.name AS owner_name,
        ini.name AS initiative_name,
        ax.name AS axis_name, ax.color
      FROM activities a
      LEFT JOIN users u ON a.owner_id = u.id
      LEFT JOIN initiatives ini ON a.initiative_id = ini.id
      LEFT JOIN axes ax ON ini.axis_id = ax.id
      WHERE a.due_date < NOW()
        AND a.status NOT IN ('done','cancelled')
      ORDER BY a.due_date ASC
      LIMIT 20
    `)

    // أداء كل موظف
    const { rows: employeePerformance } = await query(`
      SELECT
        u.id, u.name, u.department,
        COUNT(a.id) AS total,
        COUNT(CASE WHEN a.status='done' THEN 1 END) AS done,
        COUNT(CASE WHEN a.status='delayed' THEN 1 END) AS delayed,
        COUNT(CASE WHEN a.status='in_progress' THEN 1 END) AS in_progress,
        ROUND(
          COUNT(CASE WHEN a.status='done' THEN 1 END)::numeric /
          NULLIF(COUNT(a.id),0) * 100, 1
        ) AS completion_rate
      FROM users u
      LEFT JOIN activities a ON a.owner_id = u.id
      WHERE u.role = 'employee' AND u.is_active = true
      GROUP BY u.id, u.name, u.department
      ORDER BY completion_rate DESC NULLS LAST
    `)

    // آخر التحديثات
    const { rows: recentLogs } = await query(`
      SELECT al.*, u.name AS user_name,
        a.title AS activity_title,
        ini.name AS initiative_name
      FROM activity_logs al
      LEFT JOIN users u ON al.user_id = u.id
      LEFT JOIN activities a ON al.activity_id = a.id
      LEFT JOIN initiatives ini ON a.initiative_id = ini.id
      ORDER BY al.created_at DESC
      LIMIT 15
    `)

    // الأنشطة القادمة خلال 7 أيام
    const { rows: upcoming } = await query(`
      SELECT a.id, a.title, a.due_date, a.status,
        u.name AS owner_name,
        ini.name AS initiative_name,
        ax.name AS axis_name, ax.color
      FROM activities a
      LEFT JOIN users u ON a.owner_id = u.id
      LEFT JOIN initiatives ini ON a.initiative_id = ini.id
      LEFT JOIN axes ax ON ini.axis_id = ax.id
      WHERE a.due_date BETWEEN NOW() AND NOW() + INTERVAL '7 days'
        AND a.status NOT IN ('done','cancelled')
      ORDER BY a.due_date ASC
      LIMIT 15
    `)

    // ملخص الميزانية
    const { rows: budgetSummary } = await query(`
      SELECT
        SUM(budget) AS total_program_budget,
        COUNT(*) AS total_axes
      FROM axes
    `)

    res.json({
      summary: {
        status: statusSummary.reduce((acc, r) => {
          acc[r.status] = parseInt(r.count); return acc
        }, {}),
        budget: budgetSummary[0],
      },
      axis_performance: axisPerformance,
      employee_performance: employeePerformance,
      overdue,
      upcoming,
      recent_logs: recentLogs,
    })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

// GET /api/dashboard/weekly-report — تقرير أسبوعي
router.get('/weekly-report', auth, requireRole('admin', 'manager'), async (req, res) => {
  try {
    const { rows } = await query(`
      SELECT
        COUNT(*) FILTER (WHERE status='done' AND updated_at >= NOW()-INTERVAL '7 days') AS done_this_week,
        COUNT(*) FILTER (WHERE status='delayed') AS total_delayed,
        COUNT(*) FILTER (WHERE status='in_progress') AS total_in_progress,
        COUNT(*) FILTER (WHERE due_date BETWEEN NOW() AND NOW()+INTERVAL '7 days'
          AND status NOT IN ('done','cancelled')) AS due_next_week
      FROM activities
    `)

    const { rows: byAxis } = await query(`
      SELECT ax.name, ax.color,
        COUNT(CASE WHEN a.status='done' THEN 1 END) AS done,
        COUNT(CASE WHEN a.status='delayed' THEN 1 END) AS delayed,
        COUNT(a.id) AS total
      FROM axes ax
      LEFT JOIN initiatives ini ON ini.axis_id=ax.id
      LEFT JOIN activities a ON a.initiative_id=ini.id
      GROUP BY ax.id, ax.name, ax.color
      ORDER BY ax.sort_order
    `)

    res.json({ weekly: rows[0], by_axis: byAxis })
  } catch (err) {
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

module.exports = router
