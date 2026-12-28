import { Component, type ReactNode } from 'react'

export class ErrorBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="wrap failure" role="alert">
        <h1>Не удалось показать заявку</h1>
        <p>Обновите страницу, чтобы заново получить данные.</p>
        <button onClick={() => location.reload()}>Обновить страницу</button>
      </main>
    )
  }
}
