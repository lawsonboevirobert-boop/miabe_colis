<script setup>
// Dashboard : connexion, modification des contenus, avis, messages, e-mails et SMS.
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import { EDITABLE, TABS } from './tabs.js';
import { digits, routeLabel, stars } from '../shared/format.js';
import AdminField from './components/AdminField.vue';

const TOKEN_KEY = 'miabe-admin-token';

const token = ref(sessionStorage.getItem(TOKEN_KEY));
const state = ref(null);
const current = ref('general');
const dirty = ref(false);
const saving = ref(false);
const password = ref('');
const loginError = ref('');
const toast = reactive({ text: '', error: false, visible: false });
const panel = ref(null);

const tab = computed(() => TABS.find((t) => t.id === current.value));
const list = computed(() => (tab.value.type === 'list' ? state.value[tab.value.path] : []));
const pendingReviews = computed(() => state.value?.reviews.filter((r) => !r.approved).length || 0);

/* ---------- API ---------- */

async function api(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token.value}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (res.status === 401) {
    logout();
    throw new Error(json.error || 'Session expirée');
  }
  if (!res.ok) throw new Error(json.error || `Erreur ${res.status}`);
  return json;
}

let toastTimer;
function notify(text, error = false) {
  Object.assign(toast, { text, error, visible: true });
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.visible = false), 3500);
}

/* ---------- Connexion ---------- */

async function login() {
  loginError.value = '';
  try {
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password: password.value }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error);
    token.value = json.token;
    sessionStorage.setItem(TOKEN_KEY, json.token);
    password.value = '';
    await start();
  } catch (err) {
    loginError.value = err.message || 'Connexion impossible';
  }
}

function logout() {
  token.value = null;
  state.value = null;
  sessionStorage.removeItem(TOKEN_KEY);
}

function askLogout() {
  if (dirty.value && !confirm('Des modifications ne sont pas enregistrées. Se déconnecter quand même ?')) return;
  logout();
}

async function start() {
  try {
    state.value = await api('GET', '/api/admin/data');
    dirty.value = false;
  } catch {
    /* session expirée : retour à la connexion */
  }
}

// Recharge avis et messages sans perdre les modifications en cours.
async function reload() {
  const fresh = await api('GET', '/api/admin/data');
  if (dirty.value) EDITABLE.forEach((k) => (fresh[k] = state.value[k]));
  state.value = fresh;
}

/* ---------- Listes (tarifs, départs, étapes...) ---------- */

async function addItem() {
  list.value.push(structuredClone(tab.value.blank));
  dirty.value = true;
  await nextTick();
  const rows = panel.value?.querySelectorAll('.row') || [];
  rows[rows.length - 1]?.querySelector('input, textarea')?.focus();
}

function removeItem(i) {
  if (!confirm('Supprimer cet élément ?')) return;
  list.value.splice(i, 1);
  dirty.value = true;
}

function moveItem(i, step) {
  const j = i + step;
  [list.value[i], list.value[j]] = [list.value[j], list.value[i]];
  dirty.value = true;
}

/* ---------- Avis, messages, test e-mail ---------- */

async function action(run, done) {
  try {
    await run();
    notify(done);
    await reload();
  } catch (err) {
    notify(err.message, true);
  }
}

const approve = (r, value) => action(() => api('PATCH', `/api/admin/reviews/${r.id}`, { approved: value }), value ? 'Avis publié sur le site' : 'Avis masqué');

function deleteReview(r) {
  if (confirm('Supprimer définitivement cet avis ?')) action(() => api('DELETE', `/api/admin/reviews/${r.id}`), 'Avis supprimé');
}

function deleteMessage(m) {
  if (confirm('Supprimer ce message ?')) action(() => api('DELETE', `/api/admin/messages/${m.id}`), 'Message supprimé');
}

const testing = ref(false);
async function testEmail() {
  testing.value = true;
  try {
    const r = await api('POST', '/api/admin/test-email');
    notify(`E-mail de test envoyé à ${r.to}`);
  } catch (err) {
    notify(err.message, true);
  }
  testing.value = false;
}

const fmtDate = (iso) => new Date(iso).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
const replyLink = (m) =>
  m.email ? `mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent('Re : votre demande Miabé Colis')}` : `https://wa.me/${digits(m.phone)}`;
const MAIL_NAMES = { brevo: 'Brevo (API)', smtp: 'SMTP', none: 'Non configuré' };

/* ---------- Enregistrement ---------- */

async function save() {
  const payload = Object.fromEntries(EDITABLE.map((k) => [k, state.value[k]]));
  saving.value = true;
  try {
    await api('PUT', '/api/admin/data', payload);
    dirty.value = false;
    notify('Modifications enregistrées et publiées sur le site');
  } catch (err) {
    notify(err.message, true);
  }
  saving.value = false;
}

