import { parse } from '@brillout/json-serializer/parse'
import { stringify } from '@brillout/json-serializer/stringify'
import {
  allSettled,
  combine,
  createEffect,
  createEvent,
  createStore,
  createWatch,
  fork,
  sample,
  serialize,
} from 'effector'
import type { Scope, Store, StoreWritable } from 'effector'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import manifest from '../package.json'
import react from '../src/vike/react/+config'
import solid from '../src/vike/solid/+config'
import vue from '../src/vike/vue/+config'
import { getScope } from '../src/vike'
import { onCreatePageContext } from '../src/vike/onCreatePageContext'
import { onAfterRenderHtml } from '../src/vike/react/onAfterRenderHtml'
import { installScope } from '../src/vike/vue/installScope'
import { fromServer, toClient } from '../src/scope/values'

const set = createEvent<number>()
const $first = createStore(0, { sid: 'first' }).on(set, (_, value) => value)
const $second = createStore(0, { sid: 'second' }).on(set, (_, value) => value)
const $sum = combine($first, $second, (first, second) => first + second)
const $text = $sum.map(sum => `sum ${sum}`)
const $changes = createStore(0, { sid: 'changes' })
sample({
  clock: $first,
  source: $changes,
  fn: count => count + 1,
  target: $changes,
})
const serializeDate = {
  write: (date: Date) => +date,
  read: (time: number) => new Date(time),
}
const $date = createStore(new Date(0), {
  sid: 'date',
  serialize: serializeDate,
})
const $local = createStore('local', { sid: 'local', serialize: 'ignore' })
const setLocal = createEvent<string>()
$local.on(setLocal, (_, value) => value)
const requestFx = createEffect(() => 'real')

let client: typeof import('../src/vike/clientScope')

/** a page is opened, and its scope lives as long as the page */
beforeEach(async () => {
  vi.resetModules()
  client = await import('../src/vike/clientScope')
})
afterEach(() => {
  vi.restoreAllMocks()
})

test('the browser has one scope and takes new values into it', async () => {
  const scope = client.getClientScope({ values: { first: 1 } })
  expect(scope.getState($text)).toBe('sum 1')
  expect(scope.getState($local)).toBe('local')
  await allSettled(set, { scope, params: 5 })

  const next = client.getClientScope({
    values: { first: 7, date: 1000, local: 'server', unknown: 1 },
  })

  expect(next).toBe(scope)
  expect(scope.getState($first)).toBe(7)
  /** the server did not send it, so it is a state of the browser */
  expect(scope.getState($second)).toBe(5)
  expect(scope.getState($text)).toBe('sum 12')
  /** it was not read before */
  expect(scope.getState($date)).toEqual(new Date(1000))
  /** `sample` reacts to changes of the user and not to a navigation */
  expect(scope.getState($changes)).toBe(1)
  expect(serialize(scope)).toMatchObject({ first: 7, second: 5 })
})

test('values of one answer are taken once', async () => {
  const data = { values: { first: 1 } }
  const scope = client.getClientScope(data)
  await allSettled(set, { scope, params: 5 })

  client.getClientScope(data)
  client.getClientScope()

  expect(scope.getState($first)).toBe(5)
})

/** the project replaces handlers in the browser, in tests for example */
test('the first scope of the user is the scope of the tab', async () => {
  const provided = fork({
    values: [[$second, 4]],
    handlers: [[requestFx, () => 'mock']],
  })
  provided.getState($first)

  const scope = client.getClientScope(
    { values: { first: 1, second: 2 } },
    provided,
  )
  client.getClientScope({ values: { date: 1000 } }, fork())

  expect(scope).toBe(provided)
  expect(scope.getState($text)).toBe('sum 3')
  expect(scope.getState($date)).toEqual(new Date(1000))
  expect(await allSettled(requestFx, { scope })).toMatchObject({
    value: 'mock',
  })
})

test('a store that was read takes a value through serialize.read', () => {
  const scope = client.getClientScope()
  expect(scope.getState($date)).toEqual(new Date(0))

  client.getClientScope({ values: { date: 1000 } })

  expect(scope.getState($date)).toEqual(new Date(1000))
})

