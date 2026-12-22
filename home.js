/* ==========================================================================
   FindME Football - Ana sayfa
   Lig kartlari, UCL sayaclari ve "yakinda" bildirimi
   ========================================================================== */

(function () {
    'use strict';

    /* ----------------------------------------------------------------------
       UCL sayilarini veri dosyasindan guncelle
       ---------------------------------------------------------------------- */

    var DATA = window.FOOTBALL_DATA;

    if (DATA && Array.isArray(DATA.players)) {
        var playersEl = document.getElementById('uclPlayers');
        var teamsEl = document.getElementById('uclTeams');

        if (playersEl && DATA.players.length > 0) {
            playersEl.textContent = String(DATA.players.length);
        }
        if (teamsEl && DATA.clubs) {
            var teamCount = Object.keys(DATA.clubs).length;
            if (teamCount > 0) teamsEl.textContent = String(teamCount);
        }
    }

    /* ----------------------------------------------------------------------
       Kilitli ligler: "Yakinda" bildirimi
       ---------------------------------------------------------------------- */

    var toast = document.getElementById('homeToast');
    var toastTimer = null;

    function showToast(message) {
        if (!toast) return;

        toast.textContent = message;
        toast.hidden = false;
        toast.classList.remove('is-show');
        void toast.offsetWidth;
        toast.classList.add('is-show');

        window.clearTimeout(toastTimer);
        toastTimer = window.setTimeout(function () {
            toast.classList.remove('is-show');
            toast.hidden = true;
        }, 2400);
    }

    var locked = document.querySelectorAll('[data-locked]');
    Array.prototype.forEach.call(locked, function (el) {
        el.addEventListener('click', function (event) {
            event.preventDefault();
            showToast(el.getAttribute('data-locked') + ' çok yakında eklenecek.');
        });
    });
})();
