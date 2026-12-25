<script setup>
import { site } from '../store.js';

const openPrice = () => window.dispatchEvent(new CustomEvent('miabe:chat', { detail: 'price' }));
</script>

<template>
  <section class="section section-alt" id="tarifs">
    <div v-reveal class="container split-grid flip">
      <div class="split-text">
        <p class="eyebrow">Tarif</p>
        <h2 class="section-title">Un prix simple, au kilo</h2>
        <div class="price-list">
          <div v-for="(t, i) in site.data.tarifs" :key="i" class="price-row">
            <span class="price-label">{{ t.label }}</span>
            <span class="price">{{ t.price }}<small>{{ t.unit }}</small></span>
            <p v-if="t.note" class="price-note">{{ t.note }}</p>
          </div>
          <p v-if="!site.data.tarifs.length" class="empty">Tarifs sur demande.</p>
        </div>
        <div class="estimate">
          <p>Donnez le poids de votre colis au chat : il vous calcule le prix tout de suite.</p>
        </div>
        <button class="btn btn-dark" type="button" @click="openPrice">Calculer mon prix</button>
      </div>
      <figure class="split-photo">
        <img src="/img/photos/sacs-prets.jpg" alt="Sacs, cadeaux et chocolats prêts à partir" loading="lazy" />
      </figure>
    </div>
  </section>
</template>
