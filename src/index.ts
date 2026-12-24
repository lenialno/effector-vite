import { createFilter } from 'vite'
import type { Plugin } from 'vite'
import { createPlugin } from './core/plugin'
import type { EffectorPluginOptions } from './options'

export type { EffectorPluginOptions }

/**
 * Adds a `sid` and a name to units of effector, so `serialize` and `fork` work
 * without Babel.
 *
 * @example
 * export default defineConfig({
 *   plugins: [effector({ factories: ['./src/shared/createCounter'] }), react()],
 * })
 */
function effector(options: EffectorPluginOptions = {}): Plugin[] {
  return createPlugin(options, createFilter)
}

export default effector
/** what `require` gives in a config written as CommonJS */
export { effector as 'module.exports' }
