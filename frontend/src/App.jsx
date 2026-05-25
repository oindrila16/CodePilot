import { useState, useEffect, useCallback, useRef } from 'react'
import { api, clearAuth, verifyAuth, getStoredUser } from './api'
import { connectSocket, disconnectSocket, getSocket } from './socket'
import Auth from './Auth'
import CodeEditor from './CodeEditor'
import ThemeToggle from './ThemeToggle'
import { useTheme } from './useTheme'
import './App.css'

const LANGUAGE_TEMPLATES = {
  python: `name = input("Enter your name: ")
print(f"Hello, {name}!")`,
  java: `import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        System.out.print("Enter your name: ");
        String name = sc.nextLine();
        System.out.println("Hello, " + name + "!");
        sc.close();
    }
}`,
}

const INPUT_TEMPLATES = {
  python: 'Alice',
  java: 'Alice',
}

function formatOutput(data) {
  if (data == null) return ''
  if (typeof data === 'string') return data
  if (typeof data.output === 'string') return data.output
  if (typeof data.result === 'string') return data.result
  if (data.stdout != null || data.stderr != null) {
    const parts = []
    if (data.stdout) parts.push(data.stdout)
    if (data.stderr) parts.push(data.stderr)
    return parts.join('\n')
  }
  return JSON.stringify(data, null, 2)
}

function formatError(err, fallback = 'An unexpected error occurred') {
  if (err.response) {
    const { data } = err.response
    return typeof data === 'string'
      ? data
      : data?.output ?? data?.error ?? data?.message ?? JSON.stringify(data, null, 2)
  }
  if (err.request) {
    return (
      'Error: Could not reach the server.\n' +
      'Make sure the backend is running at http://127.0.0.1:5000'
    )
  }
  return `Error: ${err.message ?? fallback}`
}

function formatSnippetPreview(code) {
  const firstLine = code.split('\n')[0].trim()
  if (firstLine.length <= 48) return firstLine || '(empty)'
  return `${firstLine.slice(0, 48)}…`
}

