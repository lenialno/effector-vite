import {
  addImports,
  addPluginTemplate,
  addTemplate,
  addTypeTemplate,
  addVitePlugin,
  defineNuxtModule,
  getLayerDirectories,
  importModule,
  resolveModule,
} from 'nuxt/kit'
import type { Nuxt, NuxtModule } from 'nuxt/schema'
import type { Plugin } from 'vite'
import { realpathSync } from 'fs'
import { join } from 'path'
import { fileURLToPath, pathToFileURL } from 'url'
import { CoreOptions, createTransform } from './core/core'
import { createPlugin, reported } from './core/plugin'
import type { EffectorPluginOptions } from './options'

/** Paths in the options start from the root of the project, in a layer too */
export type EffectorNuxtOptions = Omit<EffectorPluginOptions, 'autoImports'> & {
  /**
   * Import functions of effector and effector-vue/composition automatically:
   * `createStore`, `createEvent`, `createEffect`, `sample`, `combine`, `attach`,
   * `restore`, `merge`, `split`, `createApi`, `allSettled`, `scopeBind`,
   * `useUnit`, `useStoreMap`, `useVModel`, `useGate`, `createGate`.
   * A function of the project with the same name is taken instead. Files in
   * `shared` have no types for them.
   *
   * @default true
   */
  autoImports?: boolean
  /**
   * Create a scope for every request, provide it to components and pass its
   * values to the browser. The scope is available as
   * `useNuxtApp().$effectorScope`.
   *
   * @default the `ssr` option of Nuxt
   */
  scope?: boolean
}

/** a path in the code of a plugin, Windows has other slashes */
const toPath = (path: string) => JSON.stringify(path.replace(/\\/g, '/'))

const AUTO_IMPORTS: Record<string, string[]> = {
  effector: [
    'createStore',
    'createEvent',
    'createEffect',
    'sample',
    'combine',
    'attach',
    'restore',
    'merge',
    'split',
    'createApi',
    'allSettled',
    'scopeBind',
  ],
  'effector-vue/composition': [
    'useUnit',
    'useStoreMap',
    'useVModel',
    'useGate',
    'createGate',
  ],
}

/**
 * The plugins live in the build directory, so `effector` is resolved from the
 * project, and the scope belongs to the same copy of the library as the stores.
 * Other files are given by a path: a package manager with strict node_modules
 * does not show them to the project.
 */
const runtime = fileURLToPath(new URL('./nuxt/runtime.js', import.meta.url))

const SERVER_PLUGIN = `
import { fork, serialize } from 'effector'
import { EffectorScopePlugin } from 'effector-vue/composition'
import { defineNuxtPlugin } from '#app'
import { toClient } from ${toPath(runtime)}
import { stringify } from 'devalue'

export default defineNuxtPlugin({
  name: 'effector',
  // goes before the plugins of the project, they may need the scope
  enforce: 'pre',
  setup(nuxtApp) {
    const scope = fork()
    nuxtApp.vueApp.use(EffectorScopePlugin({ scope }))
    // the page is ready, and the payload is not written yet
    nuxtApp.hook('app:rendered', () => {
      // Nuxt answers 500 when it cannot write a value, an Error for example
      const canSend = value => {
        try {
          stringify(value, nuxtApp.ssrContext['~payloadReducers'])
          return true
        } catch {
          return false
        }
      }
      // a prerendered or cached page gives the browser only this part of the
      // payload when a link leads to it
      nuxtApp.payload.data.$effector = toClient(serialize(scope), canSend)
    })
    return { provide: { effectorScope: scope } }
  },
})
`

