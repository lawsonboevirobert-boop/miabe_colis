// État du site public : données chargées depuis /api/site et pays de départ choisi.
import { computed, reactive } from 'vue';
import { people, routeLabel, waLink } from '../shared/format.js';

const DIR_KEY = 'miabe-direction';

export const site = reactive({
  data: null,
  error: false,
  direction: localStorage.getItem(DIR_KEY) === 'tg-fr' ? 'tg-fr' : 'fr-tg',
});

export function setDirection(dir) {
  site.direction = dir === 'tg-fr' ? 'tg-fr' : 'fr-tg';
  localStorage.setItem(DIR_KEY, site.direction);
}

export const brandName = computed(() => site.data?.brand.name || 'Miabé Colis');

// Envoi depuis la France : équipe France. Envoi depuis le Togo : équipe Togo.
export const contact = computed(() => (site.direction === 'tg-fr' ? site.data?.contacts.togo : site.data?.contacts.france));

export const team = computed(() => people(contact.value));

export const waMessage = (dir) => `Bonjour, je souhaite envoyer un colis ${routeLabel(dir)} avec ${brandName.value}.`;

export const mainWaLink = computed(() => (contact.value ? waLink(contact.value.phone, waMessage(site.direction)) : '#'));

export async function loadSite() {
  try {
    const res = await fetch('/api/site');
    if (!res.ok) throw new Error(`Erreur ${res.status}`);
    site.data = await res.json();
    document.title = `${site.data.brand.name} - Envoi de colis France ⇄ Togo`;
  } catch (err) {
    console.error(err);
    site.error = true;
  }
}
