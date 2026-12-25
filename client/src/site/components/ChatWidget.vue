<script setup>
// Chat du site : répond aux questions (réponses toutes prêtes, ou Gemini si une clé est
// configurée sur le serveur), oriente le client vers le collaborateur de son pays de départ
// et transmet sa demande (SMS + e-mail).
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { brandName, setDirection, site, team, waMessage } from '../store.js';
import { routeLabel, waLink, who } from '../../shared/format.js';
import ChatForm from './ChatForm.vue';

const open = ref(false);
const entries = ref([]);
const body = ref(null);
const field = ref(null);
const question = ref('');
let started = false;
let lastQuestion = '';
let uid = 0;
const history = []; // derniers échanges envoyés à Gemini pour garder le fil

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
const whatsappChips = () =>
  team.value.map((p) => ({ label: `💬 WhatsApp ${p.name || p.phone}`, wa: true, href: waLink(p.phone, waMessage(site.direction)) }));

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
  say("D'où envoyez-vous votre colis ?");
  chips([
    { label: '🇫🇷 Depuis la France', run: () => chooseDirection('fr-tg') },
    { label: '🇹🇬 Depuis le Togo', run: () => chooseDirection('tg-fr') },
  ]);
}

function chooseDirection(dir) {
  setDirection(dir);
  guide();
  say('Je peux aussi vous renseigner ou transmettre votre demande : vous recevrez une confirmation par SMS ou par e-mail.');
  menu();
}

function tarifs() {
  const t = site.data.tarifs;
  say(t.length ? 'Nos tarifs :\n' + t.map((x) => `• ${x.label} : ${x.price} ${x.unit}`).join('\n') : 'Nos tarifs sont donnés sur demande.');
  say('Pour un devis précis, laissez-nous un message ou écrivez-nous sur WhatsApp.');
  chips([{ label: '✉️ Demander un devis', run: () => messageForm('Bonjour, je souhaite un devis pour ') }, ...whatsappChips(), { label: 'Autre question', run: menu }]);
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

function answer(text) {
  const q = norm(text);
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
  say("Je n'ai pas la réponse à cette question. Laissez-nous un message : votre collaborateur le reçoit par SMS et vous recontacte.");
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
    await scrollDown();
    chips([{ label: '✉️ Laisser un message', run: () => messageForm() }, ...whatsappChips(), { label: 'Autre question', run: menu }]);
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

async function openChat() {
  open.value = true;
  if (!started) {
    started = true;
    say(`Bonjour 👋 Je suis l'assistant ${brandName.value}. Je vous indique la bonne personne à contacter selon le pays d'où part votre colis.`);
    askDirection();
  }
  await nextTick();
  field.value?.focus();
}

const close = () => (open.value = false);

function ask() {
  const text = question.value.trim();
  if (!text) return;
  question.value = '';
  say(text, 'user');
  lastQuestion = text;
  const dir = detectDirection(norm(text));
  if (dir && dir !== site.direction) setDirection(dir);
  if (site.data.smartChat) smartAnswer(text);
  else answer(text);
}

const onKey = (e) => {
  if (e.key === 'Escape' && open.value) close();
};
onMounted(() => document.addEventListener('keydown', onKey));
onBeforeUnmount(() => document.removeEventListener('keydown', onKey));
</script>

<template>
  <button v-show="!open" class="chat-toggle" aria-label="Ouvrir le chat" :aria-expanded="String(open)" @click="openChat">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H8l-4 4V6a2 2 0 0 1 2-2Z" /></svg>
    <span>Une question ?</span>
  </button>

  <section v-show="open" class="chat" :aria-label="`Assistant ${brandName}`">
    <header class="chat-head">
      <div>
        <strong>Assistant {{ brandName }}</strong>
        <small>Réponse par SMS, e-mail ou WhatsApp</small>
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
