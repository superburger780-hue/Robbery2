window.addEventListener('DOMContentLoaded', () => {
    const CHAPTERS = window.CHAPTERS || [];
    const Art = window.GameArt;
    const Arsenal = window.GameArsenal;
    const canvas = document.getElementById('gameCanvas');
    const ctx = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;

    let soundEnabled = true;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    let audioCtx = null;

    const bgMusic = document.getElementById('bg-music');
    let audioUnlocked = false;

    function unlockAudioOnFirstTouch() {
        if (audioUnlocked || !bgMusic) return;
        bgMusic.muted = true;
        bgMusic.play().then(() => {
            bgMusic.pause(); bgMusic.currentTime = 0; bgMusic.muted = false; audioUnlocked = true;
        }).catch(() => {});
    }
    document.addEventListener('touchstart', unlockAudioOnFirstTouch, { passive: true });
    document.addEventListener('click', unlockAudioOnFirstTouch, { passive: true });

    function startChapterMusic() {
        if (!soundEnabled || !bgMusic) return;
        try { bgMusic.muted = false; bgMusic.volume = 0.8; bgMusic.currentTime = 0; bgMusic.play().catch(() => {}); } catch (e) {}
    }
    function stopMusic() { try { if (bgMusic) bgMusic.pause(); } catch (e) {} }

    function playSound(type) {
        if (!soundEnabled || !AudioCtx) return;
        try {
            if (!audioCtx) audioCtx = new AudioCtx();
            if (audioCtx.state === 'suspended') audioCtx.resume();
            const osc = audioCtx.createOscillator(), gain = audioCtx.createGain(), now = audioCtx.currentTime;
            osc.connect(gain); gain.connect(audioCtx.destination);
            osc.type = type === 'unlock' ? 'triangle' : 'sawtooth';
            osc.frequency.setValueAtTime(type === 'unlock' ? 440 : (type === 'revolver' ? 120 : 165), now);
            osc.frequency.exponentialRampToValueAtTime(30, now + 0.18);
            gain.gain.setValueAtTime(0.32, now);
            gain.gain.exponentialRampToValueAtTime(0.01, now + 0.18);
            osc.start(now); osc.stop(now + 0.18);
        } catch (e) {}
    }

    const CHAPTER_TIME_LIMIT = 231;
    let timeLeft = CHAPTER_TIME_LIMIT, lastSecondTick = 0;
    let gameState = 'MENU', prevGameState = 'MENU', chIdx = 0, unlocked = 0, clues = [];
    let map = [], enemies = [], slotMachines = [], parts = [], drops = [];
    let activeGrenades = [], hazardZones = [], flashScreenT = 0;
    let dmgFlash = 0, hitMarkerT = 0, shakeT = 0, shakePow = 0, shotFlash = 0, recoilY = 0;
    let toastMsg = '', toastTime = 0, sceneCb = null, tick = 0, sceneAnimTick = 0, typeTimer = null;
    let dlgQueue = [], dlgTimer = 0, dlgIndex = 0;
    let hasKeycard = false, switchesTotal = 0, switchesActivated = 0, safeSolved = false, activeSafeCoords = null;

    const p = {
        x: 1.5, y: 1.5, dir: 0, fov: Math.PI / 3, spd: 0.062, rot: 0.048,
        hp: 100, stamina: 100, sprinting: false, score: 0, bob: 0,
        shootT: 0, reloadT: 0,
        wpn: 'deagle', ownedWpns: ['deagle'],
        mags: { deagle: 7, ak47: 30, rifle: 5, sniper: 5 },
        ammo: 49,
        grenades: { frag: 1, flash: 1, smoke: 0, molotov: 0 },
        curGrenade: 'frag'
    };

    const $ = id => document.getElementById(id);
    const toast = msg => { toastMsg = msg; toastTime = 165; };
    const formatTime = sec => { const s = Math.max(0, Math.ceil(sec)); return Math.floor(s / 60) + ':' + (s % 60 < 10 ? '0' : '') + (s % 60); };
    function addShake(time, power) { shakeT = Math.max(shakeT, time); shakePow = Math.max(shakePow, power); }

    function bindTap(id, fn) {
        const el = $(id);
        if (!el) return;
        el.onclick = fn;
        el.addEventListener('touchstart', e => {
            e.preventDefault();
            e.stopPropagation();
            fn();
        }, { passive: false });
    }

    function showDialogue(speaker, text, duration) {
        if (!$('dialogue-banner')) return;
        $('dlg-speaker').textContent = speaker;
        $('dlg-text').textContent = text;
        $('dialogue-banner').classList.remove('hidden');
        dlgTimer = duration || 230;
    }

    function save() {
        try {
            localStorage.setItem('razboy2_casino_v3', JSON.stringify({
                ch: chIdx, unl: Math.max(unlocked, chIdx), hp: p.hp, sc: p.score,
                am: p.ammo, cl: clues, ow: p.ownedWpns, gr: p.grenades
            }));
        } catch (e) {}
    }
    function load() { try { const raw = localStorage.getItem('razboy2_casino_v3'); return raw ? JSON.parse(raw) : null; } catch (e) { return null; } }

    function syncLoadedState(s) {
        if (!s) return;
        unlocked = Math.max(unlocked, s.unl || 0);
        clues = Array.isArray(s.cl) ? s.cl : [];
        p.score = s.sc || 0;
        p.ammo = s.am !== undefined ? s.am : 49;
        p.ownedWpns = Array.isArray(s.ow) && s.ow.length ? s.ow.slice() : ['deagle'];
        if (!p.ownedWpns.includes(p.wpn)) p.wpn = p.ownedWpns[0];
        if (s.gr) p.grenades = Object.assign({ frag: 0, flash: 0, smoke: 0, molotov: 0 }, s.gr);
    }

    function updateMenu() {
        if (CHAPTERS.length === 0) {
            if ($('save-status')) $('save-status').textContent = 'ОШИБКА: ФАЙЛ data.js НЕ ЗАГРУЖЕН!';
            return;
        }
        const s = load();
        if (s) {
            syncLoadedState(s);
            if ($('btn-continue')) $('btn-continue').disabled = false;
            if ($('save-status')) $('save-status').textContent = 'ЭТАЖ ' + (s.ch + 1) + '/' + CHAPTERS.length + ' • ФИШКИ: ' + s.sc;
        } else {
            if ($('btn-continue')) $('btn-continue').disabled = true;
            if ($('save-status')) $('save-status').textContent = 'КАЗИНО «ШЕСТАЯ ГРАНЬ» • ' + CHAPTERS.length + ' ГЛАВ';
        }
    }

    function hideScreens() {
        document.querySelectorAll('.overlay-screen').forEach(el => el.classList.add('hidden'));
        if ($('mobile-controls')) $('mobile-controls').classList.add('hidden');
        if ($('hud-top')) $('hud-top').classList.add('hidden');
        if ($('dialogue-banner')) $('dialogue-banner').classList.add('hidden');
        if ($('safe-modal')) { $('safe-modal').classList.add('hidden'); $('safe-modal').style.display = 'none'; }
    }

    function openMenu() {
        if (typeTimer) clearInterval(typeTimer);
        stopMusic(); gameState = 'MENU'; hideScreens(); updateMenu();
        if ($('screen-menu')) $('screen-menu').classList.remove('hidden');
    }

    function openShop() {
        if (!Arsenal) return toast('ОШИБКА: shop.js не загружен!');
        prevGameState = gameState; gameState = 'SHOP'; fireHold = false;
        Arsenal.renderShop({ p, $, playSound, save, updateMenu });
        if ($('shop-modal')) $('shop-modal').classList.remove('hidden');
    }

    bindTap('btn-shop', openShop);
    bindTap('btn-menu-shop', openShop);
    bindTap('btn-scene-shop', openShop);
    bindTap('btn-close-shop', () => {
        if ($('shop-modal')) $('shop-modal').classList.add('hidden');
        gameState = prevGameState; lastSecondTick = performance.now();
    });
    function save() {
        try {
            localStorage.setItem('razboy2_casino_v3', JSON.stringify({
                ch: chIdx, unl: Math.max(unlocked, chIdx), hp: p.hp, sc: p.score,
                am: p.ammo, cl: clues, ow: p.ownedWpns, gr: p.grenades
            }));
        } catch (e) {}
    }
    function load() { try { const raw = localStorage.getItem('razboy2_casino_v3'); return raw ? JSON.parse(raw) : null; } catch (e) { return null; } }

    function syncLoadedState(s) {
        if (!s) return;
        unlocked = Math.max(unlocked, s.unl || 0);
        clues = Array.isArray(s.cl) ? s.cl : [];
        p.score = s.sc || 0;
        p.ammo = s.am !== undefined ? s.am : 49;
        p.ownedWpns = Array.isArray(s.ow) && s.ow.length ? s.ow.slice() : ['deagle'];
        if (!p.ownedWpns.includes(p.wpn)) p.wpn = p.ownedWpns[0];
        if (s.gr) p.grenades = Object.assign({ frag: 0, flash: 0, smoke: 0, molotov: 0 }, s.gr);
    }

    function updateMenu() {
        if (CHAPTERS.length === 0) {
            if ($('save-status')) $('save-status').textContent = 'ОШИБКА: ФАЙЛ data.js НЕ ЗАГРУЖЕН!';
            return;
        }
        const s = load();
        if (s) {
            syncLoadedState(s);
            if ($('btn-continue')) $('btn-continue').disabled = false;
            if ($('save-status')) $('save-status').textContent = 'ЭТАЖ ' + (s.ch + 1) + '/' + CHAPTERS.length + ' • ФИШКИ: ' + s.sc;
        } else {
            if ($('btn-continue')) $('btn-continue').disabled = true;
            if ($('save-status')) $('save-status').textContent = 'КАЗИНО «ШЕСТАЯ ГРАНЬ» • ' + CHAPTERS.length + ' ГЛАВ';
        }
    }

    function hideScreens() {
        document.querySelectorAll('.overlay-screen').forEach(el => el.classList.add('hidden'));
        if ($('mobile-controls')) $('mobile-controls').classList.add('hidden');
        if ($('hud-top')) $('hud-top').classList.add('hidden');
        if ($('dialogue-banner')) $('dialogue-banner').classList.add('hidden');
        if ($('safe-modal')) { $('safe-modal').classList.add('hidden'); $('safe-modal').style.display = 'none'; }
    }

    function openMenu() {
        if (typeTimer) clearInterval(typeTimer);
        stopMusic(); gameState = 'MENU'; hideScreens(); updateMenu();
        if ($('screen-menu')) $('screen-menu').classList.remove('hidden');
    }

    function openShop() {
        if (!Arsenal) return toast('ОШИБКА: shop.js не загружен!');
        prevGameState = gameState; gameState = 'SHOP'; fireHold = false;
        Arsenal.renderShop({ p, $, playSound, save, updateMenu });
        if ($('shop-modal')) $('shop-modal').classList.remove('hidden');
    }

    bindTap('btn-shop', openShop);
    bindTap('btn-menu-shop', openShop);
    bindTap('btn-scene-shop', openShop);
    bindTap('btn-close-shop', () => {
        if ($('shop-modal')) $('shop-modal').classList.add('hidden');
        gameState = prevGameState; lastSecondTick = performance.now();
    });

    function showScene(tag, title, spk, txt, btn, cb) {
        gameState = 'SCENE'; hideScreens();
        $('scene-tag').textContent = tag; $('scene-title').textContent = title;
        $('btn-scene-next').textContent = btn; sceneCb = cb;
        $('screen-scene').classList.remove('hidden');
        if (typeTimer) clearInterval(typeTimer);
        $('scene-content').innerHTML = '<b>' + spk + '</b><br><br><span id="typed-txt"></span>';
        const target = $('typed-txt'); let pos = 0;
        typeTimer = setInterval(() => {
            if (pos < txt.length && gameState === 'SCENE') target.textContent += txt.charAt(pos++);
            else clearInterval(typeTimer);
        }, 15);
    }

    function renderSceneAnim() {
        const sc = $('sceneCanvas');
        if (!sc || gameState !== 'SCENE') return;
        const sctx = sc.getContext('2d'), sw = sc.width, sh = sc.height;
        sceneAnimTick++;
        sctx.fillStyle = '#080808'; sctx.fillRect(0, 0, sw, sh);
        sctx.strokeStyle = '#333'; sctx.lineWidth = 2;
        for (let i = 0; i < 6; i++) {
            const x = ((i * 90 - sceneAnimTick * 0.8) % (sw + 90) + (sw + 90)) % (sw + 90) - 90;
            sctx.strokeRect(x, 18, 70, sh - 36);
        }
    }

    function showIntro() {
        const c = CHAPTERS.at(chIdx);
        if (c) showScene('КАЗИНО «ШЕСТАЯ ГРАНЬ» • 3:51', c.title, c.introSpeaker, c.introText, 'ВОЙТИ В ЗАЛ', launch);
    }
    function createEnemy(e, initialCd) {
        const baseCd = e.type === 'boss' ? 36 : (e.type === 'sniper' ? 66 : (e.type === 'chip' ? 58 : 48));
        return {
            x: e.x, y: e.y, hp: e.hp, maxHp: e.hp, type: e.type || 'slot',
            alive: true, deadT: 0, bob: Math.random() * 6, cd: initialCd || baseCd,
            flash: 0, stun: 0, knockdown: 0, kvx: 0, kvy: 0, alert: false, talked: false,
            bossRollCd: 240, stuckT: 0
        };
    }

    function launch() {
        if (typeTimer) clearInterval(typeTimer);
        const c = CHAPTERS.at(chIdx);
        if (!c) return toast('ОШИБКА: нет данных главы!');
        slotMachines = [];
        map = c.rawMap.map((r, y) => r.split('').map((ch, x) => {
            if (ch === 'M') {
                slotMachines.push({ x: x + 0.5, y: y + 0.5, gx: x, gy: y, flash: 0, broken: false });
                return 13;
            }
            return ch === 'A' ? 10 : (ch === 'W' ? 11 : (ch === 'E' ? 12 : Number(ch)));
        }));
        hasKeycard = false; safeSolved = false; activeSafeCoords = null; switchesTotal = 0; switchesActivated = 0;
        map.forEach(row => row.forEach(cell => { if (cell === 8) switchesTotal++; }));

        p.x = c.start.x; p.y = c.start.y; p.dir = c.start.dir;
        p.stamina = 100; p.sprinting = false; p.shootT = 0; p.reloadT = 0;
        parts = []; drops = []; activeGrenades = []; hazardZones = []; flashScreenT = 0;

        timeLeft = CHAPTER_TIME_LIMIT; lastSecondTick = performance.now(); startChapterMusic();
        enemies = c.enemies.map(e => createEnemy(e, 45));
        dlgQueue = Array.isArray(c.dialogues) ? c.dialogues.slice() : [];
        dlgIndex = 0; dlgTimer = 0;

        hideScreens(); $('mobile-controls').classList.remove('hidden'); $('hud-top').classList.remove('hidden'); gameState = 'PLAYING';
        if (dlgQueue.length > 0) { showDialogue(dlgQueue.at(0).speaker, dlgQueue.at(0).text, 240); dlgIndex = 1; }
        else toast(c.objectiveHint || 'Зачистите зал под взглядом Куба!');
    }

    function openSafeModal(sx, sy) {
        activeSafeCoords = { x: sx, y: sy }; gameState = 'SAFE'; fireHold = false;
        const c = CHAPTERS.at(chIdx);
        if ($('safe-hint')) $('safe-hint').textContent = (c && c.safeHint) || 'Подсказка в улике на уровне.';
        if ($('safe-input')) $('safe-input').value = '';
        if ($('safe-modal')) { $('safe-modal').classList.remove('hidden'); $('safe-modal').style.display = 'flex'; }
    }
    function closeSafeModal() {
        activeSafeCoords = null;
        if ($('safe-modal')) { $('safe-modal').classList.add('hidden'); $('safe-modal').style.display = 'none'; }
        gameState = 'PLAYING'; lastSecondTick = performance.now();
    }

    if ($('btn-safe-submit')) $('btn-safe-submit').onclick = () => {
        const c = CHAPTERS.at(chIdx);
        const code = ($('safe-input') ? $('safe-input').value.trim() : '');
        if (code === String((c && c.safeCode) || '6613')) {
            safeSolved = true; playSound('unlock'); p.score += 750;
            if (activeSafeCoords) map.at(activeSafeCoords.y).splice(activeSafeCoords.x, 1, 0);
            map.forEach(row => { for (let x = 0; x < row.length; x++) if (row.at(x) === 10) row.splice(x, 1, 0); });
            closeSafeModal(); toast('СЕЙФ VIP-ЛОЖИ ОТКРЫТ! (+750 ФИШЕК)');
        } else { playSound('hit'); if ($('safe-hint')) $('safe-hint').textContent = 'НЕВЕРНЫЙ КОД! Проверьте УЛИКИ.'; }
    };
    if ($('btn-safe-cancel')) $('btn-safe-cancel').onclick = closeSafeModal;

    $('btn-new-game').onclick = () => {
        chIdx = 0; unlocked = 0; clues = [];
        Object.assign(p, {
            hp: 100, stamina: 100, score: 0, wpn: 'deagle', ownedWpns: ['deagle'],
            mags: { deagle: 7, ak47: 30, rifle: 5, sniper: 5 }, ammo: 49,
            grenades: { frag: 1, flash: 1, smoke: 0, molotov: 0 }, curGrenade: 'frag'
        });
        save(); showIntro();
    };
    $('btn-continue').onclick = () => {
        const s = load(); if (!s) return $('btn-new-game').click();
        chIdx = Math.min(s.ch || 0, CHAPTERS.length - 1); syncLoadedState(s); p.hp = s.hp || 100; p.stamina = 100; showIntro();
    };
    function renderChaptersGrid() {
        const list = $('chapters-list'); list.innerHTML = '';
        CHAPTERS.forEach((_, i) => {
            const b = document.createElement('button'); b.type = 'button'; b.className = 'btn';
            b.textContent = 'ЭТАЖ ' + (i + 1); b.disabled = i > unlocked;
            b.onclick = () => { chIdx = i; showIntro(); }; list.appendChild(b);
        });
    }
    $('btn-chapters').onclick = () => { hideScreens(); renderChaptersGrid(); $('screen-chapters').classList.remove('hidden'); };
    if ($('btn-unlock-all')) $('btn-unlock-all').onclick = () => { unlocked = CHAPTERS.length - 1; save(); renderChaptersGrid(); playSound('pickup'); };

    bindTap('btn-journal', () => {
        gameState = 'JOURNAL'; hideScreens();
        $('clues-list').innerHTML = clues.length ? clues.map(c => '<p>• ' + c + '</p>').join('') : '<p>Улики пока не найдены!</p>';
        $('screen-journal').classList.remove('hidden');
    });
    bindTap('btn-close-journal', () => { hideScreens(); $('mobile-controls').classList.remove('hidden'); $('hud-top').classList.remove('hidden'); gameState = 'PLAYING'; lastSecondTick = performance.now(); });
    $('btn-retry').onclick = () => {
        const s = load(); p.hp = s ? Math.max(85, s.hp) : 100; p.stamina = 100; p.ammo = s ? Math.max(49, s.am) : 49;
        if (Arsenal) Object.keys(Arsenal.WPN_STATS).forEach(k => p.mags[k] = Arsenal.WPN_STATS[k].max);
        launch();
    };
    bindTap('btn-back-menu', openMenu);
    bindTap('btn-menu', openMenu);
    bindTap('btn-end-menu', openMenu);
    $('btn-scene-next').onclick = () => { if (soundEnabled && bgMusic && bgMusic.paused) bgMusic.play().catch(() => {}); if (sceneCb) sceneCb(); };
    $('btn-sound').onclick = e => {
        soundEnabled = !soundEnabled;
        if (!soundEnabled) stopMusic(); else if (gameState === 'PLAYING' && bgMusic) bgMusic.play().catch(() => {});
        e.currentTarget.innerHTML = '<span>⚃</span> ' + (soundEnabled ? 'ЗВУК: ВКЛ' : 'ЗВУК: ВЫКЛ');
    };
    const keys = {}; let touchSprint = false;
    window.onkeydown = e => {
        keys[e.code] = true;
        if (gameState !== 'PLAYING') return;
        if (e.code === 'Space') shoot();
        if (e.code === 'KeyR' && Arsenal) Arsenal.reload(p, playSound, toast);
        if (e.code === 'KeyQ' && Arsenal) Arsenal.switchWpn(p, playSound, toast);
        if (e.code === 'KeyG' && Arsenal) Arsenal.throwGrenade(p, activeGrenades, toast);
        if (e.code === 'KeyT' && Arsenal) Arsenal.cycleGrenade(p, toast);
        if (e.code === 'KeyB') openShop();
    };
    window.onkeyup = e => { keys[e.code] = false; };

    let mDrag = false, lastMX = 0, fireHold = false;
    canvas.onmousedown = e => { if (gameState === 'PLAYING') { mDrag = true; fireHold = true; lastMX = e.clientX; shoot(); } };
    window.onmouseup = () => { mDrag = false; fireHold = false; };
    window.onmousemove = e => { if (gameState === 'PLAYING' && mDrag) { p.dir += (e.clientX - lastMX) * 0.006; lastMX = e.clientX; } };

    const joy = { fwd: 0, str: 0 }; let joyId = null, lookId = null, lastLX = 0;
    function moveJoy(t) {
        const r = $('joystick-base').getBoundingClientRect();
        let dx = t.clientX - (r.left + r.width / 2), dy = t.clientY - (r.top + r.height / 2), d = Math.hypot(dx, dy);
        if (d > 42) { dx = (dx / d) * 42; dy = (dy / d) * 42; }
        $('joystick-knob').style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
        joy.str = dx / 42; joy.fwd = -dy / 42;
    }
    $('left-touch-zone').addEventListener('touchstart', e => { e.preventDefault(); if (joyId !== null) return; const t = e.changedTouches.item(0); joyId = t.identifier; moveJoy(t); }, { passive: false });
    $('left-touch-zone').addEventListener('touchmove', e => { e.preventDefault(); for (let i = 0; i < e.changedTouches.length; i++) if (e.changedTouches.item(i).identifier === joyId) moveJoy(e.changedTouches.item(i)); }, { passive: false });
    const endJoy = e => { for (let i = 0; i < e.changedTouches.length; i++) if (e.changedTouches.item(i).identifier === joyId) { joyId = null; joy.fwd = 0; joy.str = 0; $('joystick-knob').style.transform = 'translate(0px,0px)'; } };
    $('left-touch-zone').addEventListener('touchend', endJoy); $('left-touch-zone').addEventListener('touchcancel', endJoy);

    $('right-look-zone').addEventListener('touchstart', e => { e.preventDefault(); if (lookId !== null) return; const t = e.changedTouches.item(0); lookId = t.identifier; lastLX = t.clientX; }, { passive: false });
    $('right-look-zone').addEventListener('touchmove', e => { e.preventDefault(); for (let i = 0; i < e.changedTouches.length; i++) { const t = e.changedTouches.item(i); if (t.identifier === lookId) { p.dir += (t.clientX - lastLX) * 0.0085; lastLX = t.clientX; } } }, { passive: false });
    const endLook = e => { for (let i = 0; i < e.changedTouches.length; i++) if (e.changedTouches.item(i).identifier === lookId) lookId = null; };
    $('right-look-zone').addEventListener('touchend', endLook); $('right-look-zone').addEventListener('touchcancel', endLook);
    $('btn-shoot').addEventListener('touchstart', e => { e.preventDefault(); fireHold = true; if (gameState === 'PLAYING') shoot(); });
    $('btn-shoot').addEventListener('touchend', e => { e.preventDefault(); fireHold = false; });
    $('btn-reload').addEventListener('touchstart', e => { e.preventDefault(); if (gameState === 'PLAYING' && Arsenal) Arsenal.reload(p, playSound, toast); });
    $('btn-switch').addEventListener('touchstart', e => { e.preventDefault(); if (gameState === 'PLAYING' && Arsenal) Arsenal.switchWpn(p, playSound, toast); });
    if ($('btn-grenade')) $('btn-grenade').addEventListener('touchstart', e => { e.preventDefault(); if (gameState === 'PLAYING' && Arsenal) Arsenal.throwGrenade(p, activeGrenades, toast); });
    if ($('btn-sprint')) {
        $('btn-sprint').addEventListener('touchstart', e => { e.preventDefault(); touchSprint = true; });
        $('btn-sprint').addEventListener('touchend', e => { e.preventDefault(); touchSprint = false; });
        $('btn-sprint').addEventListener('touchcancel', e => { e.preventDefault(); touchSprint = false; });
    }

    function damageEnemy(hit, dmg) {
        hit.hp -= dmg;
        for (let i = 0; i < 8; i++) parts.push({ x: W / 2 + (Math.random() - 0.5) * 48, y: H / 2 + (Math.random() - 0.5) * 48, vx: (Math.random() - 0.5) * 9, vy: (Math.random() - 0.5) * 9 - 2, life: 20 });
        if (hit.hp <= 0) {
            hit.alive = false; hit.deadT = 25;
            p.score += hit.maxHp * (hit.type === 'slot' ? 180 : 120);
            addShake(13, 12);
            if (hit.type === 'slot' || Math.random() < 0.42) drops.push({ x: hit.x, y: hit.y, type: Math.random() < 0.65 ? 'ammo' : 'med' });
        }
    }

    function shoot() {
        if (p.shootT > 0 || p.reloadT > 0) return;
        const st = Arsenal ? Arsenal.WPN_STATS[p.wpn] : { max: 7, cd: 16, cone: 0.14, dmg: 4.0, auto: false, label: 'DESERT EAGLE' };
        if ((p.mags[p.wpn] || 0) <= 0) return Arsenal ? Arsenal.reload(p, playSound, toast) : null;

        p.mags[p.wpn]--; p.shootT = st.cd;
        addShake(st.auto ? 7 : 12, st.auto ? 9.5 : 15);
        recoilY = st.auto ? 14 : 24; shotFlash = st.auto ? 3 : 4;
        p.dir += (Math.random() - 0.5) * (st.auto ? 0.028 : 0.035);

        const kickDist = st.auto ? 0.025 : 0.045;
        const kickBackX = -Math.cos(p.dir) * kickDist, kickBackY = -Math.sin(p.dir) * kickDist;
        if (canMove(p.x + kickBackX, p.y, 0.22)) p.x += kickBackX;
        if (canMove(p.x, p.y + kickBackY, 0.22)) p.y += kickBackY;
        playSound(p.wpn === 'ak47' ? 'ak47' : 'revolver');

        enemies.forEach(e => { if (e.alive && Math.hypot(e.x - p.x, e.y - p.y) < 12) e.alert = true; });
        let targets = [];
        enemies.forEach(e => {
            if (!e.alive) return;
            const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy);
            let a = Math.atan2(dy, dx) - p.dir;
            while (a < -Math.PI) a += Math.PI * 2; while (a > Math.PI) a -= Math.PI * 2;
            if (Math.abs(a) < st.cone && hasLOS(p.x, p.y, e.x, e.y)) targets.push({ e, d });
        });
        targets.sort((a, b) => a.d - b.d);
        if (targets.length > 0) {
            (st.pierce ? targets : targets.slice(0, 1)).forEach(({ e }) => { e.flash = 6; e.alert = true; hitMarkerT = 9; playSound('hit'); damageEnemy(e, st.dmg); });
        } else {
            slotMachines.forEach(m => {
                if (m.broken) return;
                const dx = m.x - p.x, dy = m.y - p.y, d = Math.hypot(dx, dy);
                let a = Math.atan2(dy, dx) - p.dir;
                while (a < -Math.PI) a += Math.PI * 2; while (a > Math.PI) a -= Math.PI * 2;
                if (Math.abs(a) < st.cone && d < 8 && hasLOS(p.x, p.y, m.x, m.y)) {
                    m.flash = 6; m.broken = true; playSound('unlock');
                    for (let i = 0; i < 6; i++) parts.push({ x: W / 2 + (Math.random() - 0.5) * 40, y: H / 2 + (Math.random() - 0.5) * 40, vx: (Math.random() - 0.5) * 8, vy: (Math.random() - 0.5) * 8 - 2, life: 18 });
                    if (Math.random() < 0.65) { p.score += 200; toast('ДЖЕКПОТ ИЗ АВТОМАТА! (+200 ФИШЕК)'); }
                    else toast('АВТОМАТ РАЗБИТ! Ставка не сыграла.');
                }
            });
        }
    }
    const getTile = (x, y) => (map.at(y) ? map.at(y).at(x) : undefined);
    const setTile = (x, y, v) => { if (map.at(y)) map.at(y).splice(x, 1, v); };
    const isSolidTile = t => t === 1 || t === 6 || t === 10 || t === 11 || t === 12 || t === 13;
    const isWallRayTile = t => t === 1 || t === 6 || t === 10 || t === 11 || t === 12;

    function hasLOS(x1, y1, x2, y2) {
        const steps = Math.floor(Math.hypot(x2 - x1, y2 - y1) * 6);
        for (let i = 1; i < steps; i++) {
            const t = getTile(Math.floor(x1 + ((x2 - x1) * i) / steps), Math.floor(y1 + ((y2 - y1) * i) / steps));
            if (isWallRayTile(t)) return false;
        }
        return true;
    }
    const walk = (x, y) => { const t = getTile(x, y); return t !== undefined && !isSolidTile(t); };
    const canMove = (nx, ny, r) => walk(Math.floor(nx - r), Math.floor(ny - r)) && walk(Math.floor(nx + r), Math.floor(ny - r)) && walk(Math.floor(nx - r), Math.floor(ny + r)) && walk(Math.floor(nx + r), Math.floor(ny + r));

    function update() {
        tick++;
        if (gameState !== 'PLAYING') return;

        const now = performance.now();
        timeLeft -= (now - lastSecondTick) / 1000; lastSecondTick = now;
        if (timeLeft <= 0) {
            timeLeft = 0; fireHold = false; stopMusic(); gameState = 'END'; hideScreens();
            $('end-title').textContent = 'ВРЕМЯ ВЫШЛО (3:51)!'; $('end-text').textContent = 'Ставка сгорела! Попробуйте зачистить этаж быстрее.';
            $('btn-retry').classList.remove('hidden'); $('screen-end').classList.remove('hidden'); return;
        }

        if (fireHold && Arsenal && Arsenal.WPN_STATS[p.wpn] && Arsenal.WPN_STATS[p.wpn].auto) shoot();
        if (dlgTimer > 0 && --dlgTimer <= 0 && $('dialogue-banner')) $('dialogue-banner').classList.add('hidden');

        if (Arsenal) Arsenal.updateGrenadesAndZones({ p, enemies, activeGrenades, hazardZones, canMove, playSound, addShake, damageEnemy, toast, tick, triggerFlash: () => { flashScreenT = 18; } });

        let fwd = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) + (Math.abs(joy.fwd) > 0.15 ? joy.fwd : 0);
        let str = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + (Math.abs(joy.str) > 0.15 ? joy.str : 0);
        if (keys.ArrowLeft) p.dir -= p.rot; if (keys.ArrowRight) p.dir += p.rot;

        const wantSprint = (keys.ShiftLeft || keys.ShiftRight || touchSprint) && (Math.abs(fwd) > 0.1 || Math.abs(str) > 0.1);
        if (wantSprint && p.stamina > 4) { p.sprinting = true; p.stamina = Math.max(0, p.stamina - 0.85); }
        else { p.sprinting = false; p.stamina = Math.min(100, p.stamina + 0.45); }

        const curSpd = p.sprinting ? p.spd * 1.65 : p.spd;
        const mx = (Math.cos(p.dir) * fwd - Math.sin(p.dir) * str) * curSpd;
        const my = (Math.sin(p.dir) * fwd + Math.cos(p.dir) * str) * curSpd;
        if (mx || my) {
            if (canMove(p.x + mx, p.y, 0.22)) p.x += mx;
            if (canMove(p.x, p.y + my, 0.22)) p.y += my;
            p.bob += p.sprinting ? 0.34 : 0.22;
        } else p.bob += 0.05;

        const pxC = Math.floor(p.x), pyC = Math.floor(p.y);
        [{x:1,y:0}, {x:-1,y:0}, {x:0,y:1}, {x:0,y:-1}].forEach(o => {
            const nx = pxC + o.x, ny = pyC + o.y, tile = getTile(nx, ny);
            if (tile === 6) {
                if (hasKeycard) { setTile(nx, ny, 0); playSound('unlock'); toast('РЕШЁТКА ОТКРЫТА!'); }
                else if (toastTime <= 0) toast('ЗАПЕРТО! Найдите Ключ-карту.');
            } else if (tile === 10 && toastTime <= 0) toast('ДВЕРЬ ЗАБЛОКИРОВАНА! Взломайте сейф или включите рубильники.');
            else if (tile === 9 && !safeSolved && Math.hypot(p.x - (nx + 0.5), p.y - (ny + 0.5)) < 1.15) openSafeModal(nx, ny);
        });

        const cell = getTile(pxC, pyC) || 0;
        if (cell === 3) { p.hp = Math.min(100, p.hp + 45); setTile(pxC, pyC, 0); playSound('pickup'); toast('Аптечка (+45% HP)'); }
        else if (cell === 4) { p.ammo += 30; setTile(pxC, pyC, 0); playSound('pickup'); toast('Патроны (+30)'); }
        else if (cell === 5) {
            const cl = CHAPTERS.at(chIdx).clueText;
            if (clues.indexOf(cl) === -1) clues.push(cl);
            p.score += 500; setTile(pxC, pyC, 0); playSound('pickup'); toast('Найдена улика! (+500 фишек)');
        }
        else if (cell === 7) { hasKeycard = true; setTile(pxC, pyC, 0); p.score += 300; playSound('unlock'); toast('ПОДОБРАНА КЛЮЧ-КАРТА!'); }
        else if (cell === 8) {
            setTile(pxC, pyC, 0); switchesActivated++; p.score += 250; playSound('unlock');
            if (switchesActivated >= switchesTotal) {
                for (let y = 0; y < map.length; y++) for (let x = 0; x < map.at(y).length; x++) if (getTile(x, y) === 10) setTile(x, y, 0);
                toast('VIP-ДВЕРЬ ОТКРЫТА!');
            } else toast('РУБИЛЬНИК (' + switchesActivated + '/' + switchesTotal + ')');
        }
        else if (cell === 2) {
            const aliveList = enemies.filter(e => e.alive);
            if (aliveList.length > 0) { if (toastTime <= 0) toast('ЛИФТ ЗАБЛОКИРОВАН! Врагов в зале: ' + aliveList.length); }
            else { setTile(pxC, pyC, 0); playSound('pickup'); exitChapter(); return; }
        }

        for (let i = drops.length - 1; i >= 0; i--) {
            const dr = drops[i];
            if (Math.hypot(p.x - dr.x, p.y - dr.y) < 0.65) {
                if (dr.type === 'ammo') { p.ammo += 15; toast('Патроны (+15)'); }
                else { p.hp = Math.min(100, p.hp + 15); toast('Бинты (+15% HP)'); }
                playSound('pickup'); drops.splice(i, 1);
            }
        }

        slotMachines.forEach(m => { if (m.flash > 0) m.flash--; });
        if (p.shootT > 0) p.shootT--; if (p.reloadT > 0) p.reloadT--;
        if (dmgFlash > 0) dmgFlash--; if (hitMarkerT > 0) hitMarkerT--;
        if (shotFlash > 0) shotFlash--; if (flashScreenT > 0) flashScreenT--;
        if (shakeT > 0) shakeT--; else shakePow = 0;
        recoilY *= 0.72; if (toastTime > 0) toastTime--;
        for (let i = parts.length - 1; i >= 0; i--) { const pt = parts[i]; pt.x += pt.vx; pt.y += pt.vy; if (--pt.life <= 0) parts.splice(i, 1); }

        const mw = map.at(0).length, mh = map.length;
        const remEnemies = enemies.filter(e => e.alive);
        remEnemies.forEach(e => {
            if (e.x < 1.3) e.x = 1.5; if (e.y < 1.3) e.y = 1.5;
            if (e.x > mw - 1.3) e.x = mw - 1.5; if (e.y > mh - 1.3) e.y = mh - 1.5;
            if (remEnemies.length <= 2) { e.alert = true; e.stuckT = (e.stuckT || 0) + 1; }
            if (isSolidTile(getTile(Math.floor(e.x), Math.floor(e.y))) || (remEnemies.length <= 2 && e.stuckT > 180)) {
                for (let ry = 1; ry < mh - 1; ry++) {
                    for (let rx = 1; rx < mw - 1; rx++) {
                        const distToP = Math.hypot(rx + 0.5 - p.x, ry + 0.5 - p.y);
                        if (getTile(rx, ry) === 0 && distToP > 2.5 && distToP < 7.5) {
                            e.x = rx + 0.5; e.y = ry + 0.5; e.stuckT = 0; return;
                        }
                    }
                }
            }
        });

        enemies.forEach(e => {
            if (!e.alive) { if (e.deadT > 0) e.deadT--; return; }
            e.bob += 0.14; if (e.flash > 0) e.flash--;
            if (Math.abs(e.kvx) > 0.004 || Math.abs(e.kvy) > 0.004) {
                if (canMove(e.x + e.kvx, e.y, 0.25)) e.x += e.kvx;
                if (canMove(e.x, e.y + e.kvy, 0.25)) e.y += e.kvy;
                e.kvx *= 0.8; e.kvy *= 0.8;
            }
            if (e.knockdown > 0) { e.knockdown--; return; }
            if (e.stun > 0) { e.stun--; return; }

            if (e.type === 'boss' && e.alert && --e.bossRollCd <= 0) {
                e.bossRollCd = 280;
                const roll = Math.floor(Math.random() * 6) + 1;
                playSound('unlock'); addShake(10, 10);
                if (roll >= 4 && enemies.filter(x => x.alive).length < 5) {
                    enemies.push(createEnemy({ x: 2.5, y: 2.5, hp: 4, type: 'slot' }, 30));
                    showDialogue('ШЕСТИГРАННЫЙ КУБ:', '«Выпало ' + roll + '! Охрана в VIP-ложу!»', 180);
                } else showDialogue('ШЕСТИГРАННЫЙ КУБ:', '«Выпало ' + roll + '! Делайте ваши ставки, Мэлоун!»', 180);
            }

            const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy);
            const inSmoke = hazardZones.some(z => z.type === 'smoke' && (Math.hypot(p.x - z.x, p.y - z.y) < 2.4 || Math.hypot(e.x - z.x, e.y - z.y) < 2.4));
            const sees = !inSmoke && d < 11.5 && hasLOS(e.x, e.y, p.x, p.y);
            if (sees) {
                e.alert = true; e.stuckT = 0;
                if (!e.talked && dlgIndex < dlgQueue.length && dlgTimer <= 0) {
                    e.talked = true; showDialogue(dlgQueue.at(dlgIndex).speaker, dlgQueue.at(dlgIndex).text, 220); dlgIndex++;
                }
            }
            if (e.alert && d < 25) {
                const spd = e.type === 'boss' ? 0.032 : (e.type === 'chip' ? 0.030 : 0.025);
                let vx = 0, vy = 0;
                if (!sees || d > 2.8) { vx += (dx / d) * spd; vy += (dy / d) * spd; }
                if (canMove(e.x + vx, e.y, 0.25)) e.x += vx;
                else if (canMove(e.x, e.y + (dy >= 0 ? spd : -spd), 0.25)) e.y += (dy >= 0 ? spd : -spd);
                if (canMove(e.x, e.y + vy, 0.25)) e.y += vy;
                else if (canMove(e.x + (dx >= 0 ? spd : -spd), e.y, 0.25)) e.x += (dx >= 0 ? spd : -spd);

                if (sees && --e.cd <= 0) {
                    e.cd = e.type === 'boss' ? 34 : (e.type === 'slot' ? 42 : 54);
                    playSound('revolver');
                    if (Math.random() < Math.max(0.40, 0.88 - d * 0.042)) {
                        p.hp -= e.type === 'boss' ? 20 : (e.type === 'chip' ? 16 : 13);
                        dmgFlash = 14; addShake(14, 15); recoilY = -18; playSound('hit');
                        if (p.hp <= 0) {
                            fireHold = false; stopMusic(); gameState = 'END'; hideScreens();
                            $('end-title').textContent = 'СТАВКА ПРОИГРАНА';
                            $('end-text').textContent = 'Шестигранный Куб наблюдает из окна за тем, как охрана уносит вас из зала.';
                            $('btn-retry').classList.remove('hidden'); $('screen-end').classList.remove('hidden');
                        }
                    }
                }
            }
        });

        const aliveEnemies = enemies.filter(e => e.alive).length;
        const totalGrenades = Object.values(p.grenades).reduce((a, b) => a + b, 0);
        $('hud-chapter').textContent = 'ЭТАЖ ' + (chIdx + 1) + '/' + CHAPTERS.length + ' • ' + formatTime(timeLeft);
        $('hud-hp').textContent = 'HP: ' + Math.max(0, p.hp) + '%';
        if ($('hud-stam')) $('hud-stam').textContent = 'ВРАГИ: ' + aliveEnemies + (hasKeycard ? ' • 🔑' : '');
        if ($('hud-grenade')) $('hud-grenade').textContent = 'ГРАН: ' + totalGrenades;
        const st = Arsenal ? Arsenal.WPN_STATS[p.wpn] : { label: 'DESERT EAGLE', max: 7 };
        $('hud-weapon').textContent = st.label + ': ' + (p.mags[p.wpn] || 0) + '/' + st.max + ' (+' + p.ammo + ')';
        $('hud-score').textContent = 'ФИШКИ: ' + p.score;
    }
    function exitChapter() {
        fireHold = false; stopMusic();
        const bonus = Math.round(timeLeft * 5); p.score += bonus;
        const fin = CHAPTERS.at(chIdx), next = chIdx + 1;
        if (next >= CHAPTERS.length) {
            showScene('ФИНАЛ • БОНУС +' + bonus, fin.title, fin.outroSpeaker, fin.outroText, 'ЗАКРЫТЬ ДЕЛО', () => {
                gameState = 'END'; hideScreens(); localStorage.removeItem('razboy2_casino_v3');
                $('end-title').textContent = 'КАЗИНО «ШЕСТАЯ ГРАНЬ» ПАЛО!';
                $('end-text').textContent = 'Шестигранный Куб повержен! Улик: ' + clues.length + '/' + CHAPTERS.length + '. Фишки: ' + p.score;
                $('btn-retry').classList.add('hidden'); $('screen-end').classList.remove('hidden');
            });
        } else {
            chIdx = next; unlocked = Math.max(unlocked, chIdx); save();
            showScene('ИТОГ ЭТАЖА • БОНУС +' + bonus, fin.title, fin.outroSpeaker, fin.outroText, 'ПОДНЯТЬСЯ ВЫШЕ', showIntro);
        }
    }

    function drawItem(sx, sy, sz, t) {
        const s = sz * 0.28; ctx.save(); ctx.translate(sx, sy + sz * 0.22 + Math.sin(tick * 0.08) * sz * 0.03);
        ctx.font = 'bold ' + Math.max(10, Math.floor(s * 0.52)) + 'px Courier New'; ctx.textAlign = 'center';
        if (t === 3 || t === 'med') { ctx.fillStyle = '#fff'; ctx.fillRect(-s, -s, s * 2, s * 2); ctx.fillStyle = '#050505'; ctx.fillText('+HP', 0, 4); }
        else if (t === 4 || t === 'ammo') { ctx.fillStyle = '#050505'; ctx.fillRect(-s, -s, s * 2, s * 2); ctx.fillStyle = '#fff'; ctx.fillText('AMMO', 0, 4); }
        else if (t === 5) { ctx.fillStyle = '#fff'; ctx.fillRect(-s, -s, s * 2, s * 1.6); ctx.fillStyle = '#050505'; ctx.fillText('УЛИКА', 0, 4); }
        else if (t === 7) { ctx.fillStyle = '#fff'; ctx.fillRect(-s, -s * 0.6, s * 2, s * 1.2); ctx.fillStyle = '#050505'; ctx.fillText('КЛЮЧ', 0, 4); }
        else if (t === 8) { ctx.fillStyle = '#050505'; ctx.fillRect(-s * 0.8, -s, s * 1.6, s * 1.8); ctx.fillStyle = '#fff'; ctx.fillText('РЫЧАГ', 0, 0); }
        else if (t === 2) {
            const locked = enemies.some(e => e.alive);
            ctx.fillStyle = locked ? '#050505' : '#fff'; ctx.fillRect(-s * 1.4, -s * 1.6, s * 2.8, s * 1.1);
            ctx.fillStyle = locked ? '#fff' : '#050505'; ctx.fillText(locked ? 'ЗАЧИСТИ!' : 'ЛИФТ', 0, -s * 0.9);
        }
        ctx.restore();
    }

    function render() {
        if (gameState !== 'PLAYING' && gameState !== 'SAFE' && gameState !== 'SHOP') return;
        const ch = CHAPTERS.at(chIdx);
        if (!ch || map.length === 0) return;
        const zBuf = new Array(W);

        ctx.save();
        const sxOff = shakeT > 0 ? (Math.random() - 0.5) * shakePow * 2.1 : 0;
        const syOff = (shakeT > 0 ? (Math.random() - 0.5) * shakePow * 2.1 : 0) + recoilY;
        ctx.translate(W / 2 + sxOff, H / 2 + syOff);
        ctx.scale(1.03, 1.03);
        ctx.translate(-W / 2, -H / 2);

        ctx.fillStyle = ch.ceilColor || '#101010'; ctx.fillRect(0, 0, W, H / 2);
        ctx.fillStyle = ch.floorColor || '#222222'; ctx.fillRect(0, H / 2, W, H / 2);

        let prevKey = '';
        for (let x = 0; x < W; x++) {
            const ra = (p.dir - p.fov / 2) + (x / W) * p.fov, ex = Math.cos(ra), ey = Math.sin(ra);
            let d = 0, hit = false, hitTile = 1, texX = 0, variant = 0, cKey = '';
            while (!hit && d < 18) {
                d += 0.035; const tx = Math.floor(p.x + ex * d), ty = Math.floor(p.y + ey * d);
                const tVal = getTile(tx, ty);
                if (tVal === undefined) { hit = true; d = 18; }
                else if (isWallRayTile(tVal) || tVal === 9) {
                    hit = true; hitTile = tVal;
                    const hx = p.x + ex * d, hy = p.y + ey * d;
                    variant = (tx + ty) % 3 === 0 ? 1 : 0;
                    const wallW = (Art && Art.getWallTex) ? Art.getWallTex(ch.wallStyle, variant).width : 128;
                    texX = Math.floor(((hx + hy) % 1) * wallW); cKey = tx + '_' + ty;
                }
            }
            const cd = d * Math.cos(ra - p.dir); zBuf.splice(x, 1, cd);
            const wh = H / cd, floorY = (H + wh) / 2, ceil = floorY - wh;

            if (hitTile === 6) {
                ctx.fillStyle = '#111'; ctx.fillRect(x, ceil, 1, wh);
                if (texX % 18 < 6) { ctx.fillStyle = '#fff'; ctx.fillRect(x, ceil, 1, wh); }
            } else if (hitTile === 10) {
                ctx.fillStyle = (texX % 32 < 16) ? '#222' : '#ddd'; ctx.fillRect(x, ceil, 1, wh);
            } else if (hitTile === 9) {
                ctx.fillStyle = '#0d0d0d'; ctx.fillRect(x, ceil, 1, wh);
                if (texX > 36 && texX < 92) { ctx.fillStyle = '#fff'; ctx.fillRect(x, floorY - wh * 0.72, 1, wh * 0.44); }
            } else if (hitTile === 11 && Art && Art.getWallTex) {
                const winTex = Art.getWallTex('vip_window', 0);
                ctx.drawImage(winTex, Math.min(winTex.width - 1, Math.max(0, texX)), 0, 1, winTex.height, x, ceil, 1, wh);
            } else if (hitTile === 12 && Art && Art.getWallTex) {
                const elevTex = Art.getWallTex('vip_elevator', 0);
                ctx.drawImage(elevTex, Math.min(elevTex.width - 1, Math.max(0, texX)), 0, 1, elevTex.height, x, ceil, 1, wh);
            } else if (Art && Art.getWallTex) {
                const wallTex = Art.getWallTex(ch.wallStyle, variant);
                ctx.drawImage(wallTex, Math.min(wallTex.width - 1, Math.max(0, texX)), 0, 1, wallTex.height, x, ceil, 1, wh);
            }
            ctx.fillStyle = 'rgba(0,0,0,' + Math.min(0.82, cd * 0.05) + ')'; ctx.fillRect(x, ceil, 1, wh);
            if (cKey !== prevKey && x > 0) { ctx.fillStyle = '#050505'; ctx.fillRect(x - 1, ceil, 3, wh); }
            prevKey = cKey;
        }
        const sp = [];
        enemies.forEach(e => { if (e.alive || e.deadT > 0) sp.push({ t: 'e', o: e, x: e.x, y: e.y }); });
        slotMachines.forEach(m => sp.push({ t: 'm', o: m, x: m.x, y: m.y }));
        drops.forEach(dr => sp.push({ t: 'i', it: dr.type, x: dr.x, y: dr.y }));
        activeGrenades.forEach(gr => sp.push({ t: 'g', o: gr, x: gr.x, y: gr.y }));
        hazardZones.forEach(hz => sp.push({ t: 'z', o: hz, x: hz.x, y: hz.y }));
        for (let y = 0; y < map.length; y++) for (let x = 0; x < map.at(y).length; x++) {
            const v = getTile(x, y); if ((v >= 2 && v <= 5) || v === 7 || v === 8) sp.push({ t: 'i', it: v, x: x + 0.5, y: y + 0.5 });
        }
        sp.forEach(s => s.d = Math.hypot(s.x - p.x, s.y - p.y));
        sp.sort((a, b) => b.d - a.d);

        sp.forEach(s => {
            let a = Math.atan2(s.y - p.y, s.x - p.x) - p.dir;
            while (a < -Math.PI) a += Math.PI * 2; while (a > Math.PI) a -= Math.PI * 2;
            if (Math.abs(a) < p.fov * 0.75) {
                const sx = (0.5 + a / p.fov) * W, col = Math.floor(sx);
                if (col >= 0 && col < W && zBuf.at(col) > s.d) {
                    if (s.t === 'e' && Art && Art.drawCardEnemy) Art.drawCardEnemy(ctx, sx, H / 2, H / s.d, s.o);
                    else if (s.t === 'm' && Art && Art.drawSlotMachine) Art.drawSlotMachine(ctx, sx, H / 2, H / s.d, s.o);
                    else if (s.t === 'g' && Art && Art.drawGrenadeEntity) Art.drawGrenadeEntity(ctx, sx, H / 2, H / s.d, s.o, tick);
                    else if (s.t === 'z' && Art && Art.drawHazardZone) Art.drawHazardZone(ctx, sx, H / 2, H / s.d, s.o, tick);
                    else if (s.t === 'i') drawItem(sx, H / 2, H / s.d, s.it);
                }
            }
        });

        ctx.fillStyle = '#fff'; parts.forEach(pt => ctx.fillRect(pt.x, pt.y, 4, 4));
        const spread = 5 + recoilY * 0.65;
        ctx.strokeStyle = '#fff'; ctx.lineWidth = hitMarkerT > 0 ? 3 : 2;
        ctx.beginPath();
        ctx.moveTo(W / 2 - spread - 7, H / 2); ctx.lineTo(W / 2 - spread, H / 2);
        ctx.moveTo(W / 2 + spread, H / 2); ctx.lineTo(W / 2 + spread + 7, H / 2);
        ctx.moveTo(W / 2, H / 2 - spread - 7); ctx.lineTo(W / 2, H / 2 - spread);
        ctx.moveTo(W / 2, H / 2 + spread); ctx.lineTo(W / 2, H / 2 + spread + 7);
        ctx.stroke();

        if (Art && Art.drawHeroHands) Art.drawHeroHands(ctx, W, H, p);
        if (shotFlash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + (shotFlash * 0.045) + ')'; ctx.fillRect(0, 0, W, H); }
        if (flashScreenT > 0) { ctx.fillStyle = 'rgba(255,255,255,' + Math.min(0.92, flashScreenT * 0.06) + ')'; ctx.fillRect(0, 0, W, H); }
        if (dmgFlash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + (dmgFlash * 0.055) + ')'; ctx.fillRect(0, 0, W, H); }
        ctx.restore();

        if (map.length > 0) {
            const rScale = 6, rX = 14, rY = 46, mw = map.at(0).length, mh = map.length;
            ctx.fillStyle = 'rgba(5,5,5,0.82)'; ctx.fillRect(rX - 2, rY - 2, mw * rScale + 4, mh * rScale + 4);
            ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.strokeRect(rX - 2, rY - 2, mw * rScale + 4, mh * rScale + 4);
            for (let my = 0; my < mh; my++) for (let mx = 0; mx < mw; mx++) {
                const cv = getTile(mx, my);
                if (isSolidTile(cv) || cv === 9) { ctx.fillStyle = cv === 11 ? '#aaa' : (cv === 13 ? '#ddd' : '#555'); ctx.fillRect(rX + mx * rScale, rY + my * rScale, rScale, rScale); }
                else if (cv === 2) { ctx.fillStyle = '#fff'; ctx.fillRect(rX + mx * rScale, rY + my * rScale, rScale, rScale); }
            }
            enemies.forEach(e => { if (e.alive) { ctx.fillStyle = (tick % 16 < 8) ? '#fff' : '#666'; ctx.beginPath(); ctx.arc(rX + e.x * rScale, rY + e.y * rScale, 2.6, 0, Math.PI * 2); ctx.fill(); } });
            ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(rX + p.x * rScale, rY + p.y * rScale, 3, 0, Math.PI * 2); ctx.fill();
        }

        if (toastTime > 0) {
            ctx.fillStyle = 'rgba(5,5,5,0.9)'; ctx.fillRect(W / 2 - 235, 48, 470, 28);
            ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.strokeRect(W / 2 - 235, 48, 470, 28);
            ctx.fillStyle = '#fff'; ctx.font = 'bold 12px "Courier New"'; ctx.textAlign = 'center'; ctx.fillText(toastMsg, W / 2, 66); ctx.textAlign = 'left';
        }
    }

    const loop = () => { if (gameState === 'SCENE') renderSceneAnim(); update(); render(); requestAnimationFrame(loop); };
    updateMenu(); loop();
});
