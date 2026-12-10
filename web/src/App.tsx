import { Route, Routes } from 'react-router'
import AppShell from '@/components/AppShell'
import Layout from '@/components/Layout'
import ProtectedRoute from '@/components/ProtectedRoute'
import RoleRoute from '@/components/RoleRoute'
import CourseDetail from '@/pages/CourseDetail'
import Courses from '@/pages/Courses'
import Home from '@/pages/Home'
import Login from '@/pages/Login'
import NewCourse from '@/pages/NewCourse'
import Users from '@/pages/Users'

function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/login" element={<Login />} />
      </Route>

      <Route element={<ProtectedRoute />}>
        <Route element={<AppShell />}>
          <Route path="/" element={<Home />} />
          <Route path="/courses" element={<Courses />} />
          <Route element={<RoleRoute roles={['admin', 'teacher']} />}>
            <Route path="/courses/new" element={<NewCourse />} />
          </Route>
          <Route path="/courses/:id" element={<CourseDetail />} />
          <Route element={<RoleRoute roles={['admin']} />}>
            <Route path="/users" element={<Users />} />
          </Route>
        </Route>
      </Route>
    </Routes>
  )
}

export default App