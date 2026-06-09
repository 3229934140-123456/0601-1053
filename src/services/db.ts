import type {
  Driver, DriverViolation, TrainingCourse, TrainingPlan,
  TrainingAttendance, LearningProgress, Exam, ExamResult,
  Incident, RiskPoint, CorrectiveTask, Vehicle
} from '@/types'

async function query<T = any>(sql: string, params?: any[]): Promise<T[]> {
  if (window.electronAPI) {
    const result = await window.electronAPI.dbQuery(sql, params)
    if (result && result.error) {
      console.error('DB Error:', result.error)
      return []
    }
    return result as T[]
  }
  return getMockData<T>(sql)
}

async function execute(sql: string, params?: any[]): Promise<{ lastInsertRowid?: number; changes?: number; error?: string }> {
  if (window.electronAPI) {
    return await window.electronAPI.dbQuery(sql, params)
  }
  return { changes: 1 }
}

function getMockData<T>(sql: string): T[] {
  console.warn('Electron API not available, returning mock data for:', sql.substring(0, 60))
  return []
}

export const DriverService = {
  async getAll(): Promise<Driver[]> {
    return query<Driver>('SELECT * FROM drivers ORDER BY created_at DESC')
  },
  async getById(id: string): Promise<Driver | undefined> {
    const rows = await query<Driver>('SELECT * FROM drivers WHERE id = ?', [id])
    return rows[0]
  },
  async create(data: Partial<Driver>): Promise<any> {
    return execute(
      'INSERT INTO drivers (id, name, employee_no, phone, license_type, license_no, license_expiry, qualification_expiry, health_check_date, health_check_expiry, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [data.id, data.name, data.employee_no, data.phone, data.license_type, data.license_no, data.license_expiry, data.qualification_expiry, data.health_check_date, data.health_check_expiry, data.status || 'active']
    )
  },
  async update(id: string, data: Partial<Driver>): Promise<any> {
    return execute(
      'UPDATE drivers SET name=?, employee_no=?, phone=?, license_type=?, license_no=?, license_expiry=?, qualification_expiry=?, health_check_date=?, health_check_expiry=?, status=? WHERE id=?',
      [data.name, data.employee_no, data.phone, data.license_type, data.license_no, data.license_expiry, data.qualification_expiry, data.health_check_date, data.health_check_expiry, data.status, id]
    )
  },
  async delete(id: string): Promise<any> {
    return execute('DELETE FROM drivers WHERE id = ?', [id])
  },
  async getViolations(driverId: string): Promise<DriverViolation[]> {
    return query<DriverViolation>('SELECT * FROM driver_violations WHERE driver_id = ? ORDER BY violation_date DESC', [driverId])
  },
  async addViolation(data: Partial<DriverViolation>): Promise<any> {
    return execute(
      'INSERT INTO driver_violations (id, driver_id, violation_date, violation_type, description, points, fine) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [data.id, data.driver_id, data.violation_date, data.violation_type, data.description, data.points || 0, data.fine || 0]
    )
  }
}

export const CourseService = {
  async getAll(): Promise<TrainingCourse[]> {
    return query<TrainingCourse>('SELECT * FROM training_courses ORDER BY created_at DESC')
  },
  async getById(id: string): Promise<TrainingCourse | undefined> {
    const rows = await query<TrainingCourse>('SELECT * FROM training_courses WHERE id = ?', [id])
    return rows[0]
  },
  async create(data: Partial<TrainingCourse>): Promise<any> {
    return execute(
      'INSERT INTO training_courses (id, title, type, category, content_type, description, duration, video_url, document_content, questions) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [data.id, data.title, data.type, data.category, data.content_type || 'video', data.description, data.duration || 0, data.video_url || '', data.document_content || '', data.questions || '']
    )
  }
}

