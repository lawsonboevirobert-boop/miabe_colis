<script setup>
import { onMounted, reactive, ref } from 'vue';

const props = defineProps({ prefill: { type: String, default: '' }, direction: { type: String, required: true } });
const emit = defineEmits(['sent', 'error']);

const form = reactive({ name: '', phone: '', email: '', message: props.prefill, website: '' });
const busy = ref(false);
const nameInput = ref(null);

onMounted(() => nameInput.value?.focus());

async function submit() {
  if (!form.phone.trim() && !form.email.trim()) {
    emit('error', 'Indiquez au moins un numéro de téléphone ou un e-mail.');
    return;
  }
  busy.value = true;
  try {
    const res = await fetch('/api/contact', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...form, direction: props.direction }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error);
    emit('sent', { name: form.name, json });
  } catch (err) {
    busy.value = false;
    emit('error', err.message || "L'envoi a échoué. Réessayez ou contactez-nous sur WhatsApp.");
  }
}
</script>

<template>
  <form class="chat-form" @submit.prevent="submit">
    <input ref="nameInput" v-model="form.name" placeholder="Votre nom" required maxlength="100" autocomplete="name" />
    <input v-model="form.phone" type="tel" placeholder="Téléphone (ex : +33 6… ou +228 9…)" maxlength="40" autocomplete="tel" />
    <input v-model="form.email" type="email" placeholder="E-mail (facultatif si téléphone)" maxlength="200" autocomplete="email" />
    <textarea v-model="form.message" rows="3" placeholder="Votre message" required maxlength="3000"></textarea>
    <input v-model="form.website" type="text" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true" />
    <button class="btn btn-primary" type="submit" :disabled="busy">{{ busy ? 'Envoi…' : 'Envoyer' }}</button>
  </form>
</template>
