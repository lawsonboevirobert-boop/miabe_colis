<script setup>
// Chat du site : répond aux questions (réponses toutes prêtes, ou Gemini si une clé est
// configurée sur le serveur), oriente le client vers le collaborateur de son pays de départ
// et transmet sa demande (SMS + e-mail).
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { brandName, setDirection, site, team, waMessage } from '../store.js';
import { digits, routeLabel, waLink, who } from '../../shared/format.js';
import ChatForm from './ChatForm.vue';

const open = ref(false);
const entries = ref([]);
const body = ref(null);
const field = ref(null);
const question = ref('');
let started = false;
let lastQuestion = '';
let awaitingWeight = false; // le chat vient de demander le poids du colis
let uid = 0;
const history = []; // derniers échanges envoyés à Gemini pour garder le fil

// Nom, accueil, ton et réponse « je ne sais pas » : réglés dans le dashboard (onglet « Assistant du chat »).
const assistant = computed(() => site.data?.assistant || {});
const title = computed(() => assistant.value.name || brandName.value);

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const isExternal = (href) => /^https?:/.test(href);

async function scrollDown() {
  await nextTick();
  if (body.value) body.value.scrollTop = body.value.scrollHeight;
}

async function push(entry) {
  entries.value.push({ id: ++uid, ...entry });
  const added = entries.value[entries.value.length - 1];
  await scrollDown();
  return added;
}
const say = (text, from = 'bot') => push({ type: 'bubble', from, text });
const chips = (items) => push({ type: 'chips', items });

function pick(chip) {
  say(chip.label, 'user');
  chip.run();
}

/* ---------- Réponses ---------- */

// Un bouton WhatsApp par collaborateur du pays de départ.
// text : message déjà rempli dans WhatsApp (par défaut, le message général du trajet).
const whatsappChips = (text) =>
  team.value.map((p) => ({ label: `💬 WhatsApp ${p.name || p.phone}`, wa: true, href: waLink(p.phone, text || waMessage(site.direction)) }));

const guide = () => say(`Pour un envoi ${routeLabel(site.direction)}, écrivez directement à ${who(team.value)}, par SMS ou WhatsApp.`);

function menu() {
  chips([
    { label: 'Tarifs', run: tarifs },
    { label: 'Prochains départs', run: departures },
    { label: 'Dépôt et retrait', run: () => pickup() },
    { label: 'Règlement', run: rules },
    { label: '✉️ Laisser un message', run: () => messageForm() },
    ...whatsappChips(),
  ]);
}

function askDirection() {
  chips([
    { label: '🇫🇷 Depuis la France', run: () => chooseDirection('fr-tg') },
    { label: '🇹🇬 Depuis le Togo', run: () => chooseDirection('tg-fr') },
  ]);
}

function chooseDirection(dir) {
  setDirection(dir);
  say(`Très bien, un envoi ${routeLabel(dir)} 👍 Votre contact est ${who(team.value)}, joignable par SMS ou WhatsApp.`);
  askWeight();
}

function tarifs() {
  const t = site.data.tarifs;
  say(t.length ? 'Nos tarifs :\n' + t.map((x) => `• ${x.label} : ${x.price} ${x.unit}`).join('\n') : 'Nos tarifs sont donnés sur demande.');
  if (pricePerKg()) return askWeight();
  chips([{ label: '✉️ Demander un devis', run: () => messageForm('Bonjour, je souhaite un devis pour ') }, ...whatsappChips(), { label: 'Autre question', run: menu }]);
}

/* ---------- Estimation du prix à partir du poids ---------- */

// Prix au kilo pris dans l'onglet Tarifs du dashboard (ex : « 10 € », « par kg »).
function pricePerKg() {
  const t = site.data.tarifs.find((x) => /\b(kg|kilo)/i.test(`${x.unit} ${x.price}`));
  const n = t ? parseFloat(String(t.price).replace(',', '.').replace(/[^\d.]/g, '')) : NaN;
  return n > 0 ? n : null;
}
const euros = (n) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(n);
const kg = (n) => `${String(Math.round(n * 10) / 10).replace('.', ',')} kg`;
const num = (s) => parseFloat(s.replace(',', '.'));
const NO_WEIGHT = /(sais pas|ne sais|aucune idee|connais pas|pas encore|pas pese|pas de balance|pas sur)/;

