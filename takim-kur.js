/* ==========================================================================
   FindME Football - Takım Kur
   Diziliş ve stil seçimi, mevki uygunluğuyla 11 oyuncu kadro kurma.
   Her oyuncu yalnızca oynayabildiği mevkilerde (pos/altPos) seçilebilir.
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
       Yardımcı sözlükler (main.js / daily.js ile aynı veri dili)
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

    var COUNTRY_SPECIAL = {
        'gb-eng': 'İngiltere',
        'gb-sct': 'İskoçya',
        'gb-wls': 'Galler',
        'gb-nir': 'Kuzey İrlanda',
        xk: 'Kosova'
    };

    function countryLabel(code) {
        if (!code) return '';
        if (COUNTRY_SPECIAL[code]) return COUNTRY_SPECIAL[code];
        try {
            var names = new Intl.DisplayNames(['tr'], { type: 'region' });
            var name = names.of(String(code).toUpperCase());
            if (name) return name;
        } catch (e) { /* yok say */ }
        return String(code).toUpperCase();
    }

    function clubDisplayName(slug) {
        return DATA.clubs && DATA.clubs[slug] ? DATA.clubs[slug].name : slug;
    }

    /* ----------------------------------------------------------------------
       Konstanslar
       ---------------------------------------------------------------------- */

    var FORMATIONS = [
        { key: '4-3-3', slots: ['GK', 'LB', 'CB', 'CB', 'RB', 'DM', 'CM', 'CM', 'LW', 'ST', 'RW'] },
        { key: '4-4-2', slots: ['GK', 'LB', 'CB', 'CB', 'RB', 'LM', 'CM', 'CM', 'RM', 'ST', 'ST'] },
        { key: '4-2-3-1', slots: ['GK', 'LB', 'CB', 'CB', 'RB', 'CM', 'CM', 'AM', 'LW', 'ST', 'RW'] },
        { key: '4-2-4', slots: ['GK', 'LB', 'CB', 'CB', 'RB', 'CM', 'CM', 'LW', 'RW', 'ST', 'ST'] },
        { key: '3-5-2', slots: ['GK', 'CB', 'CB', 'CB', 'LM', 'CM', 'CM', 'CM', 'RM', 'ST', 'ST'] },
        { key: '5-3-2', slots: ['GK', 'LB', 'CB', 'CB', 'CB', 'RB', 'CM', 'CM', 'CM', 'ST', 'ST'] },
        { key: '4-5-1', slots: ['GK', 'LB', 'CB', 'CB', 'RB', 'LM', 'CM', 'CM', 'CM', 'RM', 'ST'] },
        { key: '3-4-3', slots: ['GK', 'CB', 'CB', 'CB', 'LM', 'CM', 'CM', 'RM', 'LW', 'ST', 'RW'] }
    ];

    var STYLES = ['Defansif', 'Dengeli', 'Hücumcu'];

    /* ----------------------------------------------------------------------
       State
       ---------------------------------------------------------------------- */

    var state = {
        formationKey: '4-3-3',
        style: 'Dengeli',
        assign: {} // slot index -> player object
    };

    function $(id) {
        return document.getElementById(id);
    }

    function findFormation(key) {
        for (var i = 0; i < FORMATIONS.length; i++) {
            if (FORMATIONS[i].key === key) return FORMATIONS[i];
        }
        return null;
    }

    function getSlots() {
        var f = findFormation(state.formationKey);
        return f ? f.slots : [];
    }

    function canPlay(player, code) {
        if (!player) return false;
        if (player.pos === code) return true;
        if (player.altPos && player.altPos.indexOf(code) !== -1) return true;
        return false;
    }

    function slotIndexOf(player) {
        if (!player) return -1;
        var id = String(player.id);
        for (var i = 0; i < getSlots().length; i++) {
            if (state.assign[i] && String(state.assign[i].id) === id) return i;
        }
        return -1;
    }

    function isTakenByOther(player, index) {
        var idx = slotIndexOf(player);
        return idx !== -1 && idx !== index;
    }

    function eligibleForSlot(index) {
        var slots = getSlots();
        if (index < 0 || index >= slots.length) return [];
        var code = slots[index];
        var out = [];
        for (var i = 0; i < DATA.players.length; i++) {
            var p = DATA.players[i];
            if (canPlay(p, code) && !isTakenByOther(p, index)) out.push(p);
        }
        // Yüksek değere göre sırala (kadro kurarken mantıklı başlangıç)
        out.sort(function (a, b) {
            return (Number(b.valueM) || 0) - (Number(a.valueM) || 0);
        });
        return out;
    }

    function rowFor(code) {
        if (code === 'GK') return 'gk';
        if (code === 'CB' || code === 'LB' || code === 'RB') return 'def';
        if (code === 'LM' || code === 'RM' || code === 'DM' || code === 'CM') return 'mid';
        return 'fwd';
    }

    // Sahada görünen kısaltma etiketi (AM -> CAM, referans düzenine uygun)
    function slotCodeLabel(code) {
        if (code === 'AM') return 'CAM';
        return code;
    }

    function positionLabels(player) {
        if (!player) return '';
        var codes = [player.pos].concat(player.altPos || []);
        var parts = [];
        for (var i = 0; i < codes.length; i++) {
            var label = POS_TR[codes[i]];
            if (label && parts.indexOf(label) === -1) parts.push(label);
        }
        return parts.join(', ');
    }

    function formatM(value) {
        var n = Math.round((Number(value) || 0) * 10) / 10;
        if (Math.abs(n - Math.round(n)) < 1e-9) {
            return '€' + Math.round(n) + ' M';
        }
        return '€' + n.toFixed(1) + ' M';
    }

    function groupForPlayer(player) {
        if (!player) return 'Orta Saha';
        if (player.pos === 'GK') return 'Kale';
        if (player.pos === 'CB' || player.pos === 'LB' || player.pos === 'RB') return 'Savunma';
        if (player.pos === 'ST' || player.pos === 'LW' || player.pos === 'RW' || player.pos === 'AM') return 'Hücum';
        return 'Orta Saha';
    }

    /* ----------------------------------------------------------------------
       Toplama / detay
       ---------------------------------------------------------------------- */

    function updateSummary() {
        var slots = getSlots();
        var total = 0;
        var count = 0;
        var groups = { 'Hücum': 0, 'Orta Saha': 0, 'Savunma': 0, 'Kale': 0 };
        var listHost = $('#squadList');
        if (listHost) listHost.innerHTML = '';

        for (var i = 0; i < slots.length; i++) {
            if (!state.assign[i]) continue;
            var p = state.assign[i];
            var v = Number(p.valueM) || 0;
            total += v;
            count++;
            groups[groupForPlayer(p)] += v;

            var row = document.createElement('div');
            row.className = 'squad-list-row';
            row.innerHTML =
                '<span class="squad-list-slot">' + slotCodeLabel(slots[i]) + '</span>' +
                '<span class="squad-list-name">' + p.name + '</span>' +
                '<span class="squad-list-pos">' + positionLabels(p) + '</span>' +
                '<span class="squad-list-value">' + formatM(v) + '</span>';
            if (listHost) listHost.appendChild(row);
        }

        var totalEl = $('#summaryValue');
        if (totalEl) totalEl.textContent = formatM(total);
        var builderValueEl = $('#builderValue');
        if (builderValueEl) builderValueEl.textContent = formatM(total);

        var filledEl = $('#builderFilled');
        if (filledEl) filledEl.textContent = count + ' / ' + slots.length;
        var countEl = $('#listCount');
        if (countEl) countEl.textContent = count + ' / ' + slots.length;

        var prog = $('#progressBar');
        if (prog) {
            prog.style.width = slots.length ? (count / slots.length * 100) + '%' : '0%';
            prog.setAttribute('aria-valuenow', String(count));
        }

        var status = $('#sideStatus');
        if (status) {
            status.textContent = count + ' / ' + slots.length + ' oyuncu seçildi.';
        }

        var attackEl = $('#valueAttack');
        if (attackEl) attackEl.textContent = formatM(groups['Hücum']);
        var midEl = $('#valueMid');
        if (midEl) midEl.textContent = formatM(groups['Orta Saha']);
        var defEl = $('#valueDef');
        if (defEl) defEl.textContent = formatM(groups['Savunma']);
        var gkEl = $('#valueGk');
        if (gkEl) gkEl.textContent = formatM(groups['Kale']);

        var bf = $('#builderFormation');
        if (bf) bf.textContent = state.formationKey;
        var bs = $('#builderStyle');
        if (bs) bs.textContent = state.style;
        var tagline = $('#styleTagline');
        if (tagline) tagline.textContent = state.style;
    }

    /* ----------------------------------------------------------------------
       Slot tile'lar (preview ve saha)
       ---------------------------------------------------------------------- */

    function buildSlotTiles(host, cssClass) {
        if (!host) return;
        host.innerHTML = '';
        var slots = getSlots();
        for (var i = 0; i < slots.length; i++) {
            var tile = document.createElement('div');
            tile.className = cssClass + ' row-' + rowFor(slots[i]);
            tile.setAttribute('data-index', String(i));
            tile.setAttribute('title', POS_TR[slots[i]] || slots[i]);
            if (state.assign[i]) {
                var p = state.assign[i];
                tile.classList.add('is-filled');
                tile.innerHTML =
                    '<img class="slot-photo" src="' + (p.img || '') + '" alt="">' +
                    '<span class="slot-name"></span>';
                var nameEl = tile.querySelector('.slot-name');
                if (nameEl) nameEl.textContent = p.name;
            } else {
                tile.textContent = slotCodeLabel(slots[i]);
            }
            tile.addEventListener('click', function () {
                openPicker(Number(this.getAttribute('data-index')));
            });
            host.appendChild(tile);
        }
    }

    function renderPreview() {
        buildSlotTiles($('#previewSlots'), 'preview-slot');
        var filled = 0;
        var slots = getSlots();
        for (var i = 0; i < slots.length; i++) {
            if (state.assign[i]) filled++;
        }
        var cnt = $('#previewFilled');
        if (cnt) cnt.textContent = filled + ' / ' + slots.length;
    }

    function renderPitchSlots() {
        buildSlotTiles($('#pitchSlots'), 'pitch-slot');
    }

    function updateSetupMeta() {
        var f = $('#previewFormation');
        if (f) f.textContent = state.formationKey;
        var s = $('#previewStyle');
        if (s) s.textContent = state.style;
    }

    /* ----------------------------------------------------------------------
       Seçim akışı: dikiliş, stil, Kadroyu Kur
       ---------------------------------------------------------------------- */

    function renderFormationSelect() {
        var select = $('#formationSelect');
        if (!select) return;
        select.innerHTML = '';
        for (var i = 0; i < FORMATIONS.length; i++) {
            var opt = document.createElement('option');
            opt.value = FORMATIONS[i].key;
            opt.textContent = FORMATIONS[i].key;
            if (FORMATIONS[i].key === state.formationKey) opt.selected = true;
            select.appendChild(opt);
        }
    }

    function bindFormationSelect() {
        var select = $('#formationSelect');
        if (!select) return;
        select.addEventListener('change', function () {
            setFormation(select.value);
            renderSetup();
        });
    }

    function renderStyleSelect() {
        var select = $('#styleSelect');
        if (!select) return;
        select.innerHTML = '';
        for (var i = 0; i < STYLES.length; i++) {
            var opt = document.createElement('option');
            opt.value = STYLES[i];
            opt.textContent = STYLES[i];
            if (STYLES[i] === state.style) opt.selected = true;
            select.appendChild(opt);
        }
    }

    function bindStyleSelect() {
        var select = $('#styleSelect');
        if (!select) return;
        select.addEventListener('change', function () {
            setStyle(select.value);
            renderSetup();
        });
    }

    function setFormation(key) {
        state.formationKey = key;
    }

    function setStyle(style) {
        state.style = style;
    }

    function renderSetup() {
        renderFormationSelect();
        renderStyleSelect();
        renderPreview();
        updateSetupMeta();
    }

    function beginBuilder() {
        var setup = $('#setupView');
        if (setup) setup.hidden = true;
        var builder = $('#builderView');
        if (builder) builder.hidden = false;
        var changeBtn = $('#changeSetupBtn');
        if (changeBtn) changeBtn.hidden = false;
        renderPitchSlots();
        updateSummary();
    }

    function beginSetup() {
        var setup = $('#setupView');
        if (setup) setup.hidden = false;
        var builder = $('#builderView');
        if (builder) builder.hidden = true;
        var changeBtn = $('#changeSetupBtn');
        if (changeBtn) changeBtn.hidden = true;
        renderSetup();
    }

    /* ----------------------------------------------------------------------
       Oyuncu seçim penceresi
       ---------------------------------------------------------------------- */

    function matchesQuery(player, query) {
        if (!query) return true;
        var q = query.toLowerCase();
        return player.name.toLowerCase().indexOf(q) !== -1 ||
            clubDisplayName(player.club).toLowerCase().indexOf(q) !== -1 ||
            countryLabel(player.country).toLowerCase().indexOf(q) !== -1;
    }

    function buildPickerItem(player, index) {
        var item = document.createElement('div');
        item.className = 'picker-item';
        if (state.assign[index] && String(state.assign[index].id) === String(player.id)) {
            item.classList.add('is-current');
        }
        item.setAttribute('data-id', String(player.id));

        var photo = document.createElement('img');
        photo.className = 'picker-item-photo';
        photo.src = player.img || '';
        photo.alt = player.name;

        var flag = document.createElement('img');
        flag.className = 'picker-item-flag';
        flag.src = 'img_countries/' + (player.country || '') + '.png';
        flag.alt = countryLabel(player.country) + ' bayrağı';

        var info = document.createElement('div');
        info.className = 'picker-item-info';
        var name = document.createElement('strong');
        name.textContent = player.name;
        var meta = document.createElement('span');
        meta.className = 'picker-item-meta';
        meta.textContent = (countryLabel(player.country) || 'Ülke') + ' · ' + clubDisplayName(player.club);
        var pos = document.createElement('span');
        pos.className = 'picker-item-pos';
        pos.textContent = positionLabels(player);
        var value = document.createElement('span');
        value.className = 'picker-item-value';
        value.textContent = formatM(player.valueM);

        info.appendChild(name);
        info.appendChild(meta);
        info.appendChild(pos);
        info.appendChild(value);

        item.appendChild(photo);
        item.appendChild(flag);
        item.appendChild(info);

        item.addEventListener('click', function (e) {
            e.stopPropagation();
            onPickerItemClick(player, index);
        });
        return item;
    }

    function renderPickerResults(cands, index) {
        var host = $('#pickerResults');
        if (!host) return;
        host.innerHTML = '';
        var total = cands.length;
        var query = $('#pickerSearch') ? $('#pickerSearch').value : '';
        var visible = 0;
        for (var i = 0; i < cands.length; i++) {
            if (matchesQuery(cands[i], query)) {
                host.appendChild(buildPickerItem(cands[i], index));
                visible++;
            }
        }
        var countEl = $('#pickerCount');
        if (countEl) countEl.textContent = visible + ' / ' + total;
    }

    function openPicker(index) {
        if (index < 0 || index >= getSlots().length) return;
        state.pendingSlot = index;
        var code = getSlots()[index];
        var kicker = $('#pickerKicker');
        if (kicker) kicker.textContent = 'Mevki';
        var title = $('#pickerTitle');
        if (title) title.textContent = POS_TR[code] || code;
        var sub = $('#pickerSub');
        if (sub) sub.textContent = 'Bu mevkide (' + (POS_TR[code] || code) + ') oynayabilen oyuncular. Aynı oyuncu başka mevkiye de seçilemez.';
        var modal = $('#pickerModal');
        if (modal) modal.hidden = false;
        renderPickerResults(eligibleForSlot(index), index);
    }

    function onPickerItemClick(player, index) {
        if (state.assign[index] && String(state.assign[index].id) === String(player.id)) {
            // Aynı slottaki oyuncuyu tıklayınca kaldır.
            delete state.assign[index];
            showToast('Oyuncu kaldırıldı: ' + player.name);
        } else {
            state.assign[index] = player;
            showToast('Oyuncu eklendi: ' + player.name);
        }
        renderPitchSlots();
        renderPreview();
        updateSummary();
        saveState();
    }

    function closePicker() {
        var modal = $('#pickerModal');
        if (modal) modal.hidden = true;
        state.pendingSlot = null;
    }

    /* ----------------------------------------------------------------------
       Kaydetme / yükleme
       ---------------------------------------------------------------------- */

    var STORAGE_KEY = 'findme_squad_state_v1';

    function saveState() {
        try {
            var data = {
                formationKey: state.formationKey,
                style: state.style,
                assign: {}
            };
            var slots = getSlots();
            for (var i = 0; i < slots.length; i++) {
                if (state.assign[i]) data.assign[String(i)] = String(state.assign[i].id);
            }
            try {
                window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
            } catch (e) { /* yok say */ }
            var savedEl = $('#setupSaved');
            if (savedEl) {
                savedEl.hidden = false;
                savedEl.textContent = 'Seçimler kaydedildi.';
            }
        } catch (e) { /* yok say */ }
    }

    function loadState() {
        try {
            var raw = window.localStorage.getItem(STORAGE_KEY);
            if (!raw) return false;
            var data = JSON.parse(raw);
            if (!data || typeof data !== 'object') return false;
            if (!findFormation(data.formationKey)) return false;
            state.formationKey = data.formationKey;
            if (data.style) state.style = data.style;
            if (data.assign && typeof data.assign === 'object') {
                var slots = getSlots();
                for (var i = 0; i < slots.length; i++) {
                    var id = data.assign[String(i)];
                    if (id === undefined || id === null) continue;
                    for (var j = 0; j < DATA.players.length; j++) {
                        if (String(DATA.players[j].id) === String(id)) {
                            state.assign[i] = DATA.players[j];
                            break;
                        }
                    }
                }
            }
            return true;
        } catch (e) {
            return false;
        }
    }

    /* ----------------------------------------------------------------------
       Temizleme / toast
       ---------------------------------------------------------------------- */

    function clearAll() {
        state.assign = {};
        renderPitchSlots();
        renderPreview();
        updateSummary();
        saveState();
        showToast('Kadro temizlendi.');
    }

    var toastEl = $('#squadToast');
    var toastTimer = null;

    function showToast(message) {
        if (!toastEl) return;
        toastEl.textContent = message;
        toastEl.hidden = false;
        toastEl.classList.remove('is-show');
        void toastEl.offsetWidth;
        toastEl.classList.add('is-show');
        window.clearTimeout(toastTimer);
        toastTimer = window.setTimeout(function () {
            toastEl.classList.remove('is-show');
            toastEl.hidden = true;
        }, 2400);
    }

    /* ----------------------------------------------------------------------
       Init
       ---------------------------------------------------------------------- */

    var restored = loadState();
    renderSetup();
    if (restored) {
        beginBuilder();
    } else {
        beginSetup();
    }
    updateSummary();

    /* Olaylar */
    bindFormationSelect();
    bindStyleSelect();

    var startBtn = $('#startBtn');
    if (startBtn) {
        startBtn.addEventListener('click', function () {
            beginBuilder();
        });
    }

    var changeBtn = $('#changeSetupBtn');
    if (changeBtn) {
        changeBtn.addEventListener('click', function () {
            beginSetup();
        });
    }

    var clearBtn = $('#clearBtn');
    if (clearBtn) {
        clearBtn.addEventListener('click', function () {
            clearAll();
        });
    }

    var pickerCloseBtn = $('#pickerCloseBtn');
    if (pickerCloseBtn) {
        pickerCloseBtn.addEventListener('click', function () {
            closePicker();
        });
    }

    var modal = $('#pickerModal');
    if (modal) {
        modal.addEventListener('click', function (e) {
            if (e.target === modal) closePicker();
        });
    }

    var pickerSearchInput = $('#pickerSearch');
    if (pickerSearchInput) {
        pickerSearchInput.addEventListener('input', function () {
            if (state.pendingSlot !== null && state.pendingSlot !== undefined) {
                renderPickerResults(eligibleForSlot(state.pendingSlot), state.pendingSlot);
            }
        });
    }

    var pickerRemoveBtn = $('#pickerRemoveBtn');
    if (pickerRemoveBtn) {
        pickerRemoveBtn.addEventListener('click', function () {
            if (state.pendingSlot !== null && state.pendingSlot !== undefined && state.assign[state.pendingSlot]) {
                var p = state.assign[state.pendingSlot];
                delete state.assign[state.pendingSlot];
                showToast('Oyuncu kaldırıldı: ' + p.name);
                renderPitchSlots();
                renderPreview();
                updateSummary();
                saveState();
            }
        });
    }

    window.__squadLoaded = (window.__squadLoaded || 0) + 1;
})();