function formatDate(dateString) {
  return new Date(dateString).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function Spinner() {
  return <span className="spinner" role="status" aria-label="Loading" />
}

function App() {
  const { theme, toggleTheme } = useTheme()
  const [user, setUser] = useState(() => getStoredUser())
  const [authChecking, setAuthChecking] = useState(true)

  const [code, setCode] = useState(LANGUAGE_TEMPLATES.python)
  const [stdin, setStdin] = useState(INPUT_TEMPLATES.python)
  const [language, setLanguage] = useState('python')
  const [output, setOutput] = useState('')
  const [isRunning, setIsRunning] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [hasError, setHasError] = useState(false)
  const [snippets, setSnippets] = useState([])
  const [snippetsLoading, setSnippetsLoading] = useState(false)
  const [snippetsError, setSnippetsError] = useState('')
  const [activeSnippetId, setActiveSnippetId] = useState(null)
  const [saveMessage, setSaveMessage] = useState('')
  const [collabConnected, setCollabConnected] = useState(false)
  const [collabUsers, setCollabUsers] = useState(0)
  const isRemoteUpdate = useRef(false)

  const broadcastCode = useCallback((newCode) => {
    const socket = getSocket()
    if (socket?.connected) {
      socket.emit('code-change', { code: newCode })
    }
  }, [])

  const updateCode = useCallback(
    (newCode, { broadcast = true, clearSnippet = true } = {}) => {
      setCode(newCode)
      if (clearSnippet) setActiveSnippetId(null)
      if (broadcast && !isRemoteUpdate.current) {
        broadcastCode(newCode)
      }
    },
    [broadcastCode],
  )

  useEffect(() => {
    async function initAuth() {
      const verified = await verifyAuth()
      setUser(verified)
      setAuthChecking(false)
    }
    initAuth()
  }, [])

  const fetchSnippets = useCallback(async () => {
    if (!user) return

    setSnippetsLoading(true)
    setSnippetsError('')
    try {
      const { data } = await api.get('/snippets')
      setSnippets(data.snippets ?? [])
    } catch (err) {
      setSnippetsError(formatError(err, 'Failed to load snippets'))
      setSnippets([])
    } finally {
      setSnippetsLoading(false)
    }
  }, [user])

  useEffect(() => {
    if (user) {
      fetchSnippets()
    } else {
      setSnippets([])
      setSnippetsLoading(false)
    }
  }, [user, fetchSnippets])

  useEffect(() => {
    if (!user) {
      disconnectSocket()
      setCollabConnected(false)
      setCollabUsers(0)
      return
    }

    const socket = connectSocket()

    const onConnect = () => setCollabConnected(true)
    const onDisconnect = () => setCollabConnected(false)

    const onCodeUpdate = ({ code: remoteCode, from }) => {
      if (from === socket.id) return
      if (typeof remoteCode !== 'string') return

      isRemoteUpdate.current = true
      setCode(remoteCode)
      setActiveSnippetId(null)
      requestAnimationFrame(() => {
        isRemoteUpdate.current = false
      })
    }

    const onUsersCount = ({ count }) => setCollabUsers(count)

    socket.on('connect', onConnect)
    socket.on('disconnect', onDisconnect)
    socket.on('code-update', onCodeUpdate)
    socket.on('users-count', onUsersCount)

    if (socket.connected) {
      setCollabConnected(true)
    }

    return () => {
      socket.off('connect', onConnect)
      socket.off('disconnect', onDisconnect)
      socket.off('code-update', onCodeUpdate)
      socket.off('users-count', onUsersCount)
      disconnectSocket()
    }
  }, [user])

  const handleAuthSuccess = (authUser) => {
    setUser(authUser)
    setAuthChecking(false)
  }

  const handleLogout = () => {
    clearAuth()
    disconnectSocket()
    setUser(null)
    setSnippets([])
    setActiveSnippetId(null)
    setSaveMessage('')
    setCollabConnected(false)
    setCollabUsers(0)
  }

  const handleLanguageChange = (e) => {
    const lang = e.target.value
    setLanguage(lang)
    if (lang in LANGUAGE_TEMPLATES) {
      updateCode(LANGUAGE_TEMPLATES[lang])
    }
    if (lang in INPUT_TEMPLATES) {
      setStdin(INPUT_TEMPLATES[lang])
    }
  }

  const handleReset = () => {
    if (language in LANGUAGE_TEMPLATES) {
      updateCode(LANGUAGE_TEMPLATES[language])
    }
    if (language in INPUT_TEMPLATES) {
      setStdin(INPUT_TEMPLATES[language])
    }
  }

  const handleRun = async () => {
    setIsRunning(true)
    setHasError(false)
    setOutput('')
    setSaveMessage('')

    try {
      const { data } = await api.post('/run', { code, language, stdin })
      setOutput(formatOutput(data))
    } catch (err) {
      setHasError(true)
      setOutput(formatError(err))
    } finally {
      setIsRunning(false)
    }
  }

  const handleSave = async () => {
    if (!user) return

    setIsSaving(true)
    setSaveMessage('')
    try {
      const { data } = await api.post('/save', { code })
      setActiveSnippetId(data.id)
      setSaveMessage('Saved!')
      await fetchSnippets()
    } catch (err) {
      setSaveMessage(formatError(err, 'Failed to save'))
    } finally {
      setIsSaving(false)
      setTimeout(() => setSaveMessage(''), 3000)
    }
  }

  const handleLoadSnippet = (snippet) => {
    setActiveSnippetId(snippet.id)
    setSaveMessage('')
    updateCode(snippet.code, { clearSnippet: false })
  }

  if (authChecking) {
    return (
      <div className="auth-loading">
        <Spinner />
        <p>Loading...</p>
      </div>
    )
  }

  if (!user) {
    return (
      <Auth
        theme={theme}
        onToggleTheme={toggleTheme}
        onAuthSuccess={handleAuthSuccess}
      />
    )
  }

  const outputClassName = [
    'output-content',
    hasError ? 'output-error' : '',
    isRunning ? 'output-loading' : '',
    !output && !isRunning ? 'output-placeholder' : '',
  ]
    .filter(Boolean)
    .join(' ')

  const toolbarDisabled = isRunning || isSaving

  return (
    <div className="editor-app">
      <header className="editor-header">
        <div className="header-brand">
          <span className="brand-icon" aria-hidden="true">
            {'</>'}
          </span>
          <div>
            <h1>Online Code Editor</h1>
            <p>Write Python, run it, and save snippets for later.</p>
          </div>
        </div>
        <div className="header-user">
          <ThemeToggle theme={theme} onToggle={toggleTheme} />
          <span className="user-email">{user.email}</span>
          <button type="button" className="logout-btn" onClick={handleLogout}>
            Logout
          </button>
        </div>
      </header>

      <div className="workspace">
        <aside className="snippets-panel">
          <div className="panel-bar">
            <span className="panel-title">Saved Snippets</span>
            <button
              type="button"
              className="refresh-btn"
              onClick={fetchSnippets}
              disabled={snippetsLoading}
              title="Refresh snippets"
            >
              ↻
            </button>
          </div>

          <div className="snippets-list">
            {snippetsLoading && (
              <p className="snippets-status">
                <Spinner /> Loading...
              </p>
            )}
            {!snippetsLoading && snippetsError && (
              <p className="snippets-status snippets-status-error">{snippetsError}</p>
            )}
            {!snippetsLoading && !snippetsError && snippets.length === 0 && (
              <p className="snippets-status">No saved snippets yet.</p>
            )}
            {!snippetsLoading &&
              !snippetsError &&
              snippets.map((snippet) => (
                <button
                  key={snippet.id}
                  type="button"
                  className={`snippet-item${activeSnippetId === snippet.id ? ' active' : ''}`}
                  onClick={() => handleLoadSnippet(snippet)}
                >
                  <span className="snippet-preview">
                    {formatSnippetPreview(snippet.code)}
                  </span>
                  <span className="snippet-date">
                    {formatDate(snippet.createdAt)}
                  </span>
                </button>
              ))}
          </div>
        </aside>

        <main className="editor-main">
          <section className="editor-panel">
            <div className="panel-bar">
              <span className="panel-title">Editor</span>
              <span
                className={`collab-status${collabConnected ? ' connected' : ''}`}
                title={
                  collabConnected
                    ? 'Real-time collaboration active'
                    : 'Connecting to collaboration server...'
                }
              >
                <span className="collab-dot" aria-hidden="true" />
                {collabConnected
                  ? `Live · ${collabUsers} user${collabUsers === 1 ? '' : 's'}`
                  : 'Connecting...'}
              </span>
              {saveMessage && (
                <span
                  className={`save-message${saveMessage.startsWith('Error') ? ' save-message-error' : ''}`}
                >
                  {saveMessage}
                </span>
              )}
            </div>

            <div className="toolbar">
              <label className="language-select">
                <span>Language</span>
                <select
                  value={language}
                  onChange={handleLanguageChange}
                  disabled={toolbarDisabled}
                >
                  <option value="python">Python</option>
                  <option value="java">Java</option>
                </select>
              </label>

              <div className="toolbar-actions">
                <button
                  type="button"
                  className="reset-btn"
                  onClick={handleReset}
                  disabled={toolbarDisabled}
                >
                  Reset Code
                </button>

                <button
                  type="button"
                  className="save-btn"
                  onClick={handleSave}
                  disabled={toolbarDisabled}
                  title="Save snippet (requires login)"
                >
                  {isSaving && <Spinner />}
                  {isSaving ? 'Saving...' : 'Save Code'}
                </button>

                <button
                  type="button"
                  className="run-btn"
                  onClick={handleRun}
                  disabled={toolbarDisabled}
                >
                  {isRunning && <Spinner />}
                  {isRunning ? 'Running...' : 'Run Code'}
                </button>
              </div>
            </div>

            <CodeEditor
              value={code}
              language={language}
              theme={theme}
              readOnly={toolbarDisabled}
              onChange={(value) => updateCode(value)}
            />
          </section>

          <section className="input-panel">
            <div className="panel-bar">
              <span className="panel-title">Input (stdin)</span>
              <span className="input-hint">One line per input() / read</span>
            </div>
            <textarea
              className="stdin-input"
              value={stdin}
              onChange={(e) => setStdin(e.target.value)}
              placeholder="Type program input here…"
              disabled={toolbarDisabled}
              spellCheck={false}
              rows={4}
              aria-label="Standard input for your program"
            />
          </section>

          <section className="output-panel">
            <div className="panel-bar output-bar">
              <span className="panel-title">Terminal</span>
              {isRunning && (
                <span className="output-status">
                  <Spinner />
                  Running...
                </span>
              )}
            </div>

            <pre className={outputClassName} aria-live="polite">
              {isRunning ? (
                <span className="loading-message">Executing code...</span>
              ) : (
                output || 'Output will appear here after you run your code.'
              )}
            </pre>
          </section>
        </main>
      </div>
    </div>
  )
}

export default App
