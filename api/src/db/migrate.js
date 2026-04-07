const { pool } = require('./index')

const migrations = [
  // ── 001: users
  `CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    phone VARCHAR(20) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'employee'
      CHECK (role IN ('admin','manager','employee')),
    department VARCHAR(100),
    is_active BOOLEAN DEFAULT true,
    last_login TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
  )`,

  // ── 002: axes
  `CREATE TABLE IF NOT EXISTS axes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(200) NOT NULL,
    priority VARCHAR(50) DEFAULT 'متوسطة'
      CHECK (priority IN ('قصوى','عالية','متوسطة','رقابي')),
    budget NUMERIC(15,2) DEFAULT 0,
    color VARCHAR(20) DEFAULT '#1A5C38',
    sort_order INT DEFAULT 0,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW()
  )`,

  // ── 003: initiatives
  `CREATE TABLE IF NOT EXISTS initiatives (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    axis_id UUID NOT NULL REFERENCES axes(id) ON DELETE CASCADE,
    name VARCHAR(300) NOT NULL,
    target VARCHAR(300),
    budget NUMERIC(15,2) DEFAULT 0,
    kpi_indicator VARCHAR(300),
    kpi_target VARCHAR(200),
    responsible_id UUID REFERENCES users(id) ON DELETE SET NULL,
    sort_order INT DEFAULT 0,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
  )`,

  // ── 004: activities
  `CREATE TABLE IF NOT EXISTS activities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    initiative_id UUID NOT NULL REFERENCES initiatives(id) ON DELETE CASCADE,
    owner_id UUID REFERENCES users(id) ON DELETE SET NULL,
    title VARCHAR(400) NOT NULL,
    first_step TEXT,
    success_measure TEXT,
    due_date DATE,
    recurrence VARCHAR(30) DEFAULT 'once'
      CHECK (recurrence IN ('once','weekly','monthly','quarterly','biannual','annual','on_demand')),
    status VARCHAR(30) DEFAULT 'pending'
      CHECK (status IN ('pending','in_progress','done','delayed','cancelled')),
    quarter VARCHAR(5),
    notes TEXT,
    sort_order INT DEFAULT 0,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
  )`,

  // ── 005: activity_logs
  `CREATE TABLE IF NOT EXISTS activity_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    activity_id UUID NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    old_status VARCHAR(30),
    new_status VARCHAR(30),
    note TEXT,
    attachment_url VARCHAR(500),
    created_at TIMESTAMP DEFAULT NOW()
  )`,

  // ── 006: kpi_readings
  `CREATE TABLE IF NOT EXISTS kpi_readings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    initiative_id UUID NOT NULL REFERENCES initiatives(id) ON DELETE CASCADE,
    recorded_by UUID REFERENCES users(id) ON DELETE SET NULL,
    period VARCHAR(20) NOT NULL,
    actual_value NUMERIC(15,2),
    target_value NUMERIC(15,2),
    notes TEXT,
    recorded_at TIMESTAMP DEFAULT NOW()
  )`,

  // ── 007: notifications
  `CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    activity_id UUID REFERENCES activities(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    type VARCHAR(50) NOT NULL
      CHECK (type IN ('reminder','overdue','weekly_report','kpi_alert','completion')),
    channel VARCHAR(20) DEFAULT 'whatsapp'
      CHECK (channel IN ('whatsapp','web','both')),
    message TEXT NOT NULL,
    is_sent BOOLEAN DEFAULT false,
    sent_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW()
  )`,

  // ── 008: report_snapshots
  `CREATE TABLE IF NOT EXISTS report_snapshots (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    period_label VARCHAR(50) NOT NULL,
    type VARCHAR(30) NOT NULL
      CHECK (type IN ('weekly','monthly','quarterly','annual')),
    data JSONB NOT NULL DEFAULT '{}',
    generated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    generated_at TIMESTAMP DEFAULT NOW()
  )`,

  // ── indexes للأداء
  `CREATE INDEX IF NOT EXISTS idx_activities_owner ON activities(owner_id)`,
  `CREATE INDEX IF NOT EXISTS idx_activities_status ON activities(status)`,
  `CREATE INDEX IF NOT EXISTS idx_activities_due_date ON activities(due_date)`,
  `CREATE INDEX IF NOT EXISTS idx_activity_logs_activity ON activity_logs(activity_id)`,
  `CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_notifications_unsent ON notifications(is_sent) WHERE is_sent = false`,
  `CREATE INDEX IF NOT EXISTS idx_kpi_readings_initiative ON kpi_readings(initiative_id)`,
]

async function migrate() {
  const client = await pool.connect()
  try {
    console.log('🔄 بدء تطبيق الـ migrations...')
    for (let i = 0; i < migrations.length; i++) {
      await client.query(migrations[i])
      console.log(`✅ Migration ${i + 1}/${migrations.length}`)
    }
    console.log('✅ تمت جميع الـ migrations بنجاح')
  } catch (err) {
    console.error('❌ خطأ في الـ migrations:', err.message)
    throw err
  } finally {
    client.release()
    await pool.end()
  }
}

migrate()
