import type { Scope, fork, launch } from 'effector'
import type { Internals, Reference, SourceReference } from './internals'
import { fromServer } from './values'
import type { ServerValues } from './values'

/**
 * The scope of a tab. The functions of effector are parameters, so the scope is
 * made by the same copy of the library as the stores of the application.
 */
export function createClientScope(effector: {
  fork: typeof fork
  launch: typeof launch
}) {
  /** the only one, it lives as long as the page is open */
  let scope: Scope | undefined
  /** a value is taken once, or a second read would undo changes of the client */
  const taken = new WeakSet<ServerValues>()
  /** watchers of stores that got a new value before the render */
  const waiting = new Set<unknown>()

  /** `provided` is a scope of the user, only the first one counts */
  function getClientScope(data?: ServerValues, provided?: Scope): Scope {
    const isNew = data && !taken.has(data)
    if (isNew) taken.add(data)
    const values = isNew ? fromServer(data) : {}
    if (!scope) {
      /** with `values` it reads later values through `serialize.read` too */
      scope = protect(provided || effector.fork({ values }))
      if (!provided) return scope
    }
    for (const node of mergeValues(scope, values)) waiting.add(node)
    return scope
  }

  /** tells mounted components about the values that `getClientScope` merged */
  function notifyComponents() {
    if (waiting.size === 0) return
    const target = [...waiting]
    waiting.clear()
    effector.launch({ target, params: target.map(() => null), scope } as any)
  }

  return { getClientScope, notifyComponents }
}

/**
 * vike-solid keeps pageContext in a store of Solid, which gives a proxy of every
 * plain object and drops writes through it. A call with such a scope breaks
 * effector for the whole page. An object with another prototype gets no proxy.
 */
const protect = (scope: Scope): Scope =>
  Object.setPrototypeOf(scope, Object.create(Object.prototype))

/**
 * `hydrate(scope, { values })` does not suit: it throws for `fork()` without a
 * domain, and it runs `sample` and `on` that have these stores as a clock, as
 * if the user had changed them. So the values are written into the scope the
 * way @effector/next does it.
 */
function mergeValues(target: Scope, values: Record<string, unknown>) {
  /** nodes of stores that got another value */
  const nodes: unknown[] = []
  const internals = target as any as Internals
  const { reg, values: initial, sidIdMap, additionalLinks } = internals
  const own = Object.prototype.hasOwnProperty
  /** for the stores that this scope has not read yet */
  Object.assign(initial.sidMap, values)
  internals.fromSerialize = true
  for (const sid in values) {
    /** the user may have set another value: `fork({ values: [[$store, 1]] })` */
    const id = sidIdMap[sid]
    if (!id || id in reg) continue
    delete initial.idMap[id]
    delete sidIdMap[sid]
  }

  const changed = new Set<string>()
  for (const id in reg) {
    const reference = reg[id]
    const { sid, serialize } = reference.meta || {}
    if (!sid || !own.call(values, sid)) continue
    const value =
      typeof serialize === 'object' ? serialize.read(values[sid]) : values[sid]
    if (value === reference.current) continue
    reference.current = value
    changed.add(id)
  }

  /** a derived store of a changed one is computed again on the next read */
  const checked = new Map<string, boolean>()
  function isStale(reference: SourceReference): boolean {
    let isChanged = checked.get(reference.id)
    if (isChanged === undefined) {
      isChanged = changed.has(reference.id)
      checked.set(reference.id, isChanged)
      for (const { from } of reference.before || []) {
        if (from && isStale(from)) isChanged = true
      }
      checked.set(reference.id, isChanged)
    }
    return isChanged
  }
  const stale: Reference[] = []
  for (const id in reg) {
    const reference = reg[id]
    const source = reference.meta?.stateRef
    if (!source || !isStale(source)) continue
    stale.push(reference)
  }
  checked.forEach((isChanged, id) => {
    if (isChanged && !changed.has(id)) delete reg[id]
  })

  for (const { meta } of stale) {
    /**
     * Only `createWatch` and the hooks of bindings put nodes there. The nodes of
     * effector-solid have no `meta.watchOp`, so there is no check for it.
     */
    nodes.push(...(additionalLinks[meta!.id] || []))
  }
  return nodes
}
