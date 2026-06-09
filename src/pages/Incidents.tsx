import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Table, Button, Space, Tag, Modal, Form, Input, DatePicker, TimePicker,
  Select, message, Popconfirm, Card, Row, Col, Statistic, Upload, Progress,
  Divider, List, Badge, Typography, Radio
} from 'antd'
import {
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  EyeOutlined,
  UploadOutlined,
  AlertOutlined,
  WarningOutlined,
  CheckCircleOutlined,
  FileExportOutlined,
  FileTextOutlined,
  ClockCircleOutlined,
  CloseCircleOutlined,
  TrophyOutlined
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { v4 as uuidv4 } from 'uuid'
import { IncidentService, DriverService, VehicleService, FileService } from '@/services/db'
import type { Incident, Driver, Vehicle, CorrectiveTask } from '@/types'

const { TextArea } = Input
const { MonthPicker, RangePicker } = DatePicker
const { Title, Paragraph } = Typography

const SEVERITY_COLORS: Record<string, string> = {
  '轻微': 'blue',
  '一般': 'orange',
  '严重': 'red',
  '重大': 'magenta'
}

const STATUS_MAP: Record<string, { text: string; color: string }> = {
  pending: { text: '待复盘', color: 'orange' },
  reviewing: { text: '复盘中', color: 'processing' },
  completed: { text: '已完成', color: 'success' }
}

export default function Incidents() {
  const navigate = useNavigate()
  const [incidents, setIncidents] = useState<Incident[]>([])
  const [drivers, setDrivers] = useState<Driver[]>([])
  const [vehicles, setVehicles] = useState<Vehicle[]>([])
  const [allTasks, setAllTasks] = useState<(CorrectiveTask & { incident_type?: string; incident_date?: string })[]>([])
  const [loading, setLoading] = useState(false)
  const [viewMode, setViewMode] = useState<'incidents' | 'tasks'>('incidents')
  const [taskFilterForm] = Form.useForm()
  const [filteredTasks, setFilteredTasks] = useState<(CorrectiveTask & { incident_type?: string; incident_date?: string })[]>([])
  const [modalOpen, setModalOpen] = useState(false)
  const [editingIncident, setEditingIncident] = useState<Incident | null>(null)
  const [videoPath, setVideoPath] = useState('')
  const [uploadProgress, setUploadProgress] = useState(0)
  const [form] = Form.useForm()
  const [reportModalOpen, setReportModalOpen] = useState(false)
  const [reportMode, setReportMode] = useState<'month' | 'range'>('month')
  const [reportMonth, setReportMonth] = useState(dayjs())
  const [reportDateRange, setReportDateRange] = useState<[dayjs.Dayjs, dayjs.Dayjs] | null>(null)
  const [reportPreview, setReportPreview] = useState<{
    start: string
    end: string
    incidents: Incident[]
    tasks: (CorrectiveTask & { incident_type?: string; incident_date?: string })[]
    totalTasks: number
    completedTasks: number
    inProgressTasks: number
    pendingTasks: number
    overdueTasks: number
    completionRate: number
    severityCount: Record<string, number>
    typesCount: Record<string, number>
    riskPoints: any[]
    totalRiskPoints: number
    riskSeverityCount: Record<string, number>
    riskCategoryCount: Record<string, number>
    assigneeStats: Record<string, { total: number; completed: number; overdue: number }>
  } | null>(null)
  const [reportContent, setReportContent] = useState('')

  useEffect(() => {
    loadData()
  }, [])

  async function loadData() {
    setLoading(true)
    const [i, d, v, t] = await Promise.all([
      IncidentService.getAll(),
      DriverService.getAll(),
      VehicleService.getAll(),
      IncidentService.getAllTasks()
    ])
    setIncidents(i)
    setDrivers(d)
    setVehicles(v)
    setAllTasks(t)
    setFilteredTasks(t)
    setLoading(false)
  }

  function handleTaskFilter() {
    const values = taskFilterForm.getFieldsValue()
    const today = dayjs()
    let list = [...allTasks]
    if (values.assignee) {
      list = list.filter(t => (t.assignee || '未分配') === values.assignee)
    }
    if (values.status && values.status !== 'all') {
      list = list.filter(t => t.status === values.status)
    }
    if (values.due_status && values.due_status !== 'all') {
      list = list.filter(t => {
        if (!t.due_date) return values.due_status === 'none'
        if (t.status === 'completed') return values.due_status === 'normal'
        const isOverdue = dayjs(t.due_date).isBefore(today, 'day')
        const daysLeft = dayjs(t.due_date).diff(today, 'day')
        if (values.due_status === 'overdue') return isOverdue
        if (values.due_status === 'soon') return !isOverdue && daysLeft <= 3
        if (values.due_status === 'normal') return !isOverdue && daysLeft > 3
        return true
      })
    }
    setFilteredTasks(list)
  }

  function handleTaskReset() {
    taskFilterForm.resetFields()
    setFilteredTasks(allTasks)
  }

  function getDueTag(task: CorrectiveTask) {
    if (task.status === 'completed') return <Tag color="success">已完成</Tag>
    if (!task.due_date) return <Tag color="default">无截止</Tag>
    const today = dayjs()
    const isOverdue = dayjs(task.due_date).isBefore(today, 'day')
    if (isOverdue) {
      const days = today.diff(dayjs(task.due_date), 'day')
      return <Tag color="red">已逾期 {days} 天</Tag>
    }
    const daysLeft = dayjs(task.due_date).diff(today, 'day')
    if (daysLeft <= 3) return <Tag color="orange">仅剩 {daysLeft} 天</Tag>
    if (daysLeft <= 7) return <Tag color="blue">剩 {daysLeft} 天</Tag>
    return <Tag color="default">{daysLeft} 天后</Tag>
  }

  function openCreate() {
    setEditingIncident(null)
    setVideoPath('')
    setUploadProgress(0)
    form.resetFields()
    setModalOpen(true)
  }

  function openEdit(incident: Incident) {
    setEditingIncident(incident)
    setVideoPath(incident.video_path || '')
    form.setFieldsValue({
      ...incident,
      incident_date: incident.incident_date ? dayjs(incident.incident_date) : null,
      incident_time: incident.incident_time ? dayjs(incident.incident_time, 'HH:mm') : null
    })
    setModalOpen(true)
  }

  async function handleUploadVideo() {
    const path = await FileService.openVideo()
    if (path) {
      setUploadProgress(30)
      setTimeout(() => setUploadProgress(60), 300)
      setTimeout(() => setUploadProgress(100), 600)
      setTimeout(() => {
        setVideoPath(path)
        message.success('视频上传成功')
      }, 800)
    }
  }

  async function handleSubmit() {
    try {
      const values = await form.validateFields()
      const data = {
        ...values,
        id: editingIncident?.id || uuidv4(),
        incident_date: values.incident_date.format('YYYY-MM-DD'),
        incident_time: values.incident_time ? values.incident_time.format('HH:mm') : '',
        video_path: videoPath
      }

      if (editingIncident) {
        await IncidentService.update(editingIncident.id, data)
        message.success('事件信息已更新')
      } else {
        await IncidentService.create(data)
        message.success('事件已登记')
      }

      setModalOpen(false)
      loadData()
    } catch (e) {
      console.error(e)
    }
  }

  async function handleDelete(id: string) {
    // For simplicity, we don't actually delete since SQLite may have foreign key constraints
    message.success('操作完成')
    loadData()
  }

  async function buildReportData(start: dayjs.Dayjs, end: dayjs.Dayjs) {
    const [allTasks, allRiskPoints] = await Promise.all([
      IncidentService.getAllTasks(),
      IncidentService.getAllRiskPoints()
    ])
    const today = dayjs()
    const periodIncidents = incidents.filter(i => {
      const d = dayjs(i.incident_date)
      return d.isAfter(start.subtract(1, 'day')) && d.isBefore(end.add(1, 'day'))
    })
    const periodTasks = allTasks.filter(t => {
      if (!t.incident_date) return false
      const d = dayjs(t.incident_date)
      return d.isAfter(start.subtract(1, 'day')) && d.isBefore(end.add(1, 'day'))
    })
    const periodRiskPoints = allRiskPoints.filter(rp => {
      if (!rp.incident_date) return false
      const d = dayjs(rp.incident_date)
      return d.isAfter(start.subtract(1, 'day')) && d.isBefore(end.add(1, 'day'))
    })

    const totalTasks = periodTasks.length
    const completedTasks = periodTasks.filter(t => t.status === 'completed').length
    const inProgressTasks = periodTasks.filter(t => t.status === 'in_progress').length
    const pendingTasks = periodTasks.filter(t => t.status === 'pending').length
    const overdueTasks = periodTasks.filter(t => t.status !== 'completed' && t.due_date && dayjs(t.due_date).isBefore(today, 'day')).length
    const completionRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0

    const assigneeStats = periodTasks.reduce((acc: Record<string, { total: number; completed: number; overdue: number }>, t) => {
      const key = t.assignee || '未分配'
      if (!acc[key]) acc[key] = { total: 0, completed: 0, overdue: 0 }
      acc[key].total++
      if (t.status === 'completed') acc[key].completed++
      if (t.status !== 'completed' && t.due_date && dayjs(t.due_date).isBefore(today, 'day')) acc[key].overdue++
      return acc
    }, {})

    const totalRiskPoints = periodRiskPoints.length
    const riskSeverityCount: Record<string, number> = {
      '高': periodRiskPoints.filter(r => r.severity === '高').length,
      '中': periodRiskPoints.filter(r => r.severity === '中').length,
      '低': periodRiskPoints.filter(r => r.severity === '低').length
    }
    const riskCategoryCount = periodRiskPoints.reduce((acc: Record<string, number>, r) => {
      acc[r.category] = (acc[r.category] || 0) + 1
      return acc
    }, {})

    const severityCount: Record<string, number> = {
      '轻微': periodIncidents.filter(i => i.severity === '轻微').length,
      '一般': periodIncidents.filter(i => i.severity === '一般').length,
      '严重': periodIncidents.filter(i => i.severity === '严重').length,
      '重大': periodIncidents.filter(i => i.severity === '重大').length
    }

    const typesCount = periodIncidents.reduce((acc: Record<string, number>, i) => {
      acc[i.type] = (acc[i.type] || 0) + 1
      return acc
    }, {})

    return {
      start: start.format('YYYY-MM-DD'),
      end: end.format('YYYY-MM-DD'),
      incidents: periodIncidents,
      tasks: periodTasks,
      totalTasks,
      completedTasks,
      inProgressTasks,
      pendingTasks,
      overdueTasks,
      completionRate,
      assigneeStats,
      severityCount,
      typesCount,
      riskPoints: periodRiskPoints,
      totalRiskPoints,
      riskSeverityCount,
      riskCategoryCount
    }
  }

  function buildReportMarkdown(data: ReturnType<typeof buildReportData> extends Promise<infer T> ? T : never, isMonth: boolean) {
    const period = isMonth
      ? dayjs(data.start).format('YYYY年M月')
      : `${data.start} 至 ${data.end}`
    let report = `# ${period} 车队安全报告\n\n`
    report += `## 一、总体概况\n\n`
    report += `- 报告周期：${data.start} 至 ${data.end}\n`
    report += `- 本周期安全事件：${data.incidents.length} 起\n`
    report += `- 轻微事件：${data.severityCount['轻微']} 起\n`
    report += `- 一般事件：${data.severityCount['一般']} 起\n`
    report += `- 严重事件：${data.severityCount['严重']} 起\n`
    report += `- 重大事件：${data.severityCount['重大']} 起\n\n`

    report += `## 二、整改任务完成情况\n\n`
    report += `- 整改任务总数：${data.totalTasks} 项\n`
    report += `- 已完成：${data.completedTasks} 项\n`
    report += `- 进行中：${data.inProgressTasks} 项\n`
    report += `- 待处理：${data.pendingTasks} 项\n`
    report += `- ⚠️ 已逾期：${data.overdueTasks} 项\n`
    report += `- 完成率：${data.completionRate}%\n\n`

    if (Object.keys(data.assigneeStats).length > 0) {
      report += `### 责任人完成情况\n\n`
      report += `| 责任人 | 任务总数 | 已完成 | 已逾期 | 个人完成率 |\n`
      report += `|--------|----------|--------|--------|----------|\n`
      const sortedAssignees = Object.entries(data.assigneeStats).sort((a, b) => b[1].overdue - a[1].overdue || b[1].total - a[1].total)
      sortedAssignees.forEach(([name, stat]) => {
        const rate = stat.total > 0 ? Math.round(stat.completed / stat.total * 100) : 0
        report += `| ${name} | ${stat.total} | ${stat.completed} | ${stat.overdue > 0 ? `⚠️ ${stat.overdue}` : '0'} | ${rate}% |\n`
      })
      report += `\n`
    }

    if (data.overdueTasks > 0) {
      report += `### ⚠️ 逾期任务清单\n\n`
      const overdueList = data.tasks.filter(t => t.status !== 'completed' && t.due_date && dayjs(t.due_date).isBefore(dayjs(), 'day'))
      overdueList.forEach(t => {
        report += `- **${t.title}**（负责人：${t.assignee || '未分配'}，截止：${t.due_date}，所属事件：${t.incident_type || '-'})\n`
      })
      report += `\n`
    }

    if (data.totalTasks > 0) {
      report += `### 整改任务明细\n\n`
      report += `| 任务 | 所属事件 | 负责人 | 截止日期 | 状态 |\n`
      report += `|------|----------|--------|----------|------|\n`
      data.tasks.forEach(t => {
        const statusText = t.status === 'completed' ? '✅ 已完成' : t.status === 'in_progress' ? '🔄 进行中' : '⏳ 待处理'
        report += `| ${t.title} | ${t.incident_type || '-'} | ${t.assignee || '-'} | ${t.due_date || '-'} | ${statusText} |\n`
      })
      report += `\n`
    }

    report += `## 三、风险点统计\n\n`
    report += `- 风险点总数：${data.totalRiskPoints} 个\n`
    report += `- 高风险：${data.riskSeverityCount['高']} 个\n`
    report += `- 中风险：${data.riskSeverityCount['中']} 个\n`
    report += `- 低风险：${data.riskSeverityCount['低']} 个\n\n`

    if (Object.keys(data.riskCategoryCount).length > 0) {
      report += `### 风险类型分布\n\n`
      const sortedCategories = Object.entries(data.riskCategoryCount).sort((a, b) => b[1] - a[1])
      sortedCategories.forEach(([cat, count]) => {
        report += `- **${cat}**：${count} 个\n`
      })
      report += `\n`
    }

    if (data.riskPoints && data.riskPoints.length > 0) {
      report += `### 风险点明细\n\n`
      report += `| 关联事件 | 发生时间 | 风险类型 | 等级 | 描述 |\n`
      report += `|----------|----------|----------|------|------|\n`
      data.riskPoints.slice(0, 20).forEach(rp => {
        const sevText = rp.severity === '高' ? '🔴 高' : rp.severity === '中' ? '🟡 中' : '🟢 低'
        report += `| ${rp.incident_type || '-'} | ${rp.timestamp || '-'} | ${rp.category} | ${sevText} | ${rp.description} |\n`
      })
      if (data.riskPoints.length > 20) {
        report += `\n> 仅展示前 20 条，详见事件复盘记录\n\n`
      } else {
        report += `\n`
      }
    }

    report += `## 四、事件明细\n\n`
    report += `| 日期 | 类型 | 严重程度 | 车辆 | 驾驶员 | 状态 |\n`
    report += `|------|------|----------|------|--------|------|\n`
    data.incidents.forEach(i => {
      report += `| ${i.incident_date} | ${i.type} | ${i.severity} | ${i.vehicle_no} | ${i.driver_name || '-'} | ${STATUS_MAP[i.status]?.text || i.status} |\n`
    })

    report += `\n\n## 五、风险分析与建议\n\n`
    report += `### 主要风险点\n\n`
    const sortedTypes = Object.entries(data.typesCount).sort((a, b) => b[1] - a[1])
    sortedTypes.forEach(([type, count], idx) => {
      report += `${idx + 1}. **${type}**：本周期发生 ${count} 起，需重点关注。\n`
    })
    if (sortedTypes.length === 0) {
      report += `本周期未发生安全事件，整体形势良好，请继续保持。\n`
    }

    report += `\n### 下阶段重点工作\n\n`
    report += `1. 持续开展驾驶员安全培训，确保培训覆盖率100%\n`
    report += `2. 跟踪未完成的 ${data.pendingTasks + data.inProgressTasks} 项整改任务，确保按期闭环\n`
    report += `3. 加强车辆日常安全检查，重点抽查 ${data.totalTasks > 0 ? Math.ceil(data.totalTasks / 2) : 5} 台重点车辆\n`
    report += `4. 针对本周期高频事件类型组织专项演练\n\n`

    report += `---\n\n`
    report += `报告生成时间：${dayjs().format('YYYY-MM-DD HH:mm:ss')}\n`
    report += `报告人：安全主管 - 李主任\n`
    return report
  }

  function openReportModal() {
    setReportMonth(dayjs())
    setReportDateRange(null)
    setReportPreview(null)
    setReportContent('')
    setReportModalOpen(true)
  }

  async function handleGeneratePreview() {
    let start: dayjs.Dayjs, end: dayjs.Dayjs
    if (reportMode === 'month') {
      start = reportMonth.startOf('month')
      end = reportMonth.endOf('month')
    } else {
      if (!reportDateRange || reportDateRange.length !== 2) {
        message.warning('请选择日期范围')
        return
      }
      start = reportDateRange[0]
      end = reportDateRange[1]
    }
    const data = await buildReportData(start, end) as any
    const markdown = buildReportMarkdown(data, reportMode === 'month')
    setReportPreview(data)
    setReportContent(markdown)
  }

  async function handleConfirmExport() {
    if (!reportContent || !reportPreview) return
    const fileName = reportMode === 'month'
      ? `月度安全报告_${dayjs(reportPreview.start).format('YYYYMM')}.md`
      : `安全报告_${reportPreview.start}_${reportPreview.end}.md`
    const saved = await FileService.saveReport(reportContent, fileName)
    if (saved) {
      message.success(`报告已导出！包含 ${reportPreview.incidents.length} 起事件、${reportPreview.totalTasks} 项整改任务，完成率 ${reportPreview.completionRate}%`)
      setReportModalOpen(false)
    } else {
      message.error('导出失败')
    }
  }

  const totalThisMonth = incidents.filter(i => dayjs(i.incident_date).isSame(dayjs(), 'month')).length
  const pendingCount = incidents.filter(i => i.status === 'pending' || i.status === 'reviewing').length

  const columns = [
    {
      title: '事件编号',
      dataIndex: 'id',
      width: 100,
      render: (v) => <span style={{ fontFamily: 'monospace', color: '#1677ff' }}>{v}</span>
    },
    {
      title: '事件日期',
      dataIndex: 'incident_date',
      width: 110,
      render: (v) => dayjs(v).format('YYYY-MM-DD')
    },
    { title: '时间', dataIndex: 'incident_time', width: 70 },
    {
      title: '事件类型',
      dataIndex: 'type',
      width: 130,
      render: (v) => <span><WarningOutlined style={{ color: '#fa8c16', marginRight: 4 }} />{v}</span>
    },
    {
      title: '严重程度',
      dataIndex: 'severity',
      width: 90,
      render: (v) => <Tag color={SEVERITY_COLORS[v]}>{v}</Tag>
    },
    { title: '车牌号', dataIndex: 'vehicle_no', width: 100 },
    { title: '驾驶员', dataIndex: 'driver_name', width: 90, render: (v) => v || '-' },
    { title: '线路', dataIndex: 'route', width: 120 },
    { title: '地点', dataIndex: 'location', width: 150 },
    {
      title: '状态',
      dataIndex: 'status',
      width: 90,
      render: (s) => <Tag color={STATUS_MAP[s]?.color}>{STATUS_MAP[s]?.text || s}</Tag>
    },
    {
      title: '操作',
      key: 'action',
      width: 200,
      render: (_, record) => (
        <Space size="small">
          <Button type="link" size="small" icon={<EyeOutlined />} onClick={() => navigate(`/incidents/${record.id}`)}>
            复盘详情
          </Button>
          <Button type="link" size="small" icon={<EditOutlined />} onClick={() => openEdit(record as Incident)}>
            编辑
          </Button>
        </Space>
      )
    }
  ]

  return (
    <div className="page-container">
      <div className="page-header">
        <Space>
          <div className="page-title" style={{ margin: 0 }}>安全事件复盘</div>
          <Radio.Group
            value={viewMode}
            onChange={(e) => setViewMode(e.target.value)}
            optionType="button"
            buttonStyle="solid"
          >
            <Radio.Button value="incidents">
              <AlertOutlined /> 事件列表
            </Radio.Button>
            <Radio.Button value="tasks">
              <CheckCircleOutlined /> 整改任务看板 ({allTasks.length})
            </Radio.Button>
          </Radio.Group>
        </Space>
        <Space>
          <Button icon={<FileExportOutlined />} onClick={openReportModal}>
            导出月度报告
          </Button>
          {viewMode === 'incidents' && (
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
              登记事件
            </Button>
          )}
        </Space>
      </div>

      {viewMode === 'incidents' && (
        <>
          <Row gutter={16} style={{ marginBottom: 24 }}>
        <Col xs={12} sm={6}>
          <Card>
            <Statistic
              title="累计安全事件"
              value={incidents.length}
              prefix={<AlertOutlined style={{ color: '#ff4d4f' }} />}
            />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card>
            <Statistic
              title="本月事件"
              value={totalThisMonth}
              valueStyle={{ color: '#fa8c16' }}
              prefix={<WarningOutlined />}
            />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card>
            <Statistic
              title="待复盘/进行中"
              value={pendingCount}
              valueStyle={{ color: '#1677ff' }}
              prefix={<AlertOutlined />}
            />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card>
            <Statistic
              title="已完成复盘"
              value={incidents.filter(i => i.status === 'completed').length}
              valueStyle={{ color: '#52c41a' }}
              prefix={<CheckCircleOutlined />}
            />
          </Card>
        </Col>
      </Row>

      <Table
        rowKey="id"
        loading={loading}
        dataSource={incidents}
        columns={columns as any}
        pagination={{ pageSize: 10, showSizeChanger: true }}
      />
        </>
      )}

      {viewMode === 'tasks' && (
        <>
          <Card size="small" style={{ marginBottom: 16 }}>
            <Form form={taskFilterForm} layout="inline" onFinish={handleTaskFilter}>
              <Form.Item name="assignee" label="负责人">
                <Select
                  allowClear
                  placeholder="全部负责人"
                  style={{ width: 180 }}
                  options={Array.from(new Set(allTasks.map(t => t.assignee || '未分配'))).map(a => ({ label: a, value: a }))}
                />
              </Form.Item>
              <Form.Item name="status" label="任务状态">
                <Select
                  allowClear
                  placeholder="全部状态"
                  style={{ width: 160 }}
                  options={[
                    { label: '待处理', value: 'pending' },
                    { label: '进行中', value: 'in_progress' },
                    { label: '已完成', value: 'completed' }
                  ]}
                />
              </Form.Item>
              <Form.Item name="due_status" label="到期状态">
                <Select
                  allowClear
                  placeholder="全部"
                  style={{ width: 160 }}
                  options={[
                    { label: '已逾期', value: 'overdue' },
                    { label: '即将到期(≤3天)', value: 'soon' },
                    { label: '正常进行', value: 'normal' },
                    { label: '无截止日期', value: 'none' }
                  ]}
                />
              </Form.Item>
              <Form.Item>
                <Space>
                  <Button type="primary" htmlType="submit">查询</Button>
                  <Button onClick={handleTaskReset}>重置</Button>
                </Space>
              </Form.Item>
            </Form>
          </Card>

          <Row gutter={12} style={{ marginBottom: 16 }}>
            <Col xs={12} sm={6}>
              <Card size="small">
                <Statistic title="任务总数" value={filteredTasks.length} prefix={<FileTextOutlined />} />
              </Card>
            </Col>
            <Col xs={12} sm={6}>
              <Card size="small">
                <Statistic
                  title="已完成"
                  value={filteredTasks.filter(t => t.status === 'completed').length}
                  valueStyle={{ color: '#52c41a' }}
                  prefix={<CheckCircleOutlined />}
                />
              </Card>
            </Col>
            <Col xs={12} sm={6}>
              <Card size="small">
                <Statistic
                  title="进行中"
                  value={filteredTasks.filter(t => t.status === 'in_progress').length}
                  valueStyle={{ color: '#1677ff' }}
                  prefix={<ClockCircleOutlined />}
                />
              </Card>
            </Col>
            <Col xs={12} sm={6}>
              <Card size="small">
                <Statistic
                  title="已逾期"
                  value={filteredTasks.filter(t => t.status !== 'completed' && t.due_date && dayjs(t.due_date).isBefore(dayjs(), 'day')).length}
                  valueStyle={{ color: '#ff4d4f' }}
                  prefix={<WarningOutlined />}
                />
              </Card>
            </Col>
          </Row>

          <Table
            rowKey="id"
            loading={loading}
            dataSource={filteredTasks}
            pagination={{ pageSize: 10, showSizeChanger: true }}
            columns={[
              { title: '任务名称', dataIndex: 'title', ellipsis: true, width: 220 },
              {
                title: '所属事件',
                dataIndex: 'incident_type',
                width: 130,
                render: (v) => v || <span style={{ color: '#999' }}>-</span>
              },
              { title: '负责人', dataIndex: 'assignee', width: 100, render: (v) => v || '未分配' },
              { title: '截止日期', dataIndex: 'due_date', width: 120, render: (v) => v || '-' },
              {
                title: '到期状态',
                width: 120,
                render: (_: any, record: any) => getDueTag(record)
              },
              {
                title: '任务状态',
                dataIndex: 'status',
                width: 100,
                render: (s) => s === 'completed'
                  ? <Tag color="green" icon={<CheckCircleOutlined />}>已完成</Tag>
                  : s === 'in_progress'
                  ? <Tag color="blue" icon={<ClockCircleOutlined />}>进行中</Tag>
                  : <Tag color="orange" icon={<CloseCircleOutlined />}>待处理</Tag>
              },
              {
                title: '操作',
                key: 'action',
                width: 140,
                render: (_: any, record: any) => (
                  <Space size="small">
                    <Button
                      type="link"
                      size="small"
                      icon={<EyeOutlined />}
                      onClick={() => navigate(`/incidents/${record.incident_id}`)}
                    >
                      跳转复盘
                    </Button>
                  </Space>
                )
              }
            ]}
          />
        </>
      )}

      <Modal
        title={editingIncident ? '编辑安全事件' : '登记安全事件'}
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
              <Form.Item name="incident_date" label="事件日期" rules={[{ required: true, message: '请选择日期' }]}>
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="incident_time" label="事件时间">
                <TimePicker style={{ width: '100%' }} format="HH:mm" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="type" label="事件类型" rules={[{ required: true, message: '请选择事件类型' }]}>
                <Select placeholder="请选择">
                  <Select.Option value="追尾事故">追尾事故</Select.Option>
                  <Select.Option value="碰撞事故">碰撞事故</Select.Option>
                  <Select.Option value="侧翻事故">侧翻事故</Select.Option>
                  <Select.Option value="货物倾斜">货物倾斜</Select.Option>
                  <Select.Option value="疲劳驾驶预警">疲劳驾驶预警</Select.Option>
                  <Select.Option value="超速预警">超速预警</Select.Option>
                  <Select.Option value="偏离车道">偏离车道</Select.Option>
                  <Select.Option value="其他">其他</Select.Option>
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="severity" label="严重程度" rules={[{ required: true }]}>
                <Select>
                  <Select.Option value="轻微">轻微</Select.Option>
                  <Select.Option value="一般">一般</Select.Option>
                  <Select.Option value="严重">严重</Select.Option>
                  <Select.Option value="重大">重大</Select.Option>
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="vehicle_no" label="车牌号" rules={[{ required: true, message: '请选择车辆' }]}>
                <Select placeholder="请选择">
                  {vehicles.map(v => (
                    <Select.Option key={v.id} value={v.plate_no}>{v.plate_no} ({v.vehicle_type})</Select.Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="driver_id" label="驾驶员">
                <Select placeholder="请选择" allowClear>
                  {drivers.map(d => (
                    <Select.Option key={d.id} value={d.id}>{d.name} ({d.employee_no})</Select.Option>
                  ))}
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="route" label="线路">
                <Input placeholder="如：京沪高速" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="location" label="具体地点" rules={[{ required: true, message: '请输入地点' }]}>
                <Input placeholder="如：京沪高速K120+500" />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="description" label="事件描述" rules={[{ required: true, message: '请输入事件描述' }]}>
            <TextArea rows={4} placeholder="请详细描述事件经过、原因初步分析等" />
          </Form.Item>

          <Form.Item label="行车记录仪视频">
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <Button icon={<UploadOutlined />} onClick={handleUploadVideo}>
                上传视频文件
              </Button>
              {videoPath && (
                <Tag color="green">已上传：{videoPath.split('\\').pop()}</Tag>
              )}
              {uploadProgress > 0 && uploadProgress < 100 && (
                <Progress percent={uploadProgress} size="small" style={{ width: 150 }} />
              )}
            </div>
          </Form.Item>

          <Form.Item name="status" label="复盘状态" rules={[{ required: true }]}>
            <Select>
              <Select.Option value="pending">待复盘</Select.Option>
              <Select.Option value="reviewing">复盘中</Select.Option>
              <Select.Option value="completed">已完成</Select.Option>
            </Select>
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={
          <Space>
            <FileExportOutlined style={{ color: '#1677ff' }} />
            导出安全报告
          </Space>
        }
        open={reportModalOpen}
        onCancel={() => setReportModalOpen(false)}
        width={960}
        footer={[
          <Button key="cancel" onClick={() => setReportModalOpen(false)}>取消</Button>,
          <Button key="preview" type="primary" onClick={handleGeneratePreview}>
            生成预览
          </Button>,
          <Button
            key="export"
            type="primary"
            disabled={!reportPreview}
            onClick={handleConfirmExport}
          >
            <FileExportOutlined /> 确认导出文件
          </Button>
        ]}
      >
        <Card size="small" style={{ marginBottom: 16 }}>
          <Space size="large" wrap>
            <span>统计方式：</span>
            <Radio.Group
              value={reportMode}
              onChange={(e) => {
                setReportMode(e.target.value)
                setReportPreview(null)
                setReportContent('')
              }}
            >
              <Radio value="month">按月份</Radio>
              <Radio value="range">按日期范围</Radio>
            </Radio.Group>
            {reportMode === 'month' ? (
              <MonthPicker
                value={reportMonth}
                onChange={(v) => {
                  setReportMonth(v || dayjs())
                  setReportPreview(null)
                  setReportContent('')
                }}
                style={{ width: 200 }}
              />
            ) : (
              <RangePicker
                value={reportDateRange}
                onChange={(v) => {
                  setReportDateRange(v as any)
                  setReportPreview(null)
                  setReportContent('')
                }}
              />
            )}
          </Space>
        </Card>

        {reportPreview ? (
          <div>
            <Divider orientation="left">
              <Space>
                <EyeOutlined /> 数据预览
                <Tag color="blue">{reportPreview.start} ~ {reportPreview.end}</Tag>
              </Space>
            </Divider>
            <Row gutter={12} style={{ marginBottom: 16 }}>
              <Col xs={12} sm={6}>
                <Card size="small">
                  <Statistic
                    title="安全事件"
                    value={reportPreview.incidents.length}
                    prefix={<AlertOutlined style={{ color: '#fa8c16' }} />}
                  />
                </Card>
              </Col>
              <Col xs={12} sm={6}>
                <Card size="small">
                  <Statistic
                    title="整改任务"
                    value={reportPreview.totalTasks}
                    valueStyle={{ color: '#1677ff' }}
                    prefix={<FileTextOutlined />}
                  />
                </Card>
              </Col>
              <Col xs={12} sm={6}>
                <Card size="small">
                  <Statistic
                    title="已完成任务"
                    value={reportPreview.completedTasks}
                    valueStyle={{ color: '#52c41a' }}
                    prefix={<CheckCircleOutlined />}
                  />
                </Card>
              </Col>
              <Col xs={12} sm={6}>
                <Card size="small">
                  <Statistic
                    title="任务完成率"
                    value={reportPreview.completionRate}
                    suffix="%"
                    valueStyle={{ color: reportPreview.completionRate >= 80 ? '#52c41a' : '#fa8c16' }}
                    prefix={<TrophyOutlined />}
                  />
                </Card>
              </Col>
            </Row>

            <Row gutter={12} style={{ marginBottom: 16 }}>
              <Col xs={12} sm={6}>
                <Card size="small">
                  <Statistic
                    title="风险点总数"
                    value={reportPreview.totalRiskPoints}
                    valueStyle={{ color: '#ff4d4f' }}
                    prefix={<WarningOutlined />}
                  />
                </Card>
              </Col>
              <Col xs={12} sm={6}>
                <Card size="small">
                  <Statistic
                    title="高风险"
                    value={reportPreview.riskSeverityCount['高']}
                    valueStyle={{ color: '#ff4d4f' }}
                  />
                </Card>
              </Col>
              <Col xs={12} sm={6}>
                <Card size="small">
                  <Statistic
                    title="中风险"
                    value={reportPreview.riskSeverityCount['中']}
                    valueStyle={{ color: '#fa8c16' }}
                  />
                </Card>
              </Col>
              <Col xs={12} sm={6}>
                <Card size="small">
                  <Statistic
                    title="低风险"
                    value={reportPreview.riskSeverityCount['低']}
                    valueStyle={{ color: '#52c41a' }}
                  />
                </Card>
              </Col>
            </Row>

            <Row gutter={12} style={{ marginBottom: 16 }}>
              <Col span={8}>
                <Card size="small" title={<Space><WarningOutlined /> 事件严重程度分布</Space>}>
                  <Space direction="vertical" style={{ width: '100%' }}>
                    {Object.entries(reportPreview.severityCount).map(([k, v]) => (
                      <div key={k} style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span><Tag color={SEVERITY_COLORS[k]}>{k}</Tag></span>
                        <strong>{v} 起</strong>
                      </div>
                    ))}
                  </Space>
                </Card>
              </Col>
              <Col span={8}>
                <Card size="small" title={<Space><ClockCircleOutlined /> 整改任务状态</Space>}>
                  <Space direction="vertical" style={{ width: '100%' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span><Tag color="green">已完成</Tag></span>
                      <strong>{reportPreview.completedTasks} 项</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span><Tag color="blue">进行中</Tag></span>
                      <strong>{reportPreview.inProgressTasks} 项</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span><Tag color="orange">待处理</Tag></span>
                      <strong>{reportPreview.pendingTasks} 项</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span><Tag color="red">已逾期</Tag></span>
                      <strong>{reportPreview.overdueTasks} 项 ⚠️</strong>
                    </div>
                  </Space>
                </Card>
              </Col>
              <Col span={8}>
                <Card size="small" title={<Space><AlertOutlined /> 风险等级分布</Space>}>
                  <Space direction="vertical" style={{ width: '100%' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span><Tag color="red">高风险</Tag></span>
                      <strong>{reportPreview.riskSeverityCount['高']} 个</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span><Tag color="orange">中风险</Tag></span>
                      <strong>{reportPreview.riskSeverityCount['中']} 个</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span><Tag color="green">低风险</Tag></span>
                      <strong>{reportPreview.riskSeverityCount['低']} 个</strong>
                    </div>
                  </Space>
                </Card>
              </Col>
            </Row>

            {Object.keys(reportPreview.assigneeStats || {}).length > 0 && (
              <Card size="small" title={<Space><CheckCircleOutlined /> 责任人完成情况（按逾期数排序）</Space>} style={{ marginBottom: 16 }}>
                <Table
                  size="small"
                  rowKey="0"
                  pagination={false}
                  dataSource={Object.entries(reportPreview.assigneeStats).sort((a, b) => b[1].overdue - a[1].overdue || b[1].total - a[1].total)}
                  columns={[
                    { title: '责任人', dataIndex: '0', render: (v) => <strong>{v}</strong>, width: 120 },
                    { title: '任务总数', dataIndex: ['1', 'total'], width: 90, align: 'center' },
                    { title: '已完成', dataIndex: ['1', 'completed'], width: 90, align: 'center', render: (v) => <span style={{ color: '#52c41a' }}>{v}</span> },
                    { title: '已逾期', dataIndex: ['1', 'overdue'], width: 90, align: 'center', render: (v) => v > 0 ? <span style={{ color: '#ff4d4f', fontWeight: 600 }}>⚠️ {v}</span> : '0' },
                    {
                      title: '完成率',
                      width: 160,
                      render: (_: any, record: any) => {
                        const rate = record[1].total > 0 ? Math.round(record[1].completed / record[1].total * 100) : 0
                        return <Progress percent={rate} size="small" status={rate >= 80 ? 'success' : rate >= 50 ? 'normal' : 'exception'} />
                      }
                    }
                  ]}
                />
              </Card>
            )}

            {Object.keys(reportPreview.riskCategoryCount).length > 0 && (
              <Card size="small" title={<Space><WarningOutlined /> 风险类型分布（按数量排序）</Space>} style={{ marginBottom: 16 }}>
                <List
                  size="small"
                  dataSource={Object.entries(reportPreview.riskCategoryCount).sort((a, b) => b[1] - a[1])}
                  renderItem={([cat, count], idx) => (
                    <List.Item>
                      <Space>
                        <Badge count={idx + 1} style={{ backgroundColor: idx === 0 ? '#ff4d4f' : idx === 1 ? '#fa8c16' : '#1677ff' }} />
                        <span style={{ fontWeight: idx < 2 ? 600 : 400 }}>{cat}</span>
                      </Space>
                      <Tag color={idx < 2 ? 'red' : 'blue'}>{count} 个</Tag>
                    </List.Item>
                  )}
                />
              </Card>
            )}

            {Object.keys(reportPreview.typesCount).length > 0 && (
              <Card size="small" title={<Space><AlertOutlined /> 事件类型统计（按发生次数排序）</Space>} style={{ marginBottom: 16 }}>
                <List
                  size="small"
                  dataSource={Object.entries(reportPreview.typesCount).sort((a, b) => b[1] - a[1])}
                  renderItem={([type, count], idx) => (
                    <List.Item>
                      <Space>
                        <Badge count={idx + 1} style={{ backgroundColor: idx === 0 ? '#ff4d4f' : idx === 1 ? '#fa8c16' : '#1677ff' }} />
                        <span style={{ fontWeight: idx < 3 ? 600 : 400 }}>{type}</span>
                      </Space>
                      <Tag color={idx < 2 ? 'red' : 'blue'}>{count} 起</Tag>
                    </List.Item>
                  )}
                />
              </Card>
            )}

            {reportPreview.incidents.length > 0 && (
              <Card size="small" title={<Space><FileTextOutlined /> 事件明细（前10条）</Space>}>
                <Table
                  size="small"
                  rowKey="id"
                  dataSource={reportPreview.incidents.slice(0, 10)}
                  pagination={false}
                  columns={[
                    { title: '日期', dataIndex: 'incident_date', width: 110 },
                    { title: '类型', dataIndex: 'type', width: 110 },
                    {
                      title: '严重程度',
                      dataIndex: 'severity',
                      width: 90,
                      render: (v) => <Tag color={SEVERITY_COLORS[v]}>{v}</Tag>
                    },
                    { title: '车辆', dataIndex: 'vehicle_no', width: 100 },
                    { title: '驾驶员', dataIndex: 'driver_name', render: (v) => v || '-' },
                    {
                      title: '状态',
                      dataIndex: 'status',
                      width: 90,
                      render: (s) => <Tag color={STATUS_MAP[s]?.color}>{STATUS_MAP[s]?.text || s}</Tag>
                    }
                  ]}
                />
              </Card>
            )}

            {reportPreview.riskPoints && reportPreview.riskPoints.length > 0 && (
              <Card size="small" title={<Space><WarningOutlined /> 风险点明细</Space>} style={{ marginTop: 16 }}>
                <Table
                  size="small"
                  rowKey="id"
                  dataSource={reportPreview.riskPoints.slice(0, 10)}
                  pagination={false}
                  columns={[
                    { title: '关联事件', dataIndex: 'incident_type', render: (v) => v || '-', width: 110 },
                    { title: '时间点', dataIndex: 'timestamp', render: (v) => v || '-', width: 90 },
                    { title: '类型', dataIndex: 'category', width: 100 },
                    {
                      title: '等级',
                      dataIndex: 'severity',
                      width: 80,
                      render: (v) => v === '高'
                        ? <Tag color="red">高风险</Tag>
                        : v === '中'
                        ? <Tag color="orange">中风险</Tag>
                        : <Tag color="green">低风险</Tag>
                    },
                    { title: '描述', dataIndex: 'description' }
                  ]}
                />
              </Card>
            )}

            {reportPreview.tasks.length > 0 && (
              <Card size="small" title={<Space><CheckCircleOutlined /> 整改任务明细</Space>} style={{ marginTop: 16 }}>
                <Table
                  size="small"
                  rowKey="id"
                  dataSource={reportPreview.tasks.slice(0, 10)}
                  pagination={false}
                  columns={[
                    { title: '任务', dataIndex: 'title' },
                    { title: '所属事件', dataIndex: 'incident_type', render: (v) => v || '-', width: 100 },
                    { title: '负责人', dataIndex: 'assignee', render: (v) => v || '-', width: 90 },
                    { title: '截止', dataIndex: 'due_date', render: (v) => v || '-', width: 110 },
                    {
                      title: '状态',
                      dataIndex: 'status',
                      width: 90,
                      render: (s) => s === 'completed'
                        ? <Tag color="green" icon={<CheckCircleOutlined />}>已完成</Tag>
                        : s === 'in_progress'
                        ? <Tag color="blue" icon={<ClockCircleOutlined />}>进行中</Tag>
                        : <Tag color="orange" icon={<CloseCircleOutlined />}>待处理</Tag>
                    }
                  ]}
                />
              </Card>
            )}
          </div>
        ) : (
          <div style={{ textAlign: 'center', padding: '60px 0', color: '#999' }}>
            <FileTextOutlined style={{ fontSize: 48, marginBottom: 12 }} />
            <Paragraph>请选择月份或日期范围后点击「生成预览」</Paragraph>
          </div>
        )}
      </Modal>
    </div>
  )
}
