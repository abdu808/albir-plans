const router = require('express').Router()
const { triggerDailyReminders, triggerWeeklyReport } = require('../services/notifications')
const { auth } = require('../middleware/auth')
const { query } = require('../db')

const checkSecret = (req, res) => {
  if (req.headers['x-webhook-secret'] !== process.env.WEBHOOK_SECRET) {
    res.status(401).json({ error: 'غير مصرح' })
    return false
  }
  return true
}

// يُستدعى من n8n يومياً الساعة 8 صباحاً
router.post('/trigger/daily', async (req, res) => {
  if (!checkSecret(req, res)) return
  try {
    const result = await triggerDailyReminders()
    res.json({ success: true, ...result })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// يُستدعى من n8n كل أحد الساعة 7 صباحاً
router.post('/trigger/weekly', async (req, res) => {
  if (!checkSecret(req, res)) return
  try {
    const result = await triggerWeeklyReport()
    res.json({ success: true, ...result })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// تنبيهات الموظف الحالي
router.get('/my', auth, async (req, res) => {
  try {
    const { rows } = await query(`
      SELECT n.*, t.title AS task_title
      FROM notifications n
      LEFT JOIN tasks t ON n.task_id = t.id
      WHERE n.user_id = $1
      ORDER BY n.created_at DESC
      LIMIT 20
    `, [req.user.id])
    res.json({ notifications: rows })
  } catch (err) {
    res.status(500).json({ error: 'خطأ في الخادم' })
  }
})

module.exports = router
