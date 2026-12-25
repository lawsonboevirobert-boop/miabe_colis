<script setup>
import { computed } from 'vue';
import { site } from '../store.js';

const pickup = computed(() => site.data.pickup);
const query = computed(() => encodeURIComponent(pickup.value.mapQuery || pickup.value.address || 'Lomé, Togo'));
const mapSrc = computed(() => `https://maps.google.com/maps?q=${query.value}&z=16&output=embed`);
const directions = computed(() => `https://www.google.com/maps/dir/?api=1&destination=${query.value}`);
</script>

<template>
  <section class="section" id="retrait">
    <div class="container pickup-grid">
      <div>
        <h2 class="section-title">{{ pickup.title }}</h2>
        <ul class="info-list">
          <li><span class="info-k">Adresse</span><span>{{ pickup.address }}</span></li>
          <li v-if="pickup.hours"><span class="info-k">Horaires</span><span>{{ pickup.hours }}</span></li>
        </ul>
        <p class="muted">{{ pickup.details }}</p>
        <a class="btn btn-primary" :href="directions" target="_blank" rel="noopener">Itinéraire Google Maps</a>
      </div>
      <div class="map-frame">
        <iframe :src="mapSrc" title="Carte du point de retrait à Lomé" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>
      </div>
    </div>
  </section>
</template>
