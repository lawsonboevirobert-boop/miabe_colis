// Petites fonctions partagées par le site et le dashboard.

export const digits = (phone) => String(phone || '').replace(/[^\d]/g, '');

export const routeLabel = (dir) => (dir === 'tg-fr' ? 'Togo → France' : 'France → Togo');

export const ROUTES = [
  ['fr-tg', 'France → Togo'],
  ['tg-fr', 'Togo → France'],
];

// Lien http(s) ou chemin du site (/media/...) ; tout le reste est refusé.
export const safeUrl = (u) => (/^https?:\/\//i.test(u || '') || /^\/[^/]/.test(u || '') ? u : '');

export const stars = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);

// Collaborateurs d'une équipe : [{ name, phone }], sans les numéros vides.
export function people(contact) {
  if (!contact) return [];
  if (Array.isArray(contact.team)) return contact.team.filter((p) => p.phone);
  return [
    { name: contact.name, phone: contact.phone },
    { name: contact.name2, phone: contact.phone2 },
  ].filter((p) => p.phone);
}

// « M. Spero au +228 ... ou à M. Steeve au +228 ... »
export const who = (list) => list.map((p) => `${p.name ? p.name + ' au ' : ''}${p.phone}`).join(' ou à ');

export const waLink = (phone, text) => `https://wa.me/${digits(phone)}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
