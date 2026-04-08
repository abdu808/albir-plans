const axios = require('axios')
const { query } = require('../db')

const provider = () => process.env.WHATSAPP_PROVIDER || 'evolution'

async function sendWhatsApp(phone, message) {
  const num = phone.replace(/\D/g, '').replace(/^0/, '966')
  try {
    if (provider() === 'evolution') {
      await axios.post(
        `${process.env.EVOLUTION_API_URL}/message/sendText/${process.env.EVOLUTION_INSTANCE}`,
        { number: num, text: message },
        { headers: { apikey: process.env.EVOLUTION_API_KEY }, timeout: 10000 }
      )
    } else if (provider() === 'meta') {
      await axios.post(
        `https://graph.facebook.com/v18.0/${process.env.META_PHONE_NUMBER_ID}/messages`,
        { messaging_product: 'whatsapp', to: num, type: 'text', text: { body: message } },
        { headers: { Authorization: `Bearer ${process.env.META_ACCESS_TOKEN}` } }
      )
    }
    return true
  } catch (err) {
    console.error(`WhatsApp Error [${phone}]:`, err.response?.data?.message || err.message)
    return false
  }
}

// ── رسائل جاهزة
function msgDailyTask(userName, taskTitle, firstStep, appUrl) {
  return [
    `🌅 صباح الخير ${userName}`,
    ``,
    `مهمتك اليوم:`,
    `📋 *${taskTitle}*`,
    ``,
    `▶️ الخطوة الأولى:`,
    `${firstStep || 'راجع تفاصيل المهمة'}`,
    ``,
    `للتحديث: ${appUrl}`
  ].join('\n')
}

function msgOverdue(userName, taskTitle, daysLate) {
  return [
    `⚠️ تنبيه: مهمة متأخرة`,
    ``,
    `${userName}، المهمة التالية متأخرة *${daysLate} ${daysLate===1?'يوم':'أيام'}*:`,
    `📋 ${taskTitle}`,
    ``,
    `يرجى تحديث حالتها أو التواصل مع مديرك.`
  ].join('\n')
}

function msgHelpRequest(managerName, employeeName, taskTitle, issue) {
  return [
    `🆘 طلب مساعدة`,
    ``,
    `${managerName}،`,
    `الموظف *${employeeName}* يحتاج مساعدة في:`,
    `📋 ${taskTitle}`,
    ``,
    `المشكلة: ${issue}`
  ].join('\n')
}

function msgWeeklyReport(stats, byAxis) {
  const lines = [
    `📊 *التقرير الأسبوعي*`,
    `جمعية البر الخيرية بصبيا`,
    ``,
    `✅ أُنجز هذا الأسبوع: *${stats.done_this_week}*`,
    `🔄 جارٍ التنفيذ: *${stats.in_progress}*`,
    `⚠️ متأخر: *${stats.total_delayed}*`,
    `📅 مقرر الأسبوع القادم: *${stats.due_next_week}*`,
    `📈 الإنجاز الكلي: *${stats.overall_completion}%*`,
    ``,
    `أداء المحاور:`,
  ]
  byAxis.forEach(ax => {
    const rate = ax.rate || 0
    const bar = '█'.repeat(Math.floor(rate/10)) + '░'.repeat(10-Math.floor(rate/10))
    lines.push(`${ax.name}: ${rate}% ${bar}`)
  })
  return lines.join('\n')
}

function msgNoWeeklyPlan(userName, appUrl) {
  return [
    `📅 تذكير: لم تضع خطتك للأسبوع بعد`,
    ``,
    `${userName}، لم تحدد التزاماتك لهذا الأسبوع.`,
    `خصص 5 دقائق لتحديد ما ستُنجزه.`,
    ``,
    appUrl
  ].join('\n')
}

