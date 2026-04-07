require('dotenv').config()
const express = require('express')
const cors = require('cors')
const helmet = require('helmet')
const rateLimit = require('express-rate-limit')
const path = require('path')

const app = express()

// ── Security
//app.use(helmet())

app.use(helmet({
  contentSecurityPolicy: false,
}))
app.use(cors({
  origin: process.env.CORS_ORIGIN || '*',
  credentials: true
}))

// ── Rate limiting
app.use('/api/auth/login', rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { error: 'محاولات تسجيل دخول كثيرة — حاول بعد 15 دقيقة' }
}))

app.use(express.json({ limit: '5mb' }))
app.use(express.urlencoded({ extended: true }))

// ── Static files
app.use('/uploads', express.static(path.join(__dirname, '../uploads')))
app.use(express.static(path.join(__dirname, '../../frontend')))

// ── Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'نظام متابعة الخطة التشغيلية',
    org: 'جمعية البر الخيرية بصبيا',
    version: '1.0.0',
    timestamp: new Date().toISOString()
  })
})

// ── Routes
app.use('/api/auth',          require('./routes/auth'))
app.use('/api/axes',          require('./routes/axes'))
app.use('/api/activities',    require('./routes/activities'))
app.use('/api/dashboard',     require('./routes/dashboard'))
app.use('/api/users',         require('./routes/users'))
app.use('/api/notifications', require('./routes/notifications'))

// ── 404 API
app.use('/api/*', (req, res) => {
  res.status(404).json({ error: 'المسار غير موجود' })
})

// ── SPA fallback
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../../frontend/index.html'))
})

// ── Error handler
app.use((err, req, res, next) => {
  console.error('Server Error:', err)
  res.status(500).json({ error: 'خطأ في الخادم' })
})

const PORT = process.env.PORT || 3000
app.listen(PORT, '0.0.0.0', () => {
  console.log(`✅ الخادم يعمل على المنفذ ${PORT}`)
  console.log(`🏥 الصحة: http://localhost:${PORT}/health`)
  console.log(`📡 API:   http://localhost:${PORT}/api`)
})
