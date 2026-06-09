import { useState, useEffect } from 'react'
import {
  Table, Button, Space, Tag, Modal, Radio, Progress, Card, Row, Col,
  Result, Statistic, List, Avatar, Tabs, Select, Empty, message, Typography,
  Divider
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
  ClockCircleOutlined
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { v4 as uuidv4 } from 'uuid'
import { ExamService, DriverService } from '@/services/db'
import type { Exam, ExamResult, ExamQuestion, Driver } from '@/types'

const { Title, Paragraph } = Typography

export default function Exams() {
  const [exams, setExams] = useState<Exam[]>([])
  const [examResults, setExamResults] = useState<ExamResult[]>([])
  const [drivers, setDrivers] = useState<Driver[]>([])
  const [currentDriverId, setCurrentDriverId] = useState<string>('')
  const [loading, setLoading] = useState(false)
  const [examModalOpen, setExamModalOpen] = useState(false)
  const [wrongReviewOpen, setWrongReviewOpen] = useState(false)
  const [certificateOpen, setCertificateOpen] = useState(false)
  const [currentExam, setCurrentExam] = useState<Exam | null>(null)
  const [questions, setQuestions] = useState<ExamQuestion[]>([])
  const [currentQIndex, setCurrentQIndex] = useState(0)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [examResult, setExamResult] = useState<ExamResult | null>(null)
  const [wrongQuestions, setWrongQuestions] = useState<any[]>([])
  const [currentWrongResult, setCurrentWrongResult] = useState<ExamResult | null>(null)
  const [examSubmitted, setExamSubmitted] = useState(false)

  useEffect(() => {
    loadData()
  }, [])

  async function loadData() {
    setLoading(true)
    const [e, r, d] = await Promise.all([
      ExamService.getAll(),
      ExamService.getResults(),
      DriverService.getAll()
    ])
    setExams(e)
    setExamResults(r)
    setDrivers(d)
    if (d.length > 0) setCurrentDriverId(d[0].id)
    setLoading(false)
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
