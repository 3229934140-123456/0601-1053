import { useState, useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  Table, Button, Space, Tag, Modal, Radio, Progress, Card, Row, Col,
  Result, Statistic, List, Avatar, Tabs, Select, Empty, message, Typography,
  Divider, Form, Input, InputNumber
} from 'antd'
import {
  FileTextOutlined,
  PlayCircleOutlined,
  TrophyOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  ReloadOutlined,
  TeamOutlined,
  SafetyCertificateOutlined,
  ClockCircleOutlined,
  PlusOutlined
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { v4 as uuidv4 } from 'uuid'
import { ExamService, DriverService, CourseService } from '@/services/db'
import type { Exam, ExamResult, ExamQuestion, Driver, TrainingCourse } from '@/types'

const { Title, Paragraph } = Typography

export default function Exams() {
  const location = useLocation() as any
  const navigate = useNavigate()
  const autoStartedRef = useRef(false)
  const [exams, setExams] = useState<Exam[]>([])
  const [courses, setCourses] = useState<TrainingCourse[]>([])
  const [examResults, setExamResults] = useState<ExamResult[]>([])
  const [drivers, setDrivers] = useState<Driver[]>([])
  const [currentDriverId, setCurrentDriverId] = useState<string>('')
  const [loading, setLoading] = useState(false)
  const [examModalOpen, setExamModalOpen] = useState(false)
  const [wrongReviewOpen, setWrongReviewOpen] = useState(false)
  const [certificateOpen, setCertificateOpen] = useState(false)
  const [generateModalOpen, setGenerateModalOpen] = useState(false)
  const [currentExam, setCurrentExam] = useState<Exam | null>(null)
  const [questions, setQuestions] = useState<ExamQuestion[]>([])
  const [currentQIndex, setCurrentQIndex] = useState(0)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [examResult, setExamResult] = useState<ExamResult | null>(null)
  const [wrongQuestions, setWrongQuestions] = useState<any[]>([])
  const [currentWrongResult, setCurrentWrongResult] = useState<ExamResult | null>(null)
  const [examSubmitted, setExamSubmitted] = useState(false)
  const [generateForm] = Form.useForm()
  const [resultFilterForm] = Form.useForm()
  const [resultDetailOpen, setResultDetailOpen] = useState(false)
  const [currentResultDetail, setCurrentResultDetail] = useState<ExamResult | null>(null)
  const [currentResultDetailQuestions, setCurrentResultDetailQuestions] = useState<any[]>([])

  useEffect(() => {
    loadData()
  }, [])

  async function loadData() {
    setLoading(true)
    const [e, r, d, c] = await Promise.all([
      ExamService.getAll(),
      ExamService.getResults(),
      DriverService.getAll(),
      CourseService.getAll()
    ])
    setExams(e)
    setExamResults(r)
    setDrivers(d)
    setCourses(c)

    if (location.state?.presetDriverId && d.some((dr: Driver) => dr.id === location.state.presetDriverId)) {
      setCurrentDriverId(location.state.presetDriverId)
    } else if (d.length > 0) {
      setCurrentDriverId(d[0].id)
    }
    setLoading(false)

    if (location.state?.autoStartExamId && !autoStartedRef.current) {
      const targetExam = e.find((exam: Exam) => exam.id === location.state.autoStartExamId)
      const driverId = location.state?.presetDriverId || (d.length > 0 ? d[0].id : '')
      if (targetExam && driverId) {
        autoStartedRef.current = true
        if (driverId && d.some((dr: Driver) => dr.id === driverId)) {
          setCurrentDriverId(driverId)
        }
        setTimeout(() => {
          startExam(targetExam, driverId)
          window.history.replaceState({}, document.title)
        }, 150)
        return
      }
    }

    if (location.state?.autoOpenGenerate && !autoStartedRef.current) {
      autoStartedRef.current = true
      setTimeout(() => {
        openGenerateExam()
        if (location.state?.presetCourseId) {
          generateForm.setFieldsValue({ course_id: location.state.presetCourseId })
          const course = c.find((cc: TrainingCourse) => cc.id === location.state.presetCourseId)
          if (course) {
            try {
              const qs = JSON.parse(course.questions || '[]')
              generateForm.setFieldsValue({ question_count: Math.min(5, qs.length) })
            } catch {}
          }
        }
      }, 200)
    }
  }

  function openGenerateExam() {
    generateForm.resetFields()
    generateForm.setFieldsValue({
      pass_score: 60,
      duration: 30
    })
    setGenerateModalOpen(true)
  }

  async function handleGenerateExam() {
    try {
      const values = await generateForm.validateFields()
      const course = courses.find(c => c.id === values.course_id)
      if (!course) {
        message.error('请选择课程')
        return
      }

      let questionList: ExamQuestion[] = []
      try {
        questionList = JSON.parse(course.questions || '[]')
      } catch {
        questionList = []
      }

      if (questionList.length === 0) {
        message.warning('该课程暂无题目，请先在课程中添加题目')
        return
      }

      const examQuestions = values.use_all
        ? questionList
        : questionList.slice(0, Math.min(values.question_count || 5, questionList.length))

      const newExamId = uuidv4()
      await ExamService.create({
        id: newExamId,
        course_id: values.course_id,
        title: `${course.title} - 结业考试`,
        questions: JSON.stringify(examQuestions),
        pass_score: values.pass_score,
        duration: values.duration
      })

      message.success('考试生成成功！已出现在可参加考试列表中')
      setGenerateModalOpen(false)
      await loadData()

      if (location.state?.returnToCourseId) {
        const returnId = location.state.returnToCourseId
        const presetDriver = location.state.presetDriverId
        setTimeout(() => {
          navigate(`/courses/${returnId}`, {
            state: {
              presetDriverId: presetDriver,
              justGeneratedExamId: newExamId
            }
          })
        }, 500)
      }
    } catch (e) {
      console.error(e)
    }
  }

  function startExam(exam: Exam, overrideDriverId?: string) {
    const effectiveDriverId = overrideDriverId || currentDriverId
    if (!effectiveDriverId) {
      message.warning('请先选择参考司机')
      return
    }
    if (overrideDriverId && overrideDriverId !== currentDriverId) {
      setCurrentDriverId(overrideDriverId)
    }
    setCurrentExam(exam)
    try {
      setQuestions(JSON.parse(exam.questions))
    } catch {
      setQuestions([])
    }
    setCurrentQIndex(0)
    setAnswers({})
    setExamSubmitted(false)
    setExamResult(null)
    setExamModalOpen(true)
  }

  function handleAnswer(questionId: string, answer: string) {
    setAnswers(prev => ({ ...prev, [questionId]: answer }))
  }

  function goNextQuestion() {
    if (currentQIndex < questions.length - 1) {
      setCurrentQIndex(currentQIndex + 1)
    }
  }

  function goPrevQuestion() {
    if (currentQIndex > 0) {
      setCurrentQIndex(currentQIndex - 1)
    }
  }

  async function submitExam() {
    if (!currentExam || !currentDriverId) return

    let correctCount = 0
    const wrongList: any[] = []

    questions.forEach(q => {
      const userAnswer = answers[q.id] || ''
      if (userAnswer === q.answer) {
        correctCount++
      } else {
        wrongList.push({
          question: q.question,
          options: q.options,
          userAnswer,
          correctAnswer: q.answer,
          explanation: q.explanation || ''
        })
      }
    })

    const score = Math.round((correctCount / questions.length) * 100)
    const passed = score >= currentExam.pass_score
    const certificateNo = passed ? `CERT${dayjs().format('YYYYMMDDHHmmss')}${uuidv4().substring(0, 4).toUpperCase()}` : ''

    const driverInfo = drivers.find(d => d.id === currentDriverId)
    const result: Partial<ExamResult> = {
      id: uuidv4(),
      exam_id: currentExam.id,
      driver_id: currentDriverId,
      score,
      passed: passed ? 1 : 0,
      answers: JSON.stringify(answers),
      wrong_answers: JSON.stringify(wrongList),
      completed_at: dayjs().format('YYYY-MM-DD HH:mm:ss'),
      certificate_no: certificateNo,
      exam_title: currentExam.title,
      driver_name: driverInfo?.name || ''
    }

    await ExamService.submitResult(result)
    setExamResult(result as ExamResult)
    setWrongQuestions(wrongList)
    setExamSubmitted(true)
    loadData()
  }

  function reviewWrongAnswers(result: ExamResult) {
    setCurrentWrongResult(result)
    let list: any[] = []
    try {
      list = JSON.parse(result.wrong_answers || '[]')
    } catch {}
    const hasExplanation = list.length > 0 && list[0].explanation !== undefined
    if (!hasExplanation) {
      const exam = exams.find(e => e.id === result.exam_id)
      if (exam) {
        try {
          const examQList: ExamQuestion[] = JSON.parse(exam.questions || '[]')
          list = list.map(item => {
            const matched = examQList.find(q => q.question === item.question)
            return { ...item, explanation: matched?.explanation || '' }
          })
        } catch {}
      }
    }
    setWrongQuestions(list)
    setWrongReviewOpen(true)
  }

  function showCertificate(result: ExamResult) {
    setCurrentWrongResult(result)
    setCertificateOpen(true)
  }

  const driverName = drivers.find(d => d.id === currentDriverId)?.name || ''
  const myResults = examResults.filter(r => r.driver_id === currentDriverId)
  const [filteredResults, setFilteredResults] = useState<ExamResult[]>([])

  function handleResultFilter() {
    const values = resultFilterForm.getFieldsValue()
    let filtered = [...examResults]
    if (values.course_id) {
      const courseExams = exams.filter(e => e.course_id === values.course_id).map(e => e.id)
      filtered = filtered.filter(r => courseExams.includes(r.exam_id))
    }
    if (values.driver_id) {
      filtered = filtered.filter(r => r.driver_id === values.driver_id)
    }
    if (values.passed !== undefined && values.passed !== 'all') {
      if (values.passed === 1) filtered = filtered.filter(r => r.passed)
      if (values.passed === 0) filtered = filtered.filter(r => !r.passed)
    }
    setFilteredResults(filtered)
  }

  function handleResultReset() {
    resultFilterForm.resetFields()
    setFilteredResults(examResults)
  }

  function viewResultDetail(result: ExamResult) {
    setCurrentResultDetail(result)
    const exam = exams.find(e => e.id === result.exam_id)
    let allQuestions: any[] = []
    if (exam) {
      try {
        const qs = JSON.parse(exam.questions || '[]')
        let userAnswers: Record<string, string> = {}
        try { userAnswers = JSON.parse(result.answers || '{}') } catch {}
        allQuestions = qs.map((q: any) => ({
          ...q,
          userAnswer: userAnswers[q.id] || '',
          isCorrect: (userAnswers[q.id] || '') === q.answer
        }))
      } catch {}
    }
    setCurrentResultDetailQuestions(allQuestions)
    setResultDetailOpen(true)
  }

  useEffect(() => {
    setFilteredResults(examResults)
  }, [examResults])

  const examColumns = [
    {
      title: '考试名称',
      dataIndex: 'title',
      width: 280,
      render: (v) => <span><FileTextOutlined style={{ marginRight: 6, color: '#1677ff' }} />{v}</span>
    },
    { title: '所属课程', dataIndex: 'course_title', width: 200 },
    {
      title: '题数',
      dataIndex: 'questions',
      width: 80,
      render: (v) => {
        try { return JSON.parse(v).length } catch { return 0 }
      }
    },
    { title: '及格分', dataIndex: 'pass_score', width: 80, render: (v) => `${v}分` },
    { title: '时长', dataIndex: 'duration', width: 100, render: (v) => `${v}分钟` },
    {
      title: '我的成绩',
      key: 'my_score',
      width: 150,
      render: (_, record) => {
        const my = myResults.find(r => r.exam_id === record.id)
        if (!my) return <Tag color="default">未参加</Tag>
        return my.passed
          ? <Tag color="green"><TrophyOutlined /> {my.score}分 · 合格</Tag>
          : <Tag color="red">{my.score}分 · 不合格</Tag>
      }
    },
    {
      title: '操作',
      key: 'action',
      width: 160,
      render: (_, record) => {
        const my = myResults.find(r => r.exam_id === record.id)
        return (
          <Space size="small">
            <Button
              type="primary"
              size="small"
              icon={<PlayCircleOutlined />}
              onClick={() => startExam(record as Exam)}
            >
              {my ? '重新考试' : '开始考试'}
            </Button>
            {my && !my.passed && (
              <Button size="small" onClick={() => reviewWrongAnswers(my)}>
                错题回看
              </Button>
            )}
            {my && my.passed && (
              <Button size="small" type="link" icon={<SafetyCertificateOutlined />} onClick={() => showCertificate(my)}>
                证书
              </Button>
            )}
          </Space>
        )
      }
    }
  ]

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-title">考试评估中心</div>
        <Space>
          <Button type="primary" icon={<PlusOutlined />} onClick={openGenerateExam}>
            从课程生成考试
          </Button>
          <span><TeamOutlined /> 参考司机：</span>
          <Select
            value={currentDriverId}
            onChange={setCurrentDriverId}
            style={{ width: 200 }}
          >
            {drivers.map(d => (
              <Select.Option key={d.id} value={d.id}>{d.name} ({d.employee_no})</Select.Option>
            ))}
          </Select>
        </Space>
      </div>

      <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col xs={12} sm={6}>
          <Card>
            <Statistic
              title="累计参考次数"
              value={myResults.length}
              prefix={<FileTextOutlined style={{ color: '#1677ff' }} />}
            />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card>
            <Statistic
              title="通过次数"
              value={myResults.filter(r => r.passed).length}
              valueStyle={{ color: '#52c41a' }}
              prefix={<CheckCircleOutlined />}
            />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card>
            <Statistic
              title="未通过次数"
              value={myResults.filter(r => !r.passed).length}
              valueStyle={{ color: '#ff4d4f' }}
              prefix={<CloseCircleOutlined />}
            />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card>
            <Statistic
              title="通过率"
              value={myResults.length ? Math.round((myResults.filter(r => r.passed).length / myResults.length) * 100) : 0}
              suffix="%"
              valueStyle={{ color: '#fa8c16' }}
              prefix={<TrophyOutlined />}
            />
          </Card>
        </Col>
      </Row>

      <Tabs
        defaultActiveKey="1"
        items={[
          {
            key: '1',
            label: '可参加考试',
            children: (
              <Table
                rowKey="id"
                loading={loading}
                dataSource={exams}
                columns={examColumns as any}
                pagination={{ pageSize: 8 }}
              />
            )
          },
          {
            key: '2',
            label: `考试记录 (${filteredResults.length})`,
            children: (
              <div>
                <Card size="small" style={{ marginBottom: 16 }}>
                  <Form form={resultFilterForm} layout="inline" onFinish={handleResultFilter}>
                    <Form.Item name="course_id" label="课程">
                      <Select
                        allowClear
                        placeholder="全部课程"
                        style={{ width: 200 }}
                      >
                        {courses.map(c => (
                          <Select.Option key={c.id} value={c.id}>{c.title}</Select.Option>
                        ))}
                      </Select>
                    </Form.Item>
                    <Form.Item name="driver_id" label="司机">
                      <Select
                        allowClear
                        placeholder="全部司机"
                        style={{ width: 200 }}
                      >
                        {drivers.map(d => (
                          <Select.Option key={d.id} value={d.id}>{d.name} ({d.employee_no})</Select.Option>
                        ))}
                      </Select>
                    </Form.Item>
                    <Form.Item name="passed" label="是否通过">
                      <Select
                        allowClear
                        placeholder="全部"
                        style={{ width: 140 }}
                      >
                        <Select.Option value={1}>已通过</Select.Option>
                        <Select.Option value={0}>未通过</Select.Option>
                      </Select>
                    </Form.Item>
                    <Form.Item>
                      <Space>
                        <Button type="primary" htmlType="submit">查询</Button>
                        <Button onClick={handleResultReset}>重置</Button>
                      </Space>
                    </Form.Item>
                  </Form>
                </Card>
                <Table
                  rowKey="id"
                  loading={loading}
                  dataSource={filteredResults}
                  pagination={{ pageSize: 8 }}
                  columns={[
                    { title: '司机', dataIndex: 'driver_name', width: 120 },
                    { title: '考试名称', dataIndex: 'exam_title', width: 260 },
                    {
                      title: '得分',
                      dataIndex: 'score',
                      width: 100,
                      render: (v) => (
                        <strong style={{ color: v >= 60 ? '#52c41a' : '#ff4d4f', fontSize: 16 }}>
                          {v}分
                        </strong>
                      )
                    },
                    {
                      title: '结果',
                      dataIndex: 'passed',
                      width: 100,
                      render: (v) => v
                        ? <Tag color="green" icon={<CheckCircleOutlined />}>合格</Tag>
                        : <Tag color="red" icon={<CloseCircleOutlined />}>不合格</Tag>
                    },
                    {
                      title: '证书',
                      dataIndex: 'certificate_no',
                      width: 80,
                      render: (v) => v
                        ? <Tag color="blue" icon={<SafetyCertificateOutlined />}>已发</Tag>
                        : <Tag color="default">无</Tag>
                    },
                    { title: '完成时间', dataIndex: 'completed_at', width: 170 },
                    {
                      title: '操作',
                      key: 'action',
                      width: 220,
                      render: (_, record) => (
                        <Space size="small">
                          <Button size="small" onClick={() => viewResultDetail(record as ExamResult)}>
                            答题详情
                          </Button>
                          {!record.passed && (
                            <Button size="small" onClick={() => reviewWrongAnswers(record as ExamResult)}>
                              错题
                            </Button>
                          )}
                          {record.passed && (
                            <Button size="small" type="link" icon={<SafetyCertificateOutlined />} onClick={() => showCertificate(record as ExamResult)}>
                              证书
                            </Button>
                          )}
                        </Space>
                      )
                    }
                  ]}
                />
              </div>
            )
          }
        ]}
      />

      <Modal
        title={
          <Space>
            <FileTextOutlined style={{ color: '#1677ff' }} />
            {currentExam?.title}
            <Tag color="blue"><ClockCircleOutlined /> {currentExam?.duration}分钟</Tag>
          </Space>
        }
        open={examModalOpen}
        onCancel={() => {
          if (!examSubmitted) {
            Modal.confirm({
              title: '确认退出？',
              content: '退出后本次答题将不会保存',
              onOk: () => setExamModalOpen(false)
            })
          } else {
            setExamModalOpen(false)
          }
        }}
        footer={null}
        width={760}
        maskClosable={false}
      >
        {!examSubmitted ? (
          questions.length > 0 ? (
            <div className="exam-card">
              <div className="exam-progress">
                <Progress
                  percent={Math.round(((currentQIndex + 1) / questions.length) * 100)}
                  format={() => `第 ${currentQIndex + 1} / ${questions.length} 题`}
                />
              </div>

              <Card style={{ marginBottom: 16 }}>
                <Title level={4} style={{ marginTop: 0 }}>
                  <span style={{ color: '#1677ff' }}>Q{currentQIndex + 1}.</span> {questions[currentQIndex].question}
                </Title>

                <Radio.Group
                  value={answers[questions[currentQIndex].id]}
                  onChange={(e) => handleAnswer(questions[currentQIndex].id, e.target.value)}
                  style={{ width: '100%' }}
                >
                  <Space direction="vertical" style={{ width: '100%' }}>
                    {questions[currentQIndex].options.map((opt, idx) => (
                      <Radio
                        key={idx}
                        value={['A', 'B', 'C', 'D'][idx]}
                        style={{
                          display: 'block',
                          padding: '16px',
                          border: '1px solid #f0f0f0',
                          borderRadius: 8,
                          marginBottom: 12,
                          height: 'auto',
                          fontSize: 15
                        }}
                      >
                        {opt}
                      </Radio>
                    ))}
                  </Space>
                </Radio.Group>
              </Card>

              <div style={{ textAlign: 'center' }}>
                <Space>
                  <Button onClick={goPrevQuestion} disabled={currentQIndex === 0}>
                    上一题
                  </Button>
                  {currentQIndex < questions.length - 1 ? (
                    <Button type="primary" onClick={goNextQuestion}>
                      下一题
                    </Button>
                  ) : (
                    <Button type="primary" onClick={submitExam}>
                      提交试卷
                    </Button>
                  )}
                </Space>
              </div>
            </div>
          ) : (
            <Empty description="该考试暂无题目" />
          )
        ) : (
          examResult && (
            <div>
              <Result
                status={examResult.passed ? 'success' : 'warning'}
                title={examResult.passed ? '考试通过！' : '未通过考试'}
                subTitle={
                  <div>
                    <Paragraph>
                      您的得分：<strong style={{ fontSize: 20, color: examResult.passed ? '#52c41a' : '#ff4d4f' }}>
                        {examResult.score}
                      </strong> 分
                      （及格分 {currentExam?.pass_score} 分）
                    </Paragraph>
                    {examResult.passed && examResult.certificate_no && (
                      <Paragraph>
                        📜 证书编号：<span style={{ fontFamily: 'monospace' }}>{examResult.certificate_no}</span>
                      </Paragraph>
                    )}
                  </div>
                }
                extra={
                  <Space>
                    <Button onClick={() => setExamModalOpen(false)}>关闭</Button>
                    {examResult.passed && (
                      <Button type="primary" icon={<SafetyCertificateOutlined />} onClick={() => showCertificate(examResult)}>
                        查看证书
                      </Button>
                    )}
                    {!examResult.passed && wrongQuestions.length > 0 && (
                      <Button onClick={() => setWrongReviewOpen(true)}>查看错题</Button>
                    )}
                    <Button icon={<ReloadOutlined />} onClick={() => {
                      setCurrentQIndex(0)
                      setAnswers({})
                      setExamSubmitted(false)
                      setExamResult(null)
                    }}>
                      重新考试
                    </Button>
                  </Space>
                }
              />
            </div>
          )
        )}
      </Modal>

      <Modal
        title={`错题回看 - 共 ${wrongQuestions.length} 题`}
        open={wrongReviewOpen}
        onCancel={() => setWrongReviewOpen(false)}
        footer={[
          <Button key="close" onClick={() => setWrongReviewOpen(false)}>关闭</Button>
        ]}
        width={680}
      >
        {wrongQuestions.length > 0 ? (
          <List
            dataSource={wrongQuestions}
            renderItem={(item, idx) => (
              <div className="wrong-answer-item">
                <div className="question">
                  <span style={{ color: '#1677ff' }}>Q{idx + 1}.</span> {item.question}
                </div>
                <List
                  size="small"
                  dataSource={item.options}
                  renderItem={(opt: string, i: number) => {
                    const label = ['A', 'B', 'C', 'D'][i]
                    const isUserWrong = label === item.userAnswer && label !== item.correctAnswer
                    const isCorrect = label === item.correctAnswer
                    return (
                      <List.Item
                        style={{
                          padding: '8px 12px',
                          background: isCorrect ? '#f6ffed' : isUserWrong ? '#fff1f0' : 'transparent',
                          borderRadius: 4
                        }}
                      >
                        <Space>
                          {isUserWrong && <span className="wrong-tag">✗ 您的答案</span>}
                          {isCorrect && <span className="correct-tag">✓ 正确答案</span>}
                          <span>{label}. {opt}</span>
                        </Space>
                      </List.Item>
                    )
                  }}
                />
                {item.explanation && (
                  <div style={{
                    marginTop: 8,
                    padding: '8px 12px',
                    background: '#fffbe6',
                    borderLeft: '3px solid #faad14',
                    borderRadius: 4,
                    lineHeight: 1.6,
                    color: '#614700'
                  }}>
                    <strong style={{ color: '#d48806' }}>💡 错因解析：</strong>
                    {item.explanation}
                  </div>
                )}
              </div>
            )}
          />
        ) : (
          <Empty description="暂无错题记录" />
        )}
      </Modal>

      <Modal
        title="从课程生成考试"
        open={generateModalOpen}
        onOk={handleGenerateExam}
        onCancel={() => setGenerateModalOpen(false)}
        okText="生成考试"
        cancelText="取消"
        width={600}
      >
        <Form form={generateForm} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item
            name="course_id"
            label="选择课程"
            rules={[{ required: true, message: '请选择要生成考试的课程' }]}
          >
            <Select
              placeholder="请选择课程"
              onChange={(val) => {
                const course = courses.find(c => c.id === val)
                if (course) {
                  try {
                    const qs = JSON.parse(course.questions || '[]')
                    generateForm.setFieldsValue({ question_count: Math.min(5, qs.length) })
                  } catch {}
                }
              }}
            >
              {courses.map(c => {
                let qCount = 0
                try { qCount = JSON.parse(c.questions || '[]').length } catch {}
                return (
                  <Select.Option key={c.id} value={c.id}>
                    <Space>
                      {c.title}
                      <Tag color="blue">{c.category}</Tag>
                      <span style={{ color: '#999' }}>题库 {qCount} 题</span>
                    </Space>
                  </Select.Option>
                )
              })}
            </Select>
          </Form.Item>
          <Form.Item name="use_all" label="抽题方式">
            <Select style={{ width: '100%' }}>
              <Select.Option value={false}>抽取部分题目</Select.Option>
              <Select.Option value={true}>使用全部题目</Select.Option>
            </Select>
          </Form.Item>
          <Form.Item
            noStyle
            shouldUpdate={(prev, curr) => prev.use_all !== curr.use_all}
          >
            {({ getFieldValue }) =>
              !getFieldValue('use_all') ? (
                <Form.Item name="question_count" label="题目数量" rules={[{ required: true, message: '请输入题数' }]}>
                  <InputNumber min={1} max={50} style={{ width: '100%' }} placeholder="请输入题目数量" />
                </Form.Item>
              ) : null
            }
          </Form.Item>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="pass_score" label="及格分数" rules={[{ required: true }]}>
                <InputNumber min={0} max={100} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="duration" label="考试时长(分钟)" rules={[{ required: true }]}>
                <InputNumber min={5} max={240} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>

      <Modal
        title={
          <Space>
            <FileTextOutlined style={{ color: '#1677ff' }} />
            答题详情 - {currentResultDetail?.exam_title}
            <Tag color={currentResultDetail?.passed ? 'green' : 'red'}>
              {currentResultDetail?.passed ? '已通过' : '未通过'}
            </Tag>
            <Tag color="blue">{currentResultDetail?.driver_name}</Tag>
            <Tag color="purple">{currentResultDetail?.score}分</Tag>
          </Space>
        }
        open={resultDetailOpen}
        onCancel={() => setResultDetailOpen(false)}
        width={860}
        footer={[
          <Space key="footer">
            {currentResultDetail?.passed && (
              <Button icon={<SafetyCertificateOutlined />} onClick={() => showCertificate(currentResultDetail!)}>
                查看证书
              </Button>
            )}
            {!currentResultDetail?.passed && currentResultDetailQuestions.filter(q => !q.isCorrect).length > 0 && (
              <Button onClick={() => reviewWrongAnswers(currentResultDetail!)}>
                错题回看
              </Button>
            )}
            <Button type="primary" onClick={() => setResultDetailOpen(false)}>
              关闭
            </Button>
          </Space>
        ]}
      >
        {currentResultDetail && (
          <div>
            <Row gutter={16} style={{ marginBottom: 16 }}>
              <Col span={6}>
                <Card size="small">
                  <Statistic title="总题数" value={currentResultDetailQuestions.length} />
                </Card>
              </Col>
              <Col span={6}>
                <Card size="small">
                  <Statistic
                    title="答对"
                    value={currentResultDetailQuestions.filter(q => q.isCorrect).length}
                    valueStyle={{ color: '#52c41a' }}
                  />
                </Card>
              </Col>
              <Col span={6}>
                <Card size="small">
                  <Statistic
                    title="答错"
                    value={currentResultDetailQuestions.filter(q => !q.isCorrect).length}
                    valueStyle={{ color: '#ff4d4f' }}
                  />
                </Card>
              </Col>
              <Col span={6}>
                <Card size="small">
                  <Statistic
                    title="正确率"
                    value={currentResultDetailQuestions.length > 0
                      ? Math.round(currentResultDetailQuestions.filter(q => q.isCorrect).length / currentResultDetailQuestions.length * 100)
                      : 0}
                    suffix="%"
                  />
                </Card>
              </Col>
            </Row>
            <Divider style={{ margin: '12px 0' }} />
            <div style={{ maxHeight: 500, overflowY: 'auto', paddingRight: 8 }}>
              {currentResultDetailQuestions.map((q, idx) => (
                <Card
                  key={idx}
                  size="small"
                  style={{ marginBottom: 12, borderLeft: q.isCorrect ? '3px solid #52c41a' : '3px solid #ff4d4f' }}
                  title={
                    <Space>
                      <span style={{ color: q.isCorrect ? '#52c41a' : '#ff4d4f', fontWeight: 600 }}>
                        {q.isCorrect ? '✓' : '✗'} Q{idx + 1}.
                      </span>
                      <span>{q.question}</span>
                    </Space>
                  }
                >
                  <Space direction="vertical" style={{ width: '100%' }}>
                    {q.options?.map((opt: string, i: number) => {
                      const label = ['A', 'B', 'C', 'D'][i]
                      const isUser = label === q.userAnswer
                      const isCorrect = label === q.answer
                      let bg = 'transparent'
                      if (isCorrect) bg = '#f6ffed'
                      else if (isUser && !isCorrect) bg = '#fff1f0'
                      return (
                        <div
                          key={i}
                          style={{
                            padding: '8px 12px',
                            background: bg,
                            borderRadius: 4,
                            display: 'flex',
                            justifyContent: 'space-between'
                          }}
                        >
                          <span>{label}. {opt}</span>
                          <Space>
                            {isUser && <Tag color={isCorrect ? 'green' : 'red'}>您的选择</Tag>}
                            {isCorrect && <Tag color="blue">正确答案</Tag>}
                          </Space>
                        </div>
                      )
                    })}
                    {!q.isCorrect && q.explanation && (
                      <div style={{ padding: 8, background: '#fffbe6', borderRadius: 4 }}>
                        <span style={{ color: '#d48806', fontWeight: 600 }}>💡 解析：</span>
                        {q.explanation}
                      </div>
                    )}
                  </Space>
                </Card>
              ))}
            </div>
          </div>
        )}
      </Modal>

      <Modal
        title="合格证书"
        open={certificateOpen}
        onCancel={() => setCertificateOpen(false)}
        width={860}
        footer={[
          <Button onClick={() => setCertificateOpen(false)}>关闭</Button>,
          <Button type="primary">下载证书</Button>
        ]}
      >
        <div className="certificate">
          <div className="seal">安全培训<br />合格证书</div>
          <h1>合 格 证 书</h1>
          <h2>CERTIFICATE OF COMPLETION</h2>
          <div className="content">
            <p style={{ textIndent: '2em' }}>
              兹证明 <span className="highlight">{currentWrongResult?.driver_name || '_______'}</span>
              同志，已完成
              <span className="highlight">{currentWrongResult?.exam_title || '___________'}</span>
              培训课程的全部学习内容，并通过结业考核，成绩合格。
            </p>
            <p style={{ marginTop: 24 }}>
              考试成绩：<span className="highlight">{currentWrongResult?.score}</span> 分
            </p>
            <p>
              证书编号：<span className="highlight" style={{ fontFamily: 'monospace' }}>
                {currentWrongResult?.certificate_no || '___________'}
              </span>
            </p>
          </div>
          <div className="footer">
            <div>
              <p>发证单位：车队安全管理办公室</p>
              <p>发证日期：{currentWrongResult?.completed_at?.substring(0, 10) || dayjs().format('YYYY-MM-DD')}</p>
            </div>
            <div style={{ textAlign: 'right' }}>
              <Avatar size={64} style={{ backgroundColor: '#1677ff' }} icon={<SafetyCertificateOutlined />} />
            </div>
          </div>
        </div>
      </Modal>
    </div>
  )
}
