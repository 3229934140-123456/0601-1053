import { Routes, Route, useLocation, useNavigate, Navigate } from 'react-router-dom'
import { Layout, Menu, Avatar, Dropdown, Button, Badge } from 'antd'
import {
  DashboardOutlined,
  ScheduleOutlined,
  TeamOutlined,
  PlayCircleOutlined,
  FileTextOutlined,
  AlertOutlined,
  BellOutlined,
  UserOutlined,
  LogoutOutlined
} from '@ant-design/icons'
import Dashboard from './pages/Dashboard'
import TrainingPlans from './pages/TrainingPlans'
import Drivers from './pages/Drivers'
import CoursePlayer from './pages/CoursePlayer'
import Exams from './pages/Exams'
import Incidents from './pages/Incidents'
import IncidentDetail from './pages/IncidentDetail'

const { Header, Content, Sider } = Layout

const menuItems = [
  { key: '/', icon: <DashboardOutlined />, label: '安全概览' },
  { key: '/plans', icon: <ScheduleOutlined />, label: '培训计划' },
  { key: '/drivers', icon: <TeamOutlined />, label: '司机档案' },
  { key: '/courses', icon: <PlayCircleOutlined />, label: '课程播放' },
  { key: '/exams', icon: <FileTextOutlined />, label: '考试评估' },
  { key: '/incidents', icon: <AlertOutlined />, label: '事件复盘' }
]

function App() {
  const location = useLocation()
  const navigate = useNavigate()

  const pageTitles: Record<string, string> = {
    '/': '安全数据概览',
    '/plans': '培训计划管理',
    '/drivers': '司机档案管理',
    '/courses': '在线课程学习',
    '/exams': '考试评估中心',
    '/incidents': '安全事件复盘'
  }

  const currentTitle = pageTitles[location.pathname] || '车队安全管理系统'

  const userMenuItems = [
    { key: 'profile', icon: <UserOutlined />, label: '个人中心' },
    { key: 'logout', icon: <LogoutOutlined />, label: '退出登录' }
  ]

  return (
    <Layout className="app-layout">
      <Sider width={220} theme="dark" className="app-sidebar">
        <div className="logo">
          <h1>🚚 车队安全管理系统</h1>
        </div>
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={[location.pathname]}
          items={menuItems}
          onClick={({ key }) => navigate(key)}
          style={{ borderRight: 0 }}
        />
      </Sider>
      <Layout>
        <Header className="app-header">
          <div className="title">{currentTitle}</div>
          <div className="user-info">
            <Badge count={3} size="small">
              <Button type="text" icon={<BellOutlined style={{ fontSize: 18 }} />} />
            </Badge>
            <Dropdown menu={{ items: userMenuItems }} placement="bottomRight">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                <Avatar icon={<UserOutlined />} style={{ backgroundColor: '#1677ff' }} />
                <span style={{ color: 'rgba(0,0,0,0.85)' }}>安全主管 - 李主任</span>
              </div>
            </Dropdown>
          </div>
        </Header>
        <Content className="app-content">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/plans" element={<TrainingPlans />} />
            <Route path="/drivers" element={<Drivers />} />
            <Route path="/courses" element={<CoursePlayer />} />
            <Route path="/courses/:id" element={<CoursePlayer />} />
            <Route path="/exams" element={<Exams />} />
            <Route path="/incidents" element={<Incidents />} />
            <Route path="/incidents/:id" element={<IncidentDetail />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Content>
      </Layout>
    </Layout>
  )
}

export default App
