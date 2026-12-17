<script setup lang="ts">
import { WALK_ICON } from './walkIcon'

/** A pedestrian, in the manner of the Lucide icons next to it. */
</script>

<template>
  <svg
    viewBox="0 0 24 24"
    width="24"
    height="24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path :d="WALK_ICON" />
  </svg>
</template>
