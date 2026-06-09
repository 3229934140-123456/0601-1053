import { useState, useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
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
    if (d.length > 0) setCurrentDriverId(d[0].id)
    setLoading(false)

    if (location.state?.autoStartExamId && !autoStartedRef.current) {
      const targetExam = e.find((exam: Exam) => exam.id === location.state.autoStartExamId)
      if (targetExam) {
        autoStartedRef.current = true
        setTimeout(() => {
          startExam(targetExam)
          window.history.replaceState({}, document.title)
        }, 100)
      }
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

      await ExamService.create({
        id: uuidv4(),
        course_id: values.course_id,
        title: `${course.title} - 结业考试`,
        questions: JSON.stringify(examQuestions),
        pass_score: values.pass_score,
        duration: values.duration
      })

      message.success('考试生成成功！已出现在可参加考试列表中')
      setGenerateModalOpen(false)
      loadData()
    } catch (e) {
      console.error(e)
    }
  }

  function startExam(exam: Exam) {
    if (!currentDriverId) {
      message.warning('请先选择参考司机')
      return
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
          correctAnswer: q.answer
        })
      }
    })

    const score = Math.round((correctCount / questions.length) * 100)
    const passed = score >= currentExam.pass_score
    const certificateNo = passed ? `CERT${dayjs().format('YYYYMMDDHHmmss')}${uuidv4().substring(0, 4).toUpperCase()}` : ''

    const result: Partial<ExamResult> = {
      id: uuidv4(),
      exam_id: currentExam.id,
      driver_id: currentDriverId,
      score,
      passed: passed ? 1 : 0,
      answers: JSON.stringify(answers),
      wrong_answers: JSON.stringify(wrongList),
      completed_at: dayjs().format('YYYY-MM-DD HH:mm:ss'),
      certificate_no: certificateNo
    }

    await ExamService.submitResult(result)
    setExamResult(result as ExamResult)
    setWrongQuestions(wrongList)
    setExamSubmitted(true)
    loadData()
  }

  function reviewWrongAnswers(result: ExamResult) {
    setCurrentWrongResult(result)
    try {
      setWrongQuestions(JSON.parse(result.wrong_answers || '[]'))
    } catch {
      setWrongQuestions([])
    }
    setWrongReviewOpen(true)
  }

  function showCertificate(result: ExamResult) {
    setCurrentWrongResult(result)
    setCertificateOpen(true)
  }

  const driverName = drivers.find(d => d.id === currentDriverId)?.name || ''
  const myResults = examResults.filter(r => r.driver_id === currentDriverId)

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
            label: `我的考试记录 (${myResults.length})`,
            children: (
              <Table
                rowKey="id"
                loading={loading}
                dataSource={myResults}
                pagination={{ pageSize: 8 }}
                columns={[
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
                    title: '证书编号',
                    dataIndex: 'certificate_no',
                    width: 220,
                    render: (v) => v ? <span style={{ fontFamily: 'monospace', color: '#1677ff' }}>{v}</span> : '-'
                  },
                  { title: '完成时间', dataIndex: 'completed_at', width: 170 },
                  {
                    title: '操作',
                    key: 'action',
                    width: 200,
                    render: (_, record) => (
                      <Space>
                        {!record.passed && (
                          <Button size="small" onClick={() => reviewWrongAnswers(record as ExamResult)}>
                            错题回看
                          </Button>
                        )}
                        {record.passed && (
                          <Button size="small" type="link" icon={<SafetyCertificateOutlined />} onClick={() => showCertificate(record as ExamResult)}>
                            查看证书
                          </Button>
                        )}
                        <Button size="small" icon={<ReloadOutlined />} onClick={() => {
                          const exam = exams.find(e => e.id === record.exam_id)
                          if (exam) startExam(exam)
                        }}>
                          重考
                        </Button>
                      </Space>
                    )
                  }
                ]}
              />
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
              兹证明 <span className="highlight">{driverName || '_______'}</span>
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
