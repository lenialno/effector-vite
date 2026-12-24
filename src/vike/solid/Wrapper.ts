import type {} from '../types'
import { createComponent } from 'solid-js'
import type { JSX } from 'solid-js'
import { Provider } from 'effector-solid'
import { usePageContext } from 'vike-solid/usePageContext'

export function Wrapper(props: { children: JSX.Element }) {
  return createComponent(Provider, {
    value: usePageContext().effectorScope,
    get children() {
      return props.children
    },
  })
}
