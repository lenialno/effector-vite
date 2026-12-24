import type {} from '../types'
import { EffectorScopePlugin } from 'effector-vue/composition'
import type { PageContext } from 'vike/types'
/** for the type of `pageContext.app` */
import type {} from 'vike-vue/config'

const ready = new WeakSet<object>()

/** in the browser vike-vue makes the app once, and the scope is one too */
export function installScope({ app, effectorScope }: PageContext) {
  if (!app || ready.has(app)) return
  ready.add(app)
  app.use(EffectorScopePlugin({ scope: effectorScope }))
}
