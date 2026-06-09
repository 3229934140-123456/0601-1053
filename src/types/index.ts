export interface Driver {
  id: string
  name: string
  employee_no: string
  phone: string
  license_type: string
  license_no: string
  license_expiry: string
  qualification_expiry: string
  health_check_date: string
  health_check_expiry: string
  status: string
  created_at: string
}

export interface DriverViolation {
  id: string
  driver_id: string
  violation_date: string
  violation_type: string
  description: string
  points: number
  fine: number
}

export interface TrainingCourse {
  id: string
  title: string
  type: string
  category: string
  content_type: 'video' | 'doc'
  description: string
  duration: number
  video_url: string
  document_content: string
  questions: string
  created_at: string
}

export interface TrainingPlan {
  id: string
  course_id: string
  route: string
  vehicle_type: string
  plan_date: string
  plan_time: string
  location: string
  status: 'pending' | 'in_progress' | 'completed' | 'cancelled'
  reminder_enabled: number
  batch_no?: string
  created_at: string
  course_title?: string
}

export interface TrainingAttendance {
  id: string
  plan_id: string
  driver_id: string
  check_in_time: string
  status: 'pending' | 'checked_in' | 'absent'
  driver_name?: string
}

export interface LearningProgress {
  id: string
  course_id: string
  driver_id: string
  progress: number
  last_position: number
  completed: number
  completed_at: string
  course_title?: string
}

export interface ExamQuestion {
  id: string
  question: string
  options: string[]
  answer: string
  explanation?: string
}

export interface Exam {
  id: string
  course_id: string
  title: string
  questions: string
  pass_score: number
  duration: number
  created_at: string
  course_title?: string
}

export interface ExamResult {
  id: string
  exam_id: string
  driver_id: string
  score: number
  passed: number
  answers: string
  wrong_answers: string
  completed_at: string
  certificate_no: string
  exam_title?: string
  driver_name?: string
}

export interface Incident {
  id: string
  incident_date: string
  incident_time: string
  location: string
  route: string
  vehicle_no: string
  driver_id: string
  type: string
  severity: '轻微' | '一般' | '严重' | '重大'
  description: string
  video_path: string
  status: 'pending' | 'reviewing' | 'completed'
  created_at: string
  driver_name?: string
}

export interface RiskPoint {
  id: string
  incident_id: string
  timestamp: string
  description: string
  category: string
  severity: '高' | '中' | '低'
  incident_date?: string
  incident_type?: string
}

export interface CorrectiveTask {
  id: string
  incident_id: string
  title: string
  description: string
  assignee: string
  due_date: string
  status: 'pending' | 'in_progress' | 'completed'
  completed_at: string
}

export interface Vehicle {
  id: string
  plate_no: string
  vehicle_type: string
  route: string
  status: string
}
