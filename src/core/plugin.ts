import { createRequire } from 'module'
import { resolve } from 'path'
import type { Environment, Plugin, createFilter } from 'vite'
import type { EffectorPluginOptions } from '../options'
import { CoreOptions, createTransform } from './core'
import { isInstalled } from './linked'

/** plugins whose refresh does not look at what a component file exports */
const isSimpleRefresh = ({ name }: Plugin) => name === 'solid'

/**
 * Warnings that are printed already. `vite build --app` reads the config again
 * for every environment, so each of them gets a plugin of its own.
 */
export const reported = new Set<string>()

/**
 * In a monorepo only a package with models may have it. Yarn PnP has no
 * node_modules. In other projects Node does not suit: scripts of pnpm set
 * `NODE_PATH` to a folder with all packages, and Vite does not look there.
 */
function hasEffector(root: string) {
  if (!process.versions.pnp) return isInstalled(resolve(root), 'effector')
  try {
    createRequire(resolve(root, 'package.json')).resolve('effector')
    return true
  } catch {
    return false
  }
}

export function createPlugin(
  { hmr = true, ...options }: CoreOptions & Pick<EffectorPluginOptions, 'hmr'>,
  filter: typeof createFilter,
  /** by default the `root` of Vite */
  projectRoot?: string,
  /** plugins of a worker take the one of the project */
  sharedBuild?: ReturnType<typeof createTransform>,
): Plugin[] {
  const createBuild = sharedBuild || createTransform(options, reported)
  /** in dev the client and the server are transformed at the same time */
  const builds = new WeakMap<Environment, ReturnType<typeof createBuild>>()

  /** the build of the environment of this hook */
  function getBuild({ environment }: { environment: Environment }) {
    let build = builds.get(environment)
    if (!build) {
      const { root } = environment.config
      build = createBuild(projectRoot || root, filter)
      builds.set(environment, build)
    }
    return build
  }

  return [
    {
      name: 'effector',
      enforce: 'pre',
      config({ root = '.', worker, optimizeDeps, environments }) {
        const isInRoot = hasEffector(root)
        const isExcluded = [
          optimizeDeps,
          environments?.client?.optimizeDeps,
        ].some(options => options?.exclude?.includes('effector'))
        return {
          /**
           * An import added here is not seen by the scan of dependencies, and
           * Vite would find `effector` late and reload the page. With `exclude`
           * of the user it would be there twice, bundled and not.
           */
          optimizeDeps: {
            include: isInRoot && !isExcluded ? ['effector'] : [],
          },
          /**
           * A linked package may have effector of its own. Two copies give
           * stores the same numbers, and a scope mixes up their values. Without
           * effector in the root this makes the second copy itself: the dev
           * server does not find it from there and runs the file itself, while
           * libraries import it from node_modules.
           */
          resolve: isInRoot ? { dedupe: ['effector'] } : {},
          /**
           * A build takes only these plugins for workers, and the dev server
           * takes all of them.
           */
          worker: worker?.plugins
            ? {}
            : {
                plugins: () =>
                  createPlugin(
                    { hmr, ...options },
                    filter,
                    projectRoot,
                    createBuild,
                  ),
              },
        }
      },
      configureServer() {
        /** after a restart the dev server tells again what is still wrong */
        reported.clear()
      },
      buildStart() {
        /**
         * `this.parse` of Vite 7 does not read TypeScript. Without this check
         * stores in .ts files would get no sids, and the build would not tell
         * about it.
         */
        if (!this.meta.rolldownVersion) {
          this.error('@lenialno/effector-vite needs Vite 8 or newer')
        }
        /** tsdown with `fromVite` takes plugins from the config of Vite */
        if (!this.environment) {
          this.error('use @lenialno/effector-vite/rolldown outside of Vite')
        }
        /** a unit would get two sids, and the options may be different */
        const { plugins } = this.environment
        if (plugins.filter(({ name }) => name === 'effector').length > 1) {
          this.error('@lenialno/effector-vite is in the config twice')
        }
      },
      buildEnd(error) {
        const { mode, config } = this.environment
        /**
         * A worker is built apart from the project, and the dev server does not
         * know all modules.
         */
        if (error || mode !== 'build' || config.isWorker) return
        getBuild(this).finish(this)
      },
      transform: {
        /**
         * The sid holds a line and a column, and they have to be taken from the
         * source file: compilers of components make different code for the
         * client and for the server, so after them the same store would get two
         * sids and lose its state on hydration. `enforce` is not enough, since
         * the plugins of Solid and of Svelte have it too.
         */
        order: 'pre',
        filter: {
          /** SolidStart has virtual modules with the name of a file in a query */
          id: /^[^?]*\.(?:[cm]?[jt]sx?|vue|svelte)(?:$|[?#])|\.astro\?.*type=script/,
        },
        handler(code, id) {
          const { environment } = this
          const { server, consumer, cacheDir } = environment.config
          /**
           * A dependency bundled by Vite. The folder may be set to any place,
           * not only to node_modules.
           */
          if (id.startsWith(`${cacheDir}/`)) return
          /**
           * On the server the old version of a module may still answer a
           * request, and a region cleared under it breaks that request.
           */
          const isHot =
            hmr &&
            consumer === 'client' &&
            environment.mode === 'dev' &&
            server.hmr !== false
          const isAnyExportAccepted =
            isHot && environment.plugins.some(isSimpleRefresh)
          return getBuild(this).transform(this, code, id, {
            isHot,
            isAnyExportAccepted,
          })
        },
      },
    },
    {
      /**
       * The code between `---` runs only on the server, so its sids have nothing
       * to match and may come from compiled code. The source does not suit: it
       * may have `return` outside of a function, which is a syntax error.
       */
      name: 'effector:astro',
      transform: {
        filter: {
          id: {
            /** `Card.astro?container` is a component for the Container API */
            include: /\.astro(?:$|\?)/,
            /** a script and a style of the page, and the file as a string */
            exclude: /[?&](?:astro|url|raw|direct)(?:[&=]|$)/,
          },
        },
        handler(code, id) {
          return getBuild(this).transform(this, code, id)
        },
      },
    },
  ]
}
