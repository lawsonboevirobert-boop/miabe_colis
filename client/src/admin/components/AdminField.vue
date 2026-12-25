<script setup>
// Champ du dashboard relié à un chemin dans les données (ex : contacts.togo.phone).
import { computed } from 'vue';

const props = defineProps({
  state: { type: Object, required: true },
  path: { type: String, required: true },
  label: { type: String, required: true },
  type: { type: String, default: 'text' },
  options: { type: Array, default: null },
  wide: { type: Boolean, default: false },
});
const emit = defineEmits(['change']);

const getPath = (o, p) => p.split('.').reduce((x, k) => (x == null ? x : x[k]), o);
function setPath(o, p, v) {
  const keys = p.split('.');
  const last = keys.pop();
  const target = keys.reduce((x, k) => (x[k] ??= {}), o);
  target[last] = v;
}

const value = computed({
  get: () => getPath(props.state, props.path) ?? '',
  set: (v) => {
    setPath(props.state, props.path, v);
    emit('change');
  },
});
</script>

<template>
  <label :class="{ wide: wide || type === 'textarea' }">
    {{ label }}
    <textarea v-if="type === 'textarea'" v-model="value" rows="3"></textarea>
    <select v-else-if="type === 'select'" v-model="value">
      <option v-for="[v, l] in options" :key="v" :value="v">{{ l }}</option>
    </select>
    <input v-else v-model="value" :type="type" />
  </label>
</template>
