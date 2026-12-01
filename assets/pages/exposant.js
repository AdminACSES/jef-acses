/* Préinscription des entreprises partenaires exposantes, sous réserve de validation par le bureau. */
(function () {
  'use strict';
  var h = JEF.h, $ = JEF.$;
  var form = $('#form');
  JEF.piege(form);

  JEF.config().then(function (cfg) {
    JEF.habiller(cfg);
    var x = cfg.exposants || {};
    JEF.rendre('#expo-tarifs', h`<div><b>${JEF.euros(x.stand)}</b><span>le stand, ${x.inclus} personnes incluses, repas compris</span></div>
      <div><b>${JEF.euros(x.supp)}</b><span>par personne supplémentaire, trois repas compris</span></div>`);
    if (!x.ouvert) { var f = $('#ferme'); f.hidden = false; f.textContent = x.raison || 'Les préinscriptions ne sont pas ouvertes.'; $('#envoyer').disabled = true; }
  }).catch(function (e) { JEF.toast(e.message, 'erreur'); });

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
        <p>Elle reste sous réserve de validation par le bureau de l'ACSES et de place disponible. Une confirmation vient de partir à ${data.email}.</p>
        <a class="btn" href="./">Retour à l'accueil</a>`);
      r.scrollIntoView({ behavior: 'smooth' });
    }).catch(function (e) { retablir(); JEF.toast(e.message, 'erreur'); });
  });
})();