export const PlanService = {
  async getAll(): Promise<TrainingPlan[]> {
    return query<TrainingPlan>(
      `SELECT p.*, c.title as course_title 
       FROM training_plans p 
       LEFT JOIN training_courses c ON p.course_id = c.id 
       ORDER BY p.plan_date DESC`
    )
  },
  async getById(id: string): Promise<TrainingPlan | undefined> {
    const rows = await query<TrainingPlan>(
      `SELECT p.*, c.title as course_title 
       FROM training_plans p 
       LEFT JOIN training_courses c ON p.course_id = c.id 
       WHERE p.id = ?`,
      [id]
    )
    return rows[0]
  },
  async create(data: Partial<TrainingPlan>): Promise<any> {
    return execute(
      'INSERT INTO training_plans (id, course_id, route, vehicle_type, plan_date, plan_time, location, status, reminder_enabled, batch_no) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [data.id, data.course_id, data.route, data.vehicle_type, data.plan_date, data.plan_time, data.location, data.status || 'pending', data.reminder_enabled ?? 1, data.batch_no || null]
    )
  },
  async update(id: string, data: Partial<TrainingPlan>): Promise<any> {
    return execute(
      'UPDATE training_plans SET course_id=?, route=?, vehicle_type=?, plan_date=?, plan_time=?, location=?, status=?, reminder_enabled=?, batch_no=? WHERE id=?',
      [data.course_id, data.route, data.vehicle_type, data.plan_date, data.plan_time, data.location, data.status, data.reminder_enabled, data.batch_no || null, id]
    )
  },
  async delete(id: string): Promise<any> {
    return execute('DELETE FROM training_plans WHERE id = ?', [id])
  },
  async deleteByBatch(batchNo: string): Promise<any> {
    return execute('DELETE FROM training_plans WHERE batch_no = ?', [batchNo])
  },
  async getAttendance(planId: string): Promise<TrainingAttendance[]> {
    return query<TrainingAttendance>(
      `SELECT a.*, d.name as driver_name 
       FROM training_attendance a 
       LEFT JOIN drivers d ON a.driver_id = d.id 
       WHERE a.plan_id = ?`,
      [planId]
    )
  },
  async addAttendance(data: Partial<TrainingAttendance>): Promise<any> {
    return execute(
      'INSERT INTO training_attendance (id, plan_id, driver_id, check_in_time, status) VALUES (?, ?, ?, ?, ?)',
      [data.id, data.plan_id, data.driver_id, data.check_in_time || null, data.status || 'pending']
    )
  },
  async updateAttendance(id: string, status: string, checkInTime?: string): Promise<any> {
    return execute(
      'UPDATE training_attendance SET status=?, check_in_time=? WHERE id=?',
      [status, checkInTime || null, id]
    )
  },
  async getAttendanceByDriver(driverId: string): Promise<any[]> {
    return query<any>(
      `SELECT a.*, tp.course_id, tp.plan_date, tp.plan_time, tp.location, tp.route, tp.vehicle_type, 
              tc.title as course_title, tc.category as course_category
       FROM training_attendance a 
       LEFT JOIN training_plans tp ON a.plan_id = tp.id 
       LEFT JOIN training_courses tc ON tp.course_id = tc.id 
       WHERE a.driver_id = ?
       ORDER BY tp.plan_date DESC`,
      [driverId]
    )
  }
}

export const ProgressService = {
  async getByDriverAndCourse(driverId: string, courseId: string): Promise<LearningProgress | undefined> {
    const rows = await query<LearningProgress>(
      `SELECT lp.*, c.title as course_title 
       FROM learning_progress lp 
       LEFT JOIN training_courses c ON lp.course_id = c.id 
       WHERE lp.driver_id = ? AND lp.course_id = ?`,
      [driverId, courseId]
    )
    return rows[0]
  },
  async getByDriver(driverId: string): Promise<LearningProgress[]> {
    return query<LearningProgress>(
      `SELECT lp.*, c.title as course_title 
       FROM learning_progress lp 
       LEFT JOIN training_courses c ON lp.course_id = c.id 
       WHERE lp.driver_id = ? 
       ORDER BY lp.id DESC`,
      [driverId]
    )
  },
  async upsert(data: Partial<LearningProgress>): Promise<any> {
    const existing = await this.getByDriverAndCourse(data.driver_id!, data.course_id!)
    if (existing) {
      return execute(
        'UPDATE learning_progress SET progress=?, last_position=?, completed=?, completed_at=? WHERE id=?',
        [data.progress || 0, data.last_position || 0, data.completed || 0, data.completed_at || null, existing.id]
      )
    } else {
      return execute(
        'INSERT INTO learning_progress (id, course_id, driver_id, progress, last_position, completed, completed_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [data.id, data.course_id, data.driver_id, data.progress || 0, data.last_position || 0, data.completed || 0, data.completed_at || null]
      )
    }
  }
}

export const ExamService = {
  async getAll(): Promise<Exam[]> {
    return query<Exam>(
      `SELECT e.*, c.title as course_title 
       FROM exams e 
       LEFT JOIN training_courses c ON e.course_id = c.id 
       ORDER BY e.created_at DESC`
    )
  },
  async getById(id: string): Promise<Exam | undefined> {
    const rows = await query<Exam>(
      `SELECT e.*, c.title as course_title 
       FROM exams e 
       LEFT JOIN training_courses c ON e.course_id = c.id 
       WHERE e.id = ?`,
      [id]
    )
    return rows[0]
  },
  async create(data: Partial<Exam>): Promise<any> {
    return execute(
      'INSERT INTO exams (id, course_id, title, questions, pass_score, duration) VALUES (?, ?, ?, ?, ?, ?)',
      [data.id, data.course_id, data.title, data.questions, data.pass_score || 60, data.duration || 60]
    )
  },
  async getResults(examId?: string): Promise<ExamResult[]> {
    let sql = `SELECT er.*, e.title as exam_title, d.name as driver_name 
               FROM exam_results er 
               LEFT JOIN exams e ON er.exam_id = e.id 
               LEFT JOIN drivers d ON er.driver_id = d.id`
    const params: any[] = []
    if (examId) {
      sql += ' WHERE er.exam_id = ?'
      params.push(examId)
    }
    sql += ' ORDER BY er.completed_at DESC'
    return query<ExamResult>(sql, params)
  },
  async submitResult(data: Partial<ExamResult>): Promise<any> {
    return execute(
      'INSERT INTO exam_results (id, exam_id, driver_id, score, passed, answers, wrong_answers, completed_at, certificate_no) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [data.id, data.exam_id, data.driver_id, data.score, data.passed, data.answers, data.wrong_answers, data.completed_at, data.certificate_no || null]
    )
  }
}

