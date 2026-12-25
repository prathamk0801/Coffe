import { Component, type ReactNode } from 'react'
import { reportError } from '../lib/report'

interface Props {
  children: ReactNode
  /** shown instead of the children once they have thrown */
  fallback: ReactNode
  /** which part this protects, for the error report */
  name: string
  onError?: () => void
}

/** Keeps an error in one part of the page from blanking the rest. Works inside a 3D scene too. */
export class Boundary extends Component<Props, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: unknown) {
    reportError(this.props.name, error)
    this.props.onError?.()
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}
