#!/bin/sh
set -e

echo "⏳ انتظار قاعدة البيانات..."
until node -e "require('./src/db').pool.query('SELECT 1').then(()=>process.exit(0)).catch(()=>process.exit(1))" 2>/dev/null; do
  echo "  ⏳ قاعدة البيانات غير جاهزة بعد..."
  sleep 2
done
echo "✅ قاعدة البيانات جاهزة"

# تطبيق migrate فقط إذا لم تكن الجداول موجودة
TABLE_EXISTS=$(node -e "
const {pool} = require('./src/db');
pool.query(\"SELECT to_regclass('public.users')\")
  .then(r => { console.log(r.rows[0].to_regclass ? 'yes' : 'no'); pool.end(); })
  .catch(() => { console.log('no'); pool.end(); })
" 2>/dev/null || echo "no")

if [ "$TABLE_EXISTS" = "no" ]; then
  echo "🔄 تطبيق schema..."
  node src/db/migrate.js
  echo "🌱 إدخال البيانات الأولية..."
  node src/db/seed.js
else
  echo "✅ قاعدة البيانات موجودة — تخطي migrate"
fi

echo "🚀 تشغيل الخادم..."
exec node src/index.js
