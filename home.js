/* ==========================================================================
   FindME Football - Ana sayfa
   Lig kartlari, UCL sayaclari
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
        var squadPlayersEl = document.getElementById('squadPlayers');

        if (playersEl && DATA.players.length > 0) {
            playersEl.textContent = String(DATA.players.length);
        }
        if (squadPlayersEl && DATA.players.length > 0) {
            squadPlayersEl.textContent = String(DATA.players.length);
        }
        if (teamsEl && DATA.clubs) {
            var teamCount = Object.keys(DATA.clubs).length;
            if (teamCount > 0) teamsEl.textContent = String(teamCount);
        }
    }
})();
