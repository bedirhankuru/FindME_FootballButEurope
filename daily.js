/* ==========================================================================
   FindME Football - Günün Futbolcusu
   Günlük tek futbolcu: tarihe göre deterministik seçim, sıralı ipuçları,
   az ipucuyla bilme puanı (5-4-3-2-1), otomatik tamamlama ve paylaşım.
   ========================================================================== */

(function () {
    'use strict';

    var DATA = window.FOOTBALL_DATA;

    if (!DATA || !Array.isArray(DATA.players) || DATA.players.length === 0) {
        document.body.innerHTML =
            '<p style="font-family:sans-serif;color:#fff;padding:48px 24px;text-align:center;line-height:1.6">' +
            'Veri bulunamadı: <code>data/players.js</code> yüklenemedi veya boş.<br>' +
            'Önce <code>tools/fetch-data.ps1</code> scriptini çalıştırın.' +
            '</p>';
        return;
    }

    /* ----------------------------------------------------------------------
       Oyuncu Vikipedi bağlantısı
       Türkçe Wikipedia madde başlığı wiki-links.js içinde Transfermarkt
       oyuncu ID'sine göre tutulur; maddesi olmayanlarda arama sayfasına gider.
       ---------------------------------------------------------------------- */

    function playerWikiUrl(player) {
        var links = window.FINDME_WIKI_LINKS || {};
        var match = /\/spieler\/(\d+)/.exec((player && player.tmUrl) || '');
        var tmId = match ? match[1] : '';
        if (tmId && Object.prototype.hasOwnProperty.call(links, tmId) && links[tmId]) {
            return 'https://tr.wikipedia.org/wiki/' + encodeURIComponent(links[tmId]);
        }
        return 'https://tr.wikipedia.org/w/index.php?search=' +
            encodeURIComponent((player && player.name) || '') + '&ns0=1';
    }

    /* ----------------------------------------------------------------------
       Günlük tarih / sayı hesabı (Türkiye saati, UTC+3; sunucu gerekmez)
       ---------------------------------------------------------------------- */

    var MS_DAY = 86400000;
    var TURKEY_OFFSET_MS = 3 * 3600000;
    var EPOCH_UTC = Date.UTC(2026, 0, 1); // 1 Ocak 2026 = Gün #1
    var MONTHS_TR = [
        'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
        'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'
    ];
    var WEEKDAYS_TR = [
        'Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'
    ];

    function pad2(n) {
        return n < 10 ? '0' + n : String(n);
    }

    function getDailyInfo(nowMs) {
        var now = typeof nowMs === 'number' ? nowMs : Date.now();
        var shifted = new Date(now + TURKEY_OFFSET_MS);
        var year = shifted.getUTCFullYear();
        var month = shifted.getUTCMonth();
        var day = shifted.getUTCDate();
        var dayUtc = Date.UTC(year, month, day);
        var issue = Math.round((dayUtc - EPOCH_UTC) / MS_DAY) + 1;
        var nextResetAt = dayUtc + MS_DAY - TURKEY_OFFSET_MS;

        return {
            issue: issue,
            dateKey: year + '-' + pad2(month + 1) + '-' + pad2(day),
            dateLabel: day + ' ' + MONTHS_TR[month] + ' ' + year,
            weekdayLabel: WEEKDAYS_TR[shifted.getUTCDay()],
            nextResetAt: nextResetAt
        };
    }

    var info = getDailyInfo();

    // Aynı gün herkese aynı futbolcu: oyuncular id'ye göre sabit sıralanır,
    // gün numarası 969 ile aralarında asal olan 397 adımla ilerler.
    var sortedPlayers = DATA.players.slice().sort(function (a, b) {
        var diff = Number(a.id) - Number(b.id);
        if (isFinite(diff) && diff !== 0) return diff;
        return String(a.id).localeCompare(String(b.id));
    });

    function pickDailyPlayer(issue, players) {
        if (!players.length) return null;
        var n = players.length;
        var base = issue - 1;
        var index = ((((base * 397) + 113) % n) + n) % n;
        return players[index];
    }

    var currentPlayer = pickDailyPlayer(info.issue, sortedPlayers);
    if (!currentPlayer) {
        document.body.innerHTML =
            '<p style="font-family:sans-serif;color:#fff;padding:48px 24px;text-align:center;line-height:1.6">' +
            'Günün futbolcusu belirlenemedi.' +
            '</p>';
        return;
    }

    var playerById = {};
    sortedPlayers.forEach(function (player) {
        playerById[String(player.id)] = player;
    });

    /* ----------------------------------------------------------------------
       Sözlükler (main.js ile aynı veri dili)
       ---------------------------------------------------------------------- */

    var POS_TR = {
        GK: 'Kaleci',
        CB: 'Stoper',
        LB: 'Sol Bek',
        RB: 'Sağ Bek',
        DM: 'Ön Libero',
        CM: 'Merkez Orta Saha',
        AM: 'Ofansif Orta Saha',
        LM: 'Sol Orta Saha',
        RM: 'Sağ Orta Saha',
        LW: 'Sol Kanat',
        RW: 'Sağ Kanat',
        ST: 'Santrfor',
        SS: 'İkinci Forvet',
        FW: 'Forvet',
        MF: 'Orta Saha',
        DF: 'Defans'
    };

    var FOOT_INFO = {
        R: { code: '(R)', label: 'Sağ Ayak' },
        L: { code: '(L)', label: 'Sol Ayak' },
        B: { code: '(R/L)', label: 'Çift Ayak' }
    };

    var COUNTRY_SPECIAL = {
        'gb-eng': 'İngiltere',
        'gb-sct': 'İskoçya',
        'gb-wls': 'Galler',
        'gb-nir': 'Kuzey İrlanda',
        xk: 'Kosova'
    };

    var regionNames = null;
    try {
        regionNames = new Intl.DisplayNames(['tr'], { type: 'region' });
    } catch (e) {
        regionNames = null;
    }

    function countryLabel(code) {
        if (!code) return '';
        if (COUNTRY_SPECIAL[code]) return COUNTRY_SPECIAL[code];
        if (regionNames) {
            try {
                var name = regionNames.of(String(code).toUpperCase());
                if (name) return name;
            } catch (e) { /* yok say */ }
        }
        return String(code).toUpperCase();
    }

    function clubDisplayName(slug) {
        return DATA.clubs && DATA.clubs[slug] ? DATA.clubs[slug].name : slug;
    }

    /* ----------------------------------------------------------------------
       İpucu tanımları
       ---------------------------------------------------------------------- */

    // Sıra: 1 Ayak -> 2 Mevki -> 3 Ülke -> 4 Takım -> 5 Fotoğraf
    var CLUES = [
        { key: 'foot', label: 'Ayak' },
        { key: 'pos', label: 'Mevki' },
        { key: 'country', label: 'Ülke' },
        { key: 'club', label: 'Takım' },
        { key: 'photo', label: 'Fotoğraf' }
    ];

    function pointsForClueCount(count) {
        return Math.max(1, 6 - count);
    }

    /* ----------------------------------------------------------------------
       Kayıtlı günlük durum (sayfa yenilenince aynı gün kaldığı yerden devam)
       ---------------------------------------------------------------------- */

    var STORAGE_KEY = 'findme_daily_state_v1';

    var state = {
        issue: info.issue,
        dateKey: info.dateKey,
        answerId: String(currentPlayer.id),
        openClues: 1,
        wrongIds: [],
        status: 'playing', // playing | solved | gaveup
        score: 0
    };

    function loadSavedState() {
        try {
            var raw = window.localStorage.getItem(STORAGE_KEY);
            if (!raw) return null;
            var saved = JSON.parse(raw);
            if (!saved || typeof saved !== 'object') return null;
            if (Number(saved.issue) !== info.issue) return null;
            if (saved.dateKey && saved.dateKey !== info.dateKey) return null;
            if (String(saved.answerId) !== String(currentPlayer.id)) return null;
            if (['playing', 'solved', 'gaveup'].indexOf(saved.status) === -1) return null;

            var open = parseInt(saved.openClues, 10);
            if (!isFinite(open)) open = 1;
            open = Math.max(1, Math.min(5, open));

            var wrong = [];
            if (Array.isArray(saved.wrongIds)) {
                saved.wrongIds.forEach(function (id) {
                    var key = String(id);
                    if (key !== state.answerId && playerById[key] && wrong.indexOf(key) === -1) {
                        wrong.push(key);
                    }
                });
            }

            var status = saved.status;
            var score = 0;
            if (status === 'solved') score = pointsForClueCount(open);
            if (status === 'gaveup') score = 0;

            return {
                issue: info.issue,
                dateKey: info.dateKey,
                answerId: String(currentPlayer.id),
                openClues: open,
                wrongIds: wrong,
                status: status,
                score: score
            };
        } catch (e) {
            return null;
        }
    }

    function saveState() {
        try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        } catch (e) { /* yok say */ }
    }

    var savedState = loadSavedState();
    if (savedState) state = savedState;

    /* ----------------------------------------------------------------------
       DOM
       ---------------------------------------------------------------------- */

    function $(id) {
        return document.getElementById(id);
    }

    var els = {
        statIssue: $('statIssue'),
        statClues: $('statClues'),
        statPoints: $('statPoints'),
        pointsStat: $('pointsStat'),
        dailyDate: $('dailyDate'),
        dailyCountdown: $('dailyCountdown'),
        dailyCard: $('dailyCard'),
        dailyPhotoPanel: $('dailyPhotoPanel'),
        dailyPhotoFrame: $('dailyPhotoFrame'),
        dailyPhoto: $('dailyPhoto'),
        photoLock: $('photoLock'),
        dailyPhotoTag: $('dailyPhotoTag'),
        answerCard: $('answerCard'),
        answerName: $('answerName'),
        answerMeta: $('answerMeta'),
        answerLink: $('answerLink'),
        dots: $('dailyDots'),
        progressCount: $('dailyProgressCount'),
        nextClueBtn: $('nextClueBtn'),
        nextClueLabel: $('nextClueLabel'),
        nextClueCost: $('nextClueCost'),
        clues: $('dailyClues'),
        dailyPlay: $('dailyPlay'),
        guessPanel: $('guessPanel'),
        guessForm: $('guessForm'),
        guessInput: $('guessInput'),
        guessSubmit: $('guessSubmit'),
        guessSuggestions: $('guessSuggestions'),
        feedback: $('dailyFeedback'),
        feedbackIcon: $('dailyFeedbackIcon'),
        feedbackMain: $('dailyFeedbackMain'),
        feedbackSub: $('dailyFeedbackSub'),
        wrongList: $('dailyWrongList'),
        giveUpBtn: $('giveUpBtn'),
        dailyResult: $('dailyResult'),
        resultScore: $('resultScore'),
        resultScoreValue: $('resultScoreValue'),
        resultKicker: $('resultKicker'),
        resultTitle: $('resultTitle'),
        resultSub: $('resultSub'),
        shareText: $('shareText'),
        copyShareBtn: $('copyShareBtn'),
        whatsappShareBtn: $('whatsappShareBtn'),
        resultMeta: $('resultMeta'),
        resultCountdown: $('resultCountdown'),
        confetti: $('confetti')
    };

    var reducedMotion = false;
    try {
        reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (e) { reducedMotion = false; }

    var keyboardMode = false;

    function makeEl(tag, className, text) {
        var node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined && text !== null) node.textContent = text;
        return node;
    }

    function focusElement(el) {
        if (!el) return;
        window.requestAnimationFrame(function () {
            try {
                el.focus({ preventScroll: true });
            } catch (e) {
                el.focus();
            }
        });
    }

    /* ----------------------------------------------------------------------
       İpucu kutuları ve fotoğraf
       ---------------------------------------------------------------------- */

    var LOCK_SVG =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<rect x="5" y="10.5" width="14" height="9.5" rx="2.4"/>' +
        '<path d="M8.2 10.5V7.8a3.8 3.8 0 0 1 7.6 0v2.7"/>' +
        '<circle cx="12" cy="15.2" r="1.15" fill="currentColor" stroke="none"/>' +
        '</svg>';

    var clueBoxes = [];

    function buildDots() {
        els.dots.innerHTML = '';
        for (var i = 0; i < CLUES.length; i++) {
            var dot = document.createElement('span');
            dot.className = 'daily-dot';
            els.dots.appendChild(dot);
        }
    }

    function buildClueBoxes() {
        els.clues.innerHTML = '';
        clueBoxes = [];

        for (var i = 0; i < 4; i++) {
            var def = CLUES[i];

            var box = document.createElement('div');
            box.className = 'clue daily-clue is-locked';
            box.setAttribute('data-clue', def.key);

            var label = document.createElement('span');
            label.className = 'clue-label daily-clue-label';

            var step = document.createElement('span');
            step.className = 'clue-step';
            step.textContent = String(i + 1);
            step.setAttribute('aria-hidden', 'true');

            var labelText = document.createElement('span');
            labelText.className = 'clue-label-text';
            labelText.textContent = def.label;

            label.appendChild(step);
            label.appendChild(labelText);

            var body = document.createElement('div');
            body.className = 'clue-body daily-clue-body';
            body.hidden = true;

            var locked = document.createElement('div');
            locked.className = 'clue-locked';
            locked.innerHTML = LOCK_SVG;
            locked.appendChild(makeEl('span', null, 'İpucu kilitli'));

            box.appendChild(label);
            box.appendChild(body);
            box.appendChild(locked);

            els.clues.appendChild(box);
            clueBoxes.push({
                box: box,
                body: body,
                locked: locked,
                def: def,
                index: i
            });
        }
    }

    function fillClueBodies() {
        clueBoxes.forEach(function (entry) {
            var body = entry.body;
            body.innerHTML = '';
            var key = entry.def.key;

            if (key === 'foot') {
                var foot = FOOT_INFO[currentPlayer.foot] || { code: '(' + currentPlayer.foot + ')', label: '' };
                body.appendChild(makeEl('span', 'foot-code', foot.code));
                body.appendChild(makeEl('span', 'foot-name', foot.label));
                return;
            }

            if (key === 'pos') {
                var wrap = makeEl('div', 'pos-wrap');
                var main = makeEl('div', 'pos-main');
                main.appendChild(makeEl('span', 'pos-code', currentPlayer.pos));
                main.appendChild(makeEl('span', 'pos-name', POS_TR[currentPlayer.pos] || currentPlayer.pos));
                wrap.appendChild(main);

                var alts = (currentPlayer.altPos || []).filter(function (code) {
                    return POS_TR[code] && code !== currentPlayer.pos;
                });

                if (alts.length > 0) {
                    var altEl = makeEl('span', 'pos-alt', 'Diğer: ' + alts.join(' · '));
                    altEl.title = alts.map(function (code) {
                        return code + ': ' + POS_TR[code];
                    }).join(', ');
                    wrap.appendChild(altEl);
                }
                body.appendChild(wrap);
                return;
            }

            if (key === 'country') {
                var flag = document.createElement('img');
                flag.className = 'clue-flag';
                flag.src = 'img_countries/' + currentPlayer.country + '.png';
                flag.alt = countryLabel(currentPlayer.country) + ' bayrağı';
                flag.title = countryLabel(currentPlayer.country);
                body.appendChild(flag);
                body.appendChild(makeEl('span', 'daily-clue-value', countryLabel(currentPlayer.country)));
                return;
            }

            if (key === 'club') {
                var club = DATA.clubs && DATA.clubs[currentPlayer.club];
                if (club) {
                    var tile = makeEl('div', 'club-tile');
                    var logo = document.createElement('img');
                    logo.className = 'clue-club';
                    logo.src = club.logo;
                    logo.alt = club.name + ' logosu';
                    logo.title = club.name;
                    tile.appendChild(logo);
                    body.appendChild(tile);
                }
                body.appendChild(makeEl('span', 'daily-clue-value', clubDisplayName(currentPlayer.club)));
            }
        });
    }

    function setPhotoRevealed(revealed) {
        if (revealed) {
            els.dailyPhoto.hidden = false;
            if (els.dailyPhoto.getAttribute('src') !== currentPlayer.img) {
                els.dailyPhoto.src = currentPlayer.img;
                els.dailyPhotoFrame.style.backgroundImage = 'url("' + currentPlayer.img + '")';
            }
            els.dailyPhoto.alt = state.status === 'playing' ? 'Gizemli futbolcu' : currentPlayer.name;
            els.dailyPhotoPanel.classList.add('is-photo-open');
            els.photoLock.hidden = true;
            els.dailyPhotoTag.textContent = state.status === 'playing' ? '5. İpucu · Fotoğraf' : 'Cevap';
        } else {
            els.dailyPhoto.hidden = true;
            els.dailyPhoto.removeAttribute('src');
            els.dailyPhotoFrame.style.backgroundImage = '';
            els.dailyPhoto.alt = '';
            els.dailyPhotoPanel.classList.remove('is-photo-open');
            els.photoLock.hidden = false;
            els.dailyPhotoTag.textContent = 'Fotoğraf gizli';
        }
    }

    // İpucu kutularını ve fotoğrafı duruma göre aç/kapat.
    // Oyun bittiyse tüm ipuçları görünür kalır ama ilerleme göstergesi
    // kaçıncı ipucunda bilindiğini korur.
    function renderClueVisibility() {
        var revealAll = state.status !== 'playing';
        var openCount = revealAll ? 5 : state.openClues;

        clueBoxes.forEach(function (entry) {
            var open = entry.index < openCount;
            entry.box.classList.toggle('is-locked', !open);
            entry.box.classList.toggle('is-open', open);
            entry.body.hidden = !open;
            entry.locked.hidden = open;
        });

        setPhotoRevealed(openCount >= 5);
    }

    /* ----------------------------------------------------------------------
       Üst bilgi, ilerleme ve geri bildirim
       ---------------------------------------------------------------------- */

    function updateProgressUI() {
        var dots = els.dots.children;
        for (var i = 0; i < dots.length; i++) {
            dots[i].classList.toggle('is-on', i < state.openClues);
            dots[i].classList.toggle('is-current', state.status === 'playing' && i === state.openClues - 1);
        }

        var shownClues = state.openClues + ' / ' + CLUES.length;
        els.progressCount.textContent = shownClues;
        els.statClues.textContent = shownClues;

        var shownPoints;
        if (state.status === 'solved') shownPoints = state.score;
        else if (state.status === 'gaveup') shownPoints = 0;
        else shownPoints = pointsForClueCount(state.openClues);

        els.statPoints.textContent = String(shownPoints);
        els.pointsStat.classList.toggle('is-hot', state.status === 'solved' || (state.status === 'playing' && shownPoints >= 4));

        if (state.status !== 'playing' || state.openClues >= CLUES.length) {
            els.nextClueBtn.hidden = true;
            return;
        }

        var nextDef = CLUES[state.openClues];
        var nextPoints = pointsForClueCount(state.openClues + 1);
        els.nextClueBtn.hidden = false;
        els.nextClueBtn.disabled = false;
        els.nextClueLabel.textContent = nextDef.key === 'photo'
            ? 'Fotoğrafı göster'
            : 'Sonraki ipucu: ' + nextDef.label;
        els.nextClueCost.textContent = nextPoints + ' puan';
    }

    function setFeedback(type, icon, main, sub) {
        els.feedback.dataset.state = type;
        els.feedbackIcon.textContent = icon;
        els.feedbackMain.textContent = main;
        els.feedbackSub.textContent = sub || '';
        els.feedbackSub.hidden = !sub;
    }

    function setPlayingFeedback() {
        if (state.openClues >= CLUES.length) {
            setFeedback('neutral', 'i', 'Tüm ipuçları açık', 'Fotoğraf dahil 5 ipucu da önünde. Tahminini yaz.');
        } else if (state.openClues === 1) {
            setFeedback('neutral', 'i', 'Günün futbolcusu kim?', 'İlk ipucu: Ayak. Tahmin et ya da sıradaki ipucunu aç.');
        } else {
            setFeedback(
                'neutral',
                'i',
                'Kaldığın yerden devam et',
                state.openClues + ' ipucu açık · Kalan puan: ' + pointsForClueCount(state.openClues) + '.'
            );
        }
    }

    function renderWrongList() {
        if (!els.wrongList) return;
        if (!state.wrongIds.length) {
            els.wrongList.textContent = '';
            return;
        }

        var names = state.wrongIds.map(function (id) {
            return playerById[id] ? playerById[id].name : '';
        }).filter(Boolean);

        if (!names.length) {
            els.wrongList.textContent = '';
            return;
        }

        var shown = names;
        var prefix = '';
        if (names.length > 4) {
            shown = names.slice(-4);
            prefix = '+' + (names.length - 4) + ' · ';
        }
        els.wrongList.textContent = 'Yanlış denemeler: ' + prefix + shown.join(', ');
    }

    /* ----------------------------------------------------------------------
       Otomatik tamamlama (tüm oyuncular arasında arama)
       ---------------------------------------------------------------------- */

    function normalizeText(value) {
        var s = String(value || '').toLocaleLowerCase('tr');
        s = s.replace(/ı/g, 'i');
        s = s.replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ç/g, 'c').replace(/ö/g, 'o').replace(/ü/g, 'u');
        try {
            s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        } catch (e) { /* yok say */ }
        s = s.replace(/ø/g, 'o').replace(/đ/g, 'd').replace(/ð/g, 'd').replace(/ł/g, 'l')
            .replace(/æ/g, 'ae').replace(/œ/g, 'oe').replace(/ß/g, 'ss');
        return s.replace(/[^a-z0-9]+/g, ' ').replace(/^\s+|\s+$/g, '');
    }

    var searchIndex = sortedPlayers.map(function (player) {
        var normalized = normalizeText(player.name);
        return {
            player: player,
            name: normalized,
            words: normalized ? normalized.split(' ') : []
        };
    });

    function searchPlayers(query) {
        var q = normalizeText(query);
        if (q.length < 2) return [];
        var tokens = q.split(' ');
        var results = [];

        for (var i = 0; i < searchIndex.length; i++) {
            var entry = searchIndex[i];
            var allFound = true;
            for (var t = 0; t < tokens.length; t++) {
                if (entry.name.indexOf(tokens[t]) === -1) {
                    allFound = false;
                    break;
                }
            }
            if (!allFound) continue;

            var rank = 3;
            if (entry.name.indexOf(q) === 0) {
                rank = 0;
            } else {
                var wordStart = false;
                for (var w = 0; w < entry.words.length; w++) {
                    if (entry.words[w].indexOf(tokens[0]) === 0) {
                        wordStart = true;
                        break;
                    }
                }
                if (wordStart) rank = 1;
                else if ((' ' + entry.name).indexOf(' ' + q) !== -1) rank = 2;
            }

            results.push({ player: entry.player, rank: rank });
        }

        results.sort(function (a, b) {
            if (a.rank !== b.rank) return a.rank - b.rank;
            return a.player.name.localeCompare(b.player.name, 'tr');
        });

        return results.slice(0, 8).map(function (item) {
            return item.player;
        });
    }

    var selectedId = null;
    var suggestions = [];
    var activeSuggestionIndex = -1;
    var suggestionBlurTimer = null;
    var suppressFocusOpen = false;

    function hideSuggestions() {
        els.guessSuggestions.hidden = true;
        els.guessSuggestions.innerHTML = '';
        els.guessInput.setAttribute('aria-expanded', 'false');
        els.guessInput.removeAttribute('aria-activedescendant');
        suggestions = [];
        activeSuggestionIndex = -1;
    }

    function setActiveSuggestion(index) {
        var options = els.guessSuggestions.querySelectorAll('.suggestion');
        activeSuggestionIndex = index;

        for (var i = 0; i < options.length; i++) {
            var active = i === index;
            options[i].classList.toggle('is-active', active);
            options[i].setAttribute('aria-selected', active ? 'true' : 'false');
            if (active) {
                els.guessInput.setAttribute('aria-activedescendant', options[i].id);
                if (options[i].scrollIntoView) {
                    try {
                        options[i].scrollIntoView({ block: 'nearest' });
                    } catch (e) { /* yok say */ }
                }
            }
        }

        if (index < 0) {
            els.guessInput.removeAttribute('aria-activedescendant');
        }
    }

    function openSuggestions() {
        if (state.status !== 'playing') {
            hideSuggestions();
            return;
        }

        var query = els.guessInput.value;
        suggestions = searchPlayers(query);
        activeSuggestionIndex = -1;
        els.guessSuggestions.innerHTML = '';

        if (suggestions.length === 0) {
            if (normalizeText(query).length >= 2) {
                els.guessSuggestions.appendChild(
                    makeEl('div', 'suggestion-empty', 'Sonuç bulunamadı. Farklı bir yazım dene.')
                );
                els.guessSuggestions.hidden = false;
                els.guessInput.setAttribute('aria-expanded', 'true');
            } else {
                hideSuggestions();
            }
            return;
        }

        suggestions.forEach(function (player, index) {
            var tried = state.wrongIds.indexOf(String(player.id)) !== -1;
            var option = document.createElement('button');
            option.type = 'button';
            option.className = 'suggestion' + (tried ? ' is-tried' : '');
            option.id = 'guessOption' + index;
            option.setAttribute('role', 'option');
            option.setAttribute('aria-selected', 'false');
            option.disabled = tried;

            option.appendChild(makeEl('span', 'suggestion-name', player.name));
            option.appendChild(makeEl(
                'span',
                'suggestion-meta',
                [
                    countryLabel(player.country),
                    POS_TR[player.pos] || player.pos,
                    clubDisplayName(player.club)
                ].filter(Boolean).join(' · ')
            ));
            if (tried) {
                option.appendChild(makeEl('span', 'suggestion-tried', 'denendi'));
            }

            // Tıklamada input odağı kaybolmasın (masaüstü); dokunmatikte click yine çalışır.
            option.addEventListener('mousedown', function (event) {
                event.preventDefault();
            });
            option.addEventListener('click', function (event) {
                event.preventDefault();
                selectSuggestion(player);
            });

            els.guessSuggestions.appendChild(option);
        });

        els.guessSuggestions.hidden = false;
        els.guessInput.setAttribute('aria-expanded', 'true');
    }

    function selectSuggestion(player) {
        disarmGiveUp();
        selectedId = String(player.id);
        els.guessInput.value = player.name;
        hideSuggestions();
        // Dokunmatikte input odaktan çıkmış olabilir; yeniden odaklarken
        // öneri listesi kendiliğinden tekrar açılmasın.
        if (document.activeElement !== els.guessInput) {
            suppressFocusOpen = true;
            window.setTimeout(function () {
                suppressFocusOpen = false;
            }, 500);
        }
        focusElement(els.guessInput);
    }

    function moveSuggestion(delta) {
        if (els.guessSuggestions.hidden) {
            openSuggestions();
        }
        if (!suggestions.length) return;

        var enabled = [];
        for (var i = 0; i < suggestions.length; i++) {
            if (state.wrongIds.indexOf(String(suggestions[i].id)) === -1) enabled.push(i);
        }
        if (!enabled.length) return;

        var pos = enabled.indexOf(activeSuggestionIndex);
        var nextPos;
        if (pos === -1) {
            nextPos = delta > 0 ? 0 : enabled.length - 1;
        } else {
            nextPos = (pos + delta + enabled.length) % enabled.length;
        }
        setActiveSuggestion(enabled[nextPos]);
    }

    function handleGuessInput() {
        disarmGiveUp();
        selectedId = null;
        openSuggestions();
    }

    function handleGuessFocus() {
        if (suppressFocusOpen) {
            suppressFocusOpen = false;
            return;
        }
        if (els.guessInput.value.trim().length >= 2 && state.status === 'playing') {
            openSuggestions();
        }
    }

    function handleGuessBlur() {
        window.clearTimeout(suggestionBlurTimer);
        suggestionBlurTimer = window.setTimeout(function () {
            hideSuggestions();
        }, 250);
    }

    function handleGuessKeydown(event) {
        if (event.key === 'ArrowDown') {
            event.preventDefault();
            moveSuggestion(1);
        } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            moveSuggestion(-1);
        } else if (event.key === 'Enter') {
            if (!els.guessSuggestions.hidden && activeSuggestionIndex >= 0 && suggestions[activeSuggestionIndex]) {
                event.preventDefault();
                selectSuggestion(suggestions[activeSuggestionIndex]);
            }
        } else if (event.key === 'Escape' || event.key === 'Esc') {
            hideSuggestions();
        }
    }

    function clearGuess() {
        els.guessInput.value = '';
        selectedId = null;
        hideSuggestions();
    }

    function findExactPlayer(text) {
        var norm = normalizeText(text);
        if (!norm) return { status: 'empty' };
        var matches = searchIndex.filter(function (entry) {
            return entry.name === norm;
        });
        if (matches.length === 1) return { status: 'found', player: matches[0].player };
        if (matches.length > 1) return { status: 'multiple' };
        return { status: 'none' };
    }

    /* ----------------------------------------------------------------------
       Tahmin ve oyun akışı
       ---------------------------------------------------------------------- */

    function handleSubmit(event) {
        if (event) event.preventDefault();
        if (state.status !== 'playing') return;

        disarmGiveUp();

        var player = null;
        if (selectedId) {
            player = playerById[selectedId] || null;
        } else {
            var exact = findExactPlayer(els.guessInput.value);
            if (exact.status === 'empty') {
                openSuggestions();
                setFeedback('error', '!', 'Önce bir futbolcu yaz', 'Arama kutusuna adını yazıp listeden seç ya da tam adını yaz.');
                if (keyboardMode) focusElement(els.guessInput);
                return;
            }
            if (exact.status === 'multiple') {
                openSuggestions();
                setFeedback('info', 'i', 'Birkaç eşleşme var', 'Listeden doğru futbolcuyu seçip tekrar dene.');
                return;
            }
            if (exact.status === 'found') player = exact.player;
        }

        if (!player) {
            openSuggestions();
            setFeedback('error', '!', 'Futbolcuyu seçemedim', 'Listeden bir isim seç ya da tam adını yaz.');
            if (keyboardMode) focusElement(els.guessInput);
            return;
        }

        submitGuess(player);
    }

    function submitGuess(player) {
        if (state.status !== 'playing') return;

        var guessedId = String(player.id);
        if (guessedId === state.answerId) {
            handleCorrect();
            return;
        }

        if (state.wrongIds.indexOf(guessedId) !== -1) {
            clearGuess();
            setFeedback('error', '!', 'Bu futbolcuyu zaten denedin', player.name + ' yanlış çıktı. Başka bir isim dene.');
            if (keyboardMode) focusElement(els.guessInput);
            return;
        }

        handleWrong(player);
    }

    function shakeCard() {
        els.dailyCard.classList.remove('shake');
        void els.dailyCard.offsetWidth;
        els.dailyCard.classList.add('shake');
        window.setTimeout(function () {
            els.dailyCard.classList.remove('shake');
        }, 460);
    }

    function handleWrong(guessed) {
        state.wrongIds.push(String(guessed.id));

        var before = state.openClues;
        if (state.openClues < CLUES.length) {
            state.openClues += 1;
        }
        saveState();

        renderClueVisibility();
        updateProgressUI();
        renderWrongList();
        shakeCard();
        clearGuess();

        if (state.openClues > before) {
            if (state.openClues >= CLUES.length) {
                setFeedback(
                    'error',
                    '!',
                    'Yanlış tahmin: ' + guessed.name,
                    'Fotoğraf ipucu açıldı. Kalan puan: 1.'
                );
            } else {
                var newClue = CLUES[state.openClues - 1];
                setFeedback(
                    'error',
                    '!',
                    'Yanlış tahmin: ' + guessed.name,
                    state.openClues + '. ipucu açıldı (' + newClue.label + '). Kalan puan: ' +
                        pointsForClueCount(state.openClues) + '.'
                );
            }
        } else {
            setFeedback('error', '!', 'Yanlış tahmin: ' + guessed.name, 'Tüm ipuçları açık. Tekrar dene.');
        }

        if (keyboardMode) focusElement(els.guessInput);
    }

    function handleNextClueClick() {
        if (state.status !== 'playing' || state.openClues >= CLUES.length) return;

        disarmGiveUp();
        state.openClues += 1;
        saveState();

        renderClueVisibility();
        updateProgressUI();

        if (state.openClues >= CLUES.length) {
            setFeedback('info', 'i', 'Fotoğraf ipucu açıldı', 'Son ipucu · 1 puan. Şimdi tahmin et.');
        } else {
            var def = CLUES[state.openClues - 1];
            setFeedback(
                'info',
                'i',
                state.openClues + '. ipucu: ' + def.label,
                'Kalan puan: ' + pointsForClueCount(state.openClues) + '. Tahmin et ya da devam et.'
            );
        }

        if (keyboardMode) {
            if (state.openClues >= CLUES.length) focusElement(els.guessInput);
            else focusElement(els.nextClueBtn);
        }
    }

    function handleCorrect() {
        if (state.status !== 'playing') return;
        disarmGiveUp();
        state.status = 'solved';
        state.score = pointsForClueCount(state.openClues);
        saveState();
        finishGame(true, false);
    }

    var giveUpArmed = false;
    var giveUpTimer = null;

    function disarmGiveUp(keepFeedback) {
        if (!giveUpArmed) return false;
        giveUpArmed = false;
        window.clearTimeout(giveUpTimer);
        giveUpTimer = null;
        if (els.giveUpBtn) {
            els.giveUpBtn.textContent = 'Cevabı göster';
            els.giveUpBtn.classList.remove('is-confirming');
        }
        // Onay beklemeden vazgeçilirse (yazmaya başlama, süre dolması vb.)
        // eski "emin misin?" mesajı ekranda kalmasın.
        if (!keepFeedback && state.status === 'playing') {
            setPlayingFeedback();
        }
        return true;
    }

    function handleGiveUpClick() {
        if (state.status !== 'playing') return;

        if (!giveUpArmed) {
            giveUpArmed = true;
            els.giveUpBtn.textContent = 'Emin misin? Tekrar tıkla';
            els.giveUpBtn.classList.add('is-confirming');
            setFeedback('info', 'i', 'Cevabı göstermek üzeresin', 'Cevabı gösterirsen bugün 0 puan alırsın. Onaylamak için tekrar tıkla.');
            window.clearTimeout(giveUpTimer);
            giveUpTimer = window.setTimeout(function () {
                disarmGiveUp();
            }, 3500);
            if (keyboardMode) focusElement(els.giveUpBtn);
            return;
        }

        disarmGiveUp();
        handleGiveUp();
    }

    function handleGiveUp() {
        if (state.status !== 'playing') return;
        state.status = 'gaveup';
        state.score = 0;
        saveState();
        finishGame(false, false);
    }

    function finishGame(solved, restored) {
        hideSuggestions();
        selectedId = null;
        disarmGiveUp();

        els.dailyCard.classList.remove('is-correct', 'is-revealed', 'shake');
        els.dailyCard.classList.add(solved ? 'is-correct' : 'is-revealed');

        els.answerName.textContent = currentPlayer.name;
        els.answerMeta.textContent = [
            countryLabel(currentPlayer.country),
            POS_TR[currentPlayer.pos] || currentPlayer.pos,
            clubDisplayName(currentPlayer.club)
        ].filter(Boolean).join(' · ');
        els.answerLink.href = playerWikiUrl(currentPlayer);
        els.answerCard.hidden = false;

        renderClueVisibility();
        els.dailyPhotoTag.textContent = 'Cevap';
        updateProgressUI();
        renderWrongList();

        els.dailyPlay.hidden = true;
        els.dailyResult.hidden = false;
        els.dailyResult.className = 'daily-result ' + (solved ? 'is-success' : 'is-fail');

        var shareText;
        if (solved) {
            els.resultScoreValue.textContent = '+' + state.score;
            els.resultKicker.textContent = 'Tebrikler';
            els.resultTitle.textContent = state.openClues + '. ipucunda bildin!';
            els.resultSub.textContent = 'Günün futbolcusu ' + currentPlayer.name + '.';

            var meta = state.openClues + '. ipucu · ' + state.score + ' puan';
            if (state.wrongIds.length > 0) {
                meta += ' · ' + state.wrongIds.length + ' yanlış tahmin';
            }
            els.resultMeta.textContent = meta;
        } else {
            els.resultScoreValue.textContent = '0';
            els.resultKicker.textContent = 'Cevap açıldı';
            els.resultTitle.textContent = 'Bugün bilemedin';
            els.resultSub.textContent = 'Günün futbolcusu ' + currentPlayer.name + '. Yarın yeni futbolcuda görüşürüz!';

            var failMeta = 'Cevap gösterildi · 0 puan';
            if (state.wrongIds.length > 0) {
                failMeta += ' · ' + state.wrongIds.length + ' yanlış tahmin';
            }
            els.resultMeta.textContent = failMeta;
        }

        shareText = buildShareText();
        els.shareText.textContent = shareText;
        els.whatsappShareBtn.href = 'https://wa.me/?text=' + encodeURIComponent(shareText);
        els.resultCountdown.textContent = els.dailyCountdown.textContent;

        // Sonuç paneli küçük ekranlarda katlanma altında kalmasın:
        // yeni biten oyunda sonucu görünür alana kaydır (yeniden yüklemede değil).
        if (!restored) {
            window.setTimeout(function () {
                try {
                    els.dailyResult.scrollIntoView({
                        behavior: reducedMotion ? 'auto' : 'smooth',
                        block: 'nearest'
                    });
                } catch (e) {
                    try { els.dailyResult.scrollIntoView(false); } catch (e2) { /* yok say */ }
                }
            }, 90);
        }

        if (solved && !restored) {
            burstConfetti();
        }

        if (!restored && keyboardMode) {
            focusElement(els.copyShareBtn);
        }
    }

    function buildShareText() {
        var prefix = 'FindME #' + info.issue + ': ';
        if (state.status === 'solved') {
            return prefix + state.openClues + '. ipucunda bildim';
        }
        if (state.status === 'gaveup') {
            return prefix + 'bilemedim';
        }
        return '';
    }

    /* ----------------------------------------------------------------------
       Sonucu kopyalama
       ---------------------------------------------------------------------- */

    var copyResetTimer = null;
    var copyFallbackTimer = null;

    function fallbackCopy(text) {
        var area = document.createElement('textarea');
        area.value = text;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.top = '-9999px';
        area.style.left = '-9999px';
        document.body.appendChild(area);
        area.select();
        var ok = false;
        try {
            ok = document.execCommand('copy');
        } catch (e) {
            ok = false;
        }
        document.body.removeChild(area);
        return ok;
    }

    function selectShareText() {
        try {
            var range = document.createRange();
            range.selectNodeContents(els.shareText);
            var selection = window.getSelection();
            selection.removeAllRanges();
            selection.addRange(range);
        } catch (e) { /* yok say */ }
    }

    function resetCopyButtonLater() {
        window.clearTimeout(copyResetTimer);
        copyResetTimer = window.setTimeout(function () {
            els.copyShareBtn.textContent = 'Kopyala';
            els.copyShareBtn.classList.remove('is-copied', 'is-failed');
        }, 2000);
    }

    function copySuccess() {
        els.copyShareBtn.textContent = 'Kopyalandı ✓';
        els.copyShareBtn.classList.remove('is-failed');
        els.copyShareBtn.classList.add('is-copied');
        resetCopyButtonLater();
    }

    function copyFail() {
        els.copyShareBtn.textContent = 'Kopyalanamadı';
        els.copyShareBtn.classList.remove('is-copied');
        els.copyShareBtn.classList.add('is-failed');
        selectShareText();
        resetCopyButtonLater();
    }

    function handleCopyShare() {
        var text = buildShareText();
        if (!text) return;

        var settled = false;

        function fallback() {
            if (settled) return;
            settled = true;
            window.clearTimeout(copyFallbackTimer);
            if (fallbackCopy(text)) copySuccess();
            else copyFail();
        }

        function finish(ok) {
            if (settled) return;
            settled = true;
            window.clearTimeout(copyFallbackTimer);
            if (ok) copySuccess();
            else fallbackCopy(text) ? copySuccess() : copyFail();
        }

        if (navigator.clipboard && navigator.clipboard.writeText) {
            var pending = null;
            try {
                pending = navigator.clipboard.writeText(text);
            } catch (e) {
                pending = null;
            }
            if (pending && typeof pending.then === 'function') {
                // Gömülü tarayıcılarda izin isteği hiç yanıtlanmayabilir;
                // butonun "Kopyalanamadı" durumunda kilitli kalmasını önle.
                copyFallbackTimer = window.setTimeout(fallback, 900);
                pending.then(
                    function () { finish(true); },
                    function () { fallback(); }
                );
                return;
            }
        }
        fallback();
    }

    /* ----------------------------------------------------------------------
       Geri sayım
       ---------------------------------------------------------------------- */

    var resetHandled = false;

    function formatRemaining(ms) {
        var total = Math.max(0, Math.floor(ms / 1000));
        var h = Math.floor(total / 3600);
        var m = Math.floor((total % 3600) / 60);
        var s = total % 60;
        return pad2(h) + ':' + pad2(m) + ':' + pad2(s);
    }

    function updateCountdown() {
        var remaining = Math.max(0, info.nextResetAt - Date.now());
        var text = formatRemaining(remaining);
        els.dailyCountdown.textContent = text;
        if (els.resultCountdown) els.resultCountdown.textContent = text;

        if (remaining <= 0 && !resetHandled) {
            resetHandled = true;
            window.setTimeout(function () {
                window.location.reload();
            }, 1200);
        }
    }

    /* ----------------------------------------------------------------------
       Konfeti (main.js ile aynı görsel dil)
       ---------------------------------------------------------------------- */

    var confettiFrame = null;

    function burstConfetti() {
        if (reducedMotion || !els.confetti) return;

        var canvas = els.confetti;
        var ctx = canvas.getContext('2d');
        if (!ctx) return;

        var dpr = Math.min(window.devicePixelRatio || 1, 2);
        var w = window.innerWidth;
        var h = window.innerHeight;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        var colors = ['#c6ff3d', '#5ee7ff', '#ffffff', '#ffd166', '#ff8fab', '#9dff7a'];
        var rect = els.dailyCard.getBoundingClientRect();
        var originX = rect.left + rect.width / 2;
        var originY = rect.top + Math.min(rect.height * 0.3, 170);

        var parts = [];
        for (var i = 0; i < 110; i++) {
            var angle = (-90 + (Math.random() - 0.5) * 130) * (Math.PI / 180);
            var speed = 6 + Math.random() * 9;
            parts.push({
                x: originX + (Math.random() - 0.5) * 40,
                y: originY,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                w: 6 + Math.random() * 6,
                h: 4 + Math.random() * 6,
                color: colors[Math.floor(Math.random() * colors.length)],
                rot: Math.random() * Math.PI,
                vr: (Math.random() - 0.5) * 0.32,
                life: 1,
                decay: 0.008 + Math.random() * 0.008
            });
        }

        if (confettiFrame) window.cancelAnimationFrame(confettiFrame);
        var last = performance.now();

        function tick(now) {
            var dt = Math.min((now - last) / 16.67, 3);
            last = now;
            ctx.clearRect(0, 0, w, h);

            var alive = false;
            for (var k = 0; k < parts.length; k++) {
                var p = parts[k];
                p.life -= p.decay * dt;
                if (p.life <= 0) continue;
                alive = true;

                p.vy += 0.22 * dt;
                p.vx *= 0.992;
                p.vy *= 0.992;
                p.x += p.vx * dt;
                p.y += p.vy * dt;
                p.rot += p.vr * dt;

                ctx.save();
                ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
                ctx.translate(p.x, p.y);
                ctx.rotate(p.rot);
                ctx.fillStyle = p.color;
                ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
                ctx.restore();
            }

            if (alive) {
                confettiFrame = window.requestAnimationFrame(tick);
            } else {
                ctx.clearRect(0, 0, w, h);
                confettiFrame = null;
            }
        }

        confettiFrame = window.requestAnimationFrame(tick);
    }

    /* ----------------------------------------------------------------------
       Başlangıç ve olaylar
       ---------------------------------------------------------------------- */

    function renderStaticHeader() {
        els.statIssue.textContent = '#' + info.issue;
        els.dailyDate.textContent = info.dateLabel + ' · ' + info.weekdayLabel;
    }

    function applyInitialState() {
        els.dailyCard.classList.remove('is-correct', 'is-revealed', 'shake');
        els.answerCard.hidden = true;
        els.dailyPhotoTag.textContent = 'Fotoğraf gizli';

        if (state.status !== 'playing') {
            finishGame(state.status === 'solved', true);
            return;
        }

        els.dailyPlay.hidden = false;
        els.dailyResult.hidden = true;
        els.guessInput.disabled = false;
        els.guessSubmit.disabled = false;
        els.giveUpBtn.disabled = false;
        els.nextClueBtn.disabled = false;

        renderClueVisibility();
        updateProgressUI();
        renderWrongList();
        setPlayingFeedback();
    }

    function attachEvents() {
        // Klavye/fare modu ayrımı (odak yönetimi için)
        document.addEventListener('keydown', function (event) {
            if (event.key === 'Tab' || event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar' ||
                event.key === 'Escape' || event.key === 'Esc' || event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                keyboardMode = true;
            }
        }, true);
        document.addEventListener('pointerdown', function () {
            keyboardMode = false;
        }, true);

        els.guessForm.addEventListener('submit', handleSubmit);
        els.guessInput.addEventListener('input', handleGuessInput);
        els.guessInput.addEventListener('keydown', handleGuessKeydown);
        els.guessInput.addEventListener('focus', handleGuessFocus);
        els.guessInput.addEventListener('blur', handleGuessBlur);

        els.nextClueBtn.addEventListener('click', handleNextClueClick);
        els.giveUpBtn.addEventListener('click', handleGiveUpClick);
        els.copyShareBtn.addEventListener('click', handleCopyShare);

        document.addEventListener('pointerdown', function (event) {
            if (!els.guessForm.contains(event.target)) {
                hideSuggestions();
            }
        });

        document.addEventListener('visibilitychange', function () {
            if (document.hidden) {
                if (confettiFrame) {
                    window.cancelAnimationFrame(confettiFrame);
                    confettiFrame = null;
                    var ctx = els.confetti ? els.confetti.getContext('2d') : null;
                    if (ctx) ctx.clearRect(0, 0, els.confetti.width, els.confetti.height);
                }
            } else if (Date.now() >= info.nextResetAt) {
                window.location.reload();
            }
        });
    }

    buildDots();
    buildClueBoxes();
    fillClueBodies();
    renderStaticHeader();
    attachEvents();
    updateCountdown();
    window.setInterval(updateCountdown, 1000);
    applyInitialState();
})();
