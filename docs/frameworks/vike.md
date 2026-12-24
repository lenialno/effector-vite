---
description: 'The Vike extension makes an effector scope for every request in vike-react, vike-vue and vike-solid and sends its values to the browser.'
---

# Vike

Stores that the server has filled keep their values in the browser, and you only load the data. The extension does the rest: it creates a scope for every request, provides it to components and sends its values to the browser.

There is one for `vike-react` 0.6, `vike-vue` 0.9 and `vike-solid` 0.8 or newer, all with `vike` 0.5 or newer.

## Install

The server imports the extension at run time, so it goes to `dependencies`, without `-D`:

::: code-group

```bash [npm]
npm install @lenialno/effector-vite
```

```bash [pnpm]
pnpm add @lenialno/effector-vite
```

```bash [yarn]
yarn add @lenialno/effector-vite
```

```bash [bun]
bun add @lenialno/effector-vite
```

:::

Bindings are taken from `effector-react`, `effector-vue` or `effector-solid`. Install the one you need.

::: code-group

```ts [vite.config.ts, React]
import effector from '@lenialno/effector-vite'
import react from '@vitejs/plugin-react'
import vike from 'vike/plugin'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [effector(), vike(), react()],
})
```

```ts [vite.config.ts, Vue]
import effector from '@lenialno/effector-vite'
import vue from '@vitejs/plugin-vue'
import vike from 'vike/plugin'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [effector(), vike(), vue()],
})
```

```ts [vite.config.ts, Solid]
import effector from '@lenialno/effector-vite'
import solid from 'vike-solid/vite'
import vike from 'vike/plugin'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [effector(), vike(), solid()],
})
```

:::

::: code-group

```ts [+config.ts, React]
// pages/+config.ts
import type { Config } from 'vike/types'
import vikeReact from 'vike-react/config'
import vikeEffector from '@lenialno/effector-vite/vike/react/config'

export default {
  extends: [vikeReact, vikeEffector],
} satisfies Config
```

```ts [+config.ts, Vue]
// pages/+config.ts
import type { Config } from 'vike/types'
import vikeVue from 'vike-vue/config'
import vikeEffector from '@lenialno/effector-vite/vike/vue/config'

export default {
  extends: [vikeVue, vikeEffector],
} satisfies Config
```

```ts [+config.ts, Solid]
// pages/+config.ts
import type { Config } from 'vike/types'
import vikeSolid from 'vike-solid/config'
import vikeEffector from '@lenialno/effector-vite/vike/solid/config'

export default {
  extends: [vikeSolid, vikeEffector],
} satisfies Config
```

:::

Put the extension in the root config. With `vike-vue` a layout that is already on the page gets no scope from a config of a single page.

## Load data on the server

The scope is `pageContext.effectorScope`:

```ts
// pages/item/@id/+data.ts
import { allSettled } from 'effector'
import type { PageContextServer } from 'vike/types'
import { loadItemFx } from '../../../model'

export async function data(pageContext: PageContextServer) {
  await allSettled(loadItemFx, {
    scope: pageContext.effectorScope,
    params: Number(pageContext.routeParams.id),
  })
}
```

Components call `useUnit` as usual. In the browser there is one scope for the whole visit. On navigation it takes the stores that the server changed and keeps the rest.

## `+onCreatePageContext`

This hook of the project runs before the extension. Call `getScope` there. In the example `sessionOpened` is `createEvent<string | undefined>()` from the model:

```ts
// pages/+onCreatePageContext.server.ts
import { getScope } from '@lenialno/effector-vite/vike'
import { allSettled } from 'effector'
import type { PageContextServer } from 'vike/types'
import { sessionOpened } from '../model'

export async function onCreatePageContext(pageContext: PageContextServer) {
  await allSettled(sessionOpened, {
    scope: getScope(pageContext),
    params: pageContext.headers?.cookie,
  })
}
```

The event only passes the cookie on. If a store keeps it, set `serialize: 'ignore'` for this store, or an `HttpOnly` cookie gets into the page.

With this file Vike asks the server for `pageContext.json` on every navigation, also for pages without `+data`.

To replace handlers, set your own scope there, before anything reads it:

```ts
pageContext.effectorScope = fork({ handlers: [[loadItemFx, mock]] })
```

In the browser only the first one counts, because it lives for the whole visit.

### A store at its default

A store that the server left at its default keeps the value it had in the browser: after a logout the page shows the previous user. Give the store to your own scope in this hook, before `getScope`, and its value is always sent:

```ts
if (!pageContext.isPrerendering) {
  pageContext.effectorScope = fork({ values: [[$user, null]] })
}
```

The hook also runs for prerendered pages. Without the condition such a page has `null` in it, and after a click to it the browser has no user.

What else to do after a logout is in [Server rendering](../guide/ssr.md#a-store-at-its-default).

## Prerendering

Every copy of `pageContext` that `+onPrerenderStart` returns, for example one for each locale, gets a scope of its own after this hook. It is a copy of the original scope, with its values and handlers. Inside the hook a copy has no `effectorScope` yet, and `getScope(copy)` stops the build. Load the data of a locale in `+data`.

## Keep in mind

- In `+Head` and `+title` of `vike-solid` there is no `<Provider>`. Read a store with `pageContext.effectorScope.getState($user)`.
- The React extension sets `injectScriptsAt: 'HTML_END'`. With `stream: true` a store may change inside a `<Suspense>` that loads later than the rest, and its value is known only at the end of HTML.
- The dev server keeps subscriptions of the previous version of a module until a restart. In the browser they are removed.

Which values are sent and in what form: [What goes to the browser](../guide/ssr.md#what-goes-to-the-browser).
