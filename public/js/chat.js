// Chatbot : répond aux questions fréquentes à partir des données du site,
// oriente le client vers le collaborateur de son pays de départ
// et transmet les demandes (e-mail + SMS aux collaborateurs, confirmation au client).
(function () {
  const $ = (s, el = document) => el.querySelector(s);
  const toggle = $('#chatToggle');
  const panel = $('#chat');
  const body = $('#chatBody');
  const input = $('#chatInput');
  let started = false;
  let lastQuestion = '';

  const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const M = () => window.Miabe;

  function scroll() {
    body.scrollTop = body.scrollHeight;
  }

  function say(text, who = 'bot') {
    const b = document.createElement('div');
    b.className = `bubble ${who}`;
    b.textContent = text;
    body.appendChild(b);
    scroll();
    return b;
  }

  function chips(list) {
    const wrap = document.createElement('div');
    wrap.className = 'chips';
    list.forEach((c) => {
      const el = document.createElement(c.href ? 'a' : 'button');
      el.className = `chip${c.wa ? ' wa' : ''}`;
      el.textContent = c.label;
      if (c.href) {
        el.href = c.href;
        if (/^https?:/.test(c.href)) {
          el.target = '_blank';
          el.rel = 'noopener';
        }
        el.addEventListener('click', () => {
          if (c.href.startsWith('#')) close();
        });
      } else {
        el.type = 'button';
        el.addEventListener('click', () => {
          say(c.label, 'user');
          c.run();
        });
      }
      wrap.appendChild(el);
    });
    body.appendChild(wrap);
    scroll();
  }

  const digits = (phone) => String(phone || '').replace(/[^\d]/g, '');

  // Collaborateurs du pays de départ choisi : [{ name, phone }].
  function people() {
    const c = M().contact();
    return [
      { name: c.name, phone: c.phone },
      { name: c.name2, phone: c.phone2 },
    ].filter((x) => x.phone);
  }

  const who = (list) => list.map((x) => `${x.name ? x.name + ' au ' : ''}${x.phone}`).join(' ou à ');

  // Un bouton WhatsApp par collaborateur.
  function whatsappChips() {
    const d = M().data;
    const text = `Bonjour, je souhaite envoyer un colis ${M().routeLabel(M().direction)} avec ${d.brand.name}.`;
    return people().map((p) => ({
      label: `💬 WhatsApp ${p.name || p.phone}`,
      wa: true,
      href: `https://wa.me/${digits(p.phone)}?text=${encodeURIComponent(text)}`,
    }));
  }

  function guide() {
    say(`Pour un envoi ${M().routeLabel(M().direction)}, écrivez directement à ${who(people())}, par SMS ou WhatsApp.`);
  }

  function menu() {
    chips([
      { label: 'Tarifs', run: tarifs },
      { label: 'Prochains départs', run: departures },
      { label: 'Retrait à Lomé', run: pickup },
      { label: 'Règlement', run: rules },
      { label: '✉️ Laisser un message', run: () => messageForm() },
      ...whatsappChips(),
    ]);
  }

  function askDirection() {
    say('D\'où envoyez-vous votre colis ?');
    chips([
      { label: '🇫🇷 Depuis la France', run: () => chooseDirection('fr-tg') },
      { label: '🇹🇬 Depuis le Togo', run: () => chooseDirection('tg-fr') },
    ]);
  }

  function chooseDirection(dir) {
    M().setDirection(dir);
    guide();
    say('Je peux aussi vous renseigner ou transmettre votre demande : vous recevrez une confirmation par SMS ou par e-mail.');
    menu();
  }

  function tarifs() {
    const t = M().data.tarifs;
    say(t.length ? 'Nos tarifs :\n' + t.map((x) => `• ${x.label} : ${x.price} ${x.unit}`).join('\n') : 'Nos tarifs sont donnés sur demande.');
    say('Pour un devis précis, laissez-nous un message ou écrivez-nous sur WhatsApp.');
    chips([{ label: '✉️ Demander un devis', run: () => messageForm('Bonjour, je souhaite un devis pour ') }, ...whatsappChips(), { label: 'Autre question', run: menu }]);
  }

  function departures() {
    const list = M().data.departures.filter((x) => x.direction === M().direction).slice(0, 4);
    const fmt = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
    say(
      list.length
        ? `Prochains départs ${M().routeLabel(M().direction)} :\n` +
            list.map((x) => `• ${x.date ? fmt.format(new Date(x.date + 'T12:00:00')) : 'date à confirmer'} (${x.mode || 'Avion'})${x.deadline ? ` - dépôt avant le ${fmt.format(new Date(x.deadline + 'T12:00:00'))}` : ''}`).join('\n')
        : 'Les prochaines dates ne sont pas encore publiées. Contactez-nous pour réserver votre place.'
    );
    chips([{ label: 'Voir tous les départs', href: '#departs' }, ...whatsappChips(), { label: 'Autre question', run: menu }]);
  }

  function pickup() {
    const p = M().data.pickup;
    say(`${p.title} :\n` + [p.address, p.hours, p.details].filter(Boolean).join('\n'));
    chips([
      { label: '📍 Itinéraire', href: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(p.mapQuery || p.address)}` },
      { label: 'Voir la carte', href: '#retrait' },
      { label: 'Autre question', run: menu },
    ]);
  }

  function rules() {
    say('Les points principaux de notre règlement :\n' + M().data.rules.map((r) => `• ${r.title}`).join('\n'));
    chips([{ label: 'Lire le règlement', href: '#reglement' }, { label: 'Autre question', run: menu }]);
  }

  function answer(text) {
    const q = norm(text);
    const d = M().data;
    if (/(tarif|prix|combien|cout|devis|kilo|\bkg\b)/.test(q)) return tarifs();
    if (/(depart|date|prochain|quand)/.test(q)) return departures();
    if (/(retrait|recuperer|lome|adresse|agence|ou etes)/.test(q)) return pickup();
    if (/(whatsapp|telephone|appeler|numero|contact|sms|serge|spero|steeve)/.test(q)) {
      guide();
      return chips([...whatsappChips(), { label: '✉️ Laisser un message', run: () => messageForm() }]);
    }

    let best = null;
    let bestScore = 0;
    d.faq.forEach((f) => {
      const score = String(f.keywords || '')
        .split(',')
        .map((k) => norm(k).trim())
        .filter((k) => k && q.includes(k)).length;
      if (score > bestScore) {
        best = f;
        bestScore = score;
      }
    });
    if (best) {
      say(best.answer);
      return chips([{ label: 'Autre question', run: menu }, { label: '✉️ Écrire à l\'équipe', run: () => messageForm() }]);
    }
    say('Je n\'ai pas la réponse à cette question. Laissez-nous un message : votre collaborateur le reçoit par SMS et vous recontacte.');
    chips([{ label: '✉️ Laisser un message', run: () => messageForm() }, ...whatsappChips()]);
  }

  function messageForm(prefill) {
    say('Laissez votre nom, votre téléphone ou votre e-mail, et votre message.');
    const form = document.createElement('form');
    form.className = 'chat-form';
    form.innerHTML = `
      <input name="name" placeholder="Votre nom" required maxlength="100" autocomplete="name" />
      <input name="phone" type="tel" placeholder="Téléphone (ex : +33 6… ou +228 9…)" maxlength="40" autocomplete="tel" />
      <input name="email" type="email" placeholder="E-mail (facultatif si téléphone)" maxlength="200" autocomplete="email" />
      <textarea name="message" rows="3" placeholder="Votre message" required maxlength="3000"></textarea>
      <input type="text" name="website" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true" />
      <button class="btn btn-primary" type="submit">Envoyer</button>`;
    form.querySelector('[name="message"]').value = prefill || lastQuestion || '';
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = form.querySelector('button');
      btn.disabled = true;
      btn.textContent = 'Envoi…';
      const data = Object.fromEntries(new FormData(form));
      data.direction = M().direction;
      if (!data.phone.trim() && !data.email.trim()) {
        say('Indiquez au moins un numéro de téléphone ou un e-mail.');
        btn.disabled = false;
        btn.textContent = 'Envoyer';
        return;
      }
      try {
        const res = await fetch('/api/contact', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error);
        form.remove();
        const sent = [json.texted && 'un SMS', json.emailed && 'un e-mail'].filter(Boolean).join(' et ');
        say(`Merci ${data.name} ! Votre message est transmis à ${who(json.team || people())}.${sent ? ` Vous allez recevoir ${sent} de confirmation.` : ''}`);
        lastQuestion = '';
        chips([{ label: 'Autre question', run: menu }]);
      } catch (err) {
        btn.disabled = false;
        btn.textContent = 'Envoyer';
        say(err.message || 'L\'envoi a échoué. Réessayez ou contactez-nous sur WhatsApp.');
      }
    });
    body.appendChild(form);
    scroll();
    form.querySelector('[name="name"]').focus();
  }

  async function open() {
    panel.hidden = false;
    toggle.hidden = true;
    toggle.setAttribute('aria-expanded', 'true');
    if (!started) {
      started = true;
      await M().ready;
      if (!M().data) return say('Le chat est momentanément indisponible.');
      say(`Bonjour 👋 Je suis l'assistant ${M().data.brand.name}. Je vous indique la bonne personne à contacter selon le pays d'où part votre colis.`);
      askDirection();
    }
    input.querySelector('input').focus();
  }

  function close() {
    panel.hidden = true;
    toggle.hidden = false;
    toggle.setAttribute('aria-expanded', 'false');
  }

  toggle.addEventListener('click', open);
  $('#chatClose').addEventListener('click', close);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !panel.hidden) close();
  });

  input.addEventListener('submit', async (e) => {
    e.preventDefault();
    const field = input.querySelector('input');
    const text = field.value.trim();
    if (!text) return;
    field.value = '';
    say(text, 'user');
    lastQuestion = text;
    await M().ready;
    if (M().data) answer(text);
  });
})();
