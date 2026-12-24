<script setup lang="ts">
/** what the plugin adds is marked, the rest of the line stays as it was */
const lines = [
  {
    start: 'const increment = createEvent(',
    added: '{ name: "increment", sid: "sxiX28sz" }',
    end: ')',
  },
  {
    start: 'const $count = createStore(0',
    added: ', { name: "$count", sid: "Oh9KQkr8" }',
    end: ')',
  },
]
</script>

<template>
  <figure class="insert" aria-label="counter.ts">
    <figcaption>counter.ts</figcaption>
    <pre><code><span v-for="(line, index) in lines" :key="line.start" class="line">{{ line.start }}<mark :style="{ '--order': index, '--size': `${line.added.length}ch` }">{{ line.added }}</mark>{{ line.end }}</span></code></pre>
  </figure>
</template>

<style scoped>
.insert {
  width: calc(100% - 48px);
  max-width: 640px;
  margin: 0 auto 64px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 12px;
  background: var(--vp-code-block-bg);
  text-align: left;
}

figcaption {
  padding: 10px 20px;
  border-bottom: 1px solid var(--vp-c-divider);
  color: var(--vp-c-text-2);
  font: 13px/20px var(--vp-font-family-mono);
}

pre {
  margin: 0;
  padding: 20px;
  overflow-x: auto;
  font: 14px/28px var(--vp-font-family-mono);
}

.line {
  display: block;
  white-space: pre;
}

mark {
  display: inline-block;
  max-width: var(--size);
  overflow: hidden;
  border-radius: 4px;
  background: var(--vp-c-brand-soft);
  color: var(--vp-c-brand-1);
  vertical-align: bottom;
}

@media (min-width: 641px) and (prefers-reduced-motion: no-preference) {
  mark {
    animation: insert 0.7s cubic-bezier(0.2, 0.8, 0.2, 1) both;
    animation-delay: calc(0.5s + var(--order) * 0.35s);
  }
}

@keyframes insert {
  from {
    max-width: 0;
  }
}

/** the added part goes to a line of its own if there is no room */
@media (max-width: 640px) {
  pre {
    padding: 14px 10px;
    font-size: min(12px, 3.1vw);
    line-height: 22px;
  }

  .line {
    white-space: pre-wrap;
  }

  .line + .line {
    margin-top: 10px;
  }
}
</style>
