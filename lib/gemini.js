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

// La clé peut s'appeler GEMINI_API_KEY ou GOOGLE_API_KEY ; les espaces collés par erreur sont ignorés.
const apiKey = () => (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();

function enabled() {
  return Boolean(apiKey());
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
// Le ton, le vouvoiement et les consignes en plus se règlent dans le dashboard (onglet « Assistant du chat »).
function instructions(d, direction) {
  const a = d.assistant || {};
  const from = direction === 'tg-fr' ? d.contacts.togo : d.contacts.france;
  const tu = a.address === 'tu';
  const lines = [
    `Tu tiens le chat du site de ${d.brand.name}, une entreprise d'envoi de colis par avion entre la France (Paris) et le Togo (Lomé). Tu écris au nom de l'équipe.`,
    a.style ? `Ton style : ${a.style}` : '',
    tu ? 'Tu tutoies le client.' : 'Tu vouvoies le client.',
    `Le client envoie son colis : ${ROUTES[direction]}. Ses interlocuteurs dans l'équipe : ${team(from)}.`,
    '',
    'Comment répondre :',
    "- Écris comme une vraie personne de l'équipe sur une messagerie : naturel, chaleureux, direct. Varie tes formulations, ne récite pas une fiche.",
    "- Réagis au message tel qu'il est. À « bonjour », rends le salut et demande ce que tu peux faire pour lui. À « merci », réponds que c'est avec plaisir. À « ça va ? », réponds gentiment puis reviens à son colis. Ne salue pas à chaque message.",
    '- Tiens compte de la conversation : ne redemande pas ce que le client a déjà dit, et ne répète pas une information que tu viens de donner.',
    "- Réponds d'abord à ce qui est demandé, en 1 à 3 phrases courtes. Texte simple : pas de listes, pas de markdown, pas d'astérisques. Un émoji de temps en temps si ça sonne naturel.",
    "- Si le client veut envoyer un colis ou demande un prix sans donner le poids, demande-lui s'il connaît à peu près le poids de son colis, pour lui faire une estimation.",
    "- S'il donne le poids, calcule poids × prix au kilo et précise que c'est une estimation : le prix exact est confirmé au dépôt. S'il ne le connaît pas, propose de se peser avec le colis sur un pèse-personne, puis sans, et de faire la différence.",
    "- S'il te manque une autre information (pays de départ, date souhaitée), pose une seule question à la fois.",
    "- Donne le nom et le numéro d'un collaborateur seulement quand c'est utile : réservation, devis précis, suivi d'un colis, ou information que tu n'as pas. Pas à chaque message.",
    "- Appuie-toi uniquement sur les informations ci-dessous. N'invente jamais de prix, de date, de délai, d'adresse ni de numéro. Si tu ne sais pas, dis-le simplement et propose de passer par l'équipe.",
    "- Si on te demande si tu es un humain ou un robot, réponds franchement que tu es l'assistant du site, et que l'équipe peut prendre le relais sur WhatsApp.",
    "- Réponds en français, sauf si le client écrit dans une autre langue : réponds alors dans sa langue.",
    "- Si le sujet n'a rien à voir avec les colis, réponds en une phrase aimable et ramène la conversation vers son envoi.",
    a.instructions ? `\nConsignes de l'équipe (à suivre en priorité) :\n${a.instructions}` : '',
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
  return lines.filter((l, i) => l !== '' || lines[i - 1] !== '').join('\n');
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
    generationConfig: { temperature: 0.7, maxOutputTokens: 1024 },
  });

  // Modèle choisi, puis modèle de secours s'il est saturé (erreurs 429 et 5xx, ou trop lent).
  const models = [...new Set([model(), FALLBACK])];
  let json = null;
  let lastError = null;
  for (const m of models) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`, {
        method: 'POST',
        headers: { 'x-goog-api-key': apiKey(), 'content-type': 'application/json' },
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
