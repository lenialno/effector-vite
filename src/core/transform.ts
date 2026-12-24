import { createHash } from 'crypto'
import { addForceScope } from './hooks'
import { AstNode, ImportBinding, Scope, findBinding, walk } from './scope'
import type { Insertion } from './insert'

/**
 * How a method takes its sid:
 * - `config`: in a config object at the position `index`, and a call with
 *   fewer than `required` arguments is left as is
 * - `wrap`: the arguments become `{and: arguments, or: {sid}}`. With `isSingle` it is
 *   the first argument only, without an array. With `isEmptyAllowed` a call without
 *   arguments gets a sid too. With `isUnnamed` there is no name, because the
 *   result is a set of units
 */
type Method =
  | { form: 'config'; index: number; required: number }
  | {
      form: 'wrap'
      isSingle?: boolean
      isEmptyAllowed?: boolean
      isUnnamed?: boolean
    }

const store: Method = { form: 'config', index: 1, required: 1 }
const unit: Method = { form: 'config', index: 1, required: 0 }

const effectorMethods: Record<string, Method> = {
  createStore: store,
  merge: store,
  createEvent: unit,
  createEffect: unit,
  createDomain: unit,
  restore: { form: 'config', index: 2, required: 2 },
  combine: { form: 'wrap' },
  sample: { form: 'wrap' },
  guard: { form: 'wrap' },
  split: { form: 'wrap', isUnnamed: true },
  createApi: { form: 'wrap', isUnnamed: true },
  attach: { form: 'wrap', isSingle: true },
  forward: { form: 'wrap', isSingle: true },
  perform: { form: 'wrap', isSingle: true },
}

const gateMethods: Record<string, Method> = {
  createGate: { form: 'wrap', isEmptyAllowed: true },
}

const domainMethods: Record<string, Method> = {
  store,
  createStore: store,
  event: unit,
  createEvent: unit,
  effect: unit,
  createEffect: unit,
  domain: unit,
  createDomain: unit,
}

const modules: Record<string, Record<string, Method>> = {
  effector: effectorMethods,
  'effector/compat': effectorMethods,
  'effector-vue/composition': gateMethods,
  'effector-react': gateMethods,
  'effector-react/compat': gateMethods,
  'effector-react/scope': gateMethods,
  'effector-solid': gateMethods,
  /** its gate takes a plain config only, and there is no place for a sid */
  'effector-solid/scope': {},
}

/** `constructor` and other fields of a prototype are not in the list */
function read<Value>(
  list: Record<string, Value>,
  name: string,
): Value | undefined {
  if (Object.prototype.hasOwnProperty.call(list, name)) return list[name]
}

export const isEffectorModule = (source: string) =>
  Boolean(read(modules, source))

/** every name that makes a file worth parsing */
export const methodNames = [
  ...Object.keys(effectorMethods),
  ...Object.keys(gateMethods),
]

/**
 * Finds the source of a method that an auto import tool adds later. A gate gets
 * its sid in one way in every binding, so any of them will do.
 */
export function findAutoImport(name: string): ImportBinding | undefined {
  for (const source of ['effector', 'effector-vue/composition']) {
    if (read(modules[source], name)) {
      return { kind: 'import', source, imported: name }
    }
  }
}

export type Call = {
  node: AstNode
  scope: Scope
  /** variable, property or assignment target the result goes to */
  name: string
  /** `await` or `yield` among the arguments */
  isSuspending: boolean
  /** runs once, together with the module */
  isTopLevel: boolean
  /**
   * Where a wrapper has to end. Without `user` the whole `user?.read().name` is
   * skipped, so a wrapper of `user?.read()` alone would read `name` of undefined.
   */
  end: number
  /** the one to run in, `own` is cleared by a hot update, see hmr.ts */
  region?: 'own' | 'kept'
  /** callback of a domain, it has to run in the region */
  hook?: AstNode
}

const FUNCTION = /^(Arrow)?Function(Declaration|Expression)$/

/** name of a variable or of a property, empty for a pattern or `[key]` */
function readName(node: AstNode, isComputed: boolean): string {
  if (node.type === 'MemberExpression') {
    return readName(node.property, node.computed)
  }
  if (isComputed) return ''
  if (node.type === 'Identifier') return node.name
  return typeof node.value === 'string' ? node.value : ''
}

