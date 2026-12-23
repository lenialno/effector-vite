# Hot updates

When you save a file, Vite runs its new version, but effector still holds subscriptions of the old one. An event then runs both: a request is sent twice, and a log has two lines. The plugin removes subscriptions of the previous version, so nothing doubles.

It works only in dev and only in the browser. A production build has no such code. To turn it off, set `hmr: false`.

## What happens after an edit

- Stores of the edited module and of the modules that import it go back to their defaults.
- Units that a function made for a component, `useState(createForm)` for example, go on working.
- `persist` of effector-storage goes on saving.

## Keep in mind

- **Vue:** a subscription in a plain `<script>`, `$store.watch(...)` for example, doubles after an edit of the component or of a model that it imports. Keep it in a `.ts` file.
- **Domains:** `domain.onCreateStore(...)` in a function that takes the domain as a parameter runs twice for a new store after an edit of its file. Import the domain instead.
- **effector-storage:** a function from `createPersist` that comes from another file needs the name `persist` or a name like `persistLocal`, with a capital letter after `persist`. With another name it may stop saving after an edit until a reload.
- **Units in arguments:** in `sample({clock: createTimer(), target})` the unit from `createTimer` stays after an edit. Add its module to [`factories`](./factories.md).
- **Server:** Vike and other servers with `ssrLoadModule` keep subscriptions of the previous version of a module until a restart.
