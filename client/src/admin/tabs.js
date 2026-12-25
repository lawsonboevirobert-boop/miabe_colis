// Onglets du dashboard et champs modifiables.
// Un champ : [chemin dans les données, libellé, type, options, pleine largeur].
import { ROUTES } from '../shared/format.js';

export const EDITABLE = ['brand', 'contacts', 'social', 'pickup', 'pickupFrance', 'video', 'assistant', 'tarifs', 'departures', 'steps', 'rules', 'faq'];

const team = (key, country, example, addressLabel) => [
  [`contacts.${key}.name`, `Nom du collaborateur (ex : ${country})`],
  [`contacts.${key}.phone`, `Téléphone / WhatsApp (format international, ex : ${example})`],
  [`contacts.${key}.name2`, 'Deuxième collaborateur (facultatif)'],
  [`contacts.${key}.phone2`, 'Numéro du deuxième collaborateur'],
  [`contacts.${key}.address`, addressLabel],
  [`contacts.${key}.hours`, 'Horaires'],
];

const pickupFields = (key, gps) => [
  [`${key}.title`, 'Titre'],
  [`${key}.address`, 'Adresse affichée'],
  [`${key}.mapQuery`, `Position sur la carte : adresse précise ou coordonnées GPS (ex : ${gps})`],
  [`${key}.hours`, 'Horaires'],
  [`${key}.details`, 'Informations utiles', 'textarea'],
];

export const TABS = [
  {
    id: 'general',
    label: 'Général',
    type: 'form',
    groups: [
      { title: 'Marque', fields: [['brand.name', 'Nom du site'], ['brand.slogan', 'Titre principal (accueil)'], ['brand.email', 'E-mail affiché sur le site']] },
      {
        title: 'Équipe France',
        help: 'Collaborateurs proposés aux clients qui envoient depuis la France (Paris → Lomé). Ils reçoivent un SMS à chaque message du chat.',
        fields: team('france', 'M. Serge', '+33 6 12 34 56 78', 'Adresse du point de dépôt'),
      },
      {
        title: 'Équipe Togo',
        help: 'Collaborateurs proposés aux clients qui envoient depuis le Togo (Lomé → Paris). Ils reçoivent un SMS à chaque message du chat.',
        fields: team('togo', 'M. Spero', '+228 90 12 34 56', "Adresse de l'agence"),
      },
      { title: 'Réseaux sociaux', help: 'Laissez vide pour masquer le bouton.', fields: [['social.instagram', 'Lien Instagram'], ['social.tiktok', 'Lien TikTok']] },
    ],
  },
  {
    id: 'pickup',
    label: 'Dépôt et retrait',
    type: 'form',
    groups: [
      {
        title: 'Lomé : dépôt et retrait',
        help: "Dépôt des colis à envoyer en France et retrait des colis arrivés de France. Astuce : dans Google Maps, faites un clic droit sur l'agence et copiez les coordonnées GPS.",
        fields: pickupFields('pickup', '6.1319, 1.2228'),
      },
      {
        title: 'France : dépôt et retrait',
        help: 'Dépôt des colis à envoyer au Togo et retrait des colis arrivés du Togo.',
        fields: pickupFields('pickupFrance', '48.9100, 2.2850'),
      },
    ],
  },
  {
    id: 'video',
    label: "Vidéo de l'agence",
    type: 'form',
    groups: [
      {
        title: 'Vidéo',
        help: 'Collez un lien YouTube, TikTok, Instagram (reel) ou un lien vers un fichier .mp4 (ex : /media/agence.mp4).',
        fields: [['video.title', 'Titre'], ['video.url', 'Lien de la vidéo'], ['video.caption', "Texte d'accompagnement", 'textarea']],
      },
    ],
  },
  {
    id: 'tarifs',
    label: 'Tarifs',
    type: 'list',
    path: 'tarifs',
    addLabel: 'Ajouter un tarif',
    item: [['label', 'Intitulé'], ['price', 'Prix (ex : 10 €)'], ['unit', 'Unité (ex : par kg)'], ['note', 'Précision', 'text', null, true]],
    blank: { label: '', price: '', unit: '', note: '' },
  },
  {
    id: 'departures',
    label: 'Départs',
    type: 'list',
    path: 'departures',
    addLabel: 'Ajouter un départ',
    help: 'Les départs passés disparaissent automatiquement du site.',
    item: [
      ['date', 'Date de départ', 'date'],
      ['direction', 'Trajet', 'select', ROUTES],
      ['mode', 'Mode', 'select', [['Avion', 'Avion'], ['Bateau', 'Bateau']]],
      ['deadline', 'Date limite de dépôt', 'date'],
      ['note', 'Note (ex : places limitées)', 'text', null, true],
    ],
    blank: { date: '', direction: 'fr-tg', mode: 'Avion', deadline: '', note: '' },
  },
  {
    id: 'steps',
    label: 'Étapes',
    type: 'list',
    path: 'steps',
    addLabel: 'Ajouter une étape',
    item: [['title', 'Titre'], ['text', 'Texte', 'textarea', null, true]],
    blank: { title: '', text: '' },
  },
  {
    id: 'rules',
    label: 'Règlement',
    type: 'list',
    path: 'rules',
    addLabel: 'Ajouter un article',
    item: [['title', 'Titre'], ['text', 'Texte', 'textarea', null, true]],
    blank: { title: '', text: '' },
  },
  {
    id: 'assistant',
    label: 'Assistant du chat',
    type: 'form',
    groups: [
      {
        title: 'Présentation',
        help: 'Ce que le client voit en ouvrant le chat.',
        fields: [['assistant.name', 'Nom affiché en haut du chat'], ['assistant.subtitle', 'Sous-titre'], ['assistant.welcome', "Message d'accueil", 'textarea']],
      },
      {
        title: 'Façon de répondre',
        help: "Sert aux réponses libres du chat. Écrivez-le comme vous l'expliqueriez à quelqu'un qui rejoint l'équipe.",
        fields: [
          ['assistant.address', 'Vouvoyer ou tutoyer le client', 'select', [['vous', 'Vouvoiement'], ['tu', 'Tutoiement']]],
          ['assistant.style', 'Ton et style', 'textarea'],
          ['assistant.instructions', "Consignes en plus (ex : délais habituels, promotion en cours, ce qu'il ne faut pas dire)", 'textarea'],
        ],
      },
      {
        title: 'Quand le chat ne connaît pas la réponse',
        help: '{contact} est remplacé par les collaborateurs du pays de départ du client.',
        fields: [['assistant.unknown', 'Réponse', 'textarea']],
      },
    ],
  },
  {
    id: 'faq',
    label: 'Chatbot (FAQ)',
    type: 'list',
    path: 'faq',
    addLabel: 'Ajouter une réponse',
    help: 'Le chatbot répond quand la question du client contient un des mots-clés.',
    item: [['question', 'Question'], ['keywords', 'Mots-clés (séparés par des virgules)'], ['answer', 'Réponse du chatbot', 'textarea', null, true]],
    blank: { question: '', keywords: '', answer: '' },
  },
  { id: 'reviews', label: 'Avis', type: 'reviews' },
  { id: 'messages', label: 'Messages', type: 'messages' },
  { id: 'notifications', label: 'E-mails, SMS et chat', type: 'notifications' },
];
