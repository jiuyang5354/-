<template>
  <!-- Ionic capital, drawn as a single-weight line engraving -->
  <svg class="capital" viewBox="0 0 220 64" :width="width" aria-hidden="true">
    <g fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round">
      <!-- abacus -->
      <rect x="24" y="4" width="172" height="7" />
      <!-- echinus band (egg-and-dart) -->
      <g class="eggs">
        <ellipse v-for="i in 7" :key="i" :cx="62 + (i - 1) * 16" cy="17" rx="4.6" ry="3.4" />
        <path v-for="i in 6" :key="'d' + i" :d="`M${70 + (i - 1) * 16} 14 V22`" />
      </g>
      <path d="M44 24 H176" />
      <!-- canalis connecting the volutes -->
      <path d="M30 11 C 30 26, 40 34, 52 34 L 168 34 C 180 34, 190 26, 190 11" />
      <!-- left volute -->
      <path d="M30 11 C 14 11, 6 22, 8 33 C 10 44, 22 50, 32 46 C 41 42, 42 31, 35 27 C 29 24, 22 28, 23 34 C 24 39, 30 40, 32 36" />
      <circle cx="28.5" cy="34" r="1.6" />
      <!-- right volute -->
      <path d="M190 11 C 206 11, 214 22, 212 33 C 210 44, 198 50, 188 46 C 179 42, 178 31, 185 27 C 191 24, 198 28, 197 34 C 196 39, 190 40, 188 36" />
      <circle cx="191.5" cy="34" r="1.6" />
      <!-- astragal + shaft top with flutes -->
      <path d="M62 40 H158" />
      <path d="M66 44 H154" />
      <path v-for="i in 9" :key="'f' + i" :d="`M${70 + (i - 1) * 10} 46 V64`" />
    </g>
  </svg>
</template>
<script setup>
defineProps({ width: { type: [Number, String], default: 180 } })
</script>
<style scoped>
.capital { display: block; color: var(--ink); opacity: .78; }
</style>
