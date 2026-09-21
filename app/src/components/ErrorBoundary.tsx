import { Component, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  children: ReactNode
}

interface State {
  hasError: boolean
}

/**
 * Catches render-time throws so one broken panel degrades to a retry state
 * instead of blanking the whole terminal. Keyed on the route in Layout, so a
 * navigation clears the error; the button retries the current route in place.
 * Markup mirrors Panel's own error branch to stay consistent.
 */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Render error caught by ErrorBoundary:', error, info)
  }

  render() {
    if (!this.state.hasError) return this.props.children
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-4">
        <p className="text-body text-text-secondary">Data unavailable</p>
        <button
          type="button"
          onClick={() => this.setState({ hasError: false })}
          className="flex h-8 items-center rounded-lg bg-bg-input px-4 text-label-sm text-text-primary transition-colors duration-150 hover:bg-border-strong"
        >
          Retry
        </button>
      </div>
    )
  }
}
