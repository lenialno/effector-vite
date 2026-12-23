# Ограничения

- Юниты в файлах `.mdx` и `.svx` не получают sid. Держите их в файлах `.ts`.
- После правки модели в dev её сторы и сторы модулей, которые её импортируют, возвращаются к значениям по умолчанию. Подробнее о dev на странице [Горячие обновления](./hot-updates.md).
- В воркерах sid тоже есть. Если в проекте задан свой `worker.plugins`, добавьте плагин и туда: `worker: {plugins: () => [effector()]}`.
- Для `effector/compat` нужен алиас, иначе библиотеки принесут вторую копию effector. Они импортируют и `effector/effector.mjs`, поэтому алиас охватывает оба пути:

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

- Работа с Preact не проверена.

Ограничения отдельных фреймворков описаны на их страницах: [TanStack Start](../frameworks/react-router.md), [Vue](../frameworks/vue.md), [Solid](../frameworks/solid.md), [Astro](../frameworks/astro.md), [Vike](../frameworks/vike.md).

Не работает что-то ещё? [Откройте issue](https://github.com/lenialno/effector-vite/issues/new/choose).