/** looks for the closest target within the statement */
function findName(parents: AstNode[]) {
  for (let index = parents.length - 1; index >= 0; index--) {
    const node = parents[index]
    switch (node.type) {
      case 'AssignmentExpression':
        return readName(node.left, false)
      case 'VariableDeclarator':
        return readName(node.id, false)
      case 'PropertyDefinition':
        return readName(node.key, node.computed)
      case 'Property':
        if (node.kind === 'init' && !node.method) {
          return readName(node.key, node.computed)
        }
    }
    if (/(Statement|Declaration)$/.test(node.type)) break
  }
  return ''
}

/** the chain that ends early together with the call: `load?.()` in `load?.().a` */
function findChain(node: AstNode, parents: AstNode[]) {
  let part: AstNode | undefined = node
  while (part && !part.optional) {
    part =
      part.callee ||
      part.object ||
      (part.type === 'TSNonNullExpression' ? part.expression : undefined)
  }
  return part && parents.findLast(({ type }) => type === 'ChainExpression')
}

/** all calls, `new` and tagged templates, an outer one goes before inner ones */
export function collectCalls(ast: AstNode, scope: Scope) {
  const calls = new Map<AstNode, Call>()
  const chains = new Map<AstNode, Call[]>()
  walk(ast, scope, (node, scope, parents) => {
    switch (node.type) {
      case 'CallExpression':
      case 'NewExpression':
      case 'TaggedTemplateExpression': {
        const chain = findChain(node, parents)
        const call = {
          node,
          scope,
          name: findName(parents),
          isSuspending: false,
          isTopLevel: !parents.some(
            ({ type }) => FUNCTION.test(type) || type.startsWith('Class'),
          ),
          end: (chain || node).end,
        }
        calls.set(node, call)
        if (chain) chains.set(chain, [...(chains.get(chain) || []), call])
        break
      }
      case 'AwaitExpression':
      case 'YieldExpression':
        for (let index = parents.length - 1; index >= 0; index--) {
          if (FUNCTION.test(parents[index].type)) break
          const call = calls.get(parents[index])
          if (call) call.isSuspending = true
          /** `load?.().on(await a, b)` has it next to the call */
          for (const call of chains.get(parents[index]) || []) {
            call.isSuspending = true
            call.end = call.node.end
          }
        }
    }
  })
  return [...calls.values()]
}

/** removes `(a)`, `a as T`, `<T>a`, `a!` and other syntax around an expression */
export const unwrap = (node: AstNode): AstNode =>
  /^((Parenthesized|TS\w+)Expression|TSTypeAssertion)$/.test(node.type) &&
  node.expression
    ? unwrap(node.expression)
    : node

export type Callee =
  | { from: 'module'; source: string; method: string }
  | { from: 'object'; object: AstNode; method: string }

export type FindAutoImport = (name: string) => ImportBinding | undefined

/**
 * What is called: a function of a module or a method of an object. A function
 * declared in the file gives undefined, and so do a global and `new`.
 */
export function readCallee(
  { node, scope }: Pick<Call, 'node' | 'scope'>,
  findAutoImport: FindAutoImport,
): Callee | undefined {
  const find = (name: string) => {
    const binding = findBinding(scope, name) || findAutoImport(name)
    /** the way to write an automatic import of Nuxt as a statement */
    return binding?.kind === 'import' && binding.source === '#imports'
      ? findAutoImport(binding.imported)
      : binding
  }
  if (node.type === 'NewExpression') return
  const callee = unwrap(node.callee || node.tag)
  if (callee.type === 'Identifier') {
    const binding = find(callee.name)
    if (!binding || binding.kind === 'local') return
    return { from: 'module', source: binding.source, method: binding.imported }
  }
  if (
    callee.type !== 'MemberExpression' ||
    callee.computed ||
    callee.property.type !== 'Identifier'
  ) {
    return
  }
  const method = callee.property.name
  const object = unwrap(callee.object)
  if (object.type === 'Identifier') {
    const binding = find(object.name)
    if (binding && binding.kind === 'import' && binding.imported === '*') {
      return { from: 'module', source: binding.source, method }
    }
  }
  return { from: 'object', object, method }
}