// ── إرسال التنبيهات اليومية (يُستدعى من n8n)
async function triggerDailyReminders() {
  const appUrl = process.env.APP_URL || 'https://plans.aqiltech.sa'
  const today = new Date()
  const todayDay = today.getDate()

  // المهام المستحقة اليوم
  const { rows: todayTasks } = await query(`
    SELECT t.title, t.first_step, t.task_type, t.fixed_day, t.due_date,
      u.name AS owner_name, u.phone AS owner_phone
    FROM tasks t
    JOIN users u ON t.owner_id = u.id
    WHERE t.status NOT IN ('done','cancelled')
      AND u.is_active = true
      AND u.phone IS NOT NULL
      AND (
        (t.task_type = 'fixed' AND t.fixed_day = $1)
        OR
        (t.task_type = 'flexible' AND t.due_date = CURRENT_DATE)
      )
  `, [todayDay])

  let sent = 0
  for (const t of todayTasks) {
    const msg = msgDailyTask(t.owner_name, t.title, t.first_step, appUrl)
    const ok = await sendWhatsApp(t.owner_phone, msg)
    if (ok) sent++
  }

  // المتأخرات
  const { rows: overdue } = await query(`
    SELECT t.id, t.title, t.task_type, t.fixed_day, t.due_date,
      u.name AS owner_name, u.phone AS owner_phone,
      CASE
        WHEN t.task_type='flexible' THEN CURRENT_DATE - t.due_date
        ELSE EXTRACT(DAY FROM NOW())::int - t.fixed_day
      END AS days_late
    FROM tasks t
    JOIN users u ON t.owner_id = u.id
    WHERE t.status NOT IN ('done','cancelled')
      AND u.is_active = true
      AND u.phone IS NOT NULL
      AND (
        (t.task_type='flexible' AND t.due_date < CURRENT_DATE)
        OR
        (t.task_type='fixed' AND t.fixed_day < EXTRACT(DAY FROM NOW())::int)
      )
  `)

  for (const t of overdue) {
    // تحقق: لم نرسل خلال 24 ساعة
    const { rows: existing } = await query(`
      SELECT id FROM notifications
      WHERE task_id=$1 AND type='overdue' AND sent_at > NOW()-INTERVAL '24 hours'
    `, [t.id])
    if (existing.length) continue

    const msg = msgOverdue(t.owner_name, t.title, t.days_late)
    const ok = await sendWhatsApp(t.owner_phone, msg)
    if (ok) {
      await query(`
        INSERT INTO notifications (task_id, type, message, is_sent, sent_at)
        VALUES ($1,'overdue',$2,true,NOW())
      `, [t.id, msg])
      sent++
    }
  }

  return { today_tasks: todayTasks.length, overdue: overdue.length, sent }
}

// ── تقرير أسبوعي (يُستدعى من n8n كل أحد)
async function triggerWeeklyReport() {
  const { rows: stats } = await query(`
    SELECT
      COUNT(*) FILTER (WHERE status='done' AND updated_at>=NOW()-INTERVAL '7 days') AS done_this_week,
      COUNT(*) FILTER (WHERE status='delayed') AS total_delayed,
      COUNT(*) FILTER (WHERE status='in_progress') AS in_progress,
      COUNT(*) FILTER (WHERE due_date BETWEEN NOW() AND NOW()+INTERVAL '7 days'
        AND status NOT IN ('done','cancelled')) AS due_next_week,
      ROUND(COUNT(*) FILTER (WHERE status='done')::numeric/NULLIF(COUNT(*),0)*100,1) AS overall_completion
    FROM tasks
  `)

  const { rows: byAxis } = await query(`
    SELECT ax.name, ax.color,
      COUNT(t.id) FILTER (WHERE t.status='done') AS done,
      COUNT(t.id) FILTER (WHERE t.status='delayed') AS delayed,
      COUNT(t.id) AS total,
      ROUND(COUNT(t.id) FILTER (WHERE t.status='done')::numeric/NULLIF(COUNT(t.id),0)*100,1) AS rate
    FROM axes ax
    LEFT JOIN initiatives ini ON ini.axis_id=ax.id
    LEFT JOIN tasks t ON t.initiative_id=ini.id
    GROUP BY ax.id, ax.name, ax.color
    ORDER BY ax.sort_order
  `)

  const msg = msgWeeklyReport(stats[0], byAxis)

  const { rows: managers } = await query(`
    SELECT name, phone FROM users
    WHERE role IN ('planning_manager','execution_manager')
    AND is_active=true AND phone IS NOT NULL
  `)

  let sent = 0
  for (const m of managers) {
    const ok = await sendWhatsApp(m.phone, msg)
    if (ok) sent++
  }

  return { recipients: sent, message: msg }
}

module.exports = {
  sendWhatsApp,
  triggerDailyReminders,
  triggerWeeklyReport,
  msgHelpRequest
}
