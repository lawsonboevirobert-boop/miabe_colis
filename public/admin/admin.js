// Dashboard d'administration Miabé Colis.
(function () {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const getPath = (o, p) => p.split('.').reduce((x, k) => (x == null ? x : x[k]), o);
  const setPath = (o, p, v) => {
    const keys = p.split('.');
    const last = keys.pop();
    const target = keys.reduce((x, k) => x[k], o);
    target[last] = v;
  };
  const digits = (s) => String(s || '').replace(/[^\d]/g, '');

  const TOKEN_KEY = 'miabe-admin-token';
  const EDITABLE = ['brand', 'contacts', 'social', 'pickup', 'video', 'tarifs', 'departures', 'steps', 'rules', 'faq'];
  const ROUTES = [['fr-tg', 'France → Togo'], ['tg-fr', 'Togo → France']];

  const TABS = [
    {
      id: 'general', label: 'Général', type: 'form',
      groups: [
        { title: 'Marque', fields: [['brand.name', 'Nom du site'], ['brand.slogan', 'Titre principal (accueil)'], ['brand.email', 'E-mail affiché sur le site']] },
        { title: 'Équipe France', help: 'Collaborateurs proposés aux clients qui envoient depuis la France (Paris → Lomé). Ils reçoivent un SMS à chaque message du chat.', fields: [['contacts.france.name', 'Nom du collaborateur (ex : M. Serge)'], ['contacts.france.phone', 'Téléphone / WhatsApp (format international, ex : +33 6 12 34 56 78)'], ['contacts.france.name2', 'Deuxième collaborateur (facultatif)'], ['contacts.france.phone2', 'Numéro du deuxième collaborateur'], ['contacts.france.address', 'Adresse du point de dépôt'], ['contacts.france.hours', 'Horaires']] },
        { title: 'Équipe Togo', help: 'Collaborateurs proposés aux clients qui envoient depuis le Togo (Lomé → Paris). Ils reçoivent un SMS à chaque message du chat.', fields: [['contacts.togo.name', 'Nom du collaborateur (ex : M. Spero)'], ['contacts.togo.phone', 'Téléphone / WhatsApp (format international, ex : +228 90 12 34 56)'], ['contacts.togo.name2', 'Deuxième collaborateur (facultatif)'], ['contacts.togo.phone2', 'Numéro du deuxième collaborateur'], ['contacts.togo.address', 'Adresse de l\'agence'], ['contacts.togo.hours', 'Horaires']] },
        { title: 'Réseaux sociaux', help: 'Laissez vide pour masquer le bouton.', fields: [['social.instagram', 'Lien Instagram'], ['social.tiktok', 'Lien TikTok']] },
      ],
    },
    {
      id: 'pickup', label: 'Retrait à Lomé', type: 'form',
      groups: [
        {
          title: 'Point de retrait',
          fields: [
            ['pickup.title', 'Titre'],
            ['pickup.address', 'Adresse affichée'],
            ['pickup.mapQuery', 'Position sur la carte : adresse précise ou coordonnées GPS (ex : 6.1319, 1.2228)'],
            ['pickup.hours', 'Horaires'],
            ['pickup.details', 'Informations utiles', 'textarea'],
          ],
          help: 'Astuce : dans Google Maps, faites un clic droit sur l\'agence et copiez les coordonnées GPS.',
        },
      ],
    },
    {
      id: 'video', label: 'Vidéo de l\'agence', type: 'form',
      groups: [{ title: 'Vidéo', help: 'Collez un lien YouTube, TikTok, Instagram (reel) ou un lien direct vers un fichier .mp4.', fields: [['video.title', 'Titre'], ['video.url', 'Lien de la vidéo'], ['video.caption', 'Texte d\'accompagnement', 'textarea']] }],
    },
    {
      id: 'tarifs', label: 'Tarifs', type: 'list', path: 'tarifs', addLabel: 'Ajouter un tarif',
      item: [['label', 'Intitulé'], ['price', 'Prix (ex : 10 €)'], ['unit', 'Unité (ex : par kg)'], ['note', 'Précision', 'text', null, true]],
      blank: { label: '', price: '', unit: '', note: '' },
    },
    {
      id: 'departures', label: 'Départs', type: 'list', path: 'departures', addLabel: 'Ajouter un départ',
      help: 'Les départs passés disparaissent automatiquement du site.',
      item: [['date', 'Date de départ', 'date'], ['direction', 'Trajet', 'select', ROUTES], ['mode', 'Mode', 'select', [['Avion', 'Avion'], ['Bateau', 'Bateau']]], ['deadline', 'Date limite de dépôt', 'date'], ['note', 'Note (ex : places limitées)', 'text', null, true]],
      blank: { date: '', direction: 'fr-tg', mode: 'Avion', deadline: '', note: '' },
    },
    {
      id: 'steps', label: 'Étapes', type: 'list', path: 'steps', addLabel: 'Ajouter une étape',
      item: [['title', 'Titre'], ['text', 'Texte', 'textarea', null, true]],
      blank: { title: '', text: '' },
    },
    {
      id: 'rules', label: 'Règlement', type: 'list', path: 'rules', addLabel: 'Ajouter un article',
      item: [['title', 'Titre'], ['text', 'Texte', 'textarea', null, true]],
      blank: { title: '', text: '' },
    },
    {
      id: 'faq', label: 'Chatbot (FAQ)', type: 'list', path: 'faq', addLabel: 'Ajouter une réponse',
      help: 'Le chatbot répond quand la question du client contient un des mots-clés.',
      item: [['question', 'Question'], ['keywords', 'Mots-clés (séparés par des virgules)'], ['answer', 'Réponse du chatbot', 'textarea', null, true]],
      blank: { question: '', keywords: '', answer: '' },
    },
    { id: 'reviews', label: 'Avis', type: 'reviews' },
    { id: 'messages', label: 'Messages', type: 'messages' },
    { id: 'email', label: 'E-mails', type: 'email' },
  ];

  let token = sessionStorage.getItem(TOKEN_KEY);
  let state = null;
  let current = 'general';
  let dirty = false;

  /* ---------- API ---------- */
  async function api(method, url, body) {
    const res = await fetch(url, {
      method,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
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

  function toast(text, error) {
    const t = $('#toast');
    t.textContent = text;
    t.className = `toast${error ? ' error' : ''}`;
    t.hidden = false;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => (t.hidden = true), 3500);
  }

  function setDirty(v) {
    dirty = v;
    $('#dirty').hidden = !v;
    $('#save').disabled = !v;
  }

  /* ---------- Connexion ---------- */
  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('#loginError').textContent = '';
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ password: e.target.password.value }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      token = json.token;
      sessionStorage.setItem(TOKEN_KEY, token);
      e.target.reset();
      start();
    } catch (err) {
      $('#loginError').textContent = err.message || 'Connexion impossible';
    }
  });

  function logout() {
    token = null;
    sessionStorage.removeItem(TOKEN_KEY);
    $('#dash').hidden = true;
    $('#login').hidden = false;
  }
  $('#logout').addEventListener('click', () => {
    if (dirty && !confirm('Des modifications ne sont pas enregistrées. Se déconnecter quand même ?')) return;
    logout();
  });

  async function start() {
    try {
      state = await api('GET', '/api/admin/data');
    } catch {
      return;
    }
    $('#login').hidden = true;
    $('#dash').hidden = false;
    setDirty(false);
    renderTabs();
    show(current);
  }

  async function reload() {
    const fresh = await api('GET', '/api/admin/data');
    // On garde les modifications en cours sur les sections éditables.
    if (dirty) EDITABLE.forEach((k) => (fresh[k] = state[k]));
    state = fresh;
    renderTabs();
  }

  /* ---------- Navigation ---------- */
  function renderTabs() {
    const pending = state.reviews.filter((r) => !r.approved).length;
    $('#tabs').innerHTML = TABS.map((t) => {
      let count = '';
      if (t.id === 'reviews' && pending) count = `<span class="count">${pending}</span>`;
      if (t.id === 'messages' && state.messages.length) count = `<span class="count">${state.messages.length}</span>`;
      return `<button class="tab${t.id === current ? ' active' : ''}" data-tab="${t.id}">${esc(t.label)}${count}</button>`;
    }).join('');
  }
  $('#tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tab]');
    if (b) show(b.dataset.tab);
  });

  function show(id) {
    current = id;
    const tab = TABS.find((t) => t.id === id);
    $$('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === id));
    $('#panelTitle').textContent = tab.label;
    const body = $('#panelBody');
    if (tab.type === 'form') body.innerHTML = renderForm(tab);
    if (tab.type === 'list') body.innerHTML = renderList(tab);
    if (tab.type === 'reviews') body.innerHTML = renderReviews();
    if (tab.type === 'messages') body.innerHTML = renderMessages();
    if (tab.type === 'email') body.innerHTML = renderEmail();
  }

  /* ---------- Champs ---------- */
  function field(path, label, type = 'text', options, wide) {
    const value = getPath(state, path) ?? '';
    let input;
    if (type === 'textarea') input = `<textarea data-path="${path}" rows="3">${esc(value)}</textarea>`;
    else if (type === 'select')
      input = `<select data-path="${path}">${options.map(([v, l]) => `<option value="${esc(v)}"${v === value ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
    else input = `<input type="${type}" data-path="${path}" value="${esc(value)}" />`;
    return `<label class="${wide || type === 'textarea' ? 'wide' : ''}">${esc(label)}${input}</label>`;
  }

  function renderForm(tab) {
    return tab.groups
      .map(
        (g) => `<section class="box">
          ${g.title ? `<h2>${esc(g.title)}</h2>` : ''}
          ${g.help ? `<p class="help">${esc(g.help)}</p>` : ''}
          ${g.fields.map(([p, l, t]) => field(p, l, t)).join('')}
        </section>`
      )
      .join('');
  }

  function renderList(tab) {
    const list = getPath(state, tab.path);
    const rows = list
      .map(
        (_, i) => `<div class="row">
          <div class="row-fields">${tab.item.map(([k, l, t, o, w]) => field(`${tab.path}.${i}.${k}`, l, t, o, w)).join('')}</div>
          <div class="row-actions">
            <button class="icon-btn" data-move="${i}" data-dir="-1" ${i === 0 ? 'disabled' : ''} title="Monter">↑</button>
            <button class="icon-btn" data-move="${i}" data-dir="1" ${i === list.length - 1 ? 'disabled' : ''} title="Descendre">↓</button>
            <button class="icon-btn danger" data-remove="${i}">Supprimer</button>
          </div>
        </div>`
      )
      .join('');
    return `${tab.help ? `<p class="help" style="margin:0 0 16px">${esc(tab.help)}</p>` : ''}
      ${rows || '<p class="empty">Aucun élément pour le moment.</p>'}
      <button class="btn btn-ghost add-btn" data-add>+ ${esc(tab.addLabel)}</button>`;
  }

  $('#panelBody').addEventListener('input', (e) => {
    const p = e.target.dataset.path;
    if (!p) return;
    setPath(state, p, e.target.value);
    setDirty(true);
  });

  $('#panelBody').addEventListener('click', async (e) => {
    const tab = TABS.find((t) => t.id === current);
    const el = e.target.closest('button');
    if (!el) return;

    if (tab.type === 'list') {
      const list = getPath(state, tab.path);
      if (el.hasAttribute('data-add')) {
        list.push(structuredClone(tab.blank));
        setDirty(true);
        show(current);
        $$('.row').at(-1)?.querySelector('input, textarea')?.focus();
      } else if (el.dataset.remove !== undefined) {
        if (!confirm('Supprimer cet élément ?')) return;
        list.splice(Number(el.dataset.remove), 1);
        setDirty(true);
        show(current);
      } else if (el.dataset.move !== undefined) {
        const i = Number(el.dataset.move);
        const j = i + Number(el.dataset.dir);
        [list[i], list[j]] = [list[j], list[i]];
        setDirty(true);
        show(current);
      }
      return;
    }

    try {
      if (el.dataset.approve) {
        await api('PATCH', `/api/admin/reviews/${el.dataset.approve}`, { approved: el.dataset.value === '1' });
        toast(el.dataset.value === '1' ? 'Avis publié sur le site' : 'Avis masqué');
      } else if (el.dataset.delReview) {
        if (!confirm('Supprimer définitivement cet avis ?')) return;
        await api('DELETE', `/api/admin/reviews/${el.dataset.delReview}`);
        toast('Avis supprimé');
      } else if (el.dataset.delMessage) {
        if (!confirm('Supprimer ce message ?')) return;
        await api('DELETE', `/api/admin/messages/${el.dataset.delMessage}`);
        toast('Message supprimé');
      } else if (el.hasAttribute('data-test-email')) {
        el.disabled = true;
        const r = await api('POST', '/api/admin/test-email');
        toast(`E-mail de test envoyé à ${r.to}`);
        el.disabled = false;
        return;
      } else return;
      await reload();
      show(current);
    } catch (err) {
      el.disabled = false;
      toast(err.message, true);
    }
  });

  /* ---------- Avis, messages, e-mails ---------- */
  const fmtDate = (iso) => new Date(iso).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });

  function renderReviews() {
    if (!state.reviews.length) return '<p class="empty">Aucun avis reçu pour le moment. Les avis laissés sur le site apparaissent ici avant publication.</p>';
    return state.reviews
      .map(
        (r) => `<article class="item">
          <div class="item-head">
            <strong>${esc(r.name)} · <span class="stars">${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}</span></strong>
            <span class="status ${r.approved ? 'ok' : 'wait'}">${r.approved ? 'Publié' : 'En attente'}</span>
          </div>
          <div class="item-meta">${fmtDate(r.date)}</div>
          <p>${esc(r.text)}</p>
          <div class="row-actions">
            ${r.approved
              ? `<button class="icon-btn" data-approve="${r.id}" data-value="0">Masquer</button>`
              : `<button class="icon-btn" data-approve="${r.id}" data-value="1">✓ Publier</button>`}
            <button class="icon-btn danger" data-del-review="${r.id}">Supprimer</button>
          </div>
        </article>`
      )
      .join('');
  }

  function renderMessages() {
    if (!state.messages.length) return '<p class="empty">Aucun message. Les demandes envoyées depuis le chatbot apparaissent ici.</p>';
    return state.messages
      .map((m) => {
        const route = m.direction === 'tg-fr' ? 'Togo → France' : 'France → Togo';
        const reply = m.email
          ? `mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent('Re : votre demande Miabé Colis')}`
          : `https://wa.me/${digits(m.phone)}`;
        return `<article class="item">
          <div class="item-head">
            <strong>${esc(m.name)}</strong>
            <span class="status ${m.emailed ? 'ok' : 'ko'}">${m.emailed ? 'E-mail envoyé' : 'E-mail non envoyé'}</span>
            ${m.phone ? `<span class="status ${m.texted ? 'ok' : 'ko'}">${m.texted ? 'SMS envoyé' : 'SMS non envoyé'}</span>` : ''}
          </div>
          <div class="item-meta">
            <span>${fmtDate(m.date)}</span><span>${esc(route)}</span>
            ${m.email ? `<a href="${reply}">${esc(m.email)}</a>` : ''}
            ${m.phone ? `<a href="https://wa.me/${digits(m.phone)}" target="_blank" rel="noopener">${esc(m.phone)}</a>` : ''}
          </div>
          <p>${esc(m.message)}</p>
          <div class="row-actions">
            <a class="icon-btn" href="${reply}" ${m.email ? '' : 'target="_blank" rel="noopener"'}>Répondre</a>
            <button class="icon-btn danger" data-del-message="${m.id}">Supprimer</button>
          </div>
        </article>`;
      })
      .join('');
  }

  function renderEmail() {
    const m = state.mail;
    const names = { brevo: 'Brevo (API)', smtp: 'SMTP', none: 'Non configuré' };
    return `<section class="box">
        <h2>Envoi des e-mails du chatbot</h2>
        <dl class="kv">
          <dt>Service</dt><dd><span class="status ${m.provider === 'none' ? 'ko' : 'ok'}">${esc(names[m.provider])}</span></dd>
          <dt>Expéditeur</dt><dd>${esc(m.from || '-')}</dd>
          <dt>Messages reçus sur</dt><dd>${esc(m.to || '-')}</dd>
        </dl>
        <p class="help">Ces réglages se font dans les variables d'environnement (fichier <code>.env</code> en local, onglet « Environment » sur Render) : <code>BREVO_API_KEY</code>, <code>MAIL_FROM</code>, <code>MAIL_TO</code>.</p>
        <div><button class="btn btn-primary btn-sm" data-test-email ${m.provider === 'none' ? 'disabled' : ''}>Envoyer un e-mail de test</button></div>
      </section>
      <section class="box">
        <h2>Envoi des SMS du chatbot</h2>
        <dl class="kv">
          <dt>Service</dt><dd><span class="status ${state.sms?.enabled ? 'ok' : 'ko'}">${state.sms?.enabled ? 'Brevo (SMS)' : 'Non configuré'}</span></dd>
        </dl>
        <p class="help">À chaque message du chat, les collaborateurs du pays de départ (onglet « Général ») reçoivent un SMS. Le client reçoit aussi un SMS avec leur nom et leur numéro s'il a laissé son téléphone. Réglages : <code>BREVO_API_KEY</code>, <code>SMS_SENDER</code>, <code>SMS_DAILY_LIMIT</code>.</p>
      </section>`;
  }

  /* ---------- Enregistrement ---------- */
  $('#save').addEventListener('click', async () => {
    const payload = {};
    EDITABLE.forEach((k) => (payload[k] = state[k]));
    try {
      $('#save').disabled = true;
      await api('PUT', '/api/admin/data', payload);
      setDirty(false);
      toast('Modifications enregistrées et publiées sur le site');
    } catch (err) {
      $('#save').disabled = false;
      toast(err.message, true);
    }
  });

  window.addEventListener('beforeunload', (e) => {
    if (dirty) e.preventDefault();
  });

  if (token) start();
})();
