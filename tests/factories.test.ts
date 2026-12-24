import { join } from 'node:path/posix'
import { stripVTControlCharacters } from 'node:util'
import { rolldown } from 'rolldown'
import { build, createBuilder, createLogger, createServer } from 'vite'
import { expect, test } from 'vitest'
import effector from '../src/index'
import effectorRolldown from '../src/rolldown'
import { createLinks, createProject } from './run'

const factory = `import { createStore } from 'effector'
export const createCounter = () => createStore(0)
`
const files = {
  'package.json': '{"name": "app", "type": "module"}',
  'main.ts': `import { createCounter } from '@/shared/createCounter'
import { counters } from 'linked'
export const all = [createCounter(), createCounter(), ...counters]
export const start = () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
`,
  'worker.ts': `import { createEvent } from 'effector'\ncreateEvent()`,
  'src/shared/createCounter.ts': factory,
  /** pnpm does not show this package to the project, only to the linked one */
  'packages/linked/package.json':
    '{"name": "linked", "type": "module", "main": "index.ts"}',
  'packages/linked/index.ts': `import { createCounter } from '@acme/kit'
export const counters = [createCounter(), createCounter()]
`,
  'packages/linked/node_modules/@acme/kit/package.json':
    '{"name": "@acme/kit", "type": "module", "main": "index.js"}',
  'packages/linked/node_modules/@acme/kit/index.js': factory,
  'node_modules/effector/package.json':
    '{"name": "effector", "type": "module", "main": "index.js"}',
  'node_modules/effector/index.js':
    'export const createStore = String, createEvent = String, withFactory = String',
}

/** a name and a target, as pnpm links packages of a workspace */
const links = { 'node_modules/linked': 'packages/linked' }

function createConfig(
  factories: string[],
  project: Record<string, string> = files,
  projectLinks: Record<string, string> = links,
) {
  const root = createProject(project)
  createLinks(root, projectLinks)
  const warnings: string[] = []
  const customLogger = {
    ...createLogger('silent'),
    info() {},
    warn: (message: string) => {
      const text = stripVTControlCharacters(message).replace(root, '<root>')
      warnings.push(/factory .*/.exec(text)?.[0] || text)
    },
  }
  const config = {
    root,
    configFile: false as const,
    customLogger,
    plugins: [effector({ factories })],
    resolve: { alias: { '@': join(root, 'src') } },
  }
  return { config, warnings }
}

const wrong = [
  './src/shared/createCuonter',
  'src/shared/createCuonter',
  '@/shared/createCuonter',
  '@acme/kti',
  'src/shared/*',
]
const right = [
  './src/shared/createCounter',
  'src/shared/createCounter',
  '@/shared/createCounter',
  '@acme/kit',
  /** it is in the list of the plugin, a project may repeat it */
  'patronum',
]

test('a build tells about factories that lead nowhere', async () => {
  const { config, warnings } = createConfig([...wrong, ...right])
  for (const ssr of [false, true]) {
    await build({
      ...config,
      build: { ssr, rolldownOptions: { input: join(config.root, 'main.ts') } },
    })
  }
  const [path, bare, alias, name, glob] = wrong.map(
    entry => `factory "${entry}" is not found from <root>`,
  )
  const reason =
    ', and this build calls nothing from it. If another build does, ignore this message'

  expect(warnings.sort()).toEqual(
    [path, bare + reason, alias, name + reason, glob + reason].sort(),
  )
})

test('a library built by Rolldown', async () => {
  const cwd = createProject({ 'main.ts': files['main.ts'] })
  const warnings: string[] = []
  const bundle = await rolldown({
    cwd,
    input: join(cwd, 'main.ts'),
    external: ['effector', 'linked', '@/shared/createCounter'],
    plugins: [effectorRolldown({ factories: ['@acme/kti', 'linked'] })],
    onLog: (_, { message }) => warnings.push(message),
  })
  await bundle.generate()
  await bundle.close()

  expect(warnings).toEqual([
    expect.stringContaining('"@acme/kti" is not found'),
  ])
})

/** a name may be in a module that no page has loaded yet */
test('the dev server tells about a missing file once', async () => {
  const { config, warnings } = createConfig([...wrong, ...right])
  const server = await createServer({
    ...config,
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, ws: false },
  })
  const messages = [
    'factory "./src/shared/createCuonter" is not found from <root>',
    'factory "@/shared/createCuonter" is not found from <root>',
  ]
  await server.environments.client.transformRequest('/main.ts')
  await server.environments.ssr.transformRequest('/main.ts')
  expect(warnings.splice(0).sort()).toEqual(messages)

  /** it happens after a change of the config, which may fix not all of them */
  await server.restart()
  await server.environments.client.transformRequest('/main.ts')
  await server.close()
  expect(warnings.sort()).toEqual(messages)
})

