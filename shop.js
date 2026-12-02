window.GameArsenal = (function () {
    const SHOP_CATALOG = [
        { id: 'ak47',      type: 'wpn',     name: 'ТОММИ-ГАН / АВТОМАТ',  price: 1000, desc: '30 патр., скорострельный огонь очередями' },
        { id: 'deagle',    type: 'wpn',     name: 'DESERT EAGLE',         price: 1300, desc: 'Мощный пистолет (7 патр., высокий урон)' },
        { id: 'rifle',     type: 'wpn',     name: 'ВИНТОВКА',             price: 2200, desc: '5 патр., пробивает врагов насквозь' },
        { id: 'sniper',    type: 'wpn',     name: 'СНАЙПЕРСКАЯ ВИНТОВКА', price: 3000, desc: '5 патр., ваншот обычных врагов' },
        { id: 'frag',      type: 'grenade', name: 'ОСКОЛОЧНАЯ ГРАНАТА',   price: 450,  desc: 'Мощный взрыв по площади' },
        { id: 'flash',     type: 'grenade', name: 'ФЛЕШ-ГРАНАТА',         price: 400,  desc: 'Ослепляет и оглушает всех врагов' },
        { id: 'smoke',     type: 'grenade', name: 'ДЫМОВАЯ ГРАНАТА',      price: 350,  desc: 'Скрывает детектива в облаке дыма' },
        { id: 'molotov',   type: 'grenade', name: 'КОКТЕЙЛЬ МОЛОТОВА',    price: 500,  desc: 'Оставляет лужу огня на полу' },
        { id: 'ammo_pack', type: 'ammo',    name: 'ЯЩИК ПАТРОНОВ (+60)',  price: 300,  desc: 'Пополняет общий боезапас' }
    ];

    const WPN_STATS = {
        revolver: { max: 6,  cd: 15, cone: 0.14, dmg: 3.0,  auto: false, label: 'РЕВОЛЬВЕР' },
        ak47:     { max: 30, cd: 6,  cone: 0.21, dmg: 1.5,  auto: true,  label: 'АВТОМАТ' },
        deagle:   { max: 7,  cd: 18, cone: 0.13, dmg: 5.0,  auto: false, label: 'DESERT EAGLE' },
        rifle:    { max: 5,  cd: 26, cone: 0.09, dmg: 7.0,  auto: false, label: 'ВИНТОВКА', pierce: true },
        sniper:   { max: 5,  cd: 32, cone: 0.06, dmg: 12.0, auto: false, label: 'СНАЙПЕРКА' }
    };

    const GREN_NAMES = { frag: 'ОСКОЛОЧНАЯ', flash: 'ФЛЕШ', smoke: 'ДЫМОВАЯ', molotov: 'МОЛОТОВ' };

    function renderShop(ctxObj) {
        const { p, $, playSound, save, updateMenu } = ctxObj;
        if ($('shop-balance')) $('shop-balance').textContent = 'ВАШИ ФИШКИ: ' + p.score;
        const box = $('shop-items');
        if (!box) return;
        box.innerHTML = '';
        SHOP_CATALOG.forEach(item => {
            const owned = item.type === 'wpn' && p.ownedWpns.includes(item.id);
            const count = item.type === 'grenade' ? (p.grenades[item.id] || 0) : 0;
            const div = document.createElement('div');
            div.style.cssText = 'border:1px solid #777; padding:8px; background:#0b0b0b; display:flex; flex-direction:column; justify-content:space-between;';
            div.innerHTML = '<div><b>' + item.name + '</b>' + (item.type === 'grenade' ? ' (В наличии: ' + count + ')' : '') + '<br><span style="font-size:11px; color:#bbb;">' + item.desc + '</span></div>';
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'btn';
            btn.style.marginTop = '6px';
            btn.textContent = owned ? 'КУПЛЕНО' : 'КУПИТЬ (' + item.price + ')';
            btn.disabled = owned || p.score < item.price;
            btn.onclick = () => {
                if (p.score < item.price) return;
                p.score -= item.price;
                if (item.type === 'wpn') {
                    if (!p.ownedWpns.includes(item.id)) p.ownedWpns.push(item.id);
                    p.wpn = item.id;
                    p.mags[item.id] = WPN_STATS[item.id].max;
                } else if (item.type === 'grenade') {
                    p.grenades[item.id] = (p.grenades[item.id] || 0) + 1;
                    p.curGrenade = item.id;
                } else if (item.type === 'ammo') {
                    p.ammo += 60;
                }
                playSound('pickup');
                save();
                updateMenu();
                renderShop(ctxObj);
            };
            div.appendChild(btn);
            box.appendChild(div);
        });
    }

    function cycleGrenade(p, toast) {
        const t = ['frag', 'flash', 'smoke', 'molotov'];
        p.curGrenade = t[(t.indexOf(p.curGrenade) + 1) % t.length];
        toast('ГРАНАТА: ' + GREN_NAMES[p.curGrenade] + ' (' + (p.grenades[p.curGrenade] || 0) + ')');
    }

    function throwGrenade(p, activeGrenades, toast) {
        const t = ['frag', 'flash', 'smoke', 'molotov'];
        let gType = p.curGrenade;
        if ((p.grenades[gType] || 0) <= 0) {
            gType = t.find(k => (p.grenades[k] || 0) > 0);
            if (!gType) return toast('НЕТ ГРАНАТ! Купите в АРСЕНАЛЕ.');
            p.curGrenade = gType;
        }
        p.grenades[gType]--;
        activeGrenades.push({
            x: p.x + Math.cos(p.dir) * 0.4,
            y: p.y + Math.sin(p.dir) * 0.4,
            vx: Math.cos(p.dir) * 0.16,
            vy: Math.sin(p.dir) * 0.16,
            type: gType,
            timer: 55
        });
        toast('БРОСОК: ' + GREN_NAMES[gType]);
    }

    function updateGrenadesAndZones(ctxObj) {
        const { p, enemies, activeGrenades, hazardZones, canMove, playSound, addShake, damageEnemy, toast, tick } = ctxObj;
        for (let i = activeGrenades.length - 1; i >= 0; i--) {
            const g = activeGrenades[i];
            if (canMove(g.x + g.vx, g.y, 0.15)) g.x += g.vx; else g.vx *= -0.5;
            if (canMove(g.x, g.y + g.vy, 0.15)) g.y += g.vy; else g.vy *= -0.5;
            g.vx *= 0.94; g.vy *= 0.94;
            if (--g.timer <= 0 || (g.type === 'molotov' && Math.hypot(g.vx, g.vy) < 0.02)) {
                if (g.type === 'frag') {
                    addShake(16, 16);
                    playSound('revolver');
                    enemies.forEach(e => {
                        if (e.alive && Math.hypot(e.x - g.x, e.y - g.y) <= 3.6) {
                            e.flash = 8; e.alert = true; e.knockdown = e.type === 'boss' ? 40 : 110;
                            damageEnemy(e, 10);
                        }
                    });
                } else if (g.type === 'flash') {
                    ctxObj.triggerFlash();
                    playSound('unlock');
                    enemies.forEach(e => { if (e.alive && Math.hypot(e.x - g.x, e.y - g.y) < 5.5) e.stun = 220; });
                    toast('ВРАГИ ОСЛЕПЛЕНЫ!');
                } else if (g.type === 'smoke') {
                    hazardZones.push({ x: g.x, y: g.y, type: 'smoke', life: 480 });
                    toast('ДЫМОВАЯ ЗАВЕСА!');
                } else if (g.type === 'molotov') {
                    hazardZones.push({ x: g.x, y: g.y, type: 'fire', life: 360 });
                    playSound('revolver');
                }
                activeGrenades.splice(i, 1);
            }
        }
        for (let i = hazardZones.length - 1; i >= 0; i--) {
            const z = hazardZones[i];
            if (z.type === 'fire' && tick % 15 === 0) {
                enemies.forEach(e => { if (e.alive && Math.hypot(e.x - z.x, e.y - z.y) < 2.2) { e.flash = 4; e.alert = true; damageEnemy(e, 1.5); } });
            }
            if (--z.life <= 0) hazardZones.splice(i, 1);
        }
    }

    function switchWpn(p, playSound, toast) {
        const arsenal = p.ownedWpns;
        p.wpn = arsenal[(arsenal.indexOf(p.wpn) + 1) % arsenal.length];
        playSound('reload');
        toast(p.wpn === 'bat' ? 'БЕЙСБОЛЬНАЯ БИТА' : WPN_STATS[p.wpn].label);
    }

    function reload(p, playSound, toast) {
        if (p.wpn === 'bat' || p.reloadT > 0) return;
        const st = WPN_STATS[p.wpn];
        const cur = p.mags[p.wpn] || 0, need = st.max - cur;
        if (need <= 0 || p.ammo <= 0) return;
        const take = Math.min(need, p.ammo);
        p.mags[p.wpn] = cur + take;
        p.ammo -= take; p.reloadT = 22; playSound('reload'); toast('Перезарядка...');
    }

    return { SHOP_CATALOG, WPN_STATS, renderShop, cycleGrenade, throwGrenade, updateGrenadesAndZones, switchWpn, reload };
})();
