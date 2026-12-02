import React from 'react'
import ReactDOM from 'react-dom/client'
import { App } from './App'
import { OutputView } from './OutputView'
import './styles.css'

const isOutput = window.location.hash === '#/output'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>{isOutput ? <OutputView /> : <App />}</React.StrictMode>
)
