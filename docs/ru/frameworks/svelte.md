---
description: 'effector в Svelte 5 и SvelteKit на Vite 8: сторы в компонентах со скоупом и значения сторов с сервера в браузере.'
---

# Svelte

Добавьте плагин, и юниты получат sid и имена, и в файлах `.ts`, и в скриптах компонентов. У effector нет привязок для Svelte 5 со скоупами, поэтому компоненты читают сторы через один файл, он ниже. Для SvelteKit нужно ещё несколько файлов, и тогда значения сторов попадают с сервера в браузер.

::: code-group

```ts [Svelte]
import effector from '@lenialno/effector-vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [effector(), svelte()],
})
```

```ts [SvelteKit]
import effector from '@lenialno/effector-vite'
import { sveltekit } from '@sveltejs/kit/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  // сохраните опции, которые есть у sveltekit() в вашем проекте
  plugins: [effector(), sveltekit()],
})
```

:::

Поставьте и сам effector:

::: code-group

```bash [npm]
npm install effector
```

```bash [pnpm]
pnpm add effector
```

```bash [yarn]
yarn add effector
```

```bash [bun]
bun add effector
```

:::

## Сторы в компонентах

Этот файл передаёт скоуп компонентам, читает в нём сторы и вызывает события:

```ts
// src/lib/scope.ts
import { createWatch, scopeBind } from 'effector'
import type { EventCallable, Scope, Store } from 'effector'
import { getContext, setContext } from 'svelte'
import { createSubscriber } from 'svelte/reactivity'

const SCOPE_KEY = Symbol.for('effector-scope')

/** call it in the script of the root component */
export const provideScope = (scope: Scope) => setContext(SCOPE_KEY, scope)

export function getScope(): Scope {
  const scope = getContext<Scope | undefined>(SCOPE_KEY)
  if (!scope) throw Error('no effector scope: call provideScope() in a parent')
  return scope
}

/** `const count = useStore($count)`, then `count.current` */
export function useStore<Value>(store: Store<Value>) {
  const scope = getScope()
  const subscribe = createSubscriber(update =>
    createWatch({ unit: store, scope, fn: update }),
  )
  return {
    get current() {
      subscribe()
      return scope.getState(store)
    },
  }
}

export const useEvent = <Payload>(event: EventCallable<Payload>) =>
  scopeBind(event, { scope: getScope() })
```