/** only the code of the server imports `first`, and `first` imports `second` */
const workspace = {
  'package.json':
    '{"name": "app", "type": "module", "dependencies": {"first": "*"}}',
  'client.ts': `import { createStore } from 'effector'
export const $count = createStore(0)
export const start = () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
`,
  'worker.ts': files['worker.ts'],
  'server.ts': `export { counters } from 'first'`,
  'packages/first/package.json':
    '{"name": "first", "type": "module", "main": "index.ts", "dependencies": {"second": "*", "@acme/kit": "1"}}',
  'packages/first/index.ts': `import { createCounter } from '@acme/kit'
import { createCounter as createForm } from '@acme/kit/forms'
import { createCounter as createList } from '@acme/kit/features/list.js'
import { createCounter as createTable } from '@acme/kit/table.js'
import { createDeep } from 'second'
export const counters = [createCounter(), createForm(), createList(), createTable(), createDeep()]
`,
  'packages/first/node_modules/@acme/kit/package.json': JSON.stringify({
    name: '@acme/kit',
    type: 'module',
    exports: {
      '.': './index.js',
      /** a client cannot import it */
      './forms': { node: './index.js' },
      './features/*.js': './index.js',
      './table.js': './index.js',
    },
  }),
  'packages/first/node_modules/@acme/kit/index.js': factory,
  /** it depends on `first`, so the search must not go in circles */
  'packages/second/package.json':
    '{"name": "second", "type": "module", "main": "index.ts", "devDependencies": {"first": "*"}, "peerDependencies": {"@acme/deep": "1"}}',
  'packages/second/index.ts': `import { createCounter } from '@acme/deep'
import { createCounter as createLate } from '@acme/deep/lib/late.js'
export const createDeep = () => [createCounter(), createLate()]
`,
  'packages/second/node_modules/@acme/deep/package.json':
    '{"name": "@acme/deep", "type": "module", "main": "index.js"}',
  'packages/second/node_modules/@acme/deep/index.js': factory,
  'packages/second/node_modules/@acme/deep/lib/late.js': factory,
  'node_modules/effector/package.json':
    files['node_modules/effector/package.json'],
  'node_modules/effector/index.js': files['node_modules/effector/index.js'],
}
const workspaceLinks = {
  'node_modules/first': 'packages/first',
  'packages/first/node_modules/second': 'packages/second',
  'packages/second/node_modules/first': 'packages/first',
}

const installed = [
  'first',
  '@acme/kit',
  '@acme/kit/forms',
  '@acme/kit/features/list',
  '@acme/kit/table',
  '@acme/deep',
  '@acme/deep/lib/late',
]
const absent = [
  './createCuonter',
  '@acme/kti',
  '@acme/kit/froms',
  '@acme/deep/lib/last',
]

/** Vite reads the file for every environment, so each has its own plugin */
const configFile = `export default { plugins: globalThis.createPlugins() }`

test.each(['client', 'server', 'app'])(
  'packages that only linked packages have, a build of the %s',
  async task => {
    const { config, warnings } = createConfig(
      [],
      { ...workspace, 'vite.config.js': configFile },
      workspaceLinks,
    )
    const { root, customLogger } = config
    ;(globalThis as any).createPlugins = () => [
      effector({ factories: [...installed, ...absent] }),
    ]
    const [client, server] = ['client', 'server'].map(name => ({
      ssr: name === 'server',
      outDir: `dist/${name}`,
      rolldownOptions: { input: join(root, `${name}.ts`) },
    }))
    if (task === 'app') {
      const builder = await createBuilder({
        root,
        customLogger,
        builder: {},
        environments: { client: { build: client }, ssr: { build: server } },
      })
      await builder.buildApp()
    } else {
      const options = task === 'client' ? client : server
      await build({ root, customLogger, build: options })
    }

    expect(warnings).toEqual(
      absent.map(entry =>
        expect.stringContaining(`factory "${entry}" is not found`),
      ),
    )
  },
)

/** a plugin may give code for a path that has no file on the disk */
const generated = {
  name: 'generated',
  resolveId(source: string) {
    if (source === '#generated') return '/virtual/generated.ts'
    if (/\/src\/generated$/.test(source)) return '/src/generated.ts?made'
  },
  load: (id: string) => (/\/generated\.ts/.test(id) ? factory : null),
}