/** `createDomain()`, `domain.createDomain()` or a variable that holds it */
export function isDomain(
  node: AstNode,
  scope: Scope,
  findAutoImport: FindAutoImport,
  /** `var first = second, second = first` must not hang the build */
  depth = 0,
): boolean {
  const value = unwrap(node)
  if (depth > 10) return false
  if (value.type === 'Identifier') {
    const binding = findBinding(scope, value.name)
    return (
      !!binding &&
      binding.kind === 'local' &&
      !!binding.init &&
      isDomain(binding.init, binding.scope!, findAutoImport, depth + 1)
    )
  }
  if (value.type !== 'CallExpression') return false
  const callee = readCallee({ node: value, scope }, findAutoImport)
  if (!callee || !/^(createD|d)omain$/.test(callee.method)) return false
  return callee.from === 'module'
    ? callee.method === 'createDomain' && isEffectorModule(callee.source)
    : isDomain(callee.object, scope, findAutoImport, depth + 1)
}

/** 1-based line and 0-based column of an offset */
export function createLocator(code: string) {
  const starts = [0]
  const lineBreak = /\n/g
  while (lineBreak.exec(code)) starts.push(lineBreak.lastIndex)
  return (offset: number) => {
    let low = 0
    let high = starts.length
    while (high - low > 1) {
      const middle = (low + high) >> 1
      if (starts[middle] <= offset) low = middle
      else high = middle
    }
    return { line: low + 1, column: offset - starts[low] }
  }
}

export type Editor = ReturnType<typeof createEditor>

/**
 * Collects insertions. Calls have to come outermost first: at one offset
 * opening parts keep that order, closing parts reverse it and go before
 * opening ones.
 */
export function createEditor(code: string) {
  const opening: Insertion[] = []
  const closing: Insertion[] = []
  function wrap(start: number, end: number, before: string, after: string) {
    opening.push({ at: start, text: before })
    closing.push({ at: end, text: after })
  }
  return {
    wrap,
    /** puts a call of `name` around the expression */
    wrapCall(
      { node: { start }, end }: Call,
      name: string,
      leadingArguments: string,
    ) {
      /** `return(debounce)(x)` must not become `return_withFactory(...)` */
      const gap = /[\w$]/.test(code.charAt(start - 1)) ? ' ' : ''
      wrap(start, end, `${gap}${name}(${leadingArguments}`, ')')
    },
    after(at: number, text: string) {
      closing.push({ at, text })
    },
    /** goes before everything else at this offset */
    before(at: number, text: string) {
      opening.unshift({ at, text })
    },
    finish: () =>
      closing
        .reverse()
        .concat(opening)
        .sort((left, right) => left.at - right.at),
  }
}

export type TransformOptions = {
  addNames: boolean
  addLoc: boolean
  debugSids: boolean
  transformLegacyDomainMethods: boolean
  forceScope: boolean
}

type Position = { line: number; column: number }

/**
 * Adds `sid` and `name` to units and wraps factories in `withFactory`. Puts
 * hot calls into the region in the same pass, for the order of insertions.
 * Returns names to import `withFactory` with.
 */
