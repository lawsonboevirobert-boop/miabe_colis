<script setup>
import { computed } from 'vue';
import { brandName, site } from '../store.js';
import { safeUrl } from '../../shared/format.js';

const email = computed(() => site.data.brand.email);
const instagram = computed(() => safeUrl(site.data.social.instagram));
const tiktok = computed(() => safeUrl(site.data.social.tiktok));
const year = new Date().getFullYear();
</script>

<template>
  <footer class="footer">
    <div class="container footer-inner">
      <div>
        <strong>{{ brandName }}</strong>
        <p class="footer-muted">Envoi de colis France ⇄ Togo</p>
      </div>
      <div class="footer-links">
        <a v-if="email" :href="`mailto:${email}`">{{ email }}</a>
        <a v-if="instagram" :href="instagram" target="_blank" rel="noopener">Instagram</a>
        <a v-if="tiktok" :href="tiktok" target="_blank" rel="noopener">TikTok</a>
        <a href="#reglement">Règlement</a>
      </div>
      <p class="footer-muted">© {{ year }} {{ brandName }}</p>
    </div>
  </footer>
</template>
