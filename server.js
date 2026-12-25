const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const crypto = require('crypto');
const express = require('express');
const { rateLimit } = require('express-rate-limit');
const store = require('./lib/store');
const mailer = require('./lib/mailer');
const sms = require('./lib/sms');
const gemini = require('./lib/gemini');

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));
// Site compilé par Vite (npm run build) : pages Vue, images et vidéo.
const DIST = path.join(__dirname, 'dist');
if (!require('fs').existsSync(path.join(DIST, 'index.html'))) {
  console.warn('[site] dossier dist absent : lancez « npm run build » (ou « npm run dev » pour développer).');
}
app.use(express.static(DIST, { extensions: ['html'] }));

const PORT = process.env.PORT || 3000;
// Espaces et retours à la ligne ignorés : un copier-coller dans Render en ajoute parfois.
const ADMIN_PASSWORD = (process.env.ADMIN_PASSWORD || '').trim();
const SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_HOURS = 12;

// Sections que le dashboard peut modifier.
const EDITABLE = ['brand', 'contacts', 'social', 'pickup', 'pickupFrance', 'video', 'assistant', 'tarifs', 'departures', 'steps', 'rules', 'faq'];

/* ---------- Outils ---------- */

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const clean = (s, max = 2000) => String(s ?? '').trim().slice(0, max);
const isEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
const newId = () => crypto.randomUUID();

// Collaborateurs à contacter selon le pays de départ (nom + numéro).
function people(contact) {
  return [
    { name: contact.name, phone: contact.phone },
    { name: contact.name2, phone: contact.phone2 },
  ].filter((x) => x.phone);
}

const who = (list) => list.map((x) => `${x.name ? x.name + ' au ' : ''}${x.phone}`).join(' ou à ');

const DIRECTIONS = {
  'fr-tg': 'France → Togo',
  'tg-fr': 'Togo → France',
};

function sign(exp) {
  return crypto.createHmac('sha256', SECRET).update(String(exp)).digest('hex');
}

function makeToken() {
  const exp = Date.now() + SESSION_HOURS * 3600 * 1000;
  return `${exp}.${sign(exp)}`;
}

function validToken(token) {
  if (!token) return false;
  const [exp, mac] = token.split('.');
  if (!exp || !mac) return false;
  const expected = sign(exp);
  if (mac.length !== expected.length) return false;
  if (!crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(expected))) return false;
  return Number(exp) > Date.now();
}

function requireAdmin(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!validToken(token)) return res.status(401).json({ error: 'Session expirée, reconnectez-vous.' });
  next();
}

function publicData() {
  const d = store.get();
  const today = new Date().toISOString().slice(0, 10);
  const approved = d.reviews.filter((r) => r.approved);
  return {
    brand: d.brand,
    contacts: d.contacts,
    social: d.social,
    pickup: d.pickup,
    pickupFrance: d.pickupFrance,
    video: d.video,
    assistant: d.assistant,
    tarifs: d.tarifs,
    steps: d.steps,
    rules: d.rules,
    faq: d.faq,
    departures: d.departures.filter((x) => !x.date || x.date >= today).sort((a, b) => (a.date || '').localeCompare(b.date || '')),
    reviews: approved
      .sort((a, b) => b.date.localeCompare(a.date))
      .map(({ name, rating, text, date }) => ({ name, rating, text, date })),
    rating: approved.length
      ? { average: Math.round((approved.reduce((s, r) => s + r.rating, 0) / approved.length) * 10) / 10, count: approved.length }
      : { average: 0, count: 0 },
    smartChat: gemini.enabled(),
  };
}

const formLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Trop de demandes, réessayez dans quelques minutes.' } });
const chatLimiter = rateLimit({ windowMs: 10 * 60 * 1000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Trop de questions, réessayez dans quelques minutes.' } });
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Trop de tentatives, réessayez plus tard.' } });

/* ---------- API publique ---------- */

app.get('/healthz', (req, res) => res.json({ ok: true }));

app.get('/api/site', (req, res) => res.json(publicData()));

// Message envoyé depuis le chatbot : enregistré, puis transmis par e-mail et par SMS
// aux collaborateurs du pays de départ. Le client reçoit une confirmation
// (par e-mail et/ou SMS) avec le nom et le numéro de son interlocuteur.
app.post('/api/contact', formLimiter, async (req, res) => {
  const body = req.body || {};
  if (body.website) return res.json({ ok: true }); // champ piège anti-robots
  const msg = {
    id: newId(),
    name: clean(body.name, 100),
    email: clean(body.email, 200).toLowerCase(),
    phone: clean(body.phone, 40),
    direction: DIRECTIONS[body.direction] ? body.direction : 'fr-tg',
    message: clean(body.message, 3000),
    date: new Date().toISOString(),
    emailed: false,
    texted: false,
  };
  const hasEmail = isEmail(msg.email);
  const hasPhone = Boolean(sms.normalize(msg.phone, msg.direction));
  if (!msg.name || (!hasEmail && !hasPhone) || msg.message.length < 3 || (msg.email && !hasEmail)) {
    return res.status(400).json({ error: 'Merci d\'indiquer votre nom, votre message et un e-mail ou un numéro de téléphone valide.' });
  }

  const d = store.get();
  const contact = msg.direction === 'tg-fr' ? d.contacts.togo : d.contacts.france;
  const team = people(contact);
  const route = DIRECTIONS[msg.direction];

  // 1) E-mail à l'équipe, puis accusé de réception au client.
  let emailed = false;
  try {
    const teamEmail = mailer.teamEmail();
    if (teamEmail) {
      await mailer.send({
        to: teamEmail,
        replyTo: hasEmail ? msg.email : undefined,
        subject: `Nouveau message (${route}) - ${msg.name}`,
        text: `Nom : ${msg.name}\nE-mail : ${msg.email || '-'}\nTéléphone : ${msg.phone || '-'}\nTrajet : ${route}\n\n${msg.message}`,
        html: `<h2>Nouveau message depuis le site</h2>
          <p><b>Nom :</b> ${esc(msg.name)}<br><b>E-mail :</b> ${esc(msg.email || '-')}<br><b>Téléphone :</b> ${esc(msg.phone || '-')}<br><b>Trajet :</b> ${esc(route)}</p>
          <p style="white-space:pre-wrap">${esc(msg.message)}</p>`,
      });
    }
    if (hasEmail) {
      await mailer.send({
        to: msg.email,
        subject: `${d.brand.name} - nous avons bien reçu votre message`,
        text: `Bonjour ${msg.name},\n\nMerci pour votre message, nous vous répondons au plus vite.\n\nPour un envoi ${route}, vous pouvez aussi écrire à ${who(team)} (appel, SMS ou WhatsApp).\n\nVotre message :\n${msg.message}\n\nL'équipe ${d.brand.name}`,
        html: `<p>Bonjour ${esc(msg.name)},</p>
          <p>Merci pour votre message, nous vous répondons au plus vite.</p>
          <p>Pour un envoi <b>${esc(route)}</b>, vous pouvez aussi écrire à <b>${esc(who(team))}</b> (appel, SMS ou WhatsApp).</p>
          <p style="color:#555">Votre message :<br><span style="white-space:pre-wrap">${esc(msg.message)}</span></p>
          <p>L'équipe ${esc(d.brand.name)}</p>`,
      });
      emailed = mailer.provider() !== 'none';
    }
  } catch (err) {
    console.error('[contact] échec de l\'envoi de l\'e-mail :', err.message);
  }

  // 2) SMS aux collaborateurs du pays de départ.
  const summary = msg.message.length > 120 ? msg.message.slice(0, 117) + '...' : msg.message;
  for (const p of team) {
    try {
      await sms.send(p.phone, `${d.brand.name} - nouveau client (${route})\n${msg.name}${msg.phone ? ', tel ' + msg.phone : ''}${msg.email ? ', ' + msg.email : ''}\n${summary}`);
    } catch (err) {
      console.error(`[contact] échec du SMS à ${p.phone} :`, err.message);
    }
  }

  // 3) SMS de confirmation au client, qui le guide vers son collaborateur.
  let texted = false;
  if (hasPhone) {
    try {
      texted = await sms.send(
        msg.phone,
        `${d.brand.name} : merci ${msg.name}, votre demande est bien recue. Pour votre envoi ${route}, ecrivez a ${who(team)} (SMS ou WhatsApp).`,
        { direction: msg.direction }
      );
    } catch (err) {
      console.error('[contact] échec du SMS au client :', err.message);
    }
  }

  msg.emailed = emailed;
  msg.texted = texted;
  await store.update((data) => {
    data.messages.unshift(msg);
    data.messages = data.messages.slice(0, 500);
  });
  res.json({ ok: true, emailed, texted, team });
});

// Question libre posée dans le chat : réponse de Gemini, à partir des informations du site.
app.post('/api/chat', chatLimiter, async (req, res) => {
  if (!gemini.enabled()) return res.status(503).json({ error: 'Réponses automatiques non configurées.' });
  const body = req.body || {};
  const question = clean(body.question, 500);
  if (question.length < 2) return res.status(400).json({ error: 'Question vide.' });
  const direction = DIRECTIONS[body.direction] ? body.direction : 'fr-tg';
  const history = (Array.isArray(body.history) ? body.history : [])
    .slice(-6)
    .map((h) => ({ from: h?.from === 'user' ? 'user' : 'bot', text: clean(h?.text, 1000) }))
    .filter((h) => h.text);
  try {
    const answer = await gemini.ask({ data: publicData(), direction, history, question });
    res.json({ answer });
  } catch (err) {
    console.error('[chat] échec de la réponse Gemini :', err.message);
    res.status(502).json({ error: 'Réponse indisponible pour le moment.' });
  }
});

// Avis client : en attente de validation dans le dashboard.
app.post('/api/reviews', formLimiter, async (req, res) => {
  const body = req.body || {};
  if (body.website) return res.json({ ok: true });
  const review = {
    id: newId(),
    name: clean(body.name, 60),
    rating: Math.min(5, Math.max(1, Math.round(Number(body.rating) || 0))),
    text: clean(body.text, 1000),
    date: new Date().toISOString(),
    approved: false,
  };
  if (!review.name || review.text.length < 5 || !Number(body.rating)) {
    return res.status(400).json({ error: 'Merci d\'indiquer votre prénom, une note et un commentaire.' });
  }
  await store.update((data) => {
    data.reviews.unshift(review);
  });
  res.json({ ok: true });
});

/* ---------- API du dashboard ---------- */

app.post('/api/admin/login', loginLimiter, (req, res) => {
  if (!ADMIN_PASSWORD) return res.status(503).json({ error: 'ADMIN_PASSWORD n\'est pas configuré sur le serveur.' });
  const given = Buffer.from(String(req.body?.password || '').trim());
  const expected = Buffer.from(ADMIN_PASSWORD);
  const ok = given.length === expected.length && crypto.timingSafeEqual(given, expected);
  if (!ok) return res.status(401).json({ error: 'Mot de passe incorrect.' });
  res.json({ token: makeToken() });
});

app.get('/api/admin/data', requireAdmin, (req, res) => {
  res.json({ ...store.get(), mail: { provider: mailer.provider(), from: mailer.fromEmail(), to: mailer.teamEmail() }, sms: { enabled: sms.enabled() }, gemini: { enabled: gemini.enabled(), model: gemini.model() } });
});

app.put('/api/admin/data', requireAdmin, async (req, res) => {
  const body = req.body || {};
  await store.update((data) => {
    for (const key of EDITABLE) {
      if (body[key] !== undefined) data[key] = body[key];
    }
  });
  res.json({ ok: true });
});

app.patch('/api/admin/reviews/:id', requireAdmin, async (req, res) => {
  const found = await store.update((data) => {
    const r = data.reviews.find((x) => x.id === req.params.id);
    if (r) r.approved = !!req.body?.approved;
    return !!r;
  });
  res.status(found ? 200 : 404).json({ ok: found });
});

app.delete('/api/admin/reviews/:id', requireAdmin, async (req, res) => {
  await store.update((data) => {
    data.reviews = data.reviews.filter((x) => x.id !== req.params.id);
  });
  res.json({ ok: true });
});

app.delete('/api/admin/messages/:id', requireAdmin, async (req, res) => {
  await store.update((data) => {
    data.messages = data.messages.filter((x) => x.id !== req.params.id);
  });
  res.json({ ok: true });
});

app.post('/api/admin/test-email', requireAdmin, async (req, res) => {
  const to = mailer.teamEmail();
  if (mailer.provider() === 'none' || !to) {
    return res.status(400).json({ error: 'Aucun service d\'e-mail configuré (voir le fichier .env).' });
  }
  try {
    await mailer.send({ to, subject: 'Test Miabé Colis', text: 'L\'envoi d\'e-mails fonctionne.', html: '<p>L\'envoi d\'e-mails fonctionne.</p>' });
    res.json({ ok: true, to });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.use('/api', (req, res) => res.status(404).json({ error: 'Introuvable' }));

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Erreur serveur' });
});

store
  .init()
  .then(() => {
    if (!ADMIN_PASSWORD) console.warn('[admin] ADMIN_PASSWORD absent : le dashboard est désactivé.');
    console.log(`[e-mail] service : ${mailer.provider()}`);
    console.log(`[chat] ${gemini.enabled() ? `Gemini actif (${gemini.model()})` : 'Gemini non configuré : réponses toutes prêtes uniquement'}`);
    console.log(`[sms] ${sms.enabled() ? 'actif (Brevo)' : 'non configuré : les SMS sont affichés dans la console'}`);
    app.listen(PORT, () => console.log(`Miabé Colis en ligne sur http://localhost:${PORT}`));
  })
  .catch((err) => {
    console.error('Impossible de démarrer :', err);
    process.exit(1);
  });