export function transformCalls({
  calls,
  file,
  scriptId,
  path,
  locate,
  locateInScript,
  options,
  editor,
  findAutoImport,
  isFactory,
  names: { withRegion, region },
  createFactoryName,
}: {
  calls: Call[]
  /** path from the root of the project, for `loc` */
  file: string
  /** where the script is, for a sid: package, file and script of a component */
  scriptId: string
  /** path from the folder of the package, for `debugSids` */
  path: string
  /** position in the file */
  locate: (offset: number) => Position
  /**
   * Position in the script, which is the one for a sid. A line added to the
   * template above the script must not change it: otherwise Vue takes a
   * template edit for a script edit and drops the state of the component. The
   * first template edit after a style edit still drops it, for any plugin that
   * changes the script: Vue compares it with the file on the disk then.
   */
  locateInScript: (offset: number) => Position
  options: TransformOptions
  editor: Editor
  findAutoImport: FindAutoImport
  isFactory: (source: string) => boolean
  /** local names of what the plugin adds to the file */
  names: { withRegion: string; region: string }
  /**
   * A new name for every call. React Router moves `clientLoader` to a file of
   * its own only if it shares no names with the component, and Svelte does not
   * allow the same import in both scripts of a component.
   */
  createFactoryName: () => string
}) {
  const factoryNames: string[] = []
  for (const call of calls) {
    const { node } = call
    const callee = readCallee(call, findAutoImport)
    if (call.region) {
      const flag = call.region === 'kept' ? ', true' : ''
      const hot = `${region}(import.meta.hot${flag}), () => `
      editor.wrapCall(call, withRegion, hot)
    }
    /**
     * It runs later, in a region of the file that creates the unit. The callback
     * stays outside of the new functions: it is computed once, and names of its
     * own scope are not hidden.
     */
    if (call.hook) {
      const { start, end } = call.hook
      const hot = `${region}(import.meta.hot), () => hook(...args)`
      editor.wrap(
        start,
        end,
        `(hook => (...args) => ${withRegion}(${hot}))(`,
        ')',
      )
    }
    if (!callee) continue

    /** `sid: "..."` and an optional `loc: {...}, ` */
    const createMeta = (name: string) => {
      const { line, column } = locateInScript(node.start)
      /**
       * 48 bits instead of 32 in effector/babel-plugin, whose hash gives one
       * sid for the same line of tabsCa/model.ts and tabsDB/model.ts
       */
      const hash = createHash('sha256')
        .update(`${scriptId}:${line}:${column}:${name}`)
        .digest('base64url')
        .slice(0, 8)
      const sid = options.debugSids ? `${hash}:${path}:${name}` : hash
      let loc = ''
      if (options.addLoc) {
        const { line, column } = locate(node.start)
        loc =
          `loc: {file: ${JSON.stringify(file)}, ` +
          `line: ${line}, column: ${column}}, `
      }
      return { sid: `sid: ${JSON.stringify(sid)}`, loc }
    }

    if (callee.from === 'module' && isFactory(callee.source)) {
      const withFactory = createFactoryName()
      factoryNames.push(withFactory)
      const { sid, loc } = createMeta(call.name)
      const info =
        options.addNames || options.addLoc
          ? `${loc}name: ${JSON.stringify(call.name || 'none')}, ` +
            `method: ${JSON.stringify(callee.method)}, `
          : ''
      const config = `{${sid}, ${info}fn: `
      if (call.isSuspending) {
        /**
         * `() => factory(await value)` is a syntax error, so the arguments are
         * computed first: `((...args) => () => factory(...args))(await value)`.
         */
        const forwardedArguments = `...${withFactory}Args`
        editor.wrapCall(
          call,
          withFactory,
          `${config}((${forwardedArguments}) => () => `,
        )
        editor.after((node.callee || node.tag).end, `(${forwardedArguments}))`)
      } else {
        editor.wrapCall(call, withFactory, `${config}() => `)
      }
      editor.after(call.end, '}')
      continue
    }

    const callArguments: AstNode[] | undefined = node.arguments
    if (!callArguments) continue
    if (options.forceScope && callee.from === 'module') {
      addForceScope(callee, callArguments, editor)
    }
    const method =
      callee.from === 'module'
        ? read(read(modules, callee.source) || {}, callee.method)
        : read(domainMethods, callee.method)
    if (!method) continue
    if (
      callee.from === 'object' &&
      !options.transformLegacyDomainMethods &&
      !isDomain(callee.object, call.scope, findAutoImport)
    ) {
      continue
    }

    const name = method.form === 'wrap' && method.isUnnamed ? '' : call.name
    const { sid, loc } = createMeta(name)
    const config =
      loc +
      (name && options.addNames ? `name: ${JSON.stringify(name)}, ` : '') +
      `${sid}}`
    const last = callArguments[callArguments.length - 1]

    if (method.form === 'config') {
      if (callArguments.length < method.required) continue
      const userConfig = callArguments[method.index]
      if (!last) {
        editor.after(node.end - 1, `{${config}`)
      } else if (!userConfig) {
        editor.after(last.end, `, {${config}`)
      } else if (userConfig.type !== 'SpreadElement') {
        editor.wrap(userConfig.start, userConfig.end, '{and: ', `, ${config}`)
      }
    } else if (!last) {
      if (method.isEmptyAllowed)
        editor.after(node.end - 1, `{and: [], or: {${config}}`)
    } else if (!method.isSingle) {
      editor.wrap(
        callArguments[0].start,
        last.end,
        '{and: [',
        `], or: {${config}}`,
      )
    } else if (callArguments[0].type !== 'SpreadElement') {
      editor.wrap(
        callArguments[0].start,
        callArguments[0].end,
        '{and: ',
        `, or: {${config}}`,
      )
    }
  }
  return factoryNames
}
