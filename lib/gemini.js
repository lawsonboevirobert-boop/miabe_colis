// Réponses du chat aux questions libres, avec l'API Gemini de Google.
// Actif seulement si GEMINI_API_KEY est renseigné ; sinon le chat garde ses réponses toutes prêtes.
// La clé reste sur le serveur : le navigateur ne la voit jamais.
//
// Réglages :
// - GEMINI_MODEL : modèle utilisé (par défaut gemini-flash-lite-latest, rapide et économique) ;
//   si ce modèle est surchargé, le serveur essaie gemini-flash-latest ;
// - GEMINI_DAILY_LIMIT : plafond de questions par jour (300 par défaut), pour maîtriser le coût.

const DAILY_LIMIT = Number(process.env.GEMINI_DAILY_LIMIT || 300);

let day = '';
let usedToday = 0;

const model = () => process.env.GEMINI_MODEL || 'gemini-flash-lite-latest';
const FALLBACK = 'gemini-flash-latest';

function enabled() {
  return Boolean(process.env.GEMINI_API_KEY);
}

function underLimit() {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== day) {
    day = today;
    usedToday = 0;
  }
  return usedToday < DAILY_LIMIT;
}

const ROUTES = { 'fr-tg': 'France → Togo', 'tg-fr': 'Togo → France' };

const team = (c) =>
  [
    { name: c.name, phone: c.phone },
    { name: c.name2, phone: c.phone2 },
  ]
    .filter((p) => p.phone)
    .map((p) => `${p.name || 'Contact'} : ${p.phone}`)
    .join(' ; ');

// Consignes et informations du site données au modèle à chaque question.
function instructions(d, direction) {
  const from = direction === 'tg-fr' ? d.contacts.togo : d.contacts.france;
  const lines = [
    `Tu réponds aux clients sur le site de ${d.brand.name}, une entreprise d'envoi de colis entre la France (Paris) et le Togo (Lomé).`,
    `Le client envoie son colis : ${ROUTES[direction]}. Son interlocuteur est : ${team(from)}.`,
    '',
    'Règles :',
    "- Réponds en français, sauf si le client écrit dans une autre langue : réponds alors dans sa langue.",
    '- Sois bref et chaleureux : 4 phrases au maximum, en texte simple, sans markdown, sans astérisques ni titres.',
    "- Le chat a déjà salué le client : ne commence pas par « Bonjour » ni « Bienvenue », réponds directement.",
    "- Appuie-toi uniquement sur les informations ci-dessous. N'invente jamais de prix, de date, de délai, d'adresse ni de numéro.",
    "- Si l'information n'y est pas, dis-le simplement et invite le client à écrire à son interlocuteur (nom et numéro ci-dessus), par SMS ou WhatsApp, ou à laisser un message dans le chat.",
    '- Pour réserver, faire un devis ou suivre un colis, oriente vers son interlocuteur.',
    "- Ne réponds pas aux sujets sans rapport avec l'envoi de colis ; ramène poliment la conversation vers Miabé Colis.",
    '',
    'Informations du site :',
    `Équipe France : ${team(d.contacts.france)}. Adresse : ${d.contacts.france.address || 'non précisée'}.${d.contacts.france.hours ? ` Horaires : ${d.contacts.france.hours}.` : ''}`,
    `Équipe Togo : ${team(d.contacts.togo)}. Agence : ${d.contacts.togo.address || 'non précisée'}.${d.contacts.togo.hours ? ` Horaires : ${d.contacts.togo.hours}.` : ''}`,
    'Points de dépôt et de retrait (chaque lieu sert aux deux) :',
    `- En France : ${d.pickupFrance.address}. On y dépose les colis à envoyer au Togo et on y récupère ceux qui arrivent du Togo.${d.pickupFrance.hours ? ` Horaires : ${d.pickupFrance.hours}.` : ''}`,
    `- À Lomé : ${d.pickup.address}. On y dépose les colis à envoyer en France et on y récupère ceux qui arrivent de France.${d.pickup.hours ? ` Horaires : ${d.pickup.hours}.` : ''}`,
    'Pour un retrait, il faut une pièce d\'identité et le numéro de colis.',
    `Tarifs : ${d.tarifs.length ? d.tarifs.map((t) => `${t.label} : ${t.price} ${t.unit}${t.note ? ` (${t.note})` : ''}`).join(' ; ') : 'sur demande'}.`,
    `Prochains départs : ${
      d.departures.length
        ? d.departures
            .map((x) => `${x.date || 'date à confirmer'}, ${ROUTES[x.direction] || ''}, ${x.mode || 'Avion'}${x.deadline ? `, dépôt avant le ${x.deadline}` : ''}${x.note ? `, ${x.note}` : ''}`)
            .join(' ; ')
        : 'pas encore annoncés'
    }.`,
    `Étapes : ${d.steps.map((s) => `${s.title} : ${s.text}`).join(' ')}`,
    `Règlement : ${d.rules.map((r) => `${r.title} : ${r.text}`).join(' ')}`,
    `Questions fréquentes : ${d.faq.map((f) => `${f.question} ${f.answer}`).join(' ')}`,
    `Date du jour : ${new Date().toISOString().slice(0, 10)}.`,
  ];
  return lines.join('\n');
}

// history : derniers échanges [{ from: 'user' | 'bot', text }].
async function ask({ data, direction, history, question }) {
  if (!enabled()) throw new Error('Gemini non configuré');
  if (!underLimit()) throw new Error(`plafond de ${DAILY_LIMIT} questions par jour atteint`);
  usedToday++;

  const contents = [
    ...history.map((h) => ({ role: h.from === 'user' ? 'user' : 'model', parts: [{ text: h.text }] })),
    { role: 'user', parts: [{ text: question }] },
  ];
  const body = JSON.stringify({
    system_instruction: { parts: [{ text: instructions(data, direction) }] },
    contents,
    generationConfig: { temperature: 0.3, maxOutputTokens: 1024 },
  });

  // Modèle choisi, puis modèle de secours s'il est saturé (erreurs 429 et 5xx, ou trop lent).
  const models = [...new Set([model(), FALLBACK])];
  let json = null;
  let lastError = null;
  for (const m of models) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`, {
        method: 'POST',
        headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY, 'content-type': 'application/json' },
        body,
        signal: AbortSignal.timeout(15000),
      });
      if (res.ok) {
        json = await res.json();
        break;
      }
      lastError = new Error(`Gemini ${m} ${res.status} : ${(await res.text()).slice(0, 300)}`);
      if (res.status !== 429 && res.status < 500) break; // clé ou requête invalide : inutile de réessayer
    } catch (err) {
      lastError = new Error(`Gemini ${m} : ${err.message}`);
    }
  }
  if (!json) throw lastError;
  const text = (json.candidates?.[0]?.content?.parts || [])
    .filter((p) => !p.thought)
    .map((p) => p.text || '')
    .join('')
    .replace(/\*\*?/g, '')
    .trim();
  if (!text) throw new Error('Gemini : réponse vide');
  return text;
}

module.exports = { enabled, ask, model };
