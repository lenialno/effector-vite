import type {} from '../types'
import { createElement, isValidElement } from 'react'
import type { ComponentType, ReactNode } from 'react'
import { Provider } from 'effector-react'
import type { PageContext } from 'vike/types'

type Head = ReactNode | ComponentType

/**
 * vike-react renders `+Head` and `<Head>` apart from the page and without
 * `Wrapper`, so `useUnit` would read default values there. This hook goes right
 * before that.
 */
export function onAfterRenderHtml(pageContext: PageContext) {
  const provide = (head: ReactNode) =>
    createElement(Provider, { value: pageContext.effectorScope }, head)
  function wrap(head: Head) {
    /** vike-react skips them, a page turns the common head off with `null` */
    if (head === null || head === undefined) return head
    /** `<Head>` with several children gives an array */
    if (isValidElement(head) || Array.isArray(head)) return provide(head)
    /** only a component gets `usePageContext` from vike-react */
    return () => provide(createElement(head as ComponentType))
  }
  /** the second one is a private field of vike-react, for `<Head>` */
  const { config, _configViaHook: added } = pageContext as unknown as {
    config: { Head?: Head[] }
    _configViaHook?: { Head?: Head[] }
  }
  if (Array.isArray(config.Head)) {
    /** the original belongs to all requests */
    Object.assign(pageContext, {
      config: { ...config, Head: config.Head.map(wrap) },
    })
  }
  if (Array.isArray(added?.Head)) added.Head = added.Head.map(wrap)
}