test('components are notified after the render', () => {
  const scope = client.getClientScope({ values: { first: 1 } })
  const seen: unknown[] = []
  /** a component reads a store and then watches it */
  for (const unit of [$first, $second, $text] as Store<any>[]) {
    scope.getState(unit)
    createWatch({ unit, scope, fn: value => seen.push(value) })
  }
  client.getClientScope({ values: { first: 7 } })
  expect(seen).toEqual([])

  client.notifyComponents()
  expect(seen).toHaveLength(2)
  expect(seen).toEqual(expect.arrayContaining([7, 'sum 7']))

  client.notifyComponents()
  expect(seen).toHaveLength(2)
})

/** vike-solid keeps pageContext in a store, which wraps plain objects */
test('Solid does not make a proxy of the scope', async () => {
  const { createStore, unwrap } = await import('solid-js/store')
  const scope = client.getClientScope()
  const [pageContext] = createStore({ scope })

  expect(pageContext.scope).toBe(unwrap(pageContext).scope)
})

/** the way a value goes through the serializer of Vike */
const send = (values: Record<string, unknown>) =>
  fromServer(parse(stringify(toClient(values))) as any)

test('errors stay errors', () => {
  class ApiError extends Error {
    name = 'ApiError'
    code = 404
  }
  const cause = new Error('password of the database')
  const values = send({
    error: new ApiError('not found'),
    nested: { list: [1, { error: new TypeError('inner', { cause }) }] },
    outer: Object.assign(new Error('outer'), { inner: new Error('inner') }),
    plain: { id: 1 },
  }) as any

  expect(values.error).toBeInstanceOf(Error)
  expect(String(values.error)).toBe('ApiError: not found')
  expect(values.error.code).toBe(404)
  expect(String(values.nested.list[1].error)).toBe('TypeError: inner')
  expect(values.nested.list[1].error.cause).toBeUndefined()
  expect(values.outer.inner).toBeInstanceOf(Error)
  expect(values.plain).toEqual({ id: 1 })
})

/**
 * axios keeps functions in `config`, ky has the status only in `response`, and
 * fields of ofetch are getters of the class.
 */
test('errors of HTTP clients keep the status and the answer', () => {
  const headers = { authorization: 'token' }
  class FetchError extends Error {
    get status() {
      return 404
    }
    get data() {
      return { reason: 'gone' }
    }
    get statusText(): string {
      throw Error('no answer')
    }
  }
  const response = { status: 404, data: { id: 1 }, headers, json() {} }
  const values = send({
    axios: Object.assign(new Error('axios'), {
      code: 'ERR',
      isAxiosError: true,
      config: { headers, adapter() {} },
      request: { headers },
      response,
      toJSON() {},
    }),
    ky: Object.assign(new Error('ky'), { response, options: { headers } }),
    ofetch: new FetchError('ofetch'),
  }) as any

  expect({ ...values.axios }).toEqual({
    code: 'ERR',
    isAxiosError: true,
    response: { status: 404, data: { id: 1 } },
  })
  expect({ ...values.ky }).toEqual({
    response: { status: 404, data: { id: 1 } },
  })
  expect({ ...values.ofetch }).toEqual({
    status: 404,
    data: { reason: 'gone' },
  })
})

test('values that the serializer of Vike knows', () => {
  const values = {
    date: new Date(3),
    map: new Map([['key', new Set([1])]]),
    nothing: undefined,
    pattern: /a/g,
    text: '</script>',
  }

  expect(send(values)).toEqual(values)
  expect(send({ url: new URL('http://a.b/c') })).toEqual({
    url: 'http://a.b/c',
  })
})

/** Vike would drop the values of all stores */
test('a value that cannot be sent is left out with a message', () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  const cycle: Record<string, unknown> = {}
  cycle.self = cycle
  const values = send({
    before: new Error('before'),
    handler: { error: new Error('dropped'), onClick() {} },
    symbol: Symbol('a'),
    cycle,
    date: new Date('x'),
    after: 1,
  })

  expect(Object.keys(values)).toEqual(['before', 'after'])
  expect(values.before).toBeInstanceOf(Error)
  expect(log.mock.calls.map(([message]) => message)).toEqual([
    expect.stringContaining('"handler" is not sent to the browser'),
    expect.stringContaining('a symbol'),
    expect.stringContaining('a cycle'),
    expect.stringContaining('an invalid Date'),
  ])
})

