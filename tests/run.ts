import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
/** Vite gives paths with `/` on Windows too */
import { dirname, join } from 'node:path/posix'
import { pathToFileURL } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { rolldown } from 'rolldown'
import {
  build,
  createRunnableDevEnvironment,
  createServer,
  normalizePath,
  parseSync,
} from 'vite'
import { afterAll } from 'vitest'
import effector from '../src/index'
import effectorNuxt from '../src/nuxt'
import { calls } from './nuxtKit'
import effectorRolldown from '../src/rolldown'
import type { EffectorPluginOptions } from '../src/options'
import type { EffectorRolldownOptions } from '../src/rolldown'

export type Project = {
  /** path from the root of the project and content */
  files: Record<string, string>
  options?: EffectorPluginOptions
}

export type TransformCase = Project & {
  /** module to look at, the first file when there is none */
  id?: string
  /** alias of Vite, a value is a path from the root */
  alias?: Record<string, string>
  /** `server.hmr` of Vite */
  isHot?: boolean
  /** names of other plugins in the config */
  plugins?: string[]
  /** a package of a monorepo with pnpm may have no effector */
  isEffectorInstalled?: boolean
}

export type LibraryCase = Project & {
  /** folders to build at the same time with one plugin, each has a `main.ts` */
  packages?: string[]
}

export type NuxtCase = Project & {
  /** folders of layers, paths from the root */
  layers?: string[]
  /** symlinks as pnpm makes them, a name and a target */
  links?: Record<string, string>
}

export type Transformed = {
  code: string
  map: any
  warnings: string[]
}

const folders: string[] = []

export function createProject(files: Record<string, string>) {
  /** `native` gives the full name instead of `RUNNER~1` */
  const root = normalizePath(
    realpathSync.native(mkdtempSync(join(tmpdir(), 'effector-vite-'))),
  )
  folders.push(root)
  for (const file in files) {
    /** `App.vue?raw` is a module, and Windows allows no file with this name */
    if (file.includes('?')) continue
    mkdirSync(dirname(join(root, file)), { recursive: true })
    writeFileSync(join(root, file), files[file])
  }
  return root
}

/**
 * Links folders as pnpm does. Without the type Windows makes a symlink, which
 * needs a right that a user does not have.
 */
export function createLinks(root: string, links: Record<string, string>) {
  for (const name in links) {
    mkdirSync(dirname(join(root, name)), { recursive: true })
    symlinkSync(join(root, links[name]), join(root, name), 'junction')
  }
}

/** a project lies in a temporary folder, which has no node_modules */
const modules = normalizePath(resolve(import.meta.dirname, '../node_modules'))
const libraries = [
  { find: /^effector$/, replacement: join(modules, 'effector/effector.mjs') },
  {
    find: /^effector-vue\/composition$/,
    replacement: join(modules, 'effector-vue/composition.mjs'),
  },
  {
    find: /^vue$/,
    replacement: join(modules, 'vue/dist/vue.runtime.esm-bundler.js'),
  },
  {
    find: /^vue\/server-renderer$/,
    replacement: join(
      modules,
      '@vue/server-renderer/dist/server-renderer.esm-bundler.js',
    ),
  },
  {
    find: /^@vue\/([\w-]+)$/,
    replacement: join(modules, '@vue/$1/dist/$1.esm-bundler.js'),
  },
]

const readAlias = (root: string, alias: Record<string, string>) =>
  Object.keys(alias).map(find => ({
    find,
    replacement: join(root, alias[find]),
  }))

const createConfig = (root: string, plugins: any[]) => ({
  root,
  plugins,
  configFile: false as const,
  logLevel: 'silent' as const,
  resolve: { alias: libraries },
  define: {
    __VUE_PROD_DEVTOOLS__: 'false',
    __VUE_OPTIONS_API__: 'true',
    __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'true',
  },
})

/** the result of the plugin alone, before Vue and Vite take the module */
async function transform({
  files,
  options,
  id = Object.keys(files)[0],
  alias = {},
  isHot = false,
  plugins = [],
  isEffectorInstalled = true,
}: TransformCase): Promise<Transformed> {
  const root = createProject(files)
  const warnings: string[] = []
  let result: any
  const read = {
    name: 'result',
    transform(code: string, module: string) {
      if (module === join(root, id)) {
        result = { code, map: (this as any).getCombinedSourcemap() }
      }
    },
  }
  const config = createConfig(root, [
    vue(),
    effector(options),
    ...plugins.map(name => ({ name })),
    /** a page of Astro is transformed after its compiler */
    id.includes('.astro') ? read : { ...read, enforce: 'pre' },
  ])
  const server = await createServer({
    ...config,
    resolve: {
      alias: [
        ...(isEffectorInstalled ? libraries : []),
        ...readAlias(root, alias),
      ],
    },
    customLogger: {
      info() {},
      warn: message => warnings.push(message.replace(root, '<root>')),
      warnOnce() {},
      error() {},
      clearScreen() {},
      hasErrorLogged: () => false,
      hasWarned: false,
    },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, ws: false, hmr: isHot ? {} : false },
  })
  /** libraries are not installed, and Vite fails after the plugin */
  const error = await server.environments.client.pluginContainer
    .transform(files[id], join(root, id))
    .catch(error => error)
  await server.close()
  if (!result) throw error
  return { ...result, warnings }
}

