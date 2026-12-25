<script setup>
import { computed } from 'vue';
import { contact, mainWaLink, setDirection, site } from '../store.js';
import { digits } from '../../shared/format.js';
import WhatsAppIcon from './WhatsAppIcon.vue';

const fromTogo = computed(() => site.direction === 'tg-fr');
const phoneText = computed(() => (contact.value.name ? `${contact.value.name} : ${contact.value.phone}` : contact.value.phone));
const details = computed(() => {
  const c = contact.value;
  return [c.phone2 && `ou ${c.name2 ? c.name2 + ' : ' : ''}${c.phone2}`, c.hours].filter(Boolean).join(' · ');
});
const rating = computed(() => site.data.rating);
const average = computed(() => `${rating.value.average.toFixed(1).replace('.', ',')}/5`);
</script>

<template>
  <section class="hero">
    <div class="container hero-grid">
      <div>
        <p class="eyebrow">Paris ⇄ Lomé · Par avion</p>
        <h1>{{ site.data.brand.slogan }}</h1>
        <p class="lead">Une équipe à Paris et une à Lomé suivent votre colis, du dépôt jusqu'au retrait.</p>

        <div class="direction" role="radiogroup" aria-label="D'où envoyez-vous ?">
          <p class="direction-label">D'où envoyez-vous votre colis ?</p>
          <div class="seg">
            <button class="seg-btn" role="radio" :aria-checked="String(!fromTogo)" @click="setDirection('fr-tg')">🇫🇷 Depuis la France</button>
            <button class="seg-btn" role="radio" :aria-checked="String(fromTogo)" @click="setDirection('tg-fr')">🇹🇬 Depuis le Togo</button>
          </div>
        </div>

        <div class="contact-card">
          <div>
            <p class="contact-card-title">Votre contact <span>{{ fromTogo ? 'au Togo' : 'en France' }}</span></p>
            <p class="contact-card-phone">{{ phoneText }}</p>
            <p class="contact-card-hours">{{ details }}</p>
          </div>
          <div class="contact-card-actions">
            <a class="btn btn-whatsapp" :href="mainWaLink" target="_blank" rel="noopener"><WhatsAppIcon /> WhatsApp</a>
            <a class="btn btn-ghost" :href="`tel:+${digits(contact.phone)}`">Appeler</a>
          </div>
        </div>
      </div>

      <div class="hero-visual" aria-hidden="true">
        <div class="route-card" :class="{ reverse: fromTogo }">
          <div class="route-city">
            <span class="route-flag">{{ fromTogo ? '🇹🇬' : '🇫🇷' }}</span>
            <strong>{{ fromTogo ? 'Lomé' : 'Paris' }}</strong>
            <small>Dépôt</small>
          </div>
          <div class="route-line">
            <svg viewBox="0 0 24 24" class="route-plane"><path fill="currentColor" d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5Z" /></svg>
          </div>
          <div class="route-city">
            <span class="route-flag">{{ fromTogo ? '🇫🇷' : '🇹🇬' }}</span>
            <strong>{{ fromTogo ? 'Paris' : 'Lomé' }}</strong>
            <small>Retrait</small>
          </div>
        </div>
        <div class="hero-badges">
          <div class="badge"><strong>2</strong><span>équipes, à Paris et à Lomé</span></div>
          <div v-if="rating.count" class="badge"><strong>{{ average }}</strong><span>note moyenne des clients</span></div>
        </div>
      </div>
    </div>
  </section>
</template>
