require('dotenv').config()
const express = require('express')
const cors = require('cors')
const helmet = require('helmet')
const rateLimit = require('express-rate-limit')
const path = require('path')

const app = express()

app.use(helmet({ contentSecurityPolicy: false }))
app.use(cors({ origin: process.env.CORS_ORIGIN || '*', credentials: true }))

app.use('/api/auth/login', rateLimit({
  windowMs: 15 * 60 * 1000, max: 20,
  message: { error: 'محاولات كثيرة — حاول بعد 15 دقيقة' }
}))

app.use(express.json({ limit: '5mb' }))
app.use(express.urlencoded({ extended: true }))

const frontendDistPath = path.join(__dirname, '../frontend/dist')

console.log('📁 Frontend dist path:', frontendDistPath)

// static files
app.use('/uploads', express.static(path.join(__dirname, '../uploads')))
app.use(express.static(frontendDistPath))

// health
app.get('/health', (_, res) => res.json({
  status: 'ok',
  system: 'نظام متابعة الخطة التشغيلية v2',
  org: 'جمعية البر الخيرية بصبيا',
  frontend_path: frontendDistPath,
  time: new Date().toISOString()
}))

// routes
app.use('/api/auth',          require('./routes/auth'))
app.use('/api/axes',          require('./routes/axes'))
app.use('/api/tasks',         require('./routes/tasks'))
app.use('/api/dashboard',     require('./routes/dashboard'))
app.use('/api/users',         require('./routes/users'))
app.use('/api/notifications', require('./routes/notifications'))
app.use('/api/strategy',      require('./routes/strategy'))

// 404 API
app.use('/api/*', (_, res) => res.status(404).json({ error: 'المسار غير موجود' }))

// SPA fallback — serve index.html for all non-API routes
app.get('*', (req, res) => {
  const indexPath = path.join(frontendDistPath, 'index.html')
  res.sendFile(indexPath, (err) => {
    if (err) {
      console.error('❌ فشل تحميل index.html من:', indexPath, err.message)
      res.status(500).json({
        error: 'ملف الواجهة غير موجود',
        path: indexPath,
        hint: 'تأكد من بناء الفرونت إند قبل التشغيل'
      })
    }
  })
})

// error handler
app.use((err, req, res, next) => {
  console.error('Server Error:', err)
  res.status(500).json({ error: 'خطأ في الخادم' })
})

const PORT = process.env.PORT || 3000
app.listen(PORT, '0.0.0.0', () => {
  console.log(`✅ الخادم يعمل على المنفذ ${PORT}`)
  console.log(`🏥 الصحة: http://localhost:${PORT}/health`)
})
