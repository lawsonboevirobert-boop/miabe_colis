<script setup>
import { computed } from 'vue';
import { site, waMessage } from '../store.js';
import { digits, people, waLink } from '../../shared/format.js';

const teams = computed(() => [
  { dir: 'fr-tg', tag: '🇫🇷 Envoi depuis la France', ...site.data.contacts.france },
  { dir: 'tg-fr', tag: '🇹🇬 Envoi depuis le Togo', ...site.data.contacts.togo },
]);
</script>

<template>
  <section class="section section-alt" id="contact">
    <div v-reveal class="container">
      <p class="eyebrow">Contact</p>
      <h2 class="section-title">Nous contacter</h2>
      <p class="section-sub">Envoi depuis la France : contactez l'équipe France. Envoi depuis le Togo : contactez l'équipe Togo.</p>
      <div class="contact-grid">
        <article v-for="t in teams" :key="t.dir" class="contact-block">
          <span class="tag">{{ t.tag }}</span>
          <h3>Équipe {{ t.label }}</h3>
          <p>{{ t.address }}</p>
          <p v-if="t.hours">{{ t.hours }}</p>
          <template v-for="p in people(t)" :key="p.phone">
            <p class="phone">{{ p.name ? `${p.name} : ` : '' }}{{ p.phone }}</p>
            <div class="actions">
              <a class="btn btn-whatsapp btn-sm" :href="waLink(p.phone, waMessage(t.dir))" target="_blank" rel="noopener">WhatsApp</a>
              <a class="btn btn-ghost btn-sm" :href="`tel:+${digits(p.phone)}`">Appeler</a>
            </div>
          </template>
        </article>
      </div>
    </div>
  </section>
</template>