// Poids lu dans le message : « 8 kg », « 8,5 kilos », « 500 g », « 2 colis de 5 kg », « 5 kg et 8 kg ».
// Juste après la question sur le poids, un nombre seul suffit (« 8 », « environ 12 »).
function readWeight(q, bare) {
  const multi = q.match(/(\d+)\s*(?:colis|cartons?|sacs?|valises?)\s*de\s*(\d+(?:[.,]\d+)?)\s*(?:kg|kilogrammes?|kilos?)\b/);
  if (multi) return { kg: num(multi[1]) * num(multi[2]), label: `${multi[1]} colis de ${kg(num(multi[2]))}, soit ${kg(num(multi[1]) * num(multi[2]))}` };
  const found = [...q.matchAll(/(\d+(?:[.,]\d+)?)\s*(kg|kilogrammes?|kilos?|grammes?|g)\b/g)].map((m) => (m[2].startsWith('g') ? num(m[1]) / 1000 : num(m[1])));
  if (found.length) {
    const total = found.reduce((a, b) => a + b, 0);
    return { kg: total, label: found.length > 1 ? `${kg(total)} au total` : kg(total) };
  }
  const alone = bare && q.match(/^\D{0,25}?(\d+(?:[.,]\d+)?)\D{0,15}$/);
  return alone ? { kg: num(alone[1]), label: kg(num(alone[1])) } : null;
}

function askWeight() {
  awaitingWeight = true;
  say('Vous connaissez à peu près le poids de votre colis ? Dites-le-moi et je vous calcule le prix.');
  chips([{ label: 'Je ne connais pas le poids', run: noWeight }, { label: 'Autre question', run: menu }]);
}

function noWeight() {
  awaitingWeight = false;
  const p = pricePerKg();
  say(
    'Pas de souci. Montez sur un pèse-personne avec le colis, puis sans : la différence, c\'est son poids.' +
      (p ? ` Pour vous donner une idée, 5 kg reviennent à ${euros(5 * p)} et 10 kg à ${euros(10 * p)}.` : '') +
      " Écrivez-moi le poids quand vous l'avez."
  );
  chips([{ label: 'Autre question', run: menu }]);
}

function estimate(w) {
  awaitingWeight = false;
  const p = pricePerKg();
  const names = team.value.map((x) => x.name || x.phone).join(' ou ');
  if (!p || !(w.kg > 0)) {
    say(`Pour le prix, ${names} vous répond directement.`);
    return chips([...whatsappChips(), { label: '✉️ Laisser un message', run: () => messageForm() }]);
  }
  if (w.kg > 300) {
    say(`Pour ${w.label}, mieux vaut voir le prix directement avec ${who(team.value)}.`);
    return chips([...whatsappChips(`Bonjour, je souhaite envoyer ${w.label} (${routeLabel(site.direction)}). Pouvez-vous me faire un prix ?`), { label: 'Autre question', run: menu }]);
  }
  const total = euros(w.kg * p);
  const text = `Pour ${w.label}, comptez environ ${total} (${euros(p)} le kilo). C'est une estimation : le prix exact vous sera confirmé au dépôt.`;
  say(text);
  say(`Pour réserver, écrivez à ${names} sur WhatsApp : le message est déjà rempli.`);
  history.push({ from: 'user', text: lastQuestion }, { from: 'bot', text });
  const booking = `Bonjour, je souhaite envoyer ${w.label} (${routeLabel(site.direction)}). Estimation du site : ${total}.`;
  chips([...whatsappChips(booking), { label: '✉️ Laisser un message', run: () => messageForm(booking) }, { label: 'Autre question', run: menu }]);
}

function departures() {
  const list = site.data.departures.filter((x) => x.direction === site.direction).slice(0, 4);
  const fmt = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const day = (iso) => fmt.format(new Date(iso + 'T12:00:00'));
  say(
    list.length
      ? `Prochains départs ${routeLabel(site.direction)} :\n` +
          list.map((x) => `• ${x.date ? day(x.date) : 'date à confirmer'} (${x.mode || 'Avion'})${x.deadline ? ` - dépôt avant le ${day(x.deadline)}` : ''}`).join('\n')
      : 'Les prochaines dates ne sont pas encore publiées. Contactez-nous pour réserver votre place.'
  );
  chips([{ label: 'Voir tous les départs', href: '#departs' }, ...whatsappChips(), { label: 'Autre question', run: menu }]);
}

