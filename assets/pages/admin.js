/* ==========================================================================
   Cockpit du bureau - version 2.4
   Toutes les données affichées passent par JEF.h (échappement automatique).
   Textes de l'interface : admin-contenus.js
   ========================================================================== */
(function () {
  'use strict';
  var h = JEF.h, $ = JEF.$, $$ = JEF.$$, brut = JEF.brut;
  var C = window.JEF_COCKPIT;
  var D = null, session = null, vue = 'portail', fiche = null, journal = null, prefs = {};
  var PAGES_ADMIN = ['reglages', 'acces', 'editions'];
  // Fluidité : les actions qui modifient les inscriptions renvoient la liste à jour dans la même réponse.
  // Le rechargement qui suit immédiatement n'interroge donc plus le serveur.
  var ACTIONS_LISTE = { admin_action: 1, admin_modifier: 1, admin_badge: 1, admin_entreprise: 1, sur_place: 1, admin_lancer: 1 }, listeFraiche = 0;
  var postServeur = JEF.post;
  JEF.post = function (action, contenu, opts) {
    if (ACTIONS_LISTE[action]) contenu = Object.assign({}, contenu || {}, { avecListe: true });
    return postServeur(action, contenu, opts).then(function (r) {
      if (r && r.liste && r.liste.stagiaires) { D = r.liste; listeFraiche = Date.now(); derniereCharge = Date.now(); }
      return r;
    });
  };
  var espaceAffiche = null;
  var reglages = null, reglagesInitial = '', reglagesModifies = false;
  var connectes = [], tableCourante = null, filtresPages = {}, etatsTables = {};
  var COURT = { JM: 'J', GALA: 'G', VM: 'V' };
  var PROFILS = { EXPOSANT: 'Exposant', VISITEUR: 'Visiteur', INVITE: 'Invité ACSES', INTERVENANT: 'Intervenant', ACCOMPAGNANT: 'Accompagnant' };
  var COULEURS_AVATAR = ['#15528F', '#EB7E0C', '#1E7B45', '#6D28D9', '#B25E00', '#2575B3', '#0E7490'];

  // ======================================================================
  // Outils
  // ======================================================================
  function lireLocal(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
  function ecrireLocal(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* rien */ } }
  function normal(s) { return String(s === undefined || s === null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  function prefixe(l) { return String(l.Statut || '').slice(0, 1); }
  function actif(l) { var p = prefixe(l); return p !== '9' && p !== '8'; }
  function actifBadge(b) { return prefixe(b) !== '9'; }
  function nomComplet(l) { return (l.Prenom || '') + ' ' + (l.Nom || ''); }
  function initiales(nom) { return String(nom || '?').split('@')[0].split(/[\s._-]+/).filter(String).slice(0, 2).map(function (x) { return x[0].toUpperCase(); }).join('') || '?'; }
  function couleurDe(s) { var n = 0; String(s).split('').forEach(function (c) { n = (n * 31 + c.charCodeAt(0)) % 997; }); return COULEURS_AVATAR[n % COULEURS_AVATAR.length]; }
  function tag(classe, texte) { return h`<span class="tag ${classe}">${texte}</span>`; }
  function trouver(type, id) {
    var liste = type === 'STAG' ? D.stagiaires : type === 'ENT' ? D.entreprises : D.badges;
    return liste.filter(function (x) { return x.ID === id; })[0];
  }
  function entrepriseDe(b) { return D.entreprises.filter(function (e) { return e.ID === b.Entreprise_ID; })[0]; }
  function entrepriseActive(e) { return String(e.Statut || 'Active') !== 'Annulée'; }
  function courtCreneau(lib) {
    var m = String(lib).match(/^(\S+)\s+\d+\s+\S+\s*-\s*(.+)$/);
    if (!m) return lib;
    var jour = m[1].slice(0, 3);
    return jour.charAt(0).toUpperCase() + jour.slice(1) + '. ' + m[2].replace('après-midi', 'ap.-midi');
  }
  function heureMaj(d) { return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', ' h '); }

  function tagStatutStagiaire(l) {
    var m = { 1: ['t-violet', 'Pré-inscrit'], 2: ['t-violet', 'Dossier complété'], 3: ['t-orange', 'Convention à valider'], 4: ['t-bleu', 'Validé'], 5: ['t-vert', 'Payé'], 8: ['t-violet', 'Liste d\'attente'], 9: ['t-rouge', 'Annulé'] };
    var x = m[prefixe(l)] || ['t-gris', l.Statut || '-'];
    return tag(x[0], x[1]);
  }
  function tagStatutBadge(b) {
    var p = prefixe(b);
    if (p === '9') return tag('t-rouge', 'Annulé');
    if (b.Badge_Envoye) return tag('t-vert', 'Badge envoyé');
    return tag('t-orange', b.Email ? 'Badge à envoyer' : 'À imprimer');
  }
  function tagPass(b) { return b.Type_Pass === 'Supplémentaire' ? tag('t-orange', 'Pass supplémentaire ' + JEF.euros(b.Montant)) : tag('t-vert', 'Pass inclus'); }
  function repas3(l) {
    return h`<span class="repas3" title="Jeudi midi, gala, vendredi midi">${['JM', 'GALA', 'VM'].map(function (c) { return h`<span class="${JEF.oui(l['Repas_' + c]) ? 'on' : ''}">${COURT[c]}</span>`; })}</span>`;
  }
  function estPresent(l) { return D.creneaux.some(function (c) { return !!l['Presence_' + c.n]; }); }
  function estAdmin() { return session && session.role === 'admin'; }
  function mobile() { return window.matchMedia && window.matchMedia('(max-width: 760px)').matches; }
  /** Présent ou non, point. Un clic marque présent sur toute la formation, un second retire. */
  function boutonsPresence(l) {
    var on = estPresent(l);
    var arrivee = on ? D.creneaux.map(function (c) { return l['Presence_' + c.n]; }).filter(Boolean)[0] : null;
    return h`<span class="pres-groupe"><button class="pres ${on ? 'on' : ''}" data-op="presence" data-n="tous" title="${on ? 'Présent, arrivé le ' + JEF.date(arrivee, true) + '. Cliquer pour retirer' : 'Cliquer pour marquer présent'}">${on ? 'Présent' : 'Marquer présent'}</button></span>`;
  }
  function legende(nom) {
    var l = C.legendes[nom];
    if (!l) return '';
    return h`<div class="legende-couleurs">${l.map(function (x) {
      if (x[0] === 'pres-on') return h`<span><span class="pres on" style="cursor:default;">Présent</span> ${x[1]}</span>`;
      if (x[0] === 'pres') return h`<span><span class="pres" style="cursor:default;">Marquer présent</span> ${x[1]}</span>`;
      return h`<span>${tag(x[0], x[1])}</span>`;
    })}</div>`;
  }
  function aidePage(page) {
    var a = C.aides[page] || { texte: '', points: [] };
    var ouvert = lireLocal('jef_aide_' + page, !mobile());
    return h`<details class="aide-page" data-aide="${page}" ${brut(ouvert ? 'open' : '')}><summary>Aide de cette page</summary><div class="contenu">
      <p style="margin:0 0 4px;">${a.texte}</p>${a.points.length ? h`<ul>${a.points.map(function (p) { return h`<li>${p}</li>`; })}</ul>` : ''}
      ${a.legende ? h`<div><b>Légende</b>${legende(a.legende)}</div>` : ''}</div></details>`;
  }
  function brancherAide() {
    $$('details.aide-page').forEach(function (d) { d.addEventListener('toggle', function () { ecrireLocal('jef_aide_' + d.getAttribute('data-aide'), d.open); }); });
  }
  function panneau(titre, indice, contenu, outils, classe) {
    return h`<section class="panneau ${classe || ''}"><div class="panneau-tete"><div><h3>${titre}</h3>${indice ? h`<p class="indice">${indice}</p>` : ''}</div>
      ${outils ? h`<div class="outils-droite">${outils}</div>` : ''}</div>${contenu}</section>`;
  }

  // ======================================================================
  // Tableau générique : tri au clic sur le titre, filtre sous chaque titre,
  // en-tête et première colonne figés, lignes et noms cliquables.
  // ======================================================================
  function tableau(id, cfg) {
    var etat = etatsTables[id] = etatsTables[id] || { tri: cfg.triDefaut || null, sens: cfg.sensDefaut || 1, filtres: {} };
    function visibles() {
      var g = normal(etat.global || '');
      var liste = cfg.lignes.filter(function (l) {
        if (g && normal(cfg.colonnes.map(function (c) { return c.val(l); }).join(' ')).indexOf(g) === -1) return false;
        return cfg.colonnes.every(function (c) {
          var f = etat.filtres[c.cle];
          return !f || normal(c.val(l)).indexOf(normal(f)) !== -1;
        });
      });
      var col = cfg.colonnes.filter(function (c) { return c.cle === etat.tri; })[0];
      if (col) {
        liste.sort(function (a, b) {
          var x = col.tri ? col.tri(a) : col.val(a), y = col.tri ? col.tri(b) : col.val(b);
          if (typeof x === 'number' && typeof y === 'number') return (x - y) * etat.sens;
          return String(x).localeCompare(String(y), 'fr', { numeric: true }) * etat.sens;
        });
      }
      return liste;
    }
    function corps() {
      var liste = visibles();
      tableCourante = { id: id, cfg: cfg, lignes: liste };
      var tb = $('#t-' + id + ' tbody');
      if (!tb) return;
      JEF.rendre(tb, liste.length ? liste.map(function (l) {
        return h`<tr data-cle="${l.ID}">${cfg.colonnes.map(function (c) { return h`<td class="${c.classe || ''}" data-titre="${c.titre}">${c.rendu ? c.rendu(l) : c.val(l)}</td>`; })}</tr>`;
      }) : h`<tr class="vide-l"><td colspan="${cfg.colonnes.length}">${cfg.vide || 'Aucune ligne ne correspond aux filtres.'}</td></tr>`);
      $('#tp-' + id).textContent = liste.length + ' ligne' + (liste.length > 1 ? 's' : '') + (liste.length !== cfg.lignes.length ? ' sur ' + cfg.lignes.length : '');
    }
    var html = h`<input type="search" class="filtre-global" data-filtre-global value="${etat.global || ''}" placeholder="Filtrer cette liste" aria-label="Filtrer cette liste"><div class="table-defile"><table class="tab" id="t-${id}"><thead>
      <tr>${cfg.colonnes.map(function (c) {
        var actifTri = etat.tri === c.cle;
        return h`<th>${c.trier === false ? c.titre : h`<button class="tri" data-tri="${c.cle}" ${brut(actifTri ? 'data-sens="' + etat.sens + '"' : '')}>${c.titre}<span class="fleche">${actifTri && etat.sens < 0 ? '▼' : '▲'}</span></button>`}</th>`;
      })}</tr>
      <tr class="filtres">${cfg.colonnes.map(function (c) {
        return h`<th>${c.filtre === false ? '' : h`<input type="search" data-filtre="${c.cle}" value="${etat.filtres[c.cle] || ''}" placeholder="Filtrer" aria-label="Filtrer ${c.titre}">`}</th>`;
      })}</tr></thead><tbody></tbody></table></div><div class="table-pied"><span id="tp-${id}"></span><span>${cfg.pied || 'Cliquez sur une ligne pour ouvrir la fiche'}</span></div>`;
    return {
      html: html,
      monter: function () {
        corps();
        var t = $('#t-' + id);
        $$('[data-tri]', t).forEach(function (b) {
          b.addEventListener('click', function () {
            var cle = b.getAttribute('data-tri');
            if (etat.tri === cle) etat.sens = -etat.sens; else { etat.tri = cle; etat.sens = 1; }
            $$('[data-tri]', t).forEach(function (x) { x.removeAttribute('data-sens'); $('.fleche', x).textContent = '▲'; });
            b.setAttribute('data-sens', etat.sens); $('.fleche', b).textContent = etat.sens < 0 ? '▼' : '▲';
            corps();
          });
        });
        $$('[data-filtre]', t).forEach(function (i) { i.addEventListener('input', function () { etat.filtres[i.getAttribute('data-filtre')] = i.value; corps(); }); });
        var fg = t.closest('.table-defile').previousElementSibling;
        if (fg && fg.hasAttribute('data-filtre-global')) fg.addEventListener('input', function () { etat.global = fg.value; corps(); });
        $('tbody', t).addEventListener('click', function (e) {
          var tr = e.target.closest('tr[data-cle]');
          if (!tr) return;
          var l = cfg.lignes.filter(function (x) { return x.ID === tr.getAttribute('data-cle'); })[0];
          var b = e.target.closest('[data-op]');
          if (b) { e.stopPropagation(); cfg.action(b.getAttribute('data-op'), l, b); return; }
          if (cfg.clic) cfg.clic(l);
        });
      }
    };
  }

  // ======================================================================
  // Connexion, chargement, structure
  // ======================================================================
  function demarrer() {
    JEF.onSessionExpiree = function () { JEF.toast('Session expirée : reconnectez-vous.', 'erreur'); setTimeout(function () { location.reload(); }, 1500); };
    var s = JEF.session();
    if (s) { ouvrirApp(s); return; }
    JEF.config().then(function (cfg) { JEF.connexionGoogle(cfg.googleClientId, ouvrirApp, $('#message-connexion')); })
      .catch(function (e) { $('#message-connexion').textContent = 'Serveur injoignable. ' + e.message; });
  }

  function ouvrirApp(s) {
    if (s.role !== 'admin' && s.role !== 'utilisateur') { JEF.oublierSession(); JEF.rendre('#message-connexion', h`Votre session a changé, reconnectez-vous.`); setTimeout(function () { location.reload(); }, 1500); return; }
    session = s;
    prefs = lireLocal('jef_prefs', {});
    // Le rôle peut avoir changé depuis la dernière connexion : on le relit sans redemander la connexion.
    JEF.post('session', {}, { essais: 1 }).then(function (r) { if (r.role && r.role !== session.role) { session.role = s.role = r.role; JEF.memoriserSession(s); construireMenu(); construireCompte(); } }).catch(function () { /* la session expirée est gérée par JEF.post */ });
    JEF.post('preferences', { data: {} }).then(function (r) { prefs = r.preferences || {}; ecrireLocal('jef_prefs', prefs); if (vue === 'tableau' && D) afficher(); }).catch(function () { /* préférences locales */ });
    $('#connexion').hidden = true;
    $('#app').hidden = false;
    $('#nav-bas').hidden = false;
    construireMenu();
    construireCompte();
    $('#logo-accueil').addEventListener('click', function (e) { e.preventDefault(); aller('portail'); ouvrirMenu(false); });
    $('#marque-barre').addEventListener('click', function (e) { e.preventDefault(); aller('portail'); });
    var depart = (location.hash || '').replace('#', '');
    var ficheDemandee = depart.indexOf('fiche=') === 0 ? decodeURIComponent(depart.slice(6)) : '';
    var typeDemande = /^JEF/.test(ficheDemandee) ? 'STAG' : (/^ENT/.test(ficheDemandee) ? 'ENT' : 'PRO');
    vue = ficheDemandee ? (typeDemande === 'STAG' ? 'stagiaires' : (typeDemande === 'ENT' || /^EXP/.test(ficheDemandee) ? 'entreprises' : 'participants')) : (C.aides[depart] ? depart : lireLocal('jef_vue', 'portail'));
    if (vue === 'badges') vue = 'participants';
    if (PAGES_ADMIN.indexOf(vue) !== -1 && !estAdmin()) vue = 'portail';
    if (ficheDemandee && typeDemande === 'STAG') filtresPages.stagiaires = 'tous';
    JEF.ecranAttente('Ouverture du cockpit', 'Chargement des inscriptions, des badges et des entreprises');
    charger().then(function () {
      JEF.ecranAttente(null);
      signalerPresence();
      if (ficheDemandee && trouver(typeDemande, ficheDemandee)) {
        history.replaceState(null, '', '#' + vue);
        ouvrirFiche(typeDemande, ficheDemandee);
        var l = trouver(typeDemande, ficheDemandee);
        if (typeDemande === 'STAG' && prefixe(l) === '3' && l.Convention_Fichier) apercuConvention(l);
      } else afficherNouveautesUneFois();
    });
    setInterval(signalerPresence, 30000);
    setInterval(function () { if (D && !document.hidden && !fiche && !$('#voile').classList.contains('ouvert') && !reglagesModifies) charger(true); }, 120000);
  }

  /** Espace d'une page (le portail n'appartient à aucun espace). */
  function espaceDe(v) { return C.menu.filter(function (g) { return g.pages.some(function (p) { return p[0] === v; }); })[0] || null; }
  function pagesVisibles(g) { return g.pages.filter(function (p) { return estAdmin() || PAGES_ADMIN.indexOf(p[0]) === -1; }); }

  /** Le menu ne montre que l'espace ouvert. Sur le portail, il liste les cinq espaces. */
  function construireMenu() {
    var g = espaceDe(vue);
    espaceAffiche = g ? g.id : null;
    var raccourcis = h`<div class="menu-espaces" role="group" aria-label="Changer d'espace">${C.menu.map(function (x) {
      return h`<button class="esp-mini ${x === g ? 'actif' : ''}" data-espace="${x.id}" title="${x.titre}" aria-label="${x.titre}" style="--c:${x.couleur};">${x.ico}</button>`; })}</div>`;
    if (!g) {
      JEF.rendre('#nav', h`<div class="menu-groupe"><div class="menu-groupe-titre"><i style="background:#0B2540;"></i>Espaces</div>
        <button class="menu-btn" data-vue="portail" aria-current="page">Tous les espaces</button>
        ${C.menu.map(function (x) { return h`<button class="menu-btn" data-espace="${x.id}"><span class="esp-ico">${x.ico}</span>${x.titre}</button>`; })}</div>`);
    } else {
      JEF.rendre('#nav', h`<button class="menu-retour" data-vue="portail">‹ Tous les espaces</button>${raccourcis}
        <div class="menu-groupe"><div class="menu-groupe-titre"><i style="background:${g.couleur};"></i>${g.titre}</div>
        ${pagesVisibles(g).map(function (p) { return h`<button class="menu-btn" data-vue="${p[0]}">${p[1]}<span class="compteur" id="c-${p[0]}" hidden></span></button>`; })}
        ${g.id === 'jourj' ? h`<a class="menu-btn menu-externe" href="regie.html" target="_blank" rel="noopener">Régie ↗</a><a class="menu-btn menu-externe" href="scanner.html" target="_blank" rel="noopener">Scanner ↗</a>` : ''}</div>`);
    }
    $('#menu-bas').textContent = 'Version ' + C.version;
    // Bandeau des espaces (tuiles) et onglets de l'espace ouvert
    JEF.rendre('#espaces', C.menu.map(function (x) {
      return h`<button class="tuile-esp ${x === g ? 'actif' : ''}" data-espace="${x.id}" style="--c:${x.couleur};" ${brut(x === g ? 'aria-current="true"' : '')}>
        <span class="tuile-esp-ico">${pictogramme(x.id)}</span><span class="tuile-esp-txt"><b><span class="long">${x.titre}</span><span class="court">${x.court}</span></b><small>${x.texte}</small></span><span class="compteur-esp" id="ce-${x.id}" hidden></span></button>`; }));
    JEF.rendre('#onglets', g ? h`<div class="onglets-tuiles" style="--c:${g.couleur};">${pagesVisibles(g).map(function (p) {
      return h`<button class="onglet-tuile" data-vue="${p[0]}"><span class="ot-ico" aria-hidden="true">${(C.iconesPages || {})[p[0]] || '•'}</span><span class="ot-lib">${p[1]}</span><span class="compteur ot-compteur" id="co-${p[0]}" hidden></span></button>`; })}
      ${g.id === 'jourj' ? h`<a class="onglet-tuile externe" href="regie.html" target="_blank" rel="noopener"><span class="ot-ico">🎬</span><span class="ot-lib">Régie ↗</span></a><a class="onglet-tuile externe" href="scanner.html" target="_blank" rel="noopener"><span class="ot-ico">📷</span><span class="ot-lib">Scanner ↗</span></a>` : ''}</div>` : '');
    $('#onglets').hidden = !g;
    $$('#nav [data-vue], #onglets [data-vue]').forEach(function (b) { b.addEventListener('click', function () { aller(b.getAttribute('data-vue')); ouvrirMenu(false); }); });
    $$('#nav [data-espace], #espaces [data-espace]').forEach(function (b) { b.addEventListener('click', function (ev) {
      var badge = ev.target.closest('[data-aller-compteur]');
      if (badge && badge.getAttribute('data-aller-compteur')) { aller(badge.getAttribute('data-aller-compteur')); ouvrirMenu(false); return; }
      ouvrirEspace(b.getAttribute('data-espace')); ouvrirMenu(false); }); });
    if (D) majCompteurs();
  }
  function pictogramme(id, taille) {
    return brut('<svg viewBox="0 0 24 24" width="' + (taille || 24) + '" height="' + (taille || 24) + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (C.icones[id] || '') + '</svg>');
  }
  function ouvrirEspace(id) {
    var g = C.menu.filter(function (x) { return x.id === id; })[0];
    if (!g) return;
    var dernier = lireLocal('jef_vue_' + id, '');
    var pages = pagesVisibles(g).map(function (p) { return p[0]; });
    aller(pages.indexOf(dernier) !== -1 ? dernier : pages[0]);
  }

  function construireCompte() {
    var b = $('#b-compte');
    JEF.rendre(b, h`<span class="avatar" style="background:${couleurDe(session.email)};">${initiales(session.nom || session.email)}</span><span>${String(session.nom && session.nom.indexOf('@') === -1 ? session.nom : session.email.split('@')[0]).split(' ')[0]}</span>`);
    JEF.rendre('#menu-compte', h`<div class="entete-menu"><b>${session.nom || ''}</b><br>${session.email}<br>${estAdmin() ? 'Administrateur' : 'Utilisateur'}</div>
      <a href="scanner.html" target="_blank" rel="noopener">Ouvrir le scanner</a>
      <button data-compte="installer" ${brut(JEF._invite ? '' : 'hidden')}>Installer l'application</button>
      <button data-compte="aide">Mode d'emploi</button><button data-compte="sortir">Se déconnecter</button>`);
  }

  function etatSynchro(classe, texte) { var e = $('#etat-synchro'); e.className = 'etat-synchro ' + (classe || ''); e.textContent = texte; }

  function charger(silencieux) {
    if (D && Date.now() - listeFraiche < 5000) {
      listeFraiche = 0;
      etatSynchro(reglagesModifies ? 'attention' : '', reglagesModifies ? 'Pensez à enregistrer' : 'À jour à ' + heureMaj(new Date()));
      majCompteurs(); afficherBandeaux(); afficher();
      if (fiche) ouvrirFiche(fiche.type, fiche.id, true);
      return Promise.resolve();
    }
    if (!silencieux) etatSynchro('en-cours', 'Actualisation');
    return JEF.post('admin_liste').then(function (d) {
      D = d;
      derniereCharge = Date.now();
      etatSynchro(reglagesModifies ? 'attention' : '', reglagesModifies ? 'Pensez à enregistrer' : 'À jour à ' + heureMaj(new Date()));
      majCompteurs();
      afficherBandeaux();
      afficher();
      if (fiche) ouvrirFiche(fiche.type, fiche.id, true);
    }).catch(function (e) { etatSynchro('erreur', 'Erreur de connexion'); JEF.toast(e.message, 'erreur'); });
  }

  /**
   * Compteurs « à traiter » : chaque chiffre est porté par l'onglet qui permet d'agir.
   * Le chiffre d'une tuile d'espace est la somme de ses onglets, et un clic dessus ouvre le bon onglet.
   */
  var compteursPages = {};
  function calculerCompteurs() {
    var conv = D.stagiaires.filter(function (l) { return prefixe(l) === '3'; }).length;
    var badgesExpo = D.badges.filter(function (b) { return b.Profil === 'EXPOSANT' && actifBadge(b) && b.Email && !b.Badge_Envoye; }).length;
    var demandes = (D.entreprises || []).filter(function (e) { return String(e.Etat_Demande || '') === 'Demande reçue' && String(e.Statut || '') !== 'Annulée'; }).length;
    return {
      stagiaires: [conv, conv + ' convention' + (conv > 1 ? 's' : '') + ' à valider'],
      exposants_demandes: [demandes, demandes + ' demande' + (demandes > 1 ? 's' : '') + ' exposant à traiter'],
      entreprises: [badgesExpo, badgesExpo + ' badge' + (badgesExpo > 1 ? 's' : '') + ' exposant à envoyer'],
      reglages: [D.reglages.modeTest ? 1 : 0, 'Mode test actif : à désactiver à l\'ouverture des inscriptions']
    };
  }
  function majCompteurs() {
    compteursPages = calculerCompteurs();
    Object.keys(compteursPages).forEach(function (k) {
      var x = compteursPages[k];
      ['#c-', '#co-'].forEach(function (pfx) { var c = $(pfx + k); if (c) { c.hidden = !x[0]; c.textContent = x[0]; c.title = x[1]; } });
    });
    C.menu.forEach(function (g) {
      var pages = pagesVisibles(g).filter(function (p) { return compteursPages[p[0]] && compteursPages[p[0]][0]; });
      var total = pages.reduce(function (t, p) { return t + compteursPages[p[0]][0]; }, 0);
      var c = $('#ce-' + g.id);
      if (c) { c.hidden = !total; c.textContent = total || ''; c.title = pages.map(function (p) { return compteursPages[p[0]][1]; }).join('\n'); c.setAttribute('data-aller-compteur', pages.length ? pages[0][0] : ''); }
    });
  }

  // ----- Bandeaux ----------------------------------------------------------
  function afficherBandeaux() {
    var liste = [];
    var r = D.reglages;
    if (r.modeTest) liste.push({ g: 'violet', essentiel: true, t: brut('<b>Mode test actif.</b><span class="t-long"> Les formulaires restent ouverts et tous les emails partent vers l\'adresse de test.</span>'), a: [['Réglages', function () { aller('reglages'); }]] });
    if (r.quotaEmails < 150) liste.push({ g: 'rouge', essentiel: true, t: 'Plus que ' + r.quotaEmails + ' emails possibles aujourd\'hui. Les envois en nombre risquent d\'échouer.' });
    var conv = D.stagiaires.filter(function (l) { return prefixe(l) === '3'; }).length;
    if (conv) liste.push({ g: 'orange', t: conv + ' convention' + (conv > 1 ? 's signées attendent' : ' signée attend') + ' votre validation.', a: [['Voir', function () { filtresPages.stagiaires = 'valider'; aller('stagiaires'); }]] });
    if (!r.ouverture.ouvert && !r.modeTest) liste.push({ g: 'gris', t: 'Les inscriptions sont fermées en ce moment.', a: [['Dates', function () { aller('reglages'); }]] });
    var vu = lireLocal('jef_version_vue', '');
    if (vu && vu !== C.version) liste.push({ g: 'gris', mobileCache: true, t: 'Nouvelle version ' + C.version + ' du cockpit.', a: [['Quoi de neuf', function () { aller('nouveautes'); }]] });
    var z = $('#bandeaux');
    var rendu = function (b, i) {
      return h`<div class="bandeau b-${b.g} ${b.mobileCache ? 'mobile-cache' : ''}"><span class="texte">${b.t}</span>${(b.a || []).map(function (a, j) { return h`<button class="btn btn-s" data-bandeau="${i}-${j}">${a[0]}</button>`; })}</div>`;
    };
    var essentiels = liste.filter(function (b) { return b.essentiel; }), autres = liste.filter(function (b) { return !b.essentiel; });
    JEF.rendre(z, h`${essentiels.map(function (b) { return rendu(b, liste.indexOf(b)); })}
      ${autres.length === 1 ? rendu(autres[0], liste.indexOf(autres[0])) : ''}
      ${autres.length > 1 ? h`<details class="groupe-bandeaux"><summary>${autres.length} informations en attente</summary><div>${autres.map(function (b) { return rendu(b, liste.indexOf(b)); })}</div></details>` : ''}`);
    $$('[data-bandeau]', z).forEach(function (b) {
      var p = b.getAttribute('data-bandeau').split('-');
      b.addEventListener('click', liste[Number(p[0])].a[Number(p[1])][1]);
    });
  }

  function afficherNouveautesUneFois() {
    var vu = lireLocal('jef_version_vue', '');
    if (vu === C.version) return;
    ecrireLocal('jef_version_vue', C.version);
    var n = C.nouveautes[0];
    ouvrirModale('Nouveautés de la version ' + n.version, h`<ul style="margin:0;padding-left:18px;display:grid;gap:4px;">${n.points.map(function (p) { return h`<li>${p}</li>`; })}</ul>`,
      [{ texte: 'Voir le mode d\'emploi', action: function () { fermerModale(); aller('aide'); } }, { texte: 'C\'est noté', classe: 'btn-primaire' }]);
  }

  // ----- Personnes connectées ----------------------------------------------
  function signalerPresence() {
    if (!session) return;
    JEF.post('presence', { data: { vue: vue, fiche: fiche ? fiche.id : '' } }, { delai: 20000 }).then(function (r) {
      connectes = r.connectes || [];
      var autres = connectes.filter(function (c) { return !c.moi; });
      JEF.rendre('#connectes', autres.map(function (c) {
        var page = ((C.menu.map(function (g) { return g.pages; }).reduce(function (a, b) { return a.concat(b); }, []).filter(function (p) { return p[0] === c.vue; })[0]) || [])[1] || 'cockpit';
        return h`<span class="avatar" style="background:${couleurDe(c.email)};" title="${(c.nom || c.email) + ' - ' + (c.role === 'accueil' ? 'scanner' : page) + (c.fiche ? ', fiche ' + c.fiche : '')}">${initiales(c.nom || c.email)}</span>`;
      }));
      if (fiche) avertirFicheOuverte();
    }).catch(function () { /* silencieux : n'empêche pas de travailler */ });
  }
  function avertirFicheOuverte() {
    var z = $('#fiche-partagee');
    if (!z || !fiche) return;
    var autres = connectes.filter(function (c) { return !c.moi && c.fiche === fiche.id; });
    JEF.rendre(z, autres.length ? h`<div class="bandeau b-violet" style="margin:0 0 4px;"><span class="texte"><b>${autres.map(function (c) { return c.nom || c.email; }).join(', ')}</b> consulte aussi cette fiche. Évitez de modifier la même chose en même temps.</span></div>` : '');
  }

  // ======================================================================
  // Navigation
  // ======================================================================
  var TITRES_LONGS = { participants: 'Tous les participants', entreprises: 'Exposants et entreprises', communication: 'Emails groupés', restauration: 'Restauration', programme: 'Planning des journées',
    jourj: 'Accueil du jour J', animation: 'Animations en direct', presences: 'Présences et attestations', qualiopi: 'Indicateurs Qualiopi', editions: 'Éditions et historique' };
  function titrePage(v) {
    if (TITRES_LONGS[v]) return TITRES_LONGS[v];
    var t = v === 'portail' ? 'Cockpit JEF' : 'Cockpit';
    C.menu.forEach(function (g) { g.pages.forEach(function (p) { if (p[0] === v) t = p[1]; }); });
    return t;
  }
  function aller(v) {
    if (PAGES_ADMIN.indexOf(v) !== -1 && !estAdmin()) { JEF.toast('Page réservée aux administrateurs.', 'erreur'); return; }
    if (vue === 'reglages' && reglagesModifies && v !== 'reglages') {
      confirmer('Modifications non enregistrées', 'Vous avez modifié des réglages sans les enregistrer. Quitter la page les annule.', 'Quitter sans enregistrer', true)
        .then(function (ok) { if (ok) { reglagesModifies = false; aller(v); } });
      return;
    }
    if (!reglagesModifies) reglages = null; // réglages relus à chaque page : jamais de valeur périmée
    vue = v; ecrireLocal('jef_vue', v);
    var esp = espaceDe(v); if (esp) ecrireLocal('jef_vue_' + esp.id, v);
    history.replaceState(null, '', '#' + v);
    fermerFiche(); afficher(); window.scrollTo(0, 0); signalerPresence();
  }
  /** Téléphone : l'espace et l'onglet ouverts restent visibles dans leurs rangées défilantes. */
  function recentrerRails() {
    [['#espaces', '.tuile-esp.actif'], ['#onglets .onglets-tuiles', '[aria-current=page]']].forEach(function (x) {
      var rail = $(x[0]), el = rail && $(x[1], rail);
      if (!el) return;
      var gauche = el.getBoundingClientRect().left - rail.getBoundingClientRect().left + rail.scrollLeft;
      var cible = gauche - (rail.clientWidth - el.offsetWidth) / 2;
      rail.scrollLeft = Math.max(0, cible);
    });
  }
  function afficher() {
    var esp = espaceDe(vue);
    if ((esp ? esp.id : null) !== espaceAffiche) construireMenu();
    document.body.setAttribute('data-espace', esp ? esp.id : 'portail');
    $('#titre-vue').textContent = titrePage(vue);
    document.title = titrePage(vue) + ' - Cockpit JEF ACSES';
    $$('#nav [data-vue], #onglets [data-vue]').forEach(function (b) { if (b.getAttribute('data-vue') === vue) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    if (mobile()) recentrerRails();
    $$('#nav-bas [data-nav]').forEach(function (b) { var v = b.getAttribute('data-nav'); var actif = v === vue || (v === 'participants' && ['participants', 'stagiaires', 'accompagnants', 'entreprises', 'visiteurs', 'intervenants', 'invites'].indexOf(vue) !== -1); if (actif) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    var zv = $('#vue'); zv.classList.remove('entree'); void zv.offsetWidth; zv.classList.add('entree');
    tableCourante = null;
    JEF.rendre('#actions-contexte', '');
    if (!D) return;
    var f = { tableau: vueTableau, stagiaires: vueStagiaires, presences: vuePresences, qualiopi: vueQualiopi, acces: vueAcces, entreprises: vueEntreprises, badges: vueParticipants, participants: vueParticipants,
      accompagnants: function () { vueCategorie('accompagnants'); }, visiteurs: function () { vueCategorie('visiteurs'); }, intervenants: function () { vueCategorie('intervenants'); }, invites: function () { vueCategorie('invites'); },
      questionnaires: vueQuestionnaires, programme: vueProgramme, animation: vueAnimation, invitations: vueInvitations, communication: vueCommunication,
      restauration: vueRestauration, jourj: vueJourJ, reglages: vueReglages, journal: vueJournal, aide: vueAide, nouveautes: vueNouveautes,
      portail: vuePortail, taches: vueTaches, editions: vueEditions, q_reglages: vueQReglages, questions_salle: vueQuestionsSalle, exposants_demandes: vueDemandesExposants }[vue] || vuePortail;
    f();
    brancherAide();
    $$('#vue [data-sur-place]').forEach(function (b) { b.addEventListener('click', function () { modaleSurPlace(); }); });
  }

  // ======================================================================
  // Tableau de bord
  // ======================================================================
  function vueTableau() {
    var st = D.stagiaires, actifs = st.filter(actif), badges = D.badges.filter(actifBadge);
    var r = D.reglages, maintenant = Date.now();
    var exposants = badges.filter(function (b) { return b.Profil === 'EXPOSANT'; });
    var aFaire = [
      { n: st.filter(function (l) { return prefixe(l) === '3'; }).length, t: 'Conventions à valider', s: 'Signées et déposées par le service formation', go: function () { filtresPages.stagiaires = 'valider'; aller('stagiaires'); } },
      { n: st.filter(function (l) { return prefixe(l) === '4'; }).length, t: 'Paiements attendus', s: 'Dossiers validés, à encaisser', go: function () { filtresPages.stagiaires = 'encaisser'; aller('stagiaires'); } },
      { n: st.filter(function (l) { return /[12]/.test(prefixe(l)) && l.Date_Inscription && maintenant - new Date(l.Date_Inscription) > 10 * 864e5; }).length, t: 'Dossiers à relancer', s: 'Sans document signé depuis plus de 10 jours', go: function () { filtresPages.stagiaires = 'relance'; aller('stagiaires'); } },
      { n: actifs.filter(function (l) { return l.Adherent_Verifie === 'À vérifier'; }).length, t: 'Tarifs adhérent à vérifier', s: 'Email absent de la liste des adhérents', go: function () { filtresPages.stagiaires = 'adh'; aller('stagiaires'); } },
      { n: st.filter(function (l) { return prefixe(l) === '8'; }).length, t: 'Personnes en liste d\'attente', s: 'À admettre si une place se libère', go: function () { filtresPages.stagiaires = 'attente'; aller('stagiaires'); } },
      { n: D.entreprises.filter(function (e) { return entrepriseActive(e) && !e.Pass_Total; }).length, t: 'Entreprises sans représentant', s: 'Noms des exposants à demander', go: function () { filtresPages.entreprises = 'sans'; aller('entreprises'); } },
      { n: exposants.filter(function (b) { return b.Email && !b.Badge_Envoye; }).length, t: 'Badges exposants à envoyer', s: 'Représentants ajoutés, badge pas encore parti', go: function () { filtresPages.entreprises = 'envoyer'; aller('entreprises'); } },
      { n: exposants.filter(function (b) { return Number(b.Montant) > 0; }).length, t: 'Pass exposants supplémentaires', s: 'À facturer aux entreprises', go: function () { filtresPages.entreprises = 'supp'; aller('entreprises'); } },
      { n: badges.filter(function (b) { return b.Profil !== 'EXPOSANT' && b.Email && !b.Badge_Envoye; }).length, t: 'Badges visiteurs ou invités à envoyer', s: 'Pas encore partis', go: function () { filtresPages.participants = 'envoyer'; aller('participants'); } },
      { n: actifs.filter(function (l) { return Number(l.Heures) > 0 && !l.Attestation_Envoyee; }).length, t: 'Attestations à envoyer', s: 'Stagiaires présents sans attestation', go: function () { aller('presences'); } }
    ].filter(function (x) { return x.n > 0; });

    var cap = r.capacite;
    var ca = actifs.reduce(function (t, l) { return t + (Number(l.Montant_Total) || 0); }, 0)
      + exposants.reduce(function (t, b) { return t + (Number(b.Montant) || 0); }, 0);
    var facture = actifs.filter(function (l) { return l.Numero_Facture; }).reduce(function (t, l) { return t + (Number(l.Montant_Total) || 0); }, 0);
    var encaisse = actifs.filter(function (l) { return l.Date_Paiement; }).reduce(function (t, l) { return t + (Number(l.Montant_Total) || 0); }, 0);
    var visiteurs = badges.filter(function (b) { return b.Profil === 'VISITEUR'; }).length;
    var invites = badges.filter(function (b) { return b.Profil === 'INVITE' || b.Profil === 'INTERVENANT'; }).length;

    // Repas par jour et par profil
    var groupes = [['Stagiaires', actifs], ['Exposants', exposants], ['Invités et intervenants', badges.filter(function (b) { return b.Profil === 'INVITE' || b.Profil === 'INTERVENANT'; })]];
    var codes = Object.keys(D.repas);
    var lignesRepas = codes.map(function (c) {
      var par = groupes.map(function (g) { return g[1].filter(function (l) { return JEF.oui(l['Repas_' + c]); }).length; });
      var tous = actifs.concat(badges).filter(function (l) { return JEF.oui(l['Repas_' + c]); });
      var regimes = tous.filter(function (l) { return l.Regime && !/^standard$/i.test(String(l.Regime).trim()); }).length;
      return { lib: D.repas[c].libelle, par: par, total: tous.length, regimes: regimes };
    });

    // Avancement, financement, établissements, aménagements
    var etapes = [['1', 'Pré-inscrits', '#6D28D9'], ['2', 'Dossiers complétés', '#8B5CF6'], ['3', 'Conventions à valider', '#EB7E0C'], ['4', 'Validés', '#2F6BFF'], ['5', 'Payés', '#1E7B45']];
    var maxE = Math.max.apply(null, etapes.map(function (e) { return st.filter(function (l) { return prefixe(l) === e[0]; }).length; }).concat([1]));
    var fin = {};
    actifs.forEach(function (l) { var k = l.Mode_Financement || 'Pas encore indiqué'; fin[k] = (fin[k] || 0) + 1; });
    var maxF = Math.max.apply(null, Object.keys(fin).map(function (k) { return fin[k]; }).concat([1]));
    var etab = {};
    actifs.forEach(function (l) { var k = l.Etablissement || '-'; etab[k] = (etab[k] || 0) + 1; });
    var topEtab = Object.keys(etab).sort(function (a, b) { return etab[b] - etab[a]; }).slice(0, 6);
    var amenagements = actifs.filter(function (l) { return l.Handicap && !/^aucun/i.test(String(l.Handicap).trim()); });
    var adh = actifs.filter(function (l) { return l.Typologie === 'Adhérent'; }).length;
    var semaines = [];
    for (var i = 9; i >= 0; i--) {
      var finS = maintenant - i * 7 * 864e5, debS = finS - 7 * 864e5;
      semaines.push(st.filter(function (l) { var t = new Date(l.Date_Inscription).getTime(); return t > debS && t <= finS; }).length);
    }
    var maxS = Math.max.apply(null, semaines.concat([1]));

    var presentsJ = actifs.concat(badges).filter(estPresent).length;
    var W = {
      afaire: { titre: 'Actions à faire', large: true, html: panneau('Actions à faire', 'Un clic ouvre la liste concernée.', aFaire.length
        ? h`<div class="a-faire">${aFaire.map(function (x, i) { return h`<button class="carte-faire" data-faire="${i}"><b>${x.n}</b><span>${x.t}<small>${x.s}</small></span></button>`; })}</div>`
        : h`<div class="a-faire"><div class="carte-faire ok"><b>✓</b><span>Rien à faire pour le moment<small>Tous les dossiers sont à jour</small></span></div></div>`) },
      chiffres: { titre: 'Chiffres clés', large: true, html: h`<div class="chiffres" style="margin:0;">
        <button class="chiffre cliquable" data-aller="stagiaires"><div class="lib">Stagiaires inscrits</div><div class="val">${actifs.length}${cap ? brut('<small style="font-size:14px;color:var(--texte-2)"> / ' + cap + '</small>') : ''}</div>
          ${cap ? h`<div class="jauge2"><i style="width:${Math.min(100, Math.round(actifs.length / cap * 100))}%"></i></div><div class="det">${Math.max(0, cap - actifs.length)} places restantes</div>` : h`<div class="det">Places non limitées</div>`}</button>
        <button class="chiffre cliquable" data-aller-filtre="stagiaires:encaisser"><div class="lib">Chiffre d'affaires prévu</div><div class="val">${JEF.euros(ca)}</div><div class="det">${JEF.euros(facture)} facturés, ${JEF.euros(encaisse)} encaissés</div></button>
        <button class="chiffre cliquable" data-aller="entreprises"><div class="lib">Entreprises partenaires</div><div class="val">${D.entreprises.filter(entrepriseActive).length}</div><div class="det">${exposants.length} badges exposants</div></button>
        <button class="chiffre cliquable" data-aller="visiteurs"><div class="lib">Visiteurs de l'espace exposants</div><div class="val">${visiteurs}</div><div class="det">Invitations gratuites</div></button>
        <button class="chiffre cliquable" data-aller="invites"><div class="lib">Invités et intervenants</div><div class="val">${invites}</div><div class="det">Créés par le bureau</div></button>
        <button class="chiffre cliquable" data-aller="accompagnants"><div class="lib">Accompagnants</div><div class="val">${badges.filter(function (b) { return b.Profil === 'ACCOMPAGNANT'; }).length}</div><div class="det">Repas et soirée</div></button>
        <button class="chiffre cliquable" data-aller="participants"><div class="lib">Participants attendus</div><div class="val">${actifs.length + badges.length}</div><div class="det">Tous badges confondus</div></button>
      </div>` },
      surplace: { titre: 'Inscription sur place', html: panneau('Inscription sur place', 'Une personne arrive sans inscription : stagiaire, exposant, invité, intervenant ou visiteur.',
        h`<button class="btn btn-l btn-action" style="width:100%;justify-content:center;" data-sur-place>+ Inscrire et imprimer le badge</button>
          <p class="indice" style="margin:8px 0 0;">Sans repas par défaut. Le badge prend le modèle du profil choisi.</p>`) },
      repas: { titre: 'Repas par jour', large: true, html: panneau('Repas par jour', 'Couverts à commander, par profil. Les régimes particuliers sont détaillés dans Restauration.', h`<div class="table-defile" style="max-height:none;"><table class="tab">
        <thead><tr><th>Repas</th>${groupes.map(function (g) { return h`<th>${g[0]}</th>`; })}<th>Total</th><th>Dont régimes particuliers</th></tr></thead>
        <tbody>${lignesRepas.map(function (x) { return h`<tr style="cursor:default;"><td><b>${x.lib}</b></td>${x.par.map(function (n) { return h`<td>${n}</td>`; })}<td><b>${x.total}</b></td><td>${x.regimes}</td></tr>`; })}</tbody></table></div>`,
        h`<button class="btn btn-s" data-aller="restauration">Détail des régimes</button>`) },
      avancement: { titre: 'Avancement des dossiers', html: panneau('Avancement des dossiers', 'Nombre de dossiers à chaque étape.', h`<div class="barres">${etapes.map(function (e) {
          var n = st.filter(function (l) { return prefixe(l) === e[0]; }).length;
          return h`<div class="l"><span>${e[1]}</span><div class="b"><i style="width:${Math.round(n / maxE * 100)}%;background:${e[2]};"></i></div><b>${n}</b></div>`;
        })}</div>`) },
      financement: { titre: 'Financement', html: panneau('Financement', 'Mode de prise en charge des stagiaires.', h`<div class="barres">${Object.keys(fin).sort().map(function (k) {
          return h`<div class="l"><span>${k}</span><div class="b"><i style="width:${Math.round(fin[k] / maxF * 100)}%;background:var(--bleu-2);"></i></div><b>${fin[k]}</b></div>`;
        })}${Object.keys(fin).length ? '' : h`<p class="indice">Aucun stagiaire pour le moment.</p>`}</div>`) },
      adhesion: { titre: 'Adhésion', html: panneau('Adhésion', 'Répartition des stagiaires inscrits.', h`<div class="barres">
          <div class="l"><span>Adhérents</span><div class="b"><i style="width:${actifs.length ? Math.round(adh / actifs.length * 100) : 0}%;background:var(--vert);"></i></div><b>${adh}</b></div>
          <div class="l"><span>Non-adhérents</span><div class="b"><i style="width:${actifs.length ? Math.round((actifs.length - adh) / actifs.length * 100) : 0}%;background:var(--orange-acses);"></i></div><b>${actifs.length - adh}</b></div></div>`) },
      etablissements: { titre: 'Établissements représentés', html: panneau('Établissements représentés', Object.keys(etab).length + ' établissements différents.', h`<div class="barres">${topEtab.map(function (k) {
          return h`<div class="l"><span title="${k}" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${k}</span><div class="b"><i style="width:${Math.round(etab[k] / (etab[topEtab[0]] || 1) * 100)}%;background:var(--bleu);"></i></div><b>${etab[k]}</b></div>`;
        })}</div>`) },
      amenagements: { titre: 'Besoins d\'aménagement', html: panneau('Besoins d\'aménagement', 'Données de santé, à ne pas diffuser. Cliquez sur un nom pour ouvrir la fiche.', amenagements.length
          ? h`<ul style="margin:0;padding-left:18px;display:grid;gap:4px;">${amenagements.map(function (l) { return h`<li><button class="lien-nom" data-fiche="${l.ID}">${nomComplet(l)}</button> - ${l.Handicap}</li>`; })}</ul>`
          : h`<p class="indice" style="margin:0;">Aucun besoin signalé.</p>`) },
      presences: { titre: 'Présences', html: panneau('Présences', 'Personnes enregistrées présentes, tous profils.', h`<div class="chiffre" style="border:0;padding:0;"><div class="val">${presentsJ}<small style="font-size:14px;color:var(--texte-2)"> / ${actifs.length + badges.length}</small></div>
          <div class="jauge2"><i style="width:${Math.round(presentsJ / Math.max(1, actifs.length + badges.length) * 100)}%"></i></div><div class="det">personnes arrivées</div></div>`,
          h`<button class="btn btn-s" data-aller="presences">Voir</button>`) },
      rythme: { titre: 'Rythme des inscriptions', large: true, html: panneau('Rythme des inscriptions', 'Nouvelles inscriptions par semaine, sur les 10 dernières semaines.', h`<div style="display:flex;align-items:flex-end;gap:8px;height:110px;">${semaines.map(function (n, i) {
          return h`<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;"><small>${n || ''}</small><div style="width:100%;background:${i === 9 ? 'var(--orange-acses)' : 'var(--bleu-2)'};border-radius:6px 6px 0 0;height:${Math.max(3, Math.round(n / maxS * 80))}px;"></div></div>`;
        })}</div><div class="indice" style="display:flex;justify-content:space-between;"><span>Il y a 10 semaines</span><span>Cette semaine</span></div>`) }
    };
    var ordre = ordreWidgets(Object.keys(W));
    JEF.rendre('#actions-contexte', h`<button class="btn btn-s" id="b-personnaliser">Personnaliser le tableau de bord</button>`);
    JEF.rendre('#vue', h`${aidePage('tableau')}
      <div class="widgets">${ordre.filter(function (w) { return w.visible; }).map(function (w) {
        return h`<div class="widget ${W[w.id].large ? 'large' : ''}" data-widget="${w.id}">${W[w.id].html}</div>`;
      })}</div>
      ${ordre.every(function (w) { return !w.visible; }) ? h`<p class="indice">Tous les widgets sont masqués. Cliquez sur « Personnaliser le tableau de bord ».</p>` : ''}`);
    $$('[data-faire]').forEach(function (b) { b.addEventListener('click', function () { aFaire[Number(b.getAttribute('data-faire'))].go(); }); });
    $$('[data-fiche]').forEach(function (b) { b.addEventListener('click', function () { ouvrirFiche('STAG', b.getAttribute('data-fiche')); }); });
    $$('[data-aller]').forEach(function (b) { b.addEventListener('click', function () { aller(b.getAttribute('data-aller')); }); });
    $$('[data-aller-filtre]').forEach(function (b) { b.addEventListener('click', function () { var x = b.getAttribute('data-aller-filtre').split(':'); filtresPages[x[0]] = x[1]; aller(x[0]); }); });
    $('#b-personnaliser').addEventListener('click', function () { modaleWidgets(W); });
  }

  // ----- Widgets : affichage et ordre, enregistrés pour chaque compte ------------
  function ordreWidgets(ids) {
    var p = (prefs.widgets || []).filter(function (w) { return ids.indexOf(w.id) !== -1; });
    var vus = p.map(function (w) { return w.id; });
    return p.concat(ids.filter(function (id) { return vus.indexOf(id) === -1; }).map(function (id) { return { id: id, visible: true }; }));
  }
  function modaleWidgets(W) {
    var liste = ordreWidgets(Object.keys(W)).map(function (w) { return { id: w.id, visible: w.visible }; });
    function rendre() {
      JEF.rendre('#liste-widgets', liste.map(function (w, i) {
        return h`<li draggable="true" data-i="${i}" class="${w.visible ? '' : 'masque'}"><span class="poignee" aria-hidden="true">⋮⋮</span>
          <label class="case" style="flex:1;"><input type="checkbox" data-vis="${i}" ${brut(w.visible ? 'checked' : '')}> <span>${W[w.id].titre}</span></label>
          <button type="button" class="btn btn-s" data-monter="${i}" aria-label="Monter" ${brut(i === 0 ? 'disabled' : '')}>▲</button>
          <button type="button" class="btn btn-s" data-descendre="${i}" aria-label="Descendre" ${brut(i === liste.length - 1 ? 'disabled' : '')}>▼</button></li>`;
      }));
      $$('[data-vis]').forEach(function (c) { c.addEventListener('change', function () { liste[Number(c.getAttribute('data-vis'))].visible = c.checked; rendre(); }); });
      $$('[data-monter]').forEach(function (b) { b.addEventListener('click', function () { var i = Number(b.getAttribute('data-monter')); liste.splice(i - 1, 0, liste.splice(i, 1)[0]); rendre(); }); });
      $$('[data-descendre]').forEach(function (b) { b.addEventListener('click', function () { var i = Number(b.getAttribute('data-descendre')); liste.splice(i + 1, 0, liste.splice(i, 1)[0]); rendre(); }); });
      var depart = null;
      $$('#liste-widgets li').forEach(function (li) {
        li.addEventListener('dragstart', function (e) { depart = Number(li.getAttribute('data-i')); li.classList.add('glisse'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', String(depart)); } catch (x) { /* rien */ } });
        li.addEventListener('dragend', function () { li.classList.remove('glisse'); });
        li.addEventListener('dragover', function (e) { e.preventDefault(); li.classList.add('cible'); });
        li.addEventListener('dragleave', function () { li.classList.remove('cible'); });
        li.addEventListener('drop', function (e) { e.preventDefault(); var arrivee = Number(li.getAttribute('data-i')); if (depart !== null && depart !== arrivee) { liste.splice(arrivee, 0, liste.splice(depart, 1)[0]); rendre(); } });
      });
    }
    ouvrirModale('Personnaliser le tableau de bord', h`<p class="indice" style="margin:0;">Cochez les widgets à afficher. Glissez une ligne, ou utilisez les flèches, pour changer l'ordre. Le réglage suit votre compte, sur tous vos appareils.</p>
      <ul class="liste-widgets" id="liste-widgets"></ul>`,
    [{ texte: 'Annuler' },
      { texte: 'Tout réafficher', action: function () { liste = Object.keys(W).map(function (id) { return { id: id, visible: true }; }); rendre(); } },
      { texte: 'Enregistrer', classe: 'btn-primaire', action: function (z, b) {
        prefs.widgets = liste;
        ecrireLocal('jef_prefs', prefs);
        var retablir = JEF.attente(b, 'Enregistrement');
        JEF.post('preferences', { data: { op: 'enregistrer', preferences: prefs } }).then(function () { retablir(); fermerModale(); JEF.toast('Tableau de bord enregistré', 'ok'); afficher(); })
          .catch(function (e) { retablir(); fermerModale(); afficher(); JEF.toast('Enregistré sur cet appareil seulement : ' + e.message, 'erreur'); });
      } }]);
    rendre();
  }

  // ======================================================================
  // Stagiaires
  // ======================================================================
  function puces(page, options, defaut) {
    var courant = filtresPages[page] || defaut;
    return h`<div class="barre-filtres" role="group" aria-label="Filtres rapides">${options.map(function (o) {
      return h`<button class="puce-filtre" data-puce="${o[0]}" aria-pressed="${courant === o[0] ? 'true' : 'false'}">${o[1]}<span class="n">${o[2]}</span></button>`;
    })}</div>`;
  }
  function brancherPuces(page, rendre) {
    $$('[data-puce]').forEach(function (b) { b.addEventListener('click', function () { filtresPages[page] = b.getAttribute('data-puce'); rendre(); }); });
  }

  function actionPrincipaleStagiaire(l) {
    var p = prefixe(l);
    if (p === '3') return h`<button class="btn btn-s btn-action" data-op="verifier">Vérifier et valider</button>`;
    if (p === '4') return h`<button class="btn btn-s btn-primaire" data-op="payer">Encaisser</button>`;
    if (p === '1' || p === '2') return h`<button class="btn btn-s" data-op="lien">Relancer</button>`;
    if (p === '8') return h`<button class="btn btn-s" data-op="sortir_attente">Admettre</button>`;
    if (p === '5') return h`<button class="btn btn-s" data-op="badge_pdf">Badge</button>`;
    return h`<button class="btn btn-s" data-op="reactiver">Réactiver</button>`;
  }

  function vueStagiaires() {
    var st = D.stagiaires, maintenant = Date.now();
    var filtres = {
      tous: ['Tous', function () { return true; }],
      actifs: ['Inscrits', actif],
      valider: ['À valider', function (l) { return prefixe(l) === '3'; }],
      attente_sf: ['Document signé attendu', function (l) { return /[12]/.test(prefixe(l)); }],
      relance: ['À relancer', function (l) { return /[12]/.test(prefixe(l)) && maintenant - new Date(l.Date_Inscription) > 10 * 864e5; }],
      encaisser: ['À encaisser', function (l) { return prefixe(l) === '4'; }],
      payes: ['Payés', function (l) { return prefixe(l) === '5'; }],
      attente: ['Liste d\'attente', function (l) { return prefixe(l) === '8'; }],
      annules: ['Annulés', function (l) { return prefixe(l) === '9'; }],
      adh: ['Adhésion à vérifier', function (l) { return actif(l) && l.Adherent_Verifie === 'À vérifier'; }],
      bureau: ['Membres du bureau', function (l) { return JEF.oui(l.Membre_Bureau); }]
    };
    var courant = filtresPages.stagiaires && filtres[filtresPages.stagiaires] ? filtresPages.stagiaires : 'actifs';
    var t = tableau('stag', {
      lignes: st.filter(filtres[courant][1]), triDefaut: 'id', sensDefaut: -1,
      colonnes: [
        { cle: 'nom', titre: 'Stagiaire', val: function (l) { return nomComplet(l); }, tri: function (l) { return normal(l.Nom); },
          rendu: function (l) { return h`<button class="lien-nom" data-op="fiche">${nomComplet(l)}</button> ${JEF.oui(l.Membre_Bureau) ? tag('t-encre nu', 'Bureau') : ''}<div class="sous">${l.Email}</div>`; } },
        { cle: 'id', titre: 'Dossier', val: function (l) { return l.ID; }, rendu: function (l) { return h`<span class="mono">${l.ID}</span><div class="sous">${JEF.date(l.Date_Inscription)}</div>`; } },
        { cle: 'etab', titre: 'Établissement', val: function (l) { return l.Etablissement; }, rendu: function (l) { return h`${l.Etablissement}${l.Adherent_Verifie === 'À vérifier' ? h` ${tag('t-orange nu', 'Adhésion ?')}` : ''}`; } },
        { cle: 'formule', titre: 'Formule', val: function (l) { return l.Typologie + ' ' + l.Montant_Total; }, tri: function (l) { return Number(l.Montant_Total) || 0; },
          rendu: function (l) { return h`${l.Typologie}<div class="sous">${JEF.euros(l.Montant_Total)}${l.Parcours === 'PERSONNEL' ? ' - paie lui-même' : (l.Parcours === 'SERVICE' ? ' - inscrit par le SF' : '')}</div>`; } },
        { cle: 'repas', titre: 'Repas', val: function (l) { return ['JM', 'GALA', 'VM'].filter(function (c) { return JEF.oui(l['Repas_' + c]); }).join(' '); }, rendu: repas3, filtre: false },
        { cle: 'statut', titre: 'Avancement', val: function (l) { return String(l.Statut).slice(3); }, tri: function (l) { return String(l.Statut); }, rendu: tagStatutStagiaire },
        { cle: 'presence', titre: 'Présence', val: function (l) { return String(l.Heures || 0) + ' h'; }, tri: function (l) { return Number(l.Heures) || 0; }, rendu: function (l) { return boutonsPresence(l); }, filtre: false },
        { cle: 'action', titre: 'Action', val: function () { return ''; }, rendu: actionPrincipaleStagiaire, trier: false, filtre: false }
      ],
      clic: function (l) { ouvrirFiche('STAG', l.ID); },
      action: function (op, l, b) { if (op === 'fiche') ouvrirFiche('STAG', l.ID); else if (op === 'verifier') { ouvrirFiche('STAG', l.ID); apercuConvention(l); } else if (op === 'presence') basculerPresence('STAG', l, b); else executer('STAG', l.ID, op, {}, b); },
      vide: 'Aucun dossier dans cette catégorie.'
    });
    JEF.rendre('#vue', h`${aidePage('stagiaires')}
      ${puces('stagiaires', Object.keys(filtres).map(function (k) { return [k, filtres[k][0], st.filter(filtres[k][1]).length]; }), 'actifs')}
      ${t.html}`);
    t.monter();
    brancherPuces('stagiaires', vueStagiaires);
  }

  // ======================================================================
  // Présences et Qualiopi
  // ======================================================================
  function vuePresences() {
    var st = D.stagiaires.filter(function (l) { return /[3458]/.test(prefixe(l)) || Number(l.Heures) > 0; });
    var valides = D.stagiaires.filter(function (l) { return /[45]/.test(prefixe(l)); });
    var t = tableau('presences', {
      lignes: st, triDefaut: 'nom',
      colonnes: [
        { cle: 'nom', titre: 'Stagiaire', val: nomComplet, tri: function (l) { return normal(l.Nom); }, rendu: function (l) { return h`<button class="lien-nom" data-op="fiche">${nomComplet(l)}</button><div class="sous">${l.Etablissement}</div>`; } },
        { cle: 'statut', titre: 'Dossier', val: function (l) { return String(l.Statut).slice(3); }, rendu: tagStatutStagiaire },
        { cle: 'presence', titre: 'Présent', val: function (l) { return estPresent(l) ? 'Présent' : 'Absent'; }, rendu: boutonsPresence, filtre: false },
        { cle: 'heures', titre: 'Heures', val: function (l) { return Number(l.Heures) || 0; }, rendu: function (l) { return h`<b>${l.Heures || 0} h</b>`; }, filtre: false },
        { cle: 'attestation', titre: 'Attestation', val: function (l) { return l.Attestation_Envoyee ? 'envoyée' : 'non'; },
          rendu: function (l) { return l.Attestation_Envoyee ? tag('t-vert', 'Envoyée le ' + JEF.date(l.Attestation_Envoyee)) : (Number(l.Heures) > 0 ? h`<button class="btn btn-s" data-op="attestation">Envoyer</button>` : tag('t-gris', 'Pas de présence')); } }
      ],
      clic: function (l) { ouvrirFiche('STAG', l.ID); },
      action: function (op, l, b) { if (op === 'fiche') ouvrirFiche('STAG', l.ID); else if (op === 'presence') basculerPresence('STAG', l, b); else executer('STAG', l.ID, op, {}, b); },
      vide: 'Aucun stagiaire validé pour le moment.'
    });
    var r = D.reglages;
    JEF.rendre('#vue', h`${aidePage('presences')}
      <div class="chiffres">${(function () { var n = valides.filter(estPresent).length;
        return h`<div class="chiffre"><div class="lib">Présents</div><div class="val">${n}<small style="font-size:14px;color:var(--texte-2)"> / ${valides.length}</small></div>
          <div class="jauge2"><i style="width:${valides.length ? Math.round(n / valides.length * 100) : 0}%"></i></div><div class="det">stagiaires validés</div></div>
          <div class="chiffre"><div class="lib">Absents</div><div class="val">${valides.length - n}</div><div class="det">pas encore arrivés ou non scannés</div></div>`; })()}
        <div class="chiffre"><div class="lib">Attestations envoyées</div><div class="val">${D.stagiaires.filter(function (l) { return l.Attestation_Envoyee; }).length}</div><div class="det">Envoi automatique le ${JEF.date(String(r.dateAttestations).replace(' ', 'T'), true) || '-'}</div></div></div>
      ${panneau('Émargement', 'Corrigez ici une présence oubliée par le scanner. Chaque modification est inscrite au journal.', t.html,
        h`<button class="btn btn-s" data-lancer="feuille">Générer la feuille de présence</button><button class="btn btn-s btn-action" data-lancer="attestations">Envoyer les attestations maintenant</button>`)}
      ${panneauReglages('presences', 'Réglages des présences et attestations', 'Réservé aux administrateurs. Enregistré aussitôt, et visible aussi dans l\'onglet Réglages.',
        ['Scan_Unique', 'Date_Envoi_Attestations', 'URL_Questionnaire_Satisfaction', 'Duree_Formation_Heures', 'Signataire_Attestation'])}`);
    t.monter();
    brancherLancer();
    monterPanneauxReglages();
  }

  // ----- Réglages affichés dans une autre page (administrateurs seulement) ---------
  function panneauReglages(id, titre, indice, cles) {
    if (!estAdmin()) return '';
    return h`<section class="panneau" data-reglages-panneau="${id}" data-cles="${cles.join(',')}"><div class="panneau-tete"><div><h3>${titre}</h3><p class="indice">${indice}</p></div></div>
      <div class="chargement"><span class="rotation"></span>Chargement</div></section>`;
  }
  function monterPanneauxReglages() {
    var zones = $$('[data-reglages-panneau]');
    if (!zones.length) return;
    if (!reglages) {
      JEF.post('admin_reglages').then(function (r) { reglages = r.sections; monterPanneauxReglages(); }).catch(function (e) { JEF.toast(e.message, 'erreur'); });
      return;
    }
    var defs = {};
    reglages.forEach(function (sec) { sec.reglages.forEach(function (r) { defs[r.cle] = r; }); });
    zones.forEach(function (z) {
      var cles = z.getAttribute('data-cles').split(',').filter(function (c) { return defs[c]; });
      var tete = $('.panneau-tete', z).outerHTML;
      JEF.rendre(z, h`${brut(tete)}<form novalidate>${cles.map(function (c) { return champReglage(defs[c]); })}
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:10px;"><button type="button" class="btn btn-s" data-pr-annuler disabled>Annuler</button><button type="submit" class="btn btn-s" data-pr-enregistrer disabled>Enregistrer</button></div></form>`);
      var form = $('form', z), initial = JSON.stringify(lireValeursReglages(form));
      var maj = function () {
        var sale = JSON.stringify(lireValeursReglages(form)) !== initial;
        $('[data-pr-enregistrer]', z).disabled = !sale; $('[data-pr-annuler]', z).disabled = !sale;
        $('[data-pr-enregistrer]', z).className = 'btn btn-s ' + (sale ? 'btn-action' : '');
      };
      form.addEventListener('input', maj);
      form.addEventListener('change', function (e) { if (e.target.matches('.interrupteur input')) e.target.nextElementSibling.textContent = e.target.checked ? 'Oui' : 'Non'; maj(); });
      $('[data-pr-annuler]', z).addEventListener('click', function () { monterPanneauxReglages(); });
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var envoyer = function (conf) {
          var b = $('[data-pr-enregistrer]', z), retablir = JEF.attente(b, 'Enregistrement');
          JEF.post('admin_reglages_maj', { data: { valeurs: changements(lireValeursReglages(form), JSON.parse(initial)), confirmer: conf } }).then(function (r) {
            retablir(); JEF.toast(r.modifies.length ? r.modifies.length + ' réglage(s) enregistré(s)' : 'Aucun changement', 'ok');
            (r.avertissements || []).forEach(function (a) { JEF.toast(a); });
            reglages = null; charger(true);
          }).catch(function (err) {
            retablir(); maj();
            if (err.code === 'confirmation') confirmer('Réglage sensible', err.message, 'Confirmer', true).then(function (ok) { if (ok) envoyer(true); });
            else JEF.toast(err.message, 'erreur');
          });
        };
        envoyer(false);
      });
    });
  }

  function brancherLancer() {
    $$('[data-lancer]').forEach(function (b) {
      b.addEventListener('click', function () {
        var op = b.getAttribute('data-lancer');
        var go = function () {
          var fenetre = op === 'feuille' ? preparerFenetre('Préparation de la feuille de présence') : null;
          var retablir = JEF.attente(b, 'En cours');
          JEF.post('admin_lancer', { data: { op: op } }, { delai: 360000 }).then(function (rep) {
            retablir();
            if (rep.pdfUrl && fenetre) fenetre.location.href = rep.pdfUrl;
            var msg = op === 'attestations' ? rep.envoyees + ' attestation(s) envoyée(s), ' + rep.restantes + ' restante(s) (la suite part seule)'
              : op === 'rappels' ? rep.envoyes + ' rappel(s) envoyé(s), ' + rep.restants + ' restant(s)'
              : op === 'feuille' ? 'Feuille de présence créée dans Drive' : [].concat(rep.resultat || 'Terminé').join(' - ');
            JEF.toast(msg, 'ok'); charger(true);
          }).catch(function (e) { retablir(); if (fenetre) fenetre.close(); JEF.toast(e.message, 'erreur'); });
        };
        var textes = {
          attestations: ['Envoyer les attestations', 'Chaque stagiaire présent qui n\'a pas encore son attestation la reçoit maintenant, avec les heures suivies. La feuille de présence est générée en même temps.'],
          rappels: ['Envoyer les rappels', 'Chaque participant validé qui n\'a pas encore reçu le rappel le reçoit maintenant, avec son badge.'],
          planifier: ['Programmer les envois', 'Le rappel et les attestations seront envoyés seuls aux dates des réglages.']
        };
        if (textes[op]) confirmer(textes[op][0], textes[op][1], 'Confirmer', false).then(function (ok) { if (ok) go(); });
        else go();
      });
    });
  }

  // ======================================================================
  // Entreprises partenaires
  // ======================================================================
  function vueEntreprises() {
    var ents = D.entreprises;
    var exposants = D.badges.filter(function (b) { return b.Profil === 'EXPOSANT' && actifBadge(b); });
    var filtres = {
      toutes: ['Toutes', function (e) { return entrepriseActive(e); }],
      sans: ['Sans représentant', function (e) { return entrepriseActive(e) && !e.Pass_Total; }],
      envoyer: ['Badges à envoyer', function (e) { return exposants.some(function (b) { return b.Entreprise_ID === e.ID && b.Email && !b.Badge_Envoye; }); }],
      supp: ['Pass supplémentaires', function (e) { return exposants.some(function (b) { return b.Entreprise_ID === e.ID && Number(b.Montant) > 0; }); }],
      annulees: ['Annulées', function (e) { return !entrepriseActive(e); }]
    };
    var courant = filtresPages.entreprises && filtres[filtresPages.entreprises] ? filtresPages.entreprises : 'toutes';
    var t = tableau('ent', {
      lignes: ents.filter(filtres[courant][1]), triDefaut: 'nom',
      colonnes: [
        { cle: 'nom', titre: 'Entreprise partenaire', val: function (e) { return e.Nom; }, rendu: function (e) { return h`<button class="lien-nom" data-op="fiche">${e.Nom}</button><div class="sous">${e.ID}</div>`; } },
        { cle: 'emplacement', titre: 'Emplacement exposant', val: function (e) { return e.Emplacement || ''; } },
        { cle: 'contact', titre: 'Contact', val: function (e) { return (e.Contact || '') + ' ' + (e.Email_Contact || ''); }, rendu: function (e) { return h`${e.Contact || '-'}<div class="sous">${e.Email_Contact || ''}</div>`; } },
        { cle: 'pass', titre: 'Pass inclus', val: function (e) { return e.Pass_Inclus + '/' + e.Quota; }, tri: function (e) { return e.Pass_Inclus; },
          rendu: function (e) { return tag(e.Pass_Inclus >= e.Quota ? 't-vert' : 't-gris', e.Pass_Inclus + ' sur ' + e.Quota); }, filtre: false },
        { cle: 'badges', titre: 'Représentants', val: function (e) { return e.Pass_Total; }, rendu: function (e) {
          var supp = e.Pass_Total - e.Pass_Inclus;
          return h`<b>${e.Pass_Total}</b>${supp > 0 ? h` ${tag('t-orange nu', supp + ' supp.')}` : ''}<div class="sous">${e.Badges_Envoyes} badge(s) envoyé(s)</div>`;
        }, filtre: false },
        { cle: 'actions', titre: 'Actions', val: function () { return ''; }, trier: false, filtre: false,
          rendu: function (e) { return entrepriseActive(e) ? h`<button class="btn btn-s btn-primaire" data-op="ajouter">Ajouter un représentant</button>` : tag('t-rouge', 'Annulée'); } }
      ],
      clic: function (e) { ouvrirFiche('ENT', e.ID); },
      action: function (op, e) { if (op === 'ajouter') modaleRepresentant(e); else ouvrirFiche('ENT', e.ID); },
      vide: ents.length ? 'Aucune entreprise dans cette catégorie.' : 'Aucune entreprise partenaire. Créez-en une ou importez votre liste.'
    });
    JEF.rendre('#vue', h`${aidePage('entreprises')}
      ${panneau('Entreprises partenaires exposantes', D.entreprises.filter(entrepriseActive).length + ' entreprises, ' + exposants.length + ' badges exposants. Pass inclus par défaut ' + D.reglages.quota + ', pass supplémentaire ' + JEF.euros(D.reglages.tarifPassSupp) + '.',
        h`${puces('entreprises', Object.keys(filtres).map(function (k) { return [k, filtres[k][0], ents.filter(filtres[k][1]).length]; }), 'toutes')}${t.html}`,
        h`<button class="btn btn-s btn-primaire" id="b-nouvelle-ent">Nouvelle entreprise</button><button class="btn btn-s" id="b-import">Importer en masse</button>`)}`);
    t.monter();
    brancherPuces('entreprises', vueEntreprises);
    $('#b-nouvelle-ent').addEventListener('click', function () { modaleEntreprise(null); });
    $('#b-import').addEventListener('click', function () { modaleImport('entreprises'); });
  }

  function modaleEntreprise(e) {
    ouvrirModale(e ? 'Modifier ' + e.Nom : 'Nouvelle entreprise partenaire', h`
      <p class="indice" style="margin:0;">Seul le nom est obligatoire. Les représentants s'ajoutent ensuite dans la fiche de l'entreprise.</p>
      <div class="champ"><label class="obligatoire" for="e-nom">Entreprise</label><input id="e-nom" name="nom" type="text" required value="${e ? e.Nom : ''}"></div>
      <div class="grille g2">
        <div class="champ"><label for="e-contact">Contact</label><input id="e-contact" name="contact" type="text" value="${e ? e.Contact || '' : ''}"></div>
        <div class="champ"><label for="e-email">Email du contact</label><input id="e-email" name="email" type="email" value="${e ? e.Email_Contact || '' : ''}"></div>
        <div class="champ"><label for="e-tel">Téléphone du contact</label><input id="e-tel" name="telephone" type="tel" value="${e ? e.Telephone_Contact || '' : ''}"></div>
        <div class="champ"><label for="e-empl">Emplacement exposant</label><input id="e-empl" name="emplacement" type="text" placeholder="Ex. Exposant 12" value="${e ? e.Emplacement || '' : ''}"></div>
        <div class="champ"><label for="e-quota">Pass inclus</label><input id="e-quota" name="quota" type="number" min="0" max="20" placeholder="${D.reglages.quota} par défaut" value="${e && e.Quota_Gratuit !== '' && e.Quota_Gratuit !== undefined ? e.Quota_Gratuit : ''}"></div>
      </div>
      <div class="champ"><label for="e-notes">Notes internes</label><input id="e-notes" name="notes" type="text" value="${e ? e.Notes || '' : ''}"></div>`,
    [{ texte: 'Annuler' }, { texte: e ? 'Enregistrer' : 'Créer l\'entreprise', classe: 'btn-primaire', action: function (zone, btn) {
      if (!JEF.valider(zone)) return;
      var d = JEF.lireFormulaire(zone);
      d.op = e ? 'modifier' : 'creer'; if (e) d.id = e.ID;
      var retablir = JEF.attente(btn, 'Enregistrement');
      JEF.post('admin_entreprise', { data: d }).then(function (r) {
        fermerModale(); JEF.toast(e ? 'Entreprise modifiée' : 'Entreprise créée', 'ok');
        charger(true).then(function () { if (!e && r.id) ouvrirFiche('ENT', r.id); });
      }).catch(function (err) { retablir(); JEF.toast(err.message, 'erreur'); });
    } }]);
  }

  function champsRepresentant(prefixeNom) {
    return h`<div class="grille g2">
      <div class="champ"><label class="obligatoire" for="${prefixeNom}prenom">Prénom</label><input id="${prefixeNom}prenom" name="prenom" type="text" required></div>
      <div class="champ"><label class="obligatoire" for="${prefixeNom}nom">Nom</label><input id="${prefixeNom}nom" name="nom" type="text" required></div>
      <div class="champ"><label for="${prefixeNom}fonction">Fonction</label><input id="${prefixeNom}fonction" name="fonction" type="text"></div>
      <div class="champ"><label for="${prefixeNom}email">Email</label><input id="${prefixeNom}email" name="email" type="email"></div>
      <div class="champ"><label for="${prefixeNom}tel">Téléphone</label><input id="${prefixeNom}tel" name="telephone" type="tel"></div>
    </div>
    <fieldset class="champ"><legend class="legende">Repas compris avec le pass</legend>${casesRepas('repas_', null, true)}</fieldset>
    <div class="champ"><label for="${prefixeNom}regime">Régime alimentaire</label><input id="${prefixeNom}regime" name="regime" type="text" placeholder="Standard"></div>`;
  }

  function modaleRepresentant(e) {
    var restant = Math.max(0, e.Quota - e.Pass_Inclus);
    ouvrirModale('Ajouter un représentant - ' + e.Nom, h`
      <div class="bandeau ${restant ? 'b-gris' : 'b-orange'}"><span class="texte">${restant ? 'Pass inclus : il en reste ' + restant + ' sur ' + e.Quota + '.' : 'Les ' + e.Quota + ' pass inclus sont utilisés : ce représentant sera un pass supplémentaire à ' + JEF.euros(D.reglages.tarifPassSupp) + ', à facturer.'}</span></div>
      ${champsRepresentant('r-')}
      <label class="case"><input type="checkbox" name="envoyer" ${brut(D.reglages.badgeExposantAuto ? 'checked' : '')}> <span>Envoyer le badge par email tout de suite</span></label>`,
    [{ texte: 'Annuler' }, { texte: 'Ajouter', classe: 'btn-primaire', action: function (zone, btn) {
      if (!JEF.valider(zone)) return;
      var d = JEF.lireFormulaire(zone);
      d.profil = 'EXPOSANT'; d.entrepriseId = e.ID;
      d.repas = {}; Object.keys(D.repas).forEach(function (c) { d.repas[c] = d['repas_' + c]; });
      var retablir = JEF.attente(btn, 'Ajout');
      JEF.post('admin_badge', { data: d }).then(function (r) {
        fermerModale();
        JEF.toast(d.prenom + ' ' + d.nom + ' ajouté(e), ' + (r.typePass === 'Inclus' ? 'pass inclus' : 'pass supplémentaire à facturer') + (r.envoye ? ', badge envoyé' : ''), 'ok');
        charger(true);
      }).catch(function (err) { retablir(); JEF.toast(err.message, 'erreur'); });
    } }]);
  }

  // ----- Import en masse (CSV ou copier-coller depuis Excel) ---------------
  var CHAMPS_IMPORT = {
    entreprises: [['nom', ['entreprise', 'entreprise partenaire', 'societe', 'nom', 'raison sociale']], ['contact', ['contact', 'nom du contact', 'interlocuteur']],
      ['email', ['email', 'e mail', 'mail', 'email du contact']], ['telephone', ['telephone', 'tel', 'telephone du contact']],
      ['emplacement', ['emplacement', 'emplacement exposant', 'stand', 'numero']], ['quota', ['pass inclus', 'quota', 'nombre de pass']], ['notes', ['notes', 'remarques', 'commentaire']]],
    representants: [['entrepriseId', ['id entreprise', 'identifiant entreprise', 'id']], ['entreprise', ['entreprise', 'entreprise partenaire', 'societe']], ['emplacement', ['emplacement', 'emplacement exposant']],
      ['civilite', ['civilite']], ['nom', ['nom']], ['prenom', ['prenom']], ['fonction', ['fonction', 'poste']], ['email', ['email', 'e mail', 'mail']], ['telephone', ['telephone', 'tel']],
      ['repasJM', ['repas 1', 'jeudi midi', 'dejeuner du jeudi', 'dejeuner jeudi']], ['repasGALA', ['repas 2', 'gala', 'soiree de gala']], ['repasVM', ['repas 3', 'vendredi midi', 'dejeuner du vendredi', 'dejeuner vendredi']],
      ['regime', ['regime', 'regime alimentaire', 'allergies']]]
  };
  function enteteNormal(s) { return normal(s).replace(/[^a-z0-9]+/g, ' ').trim(); }
  function analyserCSV(texte) {
    texte = texte.replace(/^﻿/, '');
    var premiere = texte.split(/\r?\n/)[0] || '';
    var sep = [';', '\t', ','].sort(function (a, b) { return premiere.split(b).length - premiere.split(a).length; })[0];
    var lignes = [], ligne = [], champ = '', guillemets = false;
    for (var i = 0; i < texte.length; i++) {
      var c = texte[i];
      if (guillemets) {
        if (c === '"' && texte[i + 1] === '"') { champ += '"'; i++; }
        else if (c === '"') guillemets = false;
        else champ += c;
      } else if (c === '"') guillemets = true;
      else if (c === sep) { ligne.push(champ); champ = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && texte[i + 1] === '\n') i++; ligne.push(champ); lignes.push(ligne); ligne = []; champ = ''; }
      else champ += c;
    }
    if (champ !== '' || ligne.length) { ligne.push(champ); lignes.push(ligne); }
    return lignes.filter(function (l) { return l.some(function (x) { return String(x).trim() !== ''; }); });
  }
  function versObjets(lignes, type) {
    if (!lignes.length) return { objets: [], inconnues: [] };
    var entetes = lignes[0].map(enteteNormal);
    var champs = CHAMPS_IMPORT[type];
    if (type === 'representants') {
      // Les colonnes de repas portent les libellés des réglages.
      champs = champs.map(function (c) {
        var code = { repasJM: 'JM', repasGALA: 'GALA', repasVM: 'VM' }[c[0]];
        return code ? [c[0], c[1].concat([enteteNormal(D.repas[code].libelle)])] : c;
      });
    }
    var correspondance = entetes.map(function (e) {
      var trouve = champs.filter(function (c) { return c[1].indexOf(e) !== -1; })[0];
      return trouve ? trouve[0] : null;
    });
    var inconnues = lignes[0].filter(function (x, i) { return !correspondance[i] && String(x).trim(); });
    var objets = lignes.slice(1).map(function (l) {
      var o = {};
      correspondance.forEach(function (cle, i) { if (cle) o[cle] = String(l[i] === undefined ? '' : l[i]).trim(); });
      return o;
    });
    return { objets: objets, inconnues: inconnues, reconnues: correspondance.filter(Boolean) };
  }
  function lireFichierTexte(fichier) {
    return fichier.arrayBuffer().then(function (buf) {
      try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); }
      catch (e) { return new TextDecoder('windows-1252').decode(buf); }
    });
  }
  function csvDepuis(lignes) {
    return '﻿' + lignes.map(function (l) {
      return l.map(function (v) { var s = String(v === undefined || v === null ? '' : v); if (/^[=+\-@]/.test(s)) s = "'" + s; return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(';');
    }).join('\r\n');
  }
  function modeleEntreprises() {
    JEF.telecharger('modele_entreprises_partenaires.csv', csvDepuis([
      ['Entreprise', 'Contact', 'Email', 'Téléphone', 'Emplacement exposant', 'Pass inclus', 'Notes'],
      ['Exemple Sécurité SA', 'Marie Dupont', 'marie.dupont@exemple.fr', '06 00 00 00 00', 'Exposant 12', '2', 'Ligne d\'exemple, à supprimer'],
      ['Exemple Incendie', '', '', '', '', '', 'Seul le nom est obligatoire']
    ]));
  }
  function feuilleRepresentants() {
    var lib = D.repas;
    var lignes = [['ID entreprise', 'Entreprise', 'Emplacement exposant', 'Nom', 'Prénom', 'Fonction', 'Email', 'Téléphone',
      lib.JM.libelle, lib.GALA.libelle, lib.VM.libelle, 'Régime alimentaire']];
    D.entreprises.filter(entrepriseActive).sort(function (a, b) { return String(a.Nom).localeCompare(String(b.Nom), 'fr'); }).forEach(function (e) {
      var reps = D.badges.filter(function (b) { return b.Entreprise_ID === e.ID && actifBadge(b); });
      reps.forEach(function (b) {
        lignes.push([e.ID, e.Nom, e.Emplacement || '', b.Nom, b.Prenom, b.Fonction, b.Email, b.Telephone,
          JEF.oui(b.Repas_JM) ? 'OUI' : 'NON', JEF.oui(b.Repas_GALA) ? 'OUI' : 'NON', JEF.oui(b.Repas_VM) ? 'OUI' : 'NON', b.Regime]);
      });
      var vides = Math.max(1, e.Quota - e.Pass_Inclus);
      for (var i = 0; i < vides; i++) lignes.push([e.ID, e.Nom, e.Emplacement || '', '', '', '', '', '', 'OUI', 'OUI', 'OUI', '']);
    });
    JEF.telecharger('feuille_representants_a_completer.csv', csvDepuis(lignes));
  }

  function modaleImport(onglet) {
    var etat = { type: onglet, objets: [], verdicts: null };
    var TEXTES = {
      entreprises: { etapes: ['Téléchargez le modèle et remplissez une ligne par entreprise, dans Excel ou Google Sheets.', 'Enregistrez au format CSV, ou copiez directement les lignes avec leurs titres.', 'Déposez le fichier ou collez les lignes, puis vérifiez. Rien n\'est enregistré avant votre confirmation.'],
        bouton: 'Télécharger le modèle', fn: modeleEntreprises },
      representants: { etapes: ['Téléchargez la feuille à compléter : une ligne par pass inclus restant de chaque entreprise, déjà remplie avec l\'entreprise. Les représentants déjà inscrits y figurent aussi, ils ne seront pas recréés.', 'Complétez nom, prénom, fonction, email et repas (OUI ou NON). Ajoutez des lignes pour des pass supplémentaires, laissez vides les lignes inutiles.', 'Déposez le fichier ou collez les lignes, puis vérifiez.'],
        bouton: 'Télécharger la feuille à compléter', fn: feuilleRepresentants }
    };
    function rendre() {
      var tx = TEXTES[etat.type];
      var etiquettes = { nouvelle: ['t-vert', 'Nouvelle'], maj: ['t-bleu', 'Mise à jour'], nouveau: ['t-vert', 'À créer'], existe: ['t-gris', 'Déjà inscrit'], doublon: ['t-gris', 'Doublon ignoré'], erreur: ['t-rouge', 'Erreur'] };
      var aImporter = etat.verdicts ? etat.verdicts.filter(function (v) { return v.etat === 'nouvelle' || v.etat === 'maj' || v.etat === 'nouveau'; }).length : 0;
      JEF.rendre('#modale-corps', h`
        <div class="onglets" role="tablist">
          <button type="button" role="tab" data-onglet="entreprises" aria-selected="${etat.type === 'entreprises'}">1. Les entreprises</button>
          <button type="button" role="tab" data-onglet="representants" aria-selected="${etat.type === 'representants'}">2. Les représentants</button>
        </div>
        <ol class="etapes-import">${tx.etapes.map(function (e) { return h`<li>${e}</li>`; })}</ol>
        <div><button type="button" class="btn btn-s" id="i-modele">${tx.bouton}</button></div>
        <div class="grille g2">
          <div class="champ"><label for="i-fichier">Fichier CSV</label><input type="file" id="i-fichier" accept=".csv,.txt,text/csv"></div>
          <div class="champ"><label for="i-coller">Ou collez les lignes copiées depuis Excel</label><textarea id="i-coller" style="min-height:70px;" placeholder="Copiez les lignes, titres compris, puis collez ici"></textarea></div>
        </div>
        ${etat.type === 'representants' ? h`<label class="case"><input type="checkbox" id="i-envoyer"> <span>Envoyer les badges par email juste après l'import (représentants qui ont un email)</span></label>` : ''}
        <div id="i-resultat">${etat.verdicts ? h`
          <div class="bandeau ${aImporter ? 'b-gris' : 'b-orange'}"><span class="texte"><b>${aImporter}</b> ligne(s) prête(s) à importer sur ${etat.verdicts.length}.
            ${etat.inconnues && etat.inconnues.length ? 'Colonnes ignorées : ' + etat.inconnues.join(', ') + '.' : ''}</span></div>
          <div class="table-defile" style="max-height:260px;"><table class="tab"><thead><tr><th>Ligne</th><th>${etat.type === 'entreprises' ? 'Entreprise' : 'Représentant'}</th>${etat.type === 'representants' ? h`<th>Entreprise</th>` : ''}<th>Résultat</th><th>Détail</th></tr></thead>
          <tbody>${etat.verdicts.map(function (v) { var e = etiquettes[v.etat] || ['t-gris', v.etat]; return h`<tr style="cursor:default;"><td>${v.ligne + 1}</td><td>${v.nom}</td>${etat.type === 'representants' ? h`<td>${v.entreprise}</td>` : ''}<td>${tag(e[0], e[1])}</td><td class="sous">${v.message || ''}</td></tr>`; })}</tbody></table></div>` : ''}</div>`);
      $$('[data-onglet]').forEach(function (b) { b.addEventListener('click', function () { etat.type = b.getAttribute('data-onglet'); etat.verdicts = null; etat.objets = []; rendre(); }); });
      $('#i-modele').addEventListener('click', tx.fn);
      $('#i-fichier').addEventListener('change', function () { var f = this.files[0]; if (f) lireFichierTexte(f).then(function (t) { $('#i-coller').value = t; }); });
      var bv = $('#modale [data-b="1"]'), bi = $('#modale [data-b="2"]');
      if (bi) { bi.disabled = !aImporter; bi.textContent = aImporter ? 'Importer ' + aImporter + ' ligne(s)' : 'Importer'; bi.className = 'btn ' + (aImporter ? 'btn-action' : ''); }
      if (bv) bv.className = 'btn ' + (etat.verdicts ? '' : 'btn-primaire');
    }
    function verifier(btn) {
      var texte = $('#i-coller').value;
      if (!texte.trim()) { JEF.toast('Déposez un fichier ou collez des lignes.', 'erreur'); return; }
      var r = versObjets(analyserCSV(texte), etat.type);
      var obligatoire = etat.type === 'entreprises' ? 'nom' : 'nom';
      if (r.reconnues.indexOf(obligatoire) === -1) { JEF.toast('Colonne « ' + (etat.type === 'entreprises' ? 'Entreprise' : 'Nom') + ' » introuvable : gardez la ligne des titres du modèle.', 'erreur'); return; }
      etat.objets = r.objets; etat.inconnues = r.inconnues;
      var retablir = JEF.attente(btn, 'Vérification');
      JEF.post('admin_entreprise', { data: { op: etat.type === 'entreprises' ? 'import' : 'import_representants', apercu: true, lignes: r.objets } }).then(function (rep) {
        retablir(); etat.verdicts = rep.verdicts; rendre();
      }).catch(function (e) { retablir(); JEF.toast(e.message, 'erreur'); });
    }
    function importer(btn) {
      var envoyer = $('#i-envoyer') ? $('#i-envoyer').checked : false;
      var retablir = JEF.attente(btn, 'Import en cours');
      JEF.post('admin_entreprise', { data: { op: etat.type === 'entreprises' ? 'import' : 'import_representants', lignes: etat.objets, envoyer: envoyer } }, { delai: 360000 }).then(function (rep) {
        fermerModale();
        JEF.toast(etat.type === 'entreprises' ? rep.crees + ' entreprise(s) créée(s), ' + rep.majs + ' mise(s) à jour'
          : rep.crees + ' badge(s) créé(s)' + (rep.supplementaires ? ', dont ' + rep.supplementaires + ' pass supplémentaire(s) à facturer' : '') + (envoyer ? ', ' + rep.envoyes + ' envoyé(s)' : ''), 'ok');
        charger(true);
      }).catch(function (e) { retablir(); JEF.toast(e.message, 'erreur'); });
    }
    ouvrirModale('Importer en masse', h`<div></div>`, [{ texte: 'Fermer' }, { texte: 'Vérifier', classe: 'btn-primaire', action: function (z, b) { verifier(b); } },
      { texte: 'Importer', action: function (z, b) { importer(b); } }], 'large');
    rendre();
  }

  function casesRepas(prefixeNom, valeurs, tousCoches) {
    return h`<div class="choix c3">${Object.keys(D.repas).map(function (c) {
      var coche = valeurs ? JEF.oui(valeurs['Repas_' + c]) : !!tousCoches;
      return h`<label class="option puce"><input type="checkbox" name="${prefixeNom + c}" ${brut(coche ? 'checked' : '')}><span>${D.repas[c].libelle}</span></label>`;
    })}</div>`;
  }

  // ======================================================================
  // Restauration
  // ======================================================================
  function vueRestauration() {
    var personnes = D.stagiaires.filter(actif).map(function (l) { return { l: l, p: 'Stagiaires' }; })
      .concat(D.badges.filter(actifBadge).map(function (b) { return { l: b, p: b.Profil === 'EXPOSANT' ? 'Exposants' : (b.Profil === 'VISITEUR' ? 'Visiteurs' : 'Invités et intervenants') }; }));
    var codes = Object.keys(D.repas), regimes = {}, profils = {}, totaux = {};
    codes.forEach(function (c) { totaux[c] = 0; });
    personnes.forEach(function (x) {
      var r = String(x.l.Regime || '').trim() || 'Standard';
      codes.forEach(function (c) {
        if (!JEF.oui(x.l['Repas_' + c])) return;
        totaux[c]++;
        regimes[r] = regimes[r] || {}; regimes[r][c] = (regimes[r][c] || 0) + 1;
        profils[x.p] = profils[x.p] || {}; profils[x.p][c] = (profils[x.p][c] || 0) + 1;
      });
    });
    function matrice(objet) {
      return h`<div class="table-defile" style="max-height:none;"><table class="tab"><thead><tr><th></th>${codes.map(function (c) { return h`<th>${D.repas[c].libelle}</th>`; })}</tr></thead>
        <tbody>${Object.keys(objet).sort().map(function (k) { return h`<tr style="cursor:default;"><td><b>${k}</b></td>${codes.map(function (c) { return h`<td>${objet[k][c] || ''}</td>`; })}</tr>`; })}
        <tr style="cursor:default;"><td><b>Total</b></td>${codes.map(function (c) { return h`<td><b>${totaux[c]}</b></td>`; })}</tr></tbody></table></div>`;
    }
    JEF.rendre('#vue', h`${aidePage('restauration')}
      <div class="chiffres">${codes.map(function (c) { return h`<div class="chiffre"><div class="lib">${D.repas[c].libelle}</div><div class="val">${totaux[c]}</div><div class="det">couverts, prix stagiaire ${JEF.euros(D.repas[c].tarif)}</div></div>`; })}</div>
      <div class="grille2">
        ${panneau('Par profil', 'Qui mange à chaque repas.', matrice(profils))}
        ${panneau('Par régime alimentaire', 'À transmettre au traiteur. L\'export ne contient aucun nom.', matrice(regimes), h`<button class="btn btn-s" data-export-direct="traiteur">Exporter pour le traiteur</button>`)}
      </div>`);
    $$('[data-export-direct]').forEach(function (b) { b.addEventListener('click', function () { exporter(b.getAttribute('data-export-direct')); }); });
  }

  // ======================================================================
  // Accueil jour J
  // ======================================================================
  function vueJourJ() {
    var tous = D.stagiaires.filter(actif).concat(D.badges.filter(actifBadge));
    var r = D.reglages;
    JEF.rendre('#vue', h`${aidePage('jourj')}
      <div class="chiffres">${(function () { var n = tous.filter(estPresent).length;
        return h`<div class="chiffre"><div class="lib">Personnes présentes</div><div class="val">${n}<small style="font-size:14px;color:var(--texte-2)"> / ${tous.length}</small></div><div class="jauge2"><i style="width:${tous.length ? Math.round(n / tous.length * 100) : 0}%"></i></div><div class="det">tous profils</div></div>
          <div class="chiffre"><div class="lib">Inscriptions sur place</div><div class="val">${D.stagiaires.filter(function (l) { return l.Parcours === 'SUR_PLACE'; }).length + D.badges.filter(function (b) { return /sur place/i.test(b.Notes || ''); }).length}</div><div class="det"><button class="btn btn-s btn-action" data-sur-place>+ Inscription sur place</button></div></div>`; })()}</div>
      <div class="grille2">
        ${panneau('Scanner de l\'accueil', 'Téléphone ou PC avec douchette. Tous les membres du bureau peuvent s\'y connecter.',
          h`<ol class="etapes-import"><li>Ouvrez le scanner sur chaque poste d'accueil.</li><li>Mode Accueil : scannez le QR code à l'arrivée. Écran vert, présence enregistrée pour toute la formation et repas affichés. Orange, déjà enregistré. Rouge, badge refusé.</li><li>Mode Vérifier : le scan ouvre la fiche de la personne, avec ses repas, et permet de renvoyer le badge ou l'attestation.</li></ol>`,
          h`<a class="btn btn-s btn-primaire" href="scanner.html" target="_blank" rel="noopener">Ouvrir le scanner</a>`)}
        ${panneau('Régie et projection', 'Sur l\'ordinateur du vidéoprojecteur. S\'installe comme une application.',
          h`<ol class="etapes-import"><li>La régie affiche la séquence en cours, la suivante et le temps restant, d'après le Programme.</li><li>Elle lance les animations et ouvre l'écran de projection dans une seconde fenêtre, à glisser sur le vidéoprojecteur.</li><li>Les PowerPoint restent dans PowerPoint, en mode Présentateur. On bascule avec Alt + Tab.</li></ol>`,
          h`<a class="btn btn-s btn-primaire" href="regie.html" target="_blank" rel="noopener">Ouvrir la régie</a>`)}
        ${panneau('Envois avant et après', 'Programmés aux dates des réglages.', h`<dl class="infos"><dt>Rappel avec badge</dt><dd>${r.dateRappel || '-'}</dd><dt>Attestations</dt><dd>${r.dateAttestations || '-'}</dd><dt>Emails restants aujourd'hui</dt><dd>${r.quotaEmails}</dd></dl>`,
          h`<button class="btn btn-s" data-lancer="planifier">Programmer</button><button class="btn btn-s" data-lancer="rappels">Envoyer les rappels maintenant</button>`)}
        ${panneau('Plan de secours', 'En cas de coupure du réseau.', h`<ul style="margin:0;padding-left:18px;display:grid;gap:4px;">
          <li>Le scanner continue sans réseau et envoie les scans au retour de la connexion.</li>
          <li>La veille, exportez la liste des participants (bouton Exporter) sur le PC de l'accueil.</li>
          <li>Imprimez quelques badges vierges pour les arrivées de dernière minute.</li>
          <li>Une présence oubliée se rattrape ensuite dans Présences et Qualiopi.</li></ul>`, h`<button class="btn btn-s" data-export-direct="participants">Exporter les participants</button>`)}
      </div>`);
    brancherLancer();
    $$('[data-export-direct]').forEach(function (b) { b.addEventListener('click', function () { exporter(b.getAttribute('data-export-direct')); }); });
  }

  // ======================================================================
  // Portail des cinq espaces
  // ======================================================================
  function vuePortail() {
    var st = D.stagiaires, badges = D.badges.filter(actifBadge), tous = st.filter(actif).concat(badges);
    var aValider = st.filter(function (l) { return prefixe(l) === '3'; }).length, aEncaisser = st.filter(function (l) { return prefixe(l) === '4'; }).length;
    var chiffres = {
      inscriptions: [st.filter(actif).length, 'stagiaires', badges.length + (badges.length > 1 ? ' autres badges' : ' autre badge')],
      programme: [badges.filter(function (b) { return b.Profil === 'INTERVENANT'; }).length, 'intervenants', 'Planning, supports, rétroplanning'],
      jourj: [tous.filter(estPresent).length, 'présents', 'sur ' + tous.length + ' attendus'],
      qualiopi: [33, 'indicateurs', 'Questionnaires et dossier d\'audit'],
      administration: [D.annee || '', 'édition', D.reglages.modeTest ? 'Mode test actif' : 'Inscriptions en production']
    };
    var heure = new Date().getHours(), salut = heure < 18 ? 'Bonjour' : 'Bonsoir';
    var prenom = String(session.nom && session.nom.indexOf('@') === -1 ? session.nom : session.email.split('@')[0]).split(' ')[0];
    var cp = calculerCompteurs();
    var attente = Object.keys(cp).filter(function (k) { return cp[k][0]; }).map(function (k) { return [cp[k][1], k]; });
    var parEsp = {};
    C.menu.forEach(function (g) { parEsp[g.id] = pagesVisibles(g).reduce(function (t, p) { return t + (cp[p[0]] ? cp[p[0]][0] : 0); }, 0); });
    JEF.rendre('#vue', h`<div class="accueil-tete"><h2>${salut} ${prenom}</h2><p>Journées d'études et de formation ${D.annee || ''}. Choisissez un espace.</p></div>
      <div class="portail">${C.menu.map(function (g) {
        var c = chiffres[g.id] || ['', '', ''];
        return h`<button class="grande-tuile" data-espace-tuile="${g.id}" style="--c:${g.couleur};">
          <span class="gt-ico">${pictogramme(g.id, 40)}</span>${parEsp[g.id] ? h`<span class="gt-alerte">${parEsp[g.id]} à traiter</span>` : ''}
          <span class="gt-titre">${g.titre}</span><span class="gt-texte">${g.texte}</span>
          <span class="gt-chiffre"><b>${c[0]}</b> ${c[1]}<small>${c[2]}</small></span>
          <span class="gt-ouvrir">Ouvrir →</span></button>`;
      })}
        <a class="grande-tuile gt-appli" href="regie.html" target="_blank" rel="noopener" style="--c:#16081A;"><span class="gt-ico">${pictogramme('jourj', 40)}</span><span class="gt-titre">Régie</span><span class="gt-texte">Application du jour J : écran, animations, questions</span><span class="gt-ouvrir">Ouvrir la régie ↗</span></a>
      </div>
      ${attente.length ? panneau('En attente de vous', 'Un clic ouvre l\'onglet où agir.', h`<div class="attente-liste">${attente.map(function (a) { return h`<button class="btn btn-s btn-action" data-aller="${a[1]}">${a[0]} →</button>`; })}</div>`) : ''}`);
    $$('#vue .attente-liste [data-aller]').forEach(function (b) { b.addEventListener('click', function () { if (b.getAttribute('data-aller') === 'stagiaires') filtresPages.stagiaires = 'valider'; aller(b.getAttribute('data-aller')); }); });
    $$('[data-espace-tuile]').forEach(function (b) { b.addEventListener('click', function () { ouvrirEspace(b.getAttribute('data-espace-tuile')); }); });
    $$('#vue [data-aller-filtre]').forEach(function (b) { b.addEventListener('click', function () { var x = b.getAttribute('data-aller-filtre').split(':'); filtresPages[x[0]] = x[1]; aller(x[0]); }); });
  }

  // ======================================================================
  // Rétroplanning
  // ======================================================================
  var taches = null;
  function vueTaches() {
    if (!taches) {
      JEF.rendre('#vue', h`${aidePage('taches')}<div class="chargement"><span class="rotation"></span>Chargement du rétroplanning</div>`);
      JEF.post('module', { data: { op: 'taches_lire' } }).then(function (r) { taches = r; if (vue === 'taches') { vueTaches(); brancherAide(); } }).catch(function (e) { JEF.toast(e.message, 'erreur'); });
      return;
    }
    var T = taches, auj = T.aujourdhui;
    var enRetard = function (t) { return t.echeance && t.echeance < auj && (t.etat === 'À faire' || t.etat === 'En cours'); };
    var ouverte = function (t) { return t.etat === 'À faire' || t.etat === 'En cours'; };
    var filtre = filtresPages.taches || 'ouvertes';
    var liste = T.lignes.filter(function (t) { return filtre === 'tout' || (filtre === 'ouvertes' && ouverte(t)) || (filtre === 'retard' && enRetard(t)) || (filtre === 'faites' && !ouverte(t)); });
    var mois = function (d) { if (!d) return 'Sans échéance'; var x = new Date(d + 'T12:00:00'); return x.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }); };
    var groupes = [], courant = null;
    liste.forEach(function (t) { var m = mois(t.echeance); if (!courant || courant.m !== m) { courant = { m: m, l: [] }; groupes.push(courant); } courant.l.push(t); });
    var classeEtat = { 'À faire': 't-orange', 'En cours': 't-bleu', 'Fait': 't-vert', 'Abandonné': 't-gris' };
    JEF.rendre('#vue', h`${aidePage('taches')}
      <div class="chiffres">
        <div class="chiffre"><div class="lib">Tâches ouvertes</div><div class="val">${T.lignes.filter(ouverte).length}</div><div class="det">Premier jour : ${JEF.date(T.dateDebut)}</div></div>
        <div class="chiffre ${T.lignes.some(enRetard) ? 'chiffre-alerte' : ''}"><div class="lib">En retard</div><div class="val">${T.lignes.filter(enRetard).length}</div></div>
        <div class="chiffre"><div class="lib">Faites</div><div class="val">${T.lignes.filter(function (t) { return t.etat === 'Fait'; }).length}</div></div>
      </div>
      ${puces('taches', [['ouvertes', 'À faire', T.lignes.filter(ouverte).length], ['retard', 'En retard', T.lignes.filter(enRetard).length], ['faites', 'Faites ou abandonnées', T.lignes.filter(function (t) { return !ouverte(t); }).length], ['tout', 'Tout', T.lignes.length]], 'ouvertes')}
      ${panneau('Rétroplanning de l\'édition', 'Trié par échéance. Un clic sur l\'état passe à l\'état suivant.',
        groupes.length ? h`${groupes.map(function (g) {
          return h`<h4 class="tache-mois">${g.m}</h4><div class="taches">${g.l.map(function (t) {
            return h`<div class="tache ${enRetard(t) ? 'retard' : ''}" data-tache="${t.id}">
              <div class="tache-date">${t.echeance ? JEF.date(t.echeance) : '-'}${t.decalage !== '' ? h`<small>${t.decalage >= 0 ? 'J-' + t.decalage : 'J+' + (-t.decalage)}</small>` : ''}</div>
              <div class="tache-corps"><b>${t.titre}</b><small>${t.categorie}${t.responsable ? ' - ' + t.responsable : ''}${t.notes ? ' - ' + t.notes : ''}</small></div>
              <button class="tag ${classeEtat[t.etat] || 't-gris'} tache-etat" data-etat-tache="${t.id}" title="Passer à l'état suivant">${t.etat}</button>
              <button class="btn btn-s" data-modif-tache="${t.id}" aria-label="Modifier">✎</button></div>`;
          })}</div>`;
        })}` : h`<p class="indice">Aucune tâche ici. Ajoutez-en une, ou chargez le modèle de départ.</p>`,
        h`<button class="btn btn-s" id="tache-modele">Charger le modèle</button><button class="btn btn-s btn-primaire" id="tache-ajout">+ Nouvelle tâche</button>`)}`);
    brancherPuces('taches', vueTaches);
    var appliquer = function (r) { taches = r; vueTaches(); brancherAide(); };
    $$('[data-etat-tache]').forEach(function (b) { b.addEventListener('click', function () {
      var t = T.lignes.filter(function (x) { return x.id === b.getAttribute('data-etat-tache'); })[0];
      var suivant = T.etats[(T.etats.indexOf(t.etat) + 1) % T.etats.length];
      var retablir = JEF.attente(b, '');
      JEF.post('module', { data: { op: 'tache_etat', id: t.id, etat: suivant } }).then(function (r) { retablir(); appliquer(r); }).catch(function (e) { retablir(); JEF.toast(e.message, 'erreur'); });
    }); });
    $$('[data-modif-tache]').forEach(function (b) { b.addEventListener('click', function () { modaleTache(T.lignes.filter(function (x) { return x.id === b.getAttribute('data-modif-tache'); })[0]); }); });
    $('#tache-ajout').addEventListener('click', function () { modaleTache(null); });
    $('#tache-modele').addEventListener('click', function () {
      var b = this, retablir = JEF.attente(b, 'Chargement du modèle');
      JEF.post('module', { data: { op: 'taches_modele' } }).then(function (r) { retablir(); JEF.toast(r.ajoutees ? r.ajoutees + ' tâche(s) ajoutée(s), à adapter' : 'Le modèle est déjà chargé', 'ok'); appliquer(r); })
        .catch(function (e) { retablir(); JEF.toast(e.message, 'erreur'); });
    });
  }
  function modaleTache(t) {
    var T = taches;
    ouvrirModale(t ? 'Modifier la tâche' : 'Nouvelle tâche', h`
      <div class="champ"><label class="obligatoire" for="t-titre">Tâche</label><input id="t-titre" name="titre" type="text" required value="${t ? t.titre : ''}"></div>
      <div class="grille g2">
        <div class="champ"><label for="t-ech">Échéance</label><input id="t-ech" name="echeance" type="date" value="${t ? t.echeance : ''}"></div>
        <div class="champ"><label for="t-resp">Responsable</label><input id="t-resp" name="responsable" type="text" value="${t ? t.responsable : ''}" placeholder="Prénom ou rôle"></div>
        <div class="champ"><label for="t-cat">Catégorie</label><select id="t-cat" name="categorie">${T.categories.map(function (c) { return h`<option ${brut(t && t.categorie === c ? 'selected' : '')}>${c}</option>`; })}</select></div>
        <div class="champ"><label for="t-etat">État</label><select id="t-etat" name="etat">${T.etats.map(function (c) { return h`<option ${brut(t && t.etat === c ? 'selected' : '')}>${c}</option>`; })}</select></div>
      </div>
      <div class="champ"><label for="t-notes">Notes</label><textarea id="t-notes" name="notes" rows="3">${t ? t.notes : ''}</textarea></div>`, [
      t ? { texte: 'Supprimer', classe: 'btn-danger', action: function (z, b) {
        fermerModale();
        confirmer('Supprimer la tâche', 'La tâche « ' + t.titre + ' » sera supprimée.', 'Supprimer', true).then(function (ok) {
          if (!ok) return;
          JEF.post('module', { data: { op: 'tache_supprimer', id: t.id } }).then(function (r) { taches = r; vueTaches(); brancherAide(); JEF.toast('Tâche supprimée', 'ok'); }).catch(function (e) { JEF.toast(e.message, 'erreur'); });
        });
      } } : { texte: 'Annuler' },
      { texte: 'Enregistrer', classe: 'btn-primaire', action: function (z, b) {
        var o = {}; $$('[name]', z).forEach(function (el) { o[el.name] = el.value.trim(); });
        if (!o.titre) { JEF.toast('Donnez un titre à la tâche.', 'erreur'); return; }
        if (t) o.id = t.id;
        var retablir = JEF.attente(b, 'Enregistrement');
        JEF.post('module', { data: { op: 'tache_maj', tache: o } }).then(function (r) { retablir(); fermerModale(); taches = r; vueTaches(); brancherAide(); JEF.toast('Tâche enregistrée', 'ok'); })
          .catch(function (e) { retablir(); JEF.toast(e.message, 'erreur'); });
      } }]);
  }

  // ======================================================================
  // Éditions et historique (administrateurs)
  // ======================================================================
  var editions = null;
  function vueEditions() {
    if (!estAdmin()) { aller('portail'); return; }
    if (!editions) {
      JEF.rendre('#vue', h`${aidePage('editions')}<div class="chargement"><span class="rotation"></span>Chargement de l'historique</div>`);
      JEF.post('module', { data: { op: 'edition_etat' } }).then(function (r) { editions = r; if (vue === 'editions') { vueEditions(); brancherAide(); } }).catch(function (e) { JEF.toast(e.message, 'erreur'); });
      return;
    }
    var E = editions, c = E.chiffres;
    var suivante = String(Number(E.annee) + 1);
    JEF.rendre('#vue', h`${aidePage('editions')}
      <div class="chiffres">
        <div class="chiffre"><div class="lib">Édition en cours</div><div class="val">${E.annee}</div><div class="det">${E.edition} - premier jour ${JEF.date(E.dateDebut)}</div></div>
        <div class="chiffre"><div class="lib">Stagiaires</div><div class="val">${c.stagiaires}</div><div class="det">${c.presents} présence(s) tous profils</div></div>
        <div class="chiffre"><div class="lib">Encaissé</div><div class="val">${JEF.euros ? JEF.euros(c.ca) : c.ca + ' €'}</div><div class="det">Paiements enregistrés</div></div>
        <div class="chiffre ${E.cloturee ? '' : 'chiffre-alerte'}"><div class="lib">Archive</div><div class="val" style="font-size:16px;">${E.cloturee ? 'Faite' : 'Pas encore'}</div>${E.archive ? h`<div class="det"><a href="${E.archive}" target="_blank" rel="noopener">Ouvrir l'archive</a></div>` : ''}</div>
      </div>
      <div class="grille2">
        ${panneau('1. Clôturer l\'édition ' + E.annee, 'À faire après l\'événement, attestations et bilan envoyés. Rien n\'est effacé : les onglets sont copiés dans un classeur d\'archive.',
          h`<ul style="margin:0 0 8px;padding-left:18px;display:grid;gap:3px;"><li>Copie de 13 onglets dans « Archive JEF ${E.annee} », rangée dans Archives / JEF ${E.annee}.</li><li>Une ligne de chiffres dans l'historique ci-dessous.</li><li>L'archive est rattachée à l'indicateur Qualiopi 32.</li></ul>
            ${E.cloturee ? h`<p class="indice">Déjà clôturée. Recommencer remplace la ligne d'historique et crée une nouvelle archive.</p>` : ''}`,
          h`<button class="btn btn-s ${E.cloturee ? '' : 'btn-primaire'}" id="ed-cloturer">${E.cloturee ? 'Clôturer à nouveau' : 'Clôturer l\'édition'}</button>`)}
        ${panneau('2. Préparer l\'édition ' + suivante, E.cloturee ? 'Vide les inscriptions, badges, réponses et journal. Garde tout le reste.' : 'Disponible après la clôture.',
          h`<div class="grille g2">
              <div class="champ"><label for="ed-annee">Année</label><input id="ed-annee" type="number" value="${suivante}" ${brut(E.cloturee ? '' : 'disabled')}></div>
              <div class="champ"><label for="ed-debut">Premier jour</label><input id="ed-debut" type="date" ${brut(E.cloturee ? '' : 'disabled')}></div></div>
            <label class="case"><input type="checkbox" id="ed-prog" checked ${brut(E.cloturee ? '' : 'disabled')}> Garder le programme comme trame, avec les dates décalées</label>
            <label class="case"><input type="checkbox" id="ed-imp" checked ${brut(E.cloturee ? '' : 'disabled')}> Garder les animations comme modèles</label>`,
          h`<button class="btn btn-s btn-danger" id="ed-preparer" ${brut(E.cloturee ? '' : 'disabled')}>Préparer l'édition suivante</button>`)}
      </div>
      ${panneau('Historique des éditions', 'Une ligne par édition clôturée.', E.historique.length ? h`<div class="table-zone"><table class="table"><thead><tr><th>Année</th><th>Ville</th><th>Stagiaires</th><th>Présences</th><th>Exposants</th><th>Visiteurs</th><th>Intervenants</th><th>Encaissé</th><th>Questionnaires</th><th>Archive</th></tr></thead>
        <tbody>${E.historique.map(function (x) { return h`<tr><td data-titre="Année"><b>${x.annee}</b><small style="display:block;color:var(--texte-2);">${x.edition}</small></td><td data-titre="Ville">${x.ville}</td><td data-titre="Stagiaires">${x.stagiaires}</td><td data-titre="Présences">${x.presents}</td><td data-titre="Exposants">${x.exposants}</td><td data-titre="Visiteurs">${x.visiteurs}</td><td data-titre="Intervenants">${x.intervenants}</td><td data-titre="Encaissé">${x.ca} €</td><td data-titre="Questionnaires">${x.reponses}</td><td data-titre="Archive">${x.archive ? h`<a href="${x.archive}" target="_blank" rel="noopener">Ouvrir</a>` : '-'}</td></tr>`; })}</tbody></table></div>` : h`<p class="indice">Aucune édition clôturée pour l'instant.</p>`)}`);
    $('#ed-cloturer').addEventListener('click', function () {
      ouvrirModale('Clôturer l\'édition ' + E.annee, h`<p style="margin:0 0 8px;">Les onglets de l'année seront copiés dans un classeur d'archive. Rien n'est effacé ici.</p>
        <div class="champ"><label for="ed-conf">Tapez ${E.annee} pour confirmer</label><input id="ed-conf" name="confirmation" type="text" inputmode="numeric" autocomplete="off"></div>`, [
        { texte: 'Annuler' },
        { texte: 'Clôturer', classe: 'btn-primaire', action: function (z, b) {
          var retablir = JEF.attente(b, 'Copie des onglets, une minute environ');
          JEF.post('module', { data: { op: 'edition_cloturer', confirmation: $('#ed-conf').value.trim() } }, { delai: 300000 }).then(function (r) {
            retablir(); fermerModale(); editions = r.etat; vueEditions(); brancherAide(); JEF.toast('Édition ' + r.annee + ' archivée (' + r.onglets.length + ' onglets)', 'ok');
          }).catch(function (e) { retablir(); JEF.toast(e.message, 'erreur'); });
        } }]);
    });
    var prep = $('#ed-preparer');
    if (prep) prep.addEventListener('click', function () {
      var annee = $('#ed-annee').value.trim(), debut = $('#ed-debut').value, garderProgramme = $('#ed-prog').checked, garderImpulsions = $('#ed-imp').checked;
      if (!debut) { JEF.toast('Indiquez le premier jour de l\'édition ' + annee + '.', 'erreur'); return; }
      ouvrirModale('Préparer l\'édition ' + annee, h`<p style="margin:0 0 6px;"><b>Seront vidés</b> : stagiaires, badges, réponses aux questionnaires et aux animations, journal. Ils restent lisibles dans l'archive ${E.annee}.</p>
        <p style="margin:0 0 6px;"><b>Seront gardés</b> : réglages, questionnaires, entreprises, adhérents, Qualiopi (à mettre à jour), invitations, rétroplanning redaté${garderProgramme ? ', programme redaté' : ''}${garderImpulsions ? ', animations' : ''}.</p>
        <p style="margin:0 0 8px;">Le mode test repasse à OUI.</p>
        <div class="champ"><label for="ed-conf2">Tapez ${annee} pour confirmer</label><input id="ed-conf2" name="confirmation" type="text" inputmode="numeric" autocomplete="off"></div>`, [
        { texte: 'Annuler' },
        { texte: 'Préparer ' + annee, classe: 'btn-danger', action: function (z, b) {
          var retablir = JEF.attente(b, 'Préparation de l\'édition ' + annee);
          JEF.post('module', { data: { op: 'edition_preparer', annee: annee, dateDebut: debut, confirmation: $('#ed-conf2').value.trim(), garderProgramme: garderProgramme, garderImpulsions: garderImpulsions } }, { delai: 300000 }).then(function (r) {
            retablir(); fermerModale(); editions = r.etat; taches = null; programme = null; animation = null;
            ouvrirModale('Édition ' + r.annee + ' prête', h`<ul style="margin:0 0 8px;padding-left:18px;display:grid;gap:4px;">${r.rapport.map(function (x) { return h`<li>${x}</li>`; })}</ul>
              <p style="margin:0;"><b>À relire dans Réglages</b> : ${r.aRelire.join(', ')}.</p>`, [{ texte: 'Ouvrir les réglages', classe: 'btn-primaire', action: function () { fermerModale(); aller('reglages'); } }]);
            charger(true);
          }).catch(function (e) { retablir(); JEF.toast(e.message, 'erreur'); });
        } }]);
    });
  }

  // ======================================================================
  // Qualiopi : réglage des questionnaires
  // ======================================================================
  var qReglages = null;
  function vueQReglages() {
    if (!qReglages) {
      JEF.rendre('#vue', h`${aidePage('q_reglages')}<div class="chargement"><span class="rotation"></span>Chargement des questionnaires</div>`);
      JEF.post('module', { data: { op: 'q_reglages' } }).then(function (r) { qReglages = r; if (vue === 'q_reglages') { vueQReglages(); brancherAide(); } }).catch(function (e) { JEF.toast(e.message, 'erreur'); });
      return;
    }
    var R = qReglages, admin = estAdmin();
    var lib = { AUTO: 'Automatique', OUVERT: 'Ouvert', FERME: 'Fermé' };
    JEF.rendre('#vue', h`${aidePage('q_reglages')}
      ${R.modeTest ? h`<div class="bandeau b-violet"><span class="texte"><b>Mode test actif</b> : tous les questionnaires sont ouverts, quels que soient ces réglages.</span></div>` : ''}
      ${R.programmeSansObjectif ? h`<div class="bandeau b-orange"><span class="texte">Aucun objectif dans le Planning : l'évaluation des acquis utilise les questions de secours.</span><button class="btn btn-s" data-aller="programme">Ouvrir le planning</button></div>` : ''}
      <div class="q-reglages">${R.reglages.map(function (g) {
        return h`<section class="q-reglage">
          <div class="q-reglage-tete"><div><h3>${g.titre}</h3><p class="indice">${g.aide}</p></div>
            <div class="segments" role="radiogroup" aria-label="${'Ouverture : ' + g.titre}">${['AUTO', 'OUVERT', 'FERME'].map(function (v) {
              return h`<button class="segment ${g.valeur === v ? 'actif' : ''}" data-cle="${g.cle}" data-valeur="${v}" role="radio" aria-checked="${g.valeur === v}" ${brut(admin ? '' : 'disabled')}>${lib[v]}</button>`; })}</div></div>
          <div class="q-reglage-liste">${g.questionnaires.map(function (q) {
            return h`<div class="q-etat"><span class="pastille-etat ${q.etat.ouvert ? 'on' : ''}"></span><b>${q.titre}</b><small>${q.etat.ouvert ? 'Ouvert maintenant' : q.etat.raison || 'Fermé'} - ${q.questions} question(s) - ${q.reponses} réponse(s)</small></div>`; })}</div>
          <div class="q-reglage-pied">${g.cle === 'Q_ACQUIS' ? h`<button class="btn btn-s" data-aller="programme">Objectifs dans le planning</button><button class="btn btn-s" data-lot="SATISFACTION">Questions de satisfaction</button><button class="btn btn-s" data-lot="ACQUIS">Questions de secours</button>` : h`<button class="btn btn-s" data-lot="${g.lot}">Modifier les questions</button>`}</div>
        </section>`;
      })}</div>
      ${admin ? '' : h`<p class="indice">Seul un administrateur change l'ouverture.</p>`}`);
    $$('[data-cle]').forEach(function (b) { b.addEventListener('click', function () {
      var retablir = JEF.attente(b, '');
      JEF.post('module', { data: { op: 'q_param_maj', cle: b.getAttribute('data-cle'), valeur: b.getAttribute('data-valeur') } }).then(function (r) { retablir(); qReglages = r; listeQ = null; vueQReglages(); brancherAide(); JEF.toast('Réglage enregistré', 'ok'); })
        .catch(function (e) { retablir(); JEF.toast(e.message, 'erreur'); });
    }); });
    $$('[data-lot]').forEach(function (b) { b.addEventListener('click', function () { modaleQuestions(b.getAttribute('data-lot')); }); });
    $$('#vue [data-aller]').forEach(function (b) { b.addEventListener('click', function () { aller(b.getAttribute('data-aller')); }); });
  }

  // ======================================================================
  // Questions de la salle : séries et archives (la modération se fait dans la régie)
  // ======================================================================
  var qaSalle = null, qaArchive = {};
  function vueQuestionsSalle() {
    if (!qaSalle) {
      JEF.rendre('#vue', h`${aidePage('questions_salle')}<div class="chargement"><span class="rotation"></span>Chargement des questions</div>`);
      JEF.post('module', { data: { op: 'qa_lire' } }).then(function (r) { qaSalle = r; if (vue === 'questions_salle') { vueQuestionsSalle(); brancherAide(); } }).catch(function (e) { JEF.toast(e.message, 'erreur'); });
      return;
    }
    var Q = qaSalle, ouverte = Q.serie;
    JEF.rendre('#vue', h`${aidePage('questions_salle')}
      <div class="qa-tete ${ouverte ? 'on' : ''}">${ouverte ? h`<span class="point"></span><div><b>Questions ouvertes : ${ouverte.titre}</b><small>${Q.questions.length} question(s), ${Q.questions.filter(function (q) { return q.etat === 'En attente'; }).length} à modérer</small></div>` : h`<div><b>Aucune série ouverte</b><small>On ouvre les questions depuis la régie, au début de chaque présentation.</small></div>`}
        <span style="flex:1;"></span><a class="btn btn-primaire" href="regie.html" target="_blank" rel="noopener">Modérer dans la régie ↗</a></div>
      ${panneau('Séries de questions', 'Une série par présentation. Un clic affiche ses questions.', Q.series.length ? h`<div class="qa-series">${Q.series.slice().reverse().map(function (x) {
        return h`<div class="qa-serie" data-serie="${x.id}"><div><b>${x.titre}</b><small>${x.etat}${x.ouverte ? ' - ouverte le ' + x.ouverte : ''}${x.fermee ? ', fermée le ' + x.fermee : ''} - ${x.questions} question(s)${x.moderation ? '' : ' - sans modération'}</small></div>
          <span class="qa-serie-actions"><button class="btn btn-s" data-voir="${x.id}">Voir</button>${x.questions ? h`<button class="btn btn-s" data-pdf-qa="${x.id}" title="Archive PDF classée dans le Drive Qualiopi">PDF</button>` : ''}</span>
          ${qaArchive[x.id] ? h`<div class="qa-archive">${qaArchive[x.id].map(function (q) { return h`<div class="qa-q"><b>${q.votes}</b><span>${q.texte}<small>${q.nom}${q.organisme ? ', ' + q.organisme : ''}${q.anonyme ? ' (anonyme à l\'écran)' : ''} - ${q.etat}</small></span></div>`; })}${qaArchive[x.id].length ? '' : h`<p class="indice">Aucune question.</p>`}</div>` : ''}</div>`;
      })}</div>` : h`<p class="indice">Aucune série pour l'instant.</p>`)}`);
    $$('[data-voir]').forEach(function (b) { b.addEventListener('click', function () {
      var id = b.getAttribute('data-voir');
      if (qaArchive[id]) { delete qaArchive[id]; vueQuestionsSalle(); brancherAide(); return; }
      var retablir = JEF.attente(b, '');
      JEF.post('module', { data: { op: 'qa_archives', id: id } }).then(function (r) { retablir(); qaArchive[id] = r.questions; vueQuestionsSalle(); brancherAide(); }).catch(function (e) { retablir(); JEF.toast(e.message, 'erreur'); });
    }); });
    $$('[data-pdf-qa]').forEach(function (b) { b.addEventListener('click', function () {
      var fenetre = preparerFenetre('Préparation de l\'archive'), retablir = JEF.attente(b, 'Création du PDF');
      JEF.post('module', { data: { op: 'qa_rapport', id: b.getAttribute('data-pdf-qa') } }, { delai: 300000 }).then(function (r) { retablir(); ouvrirPdfBase64(r.pdf, r.nom, fenetre); JEF.toast('Archive classée dans le Drive Qualiopi', 'ok'); })
        .catch(function (e) { retablir(); if (fenetre) fenetre.close(); JEF.toast(e.message, 'erreur'); });
    }); });
  }

  // ======================================================================
  // Demandes des entreprises partenaires exposantes
  // ======================================================================
  var expo = null;
  var TAG_ETAT = { 'Demande reçue': 't-violet', 'Retenue': 't-vert', 'Liste d\'attente': 't-orange', 'Non retenue': 't-gris' };
  function vueDemandesExposants() {
    if (!expo) {
      JEF.rendre('#vue', h`${aidePage('exposants_demandes')}<div class="chargement"><span class="rotation"></span>Chargement des demandes</div>`);
      JEF.post('module', { data: { op: 'exp_liste' } }).then(function (r) { expo = r; if (vue === 'exposants_demandes') { vueDemandesExposants(); brancherAide(); } }).catch(function (e) { JEF.toast(e.message, 'erreur'); });
      return;
    }
    var X = expo, filtre = filtresPages.exposants_demandes || 'tous';
    var n = function (etat) { return X.demandes.filter(function (d) { return d.etat === etat; }).length; };
    var liste = X.demandes.filter(function (d) { return filtre === 'tous' || d.etat === filtre || (filtre === 'appeler' && !d.appele && d.etat === 'Demande reçue'); })
      .sort(function (a, b) { return (a.etat === 'Demande reçue' ? 0 : 1) - (b.etat === 'Demande reçue' ? 0 : 1) || a.nom.localeCompare(b.nom); });
    var retenues = X.demandes.filter(function (d) { return d.etat === 'Retenue'; });
    JEF.rendre('#vue', h`${aidePage('exposants_demandes')}
      <div class="chiffres">
        <div class="chiffre ${n('Demande reçue') ? 'chiffre-alerte' : ''}"><div class="lib">Demandes à traiter</div><div class="val">${n('Demande reçue')}</div></div>
        <div class="chiffre"><div class="lib">Retenues</div><div class="val">${retenues.length}${X.stands ? h`<small style="font-size:14px;color:var(--texte-2)"> / ${X.stands} stands</small>` : ''}</div></div>
        <div class="chiffre"><div class="lib">Personnes sur les stands</div><div class="val">${retenues.reduce(function (t, d) { return t + d.chiffres.representants; }, 0)}</div><div class="det">dont ${retenues.reduce(function (t, d) { return t + d.chiffres.supp; }, 0)} supplémentaires</div></div>
        <div class="chiffre"><div class="lib">Formulaire</div><div class="val" style="font-size:16px;">${X.ouverture.ouvert ? (X.ouverture.test ? 'Ouvert (test)' : 'Ouvert') : 'Fermé'}</div><div class="det"><button class="btn btn-s" id="expo-copier">Copier le lien</button></div></div>
      </div>
      ${puces('exposants_demandes', [['tous', 'Toutes', X.demandes.length], ['Demande reçue', 'Reçues', n('Demande reçue')], ['appeler', 'À appeler', X.demandes.filter(function (d) { return !d.appele && d.etat === 'Demande reçue'; }).length],
        ['Retenue', 'Retenues', retenues.length], ['Liste d\'attente', 'Liste d\'attente', n('Liste d\'attente')], ['Non retenue', 'Non retenues', n('Non retenue')]], 'tous')}
      <div class="expo-cartes">${liste.length ? liste.map(carteExposant) : h`<p class="indice">Aucune demande ici.</p>`}</div>`);
    brancherPuces('exposants_demandes', vueDemandesExposants);
    $('#expo-copier').addEventListener('click', function () { JEF.copier(X.lienFormulaire); });
    $$('[data-expo]').forEach(function (b) { b.addEventListener('click', function () { actionExposant(b.getAttribute('data-expo'), b.getAttribute('data-id'), b); }); });
    $$('[data-expo-champ]').forEach(function (el) { el.addEventListener('change', function () {
      var d = { op: 'exp_fiche', id: el.getAttribute('data-id') }; d[el.getAttribute('data-expo-champ')] = el.value;
      envoyerExpo(d, null, 'Fiche enregistrée');
    }); });
  }
  function carteExposant(d) {
    var c = d.chiffres, ret = d.etat === 'Retenue';
    return h`<article class="expo-carte" style="--t:${ret ? '#0E9F6E' : d.etat === 'Non retenue' ? '#94A3B8' : d.etat === 'Liste d\'attente' ? '#EB7E0C' : '#7C3AED'};">
      <header><div><h3>${d.nom}</h3><small>${d.id} - ${d.enLigne ? 'demande du ' + d.date : 'créée par le bureau'}</small></div>${tag(TAG_ETAT[d.etat] || 't-gris', d.etat)}</header>
      <div class="expo-contact">👤 <b>${d.contact}</b>${d.fonction ? ', ' + d.fonction : ''} ${d.telephone ? h` - <a href="${'tel:' + String(d.telephone).replace(/\s/g, '')}">${d.telephone}</a>` : ''} ${d.email ? h` - <a href="${'mailto:' + d.email}">${d.email}</a>` : ''}</div>
      ${d.enLigne ? h`<div class="expo-infos">${d.prevus} personne(s) prévue(s) - ${d.facturation === 'Séparée' ? 'deux factures' : 'une facture'}${d.besoins ? ' - besoins : ' + d.besoins : ''}${d.message ? h`<br><i>« ${d.message} »</i>` : ''}</div>` : ''}
      <div class="expo-suivi">
        <button class="expo-coche ${d.partenaire ? 'on' : ''}" data-expo="partenaire" data-id="${d.id}">${d.partenaire ? '✓ Partenaire vérifié' : '○ Partenariat à vérifier'}</button>
        <button class="expo-coche ${d.appele ? 'on' : ''}" data-expo="appel" data-id="${d.id}" title="${d.noteAppel}">${d.appele ? '✓ Appelée le ' + d.appele + ' par ' + d.appelePar.split('@')[0] : '○ À appeler'}</button>
      </div>
      <div class="segments expo-decision" role="group" aria-label="Décision">${X_ETATS().map(function (e) { return h`<button class="segment ${d.etat === e ? 'actif' : ''}" data-expo="decision:${e}" data-id="${d.id}">${e}</button>`; })}</div>
      ${d.decisionPar ? h`<div class="indice">Décision : ${d.etat.toLowerCase()} par ${d.decisionPar.split('@')[0]} le ${d.decisionLe}${d.motif ? ' - ' + d.motif : ''}</div>` : ''}
      ${ret ? h`<div class="expo-retenue">
        <div class="grille g4">
          <div class="champ"><label>Stand</label><input value="${d.stand}" data-expo-champ="stand" data-id="${d.id}" placeholder="N°"></div>
          <div class="champ"><label>Factures</label><select data-expo-champ="facturation" data-id="${d.id}">${['Unique', 'Séparée'].map(function (m) { return h`<option value="${m}" ${brut(d.facturation === m ? 'selected' : '')}>${m === 'Unique' ? 'Une facture' : 'Deux factures'}</option>`; })}</select></div>
          <div class="champ"><label>Personnes incluses</label><input type="number" min="0" max="20" value="${d.quotaPropre || d.quota}" data-expo-champ="quota" data-id="${d.id}"></div>
          <div class="champ"><label>Prix du stand (€ TTC)</label><input type="number" min="0" step="0.01" value="${c.montantStand}" data-expo-champ="montantStand" data-id="${d.id}"></div>
        </div>
        <div class="expo-chiffres"><span>👥 ${c.representants} représentant(s), ${c.supp} supplémentaire(s) : ${JEF.euros(c.montantSupp)}</span><span>🍽️ ${c.repas.JM} / ${c.repas.GALA} / ${c.repas.VM} couverts</span>
          <span>📄 ${d.proforma ? 'Pro forma ' + d.proforma : 'Pas de pro forma'}</span><span>🧾 ${d.factureStand ? 'Facture ' + d.factureStand : 'Non encaissée'}${d.facturation === 'Séparée' && d.factureSupp ? ', ' + d.factureSupp : ''}</span></div>
        <div class="expo-boutons">
          <button class="btn btn-s btn-primaire" data-expo="proforma" data-id="${d.id}">Pro forma</button>
          ${d.facturation === 'Séparée' ? h`<button class="btn btn-s" data-expo="payer:stand" data-id="${d.id}" ${brut(d.factureStand ? 'disabled' : '')}>Encaisser le stand</button><button class="btn btn-s" data-expo="payer:supp" data-id="${d.id}" ${brut(d.factureSupp || !c.supp ? 'disabled' : '')}>Encaisser les suppléments</button>`
            : h`<button class="btn btn-s" data-expo="payer:tout" data-id="${d.id}" ${brut(d.factureStand ? 'disabled' : '')}>Encaisser</button>`}
          <button class="btn btn-s" data-expo="lien" data-id="${d.id}">Espace exposant${d.lienEnvoye ? ' (envoyé)' : ''}</button>
          <button class="btn btn-s" data-expo="fiche" data-id="${d.id}">Représentants</button>
          <button class="btn btn-s" data-expo="mail" data-id="${d.id}">Écrire</button>
        </div></div>` : h`<div class="expo-boutons"><button class="btn btn-s" data-expo="mail" data-id="${d.id}">Écrire</button></div>`}
      ${d.historique ? h`<details class="expo-histo"><summary>Historique</summary><pre>${d.historique}</pre></details>` : ''}
    </article>`;
  }
  function X_ETATS() { return expo.etats; }
  function envoyerExpo(data, bouton, ok) {
    var retablir = JEF.attente(bouton, 'Enregistrement');
    return JEF.post('module', { data: data }, { delai: 300000 }).then(function (r) {
      retablir(); expo = r.liste || r; if (ok) JEF.toast(ok, 'ok'); vueDemandesExposants(); brancherAide(); return r;
    }).catch(function (e) { retablir(); JEF.toast(e.message, 'erreur'); });
  }
  function actionExposant(a, id, b) {
    var d = expo.demandes.filter(function (x) { return x.id === id; })[0];
    if (a === 'partenaire') return envoyerExpo({ op: 'exp_partenaire', id: id, verifie: !d.partenaire }, b, d.partenaire ? 'Partenariat à vérifier' : 'Partenariat vérifié');
    if (a === 'appel') {
      if (d.appele) return envoyerExpo({ op: 'exp_appel', id: id }, b, 'Appel décoché');
      return ouvrirModale('Appel - ' + d.nom, h`<div class="champ"><label for="x-note">Note de l'appel (facultative)</label><textarea id="x-note" name="note" rows="3" placeholder="Ex. intéressé, rappeler en mars"></textarea></div>`,
        [{ texte: 'Annuler' }, { texte: 'Enregistrer l\'appel', classe: 'btn-primaire', action: function (z, bt) { envoyerExpo({ op: 'exp_appel', id: id, force: true, note: $('#x-note').value }, bt, 'Appel enregistré').then(function (r) { if (r) fermerModale(); }); } }]);
    }
    if (a.indexOf('decision:') === 0) {
      var etat = a.slice(9);
      if (etat === d.etat) return;
      return ouvrirModale(etat + ' - ' + d.nom, h`<p style="margin:0 0 8px;">Aucun mail ne part automatiquement. La décision est enregistrée avec votre nom.</p>
        <div class="champ"><label for="x-motif">Motif ou commentaire interne (facultatif)</label><input id="x-motif" name="motif" type="text" maxlength="300"></div>`,
        [{ texte: 'Annuler' }, { texte: 'Confirmer : ' + etat.toLowerCase(), classe: etat === 'Non retenue' ? 'btn-danger' : 'btn-primaire', action: function (z, bt) { envoyerExpo({ op: 'exp_decision', id: id, etat: etat, motif: $('#x-motif').value }, bt, 'Décision enregistrée').then(function (r) { if (r) fermerModale(); }); } }]);
    }
    if (a === 'proforma' || a.indexOf('payer:') === 0) {
      var pay = a.indexOf('payer:') === 0, part = pay ? a.slice(6) : '';
      return ouvrirModale((pay ? 'Encaisser' : 'Pro forma') + ' - ' + d.nom, h`<p style="margin:0;">${pay ? 'Crée la facture acquittée, numérotée dans la suite des factures. À faire seulement quand le règlement est reçu.' : (d.facturation === 'Séparée' ? 'Deux pro forma : le stand, puis les personnes supplémentaires.' : 'Un pro forma avec le stand et les personnes supplémentaires.') + ' Les pro forma ont leur propre série de numéros.'}</p>
        <label class="case" style="margin-top:10px;"><input type="checkbox" id="x-envoyer" ${brut(pay ? '' : 'checked')}> Envoyer par email à ${d.email} (copie à l'adresse des exposants)</label>`,
        [{ texte: 'Annuler' }, { texte: pay ? 'Créer la facture acquittée' : 'Préparer le pro forma', classe: 'btn-primaire', action: function (z, bt) {
          var fen = preparerFenetre('Préparation du document');
          envoyerExpo({ op: pay ? 'exp_payer' : 'exp_proforma', id: id, part: part, envoyer: $('#x-envoyer').checked }, bt, pay ? 'Facture créée' : 'Pro forma prêt').then(function (r) {
            if (!r) { if (fen) fen.close(); return; }
            fermerModale();
            (r.documents || []).forEach(function (doc, i) { ouvrirPdfBase64(doc.pdf, doc.nom, i === 0 ? fen : null); });
          });
        } }]);
    }
    if (a === 'lien') {
      return ouvrirModale('Espace exposant - ' + d.nom, h`<p style="margin:0 0 8px;">L'entreprise y nomme ses représentants, coche leurs repas et envoie les badges.</p>`,
        [{ texte: 'Copier le lien', action: function (z, bt) { var ret = JEF.attente(bt, ''); JEF.post('module', { data: { op: 'exp_lien', id: id } }).then(function (r) { ret(); JEF.copier(r.lien); }).catch(function (e) { ret(); JEF.toast(e.message, 'erreur'); }); } },
          { texte: 'Envoyer à ' + d.email, classe: 'btn-primaire', action: function (z, bt) { var ret = JEF.attente(bt, 'Envoi'); JEF.post('module', { data: { op: 'exp_lien', id: id, envoyer: true } }).then(function () { ret(); fermerModale(); expo = null; vueDemandesExposants(); JEF.toast('Lien envoyé', 'ok'); }).catch(function (e) { ret(); JEF.toast(e.message, 'erreur'); }); } }]);
    }
    if (a === 'fiche') { var ent = trouver('ENT', id); if (ent) { aller('entreprises'); setTimeout(function () { ouvrirFiche('ENT', id); }, 50); } return; }
    if (a === 'mail') {
      return ouvrirModale('Écrire à ' + d.nom, h`<div class="champ"><label for="x-objet">Objet</label><input id="x-objet" name="objet" type="text" maxlength="150"></div>
        <div class="champ"><label for="x-texte">Message</label><textarea id="x-texte" name="texte" rows="8" placeholder="Bonjour,"></textarea><span class="aide">Envoyé à ${d.email}, copie à l'adresse des exposants. Les réponses y arrivent.</span></div>`,
        [{ texte: 'Annuler' }, { texte: 'Envoyer', classe: 'btn-primaire', action: function (z, bt) { envoyerExpo({ op: 'exp_mail', id: id, objet: $('#x-objet').value, texte: $('#x-texte').value }, bt, 'Message envoyé').then(function (r) { if (r) fermerModale(); }); } }]);
    }
  }

  // ======================================================================
  // Réglages
  // ======================================================================
  function champReglage(r) {
    var v = r.valeur || '', id = 'rg-' + r.cle;
    var saisie;
    if (r.type === 'ouinon') {
      saisie = h`<label class="interrupteur"><input type="checkbox" id="${id}" data-cle="${r.cle}" data-type="ouinon" ${brut(/^(oui|true|1)$/i.test(v) ? 'checked' : '')}><span>${/^(oui|true|1)$/i.test(v) ? 'Oui' : 'Non'}</span></label>`;
    } else if (r.type === 'etat_q') {
      var vq = v || 'AUTO';
      saisie = h`<select id="${id}" data-cle="${r.cle}" data-type="etat_q">${brut(['AUTO|Automatique (selon les demi-journées)', 'OUVERT|Ouvert', 'FERME|Fermé'].map(function (x) { var p = x.split('|'); return '<option value="' + p[0] + '"' + (p[0] === vq ? ' selected' : '') + '>' + p[1] + '</option>'; }).join(''))}</select>`;
    } else if (r.type === 'creneau') {
      var p = v ? v.split('|') : ['', '', '', '', ''];
      saisie = h`<div data-cle="${r.cle}" data-type="creneau" style="display:grid;grid-template-columns:2fr 1.3fr 1fr 1fr .8fr;gap:6px;">
        <input type="text" data-p="0" value="${p[0] || ''}" placeholder="Libellé" aria-label="Libellé">
        <input type="date" data-p="1" value="${p[1] || ''}" aria-label="Date">
        <input type="time" data-p="2" value="${p[2] || ''}" aria-label="Début du scan">
        <input type="time" data-p="3" value="${p[3] || ''}" aria-label="Fin du scan">
        <input type="number" data-p="4" min="0" max="12" step="0.5" value="${p[4] || ''}" placeholder="h" aria-label="Heures de formation"></div>
        <div class="exp">Libellé, date, début et fin du scan, heures de formation. Libellé vide = demi-journée non utilisée.</div>`;
    } else if (r.type === 'comptes') {
      saisie = h`<textarea id="${id}" data-cle="${r.cle}" data-type="comptes" style="min-height:56px;width:100%;" placeholder="prenom.nom@acses-asso.com, ...">${v}</textarea>`;
    } else if (r.type === 'secret') {
      saisie = h`<input id="${id}" data-cle="${r.cle}" data-type="secret" type="url" style="width:100%;" placeholder="${r.defini ? 'Configuré. Collez un nouveau lien pour le remplacer' : 'https://chat.googleapis.com/...'}">`;
    } else {
      var attrs = { euros: 'type="number" min="0" step="0.01" style="width:120px;"', nombre: 'type="number" min="0" step="0.5" style="width:120px;"', entier: 'type="number" min="0" step="1" style="width:120px;"',
        entier_vide: 'type="number" min="0" step="1" placeholder="Illimité" style="width:120px;"', compteur: 'type="number" min="1" step="1" style="width:120px;"',
        jour: 'type="date"', dateheure: 'type="datetime-local"', email: 'type="email" style="width:100%;"', url: 'type="url" style="width:100%;" placeholder="https://"',
        drive_dossier: 'type="text" style="width:100%;" placeholder="Lien ou identifiant du dossier Drive"', drive_fichier: 'type="text" style="width:100%;" placeholder="Lien ou identifiant du fichier Drive"',
        client_google: 'type="text" style="width:100%;"' }[r.type] || 'type="text" style="width:100%;"';
      saisie = h`<div style="display:flex;gap:6px;align-items:center;"><input id="${id}" data-cle="${r.cle}" data-type="${r.type}" ${brut(attrs)} value="${r.type === 'dateheure' ? v.replace(' ', 'T') : v}">${r.type === 'euros' ? h`<b>€</b>` : ''}</div>`;
    }
    return h`<div class="reglage-ligne"><label class="lib" for="${id}">${r.libelle}${r.explication && r.type !== 'creneau' ? h`<div class="exp">${r.explication}</div>` : ''}</label><div>${saisie}</div></div>`;
  }
  function lireValeursReglages(racine) {
    var o = {};
    $$('[data-cle]', racine || $('#form-reglages')).forEach(function (el) {
      var cle = el.getAttribute('data-cle'), type = el.getAttribute('data-type');
      if (type === 'ouinon') o[cle] = el.checked ? 'OUI' : 'NON';
      else if (type === 'creneau') { var p = $$('[data-p]', el).map(function (i) { return i.value.trim(); }); o[cle] = p[0] ? p.join('|') : ''; }
      else if (type === 'dateheure') o[cle] = el.value.replace('T', ' ');
      else o[cle] = el.value.trim();
    });
    return o;
  }
  function majEtatReglages() {
    reglagesModifies = JSON.stringify(lireValeursReglages()) !== reglagesInitial;
    var fr = $('#form-reglages'); if (fr) fr.classList.toggle('sale', reglagesModifies);
    $$('[data-enregistrer]').forEach(function (b) { b.disabled = !reglagesModifies; b.className = 'btn ' + (b.classList.contains('btn-l') ? 'btn-l ' : 'btn-s ') + (reglagesModifies ? 'btn-action' : ''); });
    $$('[data-annuler-reglages]').forEach(function (b) { b.disabled = !reglagesModifies; });
    etatSynchro(reglagesModifies ? 'attention' : '', reglagesModifies ? 'Pensez à enregistrer' : 'Réglages enregistrés');
  }
  function vueReglages() {
    if (!reglages) {
      JEF.rendre('#vue', h`${aidePage('reglages')}<div class="chargement"><span class="rotation"></span>Chargement des réglages</div>`);
      JEF.post('admin_reglages').then(function (r) { reglages = r.sections; if (vue === 'reglages') { vueReglages(); brancherAide(); } }).catch(function (e) { JEF.toast(e.message, 'erreur'); });
      return;
    }
    JEF.rendre('#actions-contexte', h`<button class="btn btn-s" data-annuler-reglages disabled>Annuler</button> <button class="btn btn-s" data-enregistrer disabled>Enregistrer</button>`);
    var couleurs = { violet: 'var(--violet)', bleu: 'var(--bleu)', vert: 'var(--vert)', orange: 'var(--orange-acses)', gris: '#94A3B8', rouge: 'var(--rouge)' };
    JEF.rendre('#vue', h`${aidePage('reglages')}
      <form id="form-reglages" novalidate class="grille2">${reglages.map(function (s) {
        return h`<section class="panneau ${s.large ? 'pleine' : ''}" style="border-top:3px solid ${couleurs[s.couleur] || '#94A3B8'};">
          <div class="panneau-tete"><div><h3>${s.titre}</h3><p class="indice">${s.aide}</p></div>${s.avance ? tag('t-rouge nu', 'Avancé') : ''}</div>
          ${s.reglages.map(champReglage)}</section>`;
      })}
        <div class="pleine barre-enregistrer barre-reglages">
          <button type="button" class="btn btn-l" data-annuler-reglages disabled>Annuler</button>
          <button type="submit" class="btn btn-l" data-enregistrer disabled>Enregistrer les réglages</button></div>
      </form>`);
    var form = $('#form-reglages');
    reglagesInitial = JSON.stringify(lireValeursReglages());
    reglagesModifies = false;
    form.addEventListener('input', majEtatReglages);
    form.addEventListener('change', function (e) {
      if (e.target.matches('.interrupteur input')) e.target.nextElementSibling.textContent = e.target.checked ? 'Oui' : 'Non';
      majEtatReglages();
    });
    $$('[data-annuler-reglages]').forEach(function (b) { b.addEventListener('click', function () { reglagesModifies = false; vueReglages(); brancherAide(); etatSynchro('', 'Modifications annulées'); }); });
    $$('[data-enregistrer]').forEach(function (b) { b.addEventListener('click', function (e) { e.preventDefault(); enregistrerReglages(false); }); });
    form.addEventListener('submit', function (e) { e.preventDefault(); enregistrerReglages(false); });
  }
  /** Seules les valeurs changées sont envoyées : un compteur avancé entre-temps ne bloque rien. */
  function changements(valeurs, avant) {
    var o = {};
    Object.keys(valeurs).forEach(function (k) { if (valeurs[k] !== avant[k]) o[k] = valeurs[k]; });
    return o;
  }
  function enregistrerReglages(confirme) {
    var avant = JSON.parse(reglagesInitial);
    var toutes = lireValeursReglages();
    var valeurs = changements(toutes, avant);
    var envoyer = function (conf) {
      var b = $('#form-reglages [data-enregistrer]');
      var retablir = JEF.attente(b, 'Enregistrement');
      etatSynchro('en-cours', 'Enregistrement');
      JEF.post('admin_reglages_maj', { data: { valeurs: valeurs, confirmer: conf } }).then(function (r) {
        retablir();
        JEF.toast(r.modifies.length ? r.modifies.length + ' réglage(s) enregistré(s)' : 'Aucun changement', 'ok');
        (r.avertissements || []).forEach(function (a) { JEF.toast(a); });
        reglages = null; reglagesModifies = false;
        reglagesInitial = JSON.stringify(lireValeursReglages()); majEtatReglages();
        try { sessionStorage.removeItem('jef_config'); } catch (x) { /* rien */ }
        etatSynchro('', 'Enregistré à ' + heureMaj(new Date()));
        charger(true);
      }).catch(function (err) {
        retablir(); majEtatReglages();
        if (err.code === 'confirmation') confirmer('Réglage sensible', err.message, 'Confirmer la modification', true).then(function (ok) { if (ok) envoyer(true); });
        else JEF.toast(err.message, 'erreur');
      });
    };
    if (avant.Mode_Test === 'OUI' && toutes.Mode_Test === 'NON' && !confirme) {
      confirmer('Passer en production', 'Les emails partiront aux vrais participants et les formulaires suivront les dates d\'ouverture. Les données de démonstration doivent être supprimées avant.', 'Passer en production', true)
        .then(function (ok) { if (ok) envoyer(false); });
    } else envoyer(false);
  }

  // ======================================================================
  // Journal, mode d'emploi, nouveautés
  // ======================================================================
  function vueJournal() {
    if (!journal) {
      JEF.rendre('#vue', h`${aidePage('journal')}<div class="chargement"><span class="rotation"></span>Chargement du journal</div>`);
      JEF.post('admin_journal').then(function (r) { journal = r.journal.map(function (j, i) { j.ID = 'J' + i; return j; }); if (vue === 'journal') { vueJournal(); brancherAide(); } }).catch(function (e) { JEF.toast(e.message, 'erreur'); });
      return;
    }
    var t = tableau('journal', {
      lignes: journal,
      colonnes: [
        { cle: 'date', titre: 'Date', val: function (j) { return JEF.date(j.Date, true); }, tri: function (j) { return new Date(j.Date).getTime() || 0; } },
        { cle: 'qui', titre: 'Qui', val: function (j) { return j.Utilisateur; } },
        { cle: 'action', titre: 'Action', val: function (j) { return j.Action; }, rendu: function (j) { return h`<b>${j.Action}</b>`; } },
        { cle: 'cible', titre: 'Dossier', val: function (j) { return j.Cible; }, rendu: function (j) { return j.Cible ? h`<button class="lien-nom mono" data-op="cible">${j.Cible}</button>` : ''; } },
        { cle: 'detail', titre: 'Détail', val: function (j) { return j.Detail; }, rendu: function (j) { return h`<span class="sous">${j.Detail}</span>`; } }
      ],
      pied: '300 dernières actions',
      action: function (op, j) { var id = String(j.Cible); var type = id.indexOf('JEF') === 0 ? 'STAG' : id.indexOf('ENT') === 0 || id.indexOf('SOC') === 0 ? 'ENT' : 'PRO'; if (trouver(type, id)) ouvrirFiche(type, id); }
    });
    JEF.rendre('#vue', h`${aidePage('journal')}${panneau('Actions du bureau', 'Inscrites automatiquement, non modifiables.', t.html, h`<button class="btn btn-s" id="b-recharger-journal">Recharger</button>`)}`);
    t.monter();
    $('#b-recharger-journal').addEventListener('click', function () { journal = null; vueJournal(); brancherAide(); });
  }

  function vueAide() {
    JEF.rendre('#vue', h`${aidePage('aide')}<section class="panneau texte-aide">${C.modeEmploi.map(function (s) {
      return h`<h3>${s.titre}</h3>${s.blocs.map(function (b) {
        if (b[0] === 'p') return h`<p>${b[1]}</p>`;
        if (b[0] === 'ol') return h`<ol>${b[1].map(function (x) { return h`<li>${x}</li>`; })}</ol>`;
        if (b[0] === 'ul') return h`<ul>${b[1].map(function (x) { return h`<li>${x}</li>`; })}</ul>`;
        if (b[0] === 'legende') return h`<div class="legende-couleurs">${b[1].map(function (x) { return tag(x[0], x[1]); })}</div>`;
        return '';
      })}`;
    })}</section>`);
  }

  function vueNouveautes() {
    JEF.rendre('#vue', h`${aidePage('nouveautes')}${C.nouveautes.map(function (n) {
      return panneau('Version ' + n.version, n.date, h`<ul style="margin:0;padding-left:18px;display:grid;gap:4px;">${n.points.map(function (p) { return h`<li>${p}</li>`; })}</ul>`);
    })}`);
  }

  // ======================================================================
  // Inscription sur place : badge immédiat, modèle selon le profil, sans repas par défaut
  // ======================================================================
  var BANDEAUX = { INVITE: ['Invité ACSES', '#6D28D9'], STAGIAIRE: ['Stagiaire', '#15528F'], EXPOSANT: ['Exposant', '#C2410C'], INTERVENANT: ['Intervenant', '#0E7490'], VISITEUR: ['Visiteur espace exposants', '#047857'], ACCOMPAGNANT: ['Accompagnant', '#BE185D'] };
  function modaleSurPlace(opts) {
    opts = opts || {};
    var surPlace = opts.surPlace !== false, profilInitial = BANDEAUX[opts.profil] ? opts.profil : 'INVITE';
    var accompagnables = D.stagiaires.filter(actif).map(function (l) { return [l.ID, nomComplet(l) + ' (stagiaire)']; })
      .concat(D.badges.filter(function (b) { return actifBadge(b) && b.Profil !== 'ACCOMPAGNANT' && b.Profil !== 'VISITEUR'; }).map(function (b) { return [b.ID, nomComplet(b) + ' (' + (PROFILS[b.Profil] || b.Profil) + ')']; }))
      .sort(function (a, b) { return a[1].localeCompare(b[1], 'fr'); });
    var ents = D.entreprises.filter(entrepriseActive).sort(function (a, b) { return String(a.Nom).localeCompare(String(b.Nom), 'fr'); });
    ouvrirModale(surPlace ? 'Inscription sur place' : (opts.titre || 'Ajouter une personne'), h`
      <fieldset class="champ"><legend class="legende">Profil, qui détermine le modèle du badge</legend>
        <div class="choix-profils">${Object.keys(BANDEAUX).map(function (k, i) {
          return h`<label class="option puce"><input type="radio" name="profil" value="${k}" ${brut(k === profilInitial ? 'checked' : '')}><span class="titre">${BANDEAUX[k][0]}</span></label>`;
        })}</div>
        <div class="apercu-bandeau" id="sp-bandeau"></div></fieldset>
      <div class="grille g2">
        <div class="champ"><label class="obligatoire" for="sp-prenom">Prénom</label><input id="sp-prenom" name="prenom" type="text" required></div>
        <div class="champ"><label class="obligatoire" for="sp-nom">Nom</label><input id="sp-nom" name="nom" type="text" required></div>
        <div class="champ"><label for="sp-fonction">Fonction</label><input id="sp-fonction" name="fonction" type="text"></div>
        <div class="champ"><label for="sp-email">Email</label><input id="sp-email" name="email" type="email"><span class="aide">Facultatif, pour envoyer le badge et les documents.</span></div>
        <div class="champ span2" id="sp-bloc-org"><label for="sp-org" id="sp-lib-org">Établissement ou organisme</label><input id="sp-org" name="organisme" type="text"></div>
        <div class="champ span2" id="sp-bloc-ent" hidden><label class="obligatoire" for="sp-ent">Entreprise partenaire</label>
          <select id="sp-ent" name="entrepriseId">${ents.length ? ents.map(function (e) { return h`<option value="${e.ID}">${e.Nom} (${e.Pass_Inclus}/${e.Quota} pass inclus)</option>`; }) : h`<option value="">Aucune entreprise : créez-la d'abord</option>`}</select></div>
        <div class="champ" id="sp-bloc-typo" hidden><label for="sp-typo">Formule</label><select id="sp-typo" name="typologie"><option value="ADHERENT">Adhérent</option><option value="NON_ADHERENT">Non-adhérent</option></select></div>
        <div class="champ span2" id="sp-bloc-acc" hidden><label for="sp-acc">Accompagne</label>
          <select id="sp-acc" name="accompagneId"><option value="">Personne choisie plus tard</option>${accompagnables.map(function (a) { return h`<option value="${a[0]}">${a[1]}</option>`; })}</select></div>
        <div class="champ span2" id="sp-bloc-theme" hidden><label for="sp-theme">Thème de l'intervention</label><input id="sp-theme" name="theme" type="text"></div>
        <div class="champ" id="sp-bloc-cr" hidden><label for="sp-cr">Demi-journée de visite</label><select id="sp-cr" name="creneauVisite">${D.creneaux.map(function (c) { return h`<option>${c.libelle}</option>`; })}</select></div>
      </div>
      <fieldset class="champ" id="sp-bloc-repas"><legend class="legende">Repas (aucun par défaut)</legend>${casesRepas('repas_', null, false)}</fieldset>
      <div class="champ" id="sp-bloc-regime"><label for="sp-regime">Régime alimentaire</label><input id="sp-regime" name="regime" type="text"></div>
      <div class="bandeau b-orange" id="sp-info-stag" hidden><span class="texte">Le dossier est validé tout de suite. La convention et la facture sont à régulariser ensuite depuis sa fiche, un email part à inscription@ pour le rappeler.</span></div>
      <label class="case"><input type="checkbox" name="present" ${brut(surPlace ? 'checked' : '')}> <span>La personne est là : la marquer présente</span></label>
      <label class="case"><input type="checkbox" name="envoyer" ${brut(surPlace ? '' : 'checked')}> <span>Envoyer le badge par email (sans email, le PDF s'ouvre pour l'impression)</span></label>`,
    [{ texte: 'Annuler' }, { texte: surPlace ? 'Créer et imprimer le badge' : 'Créer le badge', classe: 'btn-action', action: function (zone, btn) {
      if (!JEF.valider(zone)) return;
      var d = JEF.lireFormulaire(zone);
      if (d.profil === 'EXPOSANT' && !d.entrepriseId) { JEF.toast('Choisissez l\'entreprise partenaire.', 'erreur'); return; }
      d.repas = {}; Object.keys(D.repas).forEach(function (c) { d.repas[c] = d['repas_' + c]; });
      var fenetre = preparerFenetre('Préparation du badge');
      var retablir = JEF.attente(btn, 'Création du badge');
      JEF.post('sur_place', { data: d }, { delai: 120000 }).then(function (r) {
        fermerModale();
        if (!surPlace && r.envoye) { if (fenetre) fenetre.close(); JEF.toast(d.prenom + ' ' + d.nom + ' ajouté(e), badge ' + r.id + ' envoyé', 'ok'); charger(true); return; }
        JEF.toast(d.prenom + ' ' + d.nom + ' inscrit(e), badge ' + r.id + (r.envoye ? ' envoyé' : '') + (r.typePass === 'Supplémentaire' ? ', pass supplémentaire à facturer' : ''), 'ok');
        ouvrirPdfBase64(r.pdf, r.nom, fenetre);
        charger(true);
      }).catch(function (e) { retablir(); if (fenetre) fenetre.close(); JEF.toast(e.message, 'erreur'); });
    } }], 'large');
    function adapter() {
      var p = ($('#modale input[name=profil]:checked') || {}).value || 'INVITE';
      $('#sp-bloc-ent').hidden = p !== 'EXPOSANT';
      $('#sp-bloc-org').hidden = p === 'EXPOSANT';
      $('#sp-bloc-typo').hidden = p !== 'STAGIAIRE';
      $('#sp-bloc-cr').hidden = p !== 'VISITEUR';
      $('#sp-bloc-repas').hidden = p === 'VISITEUR';
      $('#sp-bloc-regime').hidden = p === 'VISITEUR';
      $('#sp-info-stag').hidden = p !== 'STAGIAIRE';
      $('#sp-bloc-acc').hidden = p !== 'ACCOMPAGNANT';
      $('#sp-bloc-theme').hidden = p !== 'INTERVENANT';
      if (p === 'ACCOMPAGNANT' && !adapter.repasAcc) { adapter.repasAcc = true; $$('#sp-bloc-repas input[type=checkbox]').forEach(function (c) { c.checked = true; }); }
      $('#sp-lib-org').textContent = p === 'STAGIAIRE' ? 'Établissement' : 'Établissement ou organisme';
      JEF.rendre('#sp-bandeau', h`<span>Badge imprimé avec le bandeau</span> <b style="background:${BANDEAUX[p][1]};">${BANDEAUX[p][0].toUpperCase()}</b>`);
    }
    $$('#modale input[name=profil]').forEach(function (r) { r.addEventListener('change', adapter); });
    adapter();
    $('#sp-prenom').focus();
  }

  // ======================================================================
  // v2.4 : participants par catégorie, questionnaires, programme,
  // invitations, communication
  // ======================================================================
  var CATEGORIES = {
    accompagnants: { profil: 'ACCOMPAGNANT', titre: 'Accompagnants', ajouter: 'Ajouter un accompagnant', indice: 'Conjoints ou proches des congressistes, pour les repas et la soirée. Ajoutés par le congressiste dans son inscription ou par le bureau ici.' },
    visiteurs: { profil: 'VISITEUR', titre: 'Visiteurs de l\'espace exposants', ajouter: 'Ajouter un visiteur', indice: 'Lien d\'invitation des visiteurs : jef.acses-asso.com/visiteur.html' },
    intervenants: { profil: 'INTERVENANT', titre: 'Intervenants', ajouter: 'Ajouter un intervenant', indice: 'Suivi logistique et preuves Qualiopi : CV, support, photo. Cliquez sur « Suivi » pour mettre à jour.' },
    invites: { profil: 'INVITE', titre: 'Invités de l\'ACSES', ajouter: 'Ajouter un invité', indice: 'Invités institutionnels et personnalités. Les invitations envoyées se suivent dans « Invitations ».' }
  };
  var COULEURS_PROFIL = { STAGIAIRE: '#15528F', BUREAU: '#0F172A', ACCOMPAGNANT: '#BE185D', EXPOSANT: '#C2410C', VISITEUR: '#047857', INVITE: '#6D28D9', INTERVENANT: '#0E7490' };
  var ETATS_INTERVENANT = ['À contacter', 'Contacté', 'Confirmé', 'Annulé'];

  function profilDe(l) { return l._type === 'STAG' ? (JEF.oui(l.Membre_Bureau) ? 'BUREAU' : 'STAGIAIRE') : l.Profil; }
  function libelleProfil(p) { return p === 'STAGIAIRE' ? 'Stagiaire' : p === 'BUREAU' ? 'Membre du bureau' : PROFILS[p] || p; }
  function tagProfil(p) { return h`<span class="tag nu" style="background:${COULEURS_PROFIL[p] || '#64748B'};color:#fff;">${libelleProfil(p)}</span>`; }
  function nomDeId(id) {
    if (!id) return '';
    var l = trouver(/^JEF/.test(id) ? 'STAG' : 'PRO', id);
    return l ? nomComplet(l) : id;
  }
  function tousParticipants() {
    return D.stagiaires.map(function (l) { return Object.assign({}, l, { _type: 'STAG' }); })
      .concat(D.badges.map(function (b) { return Object.assign({}, b, { _type: 'PRO' }); }));
  }

  /** Badges en lot : un seul PDF pour les lignes affichées (40 au plus). */
  function badgesEnLot(lignes, btn) {
    var ids = lignes.filter(function (l) { return prefixe(l) !== '9'; }).map(function (l) { return l.ID; });
    if (!ids.length) { JEF.toast('Aucun badge à imprimer dans cette liste.', 'erreur'); return; }
    if (ids.length > 40) JEF.toast('Les 40 premiers badges de la liste sont préparés. Filtrez pour imprimer la suite.');
    var fenetre = preparerFenetre('Préparation des badges');
    var retablir = JEF.attente(btn, 'Préparation');
    JEF.post('module', { data: { op: 'badges_lot', ids: ids.slice(0, 40) } }, { delai: 300000 }).then(function (r) {
      retablir(); ouvrirPdfBase64(r.pdf, r.nom, fenetre); JEF.toast(r.nombre + ' badge(s) dans le PDF', 'ok');
    }).catch(function (e) { retablir(); if (fenetre) fenetre.close(); JEF.toast(e.message, 'erreur'); });
  }

  // ----- Tous les participants ------------------------------------------------
  function vueParticipants() {
    var liste = tousParticipants();
    var parProfil = function (p) { return function (l) { return prefixe(l) !== '9' && (profilDe(l) === p || (p === 'STAGIAIRE' && profilDe(l) === 'BUREAU')); }; };
    var filtres = {
      tous: ['Tous', function (l) { return prefixe(l) !== '9'; }],
      STAGIAIRE: ['Stagiaires', parProfil('STAGIAIRE')], ACCOMPAGNANT: ['Accompagnants', parProfil('ACCOMPAGNANT')], EXPOSANT: ['Exposants', parProfil('EXPOSANT')],
      VISITEUR: ['Visiteurs', parProfil('VISITEUR')], INTERVENANT: ['Intervenants', parProfil('INTERVENANT')], INVITE: ['Invités', parProfil('INVITE')],
      presents: ['Présents', function (l) { return prefixe(l) !== '9' && estPresent(l); }],
      absents: ['Pas encore arrivés', function (l) { return prefixe(l) !== '9' && prefixe(l) !== '8' && !estPresent(l); }],
      envoyer: ['Badge à envoyer', function (l) { return prefixe(l) !== '9' && l.Email && !l.Badge_Envoye && (l._type === 'PRO' || /[45]/.test(prefixe(l))); }],
      annules: ['Annulés', function (l) { return prefixe(l) === '9'; }]
    };
    var courant = filtresPages.participants && filtres[filtresPages.participants] ? filtresPages.participants : 'tous';
    var t = tableau('participants', {
      lignes: liste.filter(filtres[courant][1]), triDefaut: 'nom', sensDefaut: 1,
      colonnes: [
        { cle: 'nom', titre: 'Personne', val: nomComplet, tri: function (l) { return normal(l.Nom); }, rendu: function (l) { return h`<button class="lien-nom" data-op="fiche">${nomComplet(l)}</button><div class="sous">${l.Fonction || ''}</div>`; } },
        { cle: 'id', titre: 'Badge', val: function (l) { return l.ID; }, rendu: function (l) { return h`<span class="mono">${l.ID}</span>`; } },
        { cle: 'profil', titre: 'Profil', val: function (l) { return libelleProfil(profilDe(l)); }, rendu: function (l) { return tagProfil(profilDe(l)); } },
        { cle: 'org', titre: 'Établissement ou organisme', val: function (l) { return l._type === 'STAG' ? l.Etablissement || '' : (l.Profil === 'EXPOSANT' ? ((entrepriseDe(l) || {}).Nom || l.Organisme || '') : (l.Profil === 'ACCOMPAGNANT' && l.Accompagne_ID ? 'Accompagne ' + nomDeId(l.Accompagne_ID) : l.Organisme || '')); } },
        { cle: 'repas', titre: 'Repas', val: function (l) { return ['JM', 'GALA', 'VM'].filter(function (c) { return JEF.oui(l['Repas_' + c]); }).join(' '); }, rendu: function (l) { return l.Profil === 'VISITEUR' ? h`<span class="sous">${l.Creneau_Visite}</span>` : repas3(l); }, filtre: false },
        { cle: 'etat', titre: 'Badge', val: function (l) { return l.Badge_Envoye ? 'envoyé' : 'à envoyer'; }, rendu: function (l) { return l._type === 'STAG' ? tagStatutStagiaire(l) : tagStatutBadge(l); } },
        { cle: 'presence', titre: 'Présence', val: function (l) { return estPresent(l) ? 'présent' : ''; }, rendu: boutonsPresence, filtre: false }
      ],
      clic: function (l) { ouvrirFiche(l._type, l.ID); },
      action: function (op, l, b) { if (op === 'fiche') ouvrirFiche(l._type, l.ID); else if (op === 'presence') basculerPresence(l._type, l, b); },
      vide: 'Personne dans cette catégorie.'
    });
    JEF.rendre('#vue', h`${aidePage('participants')}
      ${panneau('Tous les participants', 'Toutes les personnes qui ont un badge. Filtrez par catégorie, par présence ou dans les colonnes.',
        h`${puces('participants', Object.keys(filtres).map(function (k) { return [k, filtres[k][0], liste.filter(filtres[k][1]).length]; }), 'tous')}${t.html}`,
        h`<button class="btn btn-s" id="b-lot">Imprimer les badges affichés</button><button class="btn btn-s btn-primaire" id="b-ajouter">+ Ajouter une personne</button>`)}`);
    t.monter();
    brancherPuces('participants', vueParticipants);
    $('#b-lot').addEventListener('click', function () { badgesEnLot(tableCourante.lignes, $('#b-lot')); });
    $('#b-ajouter').addEventListener('click', function () { var p = filtres[courant] && CATEGORIES_PAR_PROFIL[courant] ? courant : 'INVITE'; if (courant === 'STAGIAIRE') ajouterStagiaire(); else if (courant === 'EXPOSANT') aller('entreprises'); else modaleSurPlace({ profil: p, surPlace: false }); });
  }
  var CATEGORIES_PAR_PROFIL = { ACCOMPAGNANT: 1, VISITEUR: 1, INTERVENANT: 1, INVITE: 1 };

  /** Ajouter un stagiaire : formulaire complet (convention) ou inscription express. */
  function ajouterStagiaire() {
    ouvrirModale('Ajouter un stagiaire', h`<div class="choix c2">
        <button type="button" class="option" data-choix="complet"><span><span class="titre">Inscription complète</span><small>Ouvre le formulaire public, parcours « J'inscris un stagiaire ». Convention et positionnement comme d'habitude.</small></span></button>
        <button type="button" class="option" data-choix="express"><span><span class="titre">Inscription express</span><small>Dossier validé tout de suite, badge imprimé. Convention et facture à régulariser ensuite.</small></span></button></div>`,
      [{ texte: 'Annuler' }]);
    $('[data-choix=complet]').addEventListener('click', function () { fermerModale(); window.open('inscription.html', '_blank', 'noopener'); });
    $('[data-choix=express]').addEventListener('click', function () { fermerModale(); modaleSurPlace({ profil: 'STAGIAIRE', surPlace: false }); });
  }

  // ----- Une catégorie de badges ------------------------------------------------
  function vueCategorie(page) {
    var cat = CATEGORIES[page], p = cat.profil;
    var liste = D.badges.filter(function (b) { return b.Profil === p; });
    var filtres = { tous: ['Tous', actifBadge], envoyer: ['Badge à envoyer', function (b) { return actifBadge(b) && b.Email && !b.Badge_Envoye; }],
      presents: ['Présents', function (b) { return actifBadge(b) && estPresent(b); }], annules: ['Annulés', function (b) { return !actifBadge(b); }] };
    if (p === 'INTERVENANT') {
      ETATS_INTERVENANT.forEach(function (e) { filtres['e' + e] = [e, function (b) { return actifBadge(b) && (b.Etat_Intervenant || 'À contacter') === e; }]; });
      filtres.docs = ['Documents manquants', function (b) { return actifBadge(b) && !(JEF.oui(b.CV_Recu) && JEF.oui(b.Support_Recu) && JEF.oui(b.Photo_Recue)); }];
    }
    if (p === 'ACCOMPAGNANT') filtres.apayer = ['À encaisser', function (b) { return actifBadge(b) && Number(b.Montant) > 0 && !b.Date_Paiement; }];
    var cle = 'cat_' + page;
    var courant = filtresPages[cle] && filtres[filtresPages[cle]] ? filtresPages[cle] : 'tous';
    var colonnes = [
      { cle: 'nom', titre: 'Personne', val: nomComplet, tri: function (b) { return normal(b.Nom); }, rendu: function (b) { return h`<button class="lien-nom" data-op="fiche">${nomComplet(b)}</button><div class="sous">${b.Fonction || b.Email || ''}</div>`; } },
      { cle: 'id', titre: 'Badge', val: function (b) { return b.ID; }, rendu: function (b) { return h`<span class="mono">${b.ID}</span>`; } },
      { cle: 'org', titre: p === 'ACCOMPAGNANT' ? 'Accompagne' : 'Organisme', val: function (b) { return p === 'ACCOMPAGNANT' ? nomDeId(b.Accompagne_ID) : b.Organisme || ''; },
        rendu: function (b) { return p === 'ACCOMPAGNANT' && b.Accompagne_ID ? h`<button class="lien-nom" data-op="accompagne">${nomDeId(b.Accompagne_ID)}</button>` : (p === 'ACCOMPAGNANT' ? '' : b.Organisme || ''); } }
    ];
    if (p === 'INTERVENANT') colonnes.push(
      { cle: 'theme', titre: 'Intervention', val: function (b) { return (b.Theme_Intervention || '') + ' ' + (b.Creneau_Intervention || ''); }, rendu: function (b) { return h`${b.Theme_Intervention || h`<span class="sous">À préciser</span>`}<div class="sous">${b.Creneau_Intervention || ''}</div>`; } },
      { cle: 'suivi', titre: 'Suivi', val: function (b) { return b.Etat_Intervenant || 'À contacter'; }, rendu: function (b) {
        var e = b.Etat_Intervenant || 'À contacter';
        var docs = [['CV', b.CV_Recu], ['Support', b.Support_Recu], ['Photo', b.Photo_Recue]];
        return h`${tag(e === 'Confirmé' ? 't-vert' : e === 'Annulé' ? 't-rouge' : e === 'Contacté' ? 't-bleu' : 't-orange', e)}<div class="docs-int">${docs.map(function (d) { return h`<span class="${JEF.oui(d[1]) ? 'on' : ''}">${d[0]}</span>`; })}</div>`; } });
    if (p === 'VISITEUR') colonnes.push({ cle: 'visite', titre: 'Visite', val: function (b) { return b.Creneau_Visite || ''; } });
    else colonnes.push({ cle: 'repas', titre: 'Repas', val: function (b) { return ['JM', 'GALA', 'VM'].filter(function (c) { return JEF.oui(b['Repas_' + c]); }).join(' '); }, rendu: repas3, filtre: false });
    if (p === 'ACCOMPAGNANT') colonnes.push({ cle: 'paiement', titre: 'Paiement', val: function (b) { return b.Date_Paiement ? 'payé' : 'à encaisser'; }, filtre: false,
      rendu: function (b) { return Number(b.Montant) > 0 ? h`<button class="btn btn-s ${b.Date_Paiement ? '' : 'btn-action'}" data-op="payer_badge">${b.Date_Paiement ? '✓ Payé le ' + JEF.date(b.Date_Paiement) : 'Encaisser ' + JEF.euros(b.Montant)}</button>` : h`<span class="sous">Gratuit</span>`; } });
    colonnes.push(
      { cle: 'etat', titre: 'Badge', val: function (b) { return b.Badge_Envoye ? 'envoyé' : 'à envoyer'; }, rendu: tagStatutBadge },
      { cle: 'presence', titre: 'Présence', val: function (b) { return estPresent(b) ? 'présent' : ''; }, rendu: boutonsPresence, filtre: false },
      { cle: 'action', titre: 'Action', val: function () { return ''; }, trier: false, filtre: false, rendu: function (b) {
        return h`${p === 'INTERVENANT' ? h`<button class="btn btn-s" data-op="suivi">Suivi</button> ` : ''}${b.Email ? h`<button class="btn btn-s ${b.Badge_Envoye ? '' : 'btn-action'}" data-op="badge_envoyer">${b.Badge_Envoye ? 'Renvoyer' : 'Envoyer'}</button>` : h`<button class="btn btn-s" data-op="badge_pdf">PDF</button>`}`; } });
    var t = tableau(cle, {
      lignes: liste.filter(filtres[courant][1]), triDefaut: 'nom', sensDefaut: 1, colonnes: colonnes,
      clic: function (b) { ouvrirFiche('PRO', b.ID); },
      action: function (op, b, btn) {
        if (op === 'fiche') ouvrirFiche('PRO', b.ID);
        else if (op === 'accompagne') ouvrirFiche(/^JEF/.test(b.Accompagne_ID) ? 'STAG' : 'PRO', b.Accompagne_ID);
        else if (op === 'presence') basculerPresence('PRO', b, btn);
        else if (op === 'suivi') modaleIntervenant(b);
        else executer('PRO', b.ID, op, {}, btn);
      },
      vide: 'Personne dans cette catégorie.'
    });
    var total = liste.filter(actifBadge);
    var resume = p === 'INTERVENANT' ? h`<div class="chiffres">${ETATS_INTERVENANT.map(function (e) {
        var n = total.filter(function (b) { return (b.Etat_Intervenant || 'À contacter') === e; }).length;
        return h`<button class="chiffre cliquable" data-puce-cat="e${e}"><div class="lib">${e}</div><div class="val">${n}</div></button>`; })}
        <button class="chiffre cliquable" data-puce-cat="docs"><div class="lib">Documents Qualiopi complets</div><div class="val">${total.filter(function (b) { return JEF.oui(b.CV_Recu) && JEF.oui(b.Support_Recu) && JEF.oui(b.Photo_Recue); }).length}<small style="font-size:14px;color:var(--texte-2)"> / ${total.length}</small></div><div class="det">CV, support et photo reçus</div></button></div>`
      : p === 'ACCOMPAGNANT' ? h`<div class="chiffres"><div class="chiffre"><div class="lib">Accompagnants</div><div class="val">${total.length}</div></div>
        <button class="chiffre cliquable" data-puce-cat="apayer"><div class="lib">À encaisser</div><div class="val">${JEF.euros(total.filter(function (b) { return !b.Date_Paiement; }).reduce(function (s, b) { return s + (Number(b.Montant) || 0); }, 0))}</div></button>
        <div class="chiffre"><div class="lib">Soirée de gala</div><div class="val">${total.filter(function (b) { return JEF.oui(b.Repas_GALA); }).length}</div><div class="det">couverts</div></div></div>` : '';
    JEF.rendre('#vue', h`${aidePage(page)}${resume}
      ${panneau(cat.titre, cat.indice, h`${puces(cle, Object.keys(filtres).map(function (k) { return [k, filtres[k][0], liste.filter(filtres[k][1]).length]; }), 'tous')}${t.html}`,
        h`${p === 'VISITEUR' ? h`<button class="btn btn-s" id="b-copier-lien">Copier le lien visiteurs</button>` : ''}${p === 'INTERVENANT' ? h`<button class="btn btn-s" id="b-analyser">Analyser le Drive</button><button class="btn btn-s" id="b-coord">Tableau de coordination PDF</button>` : ''}<button class="btn btn-s" id="b-lot">Imprimer les badges affichés</button><button class="btn btn-s btn-primaire" id="b-ajouter">+ ${cat.ajouter}</button>`)}`);
    t.monter();
    brancherPuces(cle, function () { vueCategorie(page); });
    $$('[data-puce-cat]').forEach(function (b) { b.addEventListener('click', function () { filtresPages[cle] = b.getAttribute('data-puce-cat'); vueCategorie(page); }); });
    $('#b-lot').addEventListener('click', function () { badgesEnLot(tableCourante.lignes, $('#b-lot')); });
    $('#b-ajouter').addEventListener('click', function () { modaleSurPlace({ profil: p, surPlace: false }); });
    var cl = $('#b-copier-lien'); if (cl) cl.addEventListener('click', function () { JEF.copier('https://jef.acses-asso.com/visiteur.html'); });
    var ba = $('#b-analyser'); if (ba) ba.addEventListener('click', function () { analyserDrive(ba); });
    var bc = $('#b-coord'); if (bc) bc.addEventListener('click', function () {
      var fenetre = preparerFenetre('Préparation du tableau'), retablir = JEF.attente(bc, 'Création du PDF');
      JEF.post('module', { data: { op: 'suivi_intervenants_pdf' } }, { delai: 300000 }).then(function (r) { retablir(); ouvrirPdfBase64(r.pdf, r.nom, fenetre); qualiopi = null; JEF.toast('Classé dans le Drive Qualiopi (indicateur 18)', 'ok'); })
        .catch(function (e) { retablir(); if (fenetre) fenetre.close(); JEF.toast(e.message, 'erreur'); });
    });
  }

  function analyserDrive(btn) {
    var retablir = JEF.attente(btn, 'Analyse du Drive Qualiopi');
    JEF.post('module', { data: { op: 'analyser_drive' } }, { delai: 300000 }).then(function (r) {
      retablir(); qualiopi = null;
      JEF.toast(r.retrouves ? r.retrouves + ' document(s) retrouvé(s) et coché(s)' : 'Aucun nouveau document trouvé. Le nom de l\'intervenant doit figurer dans le nom du fichier.', r.retrouves ? 'ok' : '');
      charger(true);
    }).catch(function (e) { retablir(); JEF.toast(e.message, 'erreur'); });
  }

  function modaleIntervenant(b) {
    var oui = function (v) { return brut(JEF.oui(v) ? 'checked' : ''); };
    var doc = function (type, libelle, recu, url, accept) {
      return h`<div class="doc-int ${JEF.oui(recu) ? 'ok' : ''}"><div><b>${JEF.oui(recu) ? '✓ ' : ''}${libelle}</b>${url ? h` <a href="${url}" target="_blank" rel="noopener">ouvrir</a>` : ''}</div>
        <label class="btn btn-s">${JEF.oui(recu) ? 'Remplacer' : 'Déposer'}<input type="file" class="sr" data-doc="${type}" accept="${accept}"></label></div>`;
    };
    ouvrirModale('Suivi de ' + nomComplet(b), h`
      <div class="bandeau b-bleu" style="margin:0;"><span class="texte">L'intervenant peut tout remplir lui-même dans son espace : CV, photo, support, objectif, besoins, hôtel et repas.</span>
        <span style="display:flex;gap:6px;flex-wrap:wrap;"><button type="button" class="btn btn-s" id="i-copier">Copier son lien</button>${b.Email ? h`<button type="button" class="btn btn-s btn-primaire" id="i-envoyer">Lui envoyer le lien</button>` : ''}</span></div>
      <fieldset class="champ"><legend class="legende">Documents (classés seuls dans le Drive Qualiopi)</legend><div class="docs-grille">
        ${doc('cv', 'CV (indicateur 21)', b.CV_Recu, b.CV_Fichier, '.pdf,.doc,.docx,.odt')}
        ${doc('support', 'Support (indicateur 19)', b.Support_Recu, b.Support_Fichier, '.pdf,.ppt,.pptx,.odp,.key')}
        ${doc('photo', 'Photo', b.Photo_Recue, b.Photo_Fichier, '.jpg,.jpeg,.png,.webp')}</div>
        <p class="indice" style="margin:6px 0 0;">Un diaporama de plus de 30 Mo se dépose directement dans le dossier « 03 - Supports et présentations » du Drive Qualiopi, avec le nom de l'intervenant dans le nom du fichier, puis « Analyser le Drive ».</p></fieldset>
      <div class="grille g2">
        <div class="champ span2"><label for="i-theme">Thème de l'intervention</label><input id="i-theme" name="theme" type="text" value="${b.Theme_Intervention || ''}"></div>
        <div class="champ"><label for="i-creneau">Jour et heure</label><input id="i-creneau" name="creneau" type="text" value="${b.Creneau_Intervention || ''}" placeholder="Ex. jeudi 10 h 30"></div>
        <div class="champ"><label for="i-etat">État</label><select id="i-etat" name="etat">${ETATS_INTERVENANT.map(function (e) { return h`<option ${brut((b.Etat_Intervenant || 'À contacter') === e ? 'selected' : '')}>${e}</option>`; })}</select></div>
      </div>
      ${b.Objectif_Intervention || b.Besoins_Techniques || b.Questions_Test || b.Resume_Intervention ? h`<section class="saisie-int"><h4>Saisi par l'intervenant${b.Maj_Intervenant ? ' le ' + JEF.date(b.Maj_Intervenant, true) : ''}</h4>${infos([['Objectif', b.Objectif_Intervention], ['Résumé', b.Resume_Intervention], ['Besoins techniques', b.Besoins_Techniques], ['Questions proposées pour le test', b.Questions_Test], ['Arrivée', b.Arrivee_Intervenant], ['Repas la veille', JEF.oui(b.Repas_Veille) ? 'Oui' : '']])}</section>` : ''}
      <fieldset class="champ"><legend class="legende">Documents reçus (cases cochées seules au dépôt)</legend><div class="choix c3">
        <label class="option puce"><input type="checkbox" name="cv" ${oui(b.CV_Recu)}><span class="titre">CV</span></label>
        <label class="option puce"><input type="checkbox" name="support" ${oui(b.Support_Recu)}><span class="titre">Support</span></label>
        <label class="option puce"><input type="checkbox" name="photo" ${oui(b.Photo_Recue)}><span class="titre">Photo</span></label></div></fieldset>
      <div class="grille g2">
        <div class="champ"><label for="i-hotel">Hôtel (nuits)</label><input id="i-hotel" name="hotel" type="text" value="${b.Hotel_Nuits || ''}" placeholder="Ex. mercredi et jeudi"></div>
        <div class="champ"><label for="i-frais">Frais pris en charge</label><input id="i-frais" name="frais" type="text" value="${b.Frais_Intervenant || ''}" placeholder="Ex. train, repas de la veille"></div>
        <div class="champ span2"><label for="i-liens">Notes et liens</label><textarea id="i-liens" name="liens" style="min-height:56px;">${b.Liens_Intervenant || ''}</textarea></div>
      </div>`,
    [{ texte: 'Annuler' }, { texte: 'Enregistrer', classe: 'btn-primaire', action: function (zone, btn) {
      var retablir = JEF.attente(btn, 'Enregistrement du suivi');
      JEF.post('module', { data: { op: 'intervenant_maj', id: b.ID, champs: JEF.lireFormulaire(zone) } }).then(function () { fermerModale(); JEF.toast('Suivi enregistré', 'ok'); charger(true); })
        .catch(function (e) { retablir(); JEF.toast(e.message, 'erreur'); });
    } }], 'large');
    var lien = function (envoyer, btn) {
      var retablir = JEF.attente(btn, envoyer ? 'Envoi du lien' : 'Préparation du lien');
      JEF.post('module', { data: { op: 'int_lien', id: b.ID, envoyer: envoyer } }).then(function (r) { retablir(); if (envoyer) JEF.toast('Lien envoyé à ' + b.Email, 'ok'); else JEF.copier(r.lien); })
        .catch(function (e) { retablir(); JEF.toast(e.message, 'erreur'); });
    };
    $('#i-copier').addEventListener('click', function () { lien(false, this); });
    var ie = $('#i-envoyer'); if (ie) ie.addEventListener('click', function () { lien(true, this); });
    $$('#modale [data-doc]').forEach(function (inp) { inp.addEventListener('change', function () {
      var f = inp.files[0]; if (!f) return;
      if (f.size > 30 * 1048576) { JEF.toast('Plus de 30 Mo : déposez ce fichier directement dans le Drive Qualiopi.', 'erreur'); return; }
      var lab = inp.closest('label'), retablir = JEF.attente(lab, 'Envoi et classement');
      var lect = new FileReader();
      lect.onload = function () {
        JEF.post('module', { data: { op: 'int_doc', id: b.ID, type: inp.getAttribute('data-doc'), fichier: { nom: f.name, type: f.type, base64: String(lect.result).split(',')[1] } } }, { delai: 300000 })
          .then(function (r) { retablir(); JEF.toast(r.nom + ' classé dans le Drive Qualiopi', 'ok'); fermerModale(); charger(true).then(function () { var nb = trouver('PRO', b.ID); if (nb) modaleIntervenant(nb); }); })
          .catch(function (e) { retablir(); JEF.toast(e.message, 'erreur'); });
      };
      lect.readAsDataURL(f);
    }); });
  }

  // ----- Questionnaires Qualiopi --------------------------------------------------
  var resultatsQ = {}, listeQ = null;
  var TYPES_Q = { unique: 'Choix unique', multiple: 'Choix multiples', note10: 'Note de 0 à 10', echelle: 'Satisfaction (4 niveaux)', echelle3: 'Satisfaction (3 niveaux)', acquis: 'Niveau d\'acquisition (début et fin)', ouinon: 'Oui ou non', texte: 'Réponse écrite' };
  function vueQuestionnaires() {
    if (!listeQ) {
      JEF.rendre('#vue', h`${aidePage('questionnaires')}<div class="chargement"><span class="rotation"></span>Chargement des questionnaires</div>`);
      JEF.post('q_liste').then(function (x) { listeQ = x; if (vue === 'questionnaires') { vueQuestionnaires(); brancherAide(); } }).catch(function (e) { JEF.toast(e.message, 'erreur'); });
      return;
    }
    var codes = listeQ.questionnaires.map(function (q) { return q.code; });
    var code = codes.indexOf(filtresPages.questionnaires) !== -1 ? filtresPages.questionnaires : codes[0];
    var def = listeQ.questionnaires.filter(function (q) { return q.code === code; })[0];
    var r = resultatsQ[code];
    var avertissements = h`${listeQ.modele2026 ? h`<div class="bandeau b-orange"><span class="texte"><b>Test de connaissances : questions du modèle 2026.</b> Remplacez-les par celles des intervenants 2027 avant l'ouverture.</span><button class="btn btn-s" data-lot-edit="TEST">Modifier le test</button></div>` : ''}
      ${listeQ.programmeSansObjectif ? h`<div class="bandeau b-violet"><span class="texte"><b>Évaluation des acquis :</b> elle se construit avec les objectifs saisis dans Programme, un questionnaire par jour. En attendant, les 3 compétences générales sont utilisées.</span><button class="btn btn-s" data-aller="programme">Programme</button></div>` : ''}`;
    var onglets = h`<div class="barre-filtres" role="group" aria-label="Questionnaire">${listeQ.questionnaires.map(function (q) {
      return h`<button class="puce-filtre" data-q="${q.code}" aria-pressed="${q.code === code ? 'true' : 'false'}">${q.titre}<span class="n">${q.reponses}</span></button>`; })}</div>`;
    if (!r) {
      JEF.rendre('#vue', h`${aidePage('questionnaires')}${avertissements}${onglets}<div class="chargement"><span class="rotation"></span>Chargement des réponses</div>`);
      brancherQ();
      JEF.post('q_resultats', { data: { q: code } }).then(function (x) { resultatsQ[code] = x; if (vue === 'questionnaires') { vueQuestionnaires(); brancherAide(); } }).catch(function (e) { JEF.toast(e.message, 'erreur'); });
      return;
    }
    var taux = r.eligibles ? Math.round(r.reponses / r.eligibles * 100) : 0;
    var pg = r.progression;
    var lot = def.lot;
    var editions = lot === 'TEST' ? [['TEST', 'Modifier le test']] : lot === 'ENTREPRISES' ? [['ENTREPRISES', 'Modifier les questions']] : [['SATISFACTION', 'Modifier la satisfaction']];
    JEF.rendre('#vue', h`${aidePage('questionnaires')}${avertissements}${onglets}
      <div class="chiffres">
        <div class="chiffre"><div class="lib">Réponses</div><div class="val">${r.reponses}<small style="font-size:14px;color:var(--texte-2)"> / ${r.eligibles}</small></div><div class="jauge2"><i style="width:${taux}%"></i></div><div class="det">taux de réponse ${taux} %</div></div>
        <div class="chiffre"><div class="lib">État</div><div class="val" style="font-size:20px;">${r.etat.ouvert ? '🟢 Ouvert' : '⚪ Fermé'}</div><div class="det">${r.etat.raison || (r.etat.ouvert ? 'Les participants peuvent répondre' : '')}</div></div>
        ${pg ? h`<div class="chiffre"><div class="lib">Bonnes réponses, entrée puis fin</div><div class="val" style="font-size:22px;">${pg.moyenneEntree === null ? '-' : pg.moyenneEntree + ' %'} → ${pg.moyenneFin === null ? '-' : pg.moyenneFin + ' %'}</div><div class="det">${pg.apparies} participant(s) ont fait les deux tests</div></div>
          <div class="chiffre"><div class="lib">Progression moyenne</div><div class="val">${pg.progressionMoyenne === null ? '-' : (pg.progressionMoyenne > 0 ? '+' : '') + pg.progressionMoyenne}</div><div class="det">points, par participant</div></div>` : ''}
        <div class="chiffre"><div class="lib">Qualiopi</div><div class="val" style="font-size:20px;">Indicateur${r.indicateurs.length > 1 ? 's' : ''} ${r.indicateurs.join(' et ')}</div><div class="det">Le rapport PDF y est rattaché</div></div>
      </div>
      ${panneau(def.titre, 'Les participants répondent depuis leur espace, ouvert par le QR « Mon espace » de leur badge. Pour lancer le questionnaire en salle, utilisez Animation en direct.',
        r.stats.length ? h`<div class="q-resultats">${r.stats.map(statQuestion)}</div>` : h`<p class="indice">Aucune question.</p>`,
        h`<button class="btn btn-s" id="q-actualiser">Actualiser</button>${lot === 'ACQUIS' ? h`<button class="btn btn-s" data-aller="programme">Objectifs : page Programme</button>` : ''}
          ${editions.map(function (x) { return h`<button class="btn btn-s" data-lot-edit="${x[0]}">${x[1]}</button>`; })}
          <button class="btn btn-s" id="q-rapport-ind">Rapport avec réponses individuelles</button><button class="btn btn-s btn-primaire" id="q-rapport">Créer et classer le rapport PDF</button>`)}
      ${panneauReglages('questionnaires', 'Ouverture des questionnaires', 'Automatique selon les journées, ou forcé ouvert ou fermé. En mode test, tout est ouvert.', ['Q_ENTREE', 'Q_FIN', 'Q_ACQUIS', 'Q_ENTREPRISES'])}`);
    brancherQ();
    $('#q-actualiser').addEventListener('click', function () { delete resultatsQ[code]; listeQ = null; vueQuestionnaires(); });
    [['#q-rapport', false], ['#q-rapport-ind', true]].forEach(function (x) {
      $(x[0]).addEventListener('click', function () {
        var b = $(x[0]), fenetre = preparerFenetre('Préparation du rapport'), retablir = JEF.attente(b, 'Création du rapport PDF');
        JEF.post('q_rapport', { data: { q: code, individuel: x[1] } }, { delai: 300000 }).then(function (rr) {
          retablir(); ouvrirPdfBase64(rr.pdf, rr.nom, fenetre); qualiopi = null;
          JEF.toast('Rapport classé dans le Drive Qualiopi et rattaché à l\'indicateur ' + r.indicateurs.join(' et '), 'ok');
        }).catch(function (e) { retablir(); if (fenetre) fenetre.close(); JEF.toast(e.message, 'erreur'); });
      });
    });
    monterPanneauxReglages();
  }
  function brancherQ() {
    $$('[data-q]').forEach(function (b) { b.addEventListener('click', function () { filtresPages.questionnaires = b.getAttribute('data-q'); vueQuestionnaires(); brancherAide(); }); });
    $$('[data-lot-edit]').forEach(function (b) { b.addEventListener('click', function () { modaleQuestions(b.getAttribute('data-lot-edit')); }); });
    $$('#vue [data-aller]').forEach(function (b) { b.addEventListener('click', function () { aller(b.getAttribute('data-aller')); }); });
  }

  function statQuestion(s) {
    var barre = function (lib, n, total, coul, bonne) {
      var pct = total ? Math.round(n / total * 100) : 0;
      return h`<div class="l"><span>${lib}${bonne ? h` <b style="color:var(--vert);">✓</b>` : ''}</span><div class="b"><i style="width:${pct}%;background:${coul};"></i></div><b>${n}</b></div>`;
    };
    var degrade = function (i, nb) { return ['#C8102E', '#EB7E0C', '#2575B3', '#1E7B45'].slice(4 - nb)[i] || 'var(--bleu-2)'; };
    var corps;
    if (s.type === 'texte') corps = s.textes.length ? h`<details><summary>${s.textes.length} réponse(s) écrite(s)</summary><ul class="verbatims">${s.textes.map(function (t) { return h`<li>${t}</li>`; })}</ul></details>` : h`<p class="indice" style="margin:0;">Aucune réponse écrite.</p>`;
    else if (s.type === 'acquis') corps = h`<div class="acquis-stats"><div><div class="indice">Au début</div><div class="barres">${Object.keys(s.debut).map(function (c) { return barre(c, s.debut[c], s.total, '#94A3B8'); })}</div></div>
      <div><div class="indice">À la fin</div><div class="barres">${Object.keys(s.fin).map(function (c, i) { return barre(c, s.fin[c], s.total, ['#C8102E', '#EB7E0C', '#1E7B45'][i]); })}</div></div></div>`;
    else if (s.type === 'note10') corps = h`<div style="margin-bottom:6px;">Note moyenne <b style="font-size:18px;">${s.moyenne === null ? '-' : s.moyenne + ' / 10'}</b></div>
      <div class="histo">${Object.keys(s.comptes).map(function (k) { var max = Math.max.apply(null, Object.keys(s.comptes).map(function (x) { return s.comptes[x]; }).concat([1])); return h`<div><i style="height:${Math.round(s.comptes[k] / max * 60)}px;background:${Number(k) >= 8 ? '#1E7B45' : Number(k) >= 5 ? '#2575B3' : '#EB7E0C'};"></i><small>${k}</small></div>`; })}</div>`;
    else {
      var cles = Object.keys(s.comptes), echelle = s.type === 'echelle' || s.type === 'echelle3' || s.type === 'ouinon';
      corps = h`<div class="barres">${cles.map(function (c, i) { var bonne = (s.bonnes || []).indexOf(c) !== -1; return barre(c, s.comptes[c], s.total, bonne ? 'var(--vert)' : echelle ? degrade(i, cles.length) : 'var(--bleu-2)', bonne); })}</div>
        ${s.tauxJuste !== undefined && s.tauxJuste !== null ? h`<div class="indice">Bonnes réponses : <b>${s.tauxJuste} %</b></div>` : ''}`;
    }
    return h`<div class="q-stat ${s.bloc === 'Satisfaction' ? 'q-sat' : ''}"><h4>${s.n}. ${s.question}</h4>${s.objectif ? h`<div class="indice">${s.objectif}</div>` : ''}${corps}</div>`;
  }

  function modaleQuestions(lot) {
    ouvrirModale('Questions', h`<div class="chargement"><span class="rotation"></span>Chargement</div>`, [{ texte: 'Fermer' }], 'large');
    JEF.post('q_questions', { data: { lot: lot } }).then(function (r) {
      var lignes = r.questions.slice();
      var rendre = function () {
        return h`${r.dejaRepondu ? h`<div class="bandeau b-orange"><span class="texte">Des réponses existent déjà. Changer l'ordre ou le texte fausse la comparaison : ajoutez plutôt des questions à la fin.</span></div>` : ''}
          <p class="indice" style="margin:0;">${lot === 'TEST' ? 'Questions communes au test d\'entrée et au test de fin, idéalement une par conférence. Indiquez les bonnes réponses : le score est calculé seul.' : 'Choix séparés par une barre verticale |. Les échelles vont toujours du moins bon (à gauche) au meilleur (à droite).'}</p>
          ${r.suggestions && r.suggestions.length ? h`<details class="suggestions" open><summary>Questions proposées par les intervenants (${r.suggestions.length})</summary>${r.suggestions.map(function (x) { return h`<div class="suggestion"><b>${x.intervenant}</b>${x.theme ? ' - ' + x.theme : ''}<div>${x.texte}</div></div>`; })}</details>` : ''}
          <div id="q-liste" style="display:grid;gap:10px;">${lignes.map(function (q, i) {
            return h`<div class="q-edit" data-i="${i}">
              <div class="q-edit-tete"><b>${i + 1}</b><select data-k="type">${Object.keys(TYPES_Q).filter(function (t) { return lot === 'ACQUIS' || t !== 'acquis'; }).map(function (t) { return h`<option value="${t}" ${brut(q.type === t ? 'selected' : '')}>${TYPES_Q[t]}</option>`; })}</select>
                <label class="case"><input type="checkbox" data-k="obligatoire" ${brut(q.obligatoire ? 'checked' : '')}> <span>Obligatoire</span></label>
                <span style="margin-left:auto;display:flex;gap:4px;"><button type="button" class="btn btn-s" data-m="haut" aria-label="Monter">↑</button><button type="button" class="btn btn-s" data-m="bas" aria-label="Descendre">↓</button><button type="button" class="btn btn-s btn-danger" data-m="suppr" aria-label="Supprimer">✕</button></span></div>
              <textarea data-k="question" rows="2" placeholder="Texte de la question">${q.question}</textarea>
              <div class="grille g2" ${brut(q.type === 'unique' || q.type === 'multiple' ? '' : 'hidden')} data-choix>
                <div class="champ"><label>Choix (séparés par |)</label><input data-k="choix" type="text" value="${q.choix}"></div>
                <div class="champ"><label>Bonne(s) réponse(s)</label><input data-k="bonnes" type="text" value="${q.bonnes}" placeholder="Vide si pas de note"></div></div>
              <div class="champ"><label>Objectif ou précision (facultatif)</label><input data-k="objectif" type="text" value="${q.objectif}"></div></div>`;
          })}</div>
          <button type="button" class="btn btn-s" id="q-ajout">+ Ajouter une question</button>`;
      };
      var lire = function () {
        lignes = $$('#q-liste .q-edit').map(function (z) { var o = {}; $$('[data-k]', z).forEach(function (el) { o[el.getAttribute('data-k')] = el.type === 'checkbox' ? el.checked : el.value; }); return o; });
      };
      var monter = function () {
        JEF.rendre('#modale-corps', rendre());
        $$('#q-liste .q-edit').forEach(function (z) {
          var i = Number(z.getAttribute('data-i'));
          $('[data-k=type]', z).addEventListener('change', function () { $('[data-choix]', z).hidden = ['unique', 'multiple'].indexOf(this.value) === -1; });
          $$('[data-m]', z).forEach(function (b) { b.addEventListener('click', function () {
            lire(); var m = b.getAttribute('data-m');
            if (m === 'suppr') lignes.splice(i, 1);
            else { var j = m === 'haut' ? i - 1 : i + 1; if (j < 0 || j >= lignes.length) return; var x = lignes[i]; lignes[i] = lignes[j]; lignes[j] = x; }
            monter();
          }); });
        });
        $('#q-ajout').addEventListener('click', function () { lire(); lignes.push({ question: '', type: lot === 'TEST' ? 'unique' : 'echelle', choix: '', bonnes: '', obligatoire: true, objectif: '' }); monter(); var t = $$('#q-liste textarea'); t[t.length - 1].focus(); });
      };
      ouvrirModale('Questions : ' + { TEST: 'tests d\'entrée et de fin', ACQUIS: 'évaluation des acquis', SATISFACTION: 'satisfaction (fin du dernier jour)', ENTREPRISES: 'satisfaction des entreprises' }[lot], h`<div></div>`,
        [{ texte: 'Annuler' }, { texte: 'Enregistrer les questions', classe: 'btn-primaire', action: function (zone, btn) {
          lire();
          var retablir = JEF.attente(btn, 'Enregistrement des questions');
          JEF.post('q_questions_maj', { data: { lot: lot, questions: lignes } }).then(function (x) {
            fermerModale(); JEF.toast(x.questions.length + ' question(s) enregistrée(s)', 'ok'); resultatsQ = {}; listeQ = null; if (vue === 'questionnaires') vueQuestionnaires();
          }).catch(function (e) { retablir(); JEF.toast(e.message, 'erreur'); });
        } }], 'large');
      monter();
    }).catch(function (e) { fermerModale(); JEF.toast(e.message, 'erreur'); });
  }

  // ----- Programme des journées ------------------------------------------------
  var programme = null;
  var progMode = 'planning';
  function vueProgramme() {
    if (programme && progMode === 'edition') { vueProgrammeEdition(); return; }
    if (programme) { vuePlanning(); return; }
    vueProgrammeEdition();
  }
  /** Planning des deux jours : tout est relié (intervenant, support, salle, animations, questions, régie). */
  var COULEURS_TYPE = { Accueil: '#64748B', Conférence: '#2575B3', Questions: '#DB2777', Salon: '#EB7E0C', Repas: '#0E9F6E', 'Assemblée générale': '#7C3AED', Soirée: '#B45309', Autre: '#94A3B8' };
  function vuePlanning() {
    var P = programme, ints = {};
    (P.intervenants || []).forEach(function (b) { ints[b.id] = b; });
    var jours = P.lignes.map(function (l) { return l.jour; }).filter(function (j, i, a) { return a.indexOf(j) === i; });
    var fin = function (l) {
      var m = String(l.duree || '').toLowerCase().replace(/\s/g, '').match(/^(\d{1,2})[h:](\d{0,2})/), min = m ? Number(m[1]) * 60 + (Number(m[2]) || 0) : (parseInt(l.duree, 10) || 0);
      var hm = String(l.heure || '').replace('h', ':').split(':'); if (!min || hm.length < 2) return '';
      var t = Number(hm[0]) * 60 + Number(hm[1]) + min; return ('0' + Math.floor(t / 60) % 24).slice(-2) + ':' + ('0' + t % 60).slice(-2);
    };
    var libJour = function (j) { return /^\d{4}-\d{2}-\d{2}$/.test(j) ? new Date(j + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) : (j || 'Sans date'); };
    var nbObj = P.lignes.filter(function (l) { return l.objectif; }).length, nbSup = P.lignes.filter(function (l) { return l.lienSupport || (ints[l.intervenantId] || {}).support; }).length;
    JEF.rendre('#vue', h`${aidePage('programme')}
      <div class="plan-tete"><div class="chiffres plan-chiffres">
        <div class="chiffre"><div class="lib">Séquences</div><div class="val">${P.lignes.length}</div></div>
        <div class="chiffre"><div class="lib">Objectifs pédagogiques</div><div class="val">${nbObj}</div></div>
        <div class="chiffre"><div class="lib">Supports reçus</div><div class="val">${nbSup}</div></div></div>
        <div class="plan-actions"><button class="btn btn-primaire" id="plan-editer">✎ Modifier le planning</button><a class="btn" href="regie.html" target="_blank" rel="noopener">Ouvrir la régie ↗</a><button class="btn" id="prog-pdf">Programme PDF</button></div></div>
      ${P.lignes.length ? h`<div class="planning" style="--n:${jours.length};">${jours.map(function (j) {
        return h`<section class="plan-jour"><h3>${libJour(j)}</h3>${P.lignes.map(function (l, i) { return [l, i]; }).filter(function (x) { return x[0].jour === j; }).map(function (x) {
          var l = x[0], b = ints[l.intervenantId], support = l.lienSupport || (b && b.support), couleur = COULEURS_TYPE[l.type] || '#94A3B8', serie = (P.series || {})[l.id], nbAnim = (P.animations || {})[l.id] || 0;
          return h`<article class="plan-seq" style="--t:${couleur};">
            <div class="plan-heure"><b>${l.heure || '--:--'}</b>${fin(l) ? h`<small>${fin(l)}</small>` : ''}</div>
            <div class="plan-corps">
              <div class="plan-type">${l.type}${l.salle ? ' - ' + l.salle : ''}</div>
              <div class="plan-theme">${l.theme || 'Séquence sans titre'}</div>
              ${b ? h`<button class="plan-interv" data-interv="${b.id}">🎤 ${b.nom}${b.organisme ? ' - ' + b.organisme : ''}</button>` : (l.intervenants ? h`<div class="plan-interv-texte">🎤 ${l.intervenants}</div>` : '')}
              ${l.objectif ? h`<div class="plan-obj">🎯 ${l.objectif}</div>` : ''}
              <div class="plan-liens">
                ${support ? h`<a class="plan-lien" href="${support}" target="_blank" rel="noopener">📎 Support</a>` : (b ? h`<span class="plan-lien manque">📎 Support attendu</span>` : '')}
                ${nbAnim ? h`<button class="plan-lien" data-aller="animation">✨ ${nbAnim} animation${nbAnim > 1 ? 's' : ''}</button>` : ''}
                ${serie ? h`<button class="plan-lien" data-aller="questions_salle">🙋 Questions ${serie.etat === 'Ouverte' ? '(ouvertes)' : ''}</button>` : ''}
                ${l.id ? h`<a class="plan-lien" href="${'regie.html#seq=' + l.id}" target="_blank" rel="noopener">🎬 Régie</a>` : ''}
              </div></div></article>`;
        })}</section>`;
      })}</div>` : h`<div class="vide-grand"><p>Le planning est vide.</p><button class="btn btn-primaire" id="plan-editer2">Construire le planning</button></div>`}`);
    var editer = function () { progMode = 'edition'; vueProgramme(); brancherAide(); };
    [$('#plan-editer'), $('#plan-editer2')].forEach(function (b) { if (b) b.addEventListener('click', editer); });
    $$('[data-interv]').forEach(function (b) { b.addEventListener('click', function () { var x = trouver('PRO', b.getAttribute('data-interv')); if (x) modaleIntervenant(x); }); });
    $$('#vue [data-aller]').forEach(function (b) { b.addEventListener('click', function () { aller(b.getAttribute('data-aller')); }); });
    var pdf = $('#prog-pdf'); if (pdf) pdf.addEventListener('click', function () {
      var fenetre = preparerFenetre('Préparation du programme'), retablir = JEF.attente(pdf, 'Création du programme PDF');
      JEF.post('module', { data: { op: 'programme_pdf' } }, { delai: 300000 }).then(function (r) { retablir(); ouvrirPdfBase64(r.pdf, r.nom, fenetre); qualiopi = null; JEF.toast('Programme classé dans le Drive Qualiopi (indicateurs 5 et 6)', 'ok'); })
        .catch(function (e) { retablir(); if (fenetre) fenetre.close(); JEF.toast(e.message, 'erreur'); });
    });
  }
  function vueProgrammeEdition() {
    if (!programme) {
      JEF.rendre('#vue', h`${aidePage('programme')}<div class="chargement"><span class="rotation"></span>Chargement du programme</div>`);
      JEF.post('module', { data: { op: 'programme_lire' } }).then(function (r) { programme = r; if (vue === 'programme') { vueProgramme(); brancherAide(); } }).catch(function (e) { JEF.toast(e.message, 'erreur'); });
      return;
    }
    var jours = D.creneaux.map(function (c) { return c.date; }).filter(function (d, i, a) { return d && a.indexOf(d) === i; });
    var ints = programme.intervenants || [];
    var nbObj = programme.lignes.filter(function (l) { return l.objectif; }).length;
    JEF.rendre('#vue', h`${aidePage('programme')}
      <div class="chiffres">
        <div class="chiffre"><div class="lib">Séquences</div><div class="val">${programme.lignes.length}</div></div>
        <div class="chiffre"><div class="lib">Objectifs pédagogiques</div><div class="val">${nbObj}</div><div class="det">Ils construisent l'évaluation des acquis</div></div>
        <button class="chiffre cliquable" data-aller="intervenants"><div class="lib">Intervenants</div><div class="val">${ints.length}</div><div class="det">Suivi, documents, espace intervenant</div></button>
      </div>
      ${panneau('Conducteur des journées', 'Une ligne par séquence. L\'objectif de chaque conférence crée la question de l\'évaluation des acquis du jour. Choisir l\'intervenant reprend son objectif s\'il l\'a saisi dans son espace.',
        h`<div class="prog-cartes" id="prog-lignes">${programme.lignes.map(function (l, i) {
            return h`<div class="prog-carte" data-i="${i}">
              <div class="prog-ligne1">
                <input data-k="jour" type="${/^\d{4}-/.test(l.jour) || !l.jour ? 'date' : 'text'}" value="${l.jour}" list="prog-jours" aria-label="Jour">
                <input data-k="heure" type="text" value="${l.heure}" placeholder="9:00" aria-label="Heure" class="court">
                <input data-k="duree" type="text" value="${l.duree}" placeholder="45 min" aria-label="Durée" class="court">
                <select data-k="type" aria-label="Type">${programme.types.map(function (t) { return h`<option ${brut(t === l.type ? 'selected' : '')}>${t}</option>`; })}</select>
                <input data-k="diaporama" type="text" value="${l.diaporama}" placeholder="Diapo n°" aria-label="Diaporama" class="court">
                <span class="prog-outils"><button class="btn btn-s" data-m="haut" aria-label="Monter">↑</button><button class="btn btn-s" data-m="bas" aria-label="Descendre">↓</button><button class="btn btn-s btn-danger" data-m="suppr" aria-label="Supprimer">✕</button></span>
              </div>
              <div class="grille g2">
                <div class="champ"><label>Séquence</label><input data-k="theme" type="text" value="${l.theme}" placeholder="Thème ou séquence"></div>
                <div class="champ"><label>Intervenant</label><select data-k="intervenantId"><option value="">Aucun ou saisie libre</option>${ints.map(function (b) { return h`<option value="${b.id}" ${brut(b.id === l.intervenantId ? 'selected' : '')}>${b.nom}${b.organisme ? ' (' + b.organisme + ')' : ''}</option>`; })}</select></div>
                <div class="champ span2"><label>Objectif pédagogique <span class="indice">(un verbe d'action : expliquer, identifier, analyser...)</span></label><input data-k="objectif" type="text" value="${l.objectif}" placeholder="Ex. Identifier les risques des panneaux photovoltaïques pour sécuriser leur intégration"></div>
                <div class="champ"><label>Intervenants affichés</label><input data-k="intervenants" type="text" value="${l.intervenants}" placeholder="Rempli seul si un intervenant est choisi"></div>
                <div class="champ"><label>Description</label><input data-k="description" type="text" value="${l.description}"></div>
                <div class="champ"><label>Salle</label><input data-k="salle" type="text" value="${l.salle || ''}" placeholder="Ex. Auditorium"></div>
                <div class="champ"><label>Lien du support <span class="indice">(sinon celui déposé par l'intervenant)</span></label><input data-k="lienSupport" type="url" value="${l.lienSupport || ''}" placeholder="https://..."></div>
                <div class="champ span2"><label>Consignes pour la régie</label><input data-k="notes" type="text" value="${l.notes}" placeholder="Ex. micro main, vidéo à 10:20, ouvrir les questions"></div>
              </div><input data-k="id" type="hidden" value="${l.id || ''}"></div>`;
          })}</div>
          <datalist id="prog-jours">${jours.map(function (j) { return h`<option value="${j}">`; })}</datalist>
          <div class="barre-enregistrer prog-pied"><button class="btn btn-s" id="prog-ajout">+ Ajouter une séquence</button><span style="flex:1;"></span><button class="btn btn-s btn-primaire" id="prog-enr">Enregistrer le programme</button></div>`,
        h`<button class="btn btn-s" id="prog-planning">← Voir le planning</button><button class="btn btn-s" id="prog-pdf">Créer et classer le programme PDF</button>`)}`);
    $('#prog-planning').addEventListener('click', function () { lire(); progMode = 'planning'; vueProgramme(); brancherAide(); });
    var lire = function () {
      programme.lignes = $$('#prog-lignes .prog-carte').map(function (tr) { var o = {}; $$('[data-k]', tr).forEach(function (el) { o[el.getAttribute('data-k')] = el.value.trim(); }); return o; });
    };
    $$('#prog-lignes [data-m]').forEach(function (b) { b.addEventListener('click', function () {
      lire(); var i = Number(b.closest('.prog-carte').getAttribute('data-i')), m = b.getAttribute('data-m');
      if (m === 'suppr') programme.lignes.splice(i, 1);
      else { var j = m === 'haut' ? i - 1 : i + 1; if (j < 0 || j >= programme.lignes.length) return; var x = programme.lignes[i]; programme.lignes[i] = programme.lignes[j]; programme.lignes[j] = x; }
      vueProgramme();
    }); });
    $$('#prog-lignes [data-k=intervenantId]').forEach(function (sel) { sel.addEventListener('change', function () {
      var b = ints.filter(function (x) { return x.id === sel.value; })[0], carte = sel.closest('.prog-carte');
      if (!b) return;
      if (!$('[data-k=objectif]', carte).value && b.objectif) $('[data-k=objectif]', carte).value = b.objectif;
      if (!$('[data-k=theme]', carte).value && b.theme) $('[data-k=theme]', carte).value = b.theme;
      $('[data-k=intervenants]', carte).value = b.nom + (b.organisme ? ' (' + b.organisme + ')' : '');
    }); });
    $('#prog-ajout').addEventListener('click', function () {
      lire(); var der = programme.lignes[programme.lignes.length - 1] || {};
      programme.lignes.push({ jour: der.jour || jours[0] || '', heure: '', duree: '', theme: '', description: '', intervenants: '', type: 'Conférence', diaporama: '', notes: '', objectif: '', intervenantId: '', id: '', salle: der.salle || '', lienSupport: '' });
      vueProgramme();
      var c = $$('#prog-lignes .prog-carte'); if (c.length) c[c.length - 1].scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    $('#prog-enr').addEventListener('click', function () {
      lire(); var b = $('#prog-enr'), retablir = JEF.attente(b, 'Enregistrement du programme');
      JEF.post('module', { data: { op: 'programme_maj', lignes: programme.lignes } }).then(function (r) { retablir(); programme = r; listeQ = null; resultatsQ = {}; animation = null; progMode = 'planning'; JEF.toast('Planning enregistré, évaluation des acquis mise à jour', 'ok'); vueProgramme(); })
        .catch(function (e) { retablir(); JEF.toast(e.message, 'erreur'); });
    });
    $('#prog-pdf').addEventListener('click', function () {
      var b = $('#prog-pdf'), fenetre = preparerFenetre('Préparation du programme'), retablir = JEF.attente(b, 'Création du programme PDF');
      JEF.post('module', { data: { op: 'programme_pdf' } }, { delai: 300000 }).then(function (r) { retablir(); ouvrirPdfBase64(r.pdf, r.nom, fenetre); qualiopi = null; JEF.toast('Programme classé dans le Drive Qualiopi (indicateurs 5 et 6)', 'ok'); })
        .catch(function (e) { retablir(); if (fenetre) fenetre.close(); JEF.toast(e.message, 'erreur'); });
    });
    $$('#vue [data-aller]').forEach(function (b) { b.addEventListener('click', function () { aller(b.getAttribute('data-aller')); }); });
  }

  // ----- Animation en direct (impulsions) ----------------------------------------
  var animation = null, apercuMinuteur = null;
  var TYPES_IMP = { nuage: ['☁️', 'Nuage de mots'], sondage: ['📊', 'Sondage'], etoiles: ['⭐', 'Étoiles de 1 à 5'], quiz: ['🎯', 'Quiz à dévoiler'], note: ['🔟', 'Note de 0 à 10'], questionnaire: ['📝', 'Lancer un questionnaire'], questions: ['🙋', 'Questions (ancien format)'] };
  function vueAnimation() {
    clearInterval(apercuMinuteur);
    if (!animation) {
      JEF.rendre('#vue', h`${aidePage('animation')}<div class="chargement"><span class="rotation"></span>Chargement</div>`);
      JEF.post('module', { data: { op: 'imp_liste' } }).then(function (r) { animation = r; if (vue === 'animation') { vueAnimation(); brancherAide(); } }).catch(function (e) { JEF.toast(e.message, 'erreur'); });
      return;
    }
    var A = animation;
    var parMoment = {};
    A.impulsions.forEach(function (i) { (parMoment[i.moment || 'Libre'] = parMoment[i.moment || 'Libre'] || []).push(i); });
    JEF.rendre('#vue', h`${aidePage('animation')}
      <div class="anim-tete">
        <div class="anim-direct ${A.active ? 'on' : ''}" id="anim-direct">${A.active ? h`<span class="point"></span> En direct` : 'Rien en direct'}</div>
        <span style="flex:1;"></span>
        <button class="btn btn-s" id="anim-copier">Copier le lien de l'écran</button>
        <a class="btn btn-s btn-primaire" href="${A.ecran}" target="_blank" rel="noopener">Ouvrir l'écran de projection</a>
        ${A.active ? h`<button class="btn btn-s btn-danger" id="anim-stop">Arrêter</button>` : ''}
      </div>
      <div class="anim-grille">
        <div>${A.moments.filter(function (m) { return parMoment[m]; }).map(function (m) {
          return panneau(m, '', h`<div class="anim-liste">${parMoment[m].map(function (i) {
            var t = TYPES_IMP[i.type] || ['', i.type];
            return h`<div class="anim-item ${i.id === A.active ? 'actif' : ''}" data-imp="${i.id}"><span class="ico">${t[0]}</span><div><b>${i.question}</b><small>${t[1]}${i.choix ? ' : ' + i.choix.split('|').join(', ') : ''} - ${i.reponses} réponse(s)</small></div>
              <span class="anim-actions">${i.id === A.active ? h`<span class="tag t-vert">En cours</span>` : h`<button class="btn btn-s btn-action" data-lancer-imp="${i.id}">▶ Lancer</button>`}
              <button class="btn btn-s" data-modif-imp="${i.id}" aria-label="Modifier">✎</button>${i.type !== 'questionnaire' && i.reponses ? h`<button class="btn btn-s" data-rapport-imp="${i.id}" title="Résultats en PDF, classés dans le Drive Qualiopi">PDF</button>` : ''}</span></div>`;
          })}</div>`);
        })}
        ${A.impulsions.length ? '' : h`<p class="indice">Aucune animation préparée. Ajoutez-en une, ou créez les animations conseillées.</p>`}
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px;"><button class="btn btn-primaire" id="anim-ajout">+ Nouvelle animation</button><button class="btn" id="anim-modeles">📚 Bibliothèque d'animations prêtes</button></div></div>
        <div>${panneau('Aperçu de l\'écran', 'Mis à jour toutes les 3 secondes.', h`<div id="anim-apercu" class="anim-apercu"><p class="indice">Lancez une animation pour voir les réponses arriver.</p></div>`)}</div>
      </div>`);
    $('#anim-copier').addEventListener('click', function () { JEF.copier(A.ecran); });
    var st = $('#anim-stop'); if (st) st.addEventListener('click', function () { lancerImp('', st); });
    $$('[data-lancer-imp]').forEach(function (b) { b.addEventListener('click', function () { lancerImp(b.getAttribute('data-lancer-imp'), b); }); });
    $$('[data-modif-imp]').forEach(function (b) { b.addEventListener('click', function () { modaleImpulsion(A.impulsions.filter(function (i) { return i.id === b.getAttribute('data-modif-imp'); })[0]); }); });
    $$('[data-rapport-imp]').forEach(function (b) { b.addEventListener('click', function () {
      var fenetre = preparerFenetre('Préparation des résultats'), retablir = JEF.attente(b, 'Création du PDF');
      JEF.post('module', { data: { op: 'imp_rapport', id: b.getAttribute('data-rapport-imp') } }, { delai: 300000 }).then(function (r) { retablir(); ouvrirPdfBase64(r.pdf, r.nom, fenetre); qualiopi = null; JEF.toast('Résultats classés dans le Drive Qualiopi', 'ok'); })
        .catch(function (e) { retablir(); if (fenetre) fenetre.close(); JEF.toast(e.message, 'erreur'); });
    }); });
    $('#anim-ajout').addEventListener('click', function () { modaleImpulsion(null); });
    var mo = $('#anim-modeles'); if (mo) mo.addEventListener('click', function () { modaleBibliotheque(mo); });
    if (A.active) { apercuImp(); apercuMinuteur = setInterval(function () { if (vue !== 'animation') { clearInterval(apercuMinuteur); return; } if (!document.hidden) apercuImp(); }, 3000); }
  }
  function lancerImp(id, btn) {
    var retablir = JEF.attente(btn, id ? 'Lancement' : 'Arrêt');
    JEF.post('module', { data: { op: 'imp_lancer', id: id } }).then(function (r) { retablir(); animation = r; vueAnimation(); JEF.toast(id ? 'En direct sur les téléphones et l\'écran' : 'Animation arrêtée', 'ok'); })
      .catch(function (e) { retablir(); JEF.toast(e.message, 'erreur'); });
  }
  function apercuImp() {
    JEF.post('module', { data: { op: 'imp_ecran' } }, { essais: 1, delai: 15000 }).then(function (r) {
      var z = $('#anim-apercu'); if (!z) return;
      var i = r.impulsion;
      if (!i) { JEF.rendre(z, h`<p class="indice">Rien en direct.</p>`); return; }
      var corps;
      if (i.type === 'nuage') corps = h`<div class="mini-nuage">${(i.mots || []).map(function (m) { var max = i.mots[0][1]; return h`<span style="font-size:${12 + Math.round(m[1] / max * 18)}px;">${m[0]}</span>`; })}</div>`;
      else if (i.type === 'sondage') corps = h`<div class="barres">${i.comptes.map(function (c) { return h`<div class="l"><span>${c[0]}</span><div class="b"><i style="width:${i.n ? Math.round(c[1] / i.n * 100) : 0}%;background:var(--bleu-2);"></i></div><b>${c[1]}</b></div>`; })}</div>`;
      else if (i.type === 'note') corps = h`<div class="val" style="font-size:34px;font-weight:800;">${i.moyenne === null ? '-' : i.moyenne} <small style="font-size:14px;">/ 10</small></div>`;
      else if (i.type === 'etoiles') corps = h`<div class="val" style="font-size:34px;font-weight:800;">${i.moyenne === null ? '-' : String(i.moyenne).replace('.', ',')} <small style="font-size:14px;">/ 5</small></div>`;
      else if (i.type === 'quiz') corps = h`<div class="barres">${i.comptes.map(function (c) { return h`<div class="l"><span>${c[0]}${i.revele && c[0] === i.bonne ? ' ✓' : ''}</span><div class="b"><i style="width:${i.n ? Math.round(c[1] / i.n * 100) : 0}%;background:${i.revele && c[0] === i.bonne ? 'var(--vert)' : 'var(--bleu-2)'};"></i></div><b>${c[1]}</b></div>`; })}</div>
        ${i.revele ? '' : h`<button class="btn btn-s btn-action" id="anim-reveler">Dévoiler la bonne réponse</button>`}`;
      else if (i.type === 'questions') corps = h`<div class="anim-questions">${(i.questions || []).map(function (q) { return h`<div class="${q.repondue ? 'repondue' : ''}"><b>${q.votes}</b><span>${q.texte}</span>
          <button class="btn btn-s" data-qrep="${q.id}">${q.repondue ? 'Rouvrir' : 'Répondue'}</button><button class="btn btn-s" data-qmasq="${q.id}" aria-label="Masquer">✕</button></div>`; })}${(i.questions || []).length ? '' : h`<p class="indice">Pas encore de question.</p>`}</div>`;
      else corps = h`<div class="val" style="font-size:34px;font-weight:800;">${i.n} <small style="font-size:14px;">/ ${i.attendus} réponses</small></div>`;
      JEF.rendre(z, h`<div class="anim-q">${i.type === 'questionnaire' ? i.titreQuestionnaire : i.question}</div><div class="indice">${i.type === 'questionnaire' ? '' : i.n + ' participant(s)'}</div>${corps}`);
      var rv = $('#anim-reveler', z); if (rv) rv.onclick = function () { JEF.post('module', { data: { op: 'imp_reveler' } }).then(apercuImp).catch(function (e) { JEF.toast(e.message, 'erreur'); }); };
      $$('[data-qrep]', z).forEach(function (b) { b.onclick = function () { JEF.post('module', { data: { op: 'imp_moderer', question: b.getAttribute('data-qrep'), action: 'repondue' } }).then(apercuImp); }; });
      $$('[data-qmasq]', z).forEach(function (b) { b.onclick = function () { JEF.post('module', { data: { op: 'imp_moderer', question: b.getAttribute('data-qmasq'), action: 'masquer' } }).then(apercuImp); }; });
    }).catch(function () { /* l'aperçu réessaie seul */ });
  }
  function modaleImpulsion(i) {
    i = i || { type: 'nuage', moment: 'Ouverture', question: '', choix: '', code: '' };
    ouvrirModale(i.id ? 'Modifier l\'animation' : 'Nouvelle animation', h`
      <fieldset class="champ"><legend class="legende">Type</legend><div class="choix-types">${Object.keys(TYPES_IMP).filter(function (t) { return t !== 'questions' || i.type === 'questions'; }).map(function (t) {
        return h`<label class="option puce"><input type="radio" name="type" value="${t}" ${brut(t === i.type ? 'checked' : '')}><span class="titre">${TYPES_IMP[t][0]} ${TYPES_IMP[t][1]}</span></label>`; })}</div></fieldset>
      <div class="champ" id="imp-bloc-q"><label class="obligatoire" for="imp-q">Question affichée</label><input id="imp-q" name="question" type="text" maxlength="300" value="${i.question}" placeholder="Ex. Un mot pour décrire votre métier"></div>
      <div class="champ" id="imp-bloc-choix"><label for="imp-choix">Choix (séparés par |)</label><input id="imp-choix" name="choix" type="text" value="${i.choix}" placeholder="Ex. CHU|CH|Clinique|EHPAD"></div>
      <div class="champ" id="imp-bloc-bonne"><label for="imp-bonne">Bonne réponse <span class="indice">(écrite comme l'un des choix, dévoilée par la régie)</span></label><input id="imp-bonne" name="bonne" type="text" value="${i.bonne || ''}"></div>
      <div class="champ"><label for="imp-seq">Séquence du planning <span class="indice">(la régie la propose au bon moment)</span></label><select id="imp-seq" name="sequence"><option value="">Aucune</option>${(animation.sequences || []).map(function (q) { return h`<option value="${q.id}" ${brut(q.id === i.sequence ? 'selected' : '')}>${q.libelle}</option>`; })}</select></div>
      <div class="champ" id="imp-bloc-code"><label for="imp-code">Questionnaire à lancer</label><select id="imp-code" name="code">${animation.questionnaires.map(function (q) { return h`<option value="${q.code}" ${brut(q.code === i.code ? 'selected' : '')}>${q.titre}</option>`; })}</select>
        <span class="aide">L'écran affiche « Sortez votre badge, scannez le QR Mon espace » avec le compteur de réponses. Sur les téléphones, un bouton ouvre directement le questionnaire.</span></div>
      <div class="champ"><label for="imp-moment">Moment</label><select id="imp-moment" name="moment">${animation.moments.map(function (m) { return h`<option ${brut(m === i.moment ? 'selected' : '')}>${m}</option>`; })}</select></div>`,
    [i.id ? { texte: 'Supprimer', classe: 'btn-danger', action: function () {
      confirmer('Supprimer l\'animation', 'Les réponses déjà reçues restent dans le classeur.', 'Supprimer', true).then(function (ok) {
        if (ok) JEF.post('module', { data: { op: 'imp_supprimer', id: i.id } }).then(function (r) { animation = r; vueAnimation(); }).catch(function (e) { JEF.toast(e.message, 'erreur'); });
      });
    } } : { texte: 'Annuler' }, { texte: 'Enregistrer', classe: 'btn-primaire', action: function (zone, btn) {
      var d = JEF.lireFormulaire(zone); d.op = 'imp_maj'; d.id = i.id || '';
      if (d.type !== 'questionnaire' && !d.question) { JEF.toast('Écrivez la question.', 'erreur'); return; }
      var retablir = JEF.attente(btn, 'Enregistrement');
      JEF.post('module', { data: d }).then(function (r) { fermerModale(); animation = r; vueAnimation(); }).catch(function (e) { retablir(); JEF.toast(e.message, 'erreur'); });
    } }]);
    function adapter() { var t = ($('#modale input[name=type]:checked') || {}).value; $('#imp-bloc-q').hidden = t === 'questionnaire'; $('#imp-bloc-choix').hidden = t !== 'sondage' && t !== 'quiz'; $('#imp-bloc-bonne').hidden = t !== 'quiz'; $('#imp-bloc-code').hidden = t !== 'questionnaire'; }
    $$('#modale input[name=type]').forEach(function (r) { r.addEventListener('change', adapter); }); adapter();
  }
  /** Bibliothèque d'animations prêtes : on coche, on ajoute. Celles déjà créées sont signalées. */
  function modaleBibliotheque(btn) {
    var retablir = JEF.attente(btn, 'Ouverture');
    JEF.post('module', { data: { op: 'imp_biblio' } }).then(function (r) {
      retablir();
      var parMoment = {}, ordre = [];
      r.modeles.forEach(function (m) { if (!parMoment[m.moment]) { parMoment[m.moment] = []; ordre.push(m.moment); } parMoment[m.moment].push(m); });
      ouvrirModale('Bibliothèque d\'animations', h`<p class="indice" style="margin:0 0 8px;">Inspirée des séances des JEF 2026. Cochez, ajoutez, puis modifiez le texte si besoin.</p>
        ${ordre.map(function (mo) { return h`<fieldset class="biblio-groupe"><legend>${mo}</legend>${parMoment[mo].map(function (m) {
          var t = TYPES_IMP[m.type] || ['', m.type];
          return h`<label class="biblio-ligne ${m.present ? 'present' : ''}"><input type="checkbox" name="b-${m.code}" value="${m.code}" ${brut(m.present ? 'disabled' : '')}><span class="biblio-ico">${t[0]}</span><span><b>${m.question}</b><small>${t[1]}${m.choix ? ' : ' + m.choix.split('|').join(', ') : ''}${m.present ? ' - déjà créée' : ''}</small></span></label>`;
        })}</fieldset>`; })}`, [
        { texte: 'Tout cocher', action: function (z) { $$('input[type=checkbox]:not(:disabled)', z).forEach(function (c) { c.checked = true; }); } },
        { texte: 'Ajouter la sélection', classe: 'btn-primaire', action: function (z, b) {
          var codes = $$('input[type=checkbox]:checked', z).map(function (c) { return c.value; });
          if (!codes.length) { JEF.toast('Cochez au moins une animation.', 'erreur'); return; }
          var ret = JEF.attente(b, 'Création');
          JEF.post('module', { data: { op: 'imp_biblio_ajouter', codes: codes } }, { delai: 120000 }).then(function (x) { ret(); fermerModale(); animation = x; vueAnimation(); JEF.toast(codes.length + ' animation(s) ajoutée(s)', 'ok'); })
            .catch(function (e) { ret(); JEF.toast(e.message, 'erreur'); });
        } }], 'large');
    }).catch(function (e) { retablir(); JEF.toast(e.message, 'erreur'); });
  }

  // ----- Invitations institutionnelles -----------------------------------------
  var invitations = null;
  function vueInvitations() {
    if (!invitations) {
      JEF.rendre('#vue', h`${aidePage('invitations')}<div class="chargement"><span class="rotation"></span>Chargement des invitations</div>`);
      JEF.post('module', { data: { op: 'invitations_lire' } }).then(function (r) { invitations = r; if (vue === 'invitations') { vueInvitations(); brancherAide(); } }).catch(function (e) { JEF.toast(e.message, 'erreur'); });
      return;
    }
    var liste = invitations.invitations;
    var filtres = { tous: ['Toutes', function () { return true; }] };
    invitations.statuts.forEach(function (s) { filtres[s] = [s, function (i) { return i.Statut === s; }]; });
    var courant = filtresPages.invitations && filtres[filtresPages.invitations] ? filtresPages.invitations : 'tous';
    var coulStatut = { 'À envoyer': 't-orange', 'Envoyée': 't-bleu', 'Accepte': 't-vert', 'Décline': 't-rouge', 'Sans réponse': 't-gris' };
    var t = tableau('invitations', {
      lignes: liste.filter(filtres[courant][1]), triDefaut: 'dest', sensDefaut: 1,
      colonnes: [
        { cle: 'dest', titre: 'Destinataire', val: function (i) { return i.Destinataire; }, rendu: function (i) { return h`<button class="lien-nom" data-op="ouvrir">${i.Destinataire}</button><div class="sous">${i.Niveau}</div>`; } },
        { cle: 'pers', titre: 'Personne', val: function (i) { return [i.Titre, i.Prenom, i.Nom].join(' ').trim(); }, rendu: function (i) { return h`${[i.Titre, i.Prenom, i.Nom].join(' ').trim()}<div class="sous">${i.Email || ''}</div>`; } },
        { cle: 'formule', titre: 'Formule', val: function (i) { return i.Formule; } },
        { cle: 'gere', titre: 'Suivi par', val: function (i) { return i.Gere_par || ''; } },
        { cle: 'statut', titre: 'Statut', val: function (i) { return i.Statut; }, rendu: function (i) { return tag(coulStatut[i.Statut] || 't-gris', i.Statut); } },
        { cle: 'badges', titre: 'Badges', val: function (i) { return i.Badges || ''; }, rendu: function (i) { return i.Badges ? h`<span class="mono sous">${i.Badges}</span>` : (i.Statut === 'Décline' ? '' : h`<button class="btn btn-s" data-op="badges">Accepte : créer les badges</button>`); } }
      ],
      clic: function (i) { modaleInvitation(i); },
      action: function (op, i) { if (op === 'badges') modaleBadgesInvitation(i); else modaleInvitation(i); },
      pied: 'Cliquez sur une ligne pour modifier l\'invitation', vide: 'Aucune invitation. Ajoutez-en une ou importez votre liste.'
    });
    var n = function (s) { return liste.filter(function (i) { return i.Statut === s; }).length; };
    JEF.rendre('#vue', h`${aidePage('invitations')}
      <div class="chiffres">${invitations.statuts.map(function (s) { return h`<button class="chiffre cliquable" data-puce-inv="${s}"><div class="lib">${s}</div><div class="val">${n(s)}</div></button>`; })}</div>
      ${panneau('Invitations institutionnelles', 'Préfecture, ARS, SDIS, FHF, élus... Statut, formule et badges des invités au même endroit.',
        h`${puces('invitations', Object.keys(filtres).map(function (k) { return [k, filtres[k][0], liste.filter(filtres[k][1]).length]; }), 'tous')}${t.html}`,
        h`<button class="btn btn-s" id="inv-import">Importer une liste</button><button class="btn btn-s btn-primaire" id="inv-ajout">+ Ajouter une invitation</button>`)}`);
    t.monter();
    brancherPuces('invitations', vueInvitations);
    $$('[data-puce-inv]').forEach(function (b) { b.addEventListener('click', function () { filtresPages.invitations = b.getAttribute('data-puce-inv'); vueInvitations(); }); });
    $('#inv-ajout').addEventListener('click', function () { modaleInvitation(null); });
    $('#inv-import').addEventListener('click', modaleImportInvitations);
  }

  function modaleInvitation(i) {
    i = i || { Niveau: 'Départemental', Formule: 'Gratuite avec repas', Statut: 'À envoyer', Repas_JM: 'OUI', Repas_GALA: 'OUI', Repas_VM: 'OUI' };
    var sel = function (nom, liste, v) { return h`<select name="${nom}">${liste.map(function (x) { return h`<option ${brut(x === v ? 'selected' : '')}>${x}</option>`; })}</select>`; };
    ouvrirModale(i.ID ? 'Invitation ' + i.ID : 'Nouvelle invitation', h`
      <div class="grille g2">
        <div class="champ span2"><label class="obligatoire" for="inv-dest">Destinataire (organisme)</label><input id="inv-dest" name="destinataire" type="text" required value="${i.Destinataire || ''}" placeholder="Ex. Préfecture des Pyrénées-Atlantiques"></div>
        <div class="champ"><label>Niveau</label>${sel('niveau', ['Départemental', 'Régional', 'National', 'Local'], i.Niveau)}</div>
        <div class="champ"><label>Titre ou fonction</label><input name="titre" type="text" value="${i.Titre || ''}" placeholder="Ex. Monsieur le Préfet"></div>
        <div class="champ"><label>Prénom</label><input name="prenom" type="text" value="${i.Prenom || ''}"></div>
        <div class="champ"><label>Nom</label><input name="nom" type="text" value="${i.Nom || ''}"></div>
        <div class="champ"><label>Email</label><input name="email" type="email" value="${i.Email || ''}"></div>
        <div class="champ"><label>Suivi par</label><input name="gerePar" type="text" value="${i.Gere_par || ''}" placeholder="Membre du bureau"></div>
        <div class="champ span2"><label>Adresse postale</label><input name="adresse" type="text" value="${i.Adresse || ''}"></div>
        <div class="champ"><label>Formule</label>${sel('formule', invitations.formules, i.Formule)}</div>
        <div class="champ"><label>Statut</label>${sel('statut', invitations.statuts, i.Statut)}</div>
      </div>
      <fieldset class="champ"><legend class="legende">Repas offerts</legend><div class="choix c3">${[['repasJM', 'Repas_JM', 'JM'], ['repasGALA', 'Repas_GALA', 'GALA'], ['repasVM', 'Repas_VM', 'VM']].map(function (r) {
        return h`<label class="option puce"><input type="checkbox" name="${r[0]}" ${brut(JEF.oui(i[r[1]]) ? 'checked' : '')}><span class="titre">${(D.repas[r[2]] || {}).libelle || r[2]}</span></label>`; })}</div></fieldset>
      <div class="champ"><label>Notes</label><textarea name="notes" style="min-height:56px;">${i.Notes || ''}</textarea></div>`,
    [i.ID ? { texte: 'Supprimer', classe: 'btn-danger', action: function () {
      confirmer('Supprimer l\'invitation', 'L\'invitation à ' + i.Destinataire + ' sera supprimée. Les badges déjà créés restent.', 'Supprimer', true).then(function (ok) {
        if (ok) JEF.post('module', { data: { op: 'invitation_supprimer', id: i.ID } }).then(function (r) { invitations = r; vueInvitations(); JEF.toast('Invitation supprimée', 'ok'); }).catch(function (e) { JEF.toast(e.message, 'erreur'); });
      });
    } } : { texte: 'Annuler' },
    { texte: 'Enregistrer', classe: 'btn-primaire', action: function (zone, btn) {
      if (!JEF.valider(zone)) return;
      var d = JEF.lireFormulaire(zone); d.op = 'invitation_maj'; d.id = i.ID || '';
      var retablir = JEF.attente(btn, 'Enregistrement');
      JEF.post('module', { data: d }).then(function (r) { fermerModale(); invitations = r; vueInvitations(); JEF.toast('Invitation enregistrée', 'ok'); })
        .catch(function (e) { retablir(); JEF.toast(e.message, 'erreur'); });
    } }], 'large');
  }

  function modaleBadgesInvitation(i) {
    var ligne = function (n) { return h`<div class="grille g3" data-pers><input type="text" data-k="prenom" placeholder="Prénom" value="${n === 0 ? i.Prenom || '' : ''}"><input type="text" data-k="nom" placeholder="Nom" value="${n === 0 ? i.Nom || '' : ''}"><input type="text" data-k="fonction" placeholder="Fonction" value="${n === 0 ? i.Titre || '' : ''}"></div>`; };
    ouvrirModale('Badges pour ' + i.Destinataire, h`<p class="indice" style="margin:0;">Un badge « Invité ACSES » par personne, avec les repas de la formule (${i.Formule}). L'invitation passe en « Accepte ».</p>
      <div id="inv-pers" style="display:grid;gap:6px;">${ligne(0)}</div>
      <button type="button" class="btn btn-s" id="inv-plus">+ Une personne de plus</button>
      <label class="case"><input type="checkbox" name="envoyer" ${brut(i.Email ? 'checked' : '')}> <span>Envoyer les badges par email (${i.Email || 'pas d\'email'})</span></label>`,
    [{ texte: 'Annuler' }, { texte: 'Créer les badges', classe: 'btn-primaire', action: function (zone, btn) {
      var pers = $$('[data-pers]', zone).map(function (z) { var o = {}; $$('[data-k]', z).forEach(function (el) { o[el.getAttribute('data-k')] = el.value.trim(); }); return o; }).filter(function (p) { return p.nom; });
      var retablir = JEF.attente(btn, 'Création');
      JEF.post('module', { data: { op: 'invitation_badges', id: i.ID, personnes: pers, envoyer: $('[name=envoyer]', zone).checked } }, { delai: 180000 }).then(function (r) {
        fermerModale(); invitations = null; JEF.toast(r.badges.length + ' badge(s) créé(s) : ' + r.badges.join(', '), 'ok'); charger(true);
      }).catch(function (e) { retablir(); JEF.toast(e.message, 'erreur'); });
    } }], 'large');
    $('#inv-plus').addEventListener('click', function () { var d = document.createElement('div'); JEF.rendre(d, ligne(1)); $('#inv-pers').appendChild(d.firstElementChild); });
  }

  function modaleImportInvitations() {
    ouvrirModale('Importer des invitations', h`<p style="margin:0;">Fichier CSV (Excel : Enregistrer sous, CSV point-virgule) avec une ligne de titres. Colonnes reconnues :
      <b>Destinataire</b>, Niveau, Titre, Nom, Prénom, Email, Adresse, Formule, Suivi par, Notes.</p>
      <div class="champ"><label for="inv-fichier">Fichier CSV</label><input id="inv-fichier" type="file" accept=".csv,text/csv"></div>
      <div id="inv-apercu" class="indice"></div>`,
    [{ texte: 'Annuler' }, { texte: 'Importer', classe: 'btn-primaire', action: function (zone, btn) {
      var f = $('#inv-fichier').files[0];
      if (!f) { JEF.toast('Choisissez un fichier.', 'erreur'); return; }
      var retablir = JEF.attente(btn, 'Import');
      lireFichierTexte(f).then(function (texte) {
        var lignes = analyserCSV(texte);
        var tete = (lignes.shift() || []).map(enteteNormal);
        var col = function (noms) { for (var k = 0; k < noms.length; k++) { var x = tete.indexOf(noms[k]); if (x !== -1) return x; } return -1; };
        var c = { destinataire: col(['destinataire', 'organisme', 'structure']), niveau: col(['niveau']), titre: col(['titre', 'fonction']), nom: col(['nom']), prenom: col(['prenom']),
          email: col(['email', 'mail', 'courriel']), adresse: col(['adresse']), formule: col(['formule']), gerePar: col(['suivi par', 'gere par', 'gere']), notes: col(['notes', 'remarques']) };
        if (c.destinataire === -1) throw new Error('Colonne « Destinataire » introuvable.');
        var objets = lignes.map(function (l) { var o = {}; Object.keys(c).forEach(function (k) { o[k] = c[k] === -1 ? '' : String(l[c[k]] || '').trim(); }); return o; }).filter(function (o) { return o.destinataire; });
        return JEF.post('module', { data: { op: 'invitations_importer', lignes: objets } });
      }).then(function (r) { fermerModale(); invitations = r; vueInvitations(); JEF.toast(r.importees + ' invitation(s) importée(s)', 'ok'); })
        .catch(function (e) { retablir(); JEF.toast(e.message, 'erreur'); });
    } }]);
  }

  // ----- Communication : emails groupés, relances, bilan ------------------------
  function vueCommunication() {
    var cats = [['STAGIAIRE', 'Stagiaires'], ['ACCOMPAGNANT', 'Accompagnants'], ['EXPOSANT', 'Exposants'], ['VISITEUR', 'Visiteurs'], ['INVITE', 'Invités'], ['INTERVENANT', 'Intervenants']];
    JEF.rendre('#vue', h`${aidePage('communication')}
      ${panneau('Email groupé', 'Un email personnalisé par destinataire, envoyé depuis inscription@. Vérifiez le nombre avant d\'envoyer : Google limite les envois quotidiens.', h`<form id="f-emails" novalidate>
        <fieldset class="champ"><legend class="legende obligatoire">Destinataires</legend><div class="choix c3">${cats.map(function (c) { return h`<label class="option puce"><input type="checkbox" name="cat_${c[0]}"><span class="titre">${c[1]}</span></label>`; })}</div></fieldset>
        <div class="champ" id="bloc-statut"><label for="em-statut">Stagiaires concernés</label><select id="em-statut" name="statut"><option value="">Tous les inscrits</option><option value="valides">Dossiers validés seulement</option><option value="en_cours">Dossiers en cours (document signé attendu)</option><option value="attente">Liste d'attente</option></select></div>
        <div class="champ"><label class="obligatoire" for="em-objet">Objet</label><input id="em-objet" name="objet" type="text" maxlength="150" required placeholder="Ex. Informations pratiques pour Biarritz"></div>
        <div class="champ"><label class="obligatoire" for="em-message">Message</label><textarea id="em-message" name="message" required style="min-height:170px;" placeholder="Bonjour {{Prenom}},&#10;&#10;..."></textarea>
          <span class="aide">{{Prenom}} et {{Nom}} sont remplacés pour chaque personne. Une ligne vide sépare les paragraphes.</span></div>
        <label class="case"><input type="checkbox" name="lienEspace" checked> <span>Ajouter le bouton « Mon espace participant » (programme et questionnaires)</span></label>
        <div id="em-compte" class="bandeau b-gris" hidden></div>
        <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:10px;"><button type="button" class="btn" id="em-compter">Compter les destinataires</button><button type="submit" class="btn btn-action" id="em-envoyer">Envoyer</button></div></form>`)}
      <div class="grille g2">
        ${panneau('Relances', 'Documents signés manquants et factures non réglées. Au plus une relance par semaine et par dossier.', h`<p class="indice" style="margin-top:0;">Les relances automatiques sont désactivées par défaut. Ce bouton relance tout de suite les dossiers concernés, avec les délais des réglages.</p>
          <button class="btn btn-l" id="b-relancer" style="width:100%;justify-content:center;">Relancer maintenant</button>`)}
        ${panneau('Bilan de l\'édition', 'Un PDF de synthèse : participants, présence, satisfaction, progression, restauration et finances.', h`<p class="indice" style="margin-top:0;">Déposé dans le Drive de l'édition et dans le dossier Qualiopi de l'année.</p>
          <button class="btn btn-l btn-primaire" id="b-bilan" style="width:100%;justify-content:center;">Générer le bilan PDF</button>`)}
      </div>
      ${panneauReglages('relances', 'Réglages des relances', 'Activez seulement si vous le souhaitez : un envoi part alors chaque matin vers 8 h.', ['Relance_Auto_Dossiers', 'Relance_Dossiers_Jours', 'Relance_Auto_Factures', 'Relance_Factures_Jours'])}`);
    var form = $('#f-emails');
    var cible = function () {
      var d = JEF.lireFormulaire(form);
      return { categories: cats.map(function (c) { return c[0]; }).filter(function (c) { return d['cat_' + c]; }), statut: d.statut };
    };
    var majStatut = function () { $('#bloc-statut').hidden = !$('[name=cat_STAGIAIRE]', form).checked; };
    form.addEventListener('change', function () { majStatut(); $('#em-compte').hidden = true; });
    majStatut();
    var compter = function () {
      var c = cible();
      if (!c.categories.length) { JEF.toast('Cochez au moins une catégorie.', 'erreur'); return Promise.reject(new Error('')); }
      return JEF.post('module', { data: { op: 'emails_cibles', cible: c } }).then(function (r) {
        var z = $('#em-compte'); z.hidden = false;
        JEF.rendre(z, h`<span class="texte"><b>${r.nombre} destinataire(s)</b>, ${r.quota} emails encore possibles aujourd'hui.${r.apercu.length ? h`<br><span class="sous">${r.apercu.join(', ')}${r.nombre > r.apercu.length ? '...' : ''}</span>` : ''}</span>`);
        return r;
      });
    };
    $('#em-compter').addEventListener('click', function () { compter().catch(function (e) { if (e.message) JEF.toast(e.message, 'erreur'); }); });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!JEF.valider(form)) return;
      compter().then(function (r) {
        if (!r.nombre) { JEF.toast('Aucun destinataire.', 'erreur'); return; }
        return confirmer('Envoyer l\'email groupé', 'L\'email « ' + $('#em-objet').value + ' » va partir vers ' + r.nombre + ' personne(s). Cet envoi ne peut pas être annulé.', 'Envoyer ' + r.nombre + ' email(s)', false).then(function (ok) {
          if (!ok) return;
          var d = JEF.lireFormulaire(form), b = $('#em-envoyer'), retablir = JEF.attente(b, 'Envoi en cours');
          return JEF.post('module', { data: { op: 'emails_envoyer', cible: cible(), objet: d.objet, message: $('#em-message').value, lienEspace: d.lienEspace } }, { delai: 330000 }).then(function (x) {
            retablir(); JEF.toast(x.envoyes + ' email(s) envoyé(s)' + (x.erreurs ? ', ' + x.erreurs + ' erreur(s)' : '') + (x.restants ? ', ' + x.restants + ' restant(s) : relancez l\'envoi' : ''), x.erreurs ? 'erreur' : 'ok');
          }).catch(function (err) { retablir(); JEF.toast(err.message, 'erreur'); });
        });
      }).catch(function (err) { if (err && err.message) JEF.toast(err.message, 'erreur'); });
    });
    $('#b-relancer').addEventListener('click', function () {
      confirmer('Relancer maintenant', 'Les dossiers sans document signé et les factures non réglées au-delà des délais des réglages reçoivent une relance par email.', 'Relancer', false).then(function (ok) {
        if (!ok) return;
        var b = $('#b-relancer'), retablir = JEF.attente(b, 'Relances en cours');
        JEF.post('module', { data: { op: 'relances_lancer' } }, { delai: 330000 }).then(function (r) { retablir(); JEF.toast(r.dossiers + ' dossier(s) et ' + r.factures + ' facture(s) relancé(s)', 'ok'); charger(true); })
          .catch(function (e) { retablir(); JEF.toast(e.message, 'erreur'); });
      });
    });
    $('#b-bilan').addEventListener('click', function () {
      var b = $('#b-bilan'), fenetre = preparerFenetre('Préparation du bilan'), retablir = JEF.attente(b, 'Génération');
      JEF.post('module', { data: { op: 'bilan' } }, { delai: 300000 }).then(function (r) { retablir(); ouvrirPdfBase64(r.pdf, r.nom, fenetre); JEF.toast('Bilan déposé dans le Drive', 'ok'); })
        .catch(function (e) { retablir(); if (fenetre) fenetre.close(); JEF.toast(e.message, 'erreur'); });
    });
    monterPanneauxReglages();
  }

  // ======================================================================
  // Accès : utilisateurs et administrateurs (administrateurs seulement)
  // ======================================================================
  function vueAcces() {
    if (!estAdmin()) { aller('tableau'); return; }
    JEF.rendre('#vue', h`${aidePage('acces')}<div class="chargement"><span class="rotation"></span>Chargement des comptes</div>`);
    JEF.post('acces_lire').then(function (r) { if (vue === 'acces') rendreAcces(r.comptes); }).catch(function (e) { JEF.toast(e.message, 'erreur'); });
  }
  function rendreAcces(comptes) {
    var nbAdmins = comptes.filter(function (c) { return c.admin; }).length;
    JEF.rendre('#vue', h`${aidePage('acces')}
      ${panneau('Comptes du bureau', comptes.length + ' compte(s), dont ' + nbAdmins + ' administrateur(s). Seules les adresses @acses-asso.com sont acceptées.', h`
        <div class="table-defile" style="max-height:none;"><table class="tab table-acces"><thead><tr><th>Compte</th><th>Dernière connexion</th><th>Utilisateur</th><th>Administrateur</th><th></th></tr></thead>
        <tbody>${comptes.map(function (c) {
          return h`<tr style="cursor:default;" data-email="${c.email}"><td><span class="avatar" style="background:${couleurDe(c.email)};">${initiales(c.email)}</span> <b>${c.email}</b>${c.moi ? h` ${tag('t-bleu nu', 'Vous')}` : ''}</td>
            <td class="sous">${c.derniere || 'Jamais connecté'}</td>
            <td><label class="interrupteur" title="Tous les comptes sont utilisateurs"><input type="checkbox" checked disabled><span>Oui</span></label></td>
            <td><label class="interrupteur"><input type="checkbox" data-admin ${brut(c.admin ? 'checked' : '')} ${brut(c.moi ? 'disabled title="Vous ne pouvez pas retirer votre propre accès administrateur"' : '')}><span>${c.admin ? 'Oui' : 'Non'}</span></label></td>
            <td>${c.moi ? '' : h`<button class="btn btn-s btn-danger croix" data-retirer aria-label="Retirer l'accès de ${c.email}" title="Retirer l'accès">✕</button>`}</td></tr>`;
        })}</tbody></table></div>
        <form id="form-acces" class="ajout-acces" novalidate>
          <div class="champ" style="flex:1;"><label for="ac-email">Ajouter un membre du bureau</label><input id="ac-email" name="email" type="email" required placeholder="Ex. prenom.nom@acses-asso.com"></div>
          <label class="case"><input type="checkbox" name="admin"> <span>Administrateur</span></label>
          <button type="submit" class="btn btn-primaire">Ajouter</button></form>`)}
      ${panneau('Ce que chaque profil peut faire', '', h`<dl class="infos"><dt>Utilisateur</dt><dd>Tout le cockpit (dossiers, validation, paiements, badges, entreprises, Qualiopi) et le scanner.</dd>
        <dt>Administrateur</dt><dd>Comme un utilisateur, plus les Réglages et cet onglet Accès.</dd>
        <dt>Effet immédiat</dt><dd>Un compte retiré ou dont le profil change est déconnecté aussitôt et doit se reconnecter.</dd></dl>`)}`);
    brancherAide();
    var envoyer = function (d, msg) {
      return JEF.post('acces_maj', { data: d }).then(function (r) { JEF.toast(msg, 'ok'); rendreAcces(r.comptes); }).catch(function (e) { JEF.toast(e.message, 'erreur'); vueAcces(); });
    };
    $$('#vue [data-admin]').forEach(function (c) {
      c.addEventListener('change', function () {
        var email = c.closest('tr').getAttribute('data-email');
        envoyer({ op: 'role', email: email, admin: c.checked }, email + (c.checked ? ' est administrateur' : ' est utilisateur'));
      });
    });
    $$('#vue [data-retirer]').forEach(function (b) {
      b.addEventListener('click', function () {
        var email = b.closest('tr').getAttribute('data-email');
        confirmer('Retirer l\'accès', email + ' ne pourra plus se connecter au cockpit ni au scanner. Sa session en cours est coupée.', 'Retirer l\'accès', true)
          .then(function (ok) { if (ok) envoyer({ op: 'retirer', email: email }, 'Accès retiré à ' + email); });
      });
    });
    $('#form-acces').addEventListener('submit', function (e) {
      e.preventDefault();
      if (!JEF.valider(this)) return;
      var d = JEF.lireFormulaire(this);
      envoyer({ op: 'ajouter', email: d.email, admin: d.admin }, d.email + ' ajouté(e)');
    });
  }

  // ======================================================================
  // Qualiopi : préparation des audits, en lien avec le Drive
  // ======================================================================
  var qualiopi = null, filtreQualiopi = 'applicables';
  var COULEURS_STATUT = { 'À fournir': 't-orange', 'En cours': 't-bleu', 'Fourni': 't-vert', 'À mettre à jour': 't-violet', 'Non applicable': 't-gris' };
  function vueQualiopi() {
    if (!qualiopi) {
      JEF.rendre('#vue', h`${aidePage('qualiopi')}<div class="chargement"><span class="rotation"></span>Chargement des indicateurs</div>`);
      JEF.post('qualiopi_lire').then(function (r) { qualiopi = r; if (vue === 'qualiopi') { vueQualiopi(); brancherAide(); } }).catch(function (e) { JEF.toast(e.message, 'erreur'); });
      return;
    }
    var q = qualiopi, app = q.indicateurs.filter(function (i) { return i.applicable; });
    var compte = function (st) { return app.filter(function (i) { return i.statut === st; }).length; };
    var fournis = compte('Fourni');
    var filtres = { applicables: ['Applicables', function (i) { return i.applicable; }], afournir: ['À fournir', function (i) { return i.applicable && i.statut === 'À fournir'; }],
      encours: ['En cours', function (i) { return i.statut === 'En cours'; }], fournis: ['Fournis', function (i) { return i.statut === 'Fourni'; }],
      maj: ['À mettre à jour', function (i) { return i.statut === 'À mettre à jour'; }], tous: ['Tous les 33', function () { return true; }] };
    var liste = q.indicateurs.filter(filtres[filtreQualiopi][1]);
    JEF.rendre('#vue', h`${aidePage('qualiopi')}
      <div class="chiffres">
        <div class="chiffre"><div class="lib">Indicateurs prêts pour l'audit</div><div class="val">${fournis}<small style="font-size:14px;color:var(--texte-2)"> / ${app.length}</small></div>
          <div class="jauge2"><i style="width:${app.length ? Math.round(fournis / app.length * 100) : 0}%"></i></div><div class="det">applicables aux JEF</div></div>
        <div class="chiffre"><div class="lib">À fournir</div><div class="val">${compte('À fournir')}</div><div class="det">justificatif manquant</div></div>
        <div class="chiffre"><div class="lib">En cours ou à mettre à jour</div><div class="val">${compte('En cours') + compte('À mettre à jour')}</div><div class="det">à finaliser</div></div>
        <div class="chiffre"><div class="lib">Non applicables</div><div class="val">${q.indicateurs.length - app.length}</div><div class="det">alternance, apprentissage, certifiant...</div></div>
      </div>
      ${panneau('Indicateurs du référentiel national qualité', '7 critères, 33 indicateurs depuis le 1er novembre 2026. Cliquez sur un indicateur pour joindre les justificatifs du Drive.', h`
        <div class="barre-filtres" role="group" aria-label="Filtres">${Object.keys(filtres).map(function (k) {
          return h`<button class="puce-filtre" data-fq="${k}" aria-pressed="${filtreQualiopi === k ? 'true' : 'false'}">${filtres[k][0]}<span class="n">${q.indicateurs.filter(filtres[k][1]).length}</span></button>`; })}</div>
        ${q.criteres.map(function (crit, ci) {
          var inds = liste.filter(function (i) { return i.critere === ci + 1; });
          if (!inds.length) return '';
          return h`<h4 class="titre-critere">Critère ${ci + 1} - ${crit}</h4><div class="liste-indicateurs">${inds.map(function (i) {
            return h`<button class="indicateur ${i.applicable ? '' : 'na'}" data-ind="${i.n}"><span class="num">${i.n}</span>
              <span class="corps-ind"><b>${i.intitule}</b><small>${i.exemples}</small>
                ${i.auto ? h`<small class="auto">Plateforme : ${i.auto}</small>` : ''}
                ${i.liens.length ? h`<span class="liens">${i.liens.map(function (l) { return h`<span class="lien-pj">📄 ${l.nom}</span>`; })}</span>` : ''}
                ${i.notes ? h`<small class="note">${i.notes}</small>` : ''}</span>
              <span class="etat-ind">${tag(COULEURS_STATUT[i.statut] || 't-gris', i.statut)}${i.maj ? h`<small>${i.maj}</small>` : ''}</span></button>`;
          })}</div>`;
        })}`,
        h`${q.dossierDrive ? h`<a class="btn btn-s" href="${q.dossierDrive}" target="_blank" rel="noopener">Ouvrir le Drive Qualiopi</a>` : ''}<button class="btn btn-s" id="b-recharger-q">Actualiser</button><button class="btn btn-s" id="b-analyser-q">Analyser le Drive</button><button class="btn btn-s btn-primaire" id="b-audit">Préparer le dossier d'audit</button>`)}
      ${panneau('Ce que la plateforme classe seule', 'Chaque document est rangé dans « JEF ' + D.annee + ' » du Drive Qualiopi et rattaché à son indicateur, qui passe « En cours ». Vous le passez « Fourni » après vérification.', h`<div class="auto-q">
        ${[['Programme et objectifs', '5, 6', 'Programme > Créer et classer le programme PDF'], ['CV des intervenants', '21', 'Espace intervenant, ou dépôt dans le suivi'], ['Supports et présentations', '19', 'Espace intervenant, dépôt, ou Analyser le Drive'],
          ['Coordination des intervenants', '18', 'Intervenants > Tableau de coordination PDF'], ['Tests et évaluations des acquis', '8, 11', 'Questionnaires > Créer et classer le rapport PDF'], ['Satisfaction', '30', 'Questionnaires et Animation en direct'],
          ['Feuille de présence', '12', 'Automatique avec les attestations'], ['Bilan de l\'édition', '32', 'Communication > Bilan PDF']].map(function (x) { return h`<div><b>${x[0]}</b><span class="tag t-violet nu">Ind. ${x[1]}</span><small>${x[2]}</small></div>`; })}</div>`)}
      ${panneauReglages('qualiopi', 'Réglages Qualiopi', 'Réservé aux administrateurs. Dossier Drive des justificatifs, identité et attestations.',
        ['ID_Dossier_Audit_Qualiopi', 'NDA', 'Signataire_Attestation', 'Date_Envoi_Attestations', 'URL_Questionnaire_Satisfaction', 'Scan_Unique'])}`);
    $$('[data-fq]').forEach(function (b) { b.addEventListener('click', function () { filtreQualiopi = b.getAttribute('data-fq'); vueQualiopi(); brancherAide(); }); });
    $$('[data-ind]').forEach(function (b) { b.addEventListener('click', function () { modaleIndicateur(Number(b.getAttribute('data-ind'))); }); });
    $('#b-recharger-q').addEventListener('click', function () { qualiopi = null; vueQualiopi(); brancherAide(); });
    $('#b-analyser-q').addEventListener('click', function () { analyserDrive(this); });
    $('#b-audit').addEventListener('click', function () {
      var b = this, fenetre = preparerFenetre('Préparation du dossier d\'audit'), retablir = JEF.attente(b, 'Préparation du dossier d\'audit');
      JEF.post('module', { data: { op: 'dossier_audit' } }, { delai: 300000 }).then(function (r) { retablir(); ouvrirPdfBase64(r.pdf, r.nom, fenetre); JEF.toast('Sommaire classé en tête du dossier Drive de l\'année', 'ok'); })
        .catch(function (e) { retablir(); if (fenetre) fenetre.close(); JEF.toast(e.message, 'erreur'); });
    });
    monterPanneauxReglages();
  }

  var fichiersDrive = null;
  function modaleIndicateur(n) {
    var i = qualiopi.indicateurs.filter(function (x) { return x.n === n; })[0];
    var liens = i.liens.slice();
    function rendreLiens() {
      JEF.rendre('#q-liens', liens.length ? liens.map(function (l, k) {
        return h`<li><a href="${l.url}" target="_blank" rel="noopener">📄 ${l.nom}</a><button type="button" class="btn btn-s croix" data-sup="${k}" aria-label="Retirer ${l.nom}">✕</button></li>`;
      }) : h`<li class="indice">Aucun justificatif rattaché.</li>`);
      $$('[data-sup]').forEach(function (b) { b.addEventListener('click', function () { liens.splice(Number(b.getAttribute('data-sup')), 1); rendreLiens(); }); });
    }
    function rendreDrive(filtre) {
      var z = $('#q-drive');
      if (!fichiersDrive) { JEF.rendre(z, h`<div class="chargement"><span class="rotation"></span>Lecture du Drive</div>`); return; }
      var f = normal(filtre || '');
      var res = fichiersDrive.filter(function (x) { return !f || normal(x.nom + ' ' + x.dossier).indexOf(f) !== -1; }).slice(0, 60);
      JEF.rendre(z, res.length ? res.map(function (x, k) {
        return h`<button type="button" class="fichier-drive" data-fd="${fichiersDrive.indexOf(x)}"><b>${x.nom}</b><small>${x.dossier || 'Racine'} - modifié le ${x.maj}</small></button>`;
      }) : h`<p class="indice">Aucun fichier trouvé.</p>`);
      $$('[data-fd]').forEach(function (b) { b.addEventListener('click', function () {
        var x = fichiersDrive[Number(b.getAttribute('data-fd'))];
        if (!liens.some(function (l) { return l.url === x.url; })) liens.push({ nom: x.nom, url: x.url });
        rendreLiens();
      }); });
    }
    ouvrirModale('Indicateur ' + i.n + ' - ' + i.intitule, h`
      <p class="indice" style="margin:0;">Critère ${i.critere} - ${qualiopi.criteres[i.critere - 1]}. Exemples de justificatifs pour les JEF : ${i.exemples}.</p>
      ${i.auto ? h`<div class="bandeau b-gris"><span class="texte"><b>Produit par la plateforme :</b> ${i.auto}</span></div>` : ''}
      <div class="grille g2">
        <div class="champ"><label for="q-app">Applicable aux JEF</label><label class="interrupteur"><input type="checkbox" id="q-app" ${brut(i.applicable ? 'checked' : '')}><span>${i.applicable ? 'Oui' : 'Non'}</span></label></div>
        <div class="champ"><label for="q-statut">État</label><select id="q-statut">${qualiopi.statuts.filter(function (s) { return s !== 'Non applicable'; }).map(function (s) { return h`<option ${brut(s === i.statut ? 'selected' : '')}>${s}</option>`; })}</select></div>
      </div>
      <div class="champ"><label>Justificatifs rattachés</label><ul class="liste-liens" id="q-liens"></ul></div>
      <div class="champ"><label for="q-cherche">Ajouter depuis le Drive Qualiopi</label><input id="q-cherche" type="search" placeholder="Rechercher un fichier"><div class="fichiers-drive" id="q-drive"></div></div>
      <div class="grille g2">
        <div class="champ"><label for="q-nom-lien">Ou un lien : nom</label><input id="q-nom-lien" type="text" placeholder="Ex. CV des intervenants"></div>
        <div class="champ"><label for="q-url">Adresse (https://)</label><div style="display:flex;gap:6px;"><input id="q-url" type="url" placeholder="https://"><button type="button" class="btn btn-s" id="q-ajout-lien">Ajouter</button></div></div>
      </div>
      <div class="champ"><label for="q-notes">Notes pour l'audit</label><textarea id="q-notes" style="min-height:70px;">${i.notes}</textarea></div>
      ${i.maj ? h`<p class="indice" style="margin:0;">Mis à jour le ${i.maj} par ${i.par}.</p>` : ''}`,
    [{ texte: 'Annuler' }, { texte: 'Enregistrer', classe: 'btn-primaire', action: function (z, b) {
      var retablir = JEF.attente(b, 'Enregistrement');
      JEF.post('qualiopi_maj', { data: { indicateur: n, applicable: $('#q-app').checked, statut: $('#q-statut').value, liens: liens, notes: $('#q-notes').value } }).then(function (r) {
        qualiopi = r; fermerModale(); JEF.toast('Indicateur ' + n + ' enregistré', 'ok'); vueQualiopi(); brancherAide();
      }).catch(function (e) { retablir(); JEF.toast(e.message, 'erreur'); });
    } }], 'large');
    rendreLiens();
    $('#q-app').addEventListener('change', function () { this.nextElementSibling.textContent = this.checked ? 'Oui' : 'Non'; $('#q-statut').disabled = !this.checked; });
    $('#q-statut').disabled = !i.applicable;
    $('#q-cherche').addEventListener('input', function () { rendreDrive(this.value); });
    $('#q-ajout-lien').addEventListener('click', function () {
      var url = $('#q-url').value.trim(), nom = $('#q-nom-lien').value.trim() || url;
      if (!/^https:\/\//.test(url)) { JEF.toast('L\'adresse doit commencer par https://', 'erreur'); return; }
      liens.push({ nom: nom, url: url }); $('#q-url').value = ''; $('#q-nom-lien').value = ''; rendreLiens();
    });
    rendreDrive('');
    if (!fichiersDrive) JEF.post('qualiopi_drive', {}, { delai: 60000 }).then(function (r) { fichiersDrive = r.fichiers; if ($('#q-drive')) rendreDrive($('#q-cherche').value); })
      .catch(function (e) { if ($('#q-drive')) JEF.rendre('#q-drive', h`<p class="indice">${e.message}</p>`); });
  }

  // ======================================================================
  // Fiches détaillées (tiroir)
  // ======================================================================
  function infos(paires) {
    return h`<dl class="infos">${paires.filter(function (p) { return p[1] !== undefined && p[1] !== null && p[1] !== ''; }).map(function (p) { return h`<dt>${p[0]}</dt><dd>${p[1]}</dd>`; })}</dl>`;
  }

  function ouvrirFiche(type, id, rafraichissement) {
    var l = trouver(type, id);
    if (!l) { fermerFiche(); return; }
    var nouveau = !fiche || fiche.id !== id;
    fiche = { type: type, id: id };
    if (type === 'ENT') ficheEntreprise(l); else fichePersonne(type, l);
    var t = $('#tiroir');
    t.classList.add('ouvert'); t.setAttribute('aria-hidden', 'false');
    if (!ficheHistorique) { try { history.pushState({ jefFiche: 1 }, ''); ficheHistorique = true; } catch (e) { /* rien */ } }
    $('#fermer-fiche').addEventListener('click', fermerFicheUtilisateur);
    avertirFicheOuverte();
    if (nouveau && !rafraichissement) signalerPresence();
  }

  function fichePersonne(type, l) {
    var stag = type === 'STAG', p = prefixe(l), visiteur = l.Profil === 'VISITEUR';
    var boutons = [];
    if (stag && /[123]/.test(p)) boutons.push(h`<button class="btn btn-s btn-vert" data-op="valider">Valider le dossier</button>`);
    if (stag && /[34]/.test(p)) boutons.push(h`<button class="btn btn-s btn-primaire" data-op="payer">Encaisser</button>`);
    if (stag && p === '8') boutons.push(h`<button class="btn btn-s btn-primaire" data-op="sortir_attente">Admettre</button>`);
    if (l.Email) boutons.push(h`<button class="btn btn-s ${!stag && !l.Badge_Envoye ? 'btn-action' : ''}" data-op="badge_envoyer">${l.Badge_Envoye ? 'Renvoyer le badge' : 'Envoyer le badge'}</button>`);
    boutons.push(h`<button class="btn btn-s" data-op="badge_pdf">Ouvrir le badge PDF</button>`);
    if (stag && /[12]/.test(p)) boutons.push(h`<button class="btn btn-s" data-op="lien">Relancer le service formation</button>`);
    if (stag && Number(l.Heures) > 0) boutons.push(h`<button class="btn btn-s" data-op="attestation">Envoyer l'attestation</button>`);
    if (stag && /[45]/.test(p)) boutons.push(h`<button class="btn btn-s" data-op="facture">${l.Numero_Facture ? 'Renvoyer la facture' : 'Envoyer la facture'}</button>`);
    if (stag && l.Parcours === 'SERVICE' && !l.Date_Positionnement) boutons.push(h`<button class="btn btn-s" data-op="positionnement">Renvoyer le lien de positionnement</button>`);
    if (stag) boutons.push(h`<button class="btn btn-s" data-op="bureau">${JEF.oui(l.Membre_Bureau) ? 'Retirer du bureau' : 'Marquer membre du bureau'}</button>`);
    boutons.push(p === '9' ? h`<button class="btn btn-s" data-op="reactiver">Réactiver</button>` : h`<button class="btn btn-s btn-danger" data-op="annuler">Annuler l'inscription</button>`);
    var ent = !stag && l.Profil === 'EXPOSANT' ? entrepriseDe(l) : null;
    var champsEdit = stag
      ? [['Prenom', 'Prénom'], ['Nom', 'Nom'], ['Fonction', 'Fonction'], ['Email', 'Email'], ['Telephone', 'Téléphone'], ['Etablissement', 'Établissement'], ['Email_Formation', 'Email du service formation']]
      : [['Prenom', 'Prénom'], ['Nom', 'Nom'], ['Fonction', 'Fonction'], ['Email', 'Email'], ['Telephone', 'Téléphone'], ['Organisme', 'Organisme']];
    JEF.rendre('#tiroir', h`
      <header><div style="flex:1;"><div class="petit mono">${l.ID}</div><h2 style="margin:2px 0 6px;font-size:18px;">${nomComplet(l)}</h2>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">${stag ? tagStatutStagiaire(l) : [tag('t-gris nu', PROFILS[l.Profil] || l.Profil), tagStatutBadge(l), l.Profil === 'EXPOSANT' ? tagPass(l) : '']}
        ${stag && JEF.oui(l.Membre_Bureau) ? tag('t-encre nu', 'Bureau') : ''}</div></div>
        <button class="btn btn-s" id="fermer-fiche" aria-label="Fermer la fiche">Fermer</button></header>
      <div class="corps">
        <div id="fiche-partagee"></div>
        ${stag && l.Convention_Fichier ? h`<section class="bloc-convention ${p === '3' ? 'a-verifier' : ''}">
          <div><h4>${l.Parcours === 'PERSONNEL' ? 'Contrat de formation signé' : 'Convention signée'}</h4>
          <div>${p === '3' ? 'Déposé(e) le ' + JEF.date(l.Date_Convention, true) + '. À vérifier avant de valider le dossier.' : 'Déposé(e) le ' + JEF.date(l.Date_Convention, true) + '.'}</div></div>
          <button class="btn ${p === '3' ? 'btn-action' : ''}" id="voir-convention">${p === '3' ? 'Vérifier et valider' : 'Voir le document'}</button></section>` : ''}
        ${stag && !l.Convention_Fichier && /[12]/.test(p) ? h`<section class="bloc-convention"><div><h4>Document signé</h4><div>Pas encore déposé. ${l.Parcours === 'PERSONNEL' ? 'Le stagiaire doit signer et déposer son contrat.' : 'Le service formation doit déposer la convention signée.'}</div></div></section>` : ''}
        <section><h4>Actions</h4><div style="display:flex;gap:6px;flex-wrap:wrap;" id="fiche-actions">${boutons}</div></section>
        ${stag ? h`<section><h4>Suivi du dossier</h4>${infos([
          ['Parcours', { STAGIAIRE: 'Le stagiaire s\'est inscrit, son service formation complète', SERVICE: 'Inscrit par le service formation', PERSONNEL: 'Le stagiaire paie lui-même' }[l.Parcours || 'STAGIAIRE']],
          ['Mode de règlement', l.Mode_Reglement ? l.Mode_Reglement + ', après la formation' : ''],
          ['Inscription', JEF.date(l.Date_Inscription, true)], ['Formule', l.Typologie + ', ' + JEF.euros(l.Montant_Formation)], ['Repas', JEF.euros(l.Montant_Repas)], ['Total', JEF.euros(l.Montant_Total)],
          ['Adhésion vérifiée', l.Adherent_Verifie], ['Complété par le service formation', JEF.date(l.Date_Complement, true)], ['Convention reçue', JEF.date(l.Date_Convention, true)],
          ['Badge envoyé', JEF.date(l.Badge_Envoye, true)], ['Facture', l.Numero_Facture ? l.Numero_Facture + ' du ' + JEF.date(l.Date_Facture) : ''], ['Payé le', JEF.date(l.Date_Paiement)],
          ['Attestation', JEF.date(l.Attestation_Envoyee, true)]])}
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">
            ${l.Convention_Fichier ? h`<a class="btn btn-s" href="${l.Convention_Fichier}" target="_blank" rel="noopener">Document signé dans Drive</a>` : ''}
            ${l.Demande_Interne_Fichier ? h`<a class="btn btn-s" href="${l.Demande_Interne_Fichier}" target="_blank" rel="noopener">Demande interne</a>` : ''}
            ${l.Dossier_Drive ? h`<a class="btn btn-s" href="${l.Dossier_Drive}" target="_blank" rel="noopener">Dossier Drive</a>` : ''}</div>
          ${l.Accompagnant_ID ? h`<div style="margin-top:8px;">Accompagnant : <button class="lien-nom" data-ouvrir-pers="${l.Accompagnant_ID}">${nomDeId(l.Accompagnant_ID)}</button></div>` : ''}</section>`
        : h`<section><h4>Badge</h4>${infos([['Entreprise partenaire', ent ? ent.Nom : ''], ['Pass', l.Profil === 'EXPOSANT' ? l.Type_Pass + (Number(l.Montant) ? ', ' + JEF.euros(l.Montant) : '') : ''],
          ['Visite', l.Creneau_Visite], ['Créé le', JEF.date(l.Date_Inscription, true)], ['Badge envoyé', JEF.date(l.Badge_Envoye, true)]])}
          ${ent ? h`<button class="btn btn-s" style="margin-top:8px;" data-ouvrir-ent="${ent.ID}">Ouvrir la fiche de ${ent.Nom}</button>` : ''}
          ${l.Accompagne_ID ? h`<div style="margin-top:8px;">Accompagne <button class="lien-nom" data-ouvrir-pers="${l.Accompagne_ID}">${nomDeId(l.Accompagne_ID)}</button></div>` : ''}
          ${Number(l.Montant) > 0 && l.Profil !== 'EXPOSANT' ? h`<div style="margin-top:8px;display:flex;gap:8px;align-items:center;">${JEF.euros(l.Montant)} ${l.Date_Paiement ? tag('t-vert', 'Payé le ' + JEF.date(l.Date_Paiement)) : tag('t-orange', 'À encaisser')}
            <button class="btn btn-s" data-op-fiche="payer_badge">${l.Date_Paiement ? 'Annuler le paiement' : 'Enregistrer le paiement'}</button></div>` : ''}
          ${l.Profil === 'INTERVENANT' ? h`<div style="margin-top:8px;">${infos([['Intervention', l.Theme_Intervention], ['Créneau', l.Creneau_Intervention], ['État', l.Etat_Intervenant || 'À contacter'], ['Hôtel', l.Hotel_Nuits], ['Frais', l.Frais_Intervenant]])}
            <button class="btn btn-s" style="margin-top:6px;" data-suivi-int>Suivi de l'intervenant</button></div>` : ''}</section>`}
        <section><h4>Présence</h4><div>${boutonsPresence(l)}</div>${stag ? h`<div class="indice" style="margin-top:6px;">${l.Heures || 0} h réalisées</div>` : ''}</section>
        ${visiteur ? '' : h`<section><h4>Repas</h4><div id="fiche-repas">${casesRepas('r_', l)}</div>
          <div class="champ" style="margin-top:8px;"><label for="f-regime">Régime alimentaire</label><input id="f-regime" type="text" value="${l.Regime || ''}"></div>
          <button class="btn btn-s btn-primaire" style="margin-top:8px;" id="enr-repas">Enregistrer les repas</button></section>`}
        <section><h4>Coordonnées</h4><form id="fiche-form" class="grille g2" novalidate>
          ${champsEdit.map(function (c) { return h`<div class="champ"><label>${c[1]}</label><input name="${c[0]}" type="${/Email/.test(c[0]) ? 'email' : 'text'}" value="${l[c[0]] || ''}"></div>`; })}
          ${stag ? h`<div class="champ"><label>Formule</label><select name="Typologie"><option ${brut(l.Typologie === 'Adhérent' ? 'selected' : '')}>Adhérent</option><option ${brut(l.Typologie === 'Non-adhérent' ? 'selected' : '')}>Non-adhérent</option></select></div>` : ''}
          ${visiteur ? h`<div class="champ"><label>Visite</label><select name="Creneau_Visite">${D.creneaux.map(function (c) { return h`<option ${brut(c.libelle === l.Creneau_Visite ? 'selected' : '')}>${c.libelle}</option>`; })}</select></div>` : ''}
          <div class="champ span2"><label>Notes internes</label><textarea name="Notes" style="min-height:56px;">${l.Notes || ''}</textarea></div>
          <div class="span2"><button class="btn btn-s btn-primaire" type="submit">Enregistrer les coordonnées</button></div></form></section>
        ${stag ? h`<section><h4>Positionnement</h4>${!l.Niveau && !l.Objectifs ? h`<p class="indice" style="margin:0 0 6px;">${l.Parcours === 'SERVICE' ? 'Pas encore rempli par le stagiaire, qui a reçu un lien.' : 'Non renseigné.'}</p>` : ''}${infos([['Niveau', l.Niveau], ['Objectifs', l.Objectifs], ['Attentes', l.Attentes], ['Besoin d\'aménagement', l.Handicap]])}</section>
          <section><h4>Informations administratives</h4>${infos([['Raison sociale', l.Raison_Sociale], ['SIRET', l.SIRET], ['Code NAF', l.Code_NAF], ['Adresse de facturation', l.Adresse_Facturation],
            ['Signataire', l.Signataire], ['Contact', l.Contact_Formation], ['Financement', l.Mode_Financement], ['OPCO ou ANFH', l.Nom_OPCO], ['Bon de commande', l.Bon_Commande]])}</section>` : ''}
      </div>`);
    $$('#fiche-actions [data-op]').forEach(function (b) { b.addEventListener('click', function () { executer(type, l.ID, b.getAttribute('data-op'), {}, b); }); });
    var vc = $('#voir-convention'); if (vc) vc.addEventListener('click', function () { apercuConvention(l); });
    $$('#tiroir .pres').forEach(function (b) { b.addEventListener('click', function () { basculerPresence(type, l, b); }); });
    $$('[data-ouvrir-ent]').forEach(function (b) { b.addEventListener('click', function () { ouvrirFiche('ENT', b.getAttribute('data-ouvrir-ent')); }); });
    $$('#tiroir [data-ouvrir-pers]').forEach(function (b) { b.addEventListener('click', function () { var x = b.getAttribute('data-ouvrir-pers'); ouvrirFiche(/^JEF/.test(x) ? 'STAG' : 'PRO', x); }); });
    $$('#tiroir [data-op-fiche]').forEach(function (b) { b.addEventListener('click', function () { executer(type, l.ID, b.getAttribute('data-op-fiche'), {}, b); }); });
    var si = $('#tiroir [data-suivi-int]'); if (si) si.addEventListener('click', function () { modaleIntervenant(l); });
    var er = $('#enr-repas');
    if (er) er.addEventListener('click', function () {
      var repas = {}; Object.keys(D.repas).forEach(function (c) { repas[c] = $('[name="r_' + c + '"]', $('#tiroir')).checked; });
      modifier(type, l.ID, { repas: repas, champs: { Regime: $('#f-regime').value } }, er);
    });
    $('#fiche-form').addEventListener('submit', function (e) { e.preventDefault(); if (JEF.valider(this)) modifier(type, l.ID, { champs: JEF.lireFormulaire(this) }, $('button[type=submit]', this)); });
  }

  function ficheEntreprise(e) {
    var reps = D.badges.filter(function (b) { return b.Entreprise_ID === e.ID; });
    var actifs = reps.filter(actifBadge);
    var aEnvoyer = actifs.filter(function (b) { return b.Email && !b.Badge_Envoye; }).length;
    var active = entrepriseActive(e);
    JEF.rendre('#tiroir', h`
      <header><div style="flex:1;"><div class="petit mono">${e.ID}</div><h2 style="margin:2px 0 6px;font-size:18px;">${e.Nom}</h2>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">${active ? tag('t-vert', 'Entreprise partenaire exposante') : tag('t-rouge', 'Annulée')}
        ${tag(e.Pass_Inclus >= e.Quota ? 't-vert' : 't-gris', e.Pass_Inclus + ' pass inclus sur ' + e.Quota)}</div></div>
        <button class="btn btn-s" id="fermer-fiche" aria-label="Fermer la fiche">Fermer</button></header>
      <div class="corps">
        <div id="fiche-partagee"></div>
        <section><h4>Actions</h4><div style="display:flex;gap:6px;flex-wrap:wrap;">
          ${active ? h`<button class="btn btn-s btn-primaire" id="e-ajouter">Ajouter un représentant</button>` : ''}
          ${aEnvoyer ? h`<button class="btn btn-s btn-action" id="e-envoyer">Envoyer les badges (${aEnvoyer})</button>` : ''}
          <button class="btn btn-s" id="e-modifier">Modifier l'entreprise</button>
          ${active ? h`<button class="btn btn-s btn-danger" id="e-annuler">Annuler l'entreprise</button>` : h`<button class="btn btn-s" id="e-reactiver">Réactiver</button>`}</div></section>
        <section><h4>Coordonnées</h4>${infos([['Contact', e.Contact], ['Email', e.Email_Contact], ['Téléphone', e.Telephone_Contact], ['Emplacement exposant', e.Emplacement],
          ['Pass inclus', e.Quota + (String(e.Quota_Gratuit || '') === '' ? ' (valeur par défaut)' : '')], ['Notes', e.Notes]])}</section>
        <section><h4>Représentants (${actifs.length})</h4>
          ${reps.length ? h`<div class="table-defile" style="max-height:none;"><table class="tab"><thead><tr><th>Personne</th><th>Pass</th><th>Repas</th><th>Badge</th><th></th></tr></thead><tbody>
            ${reps.map(function (b) { return h`<tr data-rep="${b.ID}"><td><button class="lien-nom" data-rep-op="fiche">${nomComplet(b)}</button><div class="sous">${b.Fonction || ''} ${b.Email || 'sans email'}</div></td>
              <td>${actifBadge(b) ? tagPass(b) : tag('t-rouge', 'Annulé')}</td><td>${repas3(b)}</td><td>${tagStatutBadge(b)}</td>
              <td style="white-space:nowrap;">${b.Email && actifBadge(b) ? h`<button class="btn btn-s" data-rep-op="badge_envoyer">${b.Badge_Envoye ? 'Renvoyer' : 'Envoyer'}</button>` : ''}<button class="btn btn-s" data-rep-op="badge_pdf">PDF</button></td></tr>`; })}
          </tbody></table></div>` : h`<p class="indice" style="margin:0;">Aucun représentant pour le moment. Ajoutez-les un par un, ou importez la feuille à compléter depuis la liste des entreprises.</p>`}</section>
      </div>`);
    var ajouter = $('#e-ajouter'); if (ajouter) ajouter.addEventListener('click', function () { modaleRepresentant(e); });
    $('#e-modifier').addEventListener('click', function () { modaleEntreprise(e); });
    var env = $('#e-envoyer');
    if (env) env.addEventListener('click', function () {
      confirmer('Envoyer les badges', aEnvoyer + ' représentant(s) de ' + e.Nom + ' vont recevoir leur badge par email.', 'Envoyer', false).then(function (ok) {
        if (!ok) return;
        var retablir = JEF.attente(env, 'Envoi');
        JEF.post('admin_entreprise', { data: { op: 'envoyer_badges', id: e.ID } }, { delai: 300000 }).then(function (r) { retablir(); JEF.toast(r.envoyes + ' badge(s) envoyé(s)' + (r.restants ? ', ' + r.restants + ' restant(s) : relancez' : ''), 'ok'); charger(true); })
          .catch(function (err) { retablir(); JEF.toast(err.message, 'erreur'); });
      });
    });
    var an = $('#e-annuler') || $('#e-reactiver');
    an.addEventListener('click', function () {
      var op = an.id === 'e-annuler' ? 'annuler' : 'reactiver';
      var go = function () { JEF.post('admin_entreprise', { data: { op: op, id: e.ID } }).then(function () { JEF.toast(op === 'annuler' ? 'Entreprise annulée' : 'Entreprise réactivée', 'ok'); charger(true); }).catch(function (err) { JEF.toast(err.message, 'erreur'); }); };
      if (op === 'annuler') confirmer('Annuler l\'entreprise', 'Plus aucun représentant ne pourra être ajouté. Les badges déjà créés restent valables : annulez-les un par un si besoin.', 'Annuler l\'entreprise', true).then(function (ok) { if (ok) go(); });
      else go();
    });
    $$('#tiroir [data-rep]').forEach(function (tr) {
      tr.addEventListener('click', function (ev) {
        var id = tr.getAttribute('data-rep'), b = ev.target.closest('[data-rep-op]');
        var op = b ? b.getAttribute('data-rep-op') : 'fiche';
        if (op === 'fiche') ouvrirFiche('PRO', id); else executer('PRO', id, op, {}, b);
      });
    });
  }

  var ficheHistorique = false;
  /** Fermeture demandée par la personne : on consomme l'entrée d'historique, le bouton retour reste cohérent. */
  function fermerFicheUtilisateur() { if (ficheHistorique) history.back(); else fermerFiche(); }
  window.addEventListener('popstate', function () { if (ficheHistorique) { ficheHistorique = false; fermerFiche(); } });
  function fermerFiche() { ficheHistorique = false; var etaitOuverte = !!fiche; fiche = null; var t = $('#tiroir'); t.classList.remove('ouvert'); t.setAttribute('aria-hidden', 'true'); if (etaitOuverte) signalerPresence(); }

  // ======================================================================
  // Actions
  // ======================================================================
  var CONFIRMATIONS = {
    valider: ['Valider le dossier', 'Le badge part au stagiaire, et la facture au service formation si la facturation automatique est active.', 'Valider'],
    payer: ['Enregistrer le paiement', 'Le dossier passe au statut Payé. La facture acquittée part au service formation si la facturation automatique est active.', 'Encaisser'],
    annuler: ['Annuler l\'inscription', 'L\'inscription est annulée. Elle reste dans le classeur et peut être réactivée.', 'Annuler l\'inscription', true],
    attestation: ['Envoyer l\'attestation', 'L\'attestation est créée avec les heures réellement suivies et envoyée par email.', 'Envoyer'],
    sortir_attente: ['Admettre ce stagiaire', 'Le dossier provisoire et le lien du service formation lui sont envoyés.', 'Admettre'],
    badge_envoyer: ['Envoyer le badge', 'Le badge est recréé avec les informations actuelles et envoyé par email.', 'Envoyer'],
    lien: ['Relancer', 'Le lien personnel du dossier est renvoyé au service formation, ou au stagiaire s\'il n\'y a pas d\'adresse.', 'Relancer'],
    facture: ['Envoyer la facture', 'La facture est créée si besoin et envoyée par email (acquittée si le paiement est enregistré).', 'Envoyer'],
    positionnement: ['Renvoyer le lien de positionnement', 'Le stagiaire reçoit à nouveau le lien pour remplir son positionnement.', 'Envoyer']
  };
  var SUCCES = { valider: 'Dossier validé, badge envoyé', payer: 'Paiement enregistré', badge_envoyer: 'Badge envoyé', lien: 'Lien renvoyé', annuler: 'Inscription annulée',
    reactiver: 'Inscription réactivée', bureau: 'Statut bureau modifié', attestation: 'Attestation envoyée', presence: 'Présence mise à jour', sortir_attente: 'Stagiaire admis', facture: 'Facture envoyée', positionnement: 'Lien de positionnement envoyé', payer_badge: 'Paiement mis à jour' };

  /** Ouvre une fenêtre tout de suite (sinon le navigateur la bloque), remplie quand le document est prêt. */
  function preparerFenetre(message) {
    var w = null;
    try { w = window.open('', '_blank'); } catch (e) { w = null; }
    if (w) { try { w.document.title = message; w.document.body.style.font = '14px Segoe UI, sans-serif'; w.document.body.textContent = message + '...'; } catch (e) { /* rien */ } }
    return w;
  }
  function ouvrirPdfBase64(b64, nom, fenetre) {
    var octets = atob(b64), tab = new Uint8Array(octets.length);
    for (var i = 0; i < octets.length; i++) tab[i] = octets.charCodeAt(i);
    var url = URL.createObjectURL(new Blob([tab], { type: 'application/pdf' }));
    if (fenetre && !fenetre.closed) { fenetre.location.href = url; JEF.toast('Document ouvert dans un nouvel onglet', 'ok'); return; }
    ouvrirModale('Document prêt', h`<p style="margin:0;">Votre navigateur a bloqué l'ouverture automatique. Utilisez un des boutons ci-dessous.</p>`, [
      { texte: 'Fermer' },
      { texte: 'Télécharger', action: function () { var a = document.createElement('a'); a.href = url; a.download = nom; document.body.appendChild(a); a.click(); a.remove(); fermerModale(); } },
      { texte: 'Ouvrir', classe: 'btn-primaire', action: function () { window.open(url, '_blank'); fermerModale(); } }]);
  }
  function ouvrirBadgePdf(type, id, fenetre, btn) {
    var retablir = JEF.attente(btn, 'Préparation');
    JEF.post('admin_action', { data: { type: type, id: id, op: 'badge_pdf' } }, { delai: 120000 }).then(function (r) {
      retablir(); ouvrirPdfBase64(r.pdf, r.nom, fenetre);
    }).catch(function (e) { retablir(); if (fenetre) fenetre.close(); JEF.toast(e.message, 'erreur'); });
  }

  /** Aperçu du document signé dans le cockpit, avec le bouton Valider à côté. */
  function apercuConvention(l) {
    var aValider = prefixe(l) === '3';
    var titre = (l.Parcours === 'PERSONNEL' ? 'Contrat signé' : 'Convention signée') + ' - ' + nomComplet(l);
    var url = null;
    ouvrirModale(titre, h`<div id="apercu-doc" class="apercu-doc"><div class="chargement"><span class="rotation"></span>Chargement du document</div></div>
      <dl class="infos"><dt>Dossier</dt><dd>${l.ID}</dd><dt>Établissement</dt><dd>${l.Raison_Sociale || l.Etablissement || '-'}</dd><dt>Montant</dt><dd>${JEF.euros(l.Montant_Total)}</dd><dt>Déposé le</dt><dd>${JEF.date(l.Date_Convention, true)}</dd></dl>`,
      [{ texte: 'Fermer', action: function () { fermerModale(); if (url) URL.revokeObjectURL(url); } },
        { texte: 'Ouvrir dans un onglet', action: function () { if (url) window.open(url, '_blank'); } }]
        .concat(aValider ? [{ texte: 'Valider le dossier', classe: 'btn-vert', action: function (z, b) { fermerModale(); executer('STAG', l.ID, 'valider', {}, null, false, true); } }] : []), 'large');
    JEF.post('admin_action', { data: { type: 'STAG', id: l.ID, op: 'convention' } }, { delai: 60000 }).then(function (r) {
      var octets = atob(r.fichier), tab = new Uint8Array(octets.length);
      for (var i = 0; i < octets.length; i++) tab[i] = octets.charCodeAt(i);
      url = URL.createObjectURL(new Blob([tab], { type: r.type }));
      var z = $('#apercu-doc'); if (!z) return;
      if (/^image\//.test(r.type)) JEF.rendre(z, h`<img src="${url}" alt="Document signé">`);
      else JEF.rendre(z, h`<object data="${url}" type="application/pdf"><p class="indice">L'aperçu n'est pas disponible dans ce navigateur. Utilisez « Ouvrir dans un onglet ».</p></object>`);
    }).catch(function (e) { var z = $('#apercu-doc'); if (z) JEF.rendre(z, h`<p class="indice">${e.message}</p>`); });
  }

  function basculerPresence(type, l, btn) {
    var n = btn.getAttribute('data-n'), on = btn.classList.contains('on');
    if (n === 'tous' && on) {
      confirmer('Retirer la présence', 'La présence de ' + nomComplet(l) + ' sera retirée sur toutes les demi-journées.', 'Retirer', true).then(function (ok) { if (ok) { btn.classList.remove('on'); envoyerPresence(type, l, btn, n, true); } });
      return;
    }
    btn.classList.toggle('on', !on);
    envoyerPresence(type, l, btn, n, on);
  }
  function envoyerPresence(type, l, btn, n, on) {
    JEF.post('admin_action', { data: { type: type, id: l.ID, op: 'presence', creneau: n, retirer: on } }).then(function () {
      JEF.toast((on ? 'Présence retirée' : 'Présence validée') + ' pour ' + nomComplet(l), 'ok');
      charger(true);
    }).catch(function (e) { btn.classList.toggle('on', on); JEF.toast(e.message, 'erreur'); });
  }

  function executer(type, id, op, extra, btn, forcer, dejaConfirme) {
    if (op === 'badge_pdf') { ouvrirBadgePdf(type, id, preparerFenetre('Préparation du badge'), btn); return; }
    var conf = CONFIRMATIONS[op];
    var lancer = function () {
      var retablir = JEF.attente(btn, 'En cours');
      etatSynchro('en-cours', 'Envoi en cours');
      JEF.post('admin_action', { data: Object.assign({ type: type, id: id, op: op, forcer: !!forcer }, extra) }, { delai: 120000 }).then(function () {
        retablir(); JEF.toast(SUCCES[op] || 'Fait', 'ok'); charger(true);
      }).catch(function (e) {
        retablir(); etatSynchro('', 'À jour');
        if (e.code === 'confirmation') confirmer('Convention non reçue', e.message, 'Valider quand même', true).then(function (ok) { if (ok) executer(type, id, op, extra, btn, true); });
        else JEF.toast(e.message, 'erreur');
      });
    };
    if (conf && !forcer && !dejaConfirme) confirmer(conf[0], conf[1] + ' Dossier ' + id + '.', conf[2], conf[3]).then(function (ok) { if (ok) lancer(); });
    else lancer();
  }

  function modifier(type, id, donnees, btn) {
    var retablir = JEF.attente(btn, 'Enregistrement');
    JEF.post('admin_modifier', { data: Object.assign({ type: type, id: id }, donnees) }).then(function (r) {
      retablir(); JEF.toast(r.avertissement || 'Modifications enregistrées', r.avertissement ? '' : 'ok'); charger(true);
    }).catch(function (e) { retablir(); JEF.toast(e.message, 'erreur'); });
  }

  // ----- Exports ---------------------------------------------------------------
  function exporter(kind) {
    if (kind === 'vue') {
      if (!tableCourante) { JEF.toast('Cette page n\'a pas de tableau à exporter.', 'erreur'); return; }
      var cols = tableCourante.cfg.colonnes.filter(function (c) { return c.trier !== false || c.cle === 'presence'; });
      var lignes = [cols.map(function (c) { return c.titre; })].concat(tableCourante.lignes.map(function (l) { return cols.map(function (c) { return c.val(l); }); }));
      JEF.telecharger('JEF_' + vue + '_' + new Date().toISOString().slice(0, 10) + '.csv', csvDepuis(lignes));
      JEF.toast('Tableau exporté', 'ok');
      return;
    }
    etatSynchro('en-cours', 'Préparation de l\'export');
    JEF.post('admin_export', { data: { kind: kind } }).then(function (r) { JEF.telecharger(r.nom, r.csv); JEF.toast('Export téléchargé', 'ok'); etatSynchro('', 'À jour'); })
      .catch(function (e) { etatSynchro('erreur', 'Erreur'); JEF.toast(e.message, 'erreur'); });
  }

  // ----- Fenêtres ----------------------------------------------------------------
  /*
   * Fenêtres : elles ne se ferment jamais par erreur.
   * - un clic à côté ne ferme que si rien n'a été saisi (et seulement s'il a commencé et fini sur le voile) ;
   * - Échap demande confirmation si des champs sont remplis ;
   * - la saisie est gardée 30 minutes : si la fenêtre se ferme quand même, elle revient remplie.
   */
  var modaleEtat = { cle: null, initial: '' };
  function valeursModale() { var z = $('#modale-corps'); if (!z) return ''; return JSON.stringify($$('input:not([type=file]), select, textarea', z).map(function (el) { return el.type === 'checkbox' || el.type === 'radio' ? el.checked : el.value; })); }
  function modaleModifiee() { return !!modaleEtat.cle && valeursModale() !== modaleEtat.initial; }
  function ouvrirModale(titre, corps, boutons, taille) {
    var m = $('#modale');
    m.className = 'modale ' + (taille || '');
    JEF.rendre(m, h`<header><h3>${titre}</h3><button type="button" class="fermer-modale" data-fermer-modale aria-label="Fermer">✕</button></header><form class="corps" id="modale-corps" novalidate>${corps}</form>
      <footer>${boutons.map(function (b, i) { return h`<button type="button" class="btn ${b.classe || ''} ${i === 0 && boutons.length > 1 ? 'gauche' : ''}" data-b="${i}">${b.texte}</button>`; })}</footer>`);
    $('#voile').classList.add('ouvert');
    modaleEtat = { cle: 'jef_saisie_' + titre, initial: '' };
    modaleEtat.initial = valeursModale();
    restaurerSaisie();
    $$('[data-b]', m).forEach(function (el) {
      el.addEventListener('click', function () { var b = boutons[Number(el.getAttribute('data-b'))]; if (b.action) b.action($('#modale-corps'), el); else fermerModale(); });
    });
    $('[data-fermer-modale]', m).addEventListener('click', function () { fermerModaleAvecGarde(); });
    $('#modale-corps').addEventListener('submit', function (e) { e.preventDefault(); });
    $('#modale-corps').addEventListener('input', memoriserSaisie);
    $('#modale-corps').addEventListener('change', memoriserSaisie);
    if (!mobile()) { var premier = $('input:not([type=checkbox]):not([type=radio]):not([type=file]), select, textarea', m); if (premier) premier.focus(); }
  }
  function memoriserSaisie() {
    if (!modaleEtat.cle) return;
    try { if (modaleModifiee()) sessionStorage.setItem(modaleEtat.cle, JSON.stringify({ t: Date.now(), v: valeursModale() })); } catch (e) { /* rien */ }
  }
  function restaurerSaisie() {
    try {
      var x = JSON.parse(sessionStorage.getItem(modaleEtat.cle) || 'null');
      if (!x || Date.now() - x.t > 1800000) return;
      var v = JSON.parse(x.v), els = $$('input:not([type=file]), select, textarea', $('#modale-corps'));
      if (v.length !== els.length) return;
      els.forEach(function (el, i) { if (el.type === 'checkbox' || el.type === 'radio') el.checked = !!v[i]; else el.value = v[i]; el.dispatchEvent(new Event('change', { bubbles: true })); });
      JEF.toast('Votre saisie précédente a été restaurée.', 'ok');
    } catch (e) { /* rien */ }
  }
  /** Fermeture normale (Annuler, enregistrement réussi) : la saisie mémorisée est oubliée. */
  function fermerModale() {
    try { if (modaleEtat.cle) sessionStorage.removeItem(modaleEtat.cle); } catch (e) { /* rien */ }
    modaleEtat = { cle: null, initial: '' };
    $('#voile').classList.remove('ouvert');
  }
  /** Croix, Échap ou clic à côté : on demande avant de perdre une saisie. */
  function fermerModaleAvecGarde() {
    if (!modaleModifiee()) { fermerModale(); return; }
    if (window.confirm('Fermer sans enregistrer ? Ce que vous avez saisi reste gardé 30 minutes si vous rouvrez la même fenêtre.')) { memoriserSaisie(); modaleEtat = { cle: null, initial: '' }; $('#voile').classList.remove('ouvert'); }
  }
  function confirmer(titre, texte, libelle, danger) {
    return new Promise(function (resoudre) {
      ouvrirModale(titre, h`<p style="margin:0;">${texte}</p>`, [
        { texte: 'Annuler', action: function () { fermerModale(); resoudre(false); } },
        { texte: libelle, classe: danger ? 'btn-danger' : 'btn-primaire', action: function () { fermerModale(); resoudre(true); } }]);
    });
  }

  // ======================================================================
  // Recherche rapide et événements de la barre
  // ======================================================================
  function rechercher(q) {
    var z = $('#resultats');
    q = normal(q).trim();
    if (q.length < 2 || !D) { z.hidden = true; return; }
    var res = [];
    D.stagiaires.forEach(function (l) { if (normal([l.ID, l.Nom, l.Prenom, l.Email, l.Etablissement].join(' ')).indexOf(q) !== -1) res.push({ type: 'STAG', id: l.ID, nom: nomComplet(l), info: 'Stagiaire - ' + (l.Etablissement || '') }); });
    D.badges.forEach(function (b) { if (normal([b.ID, b.Nom, b.Prenom, b.Email, b.Organisme].join(' ')).indexOf(q) !== -1) res.push({ type: 'PRO', id: b.ID, nom: nomComplet(b), info: (PROFILS[b.Profil] || b.Profil) + ' - ' + (b.Organisme || '') }); });
    D.entreprises.forEach(function (e) { if (normal([e.ID, e.Nom, e.Contact, e.Email_Contact].join(' ')).indexOf(q) !== -1) res.push({ type: 'ENT', id: e.ID, nom: e.Nom, info: 'Entreprise partenaire' }); });
    res = res.slice(0, 10);
    JEF.rendre(z, res.length ? res.map(function (r, i) { return h`<button data-r="${i}" class="${i === 0 ? 'actif' : ''}"><b>${r.nom}</b><small>${r.info}</small></button>`; }) : h`<div style="padding:8px;color:var(--texte-2);">Aucun résultat</div>`);
    z.hidden = false;
    z._res = res;
    $$('[data-r]', z).forEach(function (b) { b.addEventListener('click', function () { var r = res[Number(b.getAttribute('data-r'))]; z.hidden = true; $('#recherche').value = ''; ouvrirFiche(r.type, r.id); }); });
  }

  function basculerMenu(bouton, menu) {
    var ouvert = !menu.hidden;
    $$('.deroulant').forEach(function (d) { d.hidden = true; });
    menu.hidden = ouvert;
    bouton.setAttribute('aria-expanded', String(!ouvert));
  }

  $('#recherche').addEventListener('input', function () { rechercher(this.value); });
  $('#recherche').addEventListener('keydown', function (e) {
    var z = $('#resultats');
    if (e.key === 'Escape') { z.hidden = true; this.value = ''; }
    if (e.key === 'Enter' && z._res && z._res[0]) { var r = z._res[0]; z.hidden = true; this.value = ''; ouvrirFiche(r.type, r.id); }
  });
  $('#b-exporter').addEventListener('click', function (e) { e.stopPropagation(); basculerMenu(this, $('#menu-export')); });
  $('#b-compte').addEventListener('click', function (e) { e.stopPropagation(); basculerMenu(this, $('#menu-compte')); });
  $('#menu-export').addEventListener('click', function (e) { var b = e.target.closest('[data-export]'); if (b) { this.hidden = true; exporter(b.getAttribute('data-export')); } });
  $('#menu-compte').addEventListener('click', function (e) {
    var b = e.target.closest('[data-compte]'); if (!b) return;
    this.hidden = true;
    var c = b.getAttribute('data-compte');
    if (c === 'sortir') JEF.deconnexion(); else if (c === 'installer') JEF.installer(); else aller('aide');
  });
  var autonome = JEF.appli('admin.html', function (dispo) { var b = $('#menu-compte [data-compte=installer]'); if (b) b.hidden = !dispo; });
  if (autonome) document.body.classList.add('autonome');
  document.addEventListener('click', function (e) {
    if (!e.target.closest('.deroulant-zone')) $$('.deroulant').forEach(function (d) { d.hidden = true; });
    if (!e.target.closest('.recherche')) $('#resultats').hidden = true;
  });
  $('#b-imprimer').addEventListener('click', function () { window.print(); });
  $('#b-sur-place').addEventListener('click', function () { if (D) modaleSurPlace(); });
  $('#b-actualiser').addEventListener('click', function () { journal = null; if (vue === 'reglages' && !reglagesModifies) reglages = null; charger(); });
  function ouvrirMenu(o) { $('#menu').classList.toggle('ouvert', o); document.body.classList.toggle('menu-ouvert', o); }
  $('#menu-ouvrir').addEventListener('click', function () { ouvrirMenu(true); });
  $('#menu-fermer').addEventListener('click', function () { ouvrirMenu(false); });
  $('#voile-menu').addEventListener('click', function () { ouvrirMenu(false); });
  $('#nav-menu').addEventListener('click', function () { ouvrirMenu(!$('#menu').classList.contains('ouvert')); });
  $('#nav-plus').addEventListener('click', function () { ouvrirMenu(false); if (D) modaleSurPlace(); });
  $$('#nav-bas [data-nav]').forEach(function (b) { b.addEventListener('click', function () { ouvrirMenu(false); aller(b.getAttribute('data-nav')); }); });
  $('#b-cherche').addEventListener('click', function () {
    var barre = $('.barre'), o = !barre.classList.contains('cherche');
    barre.classList.toggle('cherche', o); barre.classList.remove('deplie'); this.setAttribute('aria-expanded', String(o));
    if (o) setTimeout(function () { $('#recherche').focus(); }, 30);
  });
  $('#b-plus').addEventListener('click', function () {
    var barre = $('.barre'), o = !barre.classList.contains('deplie');
    barre.classList.toggle('deplie', o); barre.classList.remove('cherche'); this.setAttribute('aria-expanded', String(o));
  });
  // Retour au premier plan (appli installée, téléphone) : données rafraîchies si elles ont plus d'une minute.
  var derniereCharge = Date.now();
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && D && Date.now() - derniereCharge > 60000 && !fiche && !$('#voile').classList.contains('ouvert') && !reglagesModifies) { derniereCharge = Date.now(); charger(true); }
  });
  var downSurVoile = false;
  $('#voile').addEventListener('mousedown', function (e) { downSurVoile = e.target === this; });
  $('#voile').addEventListener('click', function (e) { if (e.target === this && downSurVoile && !modaleModifiee()) fermerModale(); downSurVoile = false; });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { if ($('#voile').classList.contains('ouvert')) fermerModaleAvecGarde(); else if (fiche) fermerFicheUtilisateur(); }
    if (e.key === '/' && document.activeElement === document.body) { e.preventDefault(); $('#recherche').focus(); }
  });
  window.addEventListener('beforeunload', function (e) { if (reglagesModifies) { e.preventDefault(); e.returnValue = ''; } });

  demarrer();
})();
