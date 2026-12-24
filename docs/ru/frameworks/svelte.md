# Svelte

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
  plugins: [effector(), sveltekit()],
})
```

:::

## Сторы в компонентах

У effector нет привязок для Svelte 5 со скоупами. Хватит одного файла:

```ts
// src/lib/scope.ts
import { createWatch, scopeBind } from 'effector'
import type { EventCallable, Scope, Store } from 'effector'
import { getContext, setContext } from 'svelte'
import { createSubscriber } from 'svelte/reactivity'

const KEY = Symbol.for('effector-scope')

/** call it in the script of the root component */
export const provideScope = (scope: Scope) => setContext(KEY, scope)

export function getScope(): Scope {
  const scope = getContext<Scope | undefined>(KEY)
  if (!scope) throw Error('no effector scope: call provideScope() in a parent')
  return scope
}

/** `const count = useStore($count)`, then `count.current` */
export function useStore<T>(store: Store<T>) {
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

export const useEvent = <T>(event: EventCallable<T>) =>
  scopeBind(event, { scope: getScope() })
```

Svelte не разрешает в компонентах имена, которые начинаются с `$`, поэтому переименуйте стор при импорте. Модель взята со страницы [Серверный рендеринг](../guide/ssr.md#модель-в-примерах), лежит в `src/lib/model.ts`, и в ней есть ещё два юнита:

```ts
// src/lib/model.ts
export const inc = createEvent()

export const $count = createStore(0)

$count.on(inc, x => x + 1)
```

```svelte
<!-- src/lib/Counter.svelte -->
<script lang="ts">
  import {$count as countStore, inc} from '#lib/model.ts'
  import {useEvent, useStore} from '#lib/scope.ts'

  const count = useStore(countStore)
  const onInc = useEvent(inc)
</script>

<button onclick={() => onInc()}>{count.current}</button>
```

Без SvelteKit скоуп создаёт корневой компонент:

```svelte
<!-- src/App.svelte -->
<script lang="ts">
  import {fork} from 'effector'
  import {provideScope} from '#lib/scope.ts'
  import Counter from './lib/Counter.svelte'

  provideScope(fork())
</script>

<Counter />
```

::: tip `#lib`
`#lib/*` ведёт в `./src/lib/*`, это задаёт поле `imports` в `package.json`. В SvelteKit 3 оно уже есть. В проекте из шаблона Vite для Svelte добавьте его и поставьте `"allowImportingTsExtensions": true` в `tsconfig.app.json`.
:::

## SvelteKit

Примеры написаны для SvelteKit 3. В SvelteKit 2 тип `Handle` лежит в `@sveltejs/kit`.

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
  const id = Number(url.searchParams.get('id'))
  await allSettled(appStarted, { scope, params: { id } })
  return { values: serialize(scope) }
}
```

Компонент передаёт скоуп своим детям:

```svelte
<!-- src/lib/ScopeProvider.svelte -->
<script lang="ts">
  import type {Scope} from 'effector'
  import type {Snippet} from 'svelte'
  import {provideScope} from './scope'

  let {scope, children}: {scope: Scope; children: Snippet} = $props()
  // svelte-ignore state_referenced_locally
  provideScope(scope)
</script>

{@render children()}
```

Корневой layout создаёт новый скоуп, когда сервер прислал новые значения. Сторы, которые сервер не менял, сохраняют свои, а стор с `serialize: 'ignore'` возвращается к значению по умолчанию:

```svelte
<!-- src/routes/+layout.svelte -->
<script lang="ts">
  import {fork, serialize, type Scope} from 'effector'
  import {page} from '$app/state'
  import ScopeProvider from '#lib/ScopeProvider.svelte'

  let {children} = $props()
  let previous: Scope | undefined
  const values = $derived(page.data.values)
  const scope = $derived.by(() => {
    previous = fork({values: {...(previous && serialize(previous)), ...values}})
    return previous
  })
</script>

{#key scope}
  <ScopeProvider {scope}>{@render children()}</ScopeProvider>
{/key}
```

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