const CLIENT_PLUGIN = `
import { fork, launch } from 'effector'
import { EffectorScopePlugin } from 'effector-vue/composition'
import { defineNuxtPlugin } from '#app'
import { createClientScope } from ${toPath(runtime)}

const { getClientScope, notifyComponents } = createClientScope({ fork, launch })

export default defineNuxtPlugin({
  name: 'effector',
  enforce: 'pre',
  setup(nuxtApp) {
    const scope = getClientScope(nuxtApp.payload.data.$effector)
    nuxtApp.vueApp.use(EffectorScopePlugin({ scope }))
    // the next plugin puts the values of every navigation there
    const payloads = new WeakMap()
    nuxtApp._effectorPayloads = payloads
    // the values are merged after all hooks, any of them may cancel a navigation
    nuxtApp.hook('app:created', () => {
      let opening
      // middleware of the next page goes before \`beforeEach\` of this plugin
      nuxtApp.hook('page:loading:start', () => {
        opening = undefined
      })
      nuxtApp.$router.beforeEach(to => {
        opening = to.fullPath
      })
      nuxtApp.$router.beforeResolve(to => {
        const values = payloads.get(to)
        // another link may be clicked while the payload is on its way
        if (values && to.fullPath === opening) getClientScope(values)
      })
      // before that the page that is left would show the data of the next one
      nuxtApp.hook('page:loading:end', notifyComponents)
    })
    return { provide: { effectorScope: scope } }
  },
})
`

/**
 * Nuxt writes the payloads of all navigations to one place. A view transition or
 * a hook of the project may hold a cancelled navigation there while the next one
 * writes its values. So every navigation takes its own values at once.
 */
const PAYLOAD_PLUGIN = `
import { defineNuxtPlugin } from '#app'

export default defineNuxtPlugin({
  name: 'effector:payload',
  setup(nuxtApp) {
    nuxtApp.$router.beforeResolve(to => {
      const { data } = nuxtApp.static
      if (data.$effector) nuxtApp._effectorPayloads.set(to, data.$effector)
      // the next page may have no payload
      delete data.$effector
    })
  },
})
`

const SCOPE_TYPES = `
import type { Scope } from 'effector'

declare module '#app' {
  interface NuxtApp {
    $effectorScope: Scope
  }
}
declare module 'vue' {
  interface ComponentCustomProperties {
    $effectorScope: Scope
  }
}
export {}
`

/**
 * Vite is a dependency of the builder of Nuxt and not of the project, so it is
 * looked for the way Nuxt does it. A package manager with strict node_modules
 * does not show it to this file.
 */
function importVite(nuxt: string): Promise<typeof import('vite')> {
  const builder = resolveModule('@nuxt/vite-builder', {
    url: pathToFileURL(nuxt),
  })
  return importModule('vite', { url: pathToFileURL(builder) })
}

/**
 * Folders of the project and of its layers. pnpm makes a symlink of a layer
 * from npm, and bundlers work with real paths, so both are in the list.
 */
function readLayers(nuxt: Nuxt) {
  const roots: string[] = []
  const shared: string[] = []
  for (const layer of getLayerDirectories(nuxt)) {
    const real = `${realpathSync(layer.root).replace(/\\/g, '/')}/`
    for (const root of new Set([layer.root, real])) {
      roots.push(root)
      shared.push(layer.shared.replace(layer.root, () => root))
    }
  }
  return { roots, shared }
}

/**
 * A layer from npm or git lies in node_modules, and it is a part of the project
 * all the same. Its own node_modules are not.
 */
function excludeModules(roots: string[]) {
  const paths = roots
    .filter(root => root.includes('/node_modules/'))
    .map(root => root.replace(/[^\w/-]/g, '\\$&'))
  return paths.length > 0
    ? RegExp(
        `^(?!(?:${paths.join('|')})(?!(?:.*/)?node_modules/)).*/node_modules/`,
      )
    : /\/node_modules\//
}

const startsWithAny = (file: string, folders: string[]) =>
  folders.some(folder => file.startsWith(folder))

/**
 * Adds effector to a Nuxt application: sids, a scope for every request and
 * auto imports. Needs Nuxt 4.5 or newer.
 *
 * @example
 * export default defineNuxtConfig({
 *   modules: ['@lenialno/effector-vite/nuxt'],
 *   effector: { factories: ['./shared/utils/createCounter'] },
 * })
 */
