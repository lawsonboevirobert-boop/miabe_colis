<script setup>
const photos = [
  { src: '/img/photos/colis-emballes.jpg', alt: 'Colis emballés sous film plastique, prêts à être pesés', caption: 'Chaque colis est emballé et étiqueté avant le départ.' },
  { src: '/img/photos/sacs-prets.jpg', alt: 'Sacs, cadeaux et chocolats prêts à partir', caption: 'Cadeaux, vêtements, produits du quotidien : on s’occupe de tout.' },
  { src: '/img/photos/aeroport.jpg', alt: "Sacs de voyage marqués Fragile sur un chariot à l'aéroport", caption: "À l'aéroport, vos colis partent bien protégés." },
];
</script>

<template>
  <section class="section section-alt" id="photos">
    <div class="container">
      <h2 class="section-title">Vos colis, du dépôt à l'avion</h2>
      <p class="section-sub">Quelques photos de nos derniers envois entre Paris et Lomé.</p>
      <div class="gallery">
        <figure v-for="p in photos" :key="p.src">
          <img :src="p.src" :alt="p.alt" loading="lazy" />
          <figcaption>{{ p.caption }}</figcaption>
        </figure>
      </div>
    </div>
  </section>
</template>

<style scoped>
.gallery {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 20px;
}
figure {
  margin: 0;
  background: var(--card);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  overflow: hidden;
  box-shadow: var(--shadow);
}
img {
  display: block;
  width: 100%;
  aspect-ratio: 3 / 4;
  object-fit: cover;
}
figcaption {
  padding: 14px 16px;
  color: var(--muted);
  font-size: 0.95rem;
}
@media (max-width: 820px) {
  .gallery {
    grid-template-columns: 1fr;
    max-width: 420px;
    margin: 0 auto;
  }
}
</style>