const beforeUnload = (e) => {
  if (dirty.value) e.preventDefault();
};
onMounted(() => {
  window.addEventListener('beforeunload', beforeUnload);
  if (token.value) start();
});
onBeforeUnmount(() => window.removeEventListener('beforeunload', beforeUnload));
</script>

<template>
  <!-- Connexion -->
  <section v-if="!state" class="login">
    <form class="login-card" @submit.prevent="login">
      <img src="/img/favicon.svg" alt="" width="48" height="48" />
      <h1>Dashboard Miabé Colis</h1>
      <label>Mot de passe<input v-model="password" type="password" required autocomplete="current-password" /></label>
      <button class="btn btn-primary" type="submit">Se connecter</button>
      <p class="form-note error">{{ loginError }}</p>
      <a href="/" class="back-link">← Retour au site</a>
    </form>
  </section>

  <!-- Dashboard -->
  <div v-else class="dash">
    <aside class="side">
      <a href="/" class="logo" target="_blank" rel="noopener"><img src="/img/favicon.svg" alt="" width="30" height="30" /> Miabé Colis</a>
      <nav class="tabs">
        <button v-for="t in TABS" :key="t.id" class="tab" :class="{ active: t.id === current }" @click="current = t.id">
          {{ t.label }}
          <span v-if="t.id === 'reviews' && pendingReviews" class="count">{{ pendingReviews }}</span>
          <span v-if="t.id === 'messages' && state.messages.length" class="count">{{ state.messages.length }}</span>
        </button>
      </nav>
      <button class="btn btn-ghost btn-sm" @click="askLogout">Se déconnecter</button>
    </aside>

    <main class="panel">
      <header class="panel-head">
        <h1>{{ tab.label }}</h1>
        <div class="save-zone">
          <span v-if="dirty" class="dirty">Modifications non enregistrées</span>
          <a class="btn btn-ghost btn-sm" href="/" target="_blank" rel="noopener">Voir le site</a>
          <button class="btn btn-primary btn-sm" :disabled="!dirty || saving" @click="save">Enregistrer</button>
        </div>
      </header>

      <div ref="panel">
        <!-- Formulaires -->
        <template v-if="tab.type === 'form'">
          <section v-for="(g, gi) in tab.groups" :key="gi" class="box">
            <h2 v-if="g.title">{{ g.title }}</h2>
            <p v-if="g.help" class="help">{{ g.help }}</p>
            <AdminField v-for="[p, l, t, o] in g.fields" :key="p" :state="state" :path="p" :label="l" :type="t" :options="o" @change="dirty = true" />
          </section>
        </template>

        <!-- Listes -->
        <template v-else-if="tab.type === 'list'">
          <p v-if="tab.help" class="help" style="margin: 0 0 16px">{{ tab.help }}</p>
          <div v-for="(_, i) in list" :key="`${tab.id}-${i}`" class="row">
            <div class="row-fields">
              <AdminField
                v-for="[k, l, t, o, w] in tab.item"
                :key="k"
                :state="state"
                :path="`${tab.path}.${i}.${k}`"
                :label="l"
                :type="t"
                :options="o"
                :wide="!!w"
                @change="dirty = true"
              />
            </div>
            <div class="row-actions">
              <button class="icon-btn" :disabled="i === 0" title="Monter" @click="moveItem(i, -1)">↑</button>
              <button class="icon-btn" :disabled="i === list.length - 1" title="Descendre" @click="moveItem(i, 1)">↓</button>
              <button class="icon-btn danger" @click="removeItem(i)">Supprimer</button>
            </div>
          </div>
          <p v-if="!list.length" class="empty">Aucun élément pour le moment.</p>
          <button class="btn btn-ghost add-btn" @click="addItem">+ {{ tab.addLabel }}</button>
        </template>

        <!-- Avis -->
        <template v-else-if="tab.type === 'reviews'">
          <p v-if="!state.reviews.length" class="empty">Aucun avis reçu pour le moment. Les avis laissés sur le site apparaissent ici avant publication.</p>
          <article v-for="r in state.reviews" :key="r.id" class="item">
            <div class="item-head">
              <strong>{{ r.name }} · <span class="stars">{{ stars(r.rating) }}</span></strong>
              <span class="status" :class="r.approved ? 'ok' : 'wait'">{{ r.approved ? 'Publié' : 'En attente' }}</span>
            </div>
            <div class="item-meta">{{ fmtDate(r.date) }}</div>
            <p>{{ r.text }}</p>
            <div class="row-actions">
              <button v-if="r.approved" class="icon-btn" @click="approve(r, false)">Masquer</button>
              <button v-else class="icon-btn" @click="approve(r, true)">✓ Publier</button>
              <button class="icon-btn danger" @click="deleteReview(r)">Supprimer</button>
            </div>
          </article>
        </template>

        <!-- Messages du chat -->
        <template v-else-if="tab.type === 'messages'">
          <p v-if="!state.messages.length" class="empty">Aucun message. Les demandes envoyées depuis le chatbot apparaissent ici.</p>
          <article v-for="m in state.messages" :key="m.id" class="item">
            <div class="item-head">
              <strong>{{ m.name }}</strong>
              <span class="status" :class="m.emailed ? 'ok' : 'ko'">{{ m.emailed ? 'E-mail envoyé' : 'E-mail non envoyé' }}</span>
              <span v-if="m.phone" class="status" :class="m.texted ? 'ok' : 'ko'">{{ m.texted ? 'SMS envoyé' : 'SMS non envoyé' }}</span>
            </div>
            <div class="item-meta">
              <span>{{ fmtDate(m.date) }}</span><span>{{ routeLabel(m.direction) }}</span>
              <a v-if="m.email" :href="replyLink(m)">{{ m.email }}</a>
              <a v-if="m.phone" :href="`https://wa.me/${digits(m.phone)}`" target="_blank" rel="noopener">{{ m.phone }}</a>
            </div>
            <p>{{ m.message }}</p>
            <div class="row-actions">
              <a class="icon-btn" :href="replyLink(m)" :target="m.email ? undefined : '_blank'" :rel="m.email ? undefined : 'noopener'">Répondre</a>
              <button class="icon-btn danger" @click="deleteMessage(m)">Supprimer</button>
            </div>
          </article>
        </template>

        <!-- E-mails et SMS -->
        <template v-else-if="tab.type === 'notifications'">
          <section class="box">
            <h2>Envoi des e-mails du chatbot</h2>
            <dl class="kv">
              <dt>Service</dt>
              <dd><span class="status" :class="state.mail.provider === 'none' ? 'ko' : 'ok'">{{ MAIL_NAMES[state.mail.provider] }}</span></dd>
              <dt>Expéditeur</dt>
              <dd>{{ state.mail.from || '-' }}</dd>
              <dt>Messages reçus sur</dt>
              <dd>{{ state.mail.to || '-' }}</dd>
            </dl>
            <p class="help">
              Ces réglages se font dans les variables d'environnement (fichier <code>.env</code> en local, onglet « Environment » sur Render) :
              <code>BREVO_API_KEY</code>, <code>MAIL_FROM</code>, <code>MAIL_TO</code>.
            </p>
            <div>
              <button class="btn btn-primary btn-sm" :disabled="state.mail.provider === 'none' || testing" @click="testEmail">Envoyer un e-mail de test</button>
            </div>
          </section>
          <section class="box">
            <h2>Envoi des SMS du chatbot</h2>
            <dl class="kv">
              <dt>Service</dt>
              <dd><span class="status" :class="state.sms?.enabled ? 'ok' : 'ko'">{{ state.sms?.enabled ? 'Brevo (SMS)' : 'Non configuré' }}</span></dd>
            </dl>
            <p class="help">
              À chaque message du chat, les collaborateurs du pays de départ (onglet « Général ») reçoivent un SMS. Le client reçoit aussi un SMS avec
              leur nom et leur numéro s'il a laissé son téléphone. Réglages : <code>BREVO_API_KEY</code>, <code>SMS_SENDER</code>, <code>SMS_DAILY_LIMIT</code>.
            </p>
          </section>
          <section class="box">
            <h2>Réponses du chat avec Gemini</h2>
            <dl class="kv">
              <dt>Service</dt>
              <dd><span class="status" :class="state.gemini?.enabled ? 'ok' : 'ko'">{{ state.gemini?.enabled ? 'Gemini actif' : 'Non configuré' }}</span></dd>
              <dt>Modèle</dt>
              <dd>{{ state.gemini?.model || '-' }}</dd>
            </dl>
            <p class="help">
              Avec une clé Gemini, le chat répond aux questions libres des clients à partir des informations du site (tarifs, départs, collaborateurs,
              retrait, règlement, questions fréquentes). Gardez ces informations à jour : c'est sur elles qu'il s'appuie. Réglages :
              <code>GEMINI_API_KEY</code>, <code>GEMINI_MODEL</code>, <code>GEMINI_DAILY_LIMIT</code>.
            </p>
          </section>
        </template>
      </div>
    </main>
  </div>

  <div v-show="toast.visible" class="toast" :class="{ error: toast.error }" role="status">{{ toast.text }}</div>
</template>
