import { useState, useEffect, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  Card, Descriptions, Tag, Button, Space, Tabs, Modal, Form, Input, Select,
  DatePicker, message, List, Avatar, Timeline, Row, Col, Progress, Empty,
  Popconfirm, Divider, Badge, Tooltip
} from 'antd'
import {
  ArrowLeftOutlined,
  VideoCameraOutlined,
  AlertOutlined,
  CheckCircleOutlined,
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  ClockCircleOutlined,
  UserOutlined,
  ExclamationCircleOutlined,
  FlagOutlined,
  FileTextOutlined
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { v4 as uuidv4 } from 'uuid'
import { IncidentService } from '@/services/db'
import type { Incident, RiskPoint, CorrectiveTask } from '@/types'

const { TextArea } = Input

const SEVERITY_COLORS: Record<string, string> = {
  '轻微': 'blue',
  '一般': 'orange',
  '严重': 'red',
  '重大': 'magenta'
}

const RISK_COLORS: Record<string, string> = {
  '高': 'high',
  '中': 'medium',
  '低': 'low'
}

const TASK_STATUS: Record<string, { text: string; color: string }> = {
  pending: { text: '待处理', color: 'orange' },
  in_progress: { text: '进行中', color: 'blue' },
  completed: { text: '已完成', color: 'green' }
}

export default function IncidentDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const videoRef = useRef<HTMLVideoElement>(null)
  const [incident, setIncident] = useState<Incident | null>(null)
  const [riskPoints, setRiskPoints] = useState<RiskPoint[]>([])
  const [tasks, setTasks] = useState<CorrectiveTask[]>([])
  const [loading, setLoading] = useState(true)
  const [riskModalOpen, setRiskModalOpen] = useState(false)
  const [taskModalOpen, setTaskModalOpen] = useState(false)
  const [riskForm] = Form.useForm()
  const [taskForm] = Form.useForm()
  const [currentVideoTime, setCurrentVideoTime] = useState('00:00')

  useEffect(() => {
    if (id) loadData()
  }, [id])

  async function loadData() {
    setLoading(true)
    const [i, r, t] = await Promise.all([
      IncidentService.getById(id!),
      IncidentService.getRiskPoints(id!),
      IncidentService.getTasks(id!)
    ])
    setIncident(i || null)
    setRiskPoints(r)
    setTasks(t)
    setLoading(false)
  }

  function handleTimeUpdate() {
    if (videoRef.current) {
      const time = videoRef.current.currentTime
      const mins = Math.floor(time / 60)
      const secs = Math.floor(time % 60)
      setCurrentVideoTime(`${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`)
    }
  }

  function openAddRisk() {
    riskForm.resetFields()
    riskForm.setFieldsValue({
      timestamp: currentVideoTime,
      severity: '中'
    })
    setRiskModalOpen(true)
  }

  async function handleAddRisk() {
    try {
      const values = await riskForm.validateFields()
      await IncidentService.addRiskPoint({
        id: uuidv4(),
        incident_id: id!,
        timestamp: values.timestamp,
        description: values.description,
        category: values.category,
        severity: values.severity
      })
      message.success('风险点已标记')
      setRiskModalOpen(false)
      const r = await IncidentService.getRiskPoints(id!)
      setRiskPoints(r)
    } catch (e) {
      console.error(e)
    }
  }

  async function handleDeleteRisk(riskId: string) {
    await IncidentService.deleteRiskPoint(riskId)
    message.success('已删除')
    const r = await IncidentService.getRiskPoints(id!)
    setRiskPoints(r)
  }

  function openAddTask() {
    taskForm.resetFields()
    taskForm.setFieldsValue({
      status: 'pending'
    })
    setTaskModalOpen(true)
  }

  async function handleAddTask() {
    try {
      const values = await taskForm.validateFields()
      await IncidentService.addTask({
        id: uuidv4(),
        incident_id: id!,
        title: values.title,
        description: values.description,
        assignee: values.assignee,
        due_date: values.due_date ? values.due_date.format('YYYY-MM-DD') : '',
        status: values.status
      })
      message.success('整改任务已创建')
      setTaskModalOpen(false)
      const t = await IncidentService.getTasks(id!)
      setTasks(t)
    } catch (e) {
      console.error(e)
    }
  }

  async function handleUpdateTaskStatus(taskId: string, status: string) {
    const completedAt = status === 'completed' ? dayjs().format('YYYY-MM-DD HH:mm:ss') : undefined
    await IncidentService.updateTask(taskId, status, completedAt)
    message.success('状态已更新')
    const t = await IncidentService.getTasks(id!)
    setTasks(t)
  }

  function seekToTimestamp(timeStr: string) {
    if (!videoRef.current) return
    const parts = timeStr.split(':')
    const seconds = parseInt(parts[0]) * 60 + parseInt(parts[1])
    videoRef.current.currentTime = seconds
  }

  const completedTasks = tasks.filter(t => t.status === 'completed').length
  const taskCompletionRate = tasks.length > 0 ? Math.round((completedTasks / tasks.length) * 100) : 0

  if (loading) {
    return <Card loading style={{ minHeight: 400 }} />
  }

  if (!incident) {
    return (
      <Card>
        <Empty description="事件不存在" />
        <div style={{ textAlign: 'center', marginTop: 16 }}>
          <Button onClick={() => navigate('/incidents')}>返回事件列表</Button>
        </div>
      </Card>
    )
  }

  return (
    <div className="page-container">
      <div style={{ marginBottom: 16 }}>
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/incidents')}>
          返回事件列表
        </Button>
      </div>

      <Card
        title={
          <Space>
            <AlertOutlined style={{ color: '#ff4d4f' }} />
            <span>事件复盘 - {incident.type}</span>
            <Tag color={SEVERITY_COLORS[incident.severity]}>{incident.severity}</Tag>
            <Tag color={incident.status === 'completed' ? 'green' : incident.status === 'reviewing' ? 'blue' : 'orange'}>
              {incident.status === 'pending' ? '待复盘' : incident.status === 'reviewing' ? '复盘中' : '已完成'}
            </Tag>
          </Space>
        }
        style={{ marginBottom: 16 }}
      >
        <Descriptions column={3} size="small" bordered>
          <Descriptions.Item label="事件编号" span={1}>
            <span style={{ fontFamily: 'monospace', color: '#1677ff' }}>{incident.id}</span>
          </Descriptions.Item>
          <Descriptions.Item label="发生时间">
            {incident.incident_date} {incident.incident_time || ''}
          </Descriptions.Item>
          <Descriptions.Item label="发生地点">{incident.location}</Descriptions.Item>
          <Descriptions.Item label="线路">{incident.route || '-'}</Descriptions.Item>
          <Descriptions.Item label="车牌号">{incident.vehicle_no}</Descriptions.Item>
          <Descriptions.Item label="驾驶员">{incident.driver_name || '-'}</Descriptions.Item>
          <Descriptions.Item label="事件描述" span={3}>
            {incident.description}
          </Descriptions.Item>
        </Descriptions>
      </Card>

      <Tabs
        defaultActiveKey="1"
        size="large"
        items={[
          {
            key: '1',
            label: <span><VideoCameraOutlined /> 行车视频与风险标记</span>,
            children: (
              <Row gutter={16}>
                <Col xs={24} lg={16}>
                  <Card
                    title="行车记录仪视频"
                    extra={
                      <Space>
                        <Badge status="processing" text={currentVideoTime} />
                        <Button icon={<FlagOutlined />} type="primary" onClick={openAddRisk}>
                          标记当前时间为风险点
                        </Button>
                      </Space>
                    }
                  >
                    <div className="video-player">
                      <video
                        ref={videoRef}
                        controls
                        src={incident.video_path || 'https://www.w3schools.com/html/mov_bbb.mp4'}
                        style={{ width: '100%', maxHeight: 480 }}
                        onTimeUpdate={handleTimeUpdate}
                      />
                    </div>
                    {!incident.video_path && (
                      <div style={{ padding: 16, textAlign: 'center', color: '#999' }}>
                        <VideoCameraOutlined style={{ fontSize: 48, color: '#ccc' }} />
                        <p style={{ marginTop: 12 }}>暂无视频文件，可在编辑事件时上传</p>
                      </div>
                    )}
                  </Card>
                </Col>
                <Col xs={24} lg={8}>
                  <Card
                    title={<Space><ExclamationCircleOutlined style={{ color: '#fa8c16' }} /> 已标记风险点 ({riskPoints.length})</Space>}
                    extra={<Button size="small" type="primary" icon={<PlusOutlined />} onClick={openAddRisk}>添加</Button>}
                    bodyStyle={{ padding: 0 }}
                  >
                    {riskPoints.length > 0 ? (
                      <List
                        dataSource={riskPoints}
                        renderItem={(item) => (
                          <List.Item
                            style={{ padding: 12, borderBottom: '1px solid #f0f0f0' }}
                            extra={
                              <Popconfirm title="删除此风险点？" onConfirm={() => handleDeleteRisk(item.id)}>
                                <Button type="text" size="small" danger icon={<DeleteOutlined />} />
                              </Popconfirm>
                            }
                          >
                            <List.Item.Meta
                              avatar={
                                <Tooltip title="点击跳转到视频对应时间">
                                  <Button
                                    type="primary"
                                    shape="circle"
                                    size="small"
                                    icon={<VideoCameraOutlined />}
                                    onClick={() => seekToTimestamp(item.timestamp)}
                                    style={{ backgroundColor: RISK_COLORS[item.severity] === 'high' ? '#ff4d4f' : RISK_COLORS[item.severity] === 'medium' ? '#fa8c16' : '#faad14' }}
                                  />
                                </Tooltip>
                              }
                              title={
                                <Space>
                                  <Tag color="blue" style={{ fontFamily: 'monospace' }}>{item.timestamp}</Tag>
                                  <span className={`risk-marker ${RISK_COLORS[item.severity]}`}>{item.severity}风险</span>
                                  <Tag>{item.category}</Tag>
                                </Space>
                              }
                              description={item.description}
                            />
                          </List.Item>
                        )}
                      />
                    ) : (
                      <Empty description="暂无风险点标记" style={{ padding: 40 }} />
                    )}
                  </Card>
                </Col>
              </Row>
            )
          },
          {
            key: '2',
            label: <span><FileTextOutlined /> 整改任务跟踪 ({completedTasks}/{tasks.length})</span>,
            children: (
              <div>
                <Card style={{ marginBottom: 16 }}>
                  <Row gutter={16} align="middle">
                    <Col xs={24} sm={6}>
                      <Progress
                        type="dashboard"
                        percent={taskCompletionRate}
                        size={120}
                        strokeColor={taskCompletionRate === 100 ? '#52c41a' : '#1677ff'}
                      />
                    </Col>
                    <Col xs={24} sm={18}>
                      <Space direction="vertical" style={{ width: '100%' }}>
                        <div>
                          <strong>整改任务完成情况</strong>
                          <span style={{ marginLeft: 12, color: '#666' }}>
                            共 {tasks.length} 项任务，已完成 {completedTasks} 项，
                            待处理 {tasks.filter(t => t.status === 'pending').length} 项
                          </span>
                        </div>
                        <Button type="primary" icon={<PlusOutlined />} style={{ width: 140 }} onClick={openAddTask}>
                          创建整改任务
                        </Button>
                      </Space>
                    </Col>
                  </Row>
                </Card>

                {tasks.length > 0 ? (
                  <Timeline
                    mode="left"
                    items={tasks.map(task => ({
                      color: task.status === 'completed' ? 'green' : task.status === 'in_progress' ? 'blue' : 'orange',
                      dot: task.status === 'completed' ? <CheckCircleOutlined /> : <AlertOutlined />,
                      children: (
                        <Card size="small" style={{ marginBottom: 8 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                            <div style={{ flex: 1 }}>
                              <Space wrap>
                                <strong style={{ fontSize: 15 }}>{task.title}</strong>
                                <Tag color={TASK_STATUS[task.status]?.color}>{TASK_STATUS[task.status]?.text}</Tag>
                              </Space>
                              {task.description && (
                                <p style={{ margin: '8px 0', color: '#666' }}>{task.description}</p>
                              )}
                              <Space style={{ color: '#999', fontSize: 13 }}>
                                <span><UserOutlined /> 负责人：{task.assignee}</span>
                                <span><ClockCircleOutlined /> 截止日期：{task.due_date || '未设置'}</span>
                                {task.completed_at && <span><CheckCircleOutlined /> 完成时间：{task.completed_at}</span>}
                              </Space>
                            </div>
                            <Space>
                              {task.status !== 'in_progress' && task.status !== 'completed' && (
                                <Button size="small" onClick={() => handleUpdateTaskStatus(task.id, 'in_progress')}>
                                  开始处理
                                </Button>
                              )}
                              {task.status !== 'completed' && (
                                <Button size="small" type="primary" onClick={() => handleUpdateTaskStatus(task.id, 'completed')}>
                                  标记完成
                                </Button>
                              )}
                            </Space>
                          </div>
                        </Card>
                      )
                    }))}
                  />
                ) : (
                  <Card>
                    <Empty description="暂无整改任务，点击上方按钮创建" />
                  </Card>
                )}
              </div>
            )
          },
          {
            key: '3',
            label: <span><FileTextOutlined /> 复盘报告</span>,
            children: (
              <Card>
                <Divider orientation="left"><strong>事件概况</strong></Divider>
                <p><strong>事件类型：</strong>{incident.type}</p>
                <p><strong>发生时间：</strong>{incident.incident_date} {incident.incident_time || ''}</p>
                <p><strong>发生地点：</strong>{incident.location}</p>
                <p><strong>涉事车辆：</strong>{incident.vehicle_no}</p>
                <p><strong>驾驶员：</strong>{incident.driver_name || '未登记'}</p>
                <p><strong>严重程度：</strong><Tag color={SEVERITY_COLORS[incident.severity]}>{incident.severity}</Tag></p>
                <p><strong>事件经过：</strong>{incident.description}</p>

                <Divider orientation="left"><strong>风险分析（{riskPoints.length}个风险点）</strong></Divider>
                {riskPoints.length > 0 ? (
                  <List
                    dataSource={riskPoints}
                    renderItem={(item, idx) => (
                      <List.Item>
                        <List.Item.Meta
                          avatar={<Avatar style={{ backgroundColor: RISK_COLORS[item.severity] === 'high' ? '#ff4d4f' : '#fa8c16' }}>{idx + 1}</Avatar>}
                          title={
                            <Space>
                              <span style={{ fontFamily: 'monospace' }}>[{item.timestamp}]</span>
                              <span className={`risk-marker ${RISK_COLORS[item.severity]}`}>{item.severity}风险</span>
                              <Tag>{item.category}</Tag>
                            </Space>
                          }
                          description={item.description}
                        />
                      </List.Item>
                    )}
                  />
                ) : (
                  <p style={{ color: '#999' }}>暂无风险点分析</p>
                )}

                <Divider orientation="left"><strong>整改措施（{tasks.length}项任务）</strong></Divider>
                {tasks.length > 0 ? (
                  <List
                    dataSource={tasks}
                    renderItem={(item, idx) => (
                      <List.Item>
                        <List.Item.Meta
                          avatar={<Avatar style={{ backgroundColor: item.status === 'completed' ? '#52c41a' : '#1677ff' }}>{idx + 1}</Avatar>}
                          title={
                            <Space>
                              <span>{item.title}</span>
                              <Tag color={TASK_STATUS[item.status]?.color}>{TASK_STATUS[item.status]?.text}</Tag>
                            </Space>
                          }
                          description={
                            <div>
                              {item.description && <p style={{ margin: '4px 0' }}>{item.description}</p>}
                              <span style={{ color: '#999' }}>负责人：{item.assignee} · 截止：{item.due_date || '未设置'}</span>
                            </div>
                          }
                        />
                      </List.Item>
                    )}
                  />
                ) : (
                  <p style={{ color: '#999' }}>暂无整改任务</p>
                )}
              </Card>
            )
          }
        ]}
      />

      <Modal
        title="标记风险点"
        open={riskModalOpen}
        onOk={handleAddRisk}
        onCancel={() => setRiskModalOpen(false)}
        okText="确定"
        cancelText="取消"
      >
        <Form form={riskForm} layout="vertical" style={{ marginTop: 16 }}>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="timestamp" label="视频时间点" rules={[{ required: true }]}>
                <Input placeholder="如 00:35" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="severity" label="风险等级" rules={[{ required: true }]}>
                <Select>
                  <Select.Option value="高">高风险</Select.Option>
                  <Select.Option value="中">中风险</Select.Option>
                  <Select.Option value="低">低风险</Select.Option>
                </Select>
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="category" label="风险类别" rules={[{ required: true }]}>
            <Select>
              <Select.Option value="超速行驶">超速行驶</Select.Option>
              <Select.Option value="疲劳驾驶">疲劳驾驶</Select.Option>
              <Select.Option value="车距过近">车距过近</Select.Option>
              <Select.Option value="违规变道">违规变道</Select.Option>
              <Select.Option value="注意力不集中">注意力不集中</Select.Option>
              <Select.Option value="操作失误">操作失误</Select.Option>
              <Select.Option value="其他">其他</Select.Option>
            </Select>
          </Form.Item>
          <Form.Item name="description" label="风险描述" rules={[{ required: true, message: '请输入风险描述' }]}>
            <TextArea rows={3} placeholder="请详细描述该时间点存在的安全风险" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="创建整改任务"
        open={taskModalOpen}
        onOk={handleAddTask}
        onCancel={() => setTaskModalOpen(false)}
        okText="确定"
        cancelText="取消"
      >
        <Form form={taskForm} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item name="title" label="任务标题" rules={[{ required: true, message: '请输入任务标题' }]}>
            <Input placeholder="如：开展高速公路安全驾驶专项培训" />
          </Form.Item>
          <Form.Item name="description" label="任务描述">
            <TextArea rows={3} placeholder="请详细描述整改要求和预期目标" />
          </Form.Item>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="assignee" label="负责人" rules={[{ required: true }]}>
                <Select placeholder="请选择负责人">
                  <Select.Option value="张建国">张建国</Select.Option>
                  <Select.Option value="李明华">李明华</Select.Option>
                  <Select.Option value="王志强">王志强</Select.Option>
                  <Select.Option value="李安全">李安全（安全主管）</Select.Option>
                  <Select.Option value="赵调度">赵调度</Select.Option>
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="due_date" label="截止日期">
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="status" label="初始状态" rules={[{ required: true }]}>
            <Select>
              <Select.Option value="pending">待处理</Select.Option>
              <Select.Option value="in_progress">进行中</Select.Option>
            </Select>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
