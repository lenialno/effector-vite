import { fork } from 'effector'
import type { Scope } from 'effector'

/** the parts of the scope and of its references that are in use here */
export type Reference = {
  current: any
  meta?: {
    id: string
    sid?: string | null
    /** effector itself sets it: `loadFx.inFlight` */
    named?: string | null
    derived?: boolean
    serialize?: 'ignore' | { read(value: any): any }
    /** the reference outside of a scope, it knows how to compute the value */
    stateRef?: SourceReference
  }
}
export type SourceReference = {
  id: string
  before?: { from?: SourceReference }[]
}
export type Internals = {
  handlers: unknown
  /** references that were read, by id */
  reg: Record<string, Reference>
  /** initial values, `idMap` is for `fork({ values: [[$store, value]] })` */
  values: { sidMap: Record<string, unknown>; idMap: Record<string, unknown> }
  sidIdMap: Record<string, string>
  /** values in `sidMap` are the result of `serialize` */
  fromSerialize?: boolean
  sidSerializeSettings: Map<string, unknown>
  additionalLinks: Record<string, unknown[] | undefined>
}

/**
 * A scope with the same handlers and values. `serialize` does not suit: it
 * leaves out a store with `serialize: 'ignore'`, and its value is needed in the
 * copy too.
 */
export function copyScope(source: Scope): Scope {
  const from = source as any as Internals
  const scope = fork()
  const to = scope as any as Internals
  to.handlers = from.handlers
  to.fromSerialize = from.fromSerialize
  Object.assign(to.values.sidMap, from.values.sidMap)
  Object.assign(to.values.idMap, from.values.idMap)
  Object.assign(to.sidIdMap, from.sidIdMap)
  /** or `serialize` would send ignored values to the browser */
  from.sidSerializeSettings.forEach((settings, sid) => {
    to.sidSerializeSettings.set(sid, settings)
  })
  for (const id in from.reg) {
    const { current, meta } = from.reg[id]
    /** a derived store is computed again */
    if (!meta || meta.derived) continue
    /** a call that is still running ends in the source, not in the copy */
    if (!meta.named?.endsWith('.inFlight')) to.values.idMap[id] = current
  }
  return scope
}
