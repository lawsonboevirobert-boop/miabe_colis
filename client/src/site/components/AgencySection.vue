<script setup>
import { computed, ref, watch } from 'vue';
import { site } from '../store.js';
import { safeUrl } from '../../shared/format.js';

// Transforme le lien saisi dans le dashboard en vidéo intégrable.
function embed(raw) {
  const url = safeUrl(raw);
  if (!url) return null;
  let m;
  if ((m = url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})/))) {
    return { kind: 'iframe', src: `https://www.youtube-nocookie.com/embed/${m[1]}`, title: "Vidéo de l'agence", vertical: url.includes('/shorts/') };
  }
  if ((m = url.match(/tiktok\.com\/.*\/video\/(\d+)/))) {
    return { kind: 'iframe', src: `https://www.tiktok.com/embed/v2/${m[1]}`, title: "Vidéo TikTok de l'agence", vertical: true };
  }
  if ((m = url.match(/instagram\.com\/(?:reel|p)\/([\w-]+)/))) {
    return { kind: 'iframe', src: `https://www.instagram.com/reel/${m[1]}/embed`, title: "Vidéo Instagram de l'agence", vertical: true };
  }
  if (/\.(mp4|webm|mov)(\?|$)/i.test(url)) return { kind: 'video', src: url, vertical: false };
  return null;
}

const video = computed(() => embed(site.data.video.url));
const vertical = ref(false);
watch(video, (v) => (vertical.value = !!v?.vertical), { immediate: true });

// Vidéo filmée au téléphone : le cadre passe en format vertical.
const onMeta = (e) => (vertical.value = e.target.videoHeight > e.target.videoWidth);

const instagram = computed(() => safeUrl(site.data.social.instagram));
const tiktok = computed(() => safeUrl(site.data.social.tiktok));
</script>

<template>
  <section class="section section-dark" id="agence">
    <div v-reveal class="container video-grid">
      <div>
        <p class="eyebrow eyebrow-light">Notre agence</p>
        <h2 class="section-title light">{{ site.data.video.title }}</h2>
        <p class="light-muted">{{ site.data.video.caption }}</p>
        <div class="social-row">
          <a v-if="instagram" class="social" :href="instagram" target="_blank" rel="noopener">
            <svg viewBox="0 0 24 24" class="ico" aria-hidden="true">
              <rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" stroke-width="2" />
              <circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="2" />
              <circle cx="17.5" cy="6.5" r="1.2" fill="currentColor" />
            </svg>
            Instagram
          </a>
          <a v-if="tiktok" class="social" :href="tiktok" target="_blank" rel="noopener">
            <svg viewBox="0 0 24 24" class="ico" aria-hidden="true">
              <path fill="currentColor" d="M16.6 5.8A4.3 4.3 0 0 1 15.5 3h-3.1v12.4a2.6 2.6 0 1 1-2.6-2.6c.3 0 .5 0 .8.1V9.7a5.8 5.8 0 1 0 5 5.7V9.1a7.4 7.4 0 0 0 4.3 1.4V7.4a4.3 4.3 0 0 1-3.3-1.6Z" />
            </svg>
            TikTok
          </a>
        </div>
      </div>
      <div class="video-frame" :class="{ vertical }">
        <video v-if="video?.kind === 'video'" :src="video.src" controls playsinline preload="metadata" @loadedmetadata="onMeta"></video>
        <iframe v-else-if="video" :src="video.src" :title="video.title" allow="accelerometer; encrypted-media; picture-in-picture" allowfullscreen loading="lazy"></iframe>
        <div v-else class="video-placeholder">La vidéo de l'agence arrive bientôt.<br />Suivez-nous sur nos réseaux en attendant !</div>
      </div>
    </div>
  </section>
</template>