Svelte не разрешает имена, которые начинаются с `$`, в компонентах и в файлах `.svelte.ts`. Держите модели в файлах `.ts` и переименуйте стор при импорте. Модель взята со страницы [Серверный рендеринг](../guide/ssr.md#модель-в-примерах), лежит в `src/lib/model.ts`, и в ней есть ещё два юнита:

```ts
// src/lib/model.ts
export const increment = createEvent()

export const $count = createStore(0)

$count.on(increment, count => count + 1)
```

```svelte
<!-- src/lib/Counter.svelte -->
<script lang="ts">
  import { $count as countStore, increment } from '#lib/model.ts'
  import { useEvent, useStore } from '#lib/scope.ts'

  const count = useStore(countStore)
  const onIncrement = useEvent(increment)
</script>

<button onclick={() => onIncrement()}>{count.current}</button>
```

Без SvelteKit скоуп создаёт корневой компонент:

```svelte
<!-- src/App.svelte -->
<script lang="ts">
  import { fork } from 'effector'
  import { provideScope } from '#lib/scope.ts'
  import Counter from './lib/Counter.svelte'

  provideScope(fork())
</script>

<Counter />
```

::: tip `#lib`
`#lib/*` ведёт в `./src/lib/*`, это задаёт поле `imports` в `package.json`. В SvelteKit 3 оно уже есть. В проекте из шаблона Vite для Svelte добавьте его и поставьте `"allowImportingTsExtensions": true` в `tsconfig.app.json`.
:::

## SvelteKit

Примеры написаны для SvelteKit 3. В SvelteKit 2 пишите `$lib/model` вместо `#lib/model.ts`, так же с другими файлами, а тип `Handle` берите из `@sveltejs/kit`.

Файл `src/lib/scope.ts` из примера выше нужен и здесь. Хук создаёт скоуп на каждый запрос:

```ts
// src/hooks.server.ts
import type { Handle } from '@sveltejs/kit/hooks'
import { fork } from 'effector'

export const handle: Handle = ({ event, resolve }) => {
  event.locals.scope = fork()
  return resolve(event)
}
```

```ts
// src/routes/+layout.server.ts
import { allSettled, serialize } from 'effector'
import { appStarted } from '#lib/model.ts'

export async function load({ url, locals: { scope } }) {
  const id = url.searchParams.get('id')
  if (id) await allSettled(appStarted, { scope, params: { id: Number(id) } })
  return { values: serialize(scope) }
}
```

Если на сайте есть пререндеренные страницы, сборка остановится на `url.searchParams` в layout. Перенесите эту загрузку в `+page.server.ts` страницы, которая читает `id`, как в разделе [Данные одной страницы](#данные-одной-страницы), а в layout оставьте только `return { values: serialize(scope) }`.

Компонент передаёт скоуп своим детям:

```svelte
<!-- src/lib/ScopeProvider.svelte -->
<script lang="ts">
  import type { Scope } from 'effector'
  import type { Snippet } from 'svelte'
  import { provideScope } from './scope'

  let { scope, children }: { scope: Scope; children: Snippet } = $props()
  // svelte-ignore state_referenced_locally
  provideScope(scope)
</script>

{@render children()}
```

Корневой layout создаёт новый скоуп, когда сервер прислал новые значения. Сторы, которые сервер не менял, сохраняют свои, а стор с `serialize: 'ignore'` возвращается к значению по умолчанию:

```svelte
<!-- src/routes/+layout.svelte -->
<script lang="ts">
  import { fork, serialize, type Scope } from 'effector'
  import { page } from '$app/state'
  import ScopeProvider from '#lib/ScopeProvider.svelte'

  let { data, children } = $props()
  let previous: Scope | undefined
  const applied = new WeakSet<object>()
  const values = $derived(page.data.values)
  const scope = $derived.by(() => {
    // эти значения старше тех, что на странице
    if (previous && (!values || applied.has(values))) return previous
    for (const item of [values, data.values]) if (item) applied.add(item)
    previous = fork({
      values: { ...(previous && serialize(previous)), ...values },
    })
    return previous
  })
</script>

{#key scope}
  <ScopeProvider {scope}>{@render children()}</ScopeProvider>
{/key}
```

С новым скоупом компоненты внутри layout создаются заново, поэтому введённый в поля текст пропадает. Если запрос из браузера ещё не закончился, его ответ в новый скоуп не попадёт.

Для TypeScript опишите скоуп:

```ts
// src/app.d.ts
import type { Scope } from 'effector'

declare global {
  namespace App {
    interface Locals {
      scope: Scope
    }
  }
}

export {}
```

### Данные одной страницы

SvelteKit выполняет `load` у layout и у страницы одновременно, и layout сериализует скоуп раньше, чем страница заполнит свои сторы. Поэтому страница, которая заполняет сторы, тоже возвращает `values`. Они заменяют `values` из layout, а `await parent()` нужен, чтобы в них попали и его сторы. Из-за него `load` у layout выполняется заново при каждом переходе на эту страницу:

```ts
// src/routes/items/[id]/+page.server.ts
import { allSettled, serialize } from 'effector'
import { loadItemFx } from '#lib/model.ts'

export async function load({ params, parent, locals: { scope } }) {
  await parent()
  await allSettled(loadItemFx, { scope, params: Number(params.id) })
  return { values: serialize(scope) }
}
```

При переходе на страницу без своего `load` запроса к серверу обычно нет, и в сторах остаются значения прошлой страницы. Layout из примера выполнится снова, только если в адресе изменится `id`. Если это не подходит, верните `values` и из этой страницы и передайте сторы в `fork`, как в разделе [Стор со значением по умолчанию](#стор-со-значением-по-умолчанию). Или сбросьте сторы событием.

### Стор со значением по умолчанию

Стор, которому сервер оставил значение по умолчанию, не отправляется, и страница сохраняет прежнее значение: старый элемент по адресу, где элемента нет, или старого пользователя после выхода из аккаунта. Передайте стор в `fork` в файле `src/hooks.server.ts`, и его значение будет в каждом ответе сервера:

```ts
event.locals.scope = fork({ values: [[$item, null]] })
```

Хук выполняется и для пререндеренных страниц. Если такая страница возвращает `values`, переход на неё очищает пользователя в браузере. Чтобы он остался, напишите `fork(building ? {} : { values: [[$user, null]] })`, где `building` из `$app/env`. В SvelteKit 2 он лежит в `$app/environment`.

При выходе дождитесь, пока сервер закончит сессию, и загрузите страницу целиком через `location.assign('/')`. Если запрос ещё не закончился, страница может снова показать прошлого пользователя.

Чтобы остаться на странице, после ответа вызовите событие, которое сбрасывает сторы, и сразу за ним `invalidateAll()` из `$app/navigation`. Одного события мало: SvelteKit загружает страницу, когда курсор над ссылкой, и в ней может остаться прошлый пользователь.

Какие сторы нельзя отправлять: [Что уходит в браузер](../guide/ssr.md#что-уходит-в-браузер). В SvelteKit `Date`, `Map`, `Set`, `URL` и `BigInt` отправляются как есть. Если в сторе лежит `Error`, функция или экземпляр другого класса, страница ответит 500. Задайте такому стору `serialize: 'ignore'` или `serialize: { write, read }`.
