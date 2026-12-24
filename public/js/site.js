// Site public : charge les données depuis /api/site et remplit la page.
(function () {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  const esc = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const get = (obj, path) => path.split('.').reduce((o, k) => (o ? o[k] : undefined), obj);
  const digits = (phone) => String(phone || '').replace(/[^\d]/g, '');
  const stars = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);
  const safeUrl = (u) => (/^https?:\/\//i.test(u || '') || /^\/[^/]/.test(u || '') ? u : '');

  const DIR_KEY = 'miabe-direction';
  const Miabe = (window.Miabe = { data: null, direction: localStorage.getItem(DIR_KEY) || 'fr-tg', listeners: [] });

  // Envoi depuis la France -> équipe France ; envoi depuis le Togo -> équipe Togo.
  Miabe.contact = () => (Miabe.direction === 'tg-fr' ? Miabe.data.contacts.togo : Miabe.data.contacts.france);
  Miabe.waLink = (text) => {
    const c = Miabe.contact();
    return `https://wa.me/${digits(c.phone)}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
  };
  Miabe.setDirection = (dir) => {
    Miabe.direction = dir === 'tg-fr' ? 'tg-fr' : 'fr-tg';
    localStorage.setItem(DIR_KEY, Miabe.direction);
    renderDirection();
    Miabe.listeners.forEach((fn) => fn(Miabe.direction));
  };
  Miabe.routeLabel = (dir) => (dir === 'tg-fr' ? 'Togo → France' : 'France → Togo');

  function renderDirection() {
    const d = Miabe.data;
    if (!d) return;
    const c = Miabe.contact();
    const fromTogo = Miabe.direction === 'tg-fr';
    $$('.seg-btn').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.direction === Miabe.direction)));
    $('.js-team-label').textContent = fromTogo ? 'au Togo' : 'en France';
    $('.js-phone-text').textContent = c.name ? `${c.name} : ${c.phone}` : c.phone;
    $('.js-hours-text').textContent = [c.phone2 && `ou ${c.name2 ? c.name2 + ' : ' : ''}${c.phone2}`, c.hours].filter(Boolean).join(' · ');
    const msg = `Bonjour ${d.brand.name}, je souhaite envoyer un colis ${Miabe.routeLabel(Miabe.direction)}.`;
    $$('.js-wa').forEach((a) => (a.href = Miabe.waLink(msg)));
    $$('.js-tel').forEach((a) => (a.href = `tel:+${digits(c.phone)}`));
    $('.js-from-city').textContent = fromTogo ? 'Lomé' : 'Paris';
    $('.js-to-city').textContent = fromTogo ? 'Paris' : 'Lomé';
    $('.route-card').classList.toggle('reverse', fromTogo);
    const flags = $$('.route-flag');
    flags[0].textContent = fromTogo ? '🇹🇬' : '🇫🇷';
    flags[1].textContent = fromTogo ? '🇫🇷' : '🇹🇬';
  }

  function videoEmbed(url) {
    url = safeUrl(url);
    if (!url) return null;
    let m;
    if ((m = url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})/))) {
      return { html: `<iframe src="https://www.youtube-nocookie.com/embed/${m[1]}" title="Vidéo de l'agence" allow="accelerometer; encrypted-media; picture-in-picture" allowfullscreen loading="lazy"></iframe>`, vertical: url.includes('/shorts/') };
    }
    if ((m = url.match(/tiktok\.com\/.*\/video\/(\d+)/))) {
      return { html: `<iframe src="https://www.tiktok.com/embed/v2/${m[1]}" title="Vidéo TikTok de l'agence" allowfullscreen loading="lazy"></iframe>`, vertical: true };
    }
    if ((m = url.match(/instagram\.com\/(?:reel|p)\/([\w-]+)/))) {
      return { html: `<iframe src="https://www.instagram.com/reel/${m[1]}/embed" title="Vidéo Instagram de l'agence" allowfullscreen loading="lazy"></iframe>`, vertical: true };
    }
    if (/\.(mp4|webm|mov)(\?|$)/i.test(url)) {
      return { html: `<video src="${esc(url)}" controls playsinline preload="metadata"></video>`, vertical: false };
    }
    return null;
  }

  function render(d) {
    $$('[data-bind]').forEach((el) => {
      const v = get(d, el.dataset.bind);
      if (v !== undefined) el.textContent = v;
    });
    document.title = `${d.brand.name} - Envoi de colis France ⇄ Togo`;
    $('#year').textContent = new Date().getFullYear();

    // Réseaux sociaux et e-mail
    [['instagram', '.js-instagram'], ['tiktok', '.js-tiktok']].forEach(([k, sel]) => {
      const url = safeUrl(d.social[k]);
      $$(sel).forEach((a) => {
        a.hidden = !url;
        if (url) a.href = url;
      });
    });
    $$('.js-email').forEach((a) => {
      a.textContent = d.brand.email;
      a.href = `mailto:${d.brand.email}`;
      a.hidden = !d.brand.email;
    });

    // Étapes
    $('#steps').innerHTML = d.steps.map((s) => `<li><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p></li>`).join('');

    // Tarifs
    $('#tarifsList').innerHTML = d.tarifs.length
      ? d.tarifs
          .map(
            (t) => `<article class="card">
              <span class="price-label">${esc(t.label)}</span>
              <span class="price">${esc(t.price)} <small>${esc(t.unit)}</small></span>
              ${t.note ? `<p class="price-note">${esc(t.note)}</p>` : ''}
            </article>`
          )
          .join('')
      : '<p class="empty">Tarifs sur demande.</p>';

    // Départs
    const fmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' });
    const fmtLong = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
    $('#departuresList').innerHTML = d.departures.length
      ? d.departures
          .map((x) => {
            const date = x.date ? new Date(x.date + 'T12:00:00') : null;
            const [day, month] = date ? fmt.format(date).split(' ') : ['?', ''];
            const deadline = x.deadline ? `Dépôt avant le ${fmtLong.format(new Date(x.deadline + 'T12:00:00'))}` : '';
            return `<article class="departure">
              <div class="departure-date"><strong>${esc(day)}</strong><span>${esc(month)}</span></div>
              <div>
                <h3>${esc(Miabe.routeLabel(x.direction))} · ${esc(x.mode || '')}</h3>
                <p>${esc([deadline, x.note].filter(Boolean).join(' · '))}</p>
              </div>
              <span class="tag">${esc(x.mode === 'Bateau' ? '🚢 Bateau' : '✈️ ' + (x.mode || 'Avion'))}</span>
            </article>`;
          })
          .join('')
      : '<p class="empty">Les prochaines dates seront bientôt annoncées. Contactez-nous pour réserver votre place.</p>';

    // Vidéo
    const v = videoEmbed(d.video.url);
    const frame = $('#videoFrame');
    frame.classList.toggle('vertical', !!(v && v.vertical));
    frame.innerHTML = v ? v.html : '<div class="video-placeholder">La vidéo de l\'agence arrive bientôt.<br>Suivez-nous sur nos réseaux en attendant !</div>';
    // Vidéo filmée au téléphone (verticale) : le cadre s'adapte.
    const vid = frame.querySelector('video');
    if (vid) vid.addEventListener('loadedmetadata', () => frame.classList.toggle('vertical', vid.videoHeight > vid.videoWidth));

    $('.js-pickup-hours').hidden = !d.pickup.hours;

    // Carte du point de retrait
    const q = encodeURIComponent(d.pickup.mapQuery || d.pickup.address || 'Lomé, Togo');
    $('#mapFrame').src = `https://maps.google.com/maps?q=${q}&z=16&output=embed`;
    $('#directionsBtn').href = `https://www.google.com/maps/dir/?api=1&destination=${q}`;

    // Avis
    const r = d.rating;
    $('.js-rating-summary').textContent = r.count
      ? `${r.average.toFixed(1).replace('.', ',')}/5 sur ${r.count} avis`
      : 'Vous avez déjà envoyé un colis avec nous ? Partagez votre expérience.';
    $('.js-rating-badge').hidden = !r.count;
    $('.js-rating-avg').textContent = r.count ? `${r.average.toFixed(1).replace('.', ',')}/5` : '';
    $('#reviewsList').innerHTML = d.reviews.length
      ? d.reviews
          .map(
            (x) => `<article class="review">
              <div class="stars" aria-label="${x.rating} sur 5">${stars(x.rating)}</div>
              <p>${esc(x.text)}</p>
              <footer>${esc(x.name)} · ${new Date(x.date).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}</footer>
            </article>`
          )
          .join('')
      : '<p class="empty">Aucun avis pour le moment. Soyez le premier !</p>';

    // Règlement
    $('#rulesList').innerHTML = d.rules
      .map((x, i) => `<details ${i === 0 ? 'open' : ''}><summary>${esc(x.title)}</summary><p>${esc(x.text)}</p></details>`)
      .join('');

    // Contacts
    const block = (c, dir) => `<article class="card contact-block">
        <span class="tag">${dir === 'fr-tg' ? '🇫🇷 Envoi depuis la France' : '🇹🇬 Envoi depuis le Togo'}</span>
        <h3>Équipe ${esc(c.label)}</h3>
        <p>${esc(c.address)}</p>
        ${c.hours ? `<p>${esc(c.hours)}</p>` : ''}
        ${[
          { name: c.name, phone: c.phone },
          { name: c.name2, phone: c.phone2 },
        ]
          .filter((p) => p.phone)
          .map(
            (p) => `<p class="phone">${p.name ? `${esc(p.name)} : ` : ''}${esc(p.phone)}</p>
        <div class="actions">
          <a class="btn btn-whatsapp btn-sm" target="_blank" rel="noopener" href="https://wa.me/${digits(p.phone)}?text=${encodeURIComponent(`Bonjour, je souhaite envoyer un colis ${Miabe.routeLabel(dir)} avec ${d.brand.name}.`)}">WhatsApp</a>
          <a class="btn btn-ghost btn-sm" href="tel:+${digits(p.phone)}">Appeler</a>
        </div>`
          )
          .join('')}
      </article>`;
    $('#contactCards').innerHTML = block(d.contacts.france, 'fr-tg') + block(d.contacts.togo, 'tg-fr');

    renderDirection();
  }

  // Formulaire d'avis
  function setupReviewForm() {
    const form = $('#reviewForm');
    const note = $('#reviewNote');
    const pick = $('#starsPick');
    let rating = 0;
    pick.innerHTML = [1, 2, 3, 4, 5].map((n) => `<button type="button" data-n="${n}" aria-label="${n} étoile${n > 1 ? 's' : ''}">★</button>`).join('');
    const paint = () => $$('button', pick).forEach((b) => b.classList.toggle('on', Number(b.dataset.n) <= rating));
    pick.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      rating = Number(b.dataset.n);
      paint();
    });
    $('#openReviewForm').addEventListener('click', () => {
      form.hidden = !form.hidden;
      if (!form.hidden) form.querySelector('input').focus();
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      note.className = 'form-note';
      if (!rating) {
        note.textContent = 'Choisissez une note.';
        note.classList.add('error');
        return;
      }
      const body = Object.fromEntries(new FormData(form));
      body.rating = rating;
      try {
        const res = await fetch('/api/reviews', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error);
        form.reset();
        rating = 0;
        paint();
        note.textContent = 'Merci ! Votre avis sera publié après validation.';
      } catch (err) {
        note.textContent = err.message || 'Une erreur est survenue.';
        note.classList.add('error');
      }
    });
  }

  // Menu mobile
  $('#menuBtn').addEventListener('click', () => {
    const open = $('#nav').classList.toggle('open');
    $('#menuBtn').setAttribute('aria-expanded', String(open));
  });
  $$('#nav a').forEach((a) => a.addEventListener('click', () => $('#nav').classList.remove('open')));
  $$('.seg-btn').forEach((b) => b.addEventListener('click', () => Miabe.setDirection(b.dataset.direction)));

  setupReviewForm();

  Miabe.ready = fetch('/api/site')
    .then((r) => r.json())
    .then((d) => {
      Miabe.data = d;
      render(d);
      return d;
    })
    .catch((err) => {
      console.error(err);
      document.querySelector('main').insertAdjacentHTML('afterbegin', '<p class="empty container">Le site est momentanément indisponible. Réessayez dans un instant.</p>');
    });
})();
