const router = require('express').Router()
const { query } = require('../db')
const { auth, requireRole } = require('../middleware/auth')

// ── لوحة مدير التخطيط — الصورة الاستراتيجية الكاملة
router.get('/planning', auth, requireRole('planning_manager'), async (req, res) => {
  try {
    // صحة الخطة الكلية
    const { rows: healthRow } = await query(`
      SELECT
        COUNT(*) AS total,
        COUNT(*) FILTER (WHERE status='done') AS done,
        COUNT(*) FILTER (WHERE status='in_progress') AS in_progress,
        COUNT(*) FILTER (WHERE status='delayed') AS delayed,
        COUNT(*) FILTER (WHERE status='pending' OR status='planned') AS pending,
        ROUND(COUNT(*) FILTER (WHERE status='done')::numeric / NULLIF(COUNT(*),0) * 100, 1) AS completion_rate
      FROM tasks
    `)

    // أداء المحاور مع المؤشرات الفعلية
    const { rows: axes } = await query(`
      SELECT
        ax.id, ax.name, ax.color, ax.priority, ax.budget,
        COUNT(DISTINCT ini.id) AS initiatives_count,
        COUNT(t.id) AS total_tasks,
        COUNT(t.id) FILTER (WHERE t.status='done') AS done_tasks,
        COUNT(t.id) FILTER (WHERE t.status='delayed') AS delayed_tasks,
        COUNT(t.id) FILTER (WHERE t.status='in_progress') AS inprogress_tasks,
        ROUND(
          COUNT(t.id) FILTER (WHERE t.status='done')::numeric /
          NULLIF(COUNT(t.id),0) * 100, 1
        ) AS completion_rate,
        -- مؤشر التوقع: هل نحن في المسار الصحيح؟
        CASE
          WHEN COUNT(t.id) FILTER (WHERE t.status='delayed') > 2 THEN 'at_risk'
          WHEN COUNT(t.id) FILTER (WHERE t.status='done')::numeric /
               NULLIF(COUNT(t.id),0) >= 0.7 THEN 'on_track'
          ELSE 'needs_attention'
        END AS health_status
      FROM axes ax
      LEFT JOIN initiatives ini ON ini.axis_id = ax.id AND ini.is_active = true
      LEFT JOIN tasks t ON t.initiative_id = ini.id
      GROUP BY ax.id, ax.name, ax.color, ax.priority, ax.budget
      ORDER BY ax.sort_order
    `)

    // المبادرات المتعثرة — لا تتحرك
    const { rows: stuck } = await query(`
      SELECT
        ini.name AS initiative_name, ax.name AS axis_name, ax.color,
        COUNT(t.id) FILTER (WHERE t.status='delayed') AS delayed,
        COUNT(t.id) FILTER (WHERE t.status='pending') AS pending,
        MAX(tl.created_at) AS last_activity
      FROM initiatives ini
      JOIN axes ax ON ini.axis_id = ax.id
      LEFT JOIN tasks t ON t.initiative_id = ini.id
      LEFT JOIN task_logs tl ON tl.task_id = t.id
      GROUP BY ini.id, ini.name, ax.name, ax.color
      HAVING COUNT(t.id) FILTER (WHERE t.status IN ('delayed','pending')) > 3
        OR MAX(tl.created_at) < NOW() - INTERVAL '14 days'
        OR MAX(tl.created_at) IS NULL
      ORDER BY delayed DESC, last_activity ASC NULLS FIRST
      LIMIT 10
    `)

    // آخر قراءات المؤشرات
    const { rows: kpis } = await query(`
      SELECT kr.*, ini.name AS initiative_name, ini.kpi_unit,
        ax.name AS axis_name, ax.color
      FROM kpi_readings kr
      JOIN initiatives ini ON kr.initiative_id = ini.id
      JOIN axes ax ON ini.axis_id = ax.id
      ORDER BY kr.recorded_at DESC
      LIMIT 10
    `)

    // أداء الموظفين
    const { rows: employees } = await query(`
      SELECT
        u.id, u.name, u.department,
        COUNT(t.id) AS total_tasks,
        COUNT(t.id) FILTER (WHERE t.status='done') AS done_tasks,
        COUNT(t.id) FILTER (WHERE t.status='delayed') AS delayed_tasks,
        COUNT(t.id) FILTER (WHERE t.status='in_progress') AS inprogress_tasks,
        ROUND(COUNT(t.id) FILTER (WHERE t.status='done')::numeric /
          NULLIF(COUNT(t.id),0) * 100, 1) AS completion_rate,
        COUNT(hr.id) FILTER (WHERE hr.status='open') AS open_help_requests
      FROM users u
      LEFT JOIN tasks t ON t.owner_id = u.id
      LEFT JOIN help_requests hr ON hr.employee_id = u.id
      WHERE u.role = 'employee' AND u.is_active = true
      GROUP BY u.id, u.name, u.department
      ORDER BY completion_rate DESC NULLS LAST
    `)

    // طلبات المساعدة المفتوحة
    const { rows: helpRequests } = await query(`
      SELECT hr.*, u.name AS employee_name, t.title AS task_title,
        ini.name AS initiative_name, ax.color
      FROM help_requests hr
      JOIN users u ON hr.employee_id = u.id
      JOIN tasks t ON hr.task_id = t.id
      JOIN initiatives ini ON t.initiative_id = ini.id
      JOIN axes ax ON ini.axis_id = ax.id
      WHERE hr.status = 'open'
      ORDER BY hr.created_at ASC
    `)

    res.json({
      health: healthRow[0],
      axes,
      stuck_initiatives: stuck,
      kpi_readings: kpis,
      employees,
      help_requests: helpRequests,
      generated_at: new Date().toISOString()
    })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

// ── لوحة مدير التنفيذ — متابعة الفريق اليومية
router.get('/execution', auth, requireRole('planning_manager','execution_manager'), async (req, res) => {
  try {
    const weekStart = getWeekStart()

    // المتأخرات اليوم
    const { rows: overdue } = await query(`
      SELECT t.id, t.title, t.task_type, t.fixed_day, t.due_date, t.status,
        u.name AS owner_name, u.phone AS owner_phone, u.department,
        ini.name AS initiative_name, ax.name AS axis_name, ax.color,
        (SELECT created_at FROM task_logs WHERE task_id=t.id
         ORDER BY created_at DESC LIMIT 1) AS last_update
      FROM tasks t
      LEFT JOIN users u ON t.owner_id = u.id
      LEFT JOIN initiatives ini ON t.initiative_id = ini.id
      LEFT JOIN axes ax ON ini.axis_id = ax.id
      WHERE t.status NOT IN ('done','cancelled')
        AND (
          (t.task_type='flexible' AND t.due_date < CURRENT_DATE)
          OR
          (t.task_type='fixed' AND t.fixed_day < EXTRACT(DAY FROM NOW()))
        )
      ORDER BY t.due_date ASC NULLS LAST, t.fixed_day ASC NULLS LAST
    `)

    // من لم يخطط لهذا الأسبوع
    const { rows: noplan } = await query(`
      SELECT u.id, u.name, u.department,
        COUNT(t.id) AS total_tasks,
        COUNT(wp.id) AS planned_tasks
      FROM users u
      LEFT JOIN tasks t ON t.owner_id = u.id AND t.status NOT IN ('done','cancelled')
      LEFT JOIN weekly_plans wp ON wp.user_id = u.id AND wp.week_start = $1
      WHERE u.role = 'employee' AND u.is_active = true
      GROUP BY u.id, u.name, u.department
      HAVING COUNT(wp.id) = 0 AND COUNT(t.id) > 0
    `, [weekStart])

    // آخر التحديثات
    const { rows: recentLogs } = await query(`
      SELECT tl.*, u.name AS user_name, t.title AS task_title,
        ini.name AS initiative_name, ax.color
      FROM task_logs tl
      JOIN users u ON tl.user_id = u.id
      JOIN tasks t ON tl.task_id = t.id
      JOIN initiatives ini ON t.initiative_id = ini.id
      JOIN axes ax ON ini.axis_id = ax.id
      ORDER BY tl.created_at DESC
      LIMIT 20
    `)

    // ملخص الأسبوع لكل موظف
    const { rows: weekSummary } = await query(`
      SELECT
        u.id, u.name, u.department,
        COUNT(wp.id) AS planned,
        COUNT(t.id) FILTER (WHERE t.status='done') AS done,
        COUNT(t.id) FILTER (WHERE t.status='in_progress') AS in_progress,
        COUNT(t.id) FILTER (WHERE t.status='delayed') AS delayed
      FROM users u
      LEFT JOIN weekly_plans wp ON wp.user_id = u.id AND wp.week_start = $1
      LEFT JOIN tasks t ON t.id = wp.task_id
      WHERE u.role = 'employee' AND u.is_active = true
      GROUP BY u.id, u.name, u.department
      ORDER BY u.name
    `, [weekStart])

    res.json({
      overdue,
      no_weekly_plan: noplan,
      recent_logs: recentLogs,
      week_summary: weekSummary,
      week_start: weekStart
    })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

// ── تقرير أسبوعي
router.get('/weekly-report', auth, requireRole('planning_manager','execution_manager'), async (req, res) => {
  try {
    const { rows } = await query(`
      SELECT
        COUNT(*) FILTER (WHERE status='done' AND updated_at >= NOW()-INTERVAL '7 days') AS done_this_week,
        COUNT(*) FILTER (WHERE status='delayed') AS total_delayed,
        COUNT(*) FILTER (WHERE status='in_progress') AS in_progress,
        COUNT(*) FILTER (WHERE due_date BETWEEN NOW() AND NOW()+INTERVAL '7 days'
          AND status NOT IN ('done','cancelled')) AS due_next_week,
        ROUND(COUNT(*) FILTER (WHERE status='done')::numeric / NULLIF(COUNT(*),0) * 100, 1) AS overall_completion
      FROM tasks
    `)

    const { rows: byAxis } = await query(`
      SELECT ax.name, ax.color,
        COUNT(t.id) FILTER (WHERE t.status='done') AS done,
        COUNT(t.id) FILTER (WHERE t.status='delayed') AS delayed,
        COUNT(t.id) AS total,
        ROUND(COUNT(t.id) FILTER (WHERE t.status='done')::numeric / NULLIF(COUNT(t.id),0) * 100, 1) AS rate
      FROM axes ax
      LEFT JOIN initiatives ini ON ini.axis_id=ax.id
      LEFT JOIN tasks t ON t.initiative_id=ini.id
      GROUP BY ax.id, ax.name, ax.color
      ORDER BY ax.sort_order
    `)

    res.json({ summary: rows[0], by_axis: byAxis })
  } catch (err) {
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

function getWeekStart() {
  const now = new Date()
  const day = now.getDay()
  const diff = now.getDate() - day + (day === 0 ? -6 : 1)
  const monday = new Date(now.setDate(diff))
  return monday.toISOString().split('T')[0]
}

module.exports = router
