<script setup>
import { site } from '../store.js';
</script>

<template>
  <section class="section section-alt" id="tarifs">
    <div class="container">
      <h2 class="section-title">Nos tarifs</h2>
      <p class="section-sub">Pour un devis selon le poids et le contenu, contactez-nous.</p>
      <div class="cards">
        <article v-for="(t, i) in site.data.tarifs" :key="i" class="card">
          <span class="price-label">{{ t.label }}</span>
          <span class="price">{{ t.price }} <small>{{ t.unit }}</small></span>
          <p v-if="t.note" class="price-note">{{ t.note }}</p>
        </article>
        <p v-if="!site.data.tarifs.length" class="empty">Tarifs sur demande.</p>
      </div>
    </div>
  </section>
</template>
