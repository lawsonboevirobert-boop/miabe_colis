<script setup>
// En-tête transparent sur la photo d'accueil, puis sur fond sable dès qu'on fait défiler la page.
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { brandName, mainWaLink } from '../store.js';

const open = ref(false);
const scrolled = ref(false);
const over = computed(() => !scrolled.value && !open.value);
const links = [
  ['#tarifs', 'Tarifs'],
  ['#departs', 'Départs'],
  ['#agence', "L'agence"],
  ['#retrait', 'Dépôt et retrait'],
  ['#avis', 'Avis'],
  ['#contact', 'Contact'],
];

const onScroll = () => (scrolled.value = window.scrollY > 40);
onMounted(() => {
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });
});
onBeforeUnmount(() => window.removeEventListener('scroll', onScroll));
</script>

<template>
  <header class="topbar" :class="{ over }">
    <div class="container topbar-inner">
      <a href="#" class="logo" :aria-label="`${brandName}, accueil`">
        <img src="/img/logo.svg" alt="" width="46" height="29" />
        <span>{{ brandName }}</span>
      </a>
      <nav class="nav" :class="{ open }">
        <a v-for="[href, label] in links" :key="href" :href="href" @click="open = false">{{ label }}</a>
      </nav>
      <a class="btn btn-primary btn-sm" :href="mainWaLink" target="_blank" rel="noopener">WhatsApp</a>
      <button class="menu-btn" aria-label="Menu" :aria-expanded="String(open)" @click="open = !open"><span></span><span></span></button>
    </div>
  </header>
</template>
