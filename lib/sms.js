// Envoi des SMS du chatbot, avec l'API SMS de Brevo (même clé que les e-mails).
// Les SMS partent seulement si BREVO_API_KEY et SMS_SENDER sont renseignés.
// Sinon, le texte des SMS est affiché dans la console.
//
// Protections contre les abus (chaque SMS est payant) :
// - les SMS aux clients ne partent que vers la France (+33) et le Togo (+228) ;
// - SMS_DAILY_LIMIT fixe un plafond de SMS par jour (50 par défaut).

const ALLOWED_PREFIXES = ['33', '228'];
const DAILY_LIMIT = Number(process.env.SMS_DAILY_LIMIT || 50);

let day = '';
let sentToday = 0;

function enabled() {
  return Boolean(process.env.BREVO_API_KEY && process.env.SMS_SENDER);
}

// Met un numéro au format international sans "+" (ex : 33629521529).
// Un numéro local est complété avec l'indicatif du pays de départ.
function normalize(phone, direction) {
  let n = String(phone || '').replace(/[^\d+]/g, '');
  if (n.startsWith('+')) n = n.slice(1);
  else if (n.startsWith('00')) n = n.slice(2);
  else if (/^0[67]\d{8}$/.test(n)) n = '33' + n.slice(1);
  else if (/^[79]\d{7}$/.test(n)) n = '228' + n;
  else if (direction === 'tg-fr' && /^\d{8}$/.test(n)) n = '228' + n;
  if (!/^\d{8,15}$/.test(n)) return null;
  return n;
}

function allowed(number) {
  return ALLOWED_PREFIXES.some((p) => number.startsWith(p));
}

// Sans accents : le SMS reste en alphabet standard (160 caractères par SMS).
function plain(text) {
  return String(text).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’‘]/g, "'").replace(/[→⇄]/g, '>');
}

function underLimit() {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== day) {
    day = today;
    sentToday = 0;
  }
  return sentToday < DAILY_LIMIT;
}

// Renvoie true si le SMS est parti.
async function send(to, text, { direction } = {}) {
  const number = normalize(to, direction);
  if (!number || !allowed(number)) {
    console.warn(`[sms] numéro refusé : ${to}`);
    return false;
  }
  const content = plain(text);
  if (!enabled()) {
    console.log(`[sms non configuré] À : +${number}\n${content}`);
    return false;
  }
  if (!underLimit()) {
    console.warn(`[sms] plafond de ${DAILY_LIMIT} SMS par jour atteint, SMS non envoyé à +${number}`);
    return false;
  }
  sentToday++;
  const res = await fetch('https://api.brevo.com/v3/transactionalSMS/send', {
    method: 'POST',
    headers: {
      'api-key': process.env.BREVO_API_KEY,
      'content-type': 'application/json',
      accept: 'application/json',
    },
    body: JSON.stringify({ sender: process.env.SMS_SENDER, recipient: number, content, type: 'transactional', tag: 'chatbot' }),
  });
  if (!res.ok) throw new Error(`Brevo SMS ${res.status} : ${await res.text()}`);
  return true;
}

module.exports = { send, enabled, normalize };