export const IncidentService = {
  async getAll(): Promise<Incident[]> {
    return query<Incident>(
      `SELECT i.*, d.name as driver_name 
       FROM incidents i 
       LEFT JOIN drivers d ON i.driver_id = d.id 
       ORDER BY i.incident_date DESC`
    )
  },
  async getById(id: string): Promise<Incident | undefined> {
    const rows = await query<Incident>(
      `SELECT i.*, d.name as driver_name 
       FROM incidents i 
       LEFT JOIN drivers d ON i.driver_id = d.id 
       WHERE i.id = ?`,
      [id]
    )
    return rows[0]
  },
  async create(data: Partial<Incident>): Promise<any> {
    return execute(
      'INSERT INTO incidents (id, incident_date, incident_time, location, route, vehicle_no, driver_id, type, severity, description, video_path, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [data.id, data.incident_date, data.incident_time, data.location, data.route, data.vehicle_no, data.driver_id || null, data.type, data.severity, data.description, data.video_path || '', data.status || 'pending']
    )
  },
  async update(id: string, data: Partial<Incident>): Promise<any> {
    return execute(
      'UPDATE incidents SET incident_date=?, incident_time=?, location=?, route=?, vehicle_no=?, driver_id=?, type=?, severity=?, description=?, video_path=?, status=? WHERE id=?',
      [data.incident_date, data.incident_time, data.location, data.route, data.vehicle_no, data.driver_id, data.type, data.severity, data.description, data.video_path, data.status, id]
    )
  },
  async getRiskPoints(incidentId: string): Promise<RiskPoint[]> {
    return query<RiskPoint>('SELECT * FROM risk_points WHERE incident_id = ? ORDER BY timestamp', [incidentId])
  },
  async getAllRiskPoints(): Promise<RiskPoint[]> {
    return query<RiskPoint>(
      `SELECT rp.*, i.incident_date, i.type as incident_type 
       FROM risk_points rp 
       LEFT JOIN incidents i ON rp.incident_id = i.id 
       ORDER BY i.incident_date DESC, rp.timestamp`
    )
  },
  async addRiskPoint(data: Partial<RiskPoint>): Promise<any> {
    return execute(
      'INSERT INTO risk_points (id, incident_id, timestamp, description, category, severity) VALUES (?, ?, ?, ?, ?, ?)',
      [data.id, data.incident_id, data.timestamp, data.description, data.category, data.severity]
    )
  },
  async deleteRiskPoint(id: string): Promise<any> {
    return execute('DELETE FROM risk_points WHERE id = ?', [id])
  },
  async getTasks(incidentId: string): Promise<CorrectiveTask[]> {
    return query<CorrectiveTask>('SELECT * FROM corrective_tasks WHERE incident_id = ? ORDER BY due_date', [incidentId])
  },
  async getAllTasks(): Promise<(CorrectiveTask & { incident_type?: string; incident_date?: string })[]> {
    return query<(CorrectiveTask & { incident_type?: string; incident_date?: string })>(
      `SELECT ct.*, i.type as incident_type, i.incident_date 
       FROM corrective_tasks ct 
       LEFT JOIN incidents i ON ct.incident_id = i.id 
       ORDER BY ct.due_date`
    )
  },
  async addTask(data: Partial<CorrectiveTask>): Promise<any> {
    return execute(
      'INSERT INTO corrective_tasks (id, incident_id, title, description, assignee, due_date, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [data.id, data.incident_id, data.title, data.description, data.assignee, data.due_date, data.status || 'pending']
    )
  },
  async updateTask(id: string, status: string, completedAt?: string): Promise<any> {
    return execute(
      'UPDATE corrective_tasks SET status=?, completed_at=? WHERE id=?',
      [status, completedAt || null, id]
    )
  }
}

export const VehicleService = {
  async getAll(): Promise<Vehicle[]> {
    return query<Vehicle>('SELECT * FROM vehicles ORDER BY plate_no')
  }
}

export const FileService = {
  async openVideo(): Promise<string | null> {
    if (!window.electronAPI) return null
    const result = await window.electronAPI.openFileDialog({
      properties: ['openFile'],
      filters: [{ name: '视频文件', extensions: ['mp4', 'avi', 'mov', 'wmv', 'mkv'] }]
    })
    return result.canceled ? null : result.filePaths[0]
  },
  async saveReport(content: string, defaultName: string): Promise<boolean> {
    if (!window.electronAPI) return false
    const result = await window.electronAPI.saveFileDialog({
      defaultPath: defaultName,
      filters: [{ name: '文本文件', extensions: ['txt', 'md'] }]
    })
    if (result.canceled) return false
    await window.electronAPI.writeFile(result.filePath, content)
    return true
  }
}
