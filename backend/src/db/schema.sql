-- ══════════════════════════════════════════════════════════
-- نظام الإدارة الاستراتيجية والتشغيلية الموحد
-- ══════════════════════════════════════════════════════════

DROP SCHEMA public CASCADE;
CREATE SCHEMA public;

-- ── المستخدمون
CREATE TABLE IF NOT EXISTS users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          VARCHAR(100) NOT NULL,
  phone         VARCHAR(20)  UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role          VARCHAR(20)  NOT NULL DEFAULT 'employee'
                CHECK (role IN ('planning_manager','execution_manager','employee')),
  department    VARCHAR(100),
  is_active     BOOLEAN DEFAULT true,
  last_login    TIMESTAMP,
  created_at    TIMESTAMP DEFAULT NOW(),
  updated_at    TIMESTAMP DEFAULT NOW()
);

-- ── الخطط الاستراتيجية (Strategic Plans)
CREATE TABLE IF NOT EXISTS strategic_plans (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        VARCHAR(200) NOT NULL,
  vision      TEXT,
  start_year  INT,
  end_year    INT,
  status      VARCHAR(20) DEFAULT 'draft' CHECK (status IN ('draft','active','completed')),
  created_at  TIMESTAMP DEFAULT NOW()
);

-- ── الركائز/الأهداف الاستراتيجية (Strategic Goals)
CREATE TABLE IF NOT EXISTS strategic_goals (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  strategic_plan_id UUID NOT NULL REFERENCES strategic_plans(id) ON DELETE CASCADE,
  name              VARCHAR(300) NOT NULL,
  description       TEXT,
  sort_order        INT DEFAULT 0,
  created_at        TIMESTAMP DEFAULT NOW()
);

-- ── الخطط التشغيلية (Operational Plans)
CREATE TABLE IF NOT EXISTS operational_plans (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  strategic_plan_id UUID REFERENCES strategic_plans(id) ON DELETE CASCADE,
  name              VARCHAR(200) NOT NULL, -- e.g. "خطة 2026"
  year              INT NOT NULL,
  status            VARCHAR(20) DEFAULT 'draft' CHECK (status IN ('draft','active','completed')),
  created_at        TIMESTAMP DEFAULT NOW()
);

-- ── المحاور التشغيلية
CREATE TABLE IF NOT EXISTS axes (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  operational_plan_id UUID NOT NULL REFERENCES operational_plans(id) ON DELETE CASCADE,
  name                VARCHAR(200) NOT NULL,
  priority            VARCHAR(20)  NOT NULL DEFAULT 'medium'
                      CHECK (priority IN ('critical','high','medium','oversight')),
  budget              NUMERIC(15,2) DEFAULT 0,
  color               VARCHAR(20)   DEFAULT '#1A5C38',
  sort_order          INT DEFAULT 0,
  is_active           BOOLEAN DEFAULT true,
  created_at          TIMESTAMP DEFAULT NOW()
);

-- ── المبادرات
CREATE TABLE IF NOT EXISTS initiatives (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  axis_id          UUID NOT NULL REFERENCES axes(id) ON DELETE CASCADE,
  strategic_goal_id UUID REFERENCES strategic_goals(id) ON DELETE SET NULL,
  name             VARCHAR(300) NOT NULL,
  target_desc      VARCHAR(300),
  budget           NUMERIC(15,2) DEFAULT 0,
  kpi_name         VARCHAR(300),
  kpi_target_value NUMERIC(15,2),
  kpi_unit         VARCHAR(50),
  responsible_id   UUID REFERENCES users(id) ON DELETE SET NULL,
  sort_order       INT DEFAULT 0,
  is_active        BOOLEAN DEFAULT true,
  created_at       TIMESTAMP DEFAULT NOW(),
  updated_at       TIMESTAMP DEFAULT NOW()
);

-- ── تصنيفات وعلامات (Tags) لرؤية 2030 وما شابه
CREATE TABLE IF NOT EXISTS tags (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        VARCHAR(100) NOT NULL UNIQUE,
  color       VARCHAR(20) DEFAULT '#000000'
);

CREATE TABLE IF NOT EXISTS initiative_tags (
  initiative_id UUID REFERENCES initiatives(id) ON DELETE CASCADE,
  tag_id        UUID REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (initiative_id, tag_id)
);

-- ── المهام
-- النوع: fixed = موعد ثابت لا يتغير | flexible = الموظف يخطط متى يشاء
CREATE TABLE IF NOT EXISTS tasks (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  initiative_id   UUID NOT NULL REFERENCES initiatives(id) ON DELETE CASCADE,
  owner_id        UUID REFERENCES users(id) ON DELETE SET NULL,
  title           VARCHAR(400) NOT NULL,
  description     TEXT,
  first_step      TEXT,
  success_measure TEXT,
  task_type       VARCHAR(20) NOT NULL DEFAULT 'flexible'
                  CHECK (task_type IN ('fixed','flexible')),
  -- للمهام الثابتة
  fixed_day       INT,          -- يوم الشهر (1-31) أو NULL
  fixed_month     INT,          -- شهر محدد أو NULL (للمهام السنوية)
  recurrence      VARCHAR(30)   DEFAULT 'once'
                  CHECK (recurrence IN ('once','weekly','monthly','quarterly','biannual','annual','on_demand')),
  -- للمهام المرنة
  due_date        DATE,
  -- الحالة
  status          VARCHAR(20)   DEFAULT 'pending'
                  CHECK (status IN ('pending','planned','in_progress','done','delayed','cancelled')),
  quarter         VARCHAR(5),
  sort_order      INT DEFAULT 0,
  created_at      TIMESTAMP DEFAULT NOW(),
  updated_at      TIMESTAMP DEFAULT NOW()
);

