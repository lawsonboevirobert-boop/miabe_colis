<script setup>
import { computed } from 'vue';
import { site } from '../store.js';
import { routeLabel } from '../../shared/format.js';

const short = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' });
const long = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
const toDate = (iso) => new Date(iso + 'T12:00:00');

const departures = computed(() =>
  site.data.departures.map((x) => {
    const [day, month] = x.date ? short.format(toDate(x.date)).split(' ') : ['?', ''];
    const deadline = x.deadline ? `Dépôt avant le ${long.format(toDate(x.deadline))}` : '';
    return {
      ...x,
      day,
      month,
      title: `${routeLabel(x.direction)} · ${x.mode || ''}`,
      info: [deadline, x.note].filter(Boolean).join(' · '),
      tag: x.mode === 'Bateau' ? '🚢 Bateau' : `✈️ ${x.mode || 'Avion'}`,
    };
  })
);
</script>

<template>
  <section class="section" id="departs">
    <div v-reveal class="container narrow">
      <p class="eyebrow">Calendrier</p>
      <h2 class="section-title">Prochains départs</h2>
      <div class="departures">
        <article v-for="(x, i) in departures" :key="i" class="departure">
          <div class="departure-date"><strong>{{ x.day }}</strong><span>{{ x.month }}</span></div>
          <div>
            <h3>{{ x.title }}</h3>
            <p>{{ x.info }}</p>
          </div>
          <span class="tag">{{ x.tag }}</span>
        </article>
        <p v-if="!departures.length" class="empty">Les prochaines dates seront bientôt annoncées. Contactez-nous pour réserver votre place.</p>
      </div>
    </div>
  </section>
</template>
