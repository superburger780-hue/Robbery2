window.GameArt = (function () {
    function inkLine(g, x1, y1, x2, y2, w, col) {
        g.strokeStyle = col || '#050505';
        g.lineWidth = w || 2;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(x1, y1);
        g.lineTo(x2, y2);
        g.stroke();
    }

    const WALL_FILES = {
        casino_main:  { src: 'wall_casino_main.png',  cropBottom: 0.0 },
        vip_window:   { src: 'wall_vip_window.png',   cropBottom: 0.0 },
        control_room: { src: 'wall_control_room.png', cropBottom: 0.0 },
        chip_vault:   { src: 'wall_chip_vault.png',   cropBottom: 0.0 },
        vip_elevator: { src: 'wall_vip_elevator.png', cropBottom: 0.08 }
    };
    const WALL_IMGS = {};

    Object.keys(WALL_FILES).forEach(st => {
        const cfg = WALL_FILES[st];
        const img = new Image();
        img.src = cfg.src;
        img.onload = () => {
            const c = document.createElement('canvas');
            c.width = 256;
            c.height = 256;
            const g = c.getContext('2d');
            const srcH = Math.floor(img.height * (1 - cfg.cropBottom));
            g.drawImage(img, 0, 0, img.width, srcH, 0, 0, c.width, c.height);
            WALL_IMGS[st] = c;
        };
    });

    const TEX = {};
    function getWallTex(style, variant) {
        if (WALL_IMGS[style]) return WALL_IMGS[style];
        const key = (style || 'casino_main') + '_' + variant;
        if (TEX[key]) return TEX[key];
        const c = document.createElement('canvas');
        c.width = 128; c.height = 128;
        const g = c.getContext('2d');
        g.fillStyle = '#262626'; g.fillRect(0, 0, 128, 128);
        for (let y = 0; y < 128; y += 16) inkLine(g, 0, y, 128, y, 2, '#555');
        for (let x = 0; x < 128; x += 32) inkLine(g, x, 0, x, 128, 2, '#555');
        TEX[key] = c;
        return c;
    }

    const SPRITES = {};
    const SPRITE_FILES = {
        ak47:         'gun_ak.png',
        revolver:     'gun_rev.png',
        bat:          'bat.png',
        punch:        'punch.png',
        kick:         'kick.png',
        deagle:       'gun_deagle.png',
        rifle:        'gun_rifle.png',
        sniper:       'gun_sniper.png',
        enemy_slot:   'enemy_slot.png',
        enemy_chip:   'enemy_chip.png',
        enemy_sniper: 'enemy_sniper.png',
        enemy_boss:   'boss_cube.png',
        slot_machine: 'slot_machine.png'
    };

    function chromaKeyImage(img) {
        const c = document.createElement('canvas');
        c.width = img.naturalWidth || img.width;
        c.height = img.naturalHeight || img.height;
        const g = c.getContext('2d');
        g.drawImage(img, 0, 0);
        const id = g.getImageData(0, 0, c.width, c.height);
        const d = id.data;
        for (let i = 0; i < d.length; i += 4) {
            const r = d[i], gr = d[i + 1], b = d[i + 2];
            const greenness = gr - Math.max(r, b);
            if (gr > 85 && greenness > 26) {
                if (greenness > 58) d[i + 3] = 0;
                else {
                    const alpha = Math.max(0, 1 - (greenness - 26) / 32);
                    d[i + 3] = Math.round(d[i + 3] * alpha);
                    const avg = Math.round((r + b) * 0.5);
                    d[i] = avg; d[i + 1] = avg; d[i + 2] = avg;
                }
            } else if (greenness > 8) {
                const desat = Math.round(r * 0.35 + gr * 0.45 + b * 0.2);
                d[i] = desat; d[i + 1] = desat; d[i + 2] = desat;
            }
        }
        g.putImageData(id, 0, 0);
        return c;
    }

    Object.keys(SPRITE_FILES).forEach(key => {
        const img = new Image();
        img.src = SPRITE_FILES[key];
        img.onload = () => {
            try { SPRITES[key] = chromaKeyImage(img); } catch (e) { SPRITES[key] = img; }
        };
    });

    function drawSlotMachine(ctx, sx, sy, sz, m) {
        ctx.save();
        ctx.translate(sx, sy);
        if (m && m.flash > 0) ctx.filter = 'invert(100%)';

        ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
        ctx.beginPath();
        ctx.ellipse(0, sz * 0.46, sz * 0.32, sz * 0.08, 0, 0, Math.PI * 2);
        ctx.fill();

        if (SPRITES.slot_machine) {
            const sprH = sz * 0.92, sprW = sprH * 0.85;
            ctx.drawImage(SPRITES.slot_machine, -sprW * 0.5, -sz * 0.44, sprW, sprH);
            ctx.restore();
            return;
        }

        const w = sz * 0.48, h = sz * 0.82, top = -sz * 0.36;
        ink(ctx, Math.max(2, sz * 0.015));

        ctx.fillStyle = '#888'; ctx.fillRect(w * 0.5, top + h * 0.28, w * 0.14, h * 0.08);
        ctx.fillStyle = '#cfcfcf'; ctx.fillRect(w * 0.58, top + h * 0.08, w * 0.07, h * 0.25);
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(w * 0.615, top + h * 0.06, w * 0.085, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

        ctx.fillStyle = '#222'; ctx.fillRect(-w * 0.46, top + h * 0.58, w * 0.92, h * 0.42); ctx.strokeRect(-w * 0.46, top + h * 0.58, w * 0.92, h * 0.42);

        ctx.fillStyle = '#dcdcdc';
        ctx.beginPath();
        ctx.moveTo(-w * 0.5, top + h * 0.58);
        ctx.lineTo(-w * 0.5, top + h * 0.16);
        ctx.quadraticCurveTo(-w * 0.5, top, 0, top);
        ctx.quadraticCurveTo(w * 0.5, top, w * 0.5, top + h * 0.16);
        ctx.lineTo(w * 0.5, top + h * 0.58);
        ctx.closePath(); ctx.fill(); ctx.stroke();

        ctx.fillStyle = '#111'; ctx.fillRect(-w * 0.34, top + h * 0.09, w * 0.68, h * 0.11);
        ctx.fillStyle = '#fff'; ctx.font = 'bold ' + Math.max(8, Math.floor(w * 0.17)) + 'px Courier New'; ctx.textAlign = 'center';
        ctx.fillText(m && m.broken ? 'ERROR' : 'JACKPOT', 0, top + h * 0.17);

        ctx.fillStyle = '#fff'; ctx.fillRect(-w * 0.38, top + h * 0.24, w * 0.76, h * 0.20); ctx.strokeRect(-w * 0.38, top + h * 0.24, w * 0.76, h * 0.20);
        ctx.fillStyle = '#050505'; ctx.font = 'bold ' + Math.max(10, Math.floor(w * 0.23)) + 'px Courier New';
        ctx.fillText(m && m.broken ? 'X  X  X' : '7  7  7', 0, top + h * 0.38);

        ctx.restore();
    }
    function drawCardEnemy(ctx, sx, sy, sz, e) {
        const dead = !e.alive && e.deadT > 0, dp = dead ? (25 - e.deadT) / 25 : 0;
        const knocked = e.alive && e.knockdown > 0;
        const b = dead ? -dp * sz * 0.6 : (knocked ? sz * 0.48 : Math.sin(e.bob) * sz * 0.05);
        const sc = e.type === 'boss' ? 1.28 : (e.type === 'chip' ? 1.16 : 1.02);

        const cardSprite = SPRITES['enemy_' + e.type] || SPRITES.enemy_slot;
        if (cardSprite) {
            ctx.save();
            ctx.translate(sx, sy + b);
            if (dead) { ctx.rotate(dp * Math.PI * 0.5); ctx.globalAlpha = 1 - dp; }
            else if (knocked) { ctx.rotate(Math.PI * 0.48); }
            else if (e.stun > 0) { ctx.rotate(Math.sin(e.stun * 1.4) * 0.18); }
            if (e.flash) ctx.filter = 'invert(100%)';
            const sprSize = sz * 1.08 * sc;
            ctx.drawImage(cardSprite, -sprSize * 0.5, -sprSize * 0.42, sprSize, sprSize);
            ctx.restore();
            return;
        }

        const cw = sz * 0.48 * sc, ch = sz * 0.70 * sc;
        ctx.save();
        ctx.translate(sx, sy + b);
        ctx.fillStyle = e.flash ? '#050505' : '#f7f7f7';
        ctx.strokeStyle = e.flash ? '#fff' : '#050505';
        ctx.lineWidth = 3;
        ctx.fillRect(-cw / 2, -ch * 0.38, cw, ch * 0.82);
        ctx.strokeRect(-cw / 2, -ch * 0.38, cw, ch * 0.82);
        ctx.fillStyle = '#050505'; ctx.font = 'bold 16px Courier New'; ctx.textAlign = 'center';
        ctx.fillText(e.type === 'boss' ? '⚄' : (e.type === 'chip' ? '●' : '777'), 0, ch * 0.15);
        ctx.restore();
    }

    function drawGrenadeEntity(ctx, sx, sy, sz, g, tick) {
        const s = Math.max(6, sz * 0.14);
        ctx.save();
        ctx.translate(sx, sy + sz * 0.28 - Math.abs(Math.sin(tick * 0.25)) * sz * 0.08);
        ctx.rotate(tick * 0.22);
        ink(ctx, 2.5);
        if (g.type === 'molotov') {
            ctx.fillStyle = '#dcdcdc';
            ctx.fillRect(-s * 0.45, -s * 0.9, s * 0.9, s * 1.5);
            ctx.strokeRect(-s * 0.45, -s * 0.9, s * 0.9, s * 1.5);
            ctx.fillStyle = '#ffffff';
            ctx.beginPath(); ctx.arc(0, -s * 1.15, s * 0.4, 0, Math.PI * 2); ctx.fill();
        } else {
            ctx.fillStyle = g.type === 'flash' ? '#ffffff' : (g.type === 'smoke' ? '#999999' : '#222222');
            ctx.beginPath(); ctx.arc(0, 0, s * 0.75, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
        ctx.restore();
    }

    function drawHazardZone(ctx, sx, sy, sz, z, tick) {
        const rad = sz * 0.85;
        ctx.save();
        ctx.translate(sx, sy + sz * 0.25);
        if (z.type === 'smoke') {
            ctx.globalAlpha = Math.min(0.82, z.life / 90);
            for (let i = 0; i < 6; i++) {
                const ox = Math.sin(tick * 0.03 + i * 1.7) * rad * 0.55;
                const oy = -Math.abs(Math.cos(tick * 0.025 + i * 1.3)) * rad * 0.45;
                const r = rad * (0.38 + (i % 3) * 0.12);
                ctx.fillStyle = i % 2 === 0 ? '#e6e6e6' : '#bdbdbd';
                ink(ctx, 2);
                ctx.beginPath(); ctx.arc(ox, oy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            }
        } else if (z.type === 'fire') {
            ctx.globalAlpha = Math.min(0.9, z.life / 60);
            for (let i = 0; i < 7; i++) {
                const fx = ((i - 3) / 3.5) * rad * 0.75;
                const fh = rad * (0.28 + Math.abs(Math.sin(tick * 0.25 + i)) * 0.35);
                ctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#cccccc';
                ink(ctx, 2);
                ctx.beginPath();
                ctx.moveTo(fx - rad * 0.16, rad * 0.2);
                ctx.lineTo(fx, rad * 0.2 - fh);
                ctx.lineTo(fx + rad * 0.16, rad * 0.2);
                ctx.closePath();
                ctx.fill(); ctx.stroke();
            }
        }
        ctx.restore();
    }

    let lastShootT = 0;
    const shells = [], smokePuffs = [];

    function ink(ctx, w) {
        ctx.strokeStyle = '#050505'; ctx.lineWidth = w || 5;
        ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    }

    function updateFX(ctx) {
        for (let i = shells.length - 1; i >= 0; i--) {
            const s = shells[i];
            s.x += s.vx; s.y += s.vy; s.vy += 1.05; s.rot += s.vrot; s.life--;
            if (s.life <= 0) { shells.splice(i, 1); continue; }
            ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.rot); ink(ctx, 4);
            ctx.fillStyle = '#ececec'; ctx.fillRect(-13, -5, 26, 10); ctx.strokeRect(-13, -5, 26, 10);
            ctx.restore();
        }
        for (let i = smokePuffs.length - 1; i >= 0; i--) {
            const m = smokePuffs[i];
            m.x += m.vx; m.y += m.vy; m.r += 0.85; m.life--;
            if (m.life <= 0) { smokePuffs.splice(i, 1); continue; }
            ctx.save(); ctx.globalAlpha = Math.min(0.8, m.life / 16); ink(ctx, 3);
            ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            ctx.restore();
        }
    }

    function drawMuzzleFlash(ctx, x, y, scale, rot) {
        ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(scale, scale);
        ctx.fillStyle = '#ffffff'; ink(ctx, 4.5); ctx.beginPath();
        for (let i = 0; i < 14; i++) {
            const r = i % 2 === 0 ? 72 : 20, a = (i * Math.PI) / 7;
            if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
            else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
    }

    function drawHeroHands(ctx, W, H, p) {
        if (p.shootT > lastShootT && p.wpn !== 'bat') {
            const isLeftHold = (p.wpn === 'ak47' || p.wpn === 'deagle');
            shells.push({ x: isLeftHold ? W * 0.45 : W * 0.68, y: isLeftHold ? H * 0.65 : H * 0.70, vx: 4 + Math.random() * 4, vy: -11, rot: 1, vrot: 0.3, life: 24 });
            smokePuffs.push({ x: isLeftHold ? W * 0.62 : W * 0.56, y: isLeftHold ? H * 0.44 : H * 0.56, vx: 0, vy: -2.5, r: 14, life: 16 });
        }
        lastShootT = p.shootT;
        updateFX(ctx);

        if (p.kickT > 0 && SPRITES.kick) {
            const prog = Math.sin((p.kickT / 18) * Math.PI), size = H * (0.76 + prog * 0.24);
            ctx.save(); ctx.translate(W * 0.34 + prog * 75, H + 115 - prog * 130); ctx.rotate(-0.22 + prog * 0.24);
            ctx.drawImage(SPRITES.kick, -size * 0.35, -size * 0.92, size, size); ctx.restore();
        }
        if (p.punchT > 0 && SPRITES.punch) {
            const prog = Math.sin((p.punchT / 16) * Math.PI), size = H * (0.72 + prog * 0.28);
            ctx.save(); ctx.translate(W * 0.56 - prog * 65, H + 115 - prog * 135); ctx.rotate(0.28 - prog * 0.32);
            ctx.drawImage(SPRITES.punch, -size * 0.52, -size * 0.95, size, size); ctx.restore();
            if (p.punchT > 4) return;
        }

        const steppedBob = Math.floor(p.bob * 2.5) / 2.5;
        const bx = Math.cos(steppedBob) * 10, by = Math.abs(Math.sin(steppedBob)) * 7;
        const rel = p.reloadT > 0 ? Math.sin((p.reloadT / 22) * Math.PI) : 0;

        if (p.wpn === 'bat' && SPRITES.bat) {
            const swing = p.shootT > 0 ? Math.sin((p.shootT / 18) * Math.PI) : 0, size = H * 0.78;
            ctx.save(); ctx.translate(W * 0.66 + bx - swing * 175, H + 48 + by + swing * 20); ctx.rotate(0.10 - swing * 0.95);
            ctx.drawImage(SPRITES.bat, -size * 0.5, -size * 0.96, size, size); ctx.restore();
        } else if (p.wpn === 'revolver' && SPRITES.revolver) {
            const shot = p.shootT > 0 ? Math.pow(Math.sin((p.shootT / 15) * Math.PI), 0.65) : 0, size = H * 0.75;
            ctx.save(); ctx.translate(W * 0.70 + bx + shot * 22, H + 54 + by + shot * 26 + rel * 85); ctx.rotate(shot * 0.22 - rel * 0.42);
            if (p.shootT > 9) drawMuzzleFlash(ctx, -size * 0.29, -size * 0.76, 0.85, p.shootT * 0.4);
            ctx.drawImage(SPRITES.revolver, -size * 0.5, -size * 0.96, size, size); ctx.restore();
        } else if (p.wpn === 'ak47' && SPRITES.ak47) {
            const shot = p.shootT > 0 ? Math.sin((p.shootT / 6) * Math.PI) : 0, size = H * 0.80;
            ctx.save(); ctx.translate(W * 0.34 + bx - shot * 18, H + 56 + by + shot * 18 + rel * 95); ctx.rotate(-shot * 0.10 + rel * 0.45);
            if (p.shootT > 2) drawMuzzleFlash(ctx, size * 0.37, -size * 0.84, 0.95, p.shootT * 0.6);
            ctx.drawImage(SPRITES.ak47, -size * 0.5, -size * 0.96, size, size); ctx.restore();
        } else {
            const spr = SPRITES[p.wpn];
            const maxCd = p.wpn === 'sniper' ? 32 : (p.wpn === 'rifle' ? 26 : 18);
            const shot = p.shootT > 0 ? Math.pow(Math.sin((p.shootT / maxCd) * Math.PI), 0.7) : 0;
            const size = H * 0.78;
            const isLeftSide = (p.wpn === 'deagle');
            ctx.save();
            ctx.translate(
                (isLeftSide ? W * 0.34 : W * 0.68) + bx + (isLeftSide ? -shot * 20 : shot * 24),
                H + 54 + by + shot * 28 + rel * 90
            );
            ctx.rotate(isLeftSide ? (-shot * 0.20 + rel * 0.42) : (shot * 0.22 - rel * 0.42));
            if (p.shootT > maxCd - 6) {
                drawMuzzleFlash(ctx, isLeftSide ? size * 0.28 : -size * 0.28, -size * 0.78, 1.1, p.shootT * 0.4);
            }
            if (spr) ctx.drawImage(spr, -size * 0.5, -size * 0.96, size, size);
            ctx.restore();
        }
    }

    return { getWallTex, drawCardEnemy, drawSlotMachine, drawHeroHands, drawGrenadeEntity, drawHazardZone };
})();
