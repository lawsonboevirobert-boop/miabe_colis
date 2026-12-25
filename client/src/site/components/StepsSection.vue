<script setup>
import { site } from '../store.js';
</script>

<template>
  <section class="section">
    <div v-reveal class="container">
      <p class="eyebrow">En quatre étapes</p>
      <h2 class="section-title">Comment ça marche</h2>
      <ol class="steps">
        <li v-for="(step, i) in site.data.steps" :key="i">
          <h3>{{ step.title }}</h3>
          <p>{{ step.text }}</p>
        </li>
      </ol>
    </div>
  </section>
</template>