test('a value that throws or that the serializer refuses', () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  const values = {
    lazy: {
      toJSON() {
        throw Error('not loaded')
      },
    },
    marked: { id: 1, [Symbol('meta')]: 1 },
    after: 1,
  }

  expect(toClient(values)).toEqual({
    values: { marked: values.marked, after: 1 },
  })
  const canSend = (value: unknown) => typeof value === 'number'
  expect(toClient(values, canSend)).toEqual({ values: { after: 1 } })
  expect(log.mock.calls.map(([message]) => message)).toEqual([
    expect.stringContaining('"lazy" is not sent to the browser'),
    expect.stringContaining('not loaded'),
    expect.stringContaining('"marked" is not sent to the browser'),
  ])
})

test('the source is left as is', () => {
  const error = new Error('a')
  const source = { list: [error], map: { error }, same: { id: 1 } }
  const { values } = toClient(source)

  expect(source.list[0]).toBe(error)
  expect(source.map.error).toBe(error)
  expect(values.same).toBe(source.same)
})

/** Vike gives such a proxy to hooks, a new one for every kind of them */
const asProxy = (pageContext: any): any =>
  new Proxy(pageContext, { get: (target, name) => target[name] })
/** the way Vike keeps getters in the copies of `+onPrerenderStart` */
const copyOf = (pageContext: any): any =>
  Object.defineProperties({}, Object.getOwnPropertyDescriptors(pageContext))

test('every request has a scope of its own', async () => {
  const [first, second] = [{}, {}] as any[]
  onCreatePageContext(first)
  onCreatePageContext(second)
  await allSettled(set, { scope: first.effectorScope, params: 5 })

  expect(first._effectorValues.values).toMatchObject({ first: 5 })
  expect(second.effectorScope.getState($first)).toBe(0)
  expect(second.effectorScope).toBe(second.effectorScope)
})

test('a page that does not use the scope sends nothing', () => {
  const pageContext: any = {}
  onCreatePageContext(pageContext)

  expect(pageContext._effectorValues).toBeUndefined()
})

test('a scope of the user is taken', () => {
  const [effectorScope, later] = [fork(), fork()]
  const pageContext: any = { effectorScope }
  onCreatePageContext(asProxy(pageContext))
  const proxy = asProxy(pageContext)
  proxy.effectorScope = later

  expect(pageContext.effectorScope).toBe(later)
  /** its values would be lost */
  expect(() => (proxy.effectorScope = effectorScope)).toThrow(
    'set it before the first read',
  )
})

/** a page that has no `+data` and reads no scope still sends the values */
test.each<[string, (pageContext: any, scope: Scope) => Promise<void>]>([
  [
    'set in a hook of the project',
    async (pageContext, scope) => {
      asProxy(pageContext).effectorScope = scope
      await allSettled(set, { scope, params: 5 })
      onCreatePageContext(asProxy(pageContext))
    },
  ],
  [
    'read by the hook that has set it',
    async (pageContext, scope) => {
      const proxy = asProxy(pageContext)
      proxy.effectorScope = scope
      await allSettled(set, { scope: proxy.effectorScope, params: 5 })
      onCreatePageContext(asProxy(pageContext))
    },
  ],
  [
    'given to renderPage',
    async (pageContext, scope) => {
      Object.assign(pageContext, { effectorScope: scope })
      onCreatePageContext(asProxy(pageContext))
      await allSettled(set, { scope, params: 5 })
    },
  ],
  [
    'set after the hook of the extension',
    async (pageContext, scope) => {
      onCreatePageContext(asProxy(pageContext))
      asProxy(pageContext).effectorScope = scope
      await allSettled(set, { scope, params: 5 })
    },
  ],
])('values of a scope that nobody has read: %s', async (_, prepare) => {
  const pageContext: any = {}
  await prepare(pageContext, fork())

  expect(pageContext._effectorValues.values).toMatchObject({ first: 5 })
})

/** one page for every locale, and only the original page knows the scope */
test.each([false, true])(
  'copies send values that nobody has read, getScope: %s',
  async isHookUsed => {
    const pageContext: any = isHookUsed ? {} : { effectorScope: fork() }
    const scope = isHookUsed
      ? getScope(asProxy(pageContext))
      : pageContext.effectorScope
    onCreatePageContext(asProxy(pageContext))
    await allSettled(set, { scope, params: 5 })
    const [first, second] = [copyOf(pageContext), copyOf(pageContext)]
    asProxy(second).effectorScope = fork({ values: [[$first, 7]] })

    expect(first._effectorValues.values).toMatchObject({ first: 5 })
    expect(second._effectorValues.values).toEqual({ first: 7 })
  },
)

