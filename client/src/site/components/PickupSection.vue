<script setup>
// Points de dépôt et de retrait : l'agence de Lomé et le point d'Asnières-sur-Seine.
// Chaque lieu sert aux deux : on y dépose les colis à envoyer et on y récupère ceux qui arrivent.
// Par défaut, la section montre le lieu du pays de départ choisi par le client (là où il dépose).
import { computed, ref, watch } from 'vue';
import { site } from '../store.js';

const placeFor = (dir) => (dir === 'tg-fr' ? 'lome' : 'france');
const place = ref(placeFor(site.direction));
watch(
  () => site.direction,
  (dir) => (place.value = placeFor(dir))
);

const point = computed(() => (place.value === 'france' && site.data.pickupFrance ? site.data.pickupFrance : site.data.pickup));
const uses = computed(() =>
  place.value === 'france'
    ? ['Dépôt des colis à envoyer au Togo', 'Retrait des colis arrivés du Togo']
    : ['Dépôt des colis à envoyer en France', 'Retrait des colis arrivés de France']
);
const query = computed(() => encodeURIComponent(point.value.mapQuery || point.value.address));
const mapSrc = computed(() => `https://maps.google.com/maps?q=${query.value}&z=16&output=embed`);
const directions = computed(() => `https://www.google.com/maps/dir/?api=1&destination=${query.value}`);
</script>

<template>
  <section class="section" id="retrait">
    <div v-reveal class="container pickup-grid">
      <div>
        <p class="eyebrow">Asnières-sur-Seine et Lomé</p>
        <h2 class="section-title">Points de dépôt et de retrait</h2>
        <div v-if="site.data.pickupFrance" class="seg pickup-switch" role="radiogroup" aria-label="Lieu">
          <button class="seg-btn" role="radio" :aria-checked="String(place === 'france')" @click="place = 'france'">🇫🇷 Asnières-sur-Seine</button>
          <button class="seg-btn" role="radio" :aria-checked="String(place === 'lome')" @click="place = 'lome'">🇹🇬 Lomé</button>
        </div>
        <h3 class="point-title">{{ point.title }}</h3>
        <ul class="info-list">
          <li><span class="info-k">Adresse</span><span>{{ point.address }}</span></li>
          <li><span class="info-k">Pour</span><span>{{ uses.join(' · ') }}</span></li>
          <li v-if="point.hours"><span class="info-k">Horaires</span><span>{{ point.hours }}</span></li>
        </ul>
        <p class="muted">{{ point.details }}</p>
        <a class="btn btn-primary" :href="directions" target="_blank" rel="noopener">Itinéraire Google Maps</a>
      </div>
      <div class="map-frame">
        <iframe :key="query" :src="mapSrc" :title="`Carte : ${point.title}`" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>
      </div>
    </div>
  </section>
</template>

<style scoped>
.pickup-switch {
  margin: 0 0 18px;
}
.point-title {
  margin: 0 0 8px;
  font-size: 1.15rem;
}
</style>
