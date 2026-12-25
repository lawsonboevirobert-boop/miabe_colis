<script setup>
// Votre contact selon le pays de départ choisi, à côté d'une photo de colis.
import { computed } from 'vue';
import { contact, site, team, waMessage } from '../store.js';
import { digits, routeLabel, waLink } from '../../shared/format.js';
import WhatsAppIcon from './WhatsAppIcon.vue';

const fromTogo = computed(() => site.direction === 'tg-fr');
const names = computed(() => team.value.map((p) => p.name || p.phone).join(' ou '));
</script>

<template>
  <section class="section" id="contact-direct">
    <div v-reveal class="container split-grid">
      <div class="split-text">
        <p class="eyebrow">Votre contact {{ fromTogo ? 'au Togo' : 'en France' }}</p>
        <h2 class="display">Une équipe de chaque côté</h2>
        <p>
          Pour un envoi {{ routeLabel(site.direction) }}, écrivez à {{ names }}. On vous dit où et quand déposer votre colis, puis on vous
          donne des nouvelles pendant le trajet.
        </p>
        <div class="people">
          <div v-for="p in team" :key="p.phone" class="person">
            <div>
              <strong>{{ p.name || 'Contact' }}</strong>
              <span>{{ p.phone }}<template v-if="contact.hours"> · {{ contact.hours }}</template></span>
            </div>
            <div class="person-actions">
              <a class="btn btn-whatsapp btn-sm" :href="waLink(p.phone, waMessage(site.direction))" target="_blank" rel="noopener"><WhatsAppIcon /> WhatsApp</a>
              <a class="btn btn-ghost btn-sm" :href="`tel:+${digits(p.phone)}`">Appeler</a>
            </div>
          </div>
        </div>
      </div>
      <figure class="split-photo">
        <img src="/img/photos/colis-emballes.jpg" alt="Colis emballés sous film plastique, prêts à être pesés" loading="lazy" />
      </figure>
    </div>
  </section>
</template>
