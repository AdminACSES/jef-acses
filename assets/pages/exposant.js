/* Préinscription des entreprises partenaires exposantes, sous réserve de validation par le bureau.
   L'offre (stand, personnes incluses, repas) et l'estimation du coût se calculent depuis les réglages. */
(function () {
  'use strict';
  var h = JEF.h, $ = JEF.$, $$ = JEF.$$;
  var form = $('#form'), X = { stand: 0, inclus: 2, supp: 0 }, repas = [];
  JEF.piege(form);

  function estimation() {
    var n = Math.max(1, Math.min(20, Number($('#personnes').value) || 1)), sup = Math.max(0, n - X.inclus), mt = sup * X.supp;
    var separe = ($('input[name=facturation]:checked', form) || {}).value === 'Séparée';
    JEF.rendre('#estimation', h`<b>Estimation pour ${n} personne${n > 1 ? 's' : ''}</b>
      ${separe ? h`<div class="expo-ligne"><span>Facture 1 : le stand, ${X.inclus} personnes incluses</span><b>${JEF.euros(X.stand)}</b></div>
        <div class="expo-ligne"><span>Facture 2 : ${sup} personne${sup > 1 ? 's' : ''} supplémentaire${sup > 1 ? 's' : ''} × ${JEF.euros(X.supp)}</span><b>${sup ? JEF.euros(mt) : 'aucune facture'}</b></div>`
        : h`<div class="expo-ligne"><span>Le stand, ${X.inclus} personnes incluses</span><b>${JEF.euros(X.stand)}</b></div>
        <div class="expo-ligne"><span>${sup} personne${sup > 1 ? 's' : ''} supplémentaire${sup > 1 ? 's' : ''} × ${JEF.euros(X.supp)}</span><b>${JEF.euros(mt)}</b></div>`}
      <div class="expo-ligne total"><span>Total TTC estimé</span><b>${JEF.euros(X.stand + mt)}</b></div>
      <small>Le montant définitif dépend des personnes que vous nommerez dans votre espace exposant.</small>`);
  }

  JEF.config().then(function (cfg) {
    JEF.habiller(cfg);
    X = cfg.exposants || X;
    repas = Object.keys(cfg.repas || {}).map(function (c) { return cfg.repas[c].libelle; }).filter(Boolean);
    $('#prix-stand').textContent = JEF.euros(X.stand);
    $('#prix-supp').textContent = JEF.euros(X.supp);
    JEF.rendre('#inclus-stand', h`<li>Un emplacement de stand dans l'espace exposants</li><li><b>${X.inclus} personnes incluses</b>, avec leur badge</li>
      ${repas.length ? h`<li>Les repas de ces ${X.inclus} personnes : ${repas.join(', ')}</li>` : ''}`);
    JEF.rendre('#inclus-supp', h`<li>Un badge exposant à son nom</li>${repas.length ? h`<li>Ses ${repas.length} repas : ${repas.join(', ')}</li>` : ''}`);
    if (!X.ouvert) { var f = $('#ferme'); f.hidden = false; f.textContent = X.raison || 'Les préinscriptions ne sont pas ouvertes.'; $('#envoyer').disabled = true; }
    estimation();
  }).catch(function (e) { JEF.toast(e.message, 'erreur'); });

  $('#personnes').addEventListener('input', estimation);
  $$('input[name=facturation]', form).forEach(function (r) { r.addEventListener('change', estimation); });

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (!JEF.valider(form)) return;
    var data = JEF.lireFormulaire(form);
    var retablir = JEF.attente($('#envoyer'), 'Envoi de la préinscription');
    JEF.post('exp_demande', { data: data }).then(function (rep) {
      form.hidden = true;
      var r = $('#resultat'); r.hidden = false;
      JEF.rendre(r, h`<div class="coche">✓</div><h2>Préinscription reçue</h2>
        <p>Demande <b class="mono">${rep.id}</b> enregistrée pour <b>${data.entreprise}</b>.</p>
        <p>Elle ne vaut pas encore confirmation : le bureau de l'ACSES étudie les demandes et vous recontacte selon la place disponible. Un accusé de réception vient de partir à ${data.email}.</p>
        <a class="btn" href="./">Retour à l'accueil</a>`);
      r.scrollIntoView({ behavior: 'smooth' });
    }).catch(function (e) { retablir(); JEF.toast(e.message, 'erreur'); });
  });
})();
