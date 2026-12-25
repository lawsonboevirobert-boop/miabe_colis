<script setup>
import { site } from './store.js';
import TopBar from './components/TopBar.vue';
import HeroSection from './components/HeroSection.vue';
import WelcomeSection from './components/WelcomeSection.vue';
import StepsSection from './components/StepsSection.vue';
import TarifsSection from './components/TarifsSection.vue';
import DeparturesSection from './components/DeparturesSection.vue';
import AgencySection from './components/AgencySection.vue';
import PickupSection from './components/PickupSection.vue';
import ReviewsSection from './components/ReviewsSection.vue';
import RulesSection from './components/RulesSection.vue';
import ContactSection from './components/ContactSection.vue';
import SiteFooter from './components/SiteFooter.vue';
import ChatWidget from './components/ChatWidget.vue';
</script>

<template>
  <TopBar />
  <main>
    <p v-if="site.error" class="empty container" style="margin-top: 120px">Le site est momentanément indisponible. Réessayez dans un instant.</p>
    <template v-else-if="site.data">
      <HeroSection />
      <WelcomeSection />
      <StepsSection />
      <TarifsSection />
      <DeparturesSection />
      <AgencySection />
      <PickupSection />
      <ReviewsSection />
      <RulesSection />
      <ContactSection />
    </template>
  </main>
  <template v-if="site.data">
    <SiteFooter />
    <ChatWidget />
  </template>
</template>
