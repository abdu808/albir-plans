# نظام متابعة الخطة التشغيلية 2026
## جمعية البر الخيرية بصبيا

---

## هيكل المشروع

```
albir-plans/
├── docker-compose.yml
└── api/
    ├── Dockerfile
    ├── package.json
    └── src/
        ├── index.js              ← نقطة الدخول
        ├── db/
        │   ├── index.js          ← اتصال قاعدة البيانات
        │   ├── migrate.js        ← إنشاء الجداول
        │   └── seed.js           ← البيانات الأولية
        ├── middleware/
        │   └── auth.js           ← التحقق من الهوية
        ├── routes/
        │   ├── auth.js           ← تسجيل الدخول
        │   ├── axes.js           ← المحاور والمبادرات
        │   ├── activities.js     ← الأنشطة
        │   ├── dashboard.js      ← لوحة المدير
        │   ├── users.js          ← إدارة المستخدمين
        │   └── notifications.js  ← التنبيهات
        └── services/
            └── whatsapp.js       ← خدمة الواتساب
```

---

## المتغيرات المطلوبة في Coolify

```env
DB_PASSWORD=كلمة_سر_قوية
JWT_SECRET=string_عشوائي_طويل_جداً
WEBHOOK_SECRET=سر_للـ_webhooks_من_n8n
WHATSAPP_PROVIDER=evolution
EVOLUTION_API_URL=https://your-evolution-url
EVOLUTION_API_KEY=your-key
EVOLUTION_INSTANCE=your-instance
```

---

## الـ API Endpoints

### المصادقة
| الطريقة | المسار | الوصف |
|---------|--------|-------|
| POST | /api/auth/login | تسجيل الدخول |
| GET | /api/auth/me | بيانات المستخدم الحالي |
| POST | /api/auth/change-password | تغيير كلمة المرور |

### المحاور والمبادرات
| الطريقة | المسار | الوصف |
|---------|--------|-------|
| GET | /api/axes | كل المحاور مع مبادراتها |
| POST | /api/axes | إنشاء محور (admin) |
| POST | /api/axes/:id/initiatives | إنشاء مبادرة |
| PUT | /api/axes/:axisId/initiatives/:iniId | تعديل مبادرة |

### الأنشطة
| الطريقة | المسار | الوصف |
|---------|--------|-------|
| GET | /api/activities | كل الأنشطة (مفلترة) |
| GET | /api/activities/my | مهام الموظف الحالي |
| GET | /api/activities/:id | تفاصيل نشاط مع السجل |
| POST | /api/activities | إنشاء نشاط |
| PUT | /api/activities/:id | تعديل نشاط |
| PATCH | /api/activities/:id/status | تحديث الحالة |

### لوحة المدير
| الطريقة | المسار | الوصف |
|---------|--------|-------|
| GET | /api/dashboard | اللوحة الشاملة |
| GET | /api/dashboard/weekly-report | التقرير الأسبوعي |

### التنبيهات (يُستدعى من n8n)
| الطريقة | المسار | الوصف |
|---------|--------|-------|
| POST | /api/notifications/trigger/reminders | تنبيهات يومية |
| POST | /api/notifications/trigger/weekly | تقرير أسبوعي |

---

## إعداد n8n

أنشئ workflow بـ Schedule Trigger:

**يومياً الساعة 8 صباحاً:**
```
POST https://plans.aqiltech.sa/api/notifications/trigger/reminders
Headers: x-webhook-secret: YOUR_WEBHOOK_SECRET
```

**كل أحد الساعة 7 صباحاً:**
```
POST https://plans.aqiltech.sa/api/notifications/trigger/weekly
Headers: x-webhook-secret: YOUR_WEBHOOK_SECRET
```
