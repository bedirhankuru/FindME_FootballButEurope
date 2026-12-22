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

    var DIFFICULTIES = {
        easy: {
            label: 'Kolay',
            short: 'Sadece en çok bilinen 12 takım',
            desc: 'Sadece en çok bilinen 12 takım.',
            clubs: TOP_CLUBS.slice()
        },
        medium: {
            label: 'Orta',
            short: 'En çok bilinen 6 takım + 14 orta seviye takım',
            desc: 'En çok bilinen takımlar azaltıldı: 6\'sı + 14 orta seviye takım.',
            clubs: TOP_CLUBS.slice(0, 6).concat(MID_CLUBS)
        },
        hard: {
            label: 'Zor',
            short: 'En çok bilinen 2 takım + 14 orta + 10 az bilinen takım',
            desc: 'En çok bilinen takımlar iyice azaltıldı: 2\'si + 14 orta + 10 az bilinen takım.',
            clubs: TOP_CLUBS.slice(0, 2).concat(MID_CLUBS, OTHER_CLUBS)
        }
    };

    var DIFFICULTY_ORDER = ['easy', 'medium', 'hard'];
    var levelPools = {};

    DIFFICULTY_ORDER.forEach(function (level) {
        var slugs = DIFFICULTIES[level].clubs;
        var slugSet = {};
        slugs.forEach(function (slug) { slugSet[slug] = true; });
        levelPools[level] = {
            slugs: slugs,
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
        form: $('guessForm'),
        input: $('guessInput'),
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
        difficultyTipText: $('difficultyTipText')
    };

    var diffButtons = Array.prototype.slice.call(document.querySelectorAll('.diff-btn'));

    var reducedMotion = false;
    try {
        reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (e) { reducedMotion = false; }

    var canHover = false;
    try {
        canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    } catch (e) { canHover = false; }

    /* ----------------------------------------------------------------------
       Durum
       ---------------------------------------------------------------------- */

    var DIFFICULTY_STORAGE_KEY = 'findme_football_difficulty';
    var BEST_PREFIX = 'findme_football_best_streak_';
    var LEGACY_BEST_KEY = 'findme_football_best_streak';

    var state = {
        difficulty: 'easy',
        queue: [],
        index: 0,
        status: 'idle', // idle | guessing | correct | revealed | finished
        score: 0,
        streak: 0,
        best: 0,
        attempts: 0,
        current: null
    };

    var swapTimer = null;
    var errorTimer = null;
    var confettiFrame = null;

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
        try {
            window.localStorage.setItem(BEST_PREFIX + level, String(value));
        } catch (e) { /* yok say */ }
    }

    state.difficulty = loadDifficulty();
    state.best = loadBest(state.difficulty);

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

    function normalize(value) {
        return String(value || '')
            .toLocaleLowerCase('tr')
            .replace(/ı/g, 'i')
            .replace(/ø/g, 'o')
            .replace(/ł/g, 'l')
            .replace(/đ/g, 'd')
            .replace(/ð/g, 'd')
            .replace(/æ/g, 'ae')
            .replace(/œ/g, 'oe')
            .replace(/ß/g, 'ss')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9]+/g, '');
    }

    function buildNameTokens(name) {
        var tokens = [];
        String(name || '').split(/\s+/).forEach(function (part) {
            var whole = normalize(part);
            if (whole) tokens.push(whole);
            if (/[-']/.test(part)) {
                part.split(/[-']/).forEach(function (sub) {
                    var t = normalize(sub);
                    if (t) tokens.push(t);
                });
            }
        });
        return Array.from(new Set(tokens));
    }

    function isCorrectGuess(player, rawGuess) {
        var guess = normalize(rawGuess);
        if (guess.length < 2) return false;

        var full = normalize(player.name);
        if (guess === full) return true;

        var tokens = buildNameTokens(player.name);

        // Tek kelimelik isimler (Pedri, Rodri, Gavi...) ve soyadları
        for (var i = 0; i < tokens.length; i++) {
            if (tokens[i].length >= 4 && tokens[i] === guess) return true;
        }

        // "de Jong", "van Dijk" gibi iki parçalı soyadlar
        if (tokens.length >= 2) {
            var lastTwo = tokens.slice(-2).join('');
            if (lastTwo.length >= 5 && lastTwo === guess) return true;
        }

        return false;
    }

    function nameHint(name) {
        return String(name || '')
            .split(/\s+/)
            .filter(Boolean)
            .map(function (word) {
                if (word.length <= 1) return word;
                return word.charAt(0) + new Array(word.length).join('_');
            })
            .join(' ');
    }

    function setFeedback(type, icon, main, sub) {
        els.feedback.dataset.state = type;
        els.feedbackIcon.textContent = icon;
        els.feedbackMain.textContent = main;
        els.feedbackSub.textContent = sub || '';
        els.feedbackSub.hidden = !sub;
    }

    function setPrimaryMode(mode) {
        var isNext = mode === 'next';
        els.primaryBtn.classList.toggle('is-next', isNext);
        els.primaryBtn.setAttribute('aria-label', isNext ? 'Sonraki soru' : 'Tahmini gönder');
        els.primaryBtn.title = isNext ? 'Sonraki soru' : 'Tahmini gönder';
    }

    function updateStats() {
        var total = state.queue.length;
        var shownIndex = total ? Math.min(state.index + 1, total) : 0;
        els.statProgress.textContent = shownIndex + ' / ' + total;
        els.statScore.textContent = String(state.score);
        els.statStreak.textContent = String(state.streak);
        els.streakStat.classList.toggle('is-hot', state.streak >= 2);
    }

    function flashInputError() {
        els.input.classList.remove('is-error');
        // Animasyonu yeniden tetikle
        void els.input.offsetWidth;
        els.input.classList.add('is-error');
        window.clearTimeout(errorTimer);
        errorTimer = window.setTimeout(function () {
            els.input.classList.remove('is-error');
        }, 700);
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
            ' oyuncu. Takımlar: ' + pool.slugs.map(clubDisplayName).join(', ') + '.';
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
        state.best = loadBest(level);
        saveDifficulty(level);
        hideDifficultyTip();
        updateDifficultyUI();
        startGame();
    }

    /* ----------------------------------------------------------------------
       Soru akışı
       ---------------------------------------------------------------------- */

    function renderQuestion() {
        var player = state.queue[state.index];
        var club = DATA.clubs[player.club];

        state.current = player;
        state.status = 'guessing';
        state.attempts = 0;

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

        // Girdi sıfırla
        els.input.disabled = false;
        els.input.value = '';
        els.input.placeholder = 'Futbolcunun adını yaz...';
        els.input.classList.remove('is-error');

        // Butonlar
        els.revealBtn.hidden = false;
        els.revealBtn.disabled = false;
        setPrimaryMode('submit');

        setFeedback('neutral', 'i', 'Bu futbolcu kim?', 'Fotoğraf ve ipuçlarına bakarak tahmin et.');
        updateStats();

        // Sonraki sorunun görsellerini önden yükle
        var next = state.queue[state.index + 1];
        if (next) {
            var nextClub = DATA.clubs[next.club];
            new Image().src = next.img;
            new Image().src = 'img_countries/' + next.country + '.png';
            if (nextClub) new Image().src = nextClub.logo;
        }

        if (canHover) focusElement(els.input);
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

        els.input.disabled = true;
        els.input.value = '';
        els.input.classList.remove('is-error');
        els.input.placeholder = 'Sonraki soru için okla ilerle →';

        els.revealBtn.hidden = true;
        els.revealBtn.disabled = true;
        setPrimaryMode('next');

        els.card.classList.toggle('is-correct', !!isCorrect);
        els.card.classList.toggle('is-revealed', !isCorrect);
    }

    function handleCorrect() {
        var player = state.current;
        state.status = 'correct';
        state.score += 1;
        state.streak += 1;
        if (state.streak > state.best) {
            state.best = state.streak;
            saveBest(state.difficulty, state.best);
        }

        revealAnswerUI(true);
        updateStats();

        var sub = state.streak >= 2
            ? state.streak + ' soruluk seri! 🔥'
            : 'Harika, doğru bildin!';
        setFeedback('success', '✓', 'Doğru! ' + player.name, sub);

        burstConfetti();
        focusElement(els.primaryBtn);
    }

    function handleWrong() {
        var player = state.current;
        state.attempts += 1;

        els.card.classList.remove('shake');
        void els.card.offsetWidth;
        els.card.classList.add('shake');
        window.setTimeout(function () {
            els.card.classList.remove('shake');
        }, 460);

        flashInputError();

        if (state.attempts >= 2) {
            setFeedback('error', '!', 'Yanlış tahmin. Tekrar dene.', 'İpucu: ' + nameHint(player.name));
        } else {
            setFeedback('error', '!', 'Yanlış tahmin. Tekrar dene.', '');
        }

        if (canHover) {
            focusElement(els.input);
            els.input.select();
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
            hadStreak ? 'Seri sıfırlandı. Sonraki soruya okla geç.' : 'Sonraki soruya okla geçebilirsin.'
        );

        focusElement(els.primaryBtn);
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

    function handleSubmit(event) {
        if (event) event.preventDefault();

        if (state.status === 'guessing') {
            var guess = els.input.value.trim();
            if (!guess) {
                flashInputError();
                setFeedback('error', '!', 'Bir isim yazmalısın.', '');
                if (canHover) focusElement(els.input);
                return;
            }

            if (isCorrectGuess(state.current, guess)) {
                handleCorrect();
            } else {
                handleWrong();
            }
            return;
        }

        if (state.status === 'correct' || state.status === 'revealed') {
            advance();
        }
    }

    /* ----------------------------------------------------------------------
       Tur başı / sonu
       ---------------------------------------------------------------------- */

    function startGame() {
        var pool = levelPools[state.difficulty] || levelPools.easy;
        state.queue = shuffle(pool.players.length ? pool.players : DATA.players);
        state.index = 0;
        state.score = 0;
        state.streak = 0;
        state.attempts = 0;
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

    els.form.addEventListener('submit', handleSubmit);
    els.primaryBtn.addEventListener('click', handleSubmit);
    els.input.addEventListener('keydown', function (event) {
        if (event.key === 'Enter') {
            event.preventDefault();
            handleSubmit(event);
        }
    });
    els.revealBtn.addEventListener('click', handleReveal);
    els.restartBtn.addEventListener('click', startGame);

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

    els.input.addEventListener('input', function () {
        if (els.input.classList.contains('is-error')) {
            els.input.classList.remove('is-error');
        }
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
