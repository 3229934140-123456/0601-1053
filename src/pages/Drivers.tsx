import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Table, Button, Space, Tag, Modal, Form, Input, DatePicker, Select,
  message, Popconfirm, Card, Descriptions, Tabs, List, Avatar, Progress,
  Row, Col, Statistic, Divider, InputNumber
} from 'antd'
import {
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  EyeOutlined,
  WarningOutlined,
  IdcardOutlined,
  CarOutlined,
  FileTextOutlined,
  SafetyCertificateOutlined,
  ExclamationCircleOutlined,
  PlayCircleOutlined,
  FileExportOutlined
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { v4 as uuidv4 } from 'uuid'
import { DriverService, ProgressService, ExamService, PlanService, FileService } from '@/services/db'
import type { Driver, DriverViolation, LearningProgress, ExamResult } from '@/types'

const { TextArea } = Input

export default function Drivers() {
  const navigate = useNavigate()
  const [drivers, setDrivers] = useState<Driver[]>([])
  const [loading, setLoading] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [detailOpen, setDetailOpen] = useState(false)
  const [violationModalOpen, setViolationModalOpen] = useState(false)
  const [editingDriver, setEditingDriver] = useState<Driver | null>(null)
  const [currentDriver, setCurrentDriver] = useState<Driver | null>(null)
  const [violations, setViolations] = useState<DriverViolation[]>([])
  const [progressList, setProgressList] = useState<LearningProgress[]>([])
  const [examResults, setExamResults] = useState<ExamResult[]>([])
  const [driverAttendance, setDriverAttendance] = useState<any[]>([])
  const [form] = Form.useForm()
  const [violationForm] = Form.useForm()
  const [searchText, setSearchText] = useState('')

  useEffect(() => {
    loadDrivers()
  }, [])

  async function loadDrivers() {
    setLoading(true)
    const data = await DriverService.getAll()
    setDrivers(data)
    setLoading(false)
  }

  async function openDetail(driver: Driver) {
    setCurrentDriver(driver)
    const [v, p, e, a] = await Promise.all([
      DriverService.getViolations(driver.id),
      ProgressService.getByDriver(driver.id),
      ExamService.getResults(),
      PlanService.getAttendanceByDriver(driver.id)
    ])
    setViolations(v)
    setProgressList(p)
    setExamResults(e.filter(r => r.driver_id === driver.id))
    setDriverAttendance(a)
    setDetailOpen(true)
  }

  function getAttendanceStatusTag(status: string) {
    if (status === 'checked_in') return <Tag color="green">已签到</Tag>
    if (status === 'absent') return <Tag color="red">缺勤</Tag>
    return <Tag color="orange">待参加</Tag>
  }

  async function exportDriverArchive() {
    if (!currentDriver) return
    const d = currentDriver
    let md = `# ${d.name} - 培训考试档案\n\n`
    md += `**工号：** ${d.employee_no}  \n`
    md += `**导出日期：** ${dayjs().format('YYYY-MM-DD HH:mm')}\n\n`

    md += `---\n\n## 一、课程学习情况\n\n`
    if (progressList.length === 0) {
      md += `> 暂无课程学习记录\n\n`
    } else {
      md += `| 课程名称 | 分类 | 完成进度 | 完成状态 | 完成时间 |\n`
      md += `| --- | --- | --- | --- | --- |\n`
      for (const p of progressList) {
        md += `| ${p.course_title || '-'} | ${p.course_category || '-'} | ${p.progress}% | ${p.completed ? '✅ 已完成' : '🔄 学习中'} | ${p.completed_at || '-'} |\n`
      }
      md += `\n`
    }

    md += `---\n\n## 二、考试成绩与证书\n\n`
    if (examResults.length === 0) {
      md += `> 暂无考试记录\n\n`
    } else {
      md += `| 考试名称 | 得分 | 是否通过 | 证书编号 | 完成时间 |\n`
      md += `| --- | --- | --- | --- | --- |\n`
      for (const r of examResults) {
        md += `| ${r.exam_title || '-'} | ${r.score}分 | ${r.passed ? '✅ 合格' : '❌ 不合格'} | ${r.certificate_no || '-'} | ${r.completed_at || '-'} |\n`
      }
      md += `\n`
    }

    md += `---\n\n## 三、错题摘要\n\n`
    const allWrong: any[] = []
    for (const r of examResults) {
      try {
        const wrongList = r.wrong_answers ? JSON.parse(r.wrong_answers as any) : []
        if (Array.isArray(wrongList)) {
          for (const w of wrongList) {
            allWrong.push({ ...w, exam_title: r.exam_title, completed_at: r.completed_at })
          }
        }
      } catch (e) {
        // ignore parse errors
      }
    }
    if (allWrong.length === 0) {
      md += `> 暂无错题记录，成绩表现优秀！\n\n`
    } else {
      allWrong.slice(0, 50).forEach((w, idx) => {
        md += `### 错题 ${idx + 1}（${w.exam_title || '考试'} · ${w.completed_at || ''}）\n\n`
        md += `**题目：** ${w.question || ''}\n\n`
        md += `**你的答案：** ${w.user_answer || '(未作答)'}\n`
        md += `**正确答案：** ${w.correct_answer || ''}\n`
        if (w.explanation) md += `**错因解析：** ${w.explanation}\n`
        md += `\n---\n\n`
      })
    }

    try {
      const defaultName = `${d.name}_培训考试档案_${dayjs().format('YYYYMMDD')}.md`
      const ok = await FileService.saveReport(md, defaultName)
      if (ok) message.success('培训考试档案已导出成功')
      else message.warning('已取消导出')
    } catch (e) {
      console.error(e)
      message.error('导出失败')
    }
  }

  function openCreate() {
    setEditingDriver(null)
    form.resetFields()
    setModalOpen(true)
  }

  function openEdit(driver: Driver) {
    setEditingDriver(driver)
    form.setFieldsValue({
      ...driver,
      license_expiry: driver.license_expiry ? dayjs(driver.license_expiry) : null,
      qualification_expiry: driver.qualification_expiry ? dayjs(driver.qualification_expiry) : null,
      health_check_date: driver.health_check_date ? dayjs(driver.health_check_date) : null,
      health_check_expiry: driver.health_check_expiry ? dayjs(driver.health_check_expiry) : null
    })
    setModalOpen(true)
  }

  async function handleSubmit() {
    try {
      const values = await form.validateFields()
      const data = {
        ...values,
        id: editingDriver?.id || uuidv4(),
        license_expiry: values.license_expiry?.format('YYYY-MM-DD') || '',
        qualification_expiry: values.qualification_expiry?.format('YYYY-MM-DD') || '',
        health_check_date: values.health_check_date?.format('YYYY-MM-DD') || '',
        health_check_expiry: values.health_check_expiry?.format('YYYY-MM-DD') || ''
      }

      if (editingDriver) {
        await DriverService.update(editingDriver.id, data)
        message.success('司机信息已更新')
      } else {
        await DriverService.create(data)
        message.success('司机档案已创建')
      }

      setModalOpen(false)
      loadDrivers()
    } catch (e) {
      console.error(e)
    }
  }

  async function handleDelete(id: string) {
    await DriverService.delete(id)
    message.success('已删除')
    loadDrivers()
  }

  function openAddViolation() {
    violationForm.resetFields()
    setViolationModalOpen(true)
  }

  async function handleAddViolation() {
    try {
      const values = await violationForm.validateFields()
      await DriverService.addViolation({
        id: uuidv4(),
        driver_id: currentDriver!.id,
        violation_date: values.violation_date.format('YYYY-MM-DD'),
        violation_type: values.violation_type,
        description: values.description,
        points: values.points || 0,
        fine: values.fine || 0
      })
      message.success('违章记录已添加')
      setViolationModalOpen(false)
      const v = await DriverService.getViolations(currentDriver!.id)
      setViolations(v)
    } catch (e) {
      console.error(e)
    }
  }

  function getExpiryStatus(date: string, warningMonths = 3) {
    if (!date) return { color: 'default', text: '未设置' }
    const diff = dayjs(date).diff(dayjs(), 'day')
    if (diff < 0) return { color: 'red', text: `已过期${Math.abs(diff)}天` }
    if (diff < warningMonths * 30) return { color: 'orange', text: `${diff}天后到期` }
    return { color: 'green', text: `有效（剩余${diff}天）` }
  }

  const filteredDrivers = drivers.filter(d =>
    !searchText ||
    d.name.includes(searchText) ||
    d.employee_no.includes(searchText) ||
    d.phone.includes(searchText)
  )

  const totalPoints = violations.reduce((sum, v) => sum + v.points, 0)
  const totalFines = violations.reduce((sum, v) => sum + v.fine, 0)

  const columns = [
    {
      title: '姓名',
      dataIndex: 'name',
      width: 100,
      render: (v, record) => (
        <a onClick={() => openDetail(record as Driver)}>
          <Avatar size={24} icon={<IdcardOutlined />} style={{ marginRight: 8, backgroundColor: '#1677ff' }} />
          {v}
        </a>
      )
    },
    { title: '工号', dataIndex: 'employee_no', width: 120 },
    { title: '联系电话', dataIndex: 'phone', width: 130 },
    { title: '驾照类型', dataIndex: 'license_type', width: 90 },
    {
      title: '驾照有效期',
      dataIndex: 'license_expiry',
      width: 150,
      render: (v, record) => {
        const s = getExpiryStatus(record.license_expiry)
        return (
          <Space>
            {v}
            <Tag color={s.color}>{s.text}</Tag>
          </Space>
        )
      }
    },
    {
      title: '从业资格证',
      dataIndex: 'qualification_expiry',
      width: 150,
      render: (v, record) => {
        const s = getExpiryStatus(record.qualification_expiry)
        return (
          <Space>
            {v}
            <Tag color={s.color}>{s.text}</Tag>
          </Space>
        )
      }
    },
    {
      title: '体检有效期',
      dataIndex: 'health_check_expiry',
      width: 150,
      render: (v, record) => {
        const s = getExpiryStatus(record.health_check_expiry)
        return (
          <Space>
            {v}
            <Tag color={s.color}>{s.text}</Tag>
          </Space>
        )
      }
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 80,
      render: (s) => s === 'active' ? <Tag color="green">在职</Tag> : <Tag color="default">离职</Tag>
    },
    {
      title: '操作',
      key: 'action',
      width: 180,
      render: (_, record) => (
        <Space size="small">
          <Button type="link" size="small" icon={<EyeOutlined />} onClick={() => openDetail(record as Driver)}>详情</Button>
          <Button type="link" size="small" icon={<EditOutlined />} onClick={() => openEdit(record as Driver)}>编辑</Button>
          <Popconfirm title="确定删除该司机档案？" onConfirm={() => handleDelete(record.id)}>
            <Button type="link" size="small" danger icon={<DeleteOutlined />}>删除</Button>
          </Popconfirm>
        </Space>
      )
    }
  ]

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-title">司机档案管理</div>
        <Space>
          <Input.Search
            placeholder="搜索姓名/工号/电话"
            allowClear
            style={{ width: 240 }}
            onSearch={setSearchText}
            onChange={(e) => !e.target.value && setSearchText('')}
          />
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            新增司机
          </Button>
        </Space>
      </div>

      <Table
        rowKey="id"
        loading={loading}
        dataSource={filteredDrivers}
        columns={columns as any}
        pagination={{ pageSize: 10, showSizeChanger: true }}
      />

      <Modal
        title={editingDriver ? '编辑司机档案' : '新增司机档案'}
        open={modalOpen}
        onOk={handleSubmit}
        onCancel={() => setModalOpen(false)}
        width={700}
        okText="确定"
        cancelText="取消"
      >
        <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="name" label="姓名" rules={[{ required: true, message: '请输入姓名' }]}>
                <Input placeholder="请输入姓名" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="employee_no" label="工号" rules={[{ required: true, message: '请输入工号' }]}>
                <Input placeholder="请输入工号" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="phone" label="联系电话">
                <Input placeholder="请输入联系电话" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="status" label="状态" rules={[{ required: true }]}>
                <Select>
                  <Select.Option value="active">在职</Select.Option>
                  <Select.Option value="inactive">离职</Select.Option>
                </Select>
              </Form.Item>
            </Col>
          </Row>

          <Divider orientation="left"><IdcardOutlined /> 证照信息</Divider>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="license_type" label="驾照类型">
                <Select placeholder="请选择驾照类型">
                  <Select.Option value="A1">A1 - 大型客车</Select.Option>
                  <Select.Option value="A2">A2 - 牵引车</Select.Option>
                  <Select.Option value="A3">A3 - 城市公交车</Select.Option>
                  <Select.Option value="B1">B1 - 中型客车</Select.Option>
                  <Select.Option value="B2">B2 - 大型货车</Select.Option>
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="license_no" label="驾驶证号">
                <Input placeholder="请输入驾驶证号" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="license_expiry" label="驾照有效期">
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="qualification_expiry" label="从业资格证有效期">
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>

          <Divider orientation="left"><SafetyCertificateOutlined /> 健康信息</Divider>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="health_check_date" label="最近体检日期">
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="health_check_expiry" label="体检有效期至">
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>

      <Modal
        title={
          <Space>
            <span>{currentDriver?.name} - 档案详情</span>
            <Button size="small" icon={<FileExportOutlined />} onClick={exportDriverArchive}>
              导出培训考试档案
            </Button>
          </Space>
        }
        open={detailOpen}
        onCancel={() => setDetailOpen(false)}
        footer={null}
        width={950}
      >
        {currentDriver && (
          <Tabs
            defaultActiveKey="1"
            items={[
              {
                key: '1',
                label: '基本信息',
                children: (
                  <div>
                    <Descriptions column={2} bordered size="small">
                      <Descriptions.Item label="姓名">{currentDriver.name}</Descriptions.Item>
                      <Descriptions.Item label="工号">{currentDriver.employee_no}</Descriptions.Item>
                      <Descriptions.Item label="联系电话">{currentDriver.phone}</Descriptions.Item>
                      <Descriptions.Item label="状态">
                        {currentDriver.status === 'active' ? <Tag color="green">在职</Tag> : <Tag color="default">离职</Tag>}
                      </Descriptions.Item>
                      <Descriptions.Item label="驾照类型">{currentDriver.license_type}</Descriptions.Item>
                      <Descriptions.Item label="驾驶证号">{currentDriver.license_no}</Descriptions.Item>
                      <Descriptions.Item label="驾照有效期">
                        <Space>
                          {currentDriver.license_expiry}
                          <Tag color={getExpiryStatus(currentDriver.license_expiry).color}>
                            {getExpiryStatus(currentDriver.license_expiry).text}
                          </Tag>
                        </Space>
                      </Descriptions.Item>
                      <Descriptions.Item label="从业资格证">
                        <Space>
                          {currentDriver.qualification_expiry}
                          <Tag color={getExpiryStatus(currentDriver.qualification_expiry).color}>
                            {getExpiryStatus(currentDriver.qualification_expiry).text}
                          </Tag>
                        </Space>
                      </Descriptions.Item>
                      <Descriptions.Item label="最近体检">{currentDriver.health_check_date}</Descriptions.Item>
                      <Descriptions.Item label="体检有效期">
                        <Space>
                          {currentDriver.health_check_expiry}
                          <Tag color={getExpiryStatus(currentDriver.health_check_expiry).color}>
                            {getExpiryStatus(currentDriver.health_check_expiry).text}
                          </Tag>
                        </Space>
                      </Descriptions.Item>
                    </Descriptions>

                    <Row gutter={16} style={{ marginTop: 24 }}>
                      <Col span={8}>
                        <Card>
                          <Statistic
                            title="累计违章次数"
                            value={violations.length}
                            prefix={<WarningOutlined style={{ color: '#ff4d4f' }} />}
                            valueStyle={{ color: '#ff4d4f' }}
                          />
                        </Card>
                      </Col>
                      <Col span={8}>
                        <Card>
                          <Statistic
                            title="累计扣分"
                            value={totalPoints}
                            suffix="分"
                            prefix={<ExclamationCircleOutlined style={{ color: '#fa8c16' }} />}
                            valueStyle={{ color: '#fa8c16' }}
                          />
                        </Card>
                      </Col>
                      <Col span={8}>
                        <Card>
                          <Statistic
                            title="累计罚款"
                            value={totalFines}
                            precision={2}
                            prefix="¥"
                            valueStyle={{ color: '#fa8c16' }}
                          />
                        </Card>
                      </Col>
                    </Row>
                  </div>
                )
              },
              {
                key: '2',
                label: `违章记录 (${violations.length})`,
                children: (
                  <div>
                    <div style={{ marginBottom: 16, textAlign: 'right' }}>
                      <Button type="primary" size="small" icon={<PlusOutlined />} onClick={openAddViolation}>
                        添加违章记录
                      </Button>
                    </div>
                    <List
                      dataSource={violations}
                      locale={{ emptyText: '暂无违章记录' }}
                      renderItem={(item) => (
                        <List.Item style={{ alignItems: 'flex-start' }}>
                          <List.Item.Meta
                            avatar={<Avatar icon={<WarningOutlined />} style={{ backgroundColor: '#ff4d4f' }} />}
                            title={
                              <Space>
                                <strong>{item.violation_type}</strong>
                                <Tag color="red">扣{item.points}分</Tag>
                                <Tag color="orange">罚款¥{item.fine}</Tag>
                              </Space>
                            }
                            description={
                              <div>
                                <div><CarOutlined /> 日期：{item.violation_date}</div>
                                {item.description && <div style={{ marginTop: 4 }}>📝 {item.description}</div>}
                              </div>
                            }
                          />
                        </List.Item>
                      )}
                    />
                  </div>
                )
              },
              {
                key: '3',
                label: `培训学习 (${progressList.length})`,
                children: (
                  <List
                    dataSource={progressList}
                    locale={{ emptyText: '暂无培训学习记录' }}
                    renderItem={(item) => (
                      <List.Item>
                        <List.Item.Meta
                          avatar={<Avatar icon={<FileTextOutlined />} style={{ backgroundColor: '#1677ff' }} />}
                          title={item.course_title || '未命名课程'}
                          description={
                            <div style={{ width: 400 }}>
                              <Progress percent={item.progress} size="small" status={item.completed ? 'success' : 'active'} />
                              <div style={{ fontSize: 12, color: '#999', marginTop: 4 }}>
                                {item.completed ? `✓ 已完成 · ${item.completed_at || ''}` : '学习中...'}
                              </div>
                            </div>
                          }
                        />
                      </List.Item>
                    )}
                  />
                )
              },
              {
                key: '4',
                label: `培训计划参训 (${driverAttendance.length})`,
                children: (
                  <List
                    dataSource={driverAttendance}
                    locale={{ emptyText: '暂无参训计划，请在培训计划中安排该司机' }}
                    renderItem={(item) => (
                      <List.Item
                        actions={item.course_id ? [
                          <Button
                            type="link"
                            size="small"
                            icon={<PlayCircleOutlined />}
                            onClick={() => navigate(`/courses/${item.course_id}`)}
                          >
                            进入课程
                          </Button>
                        ] : []}
                      >
                        <List.Item.Meta
                          avatar={
                            <Avatar
                              icon={item.status === 'checked_in' ? <SafetyCertificateOutlined /> : <FileTextOutlined />}
                              style={{
                                backgroundColor: item.status === 'checked_in' ? '#52c41a' : item.status === 'absent' ? '#ff4d4f' : '#fa8c16'
                              }}
                            />
                          }
                          title={
                            <Space>
                              <strong>{item.course_title || '未命名课程'}</strong>
                              {getAttendanceStatusTag(item.status)}
                            </Space>
                          }
                          description={
                            <div>
                              <div>📅 培训日期：{item.plan_date} {item.plan_time || ''}</div>
                              <div>📍 {item.location || '-'} · {item.route || ''} {item.vehicle_type || ''}</div>
                              {item.check_in_time && <div style={{ color: '#52c41a' }}>✓ 签到时间：{item.check_in_time}</div>}
                            </div>
                          }
                        />
                      </List.Item>
                    )}
                  />
                )
              },
              {
                key: '5',
                label: `考试成绩 (${examResults.length})`,
                children: (
                  <Table
                    size="small"
                    rowKey="id"
                    dataSource={examResults}
                    pagination={false}
                    columns={[
                      { title: '考试名称', dataIndex: 'exam_title' },
                      { title: '得分', dataIndex: 'score', render: (v) => <strong style={{ color: v >= 60 ? '#52c41a' : '#ff4d4f' }}>{v}分</strong> },
                      { title: '结果', dataIndex: 'passed', render: (v) => v ? <Tag color="green">合格</Tag> : <Tag color="red">不合格</Tag> },
                      {
                        title: '证书编号',
                        dataIndex: 'certificate_no',
                        render: (v) => v ? <span style={{ fontFamily: 'monospace' }}>{v}</span> : '-'
                      },
                      { title: '完成时间', dataIndex: 'completed_at' }
                    ]}
                  />
                )
              }
            ]}
          />
        )}
      </Modal>

      <Modal
        title="添加违章记录"
        open={violationModalOpen}
        onOk={handleAddViolation}
        onCancel={() => setViolationModalOpen(false)}
        width={500}
      >
        <Form form={violationForm} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item name="violation_date" label="违章日期" rules={[{ required: true, message: '请选择日期' }]}>
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="violation_type" label="违章类型" rules={[{ required: true, message: '请输入违章类型' }]}>
            <Select placeholder="请选择或输入">
              <Select.Option value="超速">超速</Select.Option>
              <Select.Option value="疲劳驾驶">疲劳驾驶</Select.Option>
              <Select.Option value="闯红灯">闯红灯</Select.Option>
              <Select.Option value="违规变道">违规变道</Select.Option>
              <Select.Option value="违规停车">违规停车</Select.Option>
              <Select.Option value="超载">超载</Select.Option>
              <Select.Option value="其他">其他</Select.Option>
            </Select>
          </Form.Item>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="points" label="扣分" rules={[{ required: true }]}>
                <InputNumber min={0} max={12} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="fine" label="罚款(元)" rules={[{ required: true }]}>
                <InputNumber min={0} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="description" label="详情描述">
            <TextArea rows={3} placeholder="请输入违章详情" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
