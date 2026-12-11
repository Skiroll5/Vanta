import { Route, Routes } from 'react-router'
import AppShell from '@/components/AppShell'
import Layout from '@/components/Layout'
import ProtectedRoute from '@/components/ProtectedRoute'
import RoleRoute from '@/components/RoleRoute'
import CourseDetail from '@/pages/CourseDetail'
import Courses from '@/pages/Courses'
import Dashboard from '@/pages/Dashboard'
import Investigations from '@/pages/Investigations'
import Lecture from '@/pages/Lecture'
import Login from '@/pages/Login'
import Profile from '@/pages/Profile'
import Signup from '@/pages/Signup'
import Users from '@/pages/Users'

function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
      </Route>

      <Route element={<ProtectedRoute />}>
        <Route element={<AppShell />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/courses" element={<Courses />} />
          <Route path="/courses/:id" element={<CourseDetail />} />
          <Route
            path="/courses/:id/lectures/:videoId"
            element={<Lecture />}
          />
          <Route element={<RoleRoute roles={['admin', 'teacher']} />}>
            <Route path="/investigations" element={<Investigations />} />
          </Route>
          <Route element={<RoleRoute roles={['admin']} />}>
            <Route path="/users" element={<Users />} />
          </Route>
          <Route path="/profile" element={<Profile />} />
        </Route>
      </Route>
    </Routes>
  )
}

export default App