test.each(['build', 'dev'])('a module of another plugin, %s', async task => {
  const { config, warnings } = createConfig(
    ['./src/generated', '@/generated', '#generated'],
    {
      ...files,
      'main.ts': `import { createCounter } from './src/generated'
import { createCounter as createSecond } from '@/generated'
import { createCounter as createThird } from '#generated'
export const counters = [createCounter(), createSecond(), createThird()]
`,
    },
  )
  const options = { ...config, plugins: [generated, ...config.plugins] }
  let code = ''
  if (task === 'build') {
    const output: any = await build({
      ...options,
      build: {
        write: false,
        minify: false,
        ssr: true,
        rolldownOptions: { input: join(config.root, 'main.ts') },
      },
    })
    code = output.output[0].code
  } else {
    const server = await createServer({
      ...options,
      appType: 'custom',
      optimizeDeps: { noDiscovery: true, include: [] },
      server: { middlewareMode: true, ws: false },
    })
    code = (await server.environments.client.transformRequest('/main.ts'))!.code
    await server.close()
  }

  expect(code.match(/fn: \(\) =>/g)).toHaveLength(3)
  expect(warnings).toEqual([])
})

/** it looks like an alias that leads nowhere, so a message is printed too */
test('a module of another plugin without an extension', async () => {
  const { config, warnings } = createConfig(['@/made'], {
    ...files,
    'main.ts': `import { createCounter } from '@/made'
export const counters = [createCounter(), createCounter()]
`,
  })
  const made = {
    name: 'made',
    resolveId: (source: string) =>
      /\/src\/made$/.test(source) ? '/virtual/made' : null,
    load: (id: string) => (id === '/virtual/made' ? factory : null),
  }
  const output: any = await build({
    ...config,
    plugins: [made, ...config.plugins],
    build: {
      write: false,
      minify: false,
      ssr: true,
      rolldownOptions: { input: join(config.root, 'main.ts') },
    },
  })

  expect(output.output[0].code.match(/fn: \(\) =>/g)).toHaveLength(2)
  expect(warnings).toEqual(['factory "@/made" is not found from <root>'])
})

/** the worker does not import what the page does */
test('a worker with plugins of its own', async () => {
  const { config, warnings } = createConfig([], {
    ...files,
    'tsconfig.json':
      '{"compilerOptions": {"paths": {"~/*": ["./src/shared/*"]}}, "include": ["src"]}',
    'src/main.ts': `import { createCounter } from '~/createCounter'
export const counter = createCounter()
export const start = () => new Worker(new URL('../worker.ts', import.meta.url), { type: 'module' })
`,
  })
  const createPlugins = () => [
    effector({ factories: ['~/createCounter', '~/createCuonter'] }),
  ]
  await build({
    ...config,
    resolve: { tsconfigPaths: true },
    plugins: createPlugins(),
    worker: { plugins: createPlugins },
    build: { rolldownOptions: { input: join(config.root, 'src/main.ts') } },
  })

  expect(warnings).toEqual([
    expect.stringContaining('"~/createCuonter" is not found'),
  ])
})

/** a package of a monorepo often gives all its files by one key */
test('a linked package has no such path', async () => {
  const wrongPaths = ['@acme/shared', '@acme/shared/createCuonter']
  const { config, warnings } = createConfig(
    [...wrongPaths, '@acme/shared/createCounter'],
    {
      ...files,
      'package.json':
        '{"name": "app", "type": "module", "dependencies": {"@acme/shared": "*"}}',
      'main.ts': `export { createCounter } from '@acme/shared/createCounter'`,
      'packages/shared/package.json':
        '{"name": "@acme/shared", "type": "module", "exports": {"./*": "./src/*.ts"}}',
      'packages/shared/src/createCounter.ts': factory,
    },
    { 'node_modules/@acme/shared': 'packages/shared' },
  )
  await build({
    ...config,
    build: { rolldownOptions: { input: join(config.root, 'main.ts') } },
  })

  expect(warnings).toEqual(
    wrongPaths.map(entry =>
      expect.stringContaining(`factory "${entry}" is not found`),
    ),
  )
})

test('an alias that adds an extension', async () => {
  const { config, warnings } = createConfig(
    ['~/createCuonter', '~/createCounter', '@/generated.ts'],
    {
      ...files,
      'main.ts': `import { createCounter } from '~/createCounter'
import { createCounter as createSecond } from '@/generated.ts'
export const counters = [createCounter(), createSecond()]
`,
    },
  )
  const { alias } = config.resolve
  await build({
    ...config,
    plugins: [
      {
        ...generated,
        resolveId: (source: string) =>
          /\/generated\.ts$/.test(source) ? '/src/generated.ts' : null,
      },
      ...config.plugins,
    ],
    resolve: {
      alias: [
        ...Object.entries(alias).map(([find, replacement]) => ({
          find,
          replacement: String(replacement),
        })),
        {
          find: /^~\/(.*)$/,
          replacement: join(config.root, 'src/shared/$1.ts'),
        },
      ],
    },
    build: { rolldownOptions: { input: join(config.root, 'main.ts') } },
  })

  expect(warnings).toEqual([
    expect.stringContaining('factory "~/createCuonter" is not found'),
  ])
})
