<script setup>
// Points de retrait : Lomé (colis partis de France) et Asnières-sur-Seine (colis partis du Togo).
// Par défaut, la section montre le point du pays d'arrivée choisi par le client.
import { computed, ref, watch } from 'vue';
import { site } from '../store.js';

const place = ref(site.direction === 'tg-fr' ? 'france' : 'lome');
watch(
  () => site.direction,
  (dir) => (place.value = dir === 'tg-fr' ? 'france' : 'lome')
);

const pickup = computed(() => (place.value === 'france' && site.data.pickupFrance ? site.data.pickupFrance : site.data.pickup));
const query = computed(() => encodeURIComponent(pickup.value.mapQuery || pickup.value.address));
const mapSrc = computed(() => `https://maps.google.com/maps?q=${query.value}&z=16&output=embed`);
const directions = computed(() => `https://www.google.com/maps/dir/?api=1&destination=${query.value}`);
</script>

<template>
  <section class="section" id="retrait">
    <div class="container pickup-grid">
      <div>
        <h2 class="section-title">{{ pickup.title }}</h2>
        <div v-if="site.data.pickupFrance" class="seg pickup-switch" role="radiogroup" aria-label="Point de retrait">
          <button class="seg-btn" role="radio" :aria-checked="String(place === 'lome')" @click="place = 'lome'">🇹🇬 Lomé</button>
          <button class="seg-btn" role="radio" :aria-checked="String(place === 'france')" @click="place = 'france'">🇫🇷 France</button>
        </div>
        <ul class="info-list">
          <li><span class="info-k">Adresse</span><span>{{ pickup.address }}</span></li>
          <li v-if="pickup.hours"><span class="info-k">Horaires</span><span>{{ pickup.hours }}</span></li>
        </ul>
        <p class="muted">{{ pickup.details }}</p>
        <a class="btn btn-primary" :href="directions" target="_blank" rel="noopener">Itinéraire Google Maps</a>
      </div>
      <div class="map-frame">
        <iframe :key="query" :src="mapSrc" :title="`Carte : ${pickup.title}`" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>
      </div>
    </div>
  </section>
</template>

<style scoped>
.pickup-switch {
  margin: 0 0 16px;
}
</style>
