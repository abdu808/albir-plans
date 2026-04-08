const router = require('express').Router()
const { query } = require('../db')
const { auth, requireRole, isManager } = require('../middleware/auth')

// ── مهام الموظف الحالي مع خطته الأسبوعية
router.get('/my', auth, async (req, res) => {
  try {
    const weekStart = getWeekStart()
    const { rows } = await query(`
      SELECT
        t.*,
        ini.name AS initiative_name,
        ini.kpi_name,
        ax.name AS axis_name,
        ax.color AS axis_color,
        ax.priority AS axis_priority,
        wp.id AS weekly_plan_id,
        wp.commitment,
        wp.week_start,
        (SELECT COUNT(*) FROM task_logs tl WHERE tl.task_id = t.id) AS update_count,
        (SELECT note FROM task_logs tl WHERE tl.task_id = t.id
         ORDER BY tl.created_at DESC LIMIT 1) AS last_note,
        (SELECT actual_value FROM task_logs tl WHERE tl.task_id = t.id
         AND tl.actual_value IS NOT NULL
         ORDER BY tl.created_at DESC LIMIT 1) AS last_actual_value
      FROM tasks t
      JOIN initiatives ini ON t.initiative_id = ini.id
      JOIN axes ax ON ini.axis_id = ax.id
      LEFT JOIN weekly_plans wp ON wp.task_id = t.id
        AND wp.user_id = $1
        AND wp.week_start = $2
      WHERE t.owner_id = $1
      ORDER BY
        CASE t.status
          WHEN 'delayed'     THEN 1
          WHEN 'in_progress' THEN 2
          WHEN 'planned'     THEN 3
          WHEN 'pending'     THEN 4
          WHEN 'done'        THEN 5
          ELSE 6
        END,
        t.fixed_day ASC NULLS LAST,
        t.due_date ASC NULLS LAST
    `, [req.user.id, weekStart])

    // تصنيف المهام
    const today = new Date()
    const overdue = rows.filter(t =>
      t.status !== 'done' && t.status !== 'cancelled' &&
      ((t.due_date && new Date(t.due_date) < today) ||
       (t.task_type === 'fixed' && isFixedTaskOverdue(t)))
    )
    const this_week = rows.filter(t => t.weekly_plan_id)
    const fixed = rows.filter(t => t.task_type === 'fixed' && t.status !== 'done')
    const flexible = rows.filter(t => t.task_type === 'flexible' && t.status !== 'done')
    const done = rows.filter(t => t.status === 'done')

    res.json({
      all: rows, overdue, this_week, fixed, flexible, done,
      stats: {
        total: rows.length,
        done: done.length,
        overdue: overdue.length,
        planned_this_week: this_week.length,
        completion_rate: rows.length > 0 ? Math.round(done.length / rows.length * 100) : 0
      },
      week_start: weekStart
    })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

// ── تحديث حالة المهمة
router.patch('/:id/status', auth, async (req, res) => {
  try {
    const { status, note, actual_value } = req.body
    const validStatuses = ['pending','planned','in_progress','done','delayed','cancelled']
    if (!validStatuses.includes(status))
      return res.status(400).json({ error: 'حالة غير صحيحة' })

    const { rows: taskRows } = await query(
      'SELECT owner_id, status FROM tasks WHERE id=$1', [req.params.id]
    )
    if (!taskRows.length)
      return res.status(404).json({ error: 'المهمة غير موجودة' })

    const isOwner = taskRows[0].owner_id === req.user.id
    if (!isOwner && !isManager(req))
      return res.status(403).json({ error: 'يمكنك تحديث مهامك فقط' })

    const old_status = taskRows[0].status

    await query(
      'UPDATE tasks SET status=$1, updated_at=NOW() WHERE id=$2',
      [status, req.params.id]
    )

    await query(`
      INSERT INTO task_logs (task_id, user_id, old_status, new_status, note, actual_value)
      VALUES ($1,$2,$3,$4,$5,$6)
    `, [req.params.id, req.user.id, old_status, status, note||null, actual_value||null])

    // إذا طلب مساعدة
    if (req.body.help_issue) {
      await query(`
        INSERT INTO help_requests (task_id, employee_id, issue)
        VALUES ($1,$2,$3)
      `, [req.params.id, req.user.id, req.body.help_issue])
    }

    res.json({ message: 'تم التحديث', status, old_status })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

// ── تفاصيل مهمة مع السجل الكامل
router.get('/:id', auth, async (req, res) => {
  try {
    const { rows } = await query(`
      SELECT t.*, u.name AS owner_name, u.department,
        ini.name AS initiative_name, ini.kpi_name, ini.kpi_target_value, ini.kpi_unit,
        ax.name AS axis_name, ax.color
      FROM tasks t
      LEFT JOIN users u ON t.owner_id = u.id
      LEFT JOIN initiatives ini ON t.initiative_id = ini.id
      LEFT JOIN axes ax ON ini.axis_id = ax.id
      WHERE t.id = $1
    `, [req.params.id])

    if (!rows.length) return res.status(404).json({ error: 'المهمة غير موجودة' })

    const { rows: logs } = await query(`
      SELECT tl.*, u.name AS user_name
      FROM task_logs tl
      LEFT JOIN users u ON tl.user_id = u.id
      WHERE tl.task_id = $1
      ORDER BY tl.created_at DESC
    `, [req.params.id])

    res.json({ task: rows[0], logs })
  } catch (err) {
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

// ── الخطة الأسبوعية — الموظف يختار التزاماته
router.post('/weekly-plan', auth, async (req, res) => {
  try {
    const { task_id, commitment } = req.body
    const weekStart = getWeekStart()

    await query(`
      INSERT INTO weekly_plans (user_id, task_id, week_start, commitment)
      VALUES ($1,$2,$3,$4)
      ON CONFLICT (user_id, task_id, week_start)
      DO UPDATE SET commitment = $4, planned_at = NOW()
    `, [req.user.id, task_id, weekStart, commitment||null])

    await query(
      'UPDATE tasks SET status=\'planned\', updated_at=NOW() WHERE id=$1 AND status=\'pending\'',
      [task_id]
    )

    res.json({ message: 'تم إضافة المهمة لخطة الأسبوع' })
  } catch (err) {
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

// ── إنشاء مهمة جديدة
router.post('/', auth, requireRole('planning_manager','execution_manager'), async (req, res) => {
  try {
    const {
      initiative_id, owner_id, title, description, first_step,
      success_measure, task_type, fixed_day, recurrence,
      due_date, quarter
    } = req.body

    if (!initiative_id || !title)
      return res.status(400).json({ error: 'المبادرة والعنوان مطلوبان' })

    const { rows } = await query(`
      INSERT INTO tasks
        (initiative_id, owner_id, title, description, first_step, success_measure,
         task_type, fixed_day, recurrence, due_date, quarter)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
      RETURNING *
    `, [initiative_id, owner_id||null, title, description||null,
        first_step||null, success_measure||null,
        task_type||'flexible', fixed_day||null, recurrence||'once',
        due_date||null, quarter||null])

    res.status(201).json({ task: rows[0] })
  } catch (err) {
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

// ── تعديل مهمة
router.put('/:id', auth, requireRole('planning_manager','execution_manager'), async (req, res) => {
  try {
    const {
      title, description, first_step, success_measure,
      task_type, fixed_day, recurrence, due_date, owner_id, quarter
    } = req.body

    const { rows } = await query(`
      UPDATE tasks SET
        title=COALESCE($1,title),
        description=COALESCE($2,description),
        first_step=COALESCE($3,first_step),
        success_measure=COALESCE($4,success_measure),
        task_type=COALESCE($5,task_type),
        fixed_day=COALESCE($6,fixed_day),
        recurrence=COALESCE($7,recurrence),
        due_date=COALESCE($8,due_date),
        owner_id=COALESCE($9,owner_id),
        quarter=COALESCE($10,quarter),
        updated_at=NOW()
      WHERE id=$11 RETURNING *
    `, [title, description, first_step, success_measure, task_type,
        fixed_day, recurrence, due_date, owner_id, quarter, req.params.id])

    if (!rows.length) return res.status(404).json({ error: 'المهمة غير موجودة' })
    res.json({ task: rows[0] })
  } catch (err) {
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

// ── helpers
function getWeekStart() {
  const now = new Date()
  const day = now.getDay()
  const diff = now.getDate() - day + (day === 0 ? -6 : 1)
  const monday = new Date(now.setDate(diff))
  return monday.toISOString().split('T')[0]
}

function isFixedTaskOverdue(task) {
  if (!task.fixed_day) return false
  const today = new Date()
  return today.getDate() > task.fixed_day
}

module.exports = router
