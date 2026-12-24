import { AstNode, Binding, Scope, findBinding } from './scope'
import { Call, FindAutoImport, readCallee, unwrap } from './transform'

/** a domain calls the function for every unit that it gets later */
export const DOMAIN_HOOKS = [
  'onCreateStore',
  'onCreateEvent',
  'onCreateEffect',
  'onCreateDomain',
]

/** methods that create a unit or subscribe to it */
export const UNIT_METHODS = [
  'on',
  'reset',
  'watch',
  'subscribe',
  'prepend',
  'filterMap',
  'createStore',
  'createEvent',
  'createEffect',
  'createDomain',
  ...DOMAIN_HOOKS,
]

/** a method of a unit or of an array, whose callback may create units */
const CALLBACK_METHODS = ['map', 'filter', 'forEach', 'flatMap']

/** `persist` keeps one store for a key, and all files share it */
const isStorage = (source: string) => /^@?effector-storage(\/|$)/.test(source)

/**
 * A project may have it in a file of its own, and only the name tells about it:
 * `export const persist = createPersist({ keyPrefix: 'app/' })`.
 */
const isPersistName = (name: string) => /^persist(?![a-z])/.test(name)

/**
 * A domain made in a function lives as long as its units, `this.domain` too:
 * a component keeps what `createForm()` returned after an edit of its file.
 */
function isModuleDomain(node: AstNode, scope: Scope | null) {
  let object = unwrap(node)
  while (object.type === 'MemberExpression') object = unwrap(object.object)
  if (object.type !== 'Identifier') return object.type !== 'ThisExpression'
  while (scope && !scope.names.has(object.name)) scope = scope.parent
  return !scope?.parent
}

/** a component made by a function: `const View = withFrame(() => <p />)` */
function hasJsx(node: AstNode): boolean {
  if (/^JSX(Element|Fragment)$/.test(node.type)) return true
  for (const field in node) {
    const value = node[field]
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item && typeof item.type === 'string' && hasJsx(item)) return true
    }
  }
  return false
}

/**
 * Marks top level calls that have to run in a region of the module. A new
 * version of the module clears the region of the previous one, otherwise its
 * `sample` and `watch` keep running next to the new ones.
 *
 * These are not marked:
 * - a function or a class imported from an unknown module: it may return a unit
 *   that other modules use too, and that one must outlive the update
 * - a name that is not declared in the file, an automatic import or a macro:
 *   @vitejs/plugin-vue-jsx does not know `defineComponent` in a wrapper
 * - a call with JSX inside: React Refresh does not know a component in a wrapper
 *   and drops its state
 *
 * Inside of a marked call the first of these is marked as kept, so it runs in a
 * region that is never cleared: `sample({ clock: getSession().closed })`.
 */
export function markHotCalls(
  calls: Call[],
  findAutoImport: FindAutoImport,
  /** effector, its bindings and factories */
  isUnitModule: (source: string) => boolean,
) {
  const targets: Call[] = []
  const kept: Call[] = []
  /** marked calls around the current one, the closest is the last */
  const outer: Call[] = []
  let isNeeded = false
  /** `const persist = createPersist({ keyPrefix: 'app/' })` */
  const isPersistMade = (binding: Binding) => {
    if (binding.kind === 'import' || !binding.init) return false
    const node = unwrap(binding.init)
    if (node.type !== 'CallExpression') return false
    const callee = readCallee({ node, scope: binding.scope! }, findAutoImport)
    return callee?.from === 'module' && isStorage(callee.source)
  }
  for (const call of calls) {
    while (outer.length > 0 && outer.at(-1)!.end <= call.node.start) {
      outer.pop()
    }
    const callee = readCallee(call, findAutoImport)
    const isInRegion = outer.length > 0 && !kept.includes(outer.at(-1)!)
    const isOnce = call.isTopLevel && !call.isSuspending
    const isOuter = isOnce && !isInRegion
    const keep = () => {
      if (call.isSuspending) return
      kept.push(call)
      outer.push(call)
    }
    let isUnitCall = false
    if (callee && callee.from === 'module') {
      const isPersist = isStorage(callee.source) || isPersistName(callee.method)
      isUnitCall = !isPersist && isUnitModule(callee.source)
      /** inside of a function too: a local function may be called below */
      if (isUnitCall) isNeeded = true
      else {
        if (call.isTopLevel ? isInRegion : isPersist) keep()
        continue
      }
    } else if (callee) {
      isUnitCall = UNIT_METHODS.includes(callee.method)
      const [callback] = call.node.arguments || []
      /**
       * In a function only `domain.onCreateStore(store => { ... })` with a domain
       * of the module, `props.onCreateEvent(data)` is not about domains.
       */
      if (
        callback &&
        DOMAIN_HOOKS.includes(callee.method) &&
        (call.isTopLevel
          ? !/Literal$|^(Object|Array)/.test(unwrap(callback).type)
          : isModuleDomain(callee.object, call.scope) &&
            /Function/.test(unwrap(callback).type))
      ) {
        call.hook = callback
        isNeeded = true
      }
      /** `on` and `reset` in a function are common for other libraries too */
      if (isUnitCall && (isOuter || callee.method === 'watch')) isNeeded = true
      else if (!CALLBACK_METHODS.includes(callee.method)) continue
    } else {
      let target = unwrap(call.node.callee || call.node.tag)
      /** `createFileRoute('/')({...})` */
      while (target.type === 'CallExpression') target = unwrap(target.callee)
      if (target.type === 'Identifier') {
        const binding = findBinding(call.scope, target.name)
        if (!binding) continue
        if (binding.kind === 'import' && !isUnitModule(binding.source)) {
          if (call.isTopLevel && isInRegion) keep()
          continue
        }
        if (isPersistMade(binding)) {
          if (!call.isTopLevel || isInRegion) keep()
          continue
        }
      }
    }
    if (!isOuter || (!isUnitCall && hasJsx(call.node))) continue
    targets.push(call)
    outer.push(call)
  }
  if (isNeeded) for (const call of targets) call.region = 'own'
  for (const call of kept) {
    if (isNeeded || !call.isTopLevel) call.region = 'kept'
  }
  return calls.some(({ region, hook }) => region || hook)
}

