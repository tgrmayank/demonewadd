import React from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { AuthProvider } from './lib/auth'
import { PermsProvider } from './lib/perms.jsx'
import { ToastProvider } from './components/ui'
import './styles.css'

createRoot(document.getElementById('root')).render(
  <React.StrictMode><BrowserRouter><ToastProvider><AuthProvider><PermsProvider><App /></PermsProvider></AuthProvider></ToastProvider></BrowserRouter></React.StrictMode>
)
