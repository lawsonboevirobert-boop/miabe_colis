<script setup>
import { computed, nextTick, reactive, ref } from 'vue';
import { site } from '../store.js';
import { stars } from '../../shared/format.js';

const rating = computed(() => site.data.rating);
const summary = computed(() =>
  rating.value.count
    ? `${rating.value.average.toFixed(1).replace('.', ',')}/5 sur ${rating.value.count} avis`
    : 'Vous avez déjà envoyé un colis avec nous ? Partagez votre expérience.'
);
const monthYear = (iso) => new Date(iso).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });

const showForm = ref(false);
const nameInput = ref(null);
const form = reactive({ name: '', text: '', website: '', rating: 0 });
const note = reactive({ text: '', error: false });

async function toggleForm() {
  showForm.value = !showForm.value;
  if (showForm.value) {
    await nextTick();
    nameInput.value?.focus();
  }
}

async function submit() {
  note.error = false;
  if (!form.rating) {
    note.text = 'Choisissez une note.';
    note.error = true;
    return;
  }
  try {
    const res = await fetch('/api/reviews', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(form) });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error);
    Object.assign(form, { name: '', text: '', website: '', rating: 0 });
    note.text = 'Merci ! Votre avis sera publié après validation.';
  } catch (err) {
    note.text = err.message || 'Une erreur est survenue.';
    note.error = true;
  }
}
</script>

<template>
  <section class="section section-alt" id="avis">
    <div class="container">
      <div v-reveal class="reviews-head">
        <div>
          <p class="eyebrow">Ils nous ont confié leurs colis</p>
          <h2 class="section-title">Avis de nos clients</h2>
          <p class="section-sub">{{ summary }}</p>
        </div>
        <button class="btn btn-ghost" @click="toggleForm">Laisser un avis</button>
      </div>

      <div class="reviews">
        <article v-for="(r, i) in site.data.reviews" :key="i" class="review">
          <div class="stars" :aria-label="`${r.rating} sur 5`">{{ stars(r.rating) }}</div>
          <p>{{ r.text }}</p>
          <footer>{{ r.name }} · {{ monthYear(r.date) }}</footer>
        </article>
        <p v-if="!site.data.reviews.length" class="empty">Aucun avis pour le moment. Soyez le premier !</p>
      </div>

      <form v-show="showForm" class="review-form" @submit.prevent="submit">
        <h3>Votre avis</h3>
        <label>Prénom<input ref="nameInput" v-model="form.name" required maxlength="60" /></label>
        <fieldset class="stars-input">
          <legend>Note</legend>
          <div class="stars-pick">
            <button
              v-for="n in 5"
              :key="n"
              type="button"
              :class="{ on: n <= form.rating }"
              :aria-label="`${n} étoile${n > 1 ? 's' : ''}`"
              @click="form.rating = n"
            >★</button>
          </div>
        </fieldset>
        <label>Commentaire<textarea v-model="form.text" required maxlength="1000" rows="4"></textarea></label>
        <input v-model="form.website" type="text" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true" />
        <button class="btn btn-primary" type="submit">Envoyer mon avis</button>
        <p class="form-note" :class="{ error: note.error }">{{ note.text }}</p>
      </form>
    </div>
  </section>
</template>