// Trajet deviné dans la phrase du client : « depuis la France », « vers Lomé », « de Lomé à Paris »...
function detectDirection(q) {
  if (/\b(je suis|j'habite|je vis|on est|nous sommes) (a|au|en) (lome|togo)\b/.test(q)) return 'tg-fr';
  if (/\b(je suis|j'habite|je vis|on est|nous sommes) (a|en) (paris|france|asnieres)\b/.test(q)) return 'fr-tg';
  const toTogo = /\b((depuis|de|a partir de) (la )?france|(depuis|de) paris|(vers|pour|au|a destination du) (le )?togo|(vers|pour|a) lome|(france|paris) (vers|pour|au|a)\b)/.test(q);
  const toFrance = /\b((depuis|de|a partir de) (le |du )?togo|(depuis|de) lome|(vers|pour|a destination de) (la )?france|(vers|pour|a) paris|(togo|lome) (vers|pour|en|a)\b)/.test(q);
  if (toTogo === toFrance) return null;
  return toTogo ? 'fr-tg' : 'tg-fr';
}

// Lieu de dépôt et de retrait : celui que la question nomme, sinon le lieu de dépôt
// (pays de départ) ou, si la question parle de récupérer un colis, le lieu d'arrivée.
function pickup(text = '') {
  const q = norm(text);
  let france;
  if (/(asnieres|henri say|92600)/.test(q)) france = true;
  else if (/(lome|tokoin|wuiti)/.test(q)) france = false;
  else if (/(retir|recuper|recevoir|arrive)/.test(q)) france = site.direction === 'tg-fr';
  else france = site.direction === 'fr-tg';
  const p = france && site.data.pickupFrance ? site.data.pickupFrance : site.data.pickup;
  say(`${p.title} (dépôt et retrait) :\n` + [p.address, p.hours, p.details].filter(Boolean).join('\n'));
  chips([
    { label: '📍 Itinéraire', href: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(p.mapQuery || p.address)}` },
    { label: 'Voir la carte', href: '#retrait' },
    { label: 'Autre question', run: menu },
  ]);
}

function rules() {
  say('Les points principaux de notre règlement :\n' + site.data.rules.map((r) => `• ${r.title}`).join('\n'));
  chips([{ label: 'Lire le règlement', href: '#reglement' }, { label: 'Autre question', run: menu }]);
}

// Petites phrases de la conversation : salut, merci, ça va, d'accord, au revoir...
const GREETING = /^(bonjour|bonsoir|salut|hello|hi|coucou|bjr|slt|hey|yo|cc)\b[\s,!.]*/;

function smallTalk(q, greeted) {
  const short = q.split(/\s+/).filter(Boolean).length <= 6;
  const hello = greeted ? `${greeted === 'bonsoir' ? 'Bonsoir' : 'Bonjour'} ! ` : '';
  if (/\b(robot|humain|bot|chatbot|qui es[ -]tu|t'es qui|qui etes[ -]vous|vous etes qui)\b/.test(q)) {
    say(`${hello}Je suis l'assistant du site : je réponds aux questions courantes. Pour parler directement à quelqu'un de l'équipe, écrivez à ${who(team.value)}.`);
    chips([...whatsappChips(), { label: '✉️ Laisser un message', run: () => messageForm() }]);
    return true;
  }
  if (short && (/^(et )?(toi |vous )?(ca va|ca vas)( (et )?(toi|vous|bien))?\s*\??$/.test(q) || /\b(comment (vas|allez)|vous allez bien|tu vas bien)\b/.test(q))) {
    say(`${hello}Très bien, merci ! Et vous ? Dites-moi ce que je peux faire pour votre colis.`);
    return true;
  }
  if (short && /\b(merci|thanks|thank you)\b/.test(q)) {
    say('Avec plaisir 😊 Si vous avez une autre question, je suis là.');
    return true;
  }
  if (short && /\b(au revoir|bonne (journee|soiree|nuit)|a bientot|a plus|bye)\b/.test(q)) {
    say(`Merci à vous et à bientôt chez ${brandName.value} ! ${new Date().getHours() >= 18 ? 'Bonne soirée' : 'Bonne journée'} 😊`);
    return true;
  }
  if (short && /^(ok|okay|d'accord|dac|super|parfait|top|cool|tres bien|entendu|ca marche|oui)\b/.test(q)) {
    say('Parfait ! Autre chose pour votre colis ?');
    menu();
    return true;
  }
  if (greeted && !q) {
    say(`${hello}Que puis-je faire pour vous ? Un envoi à préparer, un tarif, une date de départ ?`);
    menu();
    return true;
  }
  return false;
}

function answer(text) {
  const greeted = (norm(text).match(GREETING) || [])[1];
  const q = norm(text).replace(GREETING, '').trim();
  const w = readWeight(q, awaitingWeight);
  if (w) return estimate(w);
  if (awaitingWeight && NO_WEIGHT.test(q)) return noWeight();
  awaitingWeight = false;
  if (smallTalk(q, greeted)) return;
  if (/(tarif|prix|combien|cout|devis|kilo|\bkg\b)/.test(q)) return tarifs();
  if (/(depart|date|prochain|quand)/.test(q)) return departures();
  if (/(retrait|retirer|recuperer|deposer|depot|lome|asnieres|henri say|adresse|agence|ou etes|ou se trouve)/.test(q)) return pickup(text);
  if (/(whatsapp|telephone|appeler|numero|contact|sms|serge|spero|steeve)/.test(q)) {
    guide();
    return chips([...whatsappChips(), { label: '✉️ Laisser un message', run: () => messageForm() }]);
  }
  // « Je veux envoyer un colis depuis la France » : on répond pour ce trajet.
  const dir = detectDirection(q);
  if (dir && /(envo|expedi|colis|achemin)/.test(q)) return chooseDirection(dir);

  // Questions fréquentes du dashboard : la réponse qui a le plus de mots-clés en commun.
  let best = null;
  let bestScore = 0;
  for (const f of site.data.faq) {
    const score = String(f.keywords || '')
      .split(',')
      .map((k) => norm(k).trim())
      .filter((k) => k && q.includes(k)).length;
    if (score > bestScore) {
      best = f;
      bestScore = score;
    }
  }
  if (best) {
    say(best.answer);
    return chips([{ label: 'Autre question', run: menu }, { label: "✉️ Écrire à l'équipe", run: () => messageForm() }]);
  }
  const unknown = assistant.value.unknown || "Bonne question ! Je préfère vérifier avec l'équipe. Laissez-moi un message, ou écrivez directement à {contact} sur WhatsApp.";
  say(unknown.replaceAll('{contact}', who(team.value)));
  chips([{ label: '✉️ Laisser un message', run: () => messageForm() }, ...whatsappChips()]);
}

// Question libre : réponse de Gemini à partir des informations du site.
// En cas d'échec, le chat revient aux réponses toutes prêtes.
async function smartAnswer(text) {
  const bubble = await say('…');
  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ question: text, direction: site.direction, history: history.slice(-6) }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error);
    bubble.text = json.answer;
    history.push({ from: 'user', text }, { from: 'bot', text: json.answer });
    awaitingWeight = /(poids|pese|kilo)/.test(norm(json.answer)) && json.answer.includes('?');
    await scrollDown();
    // Boutons seulement quand la réponse renvoie vers un collaborateur, comme dans une vraie conversation.
    const said = digits(json.answer);
    const names = team.value.map((p) => (p.name || '').replace(/^(M\.|Mme|Mr)\s*/i, '')).filter(Boolean);
    if (team.value.some((p) => p.phone && said.includes(digits(p.phone).slice(-8))) || names.some((n) => json.answer.includes(n))) {
      chips([...whatsappChips(), { label: '✉️ Laisser un message', run: () => messageForm() }]);
    }
  } catch {
    entries.value = entries.value.filter((e) => e.id !== bubble.id);
    answer(text);
  }
}

function messageForm(prefill) {
  say('Laissez votre nom, votre téléphone ou votre e-mail, et votre message.');
  push({ type: 'form', prefill: prefill || lastQuestion || '' });
}

function onSent(id, { name, json }) {
  entries.value = entries.value.filter((e) => e.id !== id);
  const sent = [json.texted && 'un SMS', json.emailed && 'un e-mail'].filter(Boolean).join(' et ');
  say(`Merci ${name} ! Votre message est transmis à ${who(json.team || team.value)}.${sent ? ` Vous allez recevoir ${sent} de confirmation.` : ''}`);
  lastQuestion = '';
  chips([{ label: 'Autre question', run: menu }]);
}

/* ---------- Ouverture et saisie ---------- */

// mode « price » : ouvert depuis un bouton « Calculer mon prix », le chat passe directement au tarif.
async function openChat(mode) {
  open.value = true;
  if (!started) {
    started = true;
    if (mode === 'price') say(`Bonjour 😊 Pour un envoi ${routeLabel(site.direction)} :`);
    else {
      say(assistant.value.welcome || `Bonjour et bienvenue chez ${brandName.value} 😊 Votre colis part de France ou du Togo ?`);
      askDirection();
    }
  }
  if (mode === 'price') tarifs();
  await nextTick();
  field.value?.focus();
}
const onOpenRequest = (e) => openChat(e.detail);

const close = () => (open.value = false);

async function ask() {
  const text = question.value.trim();
  if (!text) return;
  question.value = '';
  say(text, 'user');
  lastQuestion = text;
  const dir = detectDirection(norm(text));
  if (dir && dir !== site.direction) setDirection(dir);
  // Poids donné : le calcul se fait ici, même quand Gemini est actif, pour un prix toujours exact.
  const q = norm(text).replace(GREETING, '').trim();
  const local = readWeight(q, awaitingWeight) || (awaitingWeight && NO_WEIGHT.test(q));
  if (site.data.smartChat && !local) {
    awaitingWeight = false;
    return smartAnswer(text);
  }
  // Petit temps « en train d'écrire » avant la réponse toute prête.
  const typing = await say('…');
  await wait(500 + Math.random() * 400);
  entries.value = entries.value.filter((e) => e.id !== typing.id);
  answer(text);
}

const onKey = (e) => {
  if (e.key === 'Escape' && open.value) close();
};
onMounted(() => {
  document.addEventListener('keydown', onKey);
  window.addEventListener('miabe:chat', onOpenRequest);
});
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKey);
  window.removeEventListener('miabe:chat', onOpenRequest);
});
</script>

