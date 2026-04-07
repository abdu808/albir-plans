const router = require('express').Router()
const { query } = require('../db')
const { auth, requireRole } = require('../middleware/auth')
const { sendWhatsApp, buildReminderMessage, buildOverdueMessage, buildWeeklyReport } = require('../services/whatsapp')

// POST /api/notifications/trigger/reminders — يُستدعى من n8n يومياً
router.post('/trigger/reminders', async (req, res) => {
  const secret = req.headers['x-webhook-secret']
  if (secret !== process.env.WEBHOOK_SECRET)
    return res.status(401).json({ error: 'غير مصرح' })

  try {
    // الأنشطة المقررة غداً
    const { rows: tomorrow } = await query(`
      SELECT a.*, u.name AS owner_name, u.phone AS owner_phone,
        ini.name AS initiative_name, ax.name AS axis_name
      FROM activities a
      LEFT JOIN users u ON a.owner_id = u.id
      LEFT JOIN initiatives ini ON a.initiative_id = ini.id
      LEFT JOIN axes ax ON ini.axis_id = ax.id
      WHERE a.due_date = CURRENT_DATE + INTERVAL '1 day'
        AND a.status NOT IN ('done','cancelled')
        AND u.phone IS NOT NULL
    `)

    let sent = 0
    for (const act of tomorrow) {
      const msg = buildReminderMessage(
        { name: act.owner_name },
        act,
        act.initiative_name,
        act.axis_name
      )
      const ok = await sendWhatsApp(act.owner_phone, msg)
      if (ok) {
        await query(`
          INSERT INTO notifications (activity_id, user_id, type, channel, message, is_sent, sent_at)
          VALUES ($1, $2, 'reminder', 'whatsapp', $3, true, NOW())
        `, [act.id, act.owner_id, msg])
        sent++
      }
    }

    // الأنشطة المتأخرة
    const { rows: overdue } = await query(`
      SELECT a.*, u.name AS owner_name, u.phone AS owner_phone,
        EXTRACT(DAY FROM NOW() - a.due_date)::int AS days_late
      FROM activities a
      LEFT JOIN users u ON a.owner_id = u.id
      WHERE a.due_date < CURRENT_DATE
        AND a.status NOT IN ('done','cancelled')
        AND u.phone IS NOT NULL
    `)

    for (const act of overdue) {
      // لا نرسل للمتأخر أكثر من مرة في اليوم
      const { rows: existing } = await query(`
        SELECT id FROM notifications
        WHERE activity_id=$1 AND type='overdue'
          AND sent_at > NOW() - INTERVAL '24 hours'
      `, [act.id])
      if (existing.length) continue

      const msg = buildOverdueMessage({ name: act.owner_name }, act, act.days_late)
      const ok = await sendWhatsApp(act.owner_phone, msg)
      if (ok) {
        await query(`
          INSERT INTO notifications (activity_id, user_id, type, channel, message, is_sent, sent_at)
          VALUES ($1, $2, 'overdue', 'whatsapp', $3, true, NOW())
        `, [act.id, act.owner_id, msg])
        sent++
      }
    }

    res.json({ message: 'تم الإرسال', reminders: tomorrow.length, overdue: overdue.length, sent })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

// POST /api/notifications/trigger/weekly — تقرير أسبوعي للمدير
router.post('/trigger/weekly', async (req, res) => {
  const secret = req.headers['x-webhook-secret']
  if (secret !== process.env.WEBHOOK_SECRET)
    return res.status(401).json({ error: 'غير مصرح' })

  try {
    const { rows: stats } = await query(`
      SELECT
        COUNT(*) FILTER (WHERE status='done' AND updated_at >= NOW()-INTERVAL '7 days') AS done_this_week,
        COUNT(*) FILTER (WHERE status='delayed') AS total_delayed,
        COUNT(*) FILTER (WHERE status='in_progress') AS total_in_progress,
        COUNT(*) FILTER (WHERE due_date BETWEEN NOW() AND NOW()+INTERVAL '7 days'
          AND status NOT IN ('done','cancelled')) AS due_next_week
      FROM activities
    `)

    const { rows: managers } = await query(`
      SELECT name, phone FROM users
      WHERE role IN ('admin','manager') AND is_active=true AND phone IS NOT NULL
    `)

    const msg = buildWeeklyReport('', stats[0])
    let sent = 0
    for (const m of managers) {
      const ok = await sendWhatsApp(m.phone, msg)
      if (ok) sent++
    }

    res.json({ message: 'تم إرسال التقرير الأسبوعي', recipients: sent })
  } catch (err) {
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

// GET /api/notifications — تنبيهات المستخدم الحالي
router.get('/', auth, async (req, res) => {
  try {
    const { rows } = await query(`
      SELECT n.*, a.title AS activity_title
      FROM notifications n
      LEFT JOIN activities a ON n.activity_id = a.id
      WHERE n.user_id = $1
      ORDER BY n.created_at DESC
      LIMIT 30
    `, [req.user.id])
    res.json({ notifications: rows })
  } catch (err) {
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

module.exports = router