-- ── مصفوفة المخاطر (Risks)
CREATE TABLE IF NOT EXISTS risks (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  operational_plan_id UUID NOT NULL REFERENCES operational_plans(id) ON DELETE CASCADE,
  initiative_id       UUID REFERENCES initiatives(id) ON DELETE CASCADE,
  title               VARCHAR(300) NOT NULL,
  probability         VARCHAR(20) CHECK (probability IN ('low','medium','high')),
  impact              VARCHAR(20) CHECK (impact IN ('low','medium','high')),
  mitigation_plan     TEXT,
  owner_id            UUID REFERENCES users(id) ON DELETE SET NULL,
  status              VARCHAR(20) DEFAULT 'identified' CHECK (status IN ('identified','mitigated','occurred','closed')),
  created_at          TIMESTAMP DEFAULT NOW()
);

-- ── موازنة الإيرادات (Revenues Targets)
CREATE TABLE IF NOT EXISTS revenues_targets (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  operational_plan_id UUID NOT NULL REFERENCES operational_plans(id) ON DELETE CASCADE,
  source_name         VARCHAR(200) NOT NULL,
  target_amount       NUMERIC(15,2) NOT NULL,
  achieved_amount     NUMERIC(15,2) DEFAULT 0,
  quarter             VARCHAR(5),
  created_at          TIMESTAMP DEFAULT NOW()
);

-- ── خطة الموظف الأسبوعية
-- الموظف يختار ما سيُنجزه هذا الأسبوع
CREATE TABLE IF NOT EXISTS weekly_plans (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  task_id     UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  week_start  DATE NOT NULL,  -- أول يوم في الأسبوع (الأحد)
  commitment  TEXT,           -- ما التزم به الموظف تحديداً
  planned_at  TIMESTAMP DEFAULT NOW(),
  UNIQUE(user_id, task_id, week_start)
);

-- ── سجل تحديثات المهام (تراكمي - لا شيء يُحذف)
CREATE TABLE IF NOT EXISTS task_logs (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id       UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  user_id       UUID REFERENCES users(id) ON DELETE SET NULL,
  old_status    VARCHAR(20),
  new_status    VARCHAR(20),
  note          TEXT,
  actual_value  NUMERIC(15,2),  -- القيمة الفعلية للمؤشر عند الإنجاز
  attachment_url VARCHAR(500),
  created_at    TIMESTAMP DEFAULT NOW()
);

-- ── قراءات المؤشرات (الأثر الفعلي)
CREATE TABLE IF NOT EXISTS kpi_readings (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  initiative_id   UUID NOT NULL REFERENCES initiatives(id) ON DELETE CASCADE,
  recorded_by     UUID REFERENCES users(id) ON DELETE SET NULL,
  period          VARCHAR(20) NOT NULL,  -- 2026-Q1, 2026-03, إلخ
  actual_value    NUMERIC(15,2) NOT NULL,
  target_value    NUMERIC(15,2),
  achievement_pct NUMERIC(5,2) GENERATED ALWAYS AS (
    CASE WHEN target_value > 0
    THEN ROUND((actual_value / target_value * 100), 2)
    ELSE NULL END
  ) STORED,
  notes           TEXT,
  recorded_at     TIMESTAMP DEFAULT NOW()
);

-- ── التنبيهات
CREATE TABLE IF NOT EXISTS notifications (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID REFERENCES users(id) ON DELETE CASCADE,
  task_id     UUID REFERENCES tasks(id) ON DELETE CASCADE,
  type        VARCHAR(30) NOT NULL
              CHECK (type IN ('reminder','overdue','weekly_summary','kpi_alert','help_request','achievement')),
  message     TEXT NOT NULL,
  channel     VARCHAR(20) DEFAULT 'whatsapp'
              CHECK (channel IN ('whatsapp','web','both')),
  is_sent     BOOLEAN DEFAULT false,
  is_read     BOOLEAN DEFAULT false,
  sent_at     TIMESTAMP,
  created_at  TIMESTAMP DEFAULT NOW()
);

-- ── طلبات المساعدة
CREATE TABLE IF NOT EXISTS help_requests (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id     UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  manager_id  UUID REFERENCES users(id) ON DELETE SET NULL,
  issue       TEXT NOT NULL,
  resolution  TEXT,
  status      VARCHAR(20) DEFAULT 'open'
              CHECK (status IN ('open','in_review','resolved')),
  created_at  TIMESTAMP DEFAULT NOW(),
  resolved_at TIMESTAMP
);

-- ══ Indexes ══
CREATE INDEX IF NOT EXISTS idx_tasks_owner      ON tasks(owner_id);
CREATE INDEX IF NOT EXISTS idx_tasks_status     ON tasks(status);
CREATE INDEX IF NOT EXISTS idx_tasks_type       ON tasks(task_type);
CREATE INDEX IF NOT EXISTS idx_tasks_due        ON tasks(due_date);
CREATE INDEX IF NOT EXISTS idx_task_logs_task   ON task_logs(task_id);
CREATE INDEX IF NOT EXISTS idx_task_logs_date   ON task_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_weekly_plans_user ON weekly_plans(user_id, week_start);
CREATE INDEX IF NOT EXISTS idx_notif_user       ON notifications(user_id, is_sent);
CREATE INDEX IF NOT EXISTS idx_kpi_initiative   ON kpi_readings(initiative_id);
