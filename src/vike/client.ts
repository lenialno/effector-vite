import type { PageContext } from 'vike/types'
import { notifyComponents } from './clientScope'
import type {} from './types'

/**
 * Puts the values from the server into the scope before the render, and not
 * inside of it. vike-solid has no such hook, but it reads all the keys of
 * pageContext before the render itself.
 */
export function onBeforeRenderClient(pageContext: PageContext) {
  void pageContext.effectorScope
}

/**
 * Mounted components, a header outside of the page for example, get new values
 * only here. Otherwise the page that is left would show the data of the next one
 * for a moment.
 */
export function onAfterRenderClient() {
  notifyComponents()
}