/** Vike starts the hook of the project before the hook of the extension */
test.each([false, true])('getScope, isClientSide: %s', isClientSide => {
  const pageContext: any = { isClientSide }
  const scope = getScope(pageContext)
  onCreatePageContext(pageContext)

  expect(pageContext.effectorScope).toBe(scope)
  expect(getScope(pageContext)).toBe(scope)
})

/** `+onPrerenderStart` makes a copy for every locale, with getters in it */
test('a copy of pageContext gets a copy of the scope', async () => {
  const pageContext: any = {}
  onCreatePageContext(pageContext)
  await allSettled(set, { scope: pageContext.effectorScope, params: 5 })
  const copy = Object.defineProperties(
    {},
    Object.getOwnPropertyDescriptors(pageContext),
  ) as any

  expect(copy.effectorScope).not.toBe(pageContext.effectorScope)
  expect(copy.effectorScope.getState($first)).toBe(5)
})

test('the copy has handlers and values that are not sent', async () => {
  const effectorScope = fork({ handlers: [[requestFx, () => 'mock']] })
  await allSettled(setLocal, { scope: effectorScope, params: 'secret' })
  const pageContext: any = { effectorScope }
  onCreatePageContext(pageContext)
  getScope(pageContext)
  const copy = Object.defineProperties(
    {},
    Object.getOwnPropertyDescriptors(pageContext),
  ) as any
  const scope = copy.effectorScope

  expect(copy._effectorValues.values).not.toHaveProperty('local')
  expect(scope.getState($local)).toBe('secret')
  expect(copy._effectorValues.values).not.toHaveProperty('local')
  expect(await allSettled(requestFx, { scope })).toMatchObject({
    value: 'mock',
  })
})

/** pages of locales are prerendered at the same time */
test.each([false, true])(
  'copies do not share values, getScope: %s',
  async isHookUsed => {
    const pageContext: any = {}
    if (isHookUsed) {
      const scope = getScope(asProxy(pageContext))
      await allSettled(setLocal, { scope, params: 'from the hook' })
    }
    onCreatePageContext(asProxy(pageContext))
    const [first, second] = [copyOf(pageContext), copyOf(pageContext)]
    await allSettled(set, { scope: first.effectorScope, params: 5 })

    expect(second.effectorScope.getState($first)).toBe(0)
    expect(second.effectorScope.getState($local)).toBe(
      isHookUsed ? 'from the hook' : 'local',
    )
  },
)

test('every copy may have a scope of the user', () => {
  const pageContext: any = { effectorScope: fork({ values: [[$first, 1]] }) }
  onCreatePageContext(asProxy(pageContext))
  const copies = [2, 3, 4].map(() => copyOf(pageContext))
  asProxy(copies[0]).effectorScope = fork({ values: [[$first, 2]] })
  asProxy(copies[1]).effectorScope = fork({ values: [[$first, 3]] })

  const read = () => copies.map(copy => copy.effectorScope.getState($first))
  expect(read()).toEqual([2, 3, 1])
  expect(() => (asProxy(copies[0]).effectorScope = fork())).toThrow('in use')
  expect(read()).toEqual([2, 3, 1])
})

/** nobody has read these stores before the copy is made */
test('a copy has the values that were given to fork', () => {
  const $noSid = createStore('none', { serialize: 'ignore' })
  const list = {
    write: (map: Map<string, number>) => Object.fromEntries(map),
    read: (record: Record<string, number>) => new Map(Object.entries(record)),
  }
  const $map = createStore(new Map<string, number>(), {
    sid: 'map',
    serialize: list,
  })
  const values: [StoreWritable<any>, any][] = [
    [$local, 'secret'],
    [$noSid, 'value'],
    [$map, new Map([['key', 1]])],
    [$first, 4],
  ]
  const pageContext: any = { effectorScope: fork({ values }) }
  onCreatePageContext(asProxy(pageContext))

  for (const copy of [copyOf(pageContext), copyOf(pageContext)]) {
    const scope = copy.effectorScope
    expect(copy._effectorValues.values).not.toHaveProperty('local')
    for (const [store, value] of values) {
      expect(scope.getState(store)).toEqual(value)
    }
    expect(scope.getState($sum)).toBe(4)
    expect(copy._effectorValues.values).not.toHaveProperty('local')
  }
})

