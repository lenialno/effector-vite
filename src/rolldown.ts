import type { Plugin } from 'rolldown'
import { createTransform } from './core/core'
import type { FilePattern, TransformOptions } from './options'

export type EffectorRolldownOptions = TransformOptions

/**
 * The types of Rolldown have no readonly arrays. Before 1.2.1 it does not match
 * `./src/**` with anything.
 */
const toFilter = (pattern: FilePattern) =>
  [pattern]
    .flat()
    .map(item => (typeof item === 'string' ? item.replace(/^\.\//, '') : item))

/**
 * The same transform as in `@lenialno/effector-vite`, for a library built by Rolldown
 * or tsdown. That plugin does not work here: it reads the environment of Vite.
 */
function effector({
  include = /^[^?]*\.(?:[cm]?[jt]sx?|vue|svelte)(?:$|[?#])/,
  exclude = /\/node_modules\//,
  ...options
}: EffectorRolldownOptions = {}): Plugin {
  const createBuild = createTransform(options)

  const createPlugin = (): Plugin => {
    let build: ReturnType<typeof createBuild>
    return {
      name: 'effector',
      buildStart({ cwd }) {
        /** the dev server of Vite */
        if (!cwd) this.error('use @lenialno/effector-vite in Vite')
        build = createBuild(cwd)
      },
      buildEnd(error) {
        if (!error) build.finish(this)
      },
      transform: {
        /** the same reason as for `enforce` in the plugin for Vite */
        order: 'pre',
        filter: {
          id: { include: toFilter(include), exclude: toFilter(exclude) },
        },
        handler(code, id) {
          /**
           * A virtual module has no folder to resolve an alias of a factory
           * from. `rolldown/runtime.js` is one, and it always goes first.
           */
          if (id[0] === '\0') return
          return build.transform(this, code, id)
        },
      },
    }
  }

  const plugin = createPlugin()
  /**
   * tsdown builds packages of a workspace at the same time with one plugin, and
   * each of them has its own root.
   */
  plugin.options = input => ({
    ...input,
    plugins: [input.plugins as any]
      .flat(Infinity)
      .map(item => (item === plugin ? createPlugin() : item)),
  })
  return plugin
}

export default effector
/** what `require` gives in a config written as CommonJS */
export { effector as 'module.exports' }
