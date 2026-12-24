import { isAbsolute, relative } from 'path'
import type { createFilter } from 'vite'
import type { TransformOptions } from '../options'
import { readers } from './blocks'
import type { Block } from './blocks'
import { DOMAIN_STORE, createLostStoreFinder } from './domains'
import {
  Context,
  DEFAULT_FACTORIES,
  createFactories,
  resolveFile,
  stripQuery,
} from './factories'
import {
  UNIT_METHODS,
  createRegionCode,
  hasSharedExports,
  markHotCalls,
} from './hmr'
import { insertText } from './insert'
import { createPackageFinder } from './packages'
import {
  AstNode,
  ImportBinding,
  Scope,
  createScope,
  findBinding,
} from './scope'
import {
  Call,
  collectCalls,
  createEditor,
  createLocator,
  findAutoImport as findEffectorImport,
  isEffectorModule,
  methodNames,
  readCallee,
  transformCalls,
} from './transform'

type AutoImport = { from: string; name: string } | undefined

export type CoreOptions = Omit<TransformOptions, 'autoImports'> & {
  /** a function is for the module of Nuxt only */
  autoImports?:
    | TransformOptions['autoImports']
    | ((name: string, file: string) => AutoImport | Promise<AutoImport>)
}

type Language = 'jsx' | 'ts' | 'tsx'

/** plain js is parsed as jsx, any other language is left alone */
const LANGUAGES: Record<string, Language> = {
  js: 'jsx',
  mjs: 'jsx',
  cjs: 'jsx',
  jsx: 'jsx',
  ts: 'ts',
  mts: 'ts',
  cts: 'ts',
  tsx: 'tsx',
  /** the way to write it for svelte-preprocess */
  typescript: 'ts',
  javascript: 'jsx',
  /** compiled, see `astro` in plugin.ts */
  astro: 'ts',
}

/** a name that the file does not use yet */
function createUniqueName(code: string, name: string) {
  let result = name
  for (let index = 1; code.includes(result); index++) result = name + index
  return result
}

const getExtension = (file: string) => file.slice(file.lastIndexOf('.') + 1)

/** the first statement after directives, `#!` and comments */
function findImportPlace(ast: AstNode, start = 0): number {
  const node = ast.body.find((node: AstNode) => !node.directive)
  if (!node) return start
  /** `@decorator export class` starts at `export` */
  const [decorator = node] = node.declaration?.decorators || []
  return Math.min(node.start, decorator.start)
}

/** finds the source of the names that a tool imports after this plugin */
async function readAutoImports(
  calls: Call[],
  file: string,
  autoImports: CoreOptions['autoImports'],
) {
  const found = new Map<string, ImportBinding>()
  if (!autoImports) return found
  const names = new Set<string>()
  for (const call of calls) {
    readCallee(call, name => {
      names.add(name)
      return undefined
    })
  }
  await Promise.all(
    [...names].map(async name => {
      if (typeof autoImports !== 'function') {
        if (autoImports !== true && !autoImports.includes(name)) return
        const binding = findEffectorImport(name)
        if (binding) found.set(name, binding)
        return
      }
      const item = await autoImports(name, file)
      if (item) {
        found.set(name, {
          kind: 'import',
          source: item.from,
          imported: item.name,
        })
      }
    }),
  )
  return found
}

const createPattern = (words: string[]) =>
  RegExp(words.map(word => word.replace(/[^\w@/-]/g, '\\$&')).join('|'))

const COMPAT = 'effector/compat'

const HOT_PATTERN = createPattern(UNIT_METHODS.map(method => `.${method}(`))

export type TransformContext = Context & {
  /** throws on a syntax error */
  parse(
    code: string,
    options: { lang: Language; astType: 'js'; preserveParens: true },
  ): any
}

const parseScript = (
  context: TransformContext,
  code: string,
  lang: Language,
): AstNode =>
  context.parse(code, {
    lang,
    /** types only make the tree bigger */
    astType: 'js',
    /** `createStore((a, b))` must not lose its parentheses */
    preserveParens: true,
  })

type Mode = {
  /** the module may be loaded again after an edit */
  isHot?: boolean
  /** a component file accepts its update without a look at what it exports */
  isAnyExportAccepted?: boolean
  /**
   * Write the automatic imports of effector, no other tool does it. The file
   * needs them even when `include` and `exclude` leave it out.
   */
  isAddingImports?: boolean
}

/**
 * Returns a function that starts a build: one plugin may serve several of
 * them, each with its own root.
 * Without `filter` the bundler applies `include` and `exclude` itself.
 */
