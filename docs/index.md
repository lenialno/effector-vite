---
layout: home
title: effector-vite
titleTemplate: Sids for effector in Vite 8, without Babel
description: 'Vite 8 plugin that adds sids to effector units, without Babel. React, Vue, Solid, Svelte, Astro, Vike and Nuxt.'

hero:
  name: effector-vite
  text: Sids for effector, without Babel
  tagline: By a sid the browser finds the store that the server has filled. Add one plugin to the config of Vite 8, and units get their sids.
  image:
    light: /mark-on-light.svg
    dark: /mark-on-dark.svg
    alt: ''
  actions:
    - theme: brand
      text: Get started
      link: /guide/getting-started
    - theme: alt
      text: Server rendering
      link: /guide/ssr

features:
  - title: The same sids everywhere
    details: The server and the client may be built apart, in a monorepo too. Values from the server get into the right stores.
    link: /guide/sids
    linkText: What a sid is
  - title: A scope for every request
    details: The Vike extension and the Nuxt module create it and send its values to the browser.
    link: /guide/ssr
    linkText: Server rendering
  - title: Factories
    details: List a module with functions that make units, and every place that calls them gets its own sids. Patronum, Farfetched and others are in the list already.
    link: /guide/factories
    linkText: Factories
  - title: HMR without duplicates
    details: After an edit effector keeps subscriptions of the old version of a module. In dev the plugin removes them.
    link: /guide/hot-updates
    linkText: Hot Module Replacement
  - title: No new dependencies
    details: The parser of Rolldown, which Vite 8 already has, reads the code. Babel and SWC are not needed.
    link: /guide/migration
    linkText: Moving from Babel or SWC
  - title: Libraries
    details: With Rolldown or tsdown a package ships with sids inside, and its users do not have to transform it.
    link: /frameworks/rolldown
    linkText: Rolldown and tsdown
---