/**
 * Tells whether the file exports anything besides components and constants: a
 * unit, or a function that reads units of the file.
 */
export function hasSharedExports(ast: AstNode, scope: Scope, calls: Call[]) {
  const hotNodes = new Set(
    calls.filter(({ region }) => region === 'own').map(({ node }) => node),
  )

  function isShared(name: string, init?: AstNode) {
    /** no value is a function declaration or a variable that is set later */
    if (!init) return !/^[A-Z]/.test(name)
    const value = unwrap(init)
    if (/Literal$/.test(value.type)) return false
    if (!/^[A-Z]/.test(name)) return true
    /** `memo(() => <p />)` is a component, and `createGate()` is not */
    return value.type === 'CallExpression'
      ? hotNodes.has(value)
      : !/Function|^Class/.test(value.type)
  }
  function isSharedName(name: string) {
    const binding = findBinding(scope, name)
    if (!binding || binding.kind === 'import') return false
    return isShared(name, binding.init)
  }

  return ast.body.some((node: AstNode) => {
    if (node.exportKind === 'type' || node.source) return false
    if (node.type === 'ExportDefaultDeclaration') {
      const value = unwrap(node.declaration)
      return value.type === 'Identifier'
        ? isSharedName(value.name)
        : isShared('Default', value)
    }
    if (node.type !== 'ExportNamedDeclaration') return false
    const { declaration, specifiers } = node
    if (!declaration) {
      return specifiers.some(
        ({ local, exportKind }: AstNode) =>
          exportKind !== 'type' && isSharedName(local.name),
      )
    }
    if (declaration.type === 'VariableDeclaration') {
      return declaration.declarations.some(({ id, init }: AstNode) =>
        isShared(id.name || '', init),
      )
    }
    return (
      /^(Function|Class)/.test(declaration.type) &&
      isShared(declaration.id.name, declaration)
    )
  })
}

/**
 * A function that gives the region of the module and clears the one of its
 * previous version on the first call. When nothing imports the module any more,
 * Vite calls `prune`.
 *
 * It is a function and takes `import.meta.hot`, because a framework may split
 * the module: TanStack moves what two parts of a route share into a third one,
 * and each part is loaded again on its own.
 *
 * Old components are on the screen for some time after the update, and they
 * read old stores. `clearNode` takes the reference to a value away from them, so
 * it is put back. Subscriptions are gone.
 *
 * effector/babel-plugin clears in `import.meta.hot.dispose`. On an update Vite
 * calls it only for the module where the update is accepted. For a file with a
 * model that is the component above it. `import.meta.hot.data` is kept for
 * every module.
 */
export function createRegionCode({
  names: { createNode, clearNode, region },
  isShared,
  isCalled,
  isPruned,
}: {
  names: { createNode: string; clearNode: string; region: string }
  /**
   * Importers have to take the new units. solid-refresh updates only the file
   * itself, whatever it exports.
   */
  isShared: boolean
  /** there is no hot call in the file any more, but the old region is there */
  isCalled: boolean
  /** Vite keeps one callback for a module, and the file may have its own */
  isPruned: boolean
}) {
  return (
    `function ${region}(hot, isKept) {` +
    `if (!hot) return ${createNode}({regional: !isKept});` +
    `if (!hot.effectorRegion) {` +
    `const clear = () => {` +
    `const old = hot.data.effectorRegion;` +
    `if (!old) return false;` +
    /** a factory makes a region of its own inside of this one */
    `const read = node => node.family.links.flatMap(link => ` +
    `link.meta.isRegion ? read(link) : [[link, link.scope]]);` +
    `const nodes = read(old);` +
    `${clearNode}(old);` +
    `nodes.forEach(([node, scope]) => {node.scope = scope});` +
    `return nodes.length > 0};` +
    (isShared ? `if (clear()) hot.invalidate();` : `clear();`) +
    (isPruned ? `hot.prune?.(clear);` : '') +
    /** no `regional`, the first call may be inside a region of another module */
    `hot.effectorKept = ${createNode}();` +
    `hot.effectorRegion = hot.data.effectorRegion = ${createNode}()}` +
    `return isKept ? hot.effectorKept : hot.effectorRegion}` +
    (isCalled ? `${region}(import.meta.hot);` : '')
  )
}
