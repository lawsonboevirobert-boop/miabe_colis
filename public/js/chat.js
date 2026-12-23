// Chatbot : répond aux questions fréquentes à partir des données du site
// et transmet les demandes par e-mail (équipe + accusé de réception au client).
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

  function whatsappChip() {
    const d = M().data;
    const team = M().direction === 'tg-fr' ? 'Togo' : 'France';
    return {
      label: `💬 WhatsApp équipe ${team}`,
      wa: true,
      href: M().waLink(`Bonjour ${d.brand.name}, je souhaite envoyer un colis ${M().routeLabel(M().direction)}.`),
    };
  }

  function menu() {
    chips([
      { label: 'Tarifs', run: tarifs },
      { label: 'Prochains départs', run: departures },
      { label: 'Retrait à Lomé', run: pickup },
      { label: 'Règlement', run: rules },
      { label: '✉️ Laisser un message', run: () => messageForm() },
      whatsappChip(),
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
    const c = M().contact();
    say(`Parfait, envoi ${M().routeLabel(dir)}. Votre contact : l'équipe ${c.label} au ${c.phone}.\nQue puis-je faire pour vous ?`);
    menu();
  }

  function tarifs() {
    const t = M().data.tarifs;
    say(t.length ? 'Nos tarifs :\n' + t.map((x) => `• ${x.label} : ${x.price} ${x.unit}`).join('\n') : 'Nos tarifs sont donnés sur demande.');
    say('Pour un devis précis, laissez-nous un message ou écrivez-nous sur WhatsApp.');
    chips([{ label: '✉️ Demander un devis', run: () => messageForm('Bonjour, je souhaite un devis pour ') }, whatsappChip(), { label: 'Autre question', run: menu }]);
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
    chips([{ label: 'Voir tous les départs', href: '#departs' }, whatsappChip(), { label: 'Autre question', run: menu }]);
  }

  function pickup() {
    const p = M().data.pickup;
    say(`${p.title} :\n${p.address}\n${p.hours}\n${p.details || ''}`.trim());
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
    if (/(whatsapp|telephone|appeler|numero|contact)/.test(q)) {
      const c = M().contact();
      say(`Vous pouvez joindre l'équipe ${c.label} au ${c.phone}${c.phone2 ? ` ou au ${c.phone2}` : ''} (${c.hours}).`);
      return chips([whatsappChip(), { label: '✉️ Laisser un message', run: () => messageForm() }]);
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
    say('Je n\'ai pas la réponse à cette question, mais notre équipe peut vous répondre. Laissez-nous un message, vous recevrez une réponse par e-mail.');
    chips([{ label: '✉️ Laisser un message', run: () => messageForm() }, whatsappChip()]);
  }

  function messageForm(prefill) {
    say('Laissez vos coordonnées, notre équipe vous répond par e-mail.');
    const form = document.createElement('form');
    form.className = 'chat-form';
    form.innerHTML = `
      <input name="name" placeholder="Votre nom" required maxlength="100" autocomplete="name" />
      <input name="email" type="email" placeholder="Votre e-mail" required maxlength="200" autocomplete="email" />
      <input name="phone" placeholder="Téléphone / WhatsApp (facultatif)" maxlength="40" autocomplete="tel" />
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
      try {
        const res = await fetch('/api/contact', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error);
        form.remove();
        say(
          json.emailed
            ? `Merci ${data.name} ! Votre message est transmis à l'équipe. Un e-mail de confirmation vient de vous être envoyé à ${data.email}.`
            : `Merci ${data.name} ! Votre message est bien transmis à l'équipe, qui vous répondra à ${data.email}.`
        );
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
      say(`Bonjour 👋 Je suis l'assistant ${M().data.brand.name}. Je peux vous renseigner sur nos tarifs, départs et le retrait à Lomé, ou transmettre votre message à l'équipe.`);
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
