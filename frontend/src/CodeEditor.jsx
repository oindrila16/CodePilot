import { useState, useCallback } from 'react'
import Editor from '@monaco-editor/react'

const MIN_HEIGHT = 150
const MAX_HEIGHT = 700
const DEFAULT_HEIGHT = 320

const MONACO_LANGUAGE = {
  python: 'python',
  java: 'java',
}

export default function CodeEditor({
  value,
  onChange,
  language = 'python',
  theme = 'light',
  readOnly = false,
}) {
  const [height, setHeight] = useState(DEFAULT_HEIGHT)

  const handleResizeStart = useCallback(
    (e) => {
      e.preventDefault()
      const startY = e.clientY
      const startHeight = height

      const onMove = (ev) => {
        const next = startHeight + (ev.clientY - startY)
        setHeight(Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, next)))
      }

      const onUp = () => {
        document.removeEventListener('mousemove', onMove)
        document.removeEventListener('mouseup', onUp)
        document.body.style.cursor = ''
        document.body.style.userSelect = ''
      }

      document.body.style.cursor = 'row-resize'
      document.body.style.userSelect = 'none'
      document.addEventListener('mousemove', onMove)
      document.addEventListener('mouseup', onUp)
    },
    [height],
  )

  return (
    <div className="monaco-editor-container">
      <div className="monaco-editor-wrapper" style={{ height }}>
        <Editor
          height="100%"
          language={MONACO_LANGUAGE[language] ?? 'python'}
          theme={theme === 'dark' ? 'vs-dark' : 'vs'}
          value={value}
          onChange={(val) => onChange(val ?? '')}
          options={{
            readOnly,
            minimap: { enabled: false },
            fontSize: 14,
            fontFamily: "'Cascadia Code', Consolas, Monaco, monospace",
            lineNumbers: 'on',
            scrollBeyondLastLine: false,
            wordWrap: 'on',
            tabSize: 4,
            insertSpaces: true,
            padding: { top: 12, bottom: 12 },
            renderLineHighlight: 'line',
            smoothScrolling: true,
            automaticLayout: true,
          }}
          loading={
            <div className="monaco-loading">Loading editor...</div>
          }
        />
      </div>
      <div
        className="editor-resize-handle"
        onMouseDown={handleResizeStart}
        role="separator"
        aria-label="Resize editor"
        title="Drag to resize editor"
      />
    </div>
  )
}
