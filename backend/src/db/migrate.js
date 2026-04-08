const { pool } = require('./index')
const fs = require('fs')
const path = require('path')

async function migrate() {
  const client = await pool.connect()
  try {
    console.log('🔄 تطبيق migrations...')
    const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8')
    const statements = sql.split(';').map(s => s.trim()).filter(s => s.length > 0)
    for (let i = 0; i < statements.length; i++) {
      await client.query(statements[i])
      process.stdout.write(`✅ ${i + 1}/${statements.length}\r`)
    }
    console.log('\n✅ تمت جميع الـ migrations بنجاح')
  } catch (err) {
    console.error('❌ خطأ:', err.message)
    throw err
  } finally {
    client.release()
    await pool.end()
  }
}

migrate()