test('a call that is still running is not pending in a copy', async () => {
  const waitFx = createEffect(() => new Promise<void>(done => setTimeout(done)))
  const pageContext: any = {}
  const scope = getScope(asProxy(pageContext))
  const call = allSettled(waitFx, { scope })
  const copy = copyOf(pageContext).effectorScope

  expect(scope.getState(waitFx.pending)).toBe(true)
  expect(copy.getState(waitFx.pending)).toBe(false)
  await call
  await allSettled(waitFx, { scope: copy })
  expect(copy.getState(waitFx.inFlight)).toBe(0)
})

test('a changed store of a copy goes through serialize.write', async () => {
  const setDate = createEvent<Date>()
  $date.on(setDate, (_, value) => value)
  const pageContext: any = {}
  await allSettled(setDate, {
    scope: getScope(asProxy(pageContext)),
    params: new Date(7),
  })
  const copy = copyOf(pageContext)

  expect(copy.effectorScope.getState($date)).toEqual(new Date(7))
  expect(copy._effectorValues.values).toEqual({ date: 7 })
})

/** vike-react renders the head without `Wrapper` */
test('useUnit reads the scope in the head of React', async () => {
  const { createContext, createElement, isValidElement, useContext } =
    await import('react')
  const { renderToStaticMarkup } = await import('react-dom/server')
  const { useUnit } = await import('effector-react')
  const Meta = () => createElement('meta', { name: String(useUnit($first)) })
  const Page = createContext('')
  const WithPage = () =>
    createElement('meta', { name: `${useContext(Page)}${useUnit($first)}` })
  /** `<Head>` with two children */
  const list = [
    createElement(Meta, { key: 1 }),
    createElement(Meta, { key: 2 }),
  ]
  const config = { Head: [Meta, createElement(Meta), null, undefined] }
  const pageContext: any = {
    config,
    _configViaHook: { Head: [Meta, list, WithPage] },
  }
  onCreatePageContext(pageContext)
  await allSettled(set, { scope: pageContext.effectorScope, params: 5 })

  onAfterRenderHtml(pageContext)

  const [first, second, ...empty] = pageContext.config.Head
  /** vike-react gives its context to a component and not to an element */
  const render = (head: any) =>
    renderToStaticMarkup(
      isValidElement(head) || Array.isArray(head)
        ? head
        : createElement(Page.Provider, { value: '/a' }, createElement(head)),
    )
  const added = pageContext._configViaHook.Head
  expect([first, second, ...added].map(render)).toEqual([
    '<meta name="5"/>',
    '<meta name="5"/>',
    '<meta name="5"/>',
    '<meta name="5"/><meta name="5"/>',
    '<meta name="/a5"/>',
  ])
  expect(empty).toEqual([null, undefined])
  /** Vike has one config for all requests */
  expect(config.Head[0]).toBe(Meta)
  expect(() => onAfterRenderHtml({ config: {} } as any)).not.toThrow()
})

/** a page without the extension may have created the app of Vue */
test('the app of Vue gets the scope once', () => {
  const app: any = { use: vi.fn() }
  const pageContext: any = { app, effectorScope: fork() }
  installScope(pageContext)
  installScope(pageContext)
  installScope({} as any)

  expect(app.use).toHaveBeenCalledTimes(1)
})

test('in the browser the scope takes values that come after the hook', () => {
  const pageContext: any = { isClientSide: true }
  onCreatePageContext(pageContext)
  pageContext._effectorValues = { values: { first: 3 } }

  expect(pageContext.effectorScope.getState($first)).toBe(3)
})

test.each([react, vue, solid])('files of $name are exported', config => {
  const names = Object.values(config)
    .filter(value => String(value).startsWith('import:'))
    .map(value => String(value).split(':')[1])
  names.push(`${config.name}/config`)

  expect(names.length).toBeGreaterThan(2)
  for (const name of names) {
    expect(manifest.exports).toHaveProperty([name.replace(manifest.name, '.')])
  }
})
