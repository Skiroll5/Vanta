import { Button } from '@/components/ui/button'
import { Route, Routes } from 'react-router'
import Home from '@/pages/Home'
import Login from '@/pages/Login'

function App() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-background text-foreground">
      <h1 className="text-4xl font-bold">Vanta</h1>
      <Button>Sign in</Button>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
      </Routes>
    </div>
  )
}

export default App