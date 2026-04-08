const { pool } = require('./index')
const bcrypt = require('bcryptjs')

async function seed() {
  const client = await pool.connect()
  try {
    console.log('🌱 إدخال البيانات الأولية...')

    // ── المستخدمون
    const h1 = await bcrypt.hash('Admin@2026', 10)
    const h2 = await bcrypt.hash('Manager@2026', 10)
    const h3 = await bcrypt.hash('Staff@2026', 10)

    const usersResult = await client.query(`
      INSERT INTO users (name, phone, password_hash, role, department) VALUES
        ('المدير التنفيذي',          '0500000001', $1, 'planning_manager',   'الإدارة العليا'),
        ('مدير متابعة التنفيذ',      '0500000002', $2, 'execution_manager',  'العمليات'),
        ('موظف الكفالات',            '0500000003', $3, 'employee',           'الرعاية الاجتماعية'),
        ('موظف الرعاية',             '0500000004', $3, 'employee',           'الرعاية الاجتماعية'),
        ('موظف التمكين',             '0500000005', $3, 'employee',           'التمكين'),
        ('موظف تنمية الموارد',       '0500000006', $3, 'employee',           'الموارد المالية'),
        ('المحاسب',                  '0500000007', $3, 'employee',           'المالية'),
        ('موظف الجودة',              '0500000008', $3, 'employee',           'التميز المؤسسي'),
        ('موظف الاتصال',             '0500000009', $3, 'employee',           'الاتصال المؤسسي'),
        ('موظف الاستثمار',           '0500000010', $3, 'employee',           'الأصول')
      ON CONFLICT (phone) DO NOTHING
      RETURNING id, name, role
    `, [h1, h2, h3])

    const users = {}
    usersResult.rows.forEach(u => { users[u.name] = u.id })
    console.log(`✅ ${usersResult.rows.length} مستخدم`)

    // ── الخطط الاستراتيجية والتشغيلية
    const stratPlan = await client.query(`
      INSERT INTO strategic_plans (name, vision, start_year, end_year, status)
      VALUES ('الخطة الاستراتيجية', 'الريادة في العمل الخيري والتنموي', 2026, 2030, 'active')
      RETURNING id
    `)
    const s_id = stratPlan.rows[0].id

    const stratGoal = await client.query(`
      INSERT INTO strategic_goals (strategic_plan_id, name, description)
      VALUES ($1, 'بناء نموذج مستدام', 'بناء منظومة عمل مؤسسي مستدام يعزز الأثر والموثوقية')
      RETURNING id
    `, [s_id])
    const sg_id = stratGoal.rows[0].id

    const opPlan = await client.query(`
      INSERT INTO operational_plans (strategic_plan_id, name, year, status)
      VALUES ($1, 'خطة 2026 التأسيسية', 2026, 'active')
      RETURNING id
    `, [s_id])
    const op_id = opPlan.rows[0].id

    console.log(`✅ الخطة الاستراتيجية والتشغيلية تم إنشاؤها`)

    // ── المحاور
    const axesResult = await client.query(`
      INSERT INTO axes (operational_plan_id, name, priority, budget, color, sort_order) VALUES
        ($1, 'الرعاية المعيشية والإغاثة',   'critical',  7678000, '#C0392B', 1),
        ($1, 'التمكين والتنمية',             'high',       847500, '#2E7D32', 2),
        ($1, 'تنمية الموارد المالية',        'medium',     474000, '#B8860B', 3),
        ($1, 'تنمية الأصول والاستثمارات',   'medium',     270000, '#1B3A6B', 4),
        ($1, 'الإدارة المالية والامتثال',    'oversight',   84000, '#004D40', 5),
        ($1, 'التميز المؤسسي والجودة',       'high',       165000, '#4A148C', 6),
        ($1, 'الاتصال المؤسسي والتطوع',     'medium',     255600, '#37474F', 7)
      RETURNING id, name
    `, [op_id]) // Removed ON CONFLICT DO NOTHING to avoid postgres error without constraint

    const axes = {}
    axesResult.rows.forEach(a => { axes[a.name] = a.id })
    console.log(`✅ ${axesResult.rows.length} محور`)

    // ── مبادرات المحور الأول مع المسؤولين
    const ini1 = await client.query(`
      INSERT INTO initiatives
        (axis_id, strategic_goal_id, name, target_desc, budget, kpi_name, kpi_target_value, kpi_unit, responsible_id, sort_order)
      VALUES
        ($1,$4,'الكفالة النقدية للأيتام','870 يتيم شهرياً',2088000,'عدد المستفيدين',870,'يتيم/شهر',$2,1),
        ($1,$4,'الحقيبة المدرسية للأيتام','500 مستفيد',75000,'عدد المستفيدين',500,'مستفيد',$2,2),
        ($1,$4,'البرامج الاجتماعية والترفيهية','4 برامج سنوياً',30000,'عدد البرامج',4,'برنامج',$2,3),
        ($1,$4,'كسوة العيد للأيتام','955 مستفيد',191000,'عدد المستفيدين',955,'مستفيد',$2,4),
        ($1,$4,'كفالة الأسر النقدية','50 أسرة شهرياً',25000,'عدد الأسر',50,'أسرة/شهر',$3,5),
        ($1,$4,'السلة الغذائية الشهرية','1500 أسرة شهرياً',3600000,'عدد الأسر',1500,'أسرة/شهر',$3,6),
        ($1,$4,'سداد الإيجارات','50 أسرة - 4 دفعات',750000,'عدد الأسر',50,'أسرة',$3,7),
        ($1,$4,'تأثيث وأجهزة كهربائية','250 أسرة',525000,'عدد الأسر',250,'أسرة',$3,8),
        ($1,$4,'المساعدات الموسمية','100 مستفيد',100000,'عدد المستفيدين',100,'مستفيد',$3,9),
        ($1,$4,'الحالات الطارئة والإغاثة','100 حالة سنوياً',150000,'عدد الحالات',100,'حالة',$3,10),
        ($1,$4,'إيصال الدعم للأسر العاجزة','100% توصيل',144000,'نسبة التوصيل',100,'%',$3,11)
      RETURNING id, name
    `, [
      axes['الرعاية المعيشية والإغاثة'],
      users['موظف الكفالات'],
      users['موظف الرعاية'],
      sg_id
    ])
    console.log(`✅ ${ini1.rows.length} مبادرة — المحور الأول`)

    // ── مبادرات المحور الثاني
    const ini2 = await client.query(`
      INSERT INTO initiatives
        (axis_id, strategic_goal_id, name, target_desc, budget, kpi_name, kpi_target_value, kpi_unit, responsible_id, sort_order)
      VALUES
        ($1,$3,'التدريب والتأهيل لسوق العمل','350 شاباً وفتاةً',647500,'عدد المتدربين',350,'مستفيد',$2,1),
        ($1,$3,'تمويل المشاريع الصغيرة والريادية','15 مشروعاً',180000,'عدد المشاريع',15,'مشروع',$2,2),
        ($1,$3,'برنامج التوظيف','20 فرصة وظيفية',20000,'عدد الفرص',20,'فرصة',$2,3),
        ($1,$3,'المنح الأكاديمية للمبدعين','10 منح',50000,'عدد المنح',10,'منحة',$2,4),
        ($1,$3,'تطوير برامج التمكين','مراجعة ربعية',20000,'نسبة الإنجاز',100,'%',$2,5)
      RETURNING id, name
    `, [axes['التمكين والتنمية'], users['موظف التمكين'], sg_id])
    console.log(`✅ ${ini2.rows.length} مبادرة — المحور الثاني`)

    // ── مبادرات المحور الخامس (الإدارة المالية) — مثال على المهام المقيّدة
    const ini5 = await client.query(`
      INSERT INTO initiatives
        (axis_id, strategic_goal_id, name, target_desc, budget, kpi_name, kpi_target_value, kpi_unit, responsible_id, sort_order)
      VALUES
        ($1,$3,'الامتثال الزكوي والضريبي ZATCA','100% التزام',40000,'نسبة الالتزام',100,'%',$2,1),
        ($1,$3,'الإقفال المالي الشهري','≤5 أيام عمل',0,'مدة الإقفال',5,'أيام',$2,2),
        ($1,$3,'كفاءة الإنفاق الإداري','≤15%',0,'نسبة المصاريف الإدارية',15,'%',$2,3),
        ($1,$3,'اجتماع المراجعة الشهرية','12 اجتماعاً',24000,'عدد الاجتماعات',12,'اجتماع',$2,4),
        ($1,$3,'ترشيد الإنفاق','5% وفر',20000,'نسبة الترشيد',5,'%',$2,5)
      RETURNING id, name
    `, [axes['الإدارة المالية والامتثال'], users['المحاسب'], sg_id])
    console.log(`✅ ${ini5.rows.length} مبادرة — المحور الخامس`)

    // ── مهام نموذجية — ثابتة ومرنة
    // نجلب معرفات المبادرات
    const { rows: allIni } = await client.query('SELECT id, name FROM initiatives')
    const iniMap = {}
    allIni.forEach(i => { iniMap[i.name] = i.id })

    const tasksData = [
      {
        initiative: 'الإقفال المالي الشهري',
        owner: users['المحاسب'],
        title: 'إعداد الإقفال المالي الشهري',
        first_step: 'جمع مستندات الشهر من جميع الأقسام',
        success_measure: 'إقفال معتمد خلال 5 أيام عمل',
        task_type: 'fixed', fixed_day: 1, recurrence: 'monthly',
        status: 'pending'
      },
      {
        initiative: 'الامتثال الزكوي والضريبي ZATCA',
        owner: users['المحاسب'],
        title: 'رفع التقرير الضريبي الربعي',
        first_step: 'جمع بيانات الربع من النظام المالي',
        success_measure: 'رفع قبل الموعد النظامي بـ 3 أيام',
        task_type: 'fixed', fixed_day: 25, recurrence: 'quarterly',
        status: 'pending'
      },
      {
        initiative: 'اجتماع المراجعة الشهرية',
        owner: users['مدير متابعة التنفيذ'],
        title: 'تحضير وعقد اجتماع المراجعة الشهرية',
        first_step: 'إرسال أجندة الاجتماع لرؤساء الأقسام',
        success_measure: 'اجتماع منعقد ومحضر موثّق في يومه',
        task_type: 'fixed', fixed_day: 28, recurrence: 'monthly',
        status: 'pending'
      },
      {
        initiative: 'التدريب والتأهيل لسوق العمل',
        owner: users['موظف التمكين'],
        title: 'التواصل مع جهات التدريب وإبرام الشراكات',
        first_step: 'إعداد قائمة بالجهات التدريبية المعتمدة في المنطقة',
        success_measure: 'اتفاقية موقّعة مع جهة تدريب قبل مارس',
        task_type: 'flexible', due_date: '2026-03-01', recurrence: 'once',
        status: 'pending'
      }
    ]

    let taskCount = 0
    for (const t of tasksData) {
      const iniId = iniMap[t.initiative]
      if (!iniId) continue
      await client.query(`
        INSERT INTO tasks
          (initiative_id, owner_id, title, first_step, success_measure,
           task_type, fixed_day, recurrence, due_date, status)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
      `, [iniId, t.owner, t.title, t.first_step, t.success_measure,
          t.task_type, t.fixed_day||null, t.recurrence, t.due_date||null, t.status])
      taskCount++
    }
    console.log(`✅ ${taskCount} مهمة`)

    console.log('\n✅ اكتملت البيانات الأولية مضافاً لها الهيكل الاستراتيجي الجديد')
    console.log('━'.repeat(40))

  } catch (err) {
    console.error('❌ خطأ:', err.message)
    throw err
  } finally {
    client.release()
    await pool.end()
  }
}

seed()
