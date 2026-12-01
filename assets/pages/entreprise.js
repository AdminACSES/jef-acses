/* Espace d'une entreprise partenaire retenue : représentants nommés, repas cochés (pour compter les couverts), badges. */
(function () {
  'use strict';
  var h = JEF.h, $ = JEF.$, $$ = JEF.$$;
  var id = JEF.parametre('id'), k = JEF.parametre('k'), E = null;
  var COURTS = { JM: 'Déj. jour 1', GALA: 'Soirée', VM: 'Déj. jour 2' };

  function erreur(t) { $('#chargement').hidden = true; var z = $('#erreur'); z.hidden = false; z.textContent = t; }
  function charger() {
    return JEF.post('ent_lire', { data: { id: id, k: k } }).then(rendre).catch(function (e) { erreur(e.message); });
  }
  function rendre(r) {
    E = r; $('#chargement').hidden = true;
    var z = $('#espace'); z.hidden = false;
    var e = r.entreprise;
    if (!r.retenue) {
      JEF.rendre(z, h`<section class="carte"><h1>${e.nom}</h1><p>État de votre demande : <b>${e.etat}</b>.</p>
        <p>Votre espace s'ouvrira dès que votre participation sera confirmée par le bureau de l'ACSES.</p></section>`);
      return;
    }
    var supp = r.representants.filter(function (p) { return p.pass === 'Supplémentaire'; });
    var total = supp.reduce(function (t, p) { return t + p.montant; }, 0);
    var lib = r.repas || {};
    JEF.rendre(z, h`<section class="carte expo-tete"><div><h1>${e.nom}</h1><p class="petit">${r.edition} - ${r.dates}</p></div>
        <div class="expo-stand"><small>Stand</small><b>${e.stand || '-'}</b></div></section>
      <section class="carte">
        <h2>Vos représentants</h2>
        <p class="petit">${r.inclus} personnes incluses avec le stand, repas compris. Au-delà, ${JEF.euros(r.tarifSupp)} par personne, trois repas compris.
          Les repas cochés servent seulement à compter les couverts.${r.limite ? ' Date limite : ' + r.limite + '.' : ''}</p>
        <div class="expo-compteur"><span><b>${Math.min(r.representants.length, r.inclus)}</b> / ${r.inclus} inclus</span><span><b>${supp.length}</b> supplémentaire${supp.length > 1 ? 's' : ''} : ${JEF.euros(total)}</span></div>
        <div class="expo-liste">${r.representants.map(function (p) {
          return h`<div class="expo-rep" data-rep="${p.id}"><div class="expo-rep-nom"><b>${p.prenom} ${p.nom}</b><small>${[p.fonction, p.email].filter(Boolean).join(' - ')}</small>
              <span class="tag ${p.pass === 'Inclus' ? 't-vert' : 't-orange'}">${p.pass === 'Inclus' ? 'Inclus' : 'Supplémentaire ' + JEF.euros(p.montant)}</span></div>
            <div class="expo-repas">${['JM', 'GALA', 'VM'].map(function (c) { return h`<label class="case"><input type="checkbox" data-repas="${c}" ${JEF.brut(p.repas[c] ? 'checked' : '')} ${JEF.brut(r.modifiable ? '' : 'disabled')}> ${lib[c] ? lib[c].libelle : COURTS[c]}</label>`; })}</div>
            <div class="expo-actions">${p.badgeEnvoye ? h`<span class="tag t-vert">Badge envoyé</span>` : (p.email ? h`<button class="btn btn-s btn-orange" data-badge="${p.id}">Envoyer le badge</button>` : h`<span class="petit">Ajoutez un email pour envoyer le badge</span>`)}
              ${r.modifiable && !p.badgeEnvoye ? h`<button class="btn btn-s" data-retirer="${p.id}">Retirer</button>` : ''}</div></div>`;
        })}${r.representants.length ? '' : h`<p class="petit">Aucun représentant pour l'instant.</p>`}</div>
        ${r.modifiable ? h`<form id="ajout" class="expo-ajout" novalidate><h3>Ajouter une personne</h3>
          <div class="grille g2">
            <div class="champ"><label class="obligatoire" for="a-prenom">Prénom</label><input id="a-prenom" name="prenom" type="text" required maxlength="80"></div>
            <div class="champ"><label class="obligatoire" for="a-nom">Nom</label><input id="a-nom" name="nom" type="text" required maxlength="80"></div>
            <div class="champ"><label for="a-fonction">Fonction</label><input id="a-fonction" name="fonction" type="text" maxlength="120"></div>
            <div class="champ"><label for="a-email">Email</label><input id="a-email" name="email" type="email" maxlength="120"><span class="aide">Pour recevoir son badge.</span></div>
            <div class="champ"><label for="a-tel">Téléphone</label><input id="a-tel" name="telephone" type="tel" maxlength="25"></div>
          </div>
          <fieldset class="champ"><legend class="legende">Repas</legend><div class="expo-repas">${['JM', 'GALA', 'VM'].map(function (c) { return h`<label class="case"><input type="checkbox" name="repas_${c}" checked> ${lib[c] ? lib[c].libelle : COURTS[c]}</label>`; })}</div></fieldset>
          <p class="petit" id="ajout-prix"></p>
          <button class="btn btn-orange" type="submit" id="ajout-ok">Ajouter</button></form>` : h`<p class="alerte a-info">La liste est close. Pour une modification, écrivez à ${r.contactAcses}.</p>`}
      </section>`);
    var prix = $('#ajout-prix');
    if (prix) prix.textContent = r.representants.length >= r.inclus ? 'Cette personne sera facturée ' + JEF.euros(r.tarifSupp) + ', trois repas compris.' : 'Cette personne est incluse avec le stand.';
    brancher();
  }
  function action(data, bouton, texte) {
    var retablir = JEF.attente(bouton, texte || 'Enregistrement');
    return JEF.post('ent_maj', { data: Object.assign({ id: id, k: k }, data) }).then(function (r) { retablir(); rendre(r); return r; }).catch(function (e) { retablir(); JEF.toast(e.message, 'erreur'); });
  }
  function brancher() {
    var f = $('#ajout');
    if (f) f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (!JEF.valider(f)) return;
      var v = JEF.lireFormulaire(f);
      action({ op: 'ajouter', representant: { prenom: v.prenom, nom: v.nom, fonction: v.fonction, email: v.email, telephone: v.telephone, repas: { JM: v.repas_JM, GALA: v.repas_GALA, VM: v.repas_VM } } }, $('#ajout-ok'), 'Ajout').then(function (r) { if (r) JEF.toast('Personne ajoutée', 'ok'); });
    });
    $$('[data-repas]').forEach(function (c) { c.addEventListener('change', function () {
      var bloc = c.closest('[data-rep]'), rp = {};
      $$('[data-repas]', bloc).forEach(function (x) { rp[x.getAttribute('data-repas')] = x.checked; });
      JEF.post('ent_maj', { data: { id: id, k: k, op: 'repas', badge: bloc.getAttribute('data-rep'), repas: rp } }).then(function () { JEF.toast('Repas enregistrés', 'ok'); }).catch(function (e) { c.checked = !c.checked; JEF.toast(e.message, 'erreur'); });
    }); });
    $$('[data-badge]').forEach(function (b) { b.addEventListener('click', function () { action({ op: 'badge', badge: b.getAttribute('data-badge') }, b, 'Envoi').then(function (r) { if (r) JEF.toast('Badge envoyé', 'ok'); }); }); });
    $$('[data-retirer]').forEach(function (b) { b.addEventListener('click', function () { if (window.confirm('Retirer cette personne ?')) action({ op: 'retirer', badge: b.getAttribute('data-retirer') }, b, 'Retrait'); }); });
  }
  JEF.config().then(JEF.habiller).catch(function () { /* rien */ });
  if (!id || !k) erreur('Ce lien n\'est pas complet. Utilisez le lien reçu par email.'); else charger();
})();
