import { useEffect, useState } from 'react'
import { Row, Col, Card, Table, Tag, Progress, List, Avatar } from 'antd'
import {
  UserOutlined,
  ScheduleOutlined,
  WarningOutlined,
  CheckCircleOutlined,
  CarOutlined,
  ExclamationCircleOutlined
} from '@ant-design/icons'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, PieChart, Pie, Cell, ResponsiveContainer } from 'recharts'
import dayjs from 'dayjs'
import { DriverService, PlanService, IncidentService, ExamService } from '@/services/db'
import type { Driver, TrainingPlan, Incident, ExamResult } from '@/types'

const COLORS = ['#1677ff', '#52c41a', '#fa8c16', '#ff4d4f']

export default function Dashboard() {
  const [drivers, setDrivers] = useState<Driver[]>([])
  const [plans, setPlans] = useState<TrainingPlan[]>([])
  const [incidents, setIncidents] = useState<Incident[]>([])
  const [examResults, setExamResults] = useState<ExamResult[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    loadData()
  }, [])

  async function loadData() {
    setLoading(true)
    const [d, p, i, e] = await Promise.all([
      DriverService.getAll(),
      PlanService.getAll(),
      IncidentService.getAll(),
      ExamService.getResults()
    ])
    setDrivers(d)
    setPlans(p)
    setIncidents(i)
    setExamResults(e)
    setLoading(false)
  }

  const expiringSoon = drivers.filter(d => {
    const expiry = dayjs(d.license_expiry)
    return expiry.diff(dayjs(), 'month') <= 3 && expiry.diff(dayjs(), 'month') > 0
  })

  const expired = drivers.filter(d => dayjs(d.license_expiry).isBefore(dayjs()))

  const upcomingPlans = plans
    .filter(p => dayjs(p.plan_date).isAfter(dayjs().subtract(1, 'day')))
    .sort((a, b) => dayjs(a.plan_date).valueOf() - dayjs(b.plan_date).valueOf())
    .slice(0, 5)

  const recentIncidents = incidents.slice(0, 5)

  const monthStats = [
    { month: '1月', 培训人次: 45, 事件数: 3 },
    { month: '2月', 培训人次: 52, 事件数: 2 },
    { month: '3月', 培训人次: 48, 事件数: 4 },
    { month: '4月', 培训人次: 61, 事件数: 1 },
    { month: '5月', 培训人次: 55, 事件数: 3 },
    { month: '6月', 培训人次: 58, 事件数: 2 }
  ]

  const severityData = [
    { name: '轻微', value: incidents.filter(i => i.severity === '轻微').length },
    { name: '一般', value: incidents.filter(i => i.severity === '一般').length },
    { name: '严重', value: incidents.filter(i => i.severity === '严重').length },
    { name: '重大', value: incidents.filter(i => i.severity === '重大').length }
  ].filter(d => d.value > 0)

  const passRate = examResults.length > 0
    ? Math.round((examResults.filter(r => r.passed).length / examResults.length) * 100)
    : 0

  return (
    <div>
      <Row gutter={[16, 16]}>
        <Col xs={12} sm={6}>
          <div className="stat-card blue">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="stat-label"><UserOutlined /> 司机总数</span>
              <CarOutlined style={{ fontSize: 28, opacity: 0.5 }} />
            </div>
            <div className="stat-value">{drivers.length}</div>
            <div style={{ fontSize: 12, marginTop: 4, opacity: 0.8 }}>
              活跃 {drivers.filter(d => d.status === 'active').length} 人
            </div>
          </div>
        </Col>
        <Col xs={12} sm={6}>
          <div className="stat-card green">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="stat-label"><ScheduleOutlined /> 本月培训计划</span>
              <CheckCircleOutlined style={{ fontSize: 28, opacity: 0.5 }} />
            </div>
            <div className="stat-value">{plans.filter(p => dayjs(p.plan_date).month() === dayjs().month()).length}</div>
            <div style={{ fontSize: 12, marginTop: 4, opacity: 0.8 }}>
              已完成 {plans.filter(p => p.status === 'completed').length} 场
            </div>
          </div>
        </Col>
        <Col xs={12} sm={6}>
          <div className="stat-card orange">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="stat-label"><ExclamationCircleOutlined /> 证照即将到期</span>
              <WarningOutlined style={{ fontSize: 28, opacity: 0.5 }} />
            </div>
            <div className="stat-value">{expiringSoon.length}</div>
            <div style={{ fontSize: 12, marginTop: 4, opacity: 0.8 }}>
              已过期 {expired.length} 本 · 需及时处理
            </div>
          </div>
        </Col>
        <Col xs={12} sm={6}>
          <div className="stat-card red">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="stat-label"><WarningOutlined /> 累计安全事件</span>
              <WarningOutlined style={{ fontSize: 28, opacity: 0.5 }} />
            </div>
            <div className="stat-value">{incidents.length}</div>
            <div style={{ fontSize: 12, marginTop: 4, opacity: 0.8 }}>
              处理中 {incidents.filter(i => i.status === 'reviewing').length} 起
            </div>
          </div>
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col xs={24} lg={16}>
          <Card title="培训与安全趋势" extra={<Tag color="blue">近6个月</Tag>}>
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={monthStats}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="month" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Bar dataKey="培训人次" fill="#1677ff" radius={[4, 4, 0, 0]} />
                <Bar dataKey="事件数" fill="#ff4d4f" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Card>
        </Col>
        <Col xs={24} lg={8}>
          <Card title="事件严重程度分布">
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie
                  data={severityData}
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={90}
                  paddingAngle={2}
                  dataKey="value"
                  label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                >
                  {severityData.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col xs={24} lg={12}>
          <Card title="即将开始的培训" extra={<Tag color="green">{upcomingPlans.length} 场待开展</Tag>}>
            <List
              loading={loading}
              dataSource={upcomingPlans}
              locale={{ emptyText: '暂无待开展培训' }}
              renderItem={(plan) => (
                <List.Item
                  style={{ padding: '12px 0', borderBottom: '1px solid #f0f0f0' }}
                  extra={
                    <div style={{ textAlign: 'right' }}>
                      <Tag color={plan.status === 'completed' ? 'green' : plan.status === 'in_progress' ? 'blue' : 'orange'}>
                        {plan.status === 'pending' ? '待开展' : plan.status === 'in_progress' ? '进行中' : '已完成'}
                      </Tag>
                      <div style={{ fontSize: 12, color: '#999' }}>{plan.location}</div>
                    </div>
                  }
                >
                  <List.Item.Meta
                    avatar={<Avatar icon={<ScheduleOutlined />} style={{ backgroundColor: '#1677ff' }} />}
                    title={<span style={{ fontWeight: 500 }}>{plan.course_title}</span>}
                    description={
                      <div>
                        <div>
                          📅 {dayjs(plan.plan_date).format('YYYY-MM-DD')} {plan.plan_time || ''}
                        </div>
                        <div style={{ color: '#999', marginTop: 4 }}>
                          {plan.route} · {plan.vehicle_type}
                        </div>
                      </div>
                    }
                  />
                </List.Item>
              )}
            />
          </Card>
        </Col>
        <Col xs={24} lg={12}>
          <Card title="考试通过率" extra={<Tag color="blue">累计 {examResults.length} 人次</Tag>}>
            <div style={{ textAlign: 'center', padding: '24px 0' }}>
              <Progress
                type="dashboard"
                percent={passRate}
                size={180}
                strokeColor={{ '0%': '#108ee9', '100%': '#87d068' }}
              />
              <div style={{ marginTop: 16, color: '#666' }}>
                已通过 <strong style={{ color: '#52c41a', fontSize: 18 }}>{examResults.filter(r => r.passed).length}</strong> 人 ·
                未通过 <strong style={{ color: '#ff4d4f', fontSize: 18 }}>{examResults.filter(r => !r.passed).length}</strong> 人
              </div>
            </div>
            <Card
              title="近期安全事件"
              size="small"
              style={{ marginTop: 16 }}
              extra={<Tag color="red">{recentIncidents.length} 起</Tag>}
            >
              <List
                size="small"
                loading={loading}
                dataSource={recentIncidents}
                locale={{ emptyText: '暂无安全事件' }}
                renderItem={(item) => (
                  <List.Item>
                    <List.Item.Meta
                      avatar={<Avatar icon={<WarningOutlined />} style={{ backgroundColor: item.severity === '严重' ? '#ff4d4f' : '#fa8c16' }} />}
                      title={
                        <span>
                          {item.type}
                          <Tag style={{ marginLeft: 8 }} color={item.severity === '严重' ? 'red' : item.severity === '一般' ? 'orange' : 'blue'}>
                            {item.severity}
                          </Tag>
                        </span>
                      }
                      description={`${item.incident_date} ${item.location}`}
                    />
                  </List.Item>
                )}
              />
            </Card>
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col span={24}>
          <Card title="证照到期预警" extra={<Tag color="orange">{expiringSoon.length + expired.length} 人需关注</Tag>}>
            <Table
              size="small"
              loading={loading}
              dataSource={[...expiringSoon, ...expired]}
              rowKey="id"
              pagination={{ pageSize: 5 }}
              columns={[
                { title: '姓名', dataIndex: 'name', width: 100 },
                { title: '工号', dataIndex: 'employee_no', width: 120 },
                { title: '驾照类型', dataIndex: 'license_type', width: 100 },
                {
                  title: '驾照到期',
                  dataIndex: 'license_expiry',
                  width: 120,
                  render: (v) => (
                    <span>
                      {v}
                      {dayjs(v).isBefore(dayjs()) && <Tag color="red" style={{ marginLeft: 8 }}>已过期</Tag>}
                    </span>
                  )
                },
                {
                  title: '从业资格证到期',
                  dataIndex: 'qualification_expiry',
                  width: 140,
                  render: (v) => (
                    <span>
                      {v}
                      {dayjs(v).isBefore(dayjs().add(3, 'month')) && <Tag color="orange" style={{ marginLeft: 8 }}>即将到期</Tag>}
                    </span>
                  )
                },
                {
                  title: '体检有效期',
                  dataIndex: 'health_check_expiry',
                  width: 140,
                  render: (v) => (
                    <span>
                      {v}
                      {dayjs(v).isBefore(dayjs()) && <Tag color="red" style={{ marginLeft: 8 }}>已过期</Tag>}
                    </span>
                  )
                },
                {
                  title: '状态',
                  dataIndex: 'id',
                  width: 100,
                  render: (_, record) => {
                    const hasExpired = dayjs(record.license_expiry).isBefore(dayjs()) || dayjs(record.health_check_expiry).isBefore(dayjs())
                    return hasExpired ? <Tag color="red">需立即处理</Tag> : <Tag color="orange">3个月内到期</Tag>
                  }
                }
              ]}
            />
          </Card>
        </Col>
      </Row>
    </div>
  )
}
