<script setup>
import { ref } from 'vue';
import { brandName, mainWaLink } from '../store.js';

const open = ref(false);
const links = [
  ['#tarifs', 'Tarifs'],
  ['#departs', 'Départs'],
  ['#agence', "L'agence"],
  ['#retrait', 'Points de retrait'],
  ['#avis', 'Avis'],
  ['#reglement', 'Règlement'],
];
</script>

<template>
  <header class="topbar">
    <div class="container topbar-inner">
      <a href="#" class="logo" :aria-label="`${brandName}, accueil`">
        <img src="/img/logo.svg" alt="" width="50" height="31" />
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
