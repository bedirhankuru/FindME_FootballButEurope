/* ==========================================================================
   FindME Football - UCL Futbolcu Bulmacası
   Oyun mantığı: veri yükleme, soru akışı, tahmin kontrolü, skor, konfeti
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
       Zorluk seviyeleri
       - Kolay:  sadece en çok bilinen 12 takım
       - Orta:   en çok bilinen 6 takım + 14 orta seviye takım
       - Zor:    en çok bilinen 2 takım + 14 orta + 10 az bilinen takım
       ---------------------------------------------------------------------- */

    var TOP_CLUBS = [
        'real-madrid', 'barcelona', 'manchester-city', 'liverpool', 'arsenal',
        'bayern-munchen', 'paris-saint-germain', 'manchester-united', 'inter',
        'atletico-madrid', 'borussia-dortmund', 'galatasaray'
    ];

    var MID_CLUBS = [
        'aston-villa', 'roma', 'napoli', 'fc-porto', 'sporting-cp', 'rb-leipzig',
        'fenerbahce', 'psv', 'feyenoord', 'lille', 'real-betis', 'villarreal',
        'vfb-stuttgart', 'como-1907'
    ];

    var OTHER_CLUBS = [
        'club-brugge', 'rc-lens', 'shakhtar', 'slavia-praha', 'aek-athens',
        'bodo-glimt', 'lask', 'viking', 's-bratislava', 'sabah'
    ];

    // Veteren oyuncular: kariyer sonundaki yıldızlar, piyasa değeri düşük
    var VETERAN_PLAYERS = [
        'villarreal', 'real-betis', 's-bratislava', 'sabah',
        'rc-lens', 'shakhtar', 'slavia-praha', 'aek-athens'
    ];

    var DIFFICULTIES = {
        easy: {
            label: 'Kolay',
            short: 'Değerine göre en bilinenler (40M € üzeri)',
            desc: 'Piyasa değeri 40 milyon € üzeri ve en bilinen klublar.',
            clubs: function () {
                // 40M € üzeri oyuncuları TOP_CLUBLARından filtrele
                var highValueClubs = [];
                DATA.players.forEach(function (player) {
                    if (player.valueM && player.valueM > 40 && !highValueClubs.includes(player.club)) {
                        highValueClubs.push(player.club);
                    }
                });
                // En çok görülen 12 takımı ekle
                var result = TOP_CLUBS.slice(0, 12);
                highValueClubs.forEach(function (club) {
                    if (result.length < 12 && result.indexOf(club) === -1) {
                        result.push(club);
                    }
                });
                return result;
            }()
        },
        medium: {
            label: 'Orta',
            short: 'En çok bilinen 6 takım + 14 orta seviye (GK Hariç)',
            desc: 'En çok bilinen takımlar azaltıldı: 6\'sı + 14 orta seviye takım. Kaleci dahil.',
            clubs: function () {
                // 6 top + 14 medium klubları topla, sadece oynamayan GK'lar hariç
                var clubs = TOP_CLUBS.slice(0, 6).concat(MID_CLUBS);
                // valueM > 15M filtresi ve GK hariç
                var filteredClubs = [];
                DATA.players.forEach(function (player) {
                    if (player.pos !== 'GK' && player.valueM && player.valueM > 15 && !filteredClubs.includes(player.club)) {
                        filteredClubs.push(player.club);
                    }
                });
                // Klub listesini genişlet: mevcut club'lar + value > 15M yeni club'lar
                var result = clubs.slice(0);
                filteredClubs.forEach(function (club) {
                    if (result.length < 20 && result.indexOf(club) === -1) {
                        result.push(club);
                    }
                });
                return result;
            }()
        },
        hard: {
            label: 'Zor',
            short: 'En çok bilinen 2 takım + 14 orta + 10 az bilinen (GK Hariç)',
            desc: 'En çok bilinen takımlar iyice azaltıldı: 2\'si + 14 orta + 10 az bilinen. Kaleci dahil.',
            clubs: function () {
                // 2 top + 14 medium + 10 other klubları topla, GK hariç
                var clubs = TOP_CLUBS.slice(0, 2).concat(MID_CLUBS, OTHER_CLUBS);
                // valueM > 8M filtresi ve GK hariç
                var filteredClubs = [];
                DATA.players.forEach(function (player) {
                    if (player.pos !== 'GK' && player.valueM && player.valueM > 8 && !filteredClubs.includes(player.club)) {
                        filteredClubs.push(player.club);
                    }
                });
                // Klub listesini genişlet: mevcut club'lar + value > 8M yeni club'lar
                var result = clubs.slice(0);
                filteredClubs.forEach(function (club) {
                    if (result.length < 28 && result.indexOf(club) === -1) {
                        result.push(club);
                    }
                });
                return result;
            }()
        }
    };

    var DIFFICULTY_ORDER = ['easy', 'medium', 'hard'];
    var levelPools = {};

    DIFFICULTY_ORDER.forEach(function (level) {
        var clubs = DIFFICULTIES[level].clubs;
        // Kolay mod için clubs fonksiyonu olabilir
        var clubList = typeof clubs === 'function' ? clubs() : clubs;
        var slugSet = {};
        clubList.forEach(function (slug) { slugSet[slug] = true; });
        levelPools[level] = {
            slugs: clubList,
            players: DATA.players.filter(function (player) {
                return slugSet[player.club] === true;
            })
        };
    });

    function clubDisplayName(slug) {
        return DATA.clubs && DATA.clubs[slug] ? DATA.clubs[slug].name : slug;
    }

    /* ----------------------------------------------------------------------
       Sözlükler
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

    function $(id) {
        return document.getElementById(id);
    }

    var els = {
        card: $('puzzleCard'),
        photo: $('playerPhoto'),
        photoTag: $('photoTag'),
        answerCard: $('answerCard'),
        answerName: $('answerName'),
        answerMeta: $('answerMeta'),
        answerLink: $('answerLink'),
        clueFlag: $('clueCountry'),
        cluePosCode: $('cluePosCode'),
        cluePosName: $('cluePosName'),
        cluePosAlt: $('cluePosAlt'),
        clueClub: $('clueClub'),
        clueFootCode: $('clueFootCode'),
        clueFootName: $('clueFootName'),
        optionsPanel: $('optionsPanel'),
        primaryBtn: $('primaryBtn'),
        feedback: $('feedback'),
        feedbackIcon: $('feedbackIcon'),
        feedbackMain: $('feedbackMain'),
        feedbackSub: $('feedbackSub'),
        revealBtn: $('revealBtn'),
        statProgress: $('statProgress'),
        statScore: $('statScore'),
        statStreak: $('statStreak'),
        streakStat: $('streakStat'),
        endScreen: $('endScreen'),
        endSummary: $('endSummary'),
        endScore: $('endScore'),
        endAccuracy: $('endAccuracy'),
        endBest: $('endBest'),
        restartBtn: $('restartBtn'),
        confetti: $('confetti'),
        dataStamp: $('dataStamp'),
        difficultyBar: $('difficultyBar'),
        difficultyLabel: $('difficultyLabel'),
        difficultyNoteTitle: $('difficultyNoteTitle'),
        difficultyNoteText: $('difficultyNoteText'),
        difficultyTip: $('difficultyTip'),
        difficultyTipTitle: $('difficultyTipTitle'),
        difficultyTipText: $('difficultyTipText'),
        achievementsBtn: $('achievementsBtn'),
        achievementsCount: $('achievementsCount'),
        achievementsModal: $('achievementsModal'),
        achievementsCloseBtn: $('achievementsCloseBtn'),
        achievementsSummary: $('achievementsSummary'),
        achievementsOverallBar: $('achievementsOverallBar'),
        achievementsComplete: $('achievementsComplete'),
        achievementsList: $('achievementsList'),
        achievementUnlock: $('achievementUnlock'),
        unlockCard: $('unlockCard'),
        unlockKicker: $('unlockKicker'),
        unlockTitle: $('unlockTitle'),
        unlockDesc: $('unlockDesc'),
        unlockCount: $('unlockCount'),
        unlockCloseBtn: $('unlockCloseBtn')
    };

    var diffButtons = Array.prototype.slice.call(document.querySelectorAll('.diff-btn'));

    var reducedMotion = false;
    try {
        reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (e) { reducedMotion = false; }

    // Son etkileşim klavyeyle mi yapıldı? (Fare/dokunmatikte gereksiz odak halkasını önler)
    var keyboardMode = false;

    /* ----------------------------------------------------------------------
       Durum
       ---------------------------------------------------------------------- */

    var DIFFICULTY_STORAGE_KEY = 'findme_football_difficulty';
    var BEST_PREFIX = 'findme_football_best_streak_';
    var LEGACY_BEST_KEY = 'findme_football_best_streak';
    var ACHIEVEMENTS_STORAGE_KEY = 'findme_football_achievements';
    var ALL_ACHIEVEMENTS_TEXT = 'Tebrikler! Tüm başarıları tamamladın. Yeni başarılar için bekle.';

    // Başarılar: seviyede üst üste doğru cevap serisi hedefine ulaşınca açılır
    var ACHIEVEMENTS = {
        easy: {
            level: 'easy',
            title: 'Kolay Ustası',
            desc: 'Kolay modda üst üste 30 doğru cevap ver.',
            target: 30
        },
        medium: {
            level: 'medium',
            title: 'Orta Ustası',
            desc: 'Orta modda üst üste 10 doğru cevap ver.',
            target: 10
        },
        hard: {
            level: 'hard',
            title: 'Zor Ustası',
            desc: 'Zor modda üst üste 5 doğru cevap ver.',
            target: 5
        }
    };

    var TROPHY_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 4h8v5a4 4 0 0 1-8 0V4z"/><path d="M8 5H5.5a2.5 2.5 0 0 0 2.5 4.5M16 5h2.5A2.5 2.5 0 0 1 16 9.5M12 13v4M8.5 20h7M10 17h4v3"/></svg>';

    var state = {
        difficulty: 'easy',
        queue: [],
        index: 0,
        status: 'idle', // idle | guessing | correct | revealed | finished
        score: 0,
        streak: 0,
        best: 0,
        options: [],
        current: null
    };

    var optionEls = [];
    var swapTimer = null;
    var confettiFrame = null;
    var bestByLevel = {};
    var unlockedAchievements = {};
    var achievementsReturnFocus = null;

    function loadDifficulty() {
        try {
            var saved = window.localStorage.getItem(DIFFICULTY_STORAGE_KEY);
            if (saved && DIFFICULTIES[saved]) return saved;
        } catch (e) { /* yok say */ }
        return 'easy';
    }

    function saveDifficulty(level) {
        try {
            window.localStorage.setItem(DIFFICULTY_STORAGE_KEY, level);
        } catch (e) { /* yok say */ }
    }

    function loadBest(level) {
        try {
            var raw = window.localStorage.getItem(BEST_PREFIX + level);
            // Eski tek kayitli en iyi seri, kolay seviyenin baslangic degeri olur
            if ((raw === null || raw === '') && level === 'easy') {
                raw = window.localStorage.getItem(LEGACY_BEST_KEY);
            }
            var n = parseInt(raw || '0', 10);
            return isFinite(n) && n > 0 ? n : 0;
        } catch (e) {
            return 0;
        }
    }

    function saveBest(level, value) {
        bestByLevel[level] = value;
        try {
            window.localStorage.setItem(BEST_PREFIX + level, String(value));
        } catch (e) { /* yok say */ }
    }

    function getBest(level) {
        return bestByLevel[level] || 0;
    }

    function loadUnlockedAchievements() {
        var unlocked = {};
        try {
            var raw = window.localStorage.getItem(ACHIEVEMENTS_STORAGE_KEY);
            if (raw) {
                var parsed = JSON.parse(raw);
                var list = Array.isArray(parsed)
                    ? parsed
                    : (parsed && typeof parsed === 'object' ? Object.keys(parsed).filter(function (key) { return parsed[key]; }) : []);
                list.forEach(function (level) {
                    if (ACHIEVEMENTS[level]) unlocked[level] = true;
                });
            }
        } catch (e) { /* yok say */ }
        return unlocked;
    }

    function saveUnlockedAchievements() {
        try {
            var list = DIFFICULTY_ORDER.filter(function (level) {
                return unlockedAchievements[level] === true;
            });
            window.localStorage.setItem(ACHIEVEMENTS_STORAGE_KEY, JSON.stringify(list));
        } catch (e) { /* yok say */ }
    }

    // Eski oyuncularda hedefe ulaşmış en iyi seri varsa başarıyı sessizce tamamla
    function syncUnlockedFromBest() {
        var changed = false;
        DIFFICULTY_ORDER.forEach(function (level) {
            if (!unlockedAchievements[level] && getBest(level) >= ACHIEVEMENTS[level].target) {
                unlockedAchievements[level] = true;
                changed = true;
            }
        });
        return changed;
    }

    DIFFICULTY_ORDER.forEach(function (level) {
        bestByLevel[level] = loadBest(level);
    });

    state.difficulty = loadDifficulty();
    state.best = getBest(state.difficulty);
    unlockedAchievements = loadUnlockedAchievements();
    if (syncUnlockedFromBest()) saveUnlockedAchievements();

    /* ----------------------------------------------------------------------
       Yardımcılar
       ---------------------------------------------------------------------- */

    function shuffle(list) {
        var arr = list.slice();
        for (var i = arr.length - 1; i > 0; i--) {
            var j = Math.floor(Math.random() * (i + 1));
            var tmp = arr[i];
            arr[i] = arr[j];
            arr[j] = tmp;
        }
        return arr;
    }

    function optionNameKey(name) {
        return String(name || '').toLocaleLowerCase('tr').trim();
    }

    // Dogru oyuncunun yanina 3 celdirici secer: ayni takim + ayni mevki ve
    // ayni mevki oncelikli olur; boylece secenekler akla yatkin gorunur.
    function pickOptions(player, pool) {
        var chosen = [player];
        var usedIds = {};
        var usedNames = {};
        usedIds[player.id] = true;
        usedNames[optionNameKey(player.name)] = true;

        var others = pool.filter(function (p) {
            return p.id !== player.id;
        });

        function take(list, maxCount) {
            var shuffled = shuffle(list);
            for (var i = 0; i < shuffled.length && maxCount > 0 && chosen.length < 4; i++) {
                var p = shuffled[i];
                var nk = optionNameKey(p.name);
                if (usedIds[p.id] || usedNames[nk]) continue;
                usedIds[p.id] = true;
                usedNames[nk] = true;
                chosen.push(p);
                maxCount -= 1;
            }
        }

        take(others.filter(function (p) { return p.club === player.club && p.pos === player.pos; }), 1);
        take(others.filter(function (p) { return p.pos === player.pos; }), 2);
        take(others.filter(function (p) { return p.club === player.club; }), 1);
        take(others.filter(function (p) { return p.country === player.country; }), 1);
        take(others, 3);

        // Cok kucuk bir havuzda secenek eksik kalmasin diye son care
        if (chosen.length < 4) {
            take(DATA.players, 4 - chosen.length);
        }

        return shuffle(chosen);
    }

    function renderOptions(player) {
        els.optionsPanel.innerHTML = '';
        optionEls = [];
        state.options = pickOptions(player, levelPools[state.difficulty].players);

        var letters = ['A', 'B', 'C', 'D'];
        state.options.forEach(function (option, index) {
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'option-btn';
            btn.setAttribute('data-index', String(index));

            var key = document.createElement('span');
            key.className = 'option-key';
            key.setAttribute('aria-hidden', 'true');
            key.textContent = letters[index];

            var name = document.createElement('span');
            name.className = 'option-name';
            name.textContent = option.name;

            btn.appendChild(key);
            btn.appendChild(name);
            btn.addEventListener('click', function () {
                handleOptionSelect(index);
            });

            els.optionsPanel.appendChild(btn);
            optionEls.push(btn);
        });
    }

    function setFeedback(type, icon, main, sub) {
        els.feedback.dataset.state = type;
        els.feedbackIcon.textContent = icon;
        els.feedbackMain.textContent = main;
        els.feedbackSub.textContent = sub || '';
        els.feedbackSub.hidden = !sub;
    }

    function showNextButton() {
        els.primaryBtn.hidden = false;
        els.primaryBtn.disabled = false;
        els.primaryBtn.classList.add('is-next');
        els.primaryBtn.setAttribute('aria-label', 'Sonraki soru');
        els.primaryBtn.title = 'Sonraki soru';
    }

    function hideNextButton() {
        els.primaryBtn.hidden = true;
        els.primaryBtn.disabled = true;
        els.primaryBtn.classList.remove('is-next');
    }

    function updateStats() {
        var total = state.queue.length;
        var shownIndex = total ? Math.min(state.index + 1, total) : 0;
        els.statProgress.textContent = shownIndex + ' / ' + total;
        els.statScore.textContent = String(state.score);
        els.statStreak.textContent = String(state.streak);
        els.streakStat.classList.toggle('is-hot', state.streak >= 2);
        updateAchievementsUI();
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
       Başarılar
       ---------------------------------------------------------------------- */

    function getUnlockedCount() {
        var count = 0;
        DIFFICULTY_ORDER.forEach(function (level) {
            if (unlockedAchievements[level]) count += 1;
        });
        return count;
    }

    function renderAchievementsList() {
        if (!els.achievementsList) return;
        els.achievementsList.innerHTML = '';

        DIFFICULTY_ORDER.forEach(function (level) {
            var achievement = ACHIEVEMENTS[level];
            var unlocked = unlockedAchievements[level] === true;
            var best = getBest(level);
            var shown = Math.min(best, achievement.target);
            var pct = Math.max(0, Math.min(100, Math.round((shown / achievement.target) * 100)));

            var row = document.createElement('div');
            row.className = 'ach-row' + (unlocked ? ' is-unlocked' : '');
            row.setAttribute('data-level', level);

            var icon = document.createElement('div');
            icon.className = 'ach-row-icon';
            icon.setAttribute('aria-hidden', 'true');
            icon.innerHTML = TROPHY_SVG;

            if (unlocked) {
                var check = document.createElement('span');
                check.className = 'ach-row-check';
                check.textContent = '✓';
                icon.appendChild(check);
            }

            var body = document.createElement('div');
            body.className = 'ach-row-body';

            var top = document.createElement('div');
            top.className = 'ach-row-top';

            var title = document.createElement('strong');
            title.className = 'ach-row-title';
            title.textContent = achievement.title;

            var status = document.createElement('span');
            status.className = 'ach-row-status';
            status.textContent = unlocked ? 'Tamamlandı' : 'Devam ediyor';

            top.appendChild(title);
            top.appendChild(status);

            var desc = document.createElement('p');
            desc.className = 'ach-row-desc';
            desc.textContent = achievement.desc;

            var meter = document.createElement('div');
            meter.className = 'ach-row-meter';

            var track = document.createElement('div');
            track.className = 'ach-meter-track';
            track.setAttribute('role', 'progressbar');
            track.setAttribute('aria-label', achievement.title + ' ilerlemesi');
            track.setAttribute('aria-valuemin', '0');
            track.setAttribute('aria-valuemax', String(achievement.target));
            track.setAttribute('aria-valuenow', String(shown));

            var fill = document.createElement('span');
            fill.className = 'ach-meter-fill';
            fill.style.width = pct + '%';
            track.appendChild(fill);

            var progress = document.createElement('span');
            progress.className = 'ach-row-progress';
            progress.textContent = shown + ' / ' + achievement.target + ' seri';

            meter.appendChild(track);
            meter.appendChild(progress);

            body.appendChild(top);
            body.appendChild(desc);
            body.appendChild(meter);

            row.appendChild(icon);
            row.appendChild(body);
            els.achievementsList.appendChild(row);
        });
    }

    function updateAchievementsUI() {
        if (!els.achievementsBtn) return;

        var total = DIFFICULTY_ORDER.length;
        var done = getUnlockedCount();

        els.achievementsCount.textContent = done + ' / ' + total;
        els.achievementsBtn.classList.toggle('is-complete', done === total);
        els.achievementsBtn.setAttribute('aria-label', 'Başarılar: ' + done + ' / ' + total + ' tamamlandı');

        if (els.achievementsSummary) {
            els.achievementsSummary.textContent = done + ' / ' + total + ' tamamlandı';
        }
        if (els.achievementsOverallBar) {
            els.achievementsOverallBar.style.width = (total ? Math.round((done / total) * 100) : 0) + '%';
        }
        if (els.achievementsComplete) {
            els.achievementsComplete.textContent = ALL_ACHIEVEMENTS_TEXT;
            els.achievementsComplete.hidden = done < total;
        }

        renderAchievementsList();
    }

    function syncModalBodyState() {
        var anyOpen = (els.achievementsModal && !els.achievementsModal.hidden) ||
            (els.achievementUnlock && !els.achievementUnlock.hidden);
        document.body.classList.toggle('modal-open', !!anyOpen);
    }

    function openAchievements() {
        if (!els.achievementsModal || !els.achievementsModal.hidden) return;
        if (els.achievementUnlock && !els.achievementUnlock.hidden) return;

        hideDifficultyTip();
        achievementsReturnFocus = document.activeElement;
        updateAchievementsUI();
        els.achievementsModal.scrollTop = 0;
        els.achievementsModal.hidden = false;
        syncModalBodyState();
        focusElement(els.achievementsCloseBtn);
    }

    function closeAchievements() {
        if (!els.achievementsModal || els.achievementsModal.hidden) return;

        els.achievementsModal.hidden = true;
        syncModalBodyState();

        var target = achievementsReturnFocus && document.contains(achievementsReturnFocus)
            ? achievementsReturnFocus
            : els.achievementsBtn;
        achievementsReturnFocus = null;
        focusElement(target);
    }

    function showAchievementUnlock(level) {
        var achievement = ACHIEVEMENTS[level];
        if (!achievement || !els.achievementUnlock) return;

        var total = DIFFICULTY_ORDER.length;
        var done = getUnlockedCount();
        var allDone = done === total;

        els.unlockCard.setAttribute('data-level', level);
        els.unlockKicker.textContent = allDone ? 'Tüm Başarılar Tamamlandı' : 'Başarı Tamamlandı!';
        els.unlockTitle.textContent = allDone ? 'Tebrikler!' : achievement.title;
        els.unlockDesc.textContent = allDone
            ? 'Tüm başarıları tamamladın. Yeni başarılar için bekle.'
            : DIFFICULTIES[level].label + ' modda üst üste ' + achievement.target + ' doğru cevap verdin.';
        els.unlockDesc.classList.toggle('is-all-done', allDone);
        els.unlockCount.textContent = done + ' / ' + total + ' başarı tamamlandı';

        if (!els.achievementsModal.hidden) {
            els.achievementsModal.hidden = true;
        }
        els.achievementUnlock.scrollTop = 0;
        els.achievementUnlock.hidden = false;
        syncModalBodyState();
        focusElement(els.unlockCloseBtn);
    }

    function closeAchievementUnlock() {
        if (!els.achievementUnlock || els.achievementUnlock.hidden) return;

        els.achievementUnlock.hidden = true;
        syncModalBodyState();
        if (keyboardMode) focusElement(els.primaryBtn);
    }

    function trapModalFocus(event, container) {
        if (!container) return;

        var nodes = Array.prototype.slice.call(container.querySelectorAll('button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'));
        var focusable = nodes.filter(function (el) {
            return !el.hidden && el.getClientRects().length > 0;
        });
        if (focusable.length === 0) return;

        var first = focusable[0];
        var last = focusable[focusable.length - 1];

        if (event.shiftKey) {
            if (document.activeElement === first || !container.contains(document.activeElement)) {
                event.preventDefault();
                last.focus();
            }
        } else if (document.activeElement === last || !container.contains(document.activeElement)) {
            event.preventDefault();
            first.focus();
        }
    }

    /* ----------------------------------------------------------------------
       Zorluk arayüzü
       ---------------------------------------------------------------------- */

    function updateDifficultyUI() {
        var level = state.difficulty;
        var def = DIFFICULTIES[level];
        var pool = levelPools[level];

        if (els.difficultyBar) {
            els.difficultyBar.setAttribute('data-level', level);
        }

        diffButtons.forEach(function (btn) {
            var active = btn.getAttribute('data-difficulty') === level;
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        });

        if (els.difficultyNoteTitle) els.difficultyNoteTitle.textContent = def.label;
        if (els.difficultyNoteText) {
            els.difficultyNoteText.textContent = def.short + ' · ' + pool.players.length + ' oyuncu';
        }
    }

    function fillDifficultyTip(level) {
        var def = DIFFICULTIES[level];
        var pool = levelPools[level];
        if (!els.difficultyTip) return;

        els.difficultyTip.setAttribute('data-level', level);
        els.difficultyTipTitle.textContent = def.label + ' seviye';
        els.difficultyTipText.textContent = def.desc + ' Toplam ' + pool.players.length +
            ' oyuncu. Başarı hedefi: ' + ACHIEVEMENTS[level].target + ' seri. Takımlar: ' +
            pool.slugs.map(clubDisplayName).join(', ') + '.';
    }

    function showDifficultyTip(level) {
        if (!els.difficultyTip) return;

        fillDifficultyTip(level);

        // Ok isaretini uzerine gelinen butonun altina hizala
        var btn = null;
        for (var i = 0; i < diffButtons.length; i++) {
            if (diffButtons[i].getAttribute('data-difficulty') === level) {
                btn = diffButtons[i];
                break;
            }
        }
        var wrap = els.difficultyTip.parentElement;
        if (btn && wrap) {
            var wrapRect = wrap.getBoundingClientRect();
            var btnRect = btn.getBoundingClientRect();
            var arrowLeft = Math.round(btnRect.left + (btnRect.width / 2) - wrapRect.left - 5);
            els.difficultyTip.style.setProperty('--tip-arrow', arrowLeft + 'px');
        }

        els.difficultyTip.hidden = false;
    }

    function hideDifficultyTip() {
        if (!els.difficultyTip) return;
        els.difficultyTip.hidden = true;
    }

    function setDifficulty(level) {
        if (!DIFFICULTIES[level] || level === state.difficulty) return;

        state.difficulty = level;
        state.streak = 0;
        state.best = getBest(level);
        saveDifficulty(level);
        hideDifficultyTip();
        updateDifficultyUI();
        startGame();
    }

    /* ----------------------------------------------------------------------
       Soru akışı
       ---------------------------------------------------------------------- */

    function renderQuestion() {
        state.missed = false;

        var player = state.queue[state.index];
        var club = DATA.clubs[player.club];

        state.current = player;
        state.status = 'guessing';

        // Fotograf
        els.photo.src = player.img;
        els.photo.alt = 'Gizemli futbolcu';

        // Ülke bayrağı
        els.clueFlag.src = 'img_countries/' + player.country + '.png';
        els.clueFlag.alt = countryLabel(player.country) + ' bayrağı';
        els.clueFlag.title = countryLabel(player.country);

        // Mevkiler
        els.cluePosCode.textContent = player.pos;
        els.cluePosName.textContent = POS_TR[player.pos] || player.pos;

        var alt = (player.altPos || []).filter(function (code) {
            return POS_TR[code] && code !== player.pos;
        });

        if (alt.length > 0) {
            els.cluePosAlt.textContent = 'Diğer: ' + alt.join(' · ');
            els.cluePosAlt.title = alt.map(function (code) {
                return code + ': ' + POS_TR[code];
            }).join(', ');
            els.cluePosAlt.hidden = false;
        } else {
            els.cluePosAlt.textContent = '';
            els.cluePosAlt.title = '';
            els.cluePosAlt.hidden = true;
        }

        // Takım logosu (aktif takım)
        if (club) {
            els.clueClub.src = club.logo;
            els.clueClub.alt = club.name + ' logosu';
            els.clueClub.title = club.name;
        } else {
            els.clueClub.src = '';
            els.clueClub.alt = 'Takım logosu';
            els.clueClub.title = '';
        }

        // Ayak
        var foot = FOOT_INFO[player.foot] || { code: '(' + player.foot + ')', label: '' };
        els.clueFootCode.textContent = foot.code;
        els.clueFootName.textContent = foot.label;

        // Kart durumu
        els.card.classList.remove('is-correct', 'is-revealed', 'shake');
        els.card.classList.remove('swap');
        void els.card.offsetWidth;
        els.card.classList.add('swap');
        window.clearTimeout(swapTimer);
        swapTimer = window.setTimeout(function () {
            els.card.classList.remove('swap');
        }, 750);

        // Cevap alanı gizli
        els.photoTag.textContent = 'Gizemli Futbolcu';
        els.answerCard.hidden = true;
        els.answerLink.removeAttribute('href');

        // Seçenekler (doğru cevap + 3 çeldirici)
        renderOptions(player);

        // Butonlar
        els.revealBtn.hidden = false;
        els.revealBtn.disabled = false;
        hideNextButton();

        setFeedback('neutral', 'i', 'Bu futbolcu kim?', 'Dört seçenekten doğru cevabı seç.');
        updateStats();

        // Sonraki sorunun görsellerini önden yükle
        var next = state.queue[state.index + 1];
        if (next) {
            var nextClub = DATA.clubs[next.club];
            new Image().src = next.img;
            new Image().src = 'img_countries/' + next.country + '.png';
            if (nextClub) new Image().src = nextClub.logo;
        }

        if (keyboardMode && optionEls.length > 0) focusElement(optionEls[0]);
    }

    function revealAnswerUI(isCorrect) {
        var player = state.current;
        var club = DATA.clubs[player.club];

        els.answerName.textContent = player.name;
        els.answerMeta.textContent = [
            countryLabel(player.country),
            POS_TR[player.pos] || player.pos,
            club ? club.name : ''
        ].filter(Boolean).join(' · ');
        els.answerLink.href = player.tmUrl;
        els.answerCard.hidden = false;

        els.photo.alt = player.name;
        els.photoTag.textContent = 'Cevap';

        // Seçenekleri kilitle ve doğru cevabı işaretle
        optionEls.forEach(function (btn, i) {
            btn.disabled = true;
            var isAnswer = state.options[i] && state.options[i].id === player.id;
            if (isAnswer) {
                btn.classList.add(isCorrect ? 'is-correct' : 'is-answer');
            } else if (!btn.classList.contains('is-wrong')) {
                btn.classList.add('is-dim');
            }
        });

        els.revealBtn.hidden = true;
        els.revealBtn.disabled = true;
        showNextButton();

        els.card.classList.toggle('is-correct', !!isCorrect);
        els.card.classList.toggle('is-revealed', !isCorrect);
    }

    function handleOptionSelect(index) {
        if (state.status !== 'guessing') return;

        var btn = optionEls[index];
        if (!btn || btn.disabled) return;

        var picked = state.options[index];
        if (!picked) return;

        if (picked.id === state.current.id) {
            handleCorrect();
        } else {
            btn.classList.add('is-wrong');
            btn.disabled = true;
            var keyEl = btn.querySelector('.option-key');
            if (keyEl) keyEl.textContent = '×';
            handleWrong();
        }
    }

    function handleCorrect() {
        var player = state.current;
        var level = state.difficulty;
        var achievement = ACHIEVEMENTS[level];
        var unlockedNow = false;

        if (!state.missed) {
            state.status = 'correct';
            state.score += 1;
            state.streak += 1;
            if (state.streak > state.best) {
                state.best = state.streak;
                saveBest(level, state.best);
            }
        } else {
            state.status = 'correct';
        }

        // Hedef seriye ulaşıldıysa başarıyı bir kez aç
        if (achievement && state.streak >= achievement.target && !unlockedAchievements[level]) {
            unlockedAchievements[level] = true;
            saveUnlockedAchievements();
            unlockedNow = true;
        }

        revealAnswerUI(true);
        updateStats();

        var sub;
        if (unlockedNow) {
            sub = 'Başarı tamamlandı: ' + achievement.title + ' 🏆';
        } else if (state.streak >= 2) {
            sub = state.streak + ' soruluk seri! 🔥';
        } else {
            sub = 'Harika, doğru bildin!';
        }
        setFeedback('success', '✓', 'Doğru! ' + player.name, sub);

        burstConfetti();
        if (unlockedNow) {
            showAchievementUnlock(level);
        } else if (keyboardMode) {
            focusElement(els.primaryBtn);
        }
    }

    function handleWrong() {
        state.missed = true;
        state.streak = 0;
        els.card.classList.remove('shake');
        void els.card.offsetWidth;
        els.card.classList.add('shake');
        window.setTimeout(function () {
            els.card.classList.remove('shake');
        }, 460);

        var enabled = optionEls.filter(function (btn) { return !btn.disabled; });
        var remaining = enabled.length;
        var sub = '';
        if (remaining === 1) sub = 'Tek seçenek kaldı.';
        else if (remaining === 2) sub = '2 seçenek kaldı.';
        else if (remaining === 3) sub = 'Kalan 3 seçenekten birini dene.';

        setFeedback('error', '!', 'Yanlış tahmin. Tekrar dene.', sub);

        updateStats();

        if (keyboardMode && enabled.length > 0) {
            focusElement(enabled[0]);
        }
    }

    function handleReveal() {
        if (state.status !== 'guessing') return;

        var hadStreak = state.streak >= 2;
        state.status = 'revealed';
        state.streak = 0;

        revealAnswerUI(false);
        updateStats();

        setFeedback(
            'info',
            'i',
            'Cevap: ' + state.current.name,
            hadStreak ? 'Seri sıfırlandı. Sonraki soru için oka bas.' : 'Sonraki soru için sağdaki oka bas.'
        );

        if (keyboardMode) focusElement(els.primaryBtn);
    }

    function advance() {
        if (state.status !== 'correct' && state.status !== 'revealed') return;

        if (state.index >= state.queue.length - 1) {
            finishGame();
            return;
        }

        state.index += 1;
        renderQuestion();
    }

    /* ----------------------------------------------------------------------
       Tur başı / sonu
       ---------------------------------------------------------------------- */

    function startGame() {
        var pool = levelPools[state.difficulty] || levelPools.easy;
        state.queue = shuffle((pool.players.length ? pool.players : DATA.players).slice(0, 10));
        state.index = 0;
        state.score = 0;
        state.status = 'guessing';

        els.endScreen.hidden = true;
        renderQuestion();
    }

    function setDataStamp() {
        if (!els.dataStamp || !DATA.generatedAt) return;
        var parts = String(DATA.generatedAt).split(' ')[0].split('-');
        if (parts.length === 3) {
            els.dataStamp.textContent = ' · Veri tarihi: ' + parts[2] + '.' + parts[1] + '.' + parts[0];
        }
    }

    function finishGame() {
        state.status = 'finished';

        var total = state.queue.length;
        var pct = total ? Math.round((state.score / total) * 100) : 0;

        els.endSummary.textContent = DIFFICULTIES[state.difficulty].label + ' seviye · ' + total +
            ' sorudan ' + state.score + ' tanesini doğru bildin.';
        els.endScore.textContent = String(state.score);
        els.endAccuracy.textContent = pct + '%';
        els.endBest.textContent = String(state.best);
        els.endScreen.hidden = false;

        updateStats();
        focusElement(els.restartBtn);
    }

    /* ----------------------------------------------------------------------
       Konfeti
       ---------------------------------------------------------------------- */

    function burstConfetti() {
        if (reducedMotion) return;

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
        var rect = els.card.getBoundingClientRect();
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
       Olaylar
       ---------------------------------------------------------------------- */

    // Klavye/fare modunu ayir: klavyede odak yonetimi aktif, fare ve dokunmatikte sade kalir
    document.addEventListener('keydown', function (event) {
        if (event.key === 'Tab' || event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar' || event.key === 'Escape' || event.key === 'Esc') {
            keyboardMode = true;
        }
    }, true);
    document.addEventListener('pointerdown', function () {
        keyboardMode = false;
    }, true);

    // Başarı pencereleri: Escape ile kapat, Tab ile odak pencerenin içinde kalsın
    document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' || event.key === 'Esc') {
            if (!els.achievementUnlock.hidden) {
                closeAchievementUnlock();
                return;
            }
            if (!els.achievementsModal.hidden) {
                closeAchievements();
            }
            return;
        }
        if (event.key !== 'Tab') return;
        if (!els.achievementUnlock.hidden) {
            trapModalFocus(event, els.unlockCard);
        } else if (!els.achievementsModal.hidden) {
            trapModalFocus(event, els.achievementsModal.querySelector('.ach-modal-card'));
        }
    });

    // Klavye kısayolları: 1-4 tuşları ile seçenek seçimi
    document.addEventListener('keydown', function (event) {
        if (state.status !== 'guessing') return;
        if (event.key >= '1' && event.key <= '4') {
            var index = parseInt(event.key, 10) - 1;
            if (optionEls[index] && !optionEls[index].disabled) {
                handleOptionSelect(index);
            }
        }
    }, true);

    els.primaryBtn.addEventListener('click', advance);
    els.revealBtn.addEventListener('click', handleReveal);
    els.restartBtn.addEventListener('click', startGame);
    els.achievementsBtn.addEventListener('click', openAchievements);
    els.achievementsCloseBtn.addEventListener('click', closeAchievements);
    els.achievementsModal.addEventListener('click', function (event) {
        if (event.target === els.achievementsModal) closeAchievements();
    });
    els.unlockCloseBtn.addEventListener('click', closeAchievementUnlock);
    els.achievementUnlock.addEventListener('click', function (event) {
        if (event.target === els.achievementUnlock) closeAchievementUnlock();
    });

    diffButtons.forEach(function (btn) {
        var level = btn.getAttribute('data-difficulty');
        if (!level) return;

        btn.addEventListener('pointerenter', function (event) {
            if (event.pointerType === 'mouse') showDifficultyTip(level);
        });
        btn.addEventListener('pointerleave', function (event) {
            if (event.pointerType === 'mouse') hideDifficultyTip();
        });
        btn.addEventListener('mouseenter', function () {
            // PointerEvent desteklemeyen eski tarayicilar icin yedek
            if (!window.PointerEvent) showDifficultyTip(level);
        });
        btn.addEventListener('mouseleave', function () {
            if (!window.PointerEvent) hideDifficultyTip();
        });
        btn.addEventListener('focus', function () {
            var keyboardFocus = false;
            try {
                keyboardFocus = btn.matches(':focus-visible');
            } catch (e) { keyboardFocus = false; }
            if (keyboardFocus) showDifficultyTip(level);
        });
        btn.addEventListener('blur', hideDifficultyTip);
        btn.addEventListener('click', function () {
            hideDifficultyTip();
            setDifficulty(level);
        });
    });

    // Sekme tekrar görünür olduğunda kaybolan animasyonları temizle
    document.addEventListener('visibilitychange', function () {
        if (document.hidden && confettiFrame) {
            window.cancelAnimationFrame(confettiFrame);
            confettiFrame = null;
            var ctx = els.confetti.getContext('2d');
            if (ctx) ctx.clearRect(0, 0, els.confetti.width, els.confetti.height);
        }
    });

    /* ----------------------------------------------------------------------
       Başlat
       ---------------------------------------------------------------------- */

    updateDifficultyUI();
    setDataStamp();
    startGame();
})();
