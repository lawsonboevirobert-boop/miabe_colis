<script setup>
// Accueil plein écran : photo de l'aéroport, titre, choix du pays de départ et accès au calcul du prix.
import { computed } from 'vue';
import { mainWaLink, setDirection, site } from '../store.js';

const fromTogo = computed(() => site.direction === 'tg-fr');
const openPrice = () => window.dispatchEvent(new CustomEvent('miabe:chat', { detail: 'price' }));
</script>

<template>
  <section class="hero">
    <img class="hero-bg" src="/img/photos/aeroport.jpg" alt="" fetchpriority="high" />
    <div class="hero-inner container">
      <p class="eyebrow">Paris ⇄ Lomé · par avion</p>
      <h1>{{ site.data.brand.slogan }}</h1>
      <svg class="swoosh" viewBox="0 0 320 26" aria-hidden="true">
        <path d="M6 18 C 90 6, 210 4, 314 14" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" />
      </svg>
      <p class="hero-lead">Une équipe à Paris, une autre à Lomé : on suit votre colis du dépôt jusqu'au retrait.</p>

      <div class="hero-choice" role="radiogroup" aria-label="D'où part votre colis ?">
        <span>Votre colis part</span>
        <button class="choice" role="radio" :aria-checked="String(!fromTogo)" @click="setDirection('fr-tg')">🇫🇷 de France</button>
        <button class="choice" role="radio" :aria-checked="String(fromTogo)" @click="setDirection('tg-fr')">🇹🇬 du Togo</button>
      </div>

      <div class="hero-actions">
        <button class="btn btn-primary" type="button" @click="openPrice">Calculer mon prix</button>
        <a class="btn btn-light" :href="mainWaLink" target="_blank" rel="noopener">Écrire sur WhatsApp</a>
      </div>
    </div>
  </section>
</template>