const effectorModule: NuxtModule<EffectorNuxtOptions> =
  defineNuxtModule<EffectorNuxtOptions>({
    meta: {
      name: '@lenialno/effector-vite',
      configKey: 'effector',
      compatibility: {
        /** the first version with Vite 8 */
        nuxt: '>=4.5.0',
        builder: { webpack: false, rspack: false },
      },
    },
    defaults: nuxt => ({
      autoImports: true,
      /** an application without a server render has nothing to pass */
      scope: nuxt.options.ssr,
    }),
    async setup({ autoImports, scope, ...options }, nuxt) {
      const { rootDir, buildDir } = nuxt.options
      const nuxtPath = resolveModule('nuxt', {
        url: pathToFileURL(join(rootDir, 'package.json')),
      })
      const { createFilter, parseSync } = await importVite(nuxtPath)

      if (scope) {
        addPluginTemplate({
          filename: 'effector.server.mjs',
          getContents: () => SERVER_PLUGIN,
        })
        addPluginTemplate({
          filename: 'effector.client.mjs',
          getContents: () => CLIENT_PLUGIN,
        })
        const { dst } = addTemplate({
          filename: 'effector.payload.mjs',
          getContents: () => PAYLOAD_PLUGIN,
        })
        /**
         * Hooks of the router go in the order of plugins, and this one goes
         * right after the plugin of Nuxt that writes the payloads.
         */
        nuxt.hook('app:resolve', ({ plugins }) => {
          const index = plugins.findIndex(({ src }) =>
            /\/dist\/app\/plugins\/payload\.client\b/.test(src),
          )
          const place = index < 0 ? plugins.length : index + 1
          plugins.splice(place, 0, { src: dst, mode: 'client' })
        })
        addTypeTemplate({
          filename: 'types/effector.d.ts',
          getContents: () => SCOPE_TYPES,
        })
      }
      /**
       * Vite does not see the automatic imports when it looks for dependencies.
       * It would find this one late and reload the page.
       */
      const { optimizeDeps = {} } = nuxt.options.vite
      nuxt.options.vite.optimizeDeps = {
        ...optimizeDeps,
        include: [...(optimizeDeps.include || []), 'effector-vue/composition'],
      }
      if (autoImports) {
        for (const from in AUTO_IMPORTS) {
          /** `sample` or `merge` of the project and of its modules go first */
          addImports(
            AUTO_IMPORTS[from].map(name => ({ name, from, priority: -100 })),
          )
        }
      }

      /**
       * Nuxt adds imports after this plugin. The names come from Nuxt, which
       * covers factories of the project and of other modules as well.
       */
      let readImports: () => Promise<
        Map<string, { from: string; name: string }>
      >
      nuxt.hook('imports:context', context => {
        readImports = context.getImportMap
      })
      const findImport = async (name: string) => (await readImports()).get(name)
      const { roots, shared } = readLayers(nuxt)
      const pluginOptions: CoreOptions = {
        exclude: excludeModules(roots),
        ...options,
      }
      /** both transforms take the same root, since it is a part of a sid */
      addVitePlugin(
        createPlugin(
          { ...pluginOptions, autoImports: findImport },
          createFilter,
          rootDir,
        ),
      )

      /**
       * The server build of Vite leaves `shared` out and Nitro puts it into the
       * server bundle. Without this the stores there have a sid in the browser
       * and have none on the server, and only after `nuxt build`. The same goes
       * for the imports that Nuxt adds in `shared`.
       */
      nuxt.hook('nitro:config', config => {
        const { transform } = createTransform(
          {
            ...pluginOptions,
            /**
             * Other files get imports from Nitro, whose `createEvent` comes from
             * h3.
             */
            autoImports: (name, file) =>
              startsWithAny(file, shared) ? findImport(name) : undefined,
          },
          /** Vite and Nitro transform files of `shared` and warn about them once */
          reported,
        )(rootDir, createFilter)
        /** Nitro 2 puts these plugins before its own */
        const { rollupConfig = {} } = config
        const plugin: Plugin = {
          name: 'effector:nitro',
          transform(code, path) {
            /**
             * Rollup gives native paths on Windows, folders of Nuxt have `/`.
             */
            const id = path.replace(/\\/g, '/')
            /** the result of the Vite build */
            if (id.startsWith(buildDir)) return
            return transform(
              {
                resolve: (source, importer) => this.resolve(source, importer),
                warn: message => this.warn(message),
                parse(source, options) {
                  const { program, errors } = parseSync(id, source, options)
                  if (errors.length > 0) throw errors[0]
                  return program
                },
              },
              code,
              id,
              { isAddingImports: startsWithAny(id, shared) },
            )
          },
        }
        config.rollupConfig = {
          ...rollupConfig,
          plugins: [plugin, rollupConfig.plugins],
        }
      })
    },
  })

export default effectorModule
