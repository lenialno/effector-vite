---
description: 'What effector-vite does not cover, what needs a setting and what is not checked.'
---

# Limits

What does not work, and what works after a setting. Limits of one framework are on its page: [TanStack Start](../frameworks/react-router.md), [Vue](../frameworks/vue.md), [Nuxt](../frameworks/nuxt.md), [Solid](../frameworks/solid.md), [Svelte](../frameworks/svelte.md), [Astro](../frameworks/astro.md), [Vike](../frameworks/vike.md).

## Does not work

- Units in `.mdx` and `.svx` files get no sid. Keep them in `.ts` files.
- Units get no sid if a module of your project exports `createStore` or another method again: `export { createStore } from 'effector'`. There is no warning about it. Import methods from `effector` itself. The plugin has no `importName` option like the one in Babel, and `factories` does not replace it: the sid is still missing.
- Units get no sid if the method comes from `await import('effector')` or goes through another variable, `const make = createStore`. Import it at the top of the file and call it by its name.
- Units in an inline `<script type="module">` of `index.html` get no sid. Move the code to a file.
- Stores do not keep values after an edit of a model in dev: its stores and stores of the files that import it, up to the closest component, go back to their defaults. More about dev is in [Hot updates](./hot-updates.md).

## Needs a setting

- Workers get sids too. If the project has its own `worker.plugins`, add the plugin there: `worker: { plugins: () => [effector()] }`.
- `effector/compat` needs an alias, or libraries bring a second copy of effector. They import `effector/effector.mjs` too, so the alias covers both:

  ```ts
  // vite.config.ts
  export default defineConfig({
    resolve: {
      alias: [
        {
          find: /^effector(\/effector\.mjs)?$/,
          replacement: 'effector/compat',
        },
      ],
    },
  })
  ```

  The alias is for a project without server rendering. On the server libraries load `effector` themselves, so values are lost, and the dev server may stop with `exports is not defined`.

## Not checked

- Preact

Something else does not work? [Open an issue](https://github.com/lenialno/effector-vite/issues/new/choose).
