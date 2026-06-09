import Database from 'better-sqlite3'
import path from 'path'
import { app } from 'electron'
import fs from 'fs'

let db: Database.Database | null = null

export function getDb(): Database.Database {
  if (!db) {
    throw new Error('Database not initialized')
  }
  return db
}

export function initializeDatabase() {
  const userDataPath = app.getPath('userData')
  const dbPath = path.join(userDataPath, 'fleet_safety.db')

  db = new Database(dbPath)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')

  createTables()
  migrateDatabase()
  seedInitialData()
}

function migrateDatabase() {
  if (!db) return
  const columns = db.prepare("PRAGMA table_info(training_plans)").all() as any[]
  const hasBatchNo = columns.some(c => c.name === 'batch_no')
  if (!hasBatchNo) {
    db.prepare('ALTER TABLE training_plans ADD COLUMN batch_no TEXT').run()
    console.log('[DB Migration] Added batch_no column to training_plans')
  }
}

function createTables() {
  const sql = `
    CREATE TABLE IF NOT EXISTS drivers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      employee_no TEXT UNIQUE,
      phone TEXT,
      license_type TEXT,
      license_no TEXT,
      license_expiry TEXT,
      qualification_expiry TEXT,
      health_check_date TEXT,
      health_check_expiry TEXT,
      status TEXT DEFAULT 'active',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS driver_violations (
      id TEXT PRIMARY KEY,
      driver_id TEXT NOT NULL,
      violation_date TEXT NOT NULL,
      violation_type TEXT,
      description TEXT,
      points INTEGER DEFAULT 0,
      fine REAL DEFAULT 0,
      FOREIGN KEY (driver_id) REFERENCES drivers(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS training_courses (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      type TEXT,
      category TEXT,
      content_type TEXT DEFAULT 'video',
      description TEXT,
      duration INTEGER DEFAULT 0,
      video_url TEXT,
      document_content TEXT,
      questions TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS training_plans (
      id TEXT PRIMARY KEY,
      course_id TEXT NOT NULL,
      route TEXT,
      vehicle_type TEXT,
      plan_date TEXT NOT NULL,
      plan_time TEXT,
      location TEXT,
      status TEXT DEFAULT 'pending',
      reminder_enabled INTEGER DEFAULT 1,
      batch_no TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (course_id) REFERENCES training_courses(id)
    );

    CREATE TABLE IF NOT EXISTS training_attendance (
      id TEXT PRIMARY KEY,
      plan_id TEXT NOT NULL,
      driver_id TEXT NOT NULL,
      check_in_time TEXT,
      status TEXT DEFAULT 'pending',
      FOREIGN KEY (plan_id) REFERENCES training_plans(id) ON DELETE CASCADE,
      FOREIGN KEY (driver_id) REFERENCES drivers(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS learning_progress (
      id TEXT PRIMARY KEY,
      course_id TEXT NOT NULL,
      driver_id TEXT NOT NULL,
      progress INTEGER DEFAULT 0,
      last_position INTEGER DEFAULT 0,
      completed INTEGER DEFAULT 0,
      completed_at TEXT,
      FOREIGN KEY (course_id) REFERENCES training_courses(id) ON DELETE CASCADE,
      FOREIGN KEY (driver_id) REFERENCES drivers(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS exams (
      id TEXT PRIMARY KEY,
      course_id TEXT NOT NULL,
      title TEXT NOT NULL,
      questions TEXT,
      pass_score INTEGER DEFAULT 60,
      duration INTEGER DEFAULT 60,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (course_id) REFERENCES training_courses(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS exam_results (
      id TEXT PRIMARY KEY,
      exam_id TEXT NOT NULL,
      driver_id TEXT NOT NULL,
      score INTEGER DEFAULT 0,
      passed INTEGER DEFAULT 0,
      answers TEXT,
      wrong_answers TEXT,
      completed_at TEXT,
      certificate_no TEXT,
      FOREIGN KEY (exam_id) REFERENCES exams(id) ON DELETE CASCADE,
      FOREIGN KEY (driver_id) REFERENCES drivers(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS incidents (
      id TEXT PRIMARY KEY,
      incident_date TEXT NOT NULL,
      incident_time TEXT,
      location TEXT,
      route TEXT,
      vehicle_no TEXT,
      driver_id TEXT,
      type TEXT,
      severity TEXT,
      description TEXT,
      video_path TEXT,
      status TEXT DEFAULT 'pending',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (driver_id) REFERENCES drivers(id)
    );

    CREATE TABLE IF NOT EXISTS risk_points (
      id TEXT PRIMARY KEY,
      incident_id TEXT NOT NULL,
      timestamp TEXT,
      description TEXT,
      category TEXT,
      severity TEXT,
      FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS corrective_tasks (
      id TEXT PRIMARY KEY,
      incident_id TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      assignee TEXT,
      due_date TEXT,
      status TEXT DEFAULT 'pending',
      completed_at TEXT,
      FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS vehicles (
      id TEXT PRIMARY KEY,
      plate_no TEXT UNIQUE NOT NULL,
      vehicle_type TEXT,
      route TEXT,
      status TEXT DEFAULT 'active'
    );
  `

  db!.exec(sql)
}