export function createTransform(
  {
    include,
    exclude = /\/node_modules\//,
    factories: factoryEntries = [],
    autoImports = false,
    addNames = true,
    addLoc = false,
    debugSids = false,
    transformLegacyDomainMethods = false,
    forceScope = false,
  }: CoreOptions,
  /** warnings that are printed already */
  reported = new Set<string>(),
) {
  const options = {
    addNames,
    addLoc,
    debugSids,
    transformLegacyDomainMethods,
    forceScope,
  }
  const factories = createFactories(factoryEntries, reported)
  /**
   * A file without any of these words has nothing to change, and a search is
   * cheaper than parsing. With the rest of the options any file may have it.
   */
  const pattern =
    transformLegacyDomainMethods || typeof autoImports === 'function'
      ? /(?:)/
      : createPattern([
          'effector',
          ...DEFAULT_FACTORIES,
          ...factoryEntries,
          ...(autoImports === true ? methodNames : autoImports || []),
        ])

  const findLostStores = createLostStoreFinder<TransformContext>(
    async (context, code, file) => {
      const lang = LANGUAGES[getExtension(file)]
      if (!lang) return
      const ast = parseScript(context, code, lang)
      const scope = createScope(null, true)
      const calls = collectCalls(ast, scope)
      const imports = await readAutoImports(calls, file, autoImports)
      const findAutoImport = (name: string) => imports.get(name)
      return { file, code, ast, scope, findAutoImport }
    },
  )

  return function createBuild(root: string, filter?: typeof createFilter) {
    const isIncluded = filter && filter(include, exclude, { resolve: root })
    const { find: findFactories, finish } = factories.createFinder(root)
    const findPackage = createPackageFinder(root)
    /** files that had units, the last one of them may be removed */
    const hotFiles = new Set<string>()

    async function transform(
      context: TransformContext,
      code: string,
      id: string,
      {
        isHot = false,
        isAnyExportAccepted = false,
        isAddingImports = false,
      }: Mode = {},
    ) {
      const file = stripQuery(id)
      const query = new URLSearchParams(id.slice(file.length))
      /** the source as a string, quotes in it have to stay */
      if (query.has('raw')) return
      const extension = getExtension(file)
      const readBlocks = readers[extension]
      /** a part of a component, its source is already transformed */
      if (readBlocks && query.has(extension)) return
      const isSkipped = !!isIncluded && !isIncluded(file)
      if (isSkipped && !isAddingImports) return
      const files = await findFactories(context, id)
      /** the import of a factory given by a path may be written in any way */
      const isPreviouslyHot = isHot && hotFiles.has(id)
      const isTransformed =
        isPreviouslyHot ||
        files.size > 0 ||
        pattern.test(code) ||
        (isHot && HOT_PATTERN.test(code))
      /** a file that only uses a domain may have no word `effector` */
      const isChecked =
        !isSkipped && !transformLegacyDomainMethods && DOMAIN_STORE.test(code)
      if (!isTransformed && !isChecked) return

      const blocks = readBlocks
        ? await readBlocks(code)
        : [
            {
              start: 0,
              end: code.length,
              /** `page.astro?astro&type=script&index=0&lang.ts` */
              lang: /[?&]lang\.(\w+)/.exec(id)?.[1] || extension,
              suffix: query.has('astro') ? `?script${query.get('index')}` : '',
            },
          ]
      const scripts: (Block & { ast: AstNode; calls: Call[] })[] = []
      let scope: Scope | null = null
      for (const block of blocks) {
        const { start, end, lang } = block
        if (!LANGUAGES[lang]) return
        let ast: AstNode
        try {
          /** padding keeps the offsets of the file */
          ast = parseScript(
            context,
            ' '.repeat(start) + code.slice(start, end),
            LANGUAGES[lang],
          )
        } catch {
          /** the error is reported by Vite or by the compiler of components */
          return
        }
        const outer: Scope | null = scope
        scope = createScope(outer, true)
        scripts.push({ ...block, ast, calls: collectCalls(ast, scope) })
        /**
         * Vue puts imports of `<script setup>` above both scripts.
         */
        scope.names.forEach((binding, name) => {
          if (outer && binding.kind === 'import') {
            outer.names.set(name, binding)
          }
        })
      }

      const allCalls = scripts.flatMap(({ calls }) => calls)
      const imports = await readAutoImports(allCalls, file, autoImports)
      const findAutoImport = (name: string) => imports.get(name)
      const locate = createLocator(code)
      const pathFromRoot = (
        isAbsolute(file) ? relative(root, file) : file
      ).replace(/\\/g, '/')
      if (isChecked && scope) {
        const lost = await findLostStores(
          context,
          { file, code, scope, findAutoImport },
          allCalls,
        )
        const places = lost.flatMap(({ node, name }) => {
          const { line } = locate(node.start)
          const place = `${file}:${line}:${name}`
          if (reported.has(place)) return []
          reported.add(place)
          return `${name || 'a store'} (${pathFromRoot}:${line})`
        })
        if (places.length > 0) {
          context.warn(
            `stores without a sid: ${places.join(', ')}. Their values from ` +
              `the server are lost, because the plugin knows a domain only by ` +
              `a variable of the file that creates it. Set ` +
              `\`transformLegacyDomainMethods: true\`, or call ` +
              `\`createStore(value, { domain })\` of effector.`,
          )
        }
      }
      if (!isTransformed) return
      const sources = new Set<string>()
      for (const call of allCalls) {
        const callee = readCallee(call, findAutoImport)
        if (callee && callee.from === 'module') sources.add(callee.source)
      }
      const matched = await factories.match(context, sources, id, files)
      const isFactory = (source: string) => matched.has(source)

      const editor = createEditor(code)
      /** packages of a monorepo have files with the same path */
      const { name: owner, path } = findPackage(file)
      const names = {
        createNode: createUniqueName(code, '_createNode'),
        clearNode: createUniqueName(code, '_clearNode'),
        withRegion: createUniqueName(code, '_withRegion'),
        region: createUniqueName(code, '_effectorRegion'),
      }
      const factoryName = createUniqueName(code, '_withFactory')
      let factoryCount = 0
      const createFactoryName = () => {
        const index = factoryCount++
        return index > 0 ? `${factoryName}_${index}` : factoryName
      }
      const isUnitModule = (source: string) =>
        isFactory(source) || isEffectorModule(source)
      /** it is another copy of effector with regions of its own */
      const isCompat = scripts.some(({ ast }) =>
        ast.body.some(({ source }: AstNode) => source?.value === COMPAT),
      )
      for (const { ast, calls, start, end, suffix } of isSkipped
        ? []
        : scripts) {
        let header = ''
        const added: string[] = []
        /**
         * A script of a component runs for every instance, so a new one would
         * clear the units of the previous one. `<script module>` of Svelte runs
         * once. The plain `<script>` of Vue does too, but after an edit of the
         * template Vue runs it again and keeps the component with old units.
         */
        const isRunOnce = !readBlocks || suffix === '?module'
        /**
         * `socket.on()` may be in a package of a monorepo that has no effector,
         * and an import that is not found breaks the page.
         */
        if (
          isHot &&
          isRunOnce &&
          (await resolveFile(context, 'effector', id))
        ) {
          const isMarked = markHotCalls(calls, findAutoImport, isUnitModule)
          if (isMarked || isPreviouslyHot) {
            header = createRegionCode({
              names,
              isShared:
                isAnyExportAccepted &&
                /^[jt]sx$/.test(extension) &&
                hasSharedExports(ast, scope!, calls),
              isCalled: !isMarked,
              isPruned: !/\bhot\??\.prune\b/.test(code),
            })
            added.push(`createNode as ${names.createNode}`)
            added.push(`clearNode as ${names.clearNode}`)
            if (isMarked) added.push(`withRegion as ${names.withRegion}`)
            hotFiles.add(id)
          }
        }
        const locateInBlock = createLocator(code.slice(start, end))
        const factoryNames = transformCalls({
          calls,
          file: `/${pathFromRoot}`,
          scriptId: owner + path + suffix,
          path,
          locate,
          locateInScript: offset => locateInBlock(offset - start),
          /** the code of a page is compiled, and lines in it are other ones */
          options:
            extension === 'astro' ? { ...options, addLoc: false } : options,
          editor,
          findAutoImport,
          isFactory,
          names,
          createFactoryName,
        })
        added.push(...factoryNames.map(name => `withFactory as ${name}`))
        if (added.length > 0) {
          editor.before(
            findImportPlace(ast, start),
            `import {${added.join(', ')}} from ` +
              `'${isCompat ? COMPAT : 'effector'}';${header}`,
          )
        }
      }
      if (isAddingImports) {
        let statements = ''
        imports.forEach(({ source, imported }, name) => {
          /** the name in `import { createStore } from '#imports'` is taken */
          if (!isEffectorModule(source) || findBinding(scope, name)) return
          statements += `import {${imported} as ${name}} from '${source}';`
        })
        if (statements) {
          editor.before(findImportPlace(scripts[0].ast), statements)
        }
      }
      const insertions = editor.finish()
      if (insertions.length === 0) return
      return insertText(code, insertions, file)
    }

    return { transform, finish }
  }
}
