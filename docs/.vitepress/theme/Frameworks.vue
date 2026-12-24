<script setup lang="ts">
import { useData, withBase } from 'vitepress'
import { computed } from 'vue'

const pages = [
  ['React', 'react'],
  ['React Router', 'react-router'],
  ['TanStack Start', 'react-router'],
  ['Vue', 'vue'],
  ['Nuxt', 'nuxt'],
  ['Solid', 'solid'],
  ['SolidStart', 'solid'],
  ['Svelte', 'svelte'],
  ['SvelteKit', 'svelte'],
  ['Astro', 'astro'],
  ['Vike', 'vike'],
  ['Rolldown', 'rolldown'],
]
const { lang } = useData()
const isRussian = computed(() => lang.value === 'ru')
</script>

<template>
  <nav class="frameworks" :aria-label="isRussian ? 'Фреймворки' : 'Frameworks'">
    <ul>
      <li v-for="[name, page] in pages" :key="name">
        <a :href="withBase(`${isRussian ? '/ru' : ''}/frameworks/${page}`)">
          {{ name }}
        </a>
      </li>
    </ul>
  </nav>
</template>

<style scoped>
.frameworks {
  padding: 0 24px 48px;
}

ul {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  max-width: 1152px;
  margin: 0 auto;
  padding: 0;
  list-style: none;
}

a {
  display: block;
  padding: 5px 14px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 20px;
  color: var(--vp-c-text-1);
  font-size: 14px;
  font-weight: 500;
  line-height: 24px;
  transition:
    border-color 0.2s,
    color 0.2s;
}

a:hover {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
}

@media (min-width: 640px) {
  .frameworks {
    padding: 0 48px 56px;
  }
}

@media (min-width: 960px) {
  .frameworks {
    padding: 0 64px 64px;
  }
}
</style>
