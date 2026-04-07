const axios = require('axios')

const provider = process.env.WHATSAPP_PROVIDER || 'evolution'

async function sendWhatsApp(phone, message) {
  const cleaned = phone.replace(/\D/g, '').replace(/^0/, '966')

  try {
    if (provider === 'evolution') {
      await axios.post(
        `${process.env.EVOLUTION_API_URL}/message/sendText/${process.env.EVOLUTION_INSTANCE}`,
        { number: cleaned, text: message },
        { headers: { apikey: process.env.EVOLUTION_API_KEY } }
      )
    } else if (provider === '4jawaly') {
      await axios.post('https://api-v3.4jawaly.com/api/v1/account/area/sms/send', {
        messages: [{ text: message, numbers: [cleaned] }]
      }, {
        headers: {
          'x-api-key': process.env.JAWALY_API_KEY,
          'x-api-secret': process.env.JAWALY_API_SECRET,
        }
      })
    } else if (provider === 'meta') {
      await axios.post(
        `https://graph.facebook.com/v18.0/${process.env.META_PHONE_NUMBER_ID}/messages`,
        {
          messaging_product: 'whatsapp',
          to: cleaned,
          type: 'text',
          text: { body: message }
        },
        { headers: { Authorization: `Bearer ${process.env.META_ACCESS_TOKEN}` } }
      )
    }
    return true
  } catch (err) {
    console.error(`❌ فشل إرسال الواتساب لـ ${phone}:`, err.response?.data || err.message)
    return false
  }
}

// ─── رسائل جاهزة ───────────────────────────────────

function buildReminderMessage(user, activity, initiative, axis) {
  return `🔔 *تذكير بمهمة قادمة*\n\nالسلام عليكم ${user.name}،\n\n` +
    `لديك نشاط مقرر غداً:\n` +
    `📋 *${activity.title}*\n` +
    `📁 المبادرة: ${initiative}\n` +
    `🎯 المحور: ${axis}\n\n` +
    `الخطوة الأولى:\n▶️ ${activity.first_step || 'راجع تفاصيل المهمة'}\n\n` +
    `للتحديث: ${process.env.APP_URL || 'https://plans.aqiltech.sa'}`
}

function buildOverdueMessage(user, activity, daysLate) {
  return `⚠️ *تنبيه: مهمة متأخرة*\n\nالسلام عليكم ${user.name}،\n\n` +
    `المهمة التالية متأخرة ${daysLate} ${daysLate === 1 ? 'يوم' : 'أيام'}:\n` +
    `📋 *${activity.title}*\n\n` +
    `يرجى تحديث حالتها أو التواصل مع مديرك.\n` +
    `${process.env.APP_URL || 'https://plans.aqiltech.sa'}`
}

function buildWeeklyReport(managerName, stats) {
  const lines = [
    `📊 *التقرير الأسبوعي — جمعية البر الخيرية بصبيا*`,
    ``,
    `الأحد ${new Date().toLocaleDateString('ar-SA')}`,
    ``,
    `✅ أُنجز هذا الأسبوع: *${stats.done_this_week}* نشاط`,
    `🔄 جارٍ التنفيذ: *${stats.total_in_progress}* نشاط`,
    `⚠️ متأخر: *${stats.total_delayed}* نشاط`,
    `📅 مقرر الأسبوع القادم: *${stats.due_next_week}* نشاط`,
    ``,
    `لمزيد من التفاصيل:`,
    `${process.env.APP_URL || 'https://plans.aqiltech.sa'}`,
  ]
  return lines.join('\n')
}

module.exports = { sendWhatsApp, buildReminderMessage, buildOverdueMessage, buildWeeklyReport }
