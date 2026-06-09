import { useState, useEffect, useRef } from 'react'
import { useParams, useNavigate, useLocation } from 'react-router-dom'
import {
  Row, Col, Card, List, Avatar, Progress, Button, Tag, Modal, Radio,
  Space, Empty, message, Select, Typography, Divider
} from 'antd'
import {
  PlayCircleOutlined,
  FileTextOutlined,
  ClockCircleOutlined,
  CheckCircleOutlined,
  QuestionCircleOutlined,
  BookOutlined,
  TeamOutlined,
  SendOutlined
} from '@ant-design/icons'
import { v4 as uuidv4 } from 'uuid'
import dayjs from 'dayjs'
import { CourseService, DriverService, ProgressService, ExamService } from '@/services/db'
import type { TrainingCourse, Driver, LearningProgress, ExamQuestion, Exam } from '@/types'

const { Title, Paragraph } = Typography

export default function CoursePlayer() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const location = useLocation() as any
  const videoRef = useRef<HTMLVideoElement>(null)
  const [courses, setCourses] = useState<TrainingCourse[]>([])
  const [exams, setExams] = useState<Exam[]>([])
  const [selectedCourse, setSelectedCourse] = useState<TrainingCourse | null>(null)
  const [drivers, setDrivers] = useState<Driver[]>([])
  const [currentDriverId, setCurrentDriverId] = useState<string>('')
  const [progress, setProgress] = useState<LearningProgress | null>(null)
  const [questionModalOpen, setQuestionModalOpen] = useState(false)
  const [currentQuestion, setCurrentQuestion] = useState<ExamQuestion | null>(null)
  const [questionAnswer, setQuestionAnswer] = useState('')
  const [answeredQuestions, setAnsweredQuestions] = useState<Set<string>>(new Set())
  const [isPaused, setIsPaused] = useState(false)
  const [completionModalOpen, setCompletionModalOpen] = useState(false)

  useEffect(() => {
    loadCourses()
    loadDrivers()
    loadExams()
  }, [])

  useEffect(() => {
    if (location.state?.presetDriverId && drivers.length > 0) {
      const matched = drivers.find(d => d.id === location.state.presetDriverId)
      if (matched) setCurrentDriverId(matched.id)
    }
    if (location.state?.justGeneratedExamId && exams.length > 0) {
      const matchedExam = exams.find(e => e.id === location.state.justGeneratedExamId)
      if (matchedExam) {
        const driverId = location.state.presetDriverId || currentDriverId
        setTimeout(() => {
          message.success('考试已生成，正在进入考试...')
          navigate('/exams', {
            state: {
              autoStartExamId: matchedExam.id,
              presetDriverId: driverId
            }
          })
        }, 300)
      }
    }
  }, [drivers, exams])

  async function loadExams() {
    const data = await ExamService.getAll()
    setExams(data)
  }

  useEffect(() => {
    if (id) {
      const course = courses.find(c => c.id === id)
      if (course) setSelectedCourse(course)
    }
  }, [id, courses])

  async function loadCourses() {
    const data = await CourseService.getAll()
    setCourses(data)
    if (!selectedCourse && data.length > 0) {
      setSelectedCourse(data[0])
    }
  }

  async function loadDrivers() {
    const data = await DriverService.getAll()
    setDrivers(data)
    if (data.length > 0) setCurrentDriverId(data[0].id)
  }

  useEffect(() => {
    if (currentDriverId && selectedCourse) {
      loadProgress()
    }
  }, [currentDriverId, selectedCourse])

  async function loadProgress() {
    if (!currentDriverId || !selectedCourse) return
    const p = await ProgressService.getByDriverAndCourse(currentDriverId, selectedCourse.id)
    setProgress(p || null)
    if (p && videoRef.current && videoRef.current.duration) {
      videoRef.current.currentTime = p.last_position
    }
  }

  async function saveProgress(currentTime: number, duration: number) {
    if (!currentDriverId || !selectedCourse || duration === 0) return
    const percent = Math.round((currentTime / duration) * 100)
    const completed = percent >= 95 ? 1 : 0

    await ProgressService.upsert({
      id: progress?.id || uuidv4(),
      course_id: selectedCourse.id,
      driver_id: currentDriverId,
      progress: Math.max(percent, progress?.progress || 0),
      last_position: currentTime,
      completed,
      completed_at: completed && !progress?.completed ? dayjs().format('YYYY-MM-DD HH:mm:ss') : progress?.completed_at
    })

    setProgress(prev => prev ? {
      ...prev,
      progress: Math.max(percent, prev.progress),
      last_position: currentTime,
      completed,
      completed_at: completed && !prev.completed ? dayjs().format('YYYY-MM-DD HH:mm:ss') : prev.completed_at
    } : null)

    if (completed && !progress?.completed) {
      setCompletionModalOpen(true)
    }
  }

  function handleTimeUpdate() {
    if (!videoRef.current || isPaused) return
    const video = videoRef.current
    const questions: ExamQuestion[] = selectedCourse?.questions ? JSON.parse(selectedCourse.questions) : []

    if (questions.length > 0) {
      const interval = Math.floor(video.duration / (questions.length + 1))
      for (let i = 0; i < questions.length; i++) {
        const triggerTime = interval * (i + 1)
        const q = questions[i]
        if (
          Math.abs(video.currentTime - triggerTime) < 1 &&
          !answeredQuestions.has(q.id) &&
          !questionModalOpen
        ) {
          triggerQuestion(q)
          break
        }
      }
    }
  }

  function triggerQuestion(q: ExamQuestion) {
    if (videoRef.current) {
      videoRef.current.pause()
      setIsPaused(true)
    }
    setCurrentQuestion(q)
    setQuestionAnswer('')
    setQuestionModalOpen(true)
  }

  function goToExam() {
    if (!selectedCourse) return
    const matchedExam = exams.find(e => e.course_id === selectedCourse.id)
    if (matchedExam) {
      navigate('/exams', {
        state: {
          autoStartExamId: matchedExam.id,
          presetDriverId: currentDriverId,
          returnToCourseId: selectedCourse.id
        }
      })
    } else {
      Modal.warning({
        title: '暂无对应考试',
        content: (
          <div>
            <p>当前课程「{selectedCourse.title}」尚未生成结业考试。</p>
            <p>点击下方按钮，系统会自动预选这门课程，生成考试后将自动返回本页参加考试。</p>
          </div>
        ),
        okText: '前往生成考试',
        onOk: () => navigate('/exams', {
          state: {
            presetDriverId: currentDriverId,
            presetCourseId: selectedCourse.id,
            autoOpenGenerate: true,
            returnToCourseId: selectedCourse.id
          }
        })
      })
    }
  }

  function handleSubmitAnswer() {
    if (!currentQuestion || !questionAnswer) {
      message.warning('请选择答案')
      return
    }
    const isCorrect = questionAnswer === currentQuestion.answer
    if (isCorrect) {
      message.success('回答正确！继续学习')
    } else {
      message.error(`回答错误，正确答案是 ${currentQuestion.answer}`)
    }
    setAnsweredQuestions(prev => new Set(prev).add(currentQuestion.id))
    setQuestionModalOpen(false)
    if (videoRef.current) {
      videoRef.current.play()
      setIsPaused(false)
    }
  }

  function renderDocContent(content: string) {
    try {
      const parsed = JSON.parse(content)
      if (parsed.content) {
        return <div className="course-content" dangerouslySetInnerHTML={{ __html: parsed.content }} />
      }
    } catch (e) {
      // ignore
    }
    return <div className="course-content" dangerouslySetInnerHTML={{ __html: content }} />
  }

  const completedCourses = courses.filter(c => {
    // mock completion status
    return Math.random() > 0.5
  })

  const driverName = drivers.find(d => d.id === currentDriverId)?.name || ''

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <Card style={{ marginBottom: 16 }}>
        <Space wrap>
          <span><TeamOutlined /> 学习司机：</span>
          <Select
            value={currentDriverId}
            onChange={(v) => {
              setCurrentDriverId(v)
              setAnsweredQuestions(new Set())
            }}
            style={{ width: 200 }}
          >
            {drivers.map(d => (
              <Select.Option key={d.id} value={d.id}>{d.name} ({d.employee_no})</Select.Option>
            ))}
          </Select>
          {progress && (
            <div style={{ width: 300 }}>
              <Progress
                percent={progress.progress}
                size="small"
                status={progress.completed ? 'success' : 'active'}
              />
            </div>
          )}
          {progress?.completed && <Tag color="green"><CheckCircleOutlined /> 已完成</Tag>}
        </Space>
      </Card>

      <Row gutter={16} style={{ flex: 1, overflow: 'hidden' }}>
        <Col xs={24} md={6} style={{ overflowY: 'auto' }}>
          <Card title="课程列表" size="small" bodyStyle={{ padding: 0 }}>
            <List
              dataSource={courses}
              renderItem={(course) => {
                const isSelected = selectedCourse?.id === course.id
                const isVideo = course.content_type === 'video'
                return (
                  <List.Item
                    style={{
                      cursor: 'pointer',
                      padding: 12,
                      background: isSelected ? '#e6f4ff' : 'transparent',
                      borderLeft: isSelected ? '3px solid #1677ff' : '3px solid transparent'
                    }}
                    onClick={() => {
                      setSelectedCourse(course)
                      setAnsweredQuestions(new Set())
                    }}
                  >
                    <List.Item.Meta
                      avatar={
                        <Avatar
                          icon={isVideo ? <PlayCircleOutlined /> : <FileTextOutlined />}
                          style={{ backgroundColor: isVideo ? '#1677ff' : '#52c41a' }}
                        />
                      }
                      title={
                        <span style={{ fontWeight: isSelected ? 600 : 400 }}>
                          {course.title}
                        </span>
                      }
                      description={
                        <Space>
                          <Tag color="blue" style={{ fontSize: 11 }}>{course.category}</Tag>
                          <span style={{ fontSize: 12, color: '#999' }}>
                            <ClockCircleOutlined /> {course.duration}分钟
                          </span>
                        </Space>
                      }
                    />
                  </List.Item>
                )
              }}
            />
          </Card>
        </Col>

        <Col xs={24} md={18} style={{ overflowY: 'auto' }}>
          {selectedCourse ? (
            <div>
              <Card>
                <Space align="start" style={{ width: '100%', justifyContent: 'space-between' }}>
                  <div>
                    <Title level={3} style={{ margin: 0 }}>{selectedCourse.title}</Title>
                    <Space style={{ marginTop: 8 }}>
                      <Tag color="blue">{selectedCourse.type}</Tag>
                      <Tag color="purple">{selectedCourse.category}</Tag>
                      <Tag color={selectedCourse.content_type === 'video' ? 'cyan' : 'green'}>
                        {selectedCourse.content_type === 'video' ? '视频课程' : '图文课程'}
                      </Tag>
                      <span style={{ color: '#999' }}><ClockCircleOutlined /> {selectedCourse.duration} 分钟</span>
                    </Space>
                  </div>
                  <Button type="primary" icon={<BookOutlined />} onClick={goToExam}>
                    开始考试
                  </Button>
                </Space>
                <Divider />
                <Paragraph type="secondary" style={{ marginBottom: 0 }}>
                  {selectedCourse.description}
                </Paragraph>
              </Card>

              {selectedCourse.content_type === 'video' && (
                <Card style={{ marginTop: 16 }} bodyStyle={{ padding: 0 }}>
                  <div className="video-player">
                    <video
                      ref={videoRef}
                      controls
                      src={selectedCourse.video_url || 'https://www.w3schools.com/html/mov_bbb.mp4'}
                      style={{ width: '100%', maxHeight: 480 }}
                      onTimeUpdate={handleTimeUpdate}
                      onLoadedMetadata={() => {
                        if (progress && videoRef.current) {
                          videoRef.current.currentTime = progress.last_position
                        }
                      }}
                      onPause={() => {
                        if (videoRef.current) {
                          saveProgress(videoRef.current.currentTime, videoRef.current.duration)
                        }
                      }}
                      onEnded={() => {
                        if (videoRef.current) {
                          saveProgress(videoRef.current.duration, videoRef.current.duration)
                        }
                      }}
                    />
                  </div>
                </Card>
              )}

              {selectedCourse.content_type === 'doc' && selectedCourse.document_content && (
                <Card style={{ marginTop: 16 }}>
                  {renderDocContent(selectedCourse.document_content)}
                  <div style={{ marginTop: 24, textAlign: 'center' }}>
                    <Button
                      type="primary"
                      size="large"
                      icon={<CheckCircleOutlined />}
                      onClick={() => {
                        if (videoRef.current || selectedCourse.content_type === 'doc') {
                          const duration = videoRef.current?.duration || selectedCourse.duration * 60
                          saveProgress(duration, duration)
                        }
                      }}
                    >
                      标记为已完成学习
                    </Button>
                  </div>
                </Card>
              )}

              {selectedCourse.content_type === 'video' && (
                <Card title="学习要点" style={{ marginTop: 16 }}>
                  <List
                    size="small"
                    dataSource={[
                      '保持安全车距，高速公路至少100米',
                      '注意观察前方路况，提前预判',
                      '禁止疲劳驾驶，每4小时休息20分钟',
                      '遇到突发情况，先制动再打方向'
                    ]}
                    renderItem={(item) => (
                      <List.Item>
                        <CheckCircleOutlined style={{ color: '#52c41a', marginRight: 8 }} />
                        {item}
                      </List.Item>
                    )}
                  />
                </Card>
              )}
            </div>
          ) : (
            <Empty description="请选择一个课程开始学习" style={{ marginTop: 80 }} />
          )}
        </Col>
      </Row>

      <Modal
        title={<Space><QuestionCircleOutlined style={{ color: '#1677ff' }} /> 随堂小测</Space>}
        open={questionModalOpen}
        onCancel={() => {
          setQuestionModalOpen(false)
          if (videoRef.current) {
            videoRef.current.play()
            setIsPaused(false)
          }
        }}
        footer={[
          <Button key="submit" type="primary" icon={<SendOutlined />} onClick={handleSubmitAnswer}>
            提交答案
          </Button>
        ]}
        closable={false}
        maskClosable={false}
        className="question-modal"
      >
        {currentQuestion && (
          <div>
            <div className="question-text">
              <span style={{ color: '#1677ff', marginRight: 8 }}>Q:</span>
              {currentQuestion.question}
            </div>
            <div className="options">
              <Radio.Group value={questionAnswer} onChange={(e) => setQuestionAnswer(e.target.value)}>
                <Space direction="vertical" style={{ width: '100%' }}>
                  {currentQuestion.options.map((opt, idx) => (
                    <Radio
                      key={idx}
                      value={['A', 'B', 'C', 'D'][idx]}
                      style={{
                        display: 'block',
                        padding: '12px 16px',
                        border: '1px solid #f0f0f0',
                        borderRadius: 6,
                        marginBottom: 0,
                        height: 'auto'
                      }}
                    >
                      {opt}
                    </Radio>
                  ))}
                </Space>
              </Radio.Group>
            </div>
            <div style={{ marginTop: 16, color: '#999', fontSize: 12 }}>
              💡 回答正确后可继续观看视频
            </div>
          </div>
        )}
      </Modal>

      <Modal
        title={<Space><CheckCircleOutlined style={{ color: '#52c41a' }} /> 恭喜完成学习！</Space>}
        open={completionModalOpen}
        onOk={() => setCompletionModalOpen(false)}
        onCancel={() => setCompletionModalOpen(false)}
        okText="好的"
      >
        <div style={{ textAlign: 'center', padding: '16px 0' }}>
          <div style={{ fontSize: 48, color: '#52c41a', marginBottom: 16 }}>🎉</div>
          <Title level={4} style={{ margin: 0 }}>{driverName}，您已完成本课程学习</Title>
          <Paragraph type="secondary" style={{ marginTop: 12, marginBottom: 16 }}>
            课程：{selectedCourse?.title}
          </Paragraph>
          <Space>
            <Button type="primary" onClick={() => {
              setCompletionModalOpen(false)
              const nextIdx = courses.findIndex(c => c.id === selectedCourse?.id) + 1
              if (nextIdx < courses.length) {
                setSelectedCourse(courses[nextIdx])
                setAnsweredQuestions(new Set())
              } else {
                message.info('已是最后一门课程')
              }
            }}>继续学习下一课</Button>
            <Button onClick={goToExam}>参加结业考试</Button>
          </Space>
        </div>
      </Modal>
    </div>
  )
}
