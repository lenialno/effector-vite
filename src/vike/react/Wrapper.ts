import type {} from '../types'
import { createElement } from 'react'
import type { ReactNode } from 'react'
import { Provider } from 'effector-react'
import { usePageContext } from 'vike-react/usePageContext'

export function Wrapper({ children }: { children: ReactNode }) {
  const { effectorScope } = usePageContext()
  return createElement(Provider, { value: effectorScope }, children)
}