/** builds `client.ts` and `server.ts`, and starts the server in dev as well */
async function ssr({ files, options }: Project) {
  const root = createProject({ 'package.json': '{"type": "module"}', ...files })
  const config = createConfig(root, [vue(), effector(options)])
  const output = (folder: string, input: string) => ({
    outDir: folder,
    minify: false,
    rolldownOptions: {
      input: join(root, input),
      preserveEntrySignatures: 'strict' as const,
      output: { entryFileNames: 'index.js' },
    },
  })
  await Promise.all([
    build({ ...config, build: output('dist/client', 'client.ts') }),
    build({
      ...config,
      ssr: { noExternal: true },
      build: { ...output('dist/server', 'server.ts'), ssr: true },
    }),
  ])
  const load = (folder: string) =>
    import(pathToFileURL(join(root, folder, 'index.js')).href)
  const client = await load('dist/client')
  const server = await load('dist/server')
  const { html, values } = await server.render()
  const devServer = await createServer({
    ...config,
    appType: 'custom',
    ssr: { noExternal: true },
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, ws: false },
  })
  const { sids } = await devServer.ssrLoadModule('/server.ts')
  await devServer.close()
  return {
    html,
    values,
    hydrated: client.hydrate(values),
    sids: { client: client.sids, server: server.sids, dev: sids },
  }
}

/**
 * Loads `main.ts`, changes a file and tells what `main.ts` has logged. The
 * page is an environment for a browser whose modules run in this process.
 */
async function hmr({
  files,
  options,
  edit,
  consumer = 'client',
  alias = {},
}: Project & {
  edit: Record<string, string>
  consumer?: 'client' | 'server'
  /** a value is a path from the root */
  alias?: Record<string, string>
}) {
  const root = createProject(files)
  const log: string[] = ((globalThis as any).log = [])
  /**
   * Vite takes `import.meta.hot` of a browser from its client, which needs a
   * real page. Here it is made by the runner, as for a server environment.
   */
  const client = {
    name: 'client',
    load: (id: string) =>
      id.endsWith('/vite/dist/client/client.mjs')
        ? `const Hot = import.meta['hot'].constructor
export const createHotContext = url => new Hot(globalThis.hmrClient, url)`
        : null,
  }
  const server = await createServer({
    ...createConfig(root, [client, effector(options)]),
    resolve: { alias: [...libraries, ...readAlias(root, alias)] },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, include: [] },
    /**
     * A real watcher may take the files of a new project for changed ones and
     * reload all of them.
     */
    server: { middlewareMode: true, ws: false, watch: null },
    environments: {
      page: {
        consumer,
        resolve: { noExternal: true },
        optimizeDeps: { noDiscovery: true, include: [] },
        dev: {
          moduleRunnerTransform: true,
          createEnvironment: (name, config) =>
            createRunnableDevEnvironment(name, config),
        },
      },
    },
  })
  const { runner } = server.environments.page as any
  ;(globalThis as any).hmrClient = runner.hmrClient
  await runner.import('/main.ts')
  const isUpdated = new Promise<void>(done => {
    ;(globalThis as any).updated = done
  })
  for (const file in edit) {
    writeFileSync(join(root, file), edit[file])
    server.watcher.emit('change', join(root, file))
  }
  await isUpdated
  await server.close()
  return log
}

