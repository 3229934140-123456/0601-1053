import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Table, Button, Space, Tag, Modal, Form, Select, DatePicker, TimePicker,
  Input, Switch, message, Popconfirm, Calendar, Card, Badge, Tooltip, Checkbox, Alert, Row, Col, InputNumber
} from 'antd'
import {
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  PlayCircleOutlined,
  BellOutlined,
  CheckInOutlined,
  CalendarOutlined,
  TeamOutlined
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { v4 as uuidv4 } from 'uuid'
import { PlanService, CourseService, DriverService } from '@/services/db'
import type { TrainingPlan, TrainingCourse, Driver, TrainingAttendance } from '@/types'

const { RangePicker } = DatePicker
const { TextArea } = Input

const STATUS_MAP: Record<string, { text: string; color: string }> = {
  pending: { text: '待开展', color: 'orange' },
  in_progress: { text: '进行中', color: 'blue' },
  completed: { text: '已完成', color: 'green' },
  cancelled: { text: '已取消', color: 'default' }
}

export default function TrainingPlans() {
  const navigate = useNavigate()
  const [allPlans, setAllPlans] = useState<TrainingPlan[]>([])
  const [plans, setPlans] = useState<TrainingPlan[]>([])
  const [courses, setCourses] = useState<TrainingCourse[]>([])
  const [drivers, setDrivers] = useState<Driver[]>([])
  const [loading, setLoading] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [batchModalOpen, setBatchModalOpen] = useState(false)
  const [attendanceOpen, setAttendanceOpen] = useState(false)
  const [editingPlan, setEditingPlan] = useState<TrainingPlan | null>(null)
  const [currentPlan, setCurrentPlan] = useState<TrainingPlan | null>(null)
  const [attendanceList, setAttendanceList] = useState<TrainingAttendance[]>([])
  const [calendarMode, setCalendarMode] = useState<'list' | 'calendar'>('list')
  const [form] = Form.useForm()
  const [batchForm] = Form.useForm()
  const [filterForm] = Form.useForm()
  const [selectedBatch, setSelectedBatch] = useState<string | ''>('')

  const batchOptions = Array.from(new Set(allPlans.map(p => p.batch_no).filter(Boolean) as string[])).map(b => ({
    label: `${b} (${allPlans.filter(p => p.batch_no === b).length}场)`,
    value: b
  }))

  useEffect(() => {
    loadAllData()
  }, [])

  async function loadAllData() {
    setLoading(true)
    const [p, c, d] = await Promise.all([
      PlanService.getAll(),
      CourseService.getAll(),
      DriverService.getAll()
    ])
    setAllPlans(p)
    setPlans(p)
    setCourses(c)
    setDrivers(d)
    setLoading(false)
  }

  function handleSearch() {
    const values = filterForm.getFieldsValue()
    let filtered = [...allPlans]

    if (values.course) {
      filtered = filtered.filter(p => p.course_id === values.course)
    }

    if (values.dateRange && values.dateRange.length === 2) {
      const [start, end] = values.dateRange
      filtered = filtered.filter(p => {
        const d = dayjs(p.plan_date)
        return d.isAfter(start.subtract(1, 'day')) && d.isBefore(end.add(1, 'day'))
      })
    }

    if (values.status) {
      filtered = filtered.filter(p => p.status === values.status)
    }

    if (values.batch_no) {
      filtered = filtered.filter(p => p.batch_no === values.batch_no)
    }

    setPlans(filtered)
    message.success(`查询完成，共 ${filtered.length} 条记录`)
  }

  function handleReset() {
    filterForm.resetFields()
    setSelectedBatch('')
    setPlans(allPlans)
    message.info('已重置筛选条件，显示全部数据')
  }

  function openCreate() {
    setEditingPlan(null)
    form.resetFields()
    setModalOpen(true)
  }

  function openEdit(plan: TrainingPlan) {
    setEditingPlan(plan)
    form.setFieldsValue({
      ...plan,
      plan_date: plan.plan_date ? dayjs(plan.plan_date) : null,
      plan_time: plan.plan_time ? dayjs(plan.plan_time, 'HH:mm') : null,
      reminder_enabled: !!plan.reminder_enabled
    })
    PlanService.getAttendance(plan.id).then(list => {
      form.setFieldsValue({ driver_ids: list.map(a => a.driver_id) })
    })
    setModalOpen(true)
  }

  async function handleSubmit() {
    try {
      const values = await form.validateFields()
      const data = {
        id: editingPlan?.id || uuidv4(),
        course_id: values.course_id,
        route: values.route,
        vehicle_type: values.vehicle_type,
        plan_date: values.plan_date.format('YYYY-MM-DD'),
        plan_time: values.plan_time ? values.plan_time.format('HH:mm') : '',
        location: values.location,
        status: values.status || 'pending',
        reminder_enabled: values.reminder_enabled ? 1 : 0,
        batch_no: editingPlan?.batch_no || `BATCH${dayjs().format('YYYYMMDDHHmmss')}`
      }

      if (editingPlan) {
        await PlanService.update(editingPlan.id, data)
        message.success('培训计划已更新')
      } else {
        await PlanService.create(data)
        message.success('培训计划已创建')
      }

      if (values.driver_ids && values.driver_ids.length > 0) {
        const existing = editingPlan ? await PlanService.getAttendance(editingPlan.id) : []
        const existingIds = new Set(existing.map(a => a.driver_id))
        for (const driverId of values.driver_ids) {
          if (!existingIds.has(driverId)) {
            await PlanService.addAttendance({
              id: uuidv4(),
              plan_id: data.id,
              driver_id: driverId,
              status: 'pending'
            })
          }
        }
      }

      setModalOpen(false)
      loadAllData()
    } catch (e) {
      console.error(e)
    }
  }

  async function handleDelete(id: string) {
    await PlanService.delete(id)
    message.success('已删除')
    loadAllData()
  }

  function openBatchCreate() {
    batchForm.resetFields()
    batchForm.setFieldsValue({
      reminder_enabled: true,
      status: 'pending',
      start_date: dayjs()
    })
    setBatchModalOpen(true)
  }

  async function handleBatchSubmit() {
    try {
      const values = await batchForm.validateFields()
      const batchNo = `BATCH${dayjs().format('YYYYMMDDHHmmss')}`
      const routes: string[] = values.routes || []
      const vehicleTypes: string[] = values.vehicle_types || []
      const startDate = values.start_date
      const daysCount = values.days_count || 1
      const interval = values.interval_days || 0

      if (routes.length === 0 || vehicleTypes.length === 0) {
        message.warning('请至少选择一条线路和一种车型')
        return
      }

      let createdCount = 0
      for (let i = 0; i < daysCount; i++) {
        const planDate = startDate.add(i * (interval + 1), 'day')
        for (const route of routes) {
          for (const vt of vehicleTypes) {
            await PlanService.create({
              id: uuidv4(),
              course_id: values.course_id,
              route,
              vehicle_type: vt,
              plan_date: planDate.format('YYYY-MM-DD'),
              plan_time: values.plan_time ? values.plan_time.format('HH:mm') : '',
              location: values.location,
              status: values.status || 'pending',
              reminder_enabled: values.reminder_enabled ? 1 : 0,
              batch_no: batchNo
            })
            createdCount++
          }
        }
      }

      message.success(`批量排课成功！共生成 ${createdCount} 场培训计划，批次号：${batchNo}`)
      setBatchModalOpen(false)
      loadAllData()
    } catch (e) {
      console.error(e)
    }
  }

  async function handleDeleteBatch(batchNo: string) {
    Modal.confirm({
      title: '撤销整批计划',
      content: `确定要撤销批次「${batchNo}」的全部培训计划吗？`,
      okText: '确认撤销',
      okType: 'danger',
      onOk: async () => {
        await PlanService.deleteByBatch(batchNo)
        setSelectedBatch('')
        message.success('已撤销该批次全部计划')
        loadAllData()
      }
    })
  }

  async function openAttendance(plan: TrainingPlan) {
    setCurrentPlan(plan)
    const list = await PlanService.getAttendance(plan.id)
    setAttendanceList(list)
    setAttendanceOpen(true)
  }

  async function handleAddAttendance(driverIds: string[]) {
    if (!currentPlan) return
    for (const driverId of driverIds) {
      const exists = attendanceList.find(a => a.driver_id === driverId)
      if (!exists) {
        await PlanService.addAttendance({
          id: uuidv4(),
          plan_id: currentPlan.id,
          driver_id,
          status: 'pending'
        })
      }
    }
    const list = await PlanService.getAttendance(currentPlan.id)
    setAttendanceList(list)
    message.success('已添加参训司机')
  }

  async function handleCheckIn(att: TrainingAttendance) {
    const now = dayjs().format('YYYY-MM-DD HH:mm:ss')
    await PlanService.updateAttendance(att.id, 'checked_in', now)
    const list = await PlanService.getAttendance(currentPlan!.id)
    setAttendanceList(list)
    message.success('签到成功')
  }

  function getCalendarData(value: dayjs.Dayjs) {
    return plans.filter(p => dayjs(p.plan_date).isSame(value, 'day'))
  }

  const dateCellRender = (value: dayjs.Dayjs) => {
    const list = getCalendarData(value)
    return (
      <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
        {list.slice(0, 2).map(item => (
          <li key={item.id}>
            <Badge
              status={item.status === 'completed' ? 'success' : item.status === 'in_progress' ? 'processing' : 'warning'}
              text={
                <Tooltip title={item.course_title}>
                  {item.course_title?.substring(0, 8)}
                </Tooltip>
              }
            />
          </li>
        ))}
        {list.length > 2 && (
          <li style={{ fontSize: 12, color: '#999' }}>+{list.length - 2} 更多</li>
        )}
      </ul>
    )
  }

  const columns = [
    {
      title: '课程名称',
      dataIndex: 'course_title',
      width: 220,
      render: (v, record) => (
        <a onClick={() => navigate(`/courses/${record.course_id}`)}>
          <PlayCircleOutlined style={{ marginRight: 6 }} />
          {v}
        </a>
      )
    },
    { title: '适用线路', dataIndex: 'route', width: 130 },
    { title: '适用车型', dataIndex: 'vehicle_type', width: 110 },
    {
      title: '批次',
      dataIndex: 'batch_no',
      width: 170,
      render: (v, record) => v ? (
        <Space>
          <Tag color="purple">{v}</Tag>
          <Button
            type="link"
            size="small"
            danger
            onClick={() => handleDeleteBatch(v)}
          >
            撤销整批
          </Button>
        </Space>
      ) : <span style={{ color: '#999' }}>-</span>
    },
    {
      title: '培训日期',
      dataIndex: 'plan_date',
      width: 120,
      render: (v) => dayjs(v).format('YYYY-MM-DD')
    },
    { title: '培训时间', dataIndex: 'plan_time', width: 90 },
    { title: '培训地点', dataIndex: 'location', width: 120 },
    {
      title: '签到提醒',
      dataIndex: 'reminder_enabled',
      width: 90,
      render: (v) => v ? <Tag color="blue"><BellOutlined /> 已开启</Tag> : <Tag color="default">已关闭</Tag>
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 90,
      render: (status) => {
        const s = STATUS_MAP[status]
        return <Tag color={s.color}>{s.text}</Tag>
      }
    },
    {
      title: '操作',
      key: 'action',
      width: 200,
      render: (_, record) => (
        <Space size="small">
          <Button type="link" size="small" icon={<CheckInOutlined />} onClick={() => openAttendance(record as TrainingPlan)}>
            签到
          </Button>
          <Button type="link" size="small" icon={<EditOutlined />} onClick={() => openEdit(record as TrainingPlan)}>
            编辑
          </Button>
          <Popconfirm title="确定删除该培训计划？" onConfirm={() => handleDelete(record.id)}>
            <Button type="link" size="small" danger icon={<DeleteOutlined />}>删除</Button>
          </Popconfirm>
        </Space>
      )
    }
  ]

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-title">培训计划管理</div>
        <Space>
          <Button
            icon={<CalendarOutlined />}
            onClick={() => setCalendarMode(calendarMode === 'list' ? 'calendar' : 'list')}
          >
            {calendarMode === 'list' ? '日历视图' : '列表视图'}
          </Button>
          <Button icon={<PlusOutlined />} onClick={openBatchCreate}>
            批量排课
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            新建培训计划
          </Button>
        </Space>
      </div>

      {calendarMode === 'list' && (
        <>
          <Card style={{ marginBottom: 16 }}>
            <Form form={filterForm} layout="inline">
              <Form.Item name="course" label="课程">
                <Select
                  allowClear
                  style={{ width: 200 }}
                  placeholder="请选择课程"
                  options={courses.map(c => ({ label: c.title, value: c.id }))}
                />
              </Form.Item>
              <Form.Item name="dateRange" label="日期范围">
                <RangePicker />
              </Form.Item>
              <Form.Item name="status" label="状态">
                <Select
                  allowClear
                  style={{ width: 140 }}
                  placeholder="全部状态"
                  options={[
                    { label: '待开展', value: 'pending' },
                    { label: '进行中', value: 'in_progress' },
                    { label: '已完成', value: 'completed' },
                    { label: '已取消', value: 'cancelled' }
                  ]}
                />
              </Form.Item>
              <Form.Item name="batch_no" label="批次">
                <Select
                  allowClear
                  style={{ width: 220 }}
                  placeholder="按批次筛选"
                  options={batchOptions}
                />
              </Form.Item>
              <Form.Item>
                <Button type="primary" onClick={handleSearch}>查询</Button>
                <Button style={{ marginLeft: 8 }} onClick={handleReset}>重置</Button>
              </Form.Item>
            </Form>
          </Card>

          <Table
            rowKey="id"
            loading={loading}
            dataSource={plans}
            columns={columns as any}
            pagination={{ pageSize: 10, showSizeChanger: true }}
          />
        </>
      )}

      {calendarMode === 'calendar' && (
        <Card>
          <Calendar dateCellRender={dateCellRender} />
        </Card>
      )}

      <Modal
        title="批量排课"
        open={batchModalOpen}
        onOk={handleBatchSubmit}
        onCancel={() => setBatchModalOpen(false)}
        width={640}
        okText="确认生成"
        cancelText="取消"
      >
        <Form form={batchForm} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item name="course_id" label="培训课程" rules={[{ required: true, message: '请选择课程' }]}>
            <Select placeholder="请选择培训课程">
              {courses.map(c => (
                <Select.Option key={c.id} value={c.id}>
                  {c.title} <Tag color="blue" style={{ marginLeft: 8 }}>{c.category}</Tag>
                </Select.Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item name="routes" label="适用线路（多选）" rules={[{ required: true, message: '请选择适用线路' }]}>
            <Select
              mode="multiple"
              placeholder="请选择或输入适用线路，可多选"
              style={{ width: '100%' }}
              options={[
                { label: '京沪高速', value: '京沪高速' },
                { label: '京台高速', value: '京台高速' },
                { label: '京港澳高速', value: '京港澳高速' },
                { label: '京昆高速', value: '京昆高速' },
                { label: '大广高速', value: '大广高速' },
                { label: '全部线路', value: '全部线路' }
              ]}
              allowClear
            />
          </Form.Item>
          <Form.Item name="vehicle_types" label="适用车型（多选）" rules={[{ required: true, message: '请选择适用车型' }]}>
            <Select
              mode="multiple"
              placeholder="请选择或输入适用车型，可多选"
              style={{ width: '100%' }}
              options={[
                { label: '大型客车', value: '大型客车' },
                { label: '中型客车', value: '中型客车' },
                { label: '重型货车', value: '重型货车' },
                { label: '中型货车', value: '中型货车' },
                { label: '轻型货车', value: '轻型货车' },
                { label: '全部车型', value: '全部车型' }
              ]}
              allowClear
            />
          </Form.Item>
          <Row gutter={16}>
            <Col span={8}>
              <Form.Item name="start_date" label="起始日期" rules={[{ required: true, message: '请选择起始日期' }]}>
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="days_count" label="排课天数" rules={[{ required: true, message: '请输入天数' }]}>
                <InputNumber min={1} max={30} style={{ width: '100%' }} placeholder="连续多少天" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="interval_days" label="间隔天数">
                <InputNumber min={0} max={14} style={{ width: '100%' }} placeholder="两次排课间隔" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="plan_time" label="培训时间">
                <TimePicker style={{ width: '100%' }} format="HH:mm" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="location" label="培训地点" rules={[{ required: true, message: '请输入培训地点' }]}>
                <Input placeholder="如：总部培训室A" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="status" label="初始状态">
                <Select style={{ width: '100%' }}>
                  <Select.Option value="pending">待开展</Select.Option>
                  <Select.Option value="in_progress">进行中</Select.Option>
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="reminder_enabled" label="签到提醒" valuePropName="checked">
                <Switch checkedChildren="开启" unCheckedChildren="关闭" defaultChecked />
              </Form.Item>
            </Col>
          </Row>
          <Alert
            type="info"
            showIcon
            message="将根据选择的线路×车型×天数生成多场培训计划"
            description="例如：2条线路 × 2种车型 × 3天 = 12场培训计划，系统会自动生成批次号便于统一管理和撤销。"
          />
        </Form>
      </Modal>

      <Modal
        title={editingPlan ? '编辑培训计划' : '新建培训计划'}
        open={modalOpen}
        onOk={handleSubmit}
        onCancel={() => setModalOpen(false)}
        width={600}
        okText="确定"
        cancelText="取消"
      >
        <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item name="course_id" label="培训课程" rules={[{ required: true, message: '请选择课程' }]}>
            <Select placeholder="请选择培训课程">
              {courses.map(c => (
                <Select.Option key={c.id} value={c.id}>
                  {c.title} <Tag color="blue" style={{ marginLeft: 8 }}>{c.category}</Tag>
                </Select.Option>
              ))}
            </Select>
          </Form.Item>
          <div style={{ display: 'flex', gap: 16 }}>
            <Form.Item name="route" label="适用线路" rules={[{ required: true, message: '请输入适用线路' }]} style={{ flex: 1 }}>
              <Input placeholder="如：京沪高速、全部线路" />
            </Form.Item>
            <Form.Item name="vehicle_type" label="适用车型" rules={[{ required: true, message: '请输入适用车型' }]} style={{ flex: 1 }}>
              <Input placeholder="如：大型客车、全部车型" />
            </Form.Item>
          </div>
          <div style={{ display: 'flex', gap: 16 }}>
            <Form.Item name="plan_date" label="培训日期" rules={[{ required: true, message: '请选择日期' }]} style={{ flex: 1 }}>
              <DatePicker style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="plan_time" label="培训时间" style={{ flex: 1 }}>
              <TimePicker style={{ width: '100%' }} format="HH:mm" />
            </Form.Item>
          </div>
          <Form.Item name="location" label="培训地点" rules={[{ required: true, message: '请输入培训地点' }]}>
            <Input placeholder="如：总部培训室A" />
          </Form.Item>
          <Form.Item name="driver_ids" label="参训司机" extra="可多选，计划创建后也可在签到管理中补充">
            <Select
              mode="multiple"
              placeholder="请选择参训司机（可不选，后续在签到管理添加）"
              optionFilterProp="label"
              options={drivers.map(d => ({ label: `${d.name} (${d.employee_no})`, value: d.id }))}
            />
          </Form.Item>
          <Form.Item name="status" label="状态" rules={[{ required: true }]}>
            <Select>
              <Select.Option value="pending">待开展</Select.Option>
              <Select.Option value="in_progress">进行中</Select.Option>
              <Select.Option value="completed">已完成</Select.Option>
              <Select.Option value="cancelled">已取消</Select.Option>
            </Select>
          </Form.Item>
          <Form.Item name="reminder_enabled" label="签到提醒" valuePropName="checked">
            <Switch checkedChildren="开启" unCheckedChildren="关闭" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={`签到管理 - ${currentPlan?.course_title}`}
        open={attendanceOpen}
        onCancel={() => setAttendanceOpen(false)}
        width={800}
        footer={null}
      >
        <div style={{ marginBottom: 16 }}>
          <Space>
            <TeamOutlined /> <span>参训司机：{attendanceList.length} 人</span>
            <Tag color="green">已签到 {attendanceList.filter(a => a.status === 'checked_in').length} 人</Tag>
            <Tag color="orange">未签到 {attendanceList.filter(a => a.status === 'pending').length} 人</Tag>
          </Space>
        </div>

        <Card title="添加参训司机" size="small" style={{ marginBottom: 16 }}>
          <Checkbox.Group
            options={drivers.map(d => ({ label: `${d.name} (${d.employee_no})`, value: d.id }))}
            onChange={(vals) => handleAddAttendance(vals as string[])}
          />
        </Card>

        <Table
          size="small"
          rowKey="id"
          dataSource={attendanceList}
          pagination={false}
          columns={[
            { title: '司机姓名', dataIndex: 'driver_name' },
            { title: '签到时间', dataIndex: 'check_in_time', render: (v) => v || '-' },
            {
              title: '状态',
              dataIndex: 'status',
              render: (s) => s === 'checked_in'
                ? <Tag color="green">已签到</Tag>
                : s === 'absent' ? <Tag color="red">缺勤</Tag> : <Tag color="orange">未签到</Tag>
            },
            {
              title: '操作',
              key: 'action',
              width: 180,
              render: (_, record) => (
                <Space>
                  <Button
                    size="small"
                    type="primary"
                    disabled={record.status === 'checked_in'}
                    onClick={() => handleCheckIn(record as TrainingAttendance)}
                  >
                    {record.status === 'checked_in' ? '已签到' : '确认签到'}
                  </Button>
                  <Button
                    size="small"
                    danger
                    disabled={record.status === 'absent'}
                    onClick={async () => {
                      await PlanService.updateAttendance(record.id, 'absent')
                      const list = await PlanService.getAttendance(currentPlan!.id)
                      setAttendanceList(list)
                    }}
                  >
                    标记缺勤
                  </Button>
                </Space>
              )
            }
          ]}
        />
      </Modal>
    </div>
  )
}