function seedInitialData() {
  const driverCount = db!.prepare('SELECT COUNT(*) as count FROM drivers').get() as any
  if (driverCount.count > 0) return

  const insertDriver = db!.prepare(
    'INSERT INTO drivers (id, name, employee_no, phone, license_type, license_no, license_expiry, qualification_expiry, health_check_date, health_check_expiry) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  )
  const insertViolation = db!.prepare(
    'INSERT INTO driver_violations (id, driver_id, violation_date, violation_type, description, points, fine) VALUES (?, ?, ?, ?, ?, ?, ?)'
  )
  const insertCourse = db!.prepare(
    'INSERT INTO training_courses (id, title, type, category, content_type, description, duration, video_url, document_content, questions) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  )
  const insertExam = db!.prepare(
    'INSERT INTO exams (id, course_id, title, questions, pass_score, duration) VALUES (?, ?, ?, ?, ?, ?)'
  )
  const insertPlan = db!.prepare(
    'INSERT INTO training_plans (id, course_id, route, vehicle_type, plan_date, plan_time, location, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  )
  const insertVehicle = db!.prepare(
    'INSERT INTO vehicles (id, plate_no, vehicle_type, route, status) VALUES (?, ?, ?, ?, ?)'
  )
  const insertIncident = db!.prepare(
    'INSERT INTO incidents (id, incident_date, incident_time, location, route, vehicle_no, driver_id, type, severity, description, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  )
  const insertTask = db!.prepare(
    'INSERT INTO corrective_tasks (id, incident_id, title, description, assignee, due_date, status) VALUES (?, ?, ?, ?, ?, ?, ?)'
  )

  const drivers = [
    { id: 'D001', name: '张建国', employee_no: 'DR2024001', phone: '13800138001', license_type: 'A1', license_no: '110101198001011234', license_expiry: '2028-06-15', qualification_expiry: '2026-12-31', health_check_date: '2025-12-01', health_check_expiry: '2026-12-01' },
    { id: 'D002', name: '李明华', employee_no: 'DR2024002', phone: '13800138002', license_type: 'A2', license_no: '110101198203021235', license_expiry: '2027-09-20', qualification_expiry: '2026-08-15', health_check_date: '2025-10-15', health_check_expiry: '2026-10-15' },
    { id: 'D003', name: '王志强', employee_no: 'DR2024003', phone: '13800138003', license_type: 'A1', license_no: '110101197905031236', license_expiry: '2026-03-10', qualification_expiry: '2026-05-20', health_check_date: '2025-08-20', health_check_expiry: '2026-08-20' },
    { id: 'D004', name: '赵德旺', employee_no: 'DR2024004', phone: '13800138004', license_type: 'A2', license_no: '110101198507041237', license_expiry: '2029-01-25', qualification_expiry: '2027-11-30', health_check_date: '2025-11-10', health_check_expiry: '2026-11-10' },
    { id: 'D005', name: '刘大勇', employee_no: 'DR2024005', phone: '13800138005', license_type: 'A1', license_no: '110101198109051238', license_expiry: '2028-11-05', qualification_expiry: '2027-03-15', health_check_date: '2025-09-05', health_check_expiry: '2026-09-05' }
  ]

  const violations = [
    { id: 'V001', driver_id: 'D001', violation_date: '2025-11-15', violation_type: '超速', description: '高速路段超速5%', points: 3, fine: 200 },
    { id: 'V002', driver_id: 'D002', violation_date: '2025-10-20', violation_type: '疲劳驾驶', description: '连续驾驶超过4小时', points: 6, fine: 500 },
    { id: 'V003', driver_id: 'D001', violation_date: '2025-09-10', violation_type: '违规变道', description: '未打转向灯变道', points: 1, fine: 100 },
    { id: 'V004', driver_id: 'D003', violation_date: '2025-12-01', violation_type: '闯红灯', description: '路口信号灯违规', points: 6, fine: 200 }
  ]

  const questionsSample = JSON.stringify([
    { id: 'q1', question: '高速公路最高限速是多少？', options: ['A. 100km/h', 'B. 110km/h', 'C. 120km/h', 'D. 130km/h'], answer: 'C', explanation: '根据《道路交通安全法》规定，高速公路最高车速不得超过每小时120公里。部分路段会根据实际情况调整，请以路旁限速标志为准。' },
    { id: 'q2', question: '连续驾驶不得超过几小时？', options: ['A. 3小时', 'B. 4小时', 'C. 5小时', 'D. 6小时'], answer: 'B', explanation: '根据相关法规，连续驾驶机动车超过4小时未停车休息或停车休息时间少于20分钟的属于疲劳驾驶，每次停车休息应不少于20分钟。' },
    { id: 'q3', question: '发生交通事故首先应该做什么？', options: ['A. 立即逃离', 'B. 保护现场并报警', 'C. 与对方理论', 'D. 继续行驶'], answer: 'B', explanation: '发生交通事故后，首先应立即停车、保护现场，如有人员伤亡应立即抢救伤员并报警，不得逃逸，逃逸将承担全部责任并追究刑事责任。' },
    { id: 'q4', question: '雨天行车应减速多少？', options: ['A. 10%', 'B. 20%', 'C. 30%以上', 'D. 不用减速'], answer: 'C', explanation: '雨天路面湿滑，轮胎抓地力大幅下降，应至少降低30%车速行驶，加大跟车距离至正常的1.5-2倍，避免急刹车和急转弯。' },
    { id: 'q5', question: '驾驶员每2年需提交什么证明？', options: ['A. 工作证明', 'B. 身体条件证明', 'C. 收入证明', 'D. 居住证明'], answer: 'B', explanation: '根据机动车驾驶证申领和使用规定，年龄在60周岁以上或持有特定准驾车型的驾驶人，需每2年提交一次身体条件证明。' }
  ])

  const courses = [
    { id: 'C001', title: '高速公路安全驾驶规范', type: '安全培训', category: '驾驶技能', content_type: 'video', description: '讲解高速公路行驶要点、车距控制、超车技巧', duration: 45, video_url: 'https://www.w3schools.com/html/mov_bbb.mp4', document_content: '', questions: questionsSample },
    { id: 'C002', title: '疲劳驾驶危害与预防', type: '安全培训', category: '安全意识', content_type: 'doc', description: '分析疲劳驾驶的危害及预防措施', duration: 30, video_url: '', document_content: JSON.stringify({ content: '<h2>疲劳驾驶危害与预防</h2><p><strong>一、什么是疲劳驾驶</strong></p><p>疲劳驾驶是指驾驶员在长时间连续行车后，产生生理机能和心理机能的失调，而在客观上出现驾驶技能下降的现象。</p><p><strong>二、疲劳驾驶的危害</strong></p><ul><li>判断力下降</li><li>反应迟钝</li><li>操作失误增加</li><li>严重时会导致昏睡</li></ul><p><strong>三、预防措施</strong></p><ul><li>保证充足睡眠</li><li>连续驾驶不超过4小时</li><li>每2小时休息15-20分钟</li><li>合理安排运输任务</li></ul>' }), questions: questionsSample },
    { id: 'C003', title: '应急处置与事故处理流程', type: '法规培训', category: '应急处理', content_type: 'video', description: '事故现场处理、人员疏散、报警流程', duration: 60, video_url: '', document_content: '', questions: questionsSample },
    { id: 'C004', title: '危险品运输安全操作', type: '专项培训', category: '特种作业', content_type: 'doc', description: '危险品分类、装卸规范、应急处置', duration: 90, video_url: '', document_content: '', questions: questionsSample },
    { id: 'C005', title: '驾驶员职业健康管理', type: '健康培训', category: '身心健康', content_type: 'video', description: '职业病预防、健康作息、心理调节', duration: 40, video_url: '', document_content: '', questions: questionsSample }
  ]

  const exams = [
    { id: 'E001', course_id: 'C001', title: '高速公路安全驾驶规范 - 结业考试', questions: questionsSample, pass_score: 60, duration: 30 },
    { id: 'E002', course_id: 'C002', title: '疲劳驾驶危害与预防 - 结业考试', questions: questionsSample, pass_score: 60, duration: 30 },
    { id: 'E003', course_id: 'C003', title: '应急处置与事故处理流程 - 结业考试', questions: questionsSample, pass_score: 60, duration: 45 }
  ]

  const plans = [
    { id: 'P001', course_id: 'C001', route: '京沪高速', vehicle_type: '大型客车', plan_date: '2026-06-15', plan_time: '09:00', location: '总部培训室A', status: 'pending' },
    { id: 'P002', course_id: 'C002', route: '全部线路', vehicle_type: '全部车型', plan_date: '2026-06-18', plan_time: '14:00', location: '总部培训室B', status: 'pending' },
    { id: 'P003', course_id: 'C003', route: '全部线路', vehicle_type: '全部车型', plan_date: '2026-06-20', plan_time: '09:30', location: '应急演练基地', status: 'pending' },
    { id: 'P004', course_id: 'C004', route: '危险品运输线路', vehicle_type: '危险品运输车', plan_date: '2026-06-25', plan_time: '10:00', location: '危险品培训中心', status: 'pending' },
    { id: 'P005', course_id: 'C005', route: '全部线路', vehicle_type: '全部车型', plan_date: '2026-06-12', plan_time: '15:00', location: '总部培训室A', status: 'completed' }
  ]

  const vehicles = [
    { id: 'V001', plate_no: '京A·12345', vehicle_type: '大型客车', route: '京沪高速', status: 'active' },
    { id: 'V002', plate_no: '京A·23456', vehicle_type: '大型货车', route: '京港澳高速', status: 'active' },
    { id: 'V003', plate_no: '京A·34567', vehicle_type: '危险品运输车', route: '京沪高速', status: 'active' },
    { id: 'V004', plate_no: '京A·45678', vehicle_type: '大型客车', route: '京台高速', status: 'active' }
  ]

  const incidents = [
    { id: 'I001', incident_date: '2026-05-20', incident_time: '14:30', location: '京沪高速K120+500', route: '京沪高速', vehicle_no: '京A·12345', driver_id: 'D001', type: '追尾事故', severity: '一般', description: '前方车辆紧急制动，后车跟车过近导致追尾，无人员伤亡', status: 'reviewing' },
    { id: 'I002', incident_date: '2026-06-02', incident_time: '08:15', location: '京港澳高速K80+200', route: '京港澳高速', vehicle_no: '京A·23456', driver_id: 'D002', type: '货物倾斜', severity: '轻微', description: '雨天路滑，急刹车导致货物轻微倾斜', status: 'pending' },
    { id: 'I003', incident_date: '2026-04-15', incident_time: '22:10', location: '京台高速K200+800', route: '京台高速', vehicle_no: '京A·45678', driver_id: 'D003', type: '疲劳驾驶预警', severity: '严重', description: '夜间行驶触发多次疲劳预警，需重点关注', status: 'completed' }
  ]

  const tasks = [
    { id: 'T001', incident_id: 'I001', title: '跟车安全距离专项培训', description: '对驾驶员进行跟车距离安全培训，确保100米以上安全距离', assignee: '张建国', due_date: '2026-06-25', status: 'in_progress' },
    { id: 'T002', incident_id: 'I001', title: '车辆安全车距检测', description: '检查所有车辆的前碰撞预警系统是否正常工作', assignee: '李安全', due_date: '2026-06-20', status: 'completed' },
    { id: 'T003', incident_id: 'I002', title: '雨天行驶应急预案完善', description: '完善雨天和恶劣天气行驶应急预案', assignee: '王管理', due_date: '2026-06-28', status: 'pending' },
    { id: 'T004', incident_id: 'I003', title: '夜间排班优化', description: '优化夜间运输排班制度，避免疲劳驾驶', assignee: '赵调度', due_date: '2026-05-30', status: 'completed' }
  ]

  const insertMany = (stmt: any, rows: any[][]) => {
    const tx = db!.transaction((items: any[][]) => {
      for (const item of items) stmt.run(...item)
    })
    tx(rows)
  }

  insertMany(insertDriver, drivers.map(d => [d.id, d.name, d.employee_no, d.phone, d.license_type, d.license_no, d.license_expiry, d.qualification_expiry, d.health_check_date, d.health_check_expiry]))
  insertMany(insertViolation, violations.map(v => [v.id, v.driver_id, v.violation_date, v.violation_type, v.description, v.points, v.fine]))
  insertMany(insertCourse, courses.map(c => [c.id, c.title, c.type, c.category, c.content_type, c.description, c.duration, c.video_url, c.document_content, c.questions]))
  insertMany(insertExam, exams.map(e => [e.id, e.course_id, e.title, e.questions, e.pass_score, e.duration]))
  insertMany(insertPlan, plans.map(p => [p.id, p.course_id, p.route, p.vehicle_type, p.plan_date, p.plan_time, p.location, p.status]))
  insertMany(insertVehicle, vehicles.map(v => [v.id, v.plate_no, v.vehicle_type, v.route, v.status]))
  insertMany(insertIncident, incidents.map(i => [i.id, i.incident_date, i.incident_time, i.location, i.route, i.vehicle_no, i.driver_id, i.type, i.severity, i.description, i.status]))
  insertMany(insertTask, tasks.map(t => [t.id, t.incident_id, t.title, t.description, t.assignee, t.due_date, t.status]))
}