/** builds `main.ts` as a library, returns the code of each package */
async function library(
  { files, options, packages = ['.'] }: LibraryCase,
  task: 'vite' | 'rolldown',
) {
  const project = createProject(files)
  const roots = packages.map(folder => join(project, folder))
  const external = [/^effector/, /^vue/, 'patronum']
  if (task === 'vite') {
    const plugin = effector(options)
    return Promise.all(
      roots.map(async root => {
        const { output }: any = await build({
          root,
          configFile: false,
          logLevel: 'silent',
          plugins: [vue(), plugin],
          resolve: { tsconfigPaths: true },
          build: {
            write: false,
            minify: false,
            rolldownOptions: {
              input: join(root, 'main.ts'),
              external,
              preserveEntrySignatures: 'strict',
            },
          },
        })
        return output[0].code
      }),
    )
  }
  /** takes the script out, which is enough to see its sids */
  const component = {
    name: 'component',
    transform: {
      filter: { id: /\.vue$/ },
      handler: (code: string) => ({
        code: /<script.*?>([^]*?)<\/script>/.exec(code)![1],
        moduleType: 'ts' as const,
      }),
    },
  }
  const plugin = effectorRolldown(options as EffectorRolldownOptions)
  return Promise.all(
    roots.map(async root => {
      const bundle = await rolldown({
        cwd: root,
        input: join(root, 'main.ts'),
        external,
        tsconfig: true,
        plugins: [component, plugin],
      })
      const { output } = await bundle.generate()
      await bundle.close()
      return output[0].code
    }),
  )
}

/** what Vite and Nitro do with the files of a project */
async function nuxt({ files, options, layers = [], links = {} }: NuxtCase) {
  for (const name in calls) delete calls[name]
  const root = createProject(files)
  createLinks(root, links)
  const hooks: Record<string, any> = {}
  const app: any = {
    hook: (name: string, handler: any) => (hooks[name] = handler),
    options: {
      ssr: true,
      vite: {},
      rootDir: root,
      srcDir: join(root, 'app'),
      layers: layers.map(layer => join(root, layer)),
      buildDir: join(root, '.nuxt'),
    },
  }
  const { setup, defaults } = effectorNuxt as any
  await setup({ ...defaults(app), ...options }, app)
  hooks['imports:context']({
    getImportMap: async () =>
      new Map(
        [
          { from: 'effector', name: 'createStore' },
          { from: 'effector', name: 'createEvent' },
          { from: 'effector-vue/composition', name: 'createGate' },
          { from: 'effector-vue/composition', name: 'useUnit' },
          { from: '#app/nuxt', name: 'useRuntimeConfig' },
        ].map(item => [item.name, item]),
      ),
  })
  const nitro: any = {}
  hooks['nitro:config'](nitro)
  const plugins = ['revive-payload', 'payload', 'view-transitions'].map(
    name => ({ src: `/nuxt/dist/app/plugins/${name}.client.js` }),
  )
  hooks['app:resolve']?.({ plugins })
  const context: any = {
    warn() {},
    /** an import of `#shared/a` is external and has no extension in Nuxt */
    async resolve(source: string, importer: string) {
      if (source.startsWith('#shared/')) {
        return { id: `${root}//${source.slice(1)}`, external: true }
      }
      const id = join(dirname(normalizePath(importer)), `${source}.ts`)
      return id.slice(root.length + 1) in files ? { id } : null
    },
    environment: {
      mode: 'build',
      config: { root: app.options.srcDir, server: {} },
    },
    parse(code: string, options: any) {
      const { program, errors } = parseSync('x', code, options)
      if (errors.length > 0) throw errors[0]
      return program
    },
  }
  const [[vitePlugin]] = calls.addVitePlugin
  const [nitroPlugin] = nitro.rollupConfig.plugins
  const result: Record<string, any> = {}
  for (const file in files) {
    /** bundlers work with real paths */
    const parameters = [files[file], join(root, file)]
    result[file] = {
      vite: (await vitePlugin.transform.handler.apply(context, parameters))
        ?.code,
      nitro: (await nitroPlugin.transform.apply(context, parameters))?.code,
    }
    /** Rollup gives such paths on Windows */
    parameters[1] = parameters[1].replace(/\//g, '\\')
    result[file].windows = (
      await nitroPlugin.transform.apply(context, parameters)
    )?.code
  }
  return {
    result,
    /** Vite plugins hold functions only */
    calls: Object.fromEntries(
      Object.entries(calls).filter(([name]) => name !== 'addVitePlugin'),
    ),
    vite: app.options.vite,
    plugins,
  }
}

const tasks = {
  async transform(cases: Record<string, TransformCase>) {
    const names = Object.keys(cases)
    const results = await Promise.all(names.map(name => transform(cases[name])))
    return Object.fromEntries(
      names.map((name, index) => [name, results[index]]),
    )
  },
  ssr,
  hmr,
  nuxt,
  rolldown: (input: LibraryCase) => library(input, 'rolldown'),
  vite: (input: LibraryCase) => library(input, 'vite'),
}

export const run = <Result>(
  task: keyof typeof tasks,
  input: any,
): Promise<Result> => tasks[task](input) as Promise<any>

afterAll(() => {
  /** an antivirus on Windows may still hold a file */
  const options = { recursive: true, force: true, maxRetries: 10 }
  for (const folder of folders) rmSync(folder, options)
})
