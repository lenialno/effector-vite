type Path = (string | number)[]

/** what goes from the server to the browser */
export type ServerValues = {
  /** the result of `serialize(scope)` */
  values: Record<string, unknown>
  /** where in `values` an instance of Error was */
  errors?: Path[]
}

/**
 * Prepares values for the serializer of the framework. The one of Vike knows
 * Date, Map, Set, BigInt, RegExp and undefined, but:
 * - it turns an Error into `{}`, so a page that shows `error.message` would get
 *   another text in the browser
 * - it throws on a function, on a cycle and on an invalid Date, and Vike drops
 *   the values of all stores then
 *
 * The one of Nuxt knows more, and the project may teach it other classes. A value
 * that passes `canSend` is left as it is.
 */
export function toClient(
  source: Record<string, unknown>,
  canSend?: (value: unknown) => boolean,
): ServerValues {
  const errors: Path[] = []
  const values: Record<string, unknown> = {}
  for (const sid in source) {
    if (canSend?.(source[sid])) {
      values[sid] = source[sid]
      continue
    }
    const count = errors.length
    try {
      const value = copy(source[sid], [sid], errors, [])
      /** the serializer of Nuxt refuses `__proto__` and symbols as keys */
      if (canSend && !canSend(value)) {
        throw new NotSerializable('a key that the payload cannot hold')
      }
      values[sid] = value
    } catch (error) {
      /** `toJSON` and getters of the project may throw anything */
      const reason =
        error instanceof NotSerializable
          ? `it has ${error.message}`
          : `of an error: ${error}`
      console.error(
        `effector: a store with sid "${sid}" is not sent to the browser, ` +
          `because ${reason}. Set "serialize" in its config`,
      )
      /** paths inside of a dropped store */
      errors.length = count
    }
  }
  return errors.length > 0 ? { values, errors } : { values }
}

class NotSerializable extends Error {}

/** in ofetch they are getters, and a list of own fields does not have them */
const ERROR_FIELDS = [
  'code',
  'status',
  'statusCode',
  'statusText',
  'statusMessage',
  'data',
]
const RESPONSE_FIELDS = ['status', 'statusText', 'data']
/**
 * A stack trace is not for the browser, `cause` may hold anything. In the rest
 * axios, ky and ofetch keep functions and headers of the request.
 */
const PRIVATE_FIELDS = [
  'stack',
  'cause',
  'request',
  'config',
  'options',
  'response',
]

function copyError(
  error: Error & { response?: unknown },
  path: Path,
  errors: Path[],
  parents: unknown[],
) {
  /** a field that cannot be sent is left out, and the store stays */
  function take(source: any, keys: string[], target: object, path: Path) {
    for (const key of keys) {
      const count = errors.length
      try {
        const value = copy(source[key], [...path, key], errors, parents)
        if (value !== undefined) Object.assign(target, { [key]: value })
      } catch {
        errors.length = count
      }
    }
  }
  const result: Record<string, unknown> = {}
  const own = Object.keys(error).filter(key => !PRIVATE_FIELDS.includes(key))
  take(error, [...new Set([...own, ...ERROR_FIELDS])], result, path)
  if (typeof error.response === 'object' && error.response) {
    result.response = {}
    const inner = [...path, 'response']
    take(error.response, RESPONSE_FIELDS, result.response as object, inner)
  }
  return { ...result, name: error.name, message: error.message }
}

/** returns the same object when there is nothing to replace in it */
function copy(
  value: unknown,
  path: Path,
  errors: Path[],
  parents: unknown[],
): unknown {
  if (typeof value === 'function' || typeof value === 'symbol') {
    throw new NotSerializable(`a ${typeof value}`)
  }
  if (typeof value !== 'object' || value === null) return value
  if (parents.includes(value)) throw new NotSerializable('a cycle')
  const inner = [...parents, value]
  if (value instanceof Error) {
    errors.push(path)
    return copyError(value, path, errors, inner)
  }
  if (Array.isArray(value)) {
    let result = value
    value.forEach((item, index) => {
      const next = copy(item, [...path, index], errors, inner)
      if (next === item) return
      if (result === value) result = [...value]
      result[index] = next
    })
    return result
  }
  if (value instanceof Map || value instanceof Set) {
    /** an Error inside of them becomes a plain object */
    const entries = [...value].map(item => copy(item, path, [], inner))
    return value instanceof Map
      ? new Map(entries as [unknown, unknown][])
      : new Set(entries)
  }
  if (value instanceof Date) {
    if (Number.isNaN(+value)) throw new NotSerializable('an invalid Date')
    return value
  }
  /** the serializer writes them itself */
  if (value instanceof RegExp || ArrayBuffer.isView(value)) return value
  /** the serializer does not call the method, unlike JSON */
  if ('toJSON' in value && typeof value.toJSON === 'function') {
    return copy(value.toJSON(), path, errors, inner)
  }
  /** a plain object or an object of a class, which becomes a plain one */
  return copyFields(value as Record<string, unknown>, path, errors, inner)
}

function copyFields(
  value: Record<string, unknown>,
  path: Path,
  errors: Path[],
  parents: unknown[],
) {
  const prototype = Object.getPrototypeOf(value)
  /** an instance of a class is not a plain object for the serializer of Nuxt */
  let result =
    prototype && prototype !== Object.prototype ? { ...value } : value
  for (const key of Object.keys(value)) {
    const next = copy(value[key], [...path, key], errors, parents)
    if (next === value[key]) continue
    if (result === value) result = { ...value }
    result[key] = next
  }
  return result
}

/** puts instances of Error back */
export function fromServer({ values, errors = [] }: ServerValues) {
  /** an inner error goes first */
  for (const path of [...errors].reverse()) {
    let owner: any = values
    for (const key of path.slice(0, -1)) owner = owner[key]
    const last = path[path.length - 1]
    const { name, message, ...rest } = owner[last]
    const error = Object.assign(new Error(message), rest)
    /** `name` is not enumerable, the same as in a class of errors */
    Object.defineProperty(error, 'name', {
      value: name,
      writable: true,
      configurable: true,
    })
    owner[last] = error
  }
  return values
}
