---
description: 'After an edit effector keeps subscriptions of the old module, and they run next to the new ones. The plugin removes them in dev.'
---

# Hot Module Replacement (HMR)

When you save a file, Vite runs its new version, but effector still holds subscriptions of the old one. An event from another file then runs both: a request is sent twice, and a log has two lines. The plugin removes subscriptions of the previous version. The cases that it does not cover are [below](#cases-to-handle-yourself).

It is on by default and works only in dev and only in the browser. A production build has no such code. To turn it off, set `hmr: false`.

## What happens after an edit

- Stores of the edited file and of the files that import it, up to the closest component, go back to their defaults. Files above this component keep their values.
- Units that a function made for a component, `useState(createForm)` for example, keep their values and the links between them. Links to top level units of the files that ran again are gone. If the form calls `saveFx` from there, a submit does nothing until you open the form again or reload the page.
- `persist` of effector-storage goes on saving.

## Cases to handle yourself

The plugin does not cover these cases:

- **Functions of other files:** a function that subscribes to an event of another file, `createSaver('/api')` for example. After an edit of the file that calls it, a request is sent twice. The same goes for a call in arguments, `sample({ clock: createTimer(), target })`. Add the module of the function to [`factories`](./factories.md).
- **Vue:** a subscription in `<script>` or `<script setup>`, `$store.watch(...)` for example, may run twice after an edit of the component or of a model that it imports. Keep it in a `.ts` file.
- **Svelte:** a subscription in a plain `<script>` may run twice after an edit of the component or of a model that it imports. Keep it in a `.ts` file or in `<script module>`.
- **Domains:** `domain.onCreateStore(...)` in a function that takes the domain as a parameter runs twice for a new store after an edit of its file. Import the domain and call the function in the same file. If another file calls it, add its module to `factories`.
- **effector-storage:** a function from `createPersist` that comes from another file has to be exported as `persist` or with a name like `persistLocal`, with a capital letter after `persist`. A default export does not fit, and a new name in the import changes nothing. With another name it may stop saving after an edit until a reload.
- **Server:** in dev Nuxt, Vike and servers with `ssrLoadModule` keep subscriptions of the previous version of a module until a restart.
