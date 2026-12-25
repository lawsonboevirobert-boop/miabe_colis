<script setup>
import { site } from '../store.js';
</script>

<template>
  <section class="section" id="reglement">
    <div class="container narrow">
      <h2 class="section-title">Règlement & conditions</h2>
      <div class="rules">
        <details v-for="(rule, i) in site.data.rules" :key="i" :open="i === 0">
          <summary>{{ rule.title }}</summary>
          <p>{{ rule.text }}</p>
        </details>
      </div>
    </div>
  </section>
</template>
