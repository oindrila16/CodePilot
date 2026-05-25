import { useState } from 'react'
import { api, setAuth, verifyAuth } from './api'
import ThemeToggle from './ThemeToggle'
import './Auth.css'

function Spinner() {
  return <span className="spinner" role="status" aria-label="Loading" />
}

export default function Auth({ theme, onToggleTheme, onAuthSuccess }) {
  const [mode, setMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    const endpoint = mode === 'login' ? '/auth/login' : '/auth/signup'

    try {
      const { data } = await api.post(endpoint, { email, password })

      if (!data?.token || !data?.user) {
        setError('Invalid response from server. Please try logging in.')
        if (mode === 'register') setMode('login')
        return
      }

      setAuth(data.token, data.user)

      const verified = await verifyAuth()
      if (!verified) {
        setError(
          mode === 'register'
            ? 'Account created, but sign-in failed. Please log in with your email and password.'
            : 'Sign-in failed. Please try again.',
        )
        if (mode === 'register') setMode('login')
        return
      }

      setPassword('')
      onAuthSuccess(verified)
    } catch (err) {
      if (err.response?.status === 409) {
        setError('This email is already registered. Please log in.')
        setMode('login')
        return
      }
      const message =
        err.response?.data?.error ??
        (mode === 'login' ? 'Login failed' : 'Registration failed')
      setError(message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-page-top">
        <ThemeToggle theme={theme} onToggle={onToggleTheme} />
      </div>
      <div className="auth-card">
        <div className="auth-header">
          <span className="auth-icon" aria-hidden="true">
            {'</>'}
          </span>
          <h1>Online Code Editor</h1>
          <p>{mode === 'login' ? 'Sign in to your account' : 'Create a new account'}</p>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          <label>
            Email
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
              autoComplete="email"
              disabled={loading}
            />
          </label>

          <label>
            Password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
              required
              minLength={6}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              disabled={loading}
            />
          </label>

          {error && <p className="auth-error">{error}</p>}

          <button type="submit" className="auth-submit" disabled={loading}>
            {loading && <Spinner />}
            {loading
              ? 'Please wait...'
              : mode === 'login'
                ? 'Login'
                : 'Register'}
          </button>
        </form>

        <p className="auth-toggle">
          {mode === 'login' ? "Don't have an account? " : 'Already have an account? '}
          <button
            type="button"
            className="auth-toggle-btn"
            onClick={() => {
              setMode(mode === 'login' ? 'register' : 'login')
              setError('')
            }}
            disabled={loading}
          >
            {mode === 'login' ? 'Register' : 'Login'}
          </button>
        </p>
      </div>
    </div>
  )
}
