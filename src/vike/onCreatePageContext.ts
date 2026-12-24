import { fork, serialize } from 'effector'
import type { Scope } from 'effector'
import type { PageContext } from 'vike/types'
import { copyScope } from '../scope/internals'
import { toClient } from '../scope/values'
import { getClientScope } from './clientScope'
import type {} from './types'

/**
 * Runs on the server for every request and in the browser for every page.
 *
 * It is one hook for both sides on purpose. Vike does not run a hook from a
 * `.ssr.js` file for a `pageContext.json` request, so on a client-side
 * navigation `+data` would get no scope. A hook from a `.server.js` file runs
 * there, but it makes Vike request `pageContext.json` for every page, even for
 * one that has no data on the server.
 */
export function onCreatePageContext(pageContext: PageContext) {
  const own = Object.getOwnPropertyDescriptor(pageContext, 'effectorScope')
  /** a hook of the user has called `getScope` */
  if (own?.get) return
  if (pageContext.isClientSide) defineClientScope(pageContext)
  else defineServerScope(pageContext)
}

/**
 * The scope of a page for `+onCreatePageContext` of the project. Vike starts it
 * before the hook of the extension, and `pageContext.effectorScope` is not there
 * yet.
 *
 * @example
 * export function onCreatePageContext(pageContext) {
 *   const scope = getScope(pageContext)
 * }
 */
export function getScope(pageContext: PageContext): Scope {
  onCreatePageContext(pageContext)
  return pageContext.effectorScope
}

/** a hook and a setter get a proxy, a getter gets the object behind it */
const readOwner = (pageContext: PageContext): PageContext =>
  (pageContext as any)._effectorOwner

const define = (
  pageContext: PageContext,
  name: 'effectorScope' | '_effectorValues',
  get: (this: PageContext) => unknown,
  set?: (this: PageContext, value: Scope) => void,
) =>
  /** Vike copies descriptors of pageContext, vike-vue deletes its keys */
  Object.defineProperty(pageContext, name, {
    get,
    set,
    enumerable: true,
    configurable: true,
  })

function defineServerScope(pageContext: PageContext) {
  /**
   * `+onPrerenderStart` may return copies of pageContext, one for every locale.
   * Vike keeps getters in them, so every copy gets a scope of its own here.
   */
  const scopes = new WeakMap<PageContext, Scope>()
  /**
   * Hooks of the user start before the hooks of an extension. The user may set a
   * scope there, `fork({ handlers })` for example, or later through the setter.
   */
  const provided = new WeakMap<PageContext, Scope>()
  Object.defineProperty(pageContext, '_effectorOwner', {
    get() {
      return this
    },
    configurable: true,
  })
  const original = readOwner(pageContext)
  const own = pageContext.effectorScope as Scope | undefined
  if (own) provided.set(original, own)

  const findScope = (owner: PageContext) =>
    scopes.get(owner) || provided.get(owner)

  function readScope(owner: PageContext) {
    let scope = findScope(owner)
    if (!scope) {
      /** never another copy, it has the data of its own page */
      const base = findScope(original)
      scope = base ? copyScope(base) : fork()
    }
    scopes.set(owner, scope)
    return scope
  }
  define(
    pageContext,
    'effectorScope',
    function () {
      return readScope(this)
    },
    function (value) {
      const owner = readOwner(this)
      if (scopes.has(owner)) {
        throw Error(
          'effector: pageContext.effectorScope is in use already, ' +
            'set it before the first read',
        )
      }
      provided.set(owner, value)
    },
  )
  /**
   * Vike reads the names from `passToClient` when it writes them to HTML or to
   * `pageContext.json`, after all hooks and after the render to a string.
   */
  define(pageContext, '_effectorValues', function () {
    /** a hook may have filled the scope, and nobody reads it for this page */
    const isUsed = findScope(this) || findScope(original)
    return isUsed ? toClient(serialize(readScope(this))) : undefined
  })
}

function defineClientScope(pageContext: PageContext) {
  let provided = pageContext.effectorScope as Scope | undefined
  /**
   * `pageContext.json` comes after this hook and before `+guard`, `+data`,
   * `+onData` and the render. Whoever reads the scope first gets new values.
   */
  define(
    pageContext,
    'effectorScope',
    function () {
      return getClientScope(this._effectorValues, provided)
    },
    value => {
      provided = value
    },
  )
}
