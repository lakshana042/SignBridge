import { Routes, Route } from 'react-router-dom'
import Home from './pages/Home'
import SignerMode from './pages/SignerMode'
import SpeakerMode from './pages/SpeakerMode'
import Conversation from './pages/Conversation'
import Settings from './pages/Settings'
import './App.css'

function App() {
  return (
    <div className="app-container">
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/signer" element={<SignerMode />} />
        <Route path="/speaker" element={<SpeakerMode />} />
        <Route path="/conversation" element={<Conversation />} />
        <Route path="/settings" element={<Settings />} />
      </Routes>
    </div>
  )
}

export default App
