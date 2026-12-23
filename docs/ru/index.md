---
layout: home
title: effector-vite
titleTemplate: Sid для effector в Vite 8 без Babel

hero:
  name: effector-vite
  text: Sid для effector без Babel
  tagline: Плагин Vite 8 для серверного рендеринга с effector. Одна строка в конфиге, одинаковые sid на сервере и в браузере.
  image:
    light: /mark-on-light.svg
    dark: /mark-on-dark.svg
    alt: ''
  actions:
    - theme: brand
      text: Быстрый старт
      link: /ru/guide/getting-started
    - theme: alt
      text: Серверный рендеринг
      link: /ru/guide/ssr

features:
  - title: Больше ничего ставить не нужно
    details: Код разбирает парсер Rolldown, который уже есть в Vite 8. Без Babel, без SWC и без зависимостей.
    link: /ru/guide/migration
    linkText: Переход с Babel или SWC
  - title: Стабильные sid
    details: Отдельные сборки сервера и клиента получают одинаковые sid, в монорепозитории тоже.
    link: /ru/guide/sids
    linkText: Что такое sid
  - title: Скоуп на каждый запрос
    details: Расширение для Vike и модуль для Nuxt создают его и отправляют значения в браузер.
    link: /ru/guide/ssr
    linkText: Серверный рендеринг
  - title: Горячие обновления без дублей
    details: Подписки прошлой версии модуля убираются, и событие не срабатывает дважды.
    link: /ru/guide/hot-updates
    linkText: Горячие обновления
  - title: Фабрики
    details: Укажите модуль с функциями, которые создают юниты, и каждый вызов получит свои sid. Patronum, Farfetched и другие уже в списке.
    link: /ru/guide/factories
    linkText: Фабрики
  - title: Библиотеки
    details: С Rolldown или tsdown sid попадают прямо в пакет, и пользователям не нужно его обрабатывать.
    link: /ru/frameworks/rolldown
    linkText: Rolldown и tsdown
---