<template>
  <button v-show="!open" class="chat-toggle" aria-label="Ouvrir le chat" :aria-expanded="String(open)" @click="openChat()">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H8l-4 4V6a2 2 0 0 1 2-2Z" /></svg>
    <span>Une question ?</span>
  </button>

  <section v-show="open" class="chat" :aria-label="`Chat ${title}`">
    <header class="chat-head">
      <div>
        <strong>{{ title }}</strong>
        <small>{{ assistant.subtitle || 'Réponse par SMS, e-mail ou WhatsApp' }}</small>
      </div>
      <button class="chat-close" aria-label="Fermer le chat" @click="close">×</button>
    </header>

    <div ref="body" class="chat-body" aria-live="polite">
      <template v-for="e in entries" :key="e.id">
        <div v-if="e.type === 'bubble'" class="bubble" :class="e.from">{{ e.text }}</div>
        <div v-else-if="e.type === 'chips'" class="chips">
          <template v-for="(c, i) in e.items" :key="i">
            <a
              v-if="c.href"
              class="chip"
              :class="{ wa: c.wa }"
              :href="c.href"
              :target="isExternal(c.href) ? '_blank' : undefined"
              :rel="isExternal(c.href) ? 'noopener' : undefined"
              @click="!isExternal(c.href) && close()"
            >{{ c.label }}</a>
            <button v-else type="button" class="chip" @click="pick(c)">{{ c.label }}</button>
          </template>
        </div>
        <ChatForm v-else :prefill="e.prefill" :direction="site.direction" @sent="(r) => onSent(e.id, r)" @error="(msg) => say(msg)" />
      </template>
    </div>

    <form class="chat-input" @submit.prevent="ask">
      <input ref="field" v-model="question" type="text" placeholder="Écrivez votre question…" aria-label="Votre question" maxlength="500" />
      <button type="submit" aria-label="Envoyer">➤</button>
    </form>
  </section>
</template>
