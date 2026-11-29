const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { REST, DefaultRestOptions } = require('@discordjs/rest');

function phanTichNoiDungEnv(noiDung) {
    const ketQua = {};
    if (!noiDung) return ketQua;
    for (const dongGoc of String(noiDung).split(/\r?\n/)) {
        const dong = dongGoc.trim();
        if (!dong || dong.startsWith('#')) continue;
        const viTriBang = dong.indexOf('=');
        if (viTriBang <= 0) continue;
        const khoa = dong.slice(0, viTriBang).trim().replace(/^export\s+/, '');
        let giaTri = dong.slice(viTriBang + 1).trim();
        if (
            (giaTri.startsWith('"') && giaTri.endsWith('"')) ||
            (giaTri.startsWith("'") && giaTri.endsWith("'"))
        ) {
            giaTri = giaTri.slice(1, -1);
        }
        ketQua[khoa] = giaTri;
    }
    return ketQua;
}

function napEnv(duongDan = path.join(__dirname, '.env')) {
    let noiDung;
    try {
        noiDung = fs.readFileSync(duongDan, 'utf8');
    } catch {
        return {};
    }
    const bien = phanTichNoiDungEnv(noiDung);
    for (const [khoa, giaTri] of Object.entries(bien)) {
        if (process.env[khoa] === undefined) process.env[khoa] = giaTri;
    }
    return bien;
}
napEnv();

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) discord/1.0.9215 Chrome/138.0.7204.251 Electron/37.6.0 Safari/537.36';
const BUILD_NUMBER_MAC_DINH = 679963;
const THOI_GIAN_CACHE_THANH_CONG = 24 * 60 * 60 * 1000;
const THOI_GIAN_CACHE_THAT_BAI = 5 * 60 * 1000;
let buildNumberCache = null;
let buildNumberHetHan = 0;
let dangTaiBuildNumber = null;

function lamSachToken(token) {
    let tokenSach = String(token || '').trim();
    tokenSach = tokenSach.replace(/^Bot\s+/i, '');
    tokenSach = tokenSach.replace(/^[ "']+|[ "']+$/g, '');
    return tokenSach.trim();
}

async function layBuildNumberMoiNhat() {
    if (buildNumberCache && Date.now() < buildNumberHetHan) return buildNumberCache;
    if (dangTaiBuildNumber) return dangTaiBuildNumber;
    dangTaiBuildNumber = (async () => {
        try {
            const phanHoi = await fetch('https://discord.com/app', {
                headers: { 'User-Agent': USER_AGENT },
                signal: AbortSignal.timeout(8000)
            });
            if (!phanHoi.ok) throw new Error(`HTTP ${phanHoi.status}`);
            const html = await phanHoi.text();
            const danhSachScript = [...html.matchAll(/\/assets\/([a-zA-Z0-9_\-\.]+)\.js/g)].map(m => m[1]);
            const uuTien = danhSachScript.filter(s => s.startsWith('web.') || s.startsWith('app.'));
            const ungVien = [...uuTien, ...danhSachScript.slice(-8).reverse()].slice(0, 6);
            for (const tenFile of ungVien) {
                try {
                    const resJs = await fetch(`https://discord.com/assets/${tenFile}.js`, {
                        headers: { 'User-Agent': USER_AGENT },
                        signal: AbortSignal.timeout(6000)
                    });
                    if (!resJs.ok) continue;
                    const noiDung = await resJs.text();
                    const khop = noiDung.match(/Build Number:\s*(\d{5,7})/i)
                        || noiDung.match(/build_number:"(\d{5,7})"/i)
                        || noiDung.match(/"buildNumber",\s*"(\d{5,7})"/);
                    if (khop) {
                        buildNumberCache = parseInt(khop[1], 10);
                        buildNumberHetHan = Date.now() + THOI_GIAN_CACHE_THANH_CONG;
                        return buildNumberCache;
                    }
                } catch { }
            }
            throw new Error('Không tìm thấy build number trong assets.');
        } catch {
            buildNumberCache = BUILD_NUMBER_MAC_DINH;
            buildNumberHetHan = Date.now() + THOI_GIAN_CACHE_THAT_BAI;
            return buildNumberCache;
        } finally {
            dangTaiBuildNumber = null;
        }
    })();
    return dangTaiBuildNumber;
}

function taoClientProps() {
    return {
        os: 'Windows',
        browser: 'Discord Client',
        release_channel: 'stable',
        client_version: '1.0.9215',
        os_version: '10.0.19045',
        os_arch: 'x64',
        app_arch: 'x64',
        system_locale: 'vi-VN',
        has_client_mods: false,
        client_launch_id: randomUUID(),
        browser_user_agent: USER_AGENT,
        browser_version: '37.6.0',
        os_sdk_version: '19045',
        client_build_number: buildNumberCache || BUILD_NUMBER_MAC_DINH,
        native_build_number: 72186,
        client_event_source: null,
        launch_signature: randomUUID(),
        client_heartbeat_session_id: randomUUID(),
        client_app_state: 'focused',
    };
}

function taoHamFetch(tokenRieng, propsRieng) {
    return async function patchedFetch(url, init = {}) {
        const bn = await layBuildNumberMoiNhat();
        propsRieng.client_build_number = bn;
        const superPropsBase64 = Buffer.from(JSON.stringify(propsRieng)).toString('base64');
        const h = new Headers(init.headers || {});
        h.set('User-Agent', USER_AGENT);
        h.set('Authorization', tokenRieng);
        h.set('accept-language', 'vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7');
        h.set('origin', 'https://discord.com');
        h.set('pragma', 'no-cache');
        h.set('priority', 'u=1, i');
        h.set('referer', 'https://discord.com/channels/@me');
        h.set('sec-ch-ua', '"Not)A;Brand";v="8", "Chromium";v="138"');
        h.set('sec-ch-ua-mobile', '?0');
        h.set('sec-ch-ua-platform', '"Windows"');
        h.set('sec-fetch-dest', 'empty');
        h.set('sec-fetch-mode', 'cors');
        h.set('sec-fetch-site', 'same-origin');
        h.set('x-debug-options', 'bugReporterEnabled');
        h.set('x-discord-locale', 'vi');
        h.set('x-discord-timezone', 'Asia/Saigon');
        h.set('x-super-properties', superPropsBase64);
        init.headers = h;
        return DefaultRestOptions.makeRequest(url, init);
    };
}

function taoKetNoiDiscord(tokenNguoiDung) {
    const tokenSach = lamSachToken(tokenNguoiDung);
    if (!tokenSach) throw new Error('Token người dùng rỗng.');
    const props = taoClientProps();
    return new REST({ version: '10', makeRequest: taoHamFetch(tokenSach, props), authPrefix: '' }).setToken(tokenSach);
}

module.exports.taoKetNoiDiscord = taoKetNoiDiscord;
module.exports.lamSachToken = lamSachToken;
module.exports.USER_AGENT = USER_AGENT;
module.exports.taoClientProps = taoClientProps;
module.exports.layBuildNumberMoiNhat = layBuildNumberMoiNhat;

const {
    Client,
    GatewayIntentBits,
    Routes,
    SlashCommandBuilder,
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle,
    ActionRowBuilder,
    MessageFlags,
    PermissionFlagsBits,
    EmbedBuilder,
    ButtonBuilder,
    ButtonStyle,
} = require('discord.js');

const MA_TOKEN_BOT = String(process.env.DISCORD_BOT_TOKEN || '').trim();
const SO_LUONG_SONG_SONG = Math.max(1, Number(process.env.QUEST_CONCURRENCY) || 4);
const THOI_GIAN_CAP_NHAT_BANG = 2200;

const MAU = {
    chinh: 0x5865f2,
    thanhCong: 0x57f287,
    loi: 0xed4245,
    canhBao: 0xfee75c,
};
const NHAN_TRANG_THAI = {
    cho: { icon: '⏳', ten: 'CHỜ' },
    dangLam: { icon: '🔄', ten: 'WORKING' },
    xong: { icon: '✅', ten: 'DONE' },
    daNhan: { icon: '🎁', ten: 'ĐÃ NHẬN' },
    loi: { icon: '❌', ten: 'LỖI' },
    hetHan: { icon: '⌛', ten: 'HẾT HẠN' },
    khongNhan: { icon: '🚫', ten: 'KHÔNG NHẬN ĐƯỢC' },
    daHuy: { icon: '🛑', ten: 'ĐÃ HỦY' },
};

function catChuoi(chuoi, doDaiToiDa) {
    const s = String(chuoi ?? '');
    return s.length <= doDaiToiDa ? s : s.slice(0, Math.max(0, doDaiToiDa - 1)).trimEnd() + '…';
}

function dinhDangThoiGian(moc = new Date()) {
    const d = moc instanceof Date ? moc : new Date(moc);
    const hai = (n) => String(n).padStart(2, '0');
    return `${hai(d.getHours())}:${hai(d.getMinutes())}:${hai(d.getSeconds())} ${hai(d.getDate())}/${hai(d.getMonth() + 1)}/${d.getFullYear()}`;
}

function thanhTienDo(phanTram, doDai = 10) {
    const pt = Math.max(0, Math.min(100, Number(phanTram) || 0));
    const daDay = Math.round((pt / 100) * doDai);
    return '▰'.repeat(daDay) + '▱'.repeat(Math.max(0, doDai - daDay));
}

function layThuongCuaQuest(quest) {
    if (!quest) return 'Không có';
    let orbs = 0;
    let khac = '';
    try {
        orbs = typeof quest.layPhanThuongOrbs === 'function' ? Number(quest.layPhanThuongOrbs()) || 0 : 0;
        khac = (typeof quest.layPhanThuongKhac === 'function' ? quest.layPhanThuongKhac() : '') || '';
    } catch {
        return 'Không có';
    }
    const phan = [];
    if (orbs > 0) phan.push(`${orbs} orb`);
    if (khac) phan.push(khac);
    return phan.length > 0 ? phan.join(' / ') : 'Không có';
}

function embedTrangThai({ muc = [], tongSo = 0, ketThuc = false, biHuy = false } = {}) {
    const dem = { xong: 0, daNhan: 0, dangLam: 0, cho: 0, loi: 0, hetHan: 0, khongNhan: 0, daHuy: 0 };
    for (const m of muc) {
        if (dem[m.trangThai] !== undefined) dem[m.trangThai]++;
    }
    const tongPhanTram = muc.length
        ? Math.round(muc.reduce((tong, m) => tong + (Number(m.phanTram) || 0), 0) / muc.length)
        : 0;

    const dongTieuDe = [
        `**Tổng số quest:** \`${tongSo}\``,
        `✅ \`${dem.xong + dem.daNhan}\``,
        `🔄 \`${dem.dangLam + dem.cho}\``,
        `❌ \`${dem.loi + dem.khongNhan}\``,
        dem.daHuy > 0 ? `🛑 \`${dem.daHuy}\`` : '',
    ].filter(Boolean).join('   •   ');

    const taoDong = (m, chiSo) => {
        const nhan = NHAN_TRANG_THAI[m.trangThai] || NHAN_TRANG_THAI.cho;
        const ten = catChuoi(m.ten || `Quest #${chiSo + 1}`, 34);
        const pt = Math.max(0, Math.min(100, Math.round(Number(m.phanTram) || 0)));
        let s = `**${chiSo + 1}.** ${ten} — ${nhan.icon} ${nhan.ten}: \`${pt}/100%\` — PHẦN THƯỞNG: ${m.thuong || 'Không có'}`;
        if (m.ghiChu) s += ` _(${catChuoi(m.ghiChu, 40)})_`;
        return s;
    };

    const gioiHan = 3500;
    const cacDong = [];
    let doDai = 0;
    let biCat = 0;
    for (let i = 0; i < muc.length; i++) {
        const s = taoDong(muc[i], i);
        if (doDai + s.length + 1 > gioiHan) {
            biCat = muc.length - i;
            break;
        }
        cacDong.push(s);
        doDai += s.length + 1;
    }
    if (biCat > 0) cacDong.push(`… và **${biCat}** quest khác`);

    const moTa = [
        dongTieuDe,
        `\`${thanhTienDo(tongPhanTram, 12)}\` **${tongPhanTram}%** tổng tiến độ`,
        '────────────────────────',
        cacDong.length > 0 ? cacDong.join('\n') : '_Không có quest nào._',
    ].join('\n');

    const coLoi = dem.loi > 0 || dem.khongNhan > 0;
    const tieuDe = biHuy
        ? '🛑 ĐÃ HỦY QUEST DISCORD'
        : (ketThuc ? '🏁 KẾT THÚC QUEST DISCORD' : '🎯 TIẾN ĐỘ QUEST DISCORD');
    return new EmbedBuilder()
        .setColor(biHuy ? MAU.loi : (ketThuc ? (coLoi ? MAU.canhBao : MAU.thanhCong) : MAU.chinh))
        .setTitle(tieuDe)
        .setDescription(moTa)
        .setFooter({ text: `Cập nhật lúc ${dinhDangThoiGian()} • AutoQuest` });
}

function embedBaoCao(ketQua = {}) {
    const hoanThanh = Array.isArray(ketQua.danhSachHoanThanh) ? ketQua.danhSachHoanThanh : [];
    const thatBai = Array.isArray(ketQua.danhSachThatBai) ? ketQua.danhSachThatBai : [];
    const daHuy = Array.isArray(ketQua.danhSachDaHuy) ? ketQua.danhSachDaHuy : [];
    const phanThuong = ketQua.phanThuong || {};
    const orbs = Number(phanThuong.orbs) || 0;
    const khac = phanThuong.khac || 'Không có';
    const thanhCong = Number(ketQua.hoanThanh) || 0;
    const loi = Number(ketQua.thatBai) || 0;
    const tong = Number(ketQua.tongNhanDuoc) || 0;

    const embed = new EmbedBuilder()
        .setColor(ketQua.biHuy ? MAU.loi : (loi > 0 ? MAU.canhBao : MAU.thanhCong))
        .setTitle(ketQua.biHuy ? '🛑 BÁO CÁO QUEST (ĐÃ HỦY)' : '📊 BÁO CÁO KẾT QUẢ QUEST')
        .setDescription(
            [
                `**Tổng số quest đã xử lý:** \`${tong}\``,
                `**Hoàn thành:** \`${thanhCong}\`  •  **Lỗi:** \`${loi}\`${daHuy.length > 0 ? `  •  **Đã hủy:** \`${daHuy.length}\`` : ''}`,
                '',
                `💎 **Orbs nhận được:** \`${orbs}\``,
                `🎁 **Phần thưởng khác:** ${khac}`,
            ].join('\n')
        )
        .setTimestamp();

    if (hoanThanh.length > 0) {
        let noiDung = hoanThanh.map((ten, i) => `✅ ${i + 1}. ${ten}`).join('\n');
        if (noiDung.length > 1024) noiDung = catChuoi(noiDung, 1024);
        embed.addFields({ name: `✅ Hoàn thành (${hoanThanh.length})`, value: noiDung, inline: false });
    }
    if (thatBai.length > 0) {
        let noiDung = thatBai.map((ten, i) => `❌ ${i + 1}. ${ten}`).join('\n');
        if (noiDung.length > 1024) noiDung = catChuoi(noiDung, 1024);
        embed.addFields({ name: `❌ Lỗi (${thatBai.length})`, value: noiDung, inline: false });
    }
    if (daHuy.length > 0) {
        let noiDung = daHuy.map((ten, i) => `🛑 ${i + 1}. ${ten}`).join('\n');
        if (noiDung.length > 1024) noiDung = catChuoi(noiDung, 1024);
        embed.addFields({ name: `🛑 Đã hủy (${daHuy.length})`, value: noiDung, inline: false });
    }
    return embed;
}

function embedLogQuest({ nguoiDung, quest, orbs = 0, thuongKhac = '', daNhanThuong = true, thoiGian = new Date() } = {}) {
    const nguoi = nguoiDung
        ? `${nguoiDung.global_name || nguoiDung.username || 'Không rõ'} (${nguoiDung.id || '?'})`
        : 'Không rõ';
    const phan = [];
    if (Number(orbs) > 0) phan.push(`${Number(orbs)} orb`);
    if (thuongKhac) phan.push(thuongKhac);
    const embed = new EmbedBuilder()
        .setColor(daNhanThuong ? MAU.thanhCong : MAU.canhBao)
        .setTitle('🎉 Có người vừa hoàn thành quest')
        .setDescription(`**${catChuoi(quest?.name || 'Không rõ tên quest', 120)}**`)
        .addFields(
            { name: '👤 Người dùng', value: catChuoi(nguoi, 100), inline: true },
            { name: '🏷️ Loại nhiệm vụ', value: `\`${quest?.loai || 'Không rõ'}\``, inline: true },
            { name: '🎁 Phần thưởng', value: phan.length > 0 ? phan.join(' / ') : 'Không có', inline: false },
            { name: '📦 Nhận thưởng', value: daNhanThuong ? '✅ Thành công' : '⚠️ Quest xong nhưng chưa nhận được thưởng', inline: false }
        )
        .setFooter({ text: `AutoQuest • ${dinhDangThoiGian(thoiGian)}` });

    if (nguoiDung?.id && nguoiDung?.avatar) {
        embed.setThumbnail(`https://cdn.discordapp.com/avatars/${nguoiDung.id}/${nguoiDung.avatar}.png?size=128`);
    }
    return embed;
}

function embedThongBao(tieuDe, noiDung, mau = MAU.chinh) {
    const embed = new EmbedBuilder()
        .setColor(mau)
        .setTitle(catChuoi(tieuDe, 250))
        .setTimestamp();
    if (noiDung) embed.setDescription(catChuoi(noiDung, 4000));
    return embed;
}

function embedLoi(noiDung, tieuDe = '❌ Có lỗi xảy ra') {
    return embedThongBao(tieuDe, noiDung, MAU.loi);
}

// Cache kênh log hoàn toàn trong RAM (không ghi ra file JSON)
const cacheKenhLog = new Map();

function layKenhLog(guildId) {
    if (!guildId) return null;
    return cacheKenhLog.get(String(guildId)) || null;
}

function datKenhLog(guildId, channelId) {
    if (!guildId || !channelId) throw new Error('Thiếu guildId hoặc channelId.');
    const khoa = String(guildId);
    const kenhCu = cacheKenhLog.get(khoa) || null;
    cacheKenhLog.set(khoa, String(channelId));
    return kenhCu;
}

function xoaKenhLog(guildId) {
    if (!guildId) return null;
    const khoa = String(guildId);
    const kenhCu = cacheKenhLog.get(khoa) || null;
    cacheKenhLog.delete(khoa);
    return kenhCu;
}

function tatCaKenhLog() {
    return Array.from(cacheKenhLog.entries()).filter(([, channelId]) => Boolean(channelId));
}

async function chaySongSong(danhSachCongViec, gioiHan = SO_LUONG_SONG_SONG) {
    const ketQua = new Array(danhSachCongViec.length);
    let conTro = 0;
    const worker = async () => {
        while (true) {
            const chiSo = conTro++;
            if (chiSo >= danhSachCongViec.length) return;
            try {
                ketQua[chiSo] = await danhSachCongViec[chiSo]();
            } catch (loi) {
                ketQua[chiSo] = { thanhCong: false, thongBao: loi.message };
            }
        }
    };
    const workers = Array(Math.min(gioiHan, danhSachCongViec.length)).fill(null).map(() => worker());
    await Promise.all(workers);
    return ketQua;
}

class TinHieuHuy {
    constructor() {
        this.daHuy = false;
        this.lyDo = null;
        this._boNghe = new Set();
        this._abort = new AbortController();
    }

    get signal() {
        return this._abort.signal;
    }
    huy(lyDo = 'Người dùng đã hủy quest') {
        if (this.daHuy) return false;
        this.daHuy = true;
        this.lyDo = lyDo;
        for (const f of this._boNghe) {
            try { f(); } catch { }
        }
        this._boNghe.clear();
        try { this._abort.abort(); } catch { }
        return true;
    }
    dangKy(f) {
        if (typeof f === 'function') this._boNghe.add(f);
    }

    cho(ms) {
        return new Promise((resolve) => {
            if (this.daHuy) return resolve(false);
            const xong = (ok) => {
                clearTimeout(dongHo);
                this._boNghe.delete(ngat);
                resolve(ok);
            };
            const ngat = () => xong(false);
            const dongHo = setTimeout(() => xong(true), ms);
            this.dangKy(ngat);
        });
    }
}

class GayQuest {
    constructor(duLieuGoc) { this.duLieuGoc = duLieuGoc || {}; }
    static khoiTao(duLieuGoc) { return new GayQuest(duLieuGoc); }
    get id() { return this.duLieuGoc.id; }
    get config() { return this.duLieuGoc.config || {}; }
    get userStatus() { return this.duLieuGoc.user_status || this.duLieuGoc.userStatus || {}; }
    get name() { return this.config?.messages?.quest_name?.trim() || this.config?.messages?.game_title?.trim() || this.id; }
    isExpired(now = new Date()) {
        const han = this.config?.expires_at || this.config?.expiresAt;
        if (!han) return false;
        try { return now.getTime() > new Date(han).getTime(); } catch { return false; }
    }
    isCompleted() {
        if (Boolean(this.userStatus?.completed_at || this.userStatus?.completedAt)) return true;
        const loai = this.detectTaskType();
        if (loai) {
            const taskProgress = this.userStatus?.progress?.[loai];
            if (taskProgress && typeof taskProgress === 'object' && (taskProgress.completed_at || taskProgress.completedAt)) {
                return true;
            }
        }
        return false;
    }
    isEnrolled() { return Boolean(this.userStatus?.enrolled_at || this.userStatus?.enrolledAt); }
    isClaimed() {
        const trangThai = this.userStatus || {};
        return Boolean(trangThai.claimed_at || trangThai.claimedAt || trangThai.claimed === true);
    }
    refreshStatus(trangThaiMoi) {
        if (!trangThaiMoi || typeof trangThaiMoi !== 'object') return;
        const moi = trangThaiMoi.user_status || trangThaiMoi.userStatus;
        if (moi && typeof moi === 'object') {
            this.duLieuGoc.user_status = { ...this.userStatus, ...moi };
        } else {
            this.duLieuGoc.user_status = { ...this.userStatus, ...trangThaiMoi };
        }
    }
    getTasks() {
        return this.config?.task_config_v2?.tasks ?? this.config?.task_config?.tasks ?? this.config?.taskConfigV2?.tasks ?? this.config?.taskConfig?.tasks ?? null;
    }
    detectTaskType() {
        const danhSach = this.getTasks();
        if (!danhSach) return null;
        const thuTuUuTien = [
            'WATCH_VIDEO',
            'WATCH_VIDEO_ON_MOBILE',
            'PLAY_ON_DESKTOP',
            'PLAY_ACTIVITY',
            'LAUNCH_ACTIVITY',
            'ACHIEVEMENT_IN_ACTIVITY',
            'STREAM_ON_DESKTOP'
        ];
        const loaiChuan = thuTuUuTien.find(loai => danhSach[loai] != null);
        if (loaiChuan) return loaiChuan;
        const cacKhoa = Object.keys(danhSach);
        if (cacKhoa.length > 0) {
            const khoaActivity = cacKhoa.find(k => k.toUpperCase().includes('ACTIVITY'));
            if (khoaActivity) return khoaActivity;
            return cacKhoa[0];
        }
        return null;
    }
    getTarget() {
        const loai = this.detectTaskType();
        if (!loai) return 900;
        const giaTri = Number(this.getTasks()?.[loai]?.target);
        return Number.isFinite(giaTri) && giaTri > 0 ? giaTri : 900;
    }
    getProgress() {
        const loai = this.detectTaskType();
        if (!loai) return 0;
        const tienDo = this.userStatus?.progress?.[loai];
        if (typeof tienDo === 'number') return tienDo;
        return typeof tienDo?.value === 'number' ? tienDo.value : 0;
    }
    layTienDoTuPhanHoi(phanHoi) {
        const tienDo = phanHoi?.progress ?? phanHoi?.user_status?.progress ?? phanHoi?.userStatus?.progress;
        if (!tienDo || typeof tienDo !== 'object') return null;
        const loai = this.detectTaskType();
        if (loai && typeof tienDo[loai]?.value === 'number') return tienDo[loai].value;
        if (loai && typeof tienDo[loai] === 'number') return tienDo[loai];
        for (const khoa of Object.keys(tienDo)) {
            if (typeof tienDo[khoa]?.value === 'number') return tienDo[khoa].value;
            if (typeof tienDo[khoa] === 'number') return tienDo[khoa];
        }
        return null;
    }
    layPhanThuongOrbs() {
        try {
            let tongOrbs = 0;
            const phanThuong = this.config?.rewards_config?.rewards ?? this.config?.rewardsConfig?.rewards;
            if (Array.isArray(phanThuong)) {
                for (const r of phanThuong) {
                    const soLuong = r?.orb_quantity ?? r?.orbQuantity ?? r?.premium_orb_quantity ?? r?.premiumOrbQuantity;
                    if (soLuong != null && !isNaN(soLuong) && Number(soLuong) > 0) {
                        tongOrbs += Number(soLuong);
                    } else if (r?.messages?.name && typeof r.messages.name === 'string') {
                        const match = r.messages.name.match(/(\d+)\s*Orbs?/i);
                        if (match) tongOrbs += Number(match[1]);
                    }
                }
            }
            return tongOrbs;
        } catch {
            return 0;
        }
    }
    layPhanThuongKhac() {
        try {
            const danhSach = [];
            const phanThuong = this.config?.rewards_config?.rewards ?? this.config?.rewardsConfig?.rewards;
            if (Array.isArray(phanThuong)) {
                for (const r of phanThuong) {
                    const ten = r?.messages?.name || r?.name;
                    if (ten && typeof ten === 'string' && !/^\d+\s*Orbs?$/i.test(ten.trim())) {
                        const tenSach = ten.trim();
                        if (!danhSach.includes(tenSach)) danhSach.push(tenSach);
                    }
                }
            }
            if (this.config?.messages?.reward_name && typeof this.config.messages.reward_name === 'string' && !/^\d+\s*Orbs?$/i.test(this.config.messages.reward_name.trim())) {
                const tenThuong = this.config.messages.reward_name.trim();
                if (!danhSach.includes(tenThuong)) danhSach.push(tenThuong);
            }
            return danhSach.length > 0 ? danhSach.join(', ') : null;
        } catch {
            return null;
        }
    }
}

class GayQuestBoDieuHanh {
    constructor(tokenNguoiDung, hamGhiLog = console.log) {
        this.tokenNguoiDung = lamSachToken(tokenNguoiDung);
        if (!this.tokenNguoiDung) throw new Error('Token người dùng rỗng.');
        this.hamGhiLog = hamGhiLog;
        this.thongTinNguoiDung = null;
        this.ketNoi = taoKetNoiDiscord(this.tokenNguoiDung);
        const { GayQuestXemVideo } = require('./quests/Video');
        const { GayQuestChoiGameMayTinh } = require('./quests/game1');
        const { GayQuestHoatDongNhung, GayQuestChoiGameDiscord } = require('./quests/game2');
        this.danhSachGiaiQuyet = [
            new GayQuestXemVideo(this.tokenNguoiDung, () => { }),
            new GayQuestChoiGameMayTinh(this.tokenNguoiDung, () => { }),
            new GayQuestHoatDongNhung(this.tokenNguoiDung, () => { }),
            new GayQuestChoiGameDiscord(this.tokenNguoiDung, () => { }),
        ];
    }
    async layThongTinNguoiDung() {
        if (this.thongTinNguoiDung) return this.thongTinNguoiDung;
        this.thongTinNguoiDung = await this.ketNoi.get('/users/@me');
        return this.thongTinNguoiDung;
    }
    tenNguoiDung() {
        const t = this.thongTinNguoiDung || {};
        return t.global_name || t.username || t.id || 'Người dùng';
    }
    async layDanhSachNhiemVu() {
        const phanHoi = await this.ketNoi.get('/quests/@me');
        return (phanHoi.quests || []).map(q => GayQuest.khoiTao(q));
    }
    async dangKyNhiemVu(questHienTai) {
        const maNhiemVu = typeof questHienTai === 'object' && questHienTai !== null ? questHienTai.id : questHienTai;
        const loaiNhiemVu = typeof questHienTai === 'object' && questHienTai !== null ? questHienTai.detectTaskType?.() : null;
        const laDesktop = loaiNhiemVu === 'PLAY_ON_DESKTOP' || loaiNhiemVu === 'STREAM_ON_DESKTOP';
        const bodyChuan = { location: 11, is_targeted: false, metadata_raw: null };
        if (laDesktop) {
            try {
                return await this.ketNoi.post(`/quests/${maNhiemVu}/enroll`, {
                    body: { ...bodyChuan, platform: 'desktop', device_type: 'desktop' }
                });
            } catch { }
        }
        return await this.ketNoi.post(`/quests/${maNhiemVu}/enroll`, { body: bodyChuan });
    }
    async nhanThuongNhiemVu(maNhiemVu) {
        const guiYeuCau = () => this.ketNoi.post(`/quests/${maNhiemVu}/claim-reward`, {
            body: { location: 11, platform: 0 },
        });
        try {
            const ketQua = await guiYeuCau();
            return { thanhCong: true, duLieu: ketQua };
        } catch (loi) {
            const laTamThoi = loi?.status === 429 || loi?.status >= 500 || /rate|timeout|network|ECONN/i.test(loi?.message || '');
            if (!laTamThoi) return { thanhCong: false, lyDo: loi.message };
            await new Promise(resolve => setTimeout(resolve, 1500));
            try {
                const ketQua = await guiYeuCau();
                return { thanhCong: true, duLieu: ketQua };
            } catch (loiLai) {
                return { thanhCong: false, lyDo: loiLai.message };
            }
        }
    }
    timBoGiaiQuyet(loaiNhiemVu) {
        return this.danhSachGiaiQuyet.find(bo => bo.kiemTraHoTro(loaiNhiemVu));
    }

    timBoDuPhong(loaiNhiemVu, boChinh) {
        return this.danhSachGiaiQuyet.find(bo => {
            if (bo === boChinh) return false;
            return typeof bo.hoTroDuPhong === 'function' && bo.hoTroDuPhong(loaiNhiemVu);
        }) || null;
    }
    tinhPhanTram(questHienTai) {
        if (!questHienTai) return 0;
        if (questHienTai.isCompleted()) return 100;
        const mucTieu = Number(questHienTai.getTarget()) || 0;
        const tienDo = Number(questHienTai.getProgress()) || 0;
        if (mucTieu <= 0) return 0;
        return Math.max(0, Math.min(100, Math.floor((tienDo / mucTieu) * 100)));
    }
    async chayTuDongToanBo(tuyChon = {}) {
        const onStatus = typeof tuyChon.onStatus === 'function' ? tuyChon.onStatus : null;
        const onQuestComplete = typeof tuyChon.onQuestComplete === 'function' ? tuyChon.onQuestComplete : null;
        const tinHieu = tuyChon.tinHieu || null;
        const daBiHuy = () => Boolean(tinHieu?.daHuy);

        const hienThi = [];
        const theoId = new Map();
        const taoMuc = (questHienTai, trangThai) => {
            const muc = {
                id: questHienTai.id,
                ten: questHienTai.name,
                loai: questHienTai.detectTaskType(),
                mucTieu: questHienTai.getTarget(),
                phanTram: questHienTai.isCompleted() ? 100 : this.tinhPhanTram(questHienTai),
                trangThai,
                thuong: layThuongCuaQuest(questHienTai),
                ghiChu: '',
            };
            hienThi.push(muc);
            theoId.set(muc.id, muc);
            return muc;
        };
        const phatTrangThai = async (ketThuc = false) => {
            if (!onStatus) return;
            try {
                await onStatus({
                    muc: hienThi.map(m => ({ ...m })),
                    tongSo: hienThi.length,
                    ketThuc,
                    biHuy: daBiHuy(),
                });
            } catch { }
        };

        let tongOrbs = 0;
        const danhSachPhanThuongKhac = new Set();
        const hoanThanh = [];
        const thatBai = [];

        const toanBoQuest = (await this.layDanhSachNhiemVu()).filter(q => !q.isExpired());

        const questChoNhanThuong = toanBoQuest.filter(q => q.isCompleted() && !q.isClaimed());
        for (const q of questChoNhanThuong) {
            const muc = taoMuc(q, 'cho');
            if (daBiHuy()) {
                muc.trangThai = 'daHuy';
                muc.ghiChu = 'đã hủy trước khi nhận thưởng';
                await phatTrangThai();
                continue;
            }
            const ketQuaNhan = await this.nhanThuongNhiemVu(q.id);
            if (ketQuaNhan.thanhCong) {
                muc.trangThai = 'daNhan';
                const soOrbs = q.layPhanThuongOrbs();
                if (soOrbs > 0) tongOrbs += soOrbs;
                const thuongKhac = q.layPhanThuongKhac();
                if (thuongKhac) danhSachPhanThuongKhac.add(thuongKhac);
                hoanThanh.push(`${q.name} (đã nhận thưởng)`);
                if (onQuestComplete) {
                    try {
                        await onQuestComplete({
                            nguoiDung: this.thongTinNguoiDung,
                            quest: { id: q.id, name: q.name, loai: q.detectTaskType() },
                            orbs: soOrbs,
                            thuongKhac: thuongKhac || '',
                            daNhanThuong: true,
                            thoiGian: new Date(),
                        });
                    } catch (loiLog) {
                        console.error(`[Log Quest] Lỗi cache log: ${loiLog.message}`);
                    }
                }
            } else {
                muc.trangThai = 'loi';
                muc.ghiChu = `nhận thưởng: ${ketQuaNhan.lyDo}`;
                thatBai.push(`${q.name} (nhận thưởng: ${ketQuaNhan.lyDo})`);
            }
            await phatTrangThai();
        }

        const questChuaXong = toanBoQuest.filter(q => !q.isCompleted());
        for (const q of questChuaXong) {
            taoMuc(q, 'cho');
        }

        const danhSachChay = [];
        for (const q of questChuaXong) {
            const muc = theoId.get(q.id);
            if (!muc || muc.trangThai === 'hetHan') continue;
            if (daBiHuy()) {
                muc.trangThai = 'daHuy';
                muc.ghiChu = 'đã hủy';
                await phatTrangThai();
                continue;
            }
            if (q.isEnrolled()) {
                muc.trangThai = 'dangLam';
                danhSachChay.push(q);
            } else {
                try {
                    const res = await this.dangKyNhiemVu(q);
                    q.refreshStatus(res);
                    muc.trangThai = 'dangLam';
                    danhSachChay.push(q);
                } catch (loiNhan) {
                    muc.trangThai = 'khongNhan';
                    muc.ghiChu = loiNhan.message;
                }
            }
            muc.phanTram = this.tinhPhanTram(q);
            await phatTrangThai();
        }
        await phatTrangThai();

        const layDanhSachDaHuy = () => hienThi.filter(m => m.trangThai === 'daHuy').map(m => m.ten);
        const ketQuaCuoi = () => ({
            tongNhanDuoc: hienThi.length,
            hoanThanh: hoanThanh.length,
            thatBai: thatBai.length,
            biHuy: daBiHuy() || layDanhSachDaHuy().length > 0,
            danhSachHoanThanh: hoanThanh,
            danhSachThatBai: thatBai,
            danhSachDaHuy: layDanhSachDaHuy(),
            phanThuong: {
                orbs: tongOrbs,
                khac: danhSachPhanThuongKhac.size > 0 ? Array.from(danhSachPhanThuongKhac).join(', ') : 'Không có'
            }
        });

        if (danhSachChay.length === 0 || daBiHuy()) {
            await phatTrangThai(true);
            return ketQuaCuoi();
        }

        this.hamGhiLog(`👤 ${this.tenNguoiDung()} đang làm ${danhSachChay.length} quest`);

        const questDangChayTheoId = new Map(danhSachChay.map(q => [q.id, q]));

        const danhSachTacVu = danhSachChay.map((questHienTai) => async () => {
            const muc = theoId.get(questHienTai.id);
            const loaiNhiemVu = questHienTai.detectTaskType();
            const danhDauHuy = async () => {
                if (muc) {
                    muc.trangThai = 'daHuy';
                    muc.ghiChu = tinHieu?.lyDo || 'đã hủy';
                    await phatTrangThai();
                }
            };
            if (daBiHuy()) {
                await danhDauHuy();
                return;
            }
            if (muc) {
                muc.trangThai = 'dangLam';
                await phatTrangThai();
            }
            const boGiaiQuyet = this.timBoGiaiQuyet(loaiNhiemVu);
            if (!boGiaiQuyet) {
                if (daBiHuy()) {
                    await danhDauHuy();
                    return;
                }
                if (muc) {
                    muc.trangThai = 'loi';
                    muc.ghiChu = `chưa hỗ trợ ${loaiNhiemVu}`;
                    await phatTrangThai();
                }
                thatBai.push(`${questHienTai.name} (chưa hỗ trợ: ${loaiNhiemVu})`);
                return;
            }
            try {
                let ketQuaXuLy = await boGiaiQuyet.lamNhiemVu(questHienTai, tinHieu);
                let laThanhCong = typeof ketQuaXuLy === 'boolean' ? ketQuaXuLy : Boolean(ketQuaXuLy?.thanhCong);
                if (daBiHuy() || ketQuaXuLy?.daHuy) {
                    await danhDauHuy();
                    return;
                }

                if (!laThanhCong) {
                    const boDuPhong = this.timBoDuPhong(loaiNhiemVu, boGiaiQuyet);
                    if (boDuPhong) {
                        ketQuaXuLy = await boDuPhong.lamNhiemVu(questHienTai, tinHieu);
                        laThanhCong = typeof ketQuaXuLy === 'boolean' ? ketQuaXuLy : Boolean(ketQuaXuLy?.thanhCong);
                        if (daBiHuy() || ketQuaXuLy?.daHuy) {
                            await danhDauHuy();
                            return;
                        }
                    }
                }
                if (laThanhCong) {
                    const ketQuaNhan = await this.nhanThuongNhiemVu(questHienTai.id);
                    const soOrbs = questHienTai.layPhanThuongOrbs();
                    const thuongKhac = questHienTai.layPhanThuongKhac() || '';
                    if (ketQuaNhan.thanhCong) {
                        if (soOrbs > 0) tongOrbs += soOrbs;
                        if (thuongKhac) danhSachPhanThuongKhac.add(thuongKhac);
                    }
                    if (muc) {
                        muc.trangThai = 'xong';
                        muc.phanTram = 100;
                        if (!ketQuaNhan.thanhCong) muc.ghiChu = 'chưa nhận được thưởng';
                        await phatTrangThai();
                    }
                    hoanThanh.push(`${questHienTai.name}${soOrbs > 0 ? ` (+${soOrbs} orbs)` : ''}${ketQuaNhan.thanhCong ? '' : ' [chưa nhận thưởng]'}`);
                    this.hamGhiLog(`✅ ${this.tenNguoiDung()} đã hoàn thành: ${questHienTai.name}`);
                    if (onQuestComplete) {
                        try {
                            await onQuestComplete({
                                nguoiDung: this.thongTinNguoiDung,
                                quest: { id: questHienTai.id, name: questHienTai.name, loai: loaiNhiemVu },
                                orbs: soOrbs,
                                thuongKhac,
                                daNhanThuong: ketQuaNhan.thanhCong,
                                thoiGian: new Date(),
                            });
                        } catch (loiLog) {
                            console.error(`[Log Quest] Lỗi cache log: ${loiLog.message}`);
                        }
                    }
                } else {
                    if (daBiHuy()) {
                        await danhDauHuy();
                        return;
                    }
                    const lyDo = typeof ketQuaXuLy === 'boolean' ? 'Thất bại' : (ketQuaXuLy?.thongBao || 'Thất bại');
                    if (muc) {
                        muc.trangThai = 'loi';
                        muc.ghiChu = lyDo;
                        await phatTrangThai();
                    }
                    thatBai.push(`${questHienTai.name} (${lyDo})`);
                }
            } catch (loi) {
                if (daBiHuy()) {
                    await danhDauHuy();
                    return;
                }
                if (muc) {
                    muc.trangThai = 'loi';
                    muc.ghiChu = loi.message;
                    await phatTrangThai();
                }
                thatBai.push(`${questHienTai.name} (Lỗi: ${loi.message})`);
            }
        });

        let dangChay = true;
        const vongCapNhat = (async () => {
            while (dangChay) {
                for (let i = 0; i < 3 && dangChay; i++) {
                    await new Promise(resolve => setTimeout(resolve, 1000));
                }
                if (!dangChay || daBiHuy()) break;
                try {
                    const danhSachMoi = await this.layDanhSachNhiemVu();
                    const theoIdMoi = new Map(danhSachMoi.map(q => [q.id, q]));
                    let coThayDoi = false;
                    for (const muc of hienThi) {
                        if (['xong', 'loi', 'daNhan', 'hetHan', 'khongNhan', 'daHuy'].includes(muc.trangThai)) continue;
                        const questMoi = theoIdMoi.get(muc.id);
                        if (!questMoi) continue;
                        // Đồng bộ trạng thái mới từ server vào quest đang chạy để solver thoát ngay khi server báo completed_at
                        const questDangChay = questDangChayTheoId.get(muc.id);
                        if (questDangChay && questMoi.userStatus) {
                            questDangChay.refreshStatus(questMoi.userStatus);
                        }
                        const phanTramMoi = this.tinhPhanTram(questMoi);
                        if (phanTramMoi !== muc.phanTram) {
                            muc.phanTram = phanTramMoi;
                            coThayDoi = true;
                        }
                    }
                    if (coThayDoi) await phatTrangThai();
                } catch { }
            }
        })();

        try {
            await chaySongSong(danhSachTacVu, SO_LUONG_SONG_SONG);
        } finally {
            dangChay = false;
            await vongCapNhat;
        }
        await phatTrangThai(true);

        return ketQuaCuoi();
    }
}

const clientDiscord = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
    ],
});
let choPhepLenhPrefix = true;

const cacLanChay = new Map();

const lenhSlash = [
    new SlashCommandBuilder()
        .setName('quest')
        .setDescription('Mở bảng nhập token để tự động cày Discord Quests'),
    new SlashCommandBuilder()
        .setName('logquest')
        .setDescription('Đặt kênh hiện tại làm nơi nhận log khi có người hoàn thành quest (chỉ chủ server)'),
].map(c => c.toJSON());

function laLoiIntent(loi) {
    const noiDung = `${loi?.message || ''} ${loi?.code || ''}`.toLowerCase();
    return noiDung.includes('disallowed intent') || noiDung.includes('4014') || noiDung.includes('used disallowed');
}

clientDiscord.once('clientReady', async () => {
    console.log(`[Discord Bot] Đã kết nối thành công: ${clientDiscord.user.tag}`);
    const rest = new REST({ version: '10' }).setToken(MA_TOKEN_BOT);
    try {
        await rest.put(Routes.applicationCommands(clientDiscord.user.id), { body: lenhSlash });
        console.log('[Discord Bot] Đã đăng ký lệnh slash: /quest, /logquest');
    } catch (loi) {
        console.error('[Discord Bot] Lỗi đăng ký lệnh slash:', loi);
    }
});

async function phatLogQuest(duLieu) {
    const danhSach = tatCaKenhLog();
    if (danhSach.length === 0) return;
    await Promise.allSettled(danhSach.map(async ([, channelId]) => {
        const kenh = await clientDiscord.channels.fetch(channelId).catch(() => null);
        if (!kenh || typeof kenh.isTextBased !== 'function' || !kenh.isTextBased()) return;
        await kenh.send({ embeds: [embedLogQuest(duLieu)] });
    }));
}

async function xuLyDatLogQuest(guild, user, kenh) {
    if (!guild) {
        return { thanhCong: false, embed: embedLoi('Lệnh này chỉ dùng được trong server, không dùng trong DM.') };
    }
    if (String(guild.ownerId) !== String(user.id)) {
        return { thanhCong: false, embed: embedLoi('Chỉ **chủ server** mới được dùng lệnh này.') };
    }
    const quyen = typeof kenh.permissionsFor === 'function' ? kenh.permissionsFor(clientDiscord.user) : null;
    if (quyen && (!quyen.has(PermissionFlagsBits.SendMessages) || !quyen.has(PermissionFlagsBits.EmbedLinks))) {
        return { thanhCong: false, embed: embedLoi(`Bot thiếu quyền **Gửi tin nhắn** hoặc **Nhúng liên kết** trong ${kenh}.`) };
    }
    const kenhCu = layKenhLog(guild.id);
    datKenhLog(guild.id, kenh.id);
    if (kenhCu && String(kenhCu) !== String(kenh.id)) {
        const kenhCuThat = await clientDiscord.channels.fetch(kenhCu).catch(() => null);
        if (kenhCuThat && typeof kenhCuThat.isTextBased === 'function' && kenhCuThat.isTextBased()) {
            kenhCuThat.send({
                embeds: [embedThongBao(
                    '🔁 Kênh log quest đã thay đổi',
                    `Log quest của server **${guild.name}** giờ được gửi tới <#${kenh.id}>.`,
                    MAU.canhBao
                )],
            }).catch(() => { });
        }
    }
    const moTa = [
        `**Kênh log:** ${kenh}`,
        `**Server:** ${guild.name}`,
        '',
        'Từ bây giờ, mỗi khi hoàn thành quest, bot sẽ cache log trong phiên và gửi vào kênh này khi kết thúc phiên (sau đó tự clear cache).',
        'Mỗi server chỉ giữ **1 kênh log** — đặt kênh mới thì kênh cũ tự bị thay thế.',
        kenhCu && String(kenhCu) !== String(kenh.id) ? `\n♻️ Kênh log cũ (<#${kenhCu}>) đã được thay thế.` : '',
    ].filter(Boolean).join('\n');
    return { thanhCong: true, embed: embedThongBao('📌 Đã đặt kênh log quest', moTa, MAU.thanhCong) };
}

async function taoNguonBaoCao(tuongTac) {
    const embedMoDau = embedThongBao('🎯 Đang quét quest', 'Bot đang đọc danh sách quest và tiến hành đăng ký...');
    try {
        const kenhDM = await tuongTac.user.createDM();
        const tinNhan = await kenhDM.send({ embeds: [embedMoDau] });
        return {
            kieu: 'kenh',
            kenh: kenhDM,
            tinDau: tinNhan,
            moTa: 'Tiến độ sẽ được cập nhật trong tin nhắn ở **DM** này.',
        };
    } catch { }
    if (tuongTac.channel) {
        try {
            const tinNhan = await tuongTac.channel.send({ embeds: [embedMoDau] });
            return {
                kieu: 'kenh',
                kenh: tuongTac.channel,
                tinDau: tinNhan,
                moTa: 'Không gửi được DM, tiến độ sẽ được cập nhật trong tin nhắn ở kênh này.',
            };
        } catch { }
    }
    return {
        kieu: 'tuongTac',
        kenh: null,
        tinDau: null,
        moTa: 'Tiến độ sẽ được cập nhật ngay trong tin nhắn này.',
    };
}

function taoBoGuiTrangThai(nguon, tuongTac, layComponents, kenhLog = null) {
    let tinNhan = nguon.tinDau || null;
    let tinLog = null;
    let trangThaiCho = null;
    let dangGui = false;
    let lanGuiCuoi = 0;

    const guiNgay = async (trangThai) => {
        const payload = { embeds: [embedTrangThai(trangThai)] };
        const comps = typeof layComponents === 'function' ? layComponents(trangThai) : null;
        payload.components = Array.isArray(comps) ? comps : [];
        if (nguon.kieu === 'tuongTac') {
            await tuongTac.editReply(payload);
        } else if (!tinNhan) {
            tinNhan = await nguon.kenh.send(payload);
        } else {
            await tinNhan.edit(payload);
        }
        if (kenhLog) {
            try {
                if (!tinLog) tinLog = await kenhLog.send(payload);
                else await tinLog.edit(payload);
            } catch { }
        }
    };

    const vongGui = async () => {
        dangGui = true;
        try {
            while (trangThaiCho) {
                const trangThai = trangThaiCho;
                trangThaiCho = null;
                const canCho = THOI_GIAN_CAP_NHAT_BANG - (Date.now() - lanGuiCuoi);
                if (canCho > 0) await new Promise(resolve => setTimeout(resolve, canCho));
                try {
                    await guiNgay(trangThai);
                } catch { }
                lanGuiCuoi = Date.now();
            }
        } finally {
            dangGui = false;
        }
    };

    const capNhat = (trangThai) => {
        trangThaiCho = trangThai;
        if (!dangGui) vongGui();
    };
    const choXong = async () => {
        while (dangGui || trangThaiCho) {
            await new Promise(resolve => setTimeout(resolve, 150));
        }
    };
    const ketThucLog = async (embed) => {
        if (!kenhLog || !tinLog) return;
        try {
            await tinLog.edit({ embeds: [embed], components: [] });
        } catch { }
    };

    return { capNhat, choXong, ketThucLog };
}

function laChuSoHuuToken(thongTinToken, userId) {
    return Boolean(thongTinToken?.id) && String(thongTinToken.id) === String(userId);
}

async function xuLyChayQuest(tuongTac) {
    const tokenNguoiDung = lamSachToken(tuongTac.fields.getTextInputValue('o_nhap_token_nguoi_dung'));
    if (!tokenNguoiDung) {
        await tuongTac.reply({ embeds: [embedLoi('Bạn chưa nhập token.')], flags: MessageFlags.Ephemeral });
        return;
    }
    await tuongTac.reply({
        embeds: [embedThongBao('⏳ Đang kiểm tra token', 'Vui lòng chờ trong giây lát...')],
        flags: MessageFlags.Ephemeral,
    });

    let boDieuHanh;
    let thongTinToken = null;
    try {
        boDieuHanh = new GayQuestBoDieuHanh(tokenNguoiDung);
        thongTinToken = await boDieuHanh.layThongTinNguoiDung();
    } catch {
        await tuongTac.editReply({
            embeds: [embedLoi('Token không hợp lệ hoặc đã hết hạn.\nVui lòng kiểm tra lại token.')],
        }).catch(() => { });
        return;
    }

    const dungChuToken = laChuSoHuuToken(thongTinToken, tuongTac.user.id);
    if (!dungChuToken) {
        await tuongTac.editReply({
            embeds: [embedLoi('Token này không phải của bạn.')],
        }).catch(() => { });
        return;
    }

    const nguon = await taoNguonBaoCao(tuongTac);

    let kenhLog = null;
    try {
        const maKenhLog = tuongTac.guildId ? layKenhLog(tuongTac.guildId) : null;
        if (maKenhLog) {
            const k = await clientDiscord.channels.fetch(maKenhLog).catch(() => null);
            if (k && typeof k.isTextBased === 'function' && k.isTextBased()) kenhLog = k;
        }
    } catch { }
    if (kenhLog && nguon.kieu === 'kenh' && nguon.kenh && String(nguon.kenh.id) === String(kenhLog.id)) {
        kenhLog = null;
    }

    const runId = randomUUID();
    const tinHieu = new TinHieuHuy();
    const chuSoHuu = String(tuongTac.user.id);
    // Cache log trong bộ nhớ theo phiên chạy, sẽ gửi và clear sạch khi phiên kết thúc
    const cacheLogPhien = [];
    cacLanChay.set(runId, { chuSoHuu, tinHieu, cacheLog: cacheLogPhien, batDau: new Date() });

    const boNutHuy = (trangThai) => {
        if (trangThai.ketThuc || trangThai.biHuy) return [];
        return [
            new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                    .setCustomId(`huy_quest:${runId}`)
                    .setLabel('HỦY QUEST')
                    .setEmoji('🛑')
                    .setStyle(ButtonStyle.Danger)
            ),
        ];
    };

    const boGui = taoBoGuiTrangThai(nguon, tuongTac, boNutHuy, kenhLog);
    await tuongTac.editReply({
        embeds: [embedThongBao('✅ Đã xác thực token', nguon.moTa, MAU.thanhCong)],
    }).catch(() => { });

    const guiThem = async (payload) => {
        if (nguon.kieu === 'tuongTac') {
            await tuongTac.followUp({ ...payload, flags: MessageFlags.Ephemeral });
        } else {
            await nguon.kenh.send(payload);
        }
    };

    try {
        const ketQua = await boDieuHanh.chayTuDongToanBo({
            onStatus: boGui.capNhat,
            onQuestComplete: (duLieuLog) => {
                cacheLogPhien.push(duLieuLog);
            },
            tinHieu,
        });
        await boGui.choXong();
        const embedCuoi = embedBaoCao(ketQua);
        await guiThem({ embeds: [embedCuoi] });
        await boGui.ketThucLog(embedCuoi);
    } catch (loi) {
        await boGui.choXong();
        const embedLoiHeThong = embedLoi(`Lỗi hệ thống: ${loi.message}`);
        await guiThem({ embeds: [embedLoiHeThong] }).catch(() => { });
        await boGui.ketThucLog(embedLoiHeThong);
    } finally {
        try {
            for (const itemLog of cacheLogPhien) {
                await phatLogQuest(itemLog).catch(() => { });
            }
        } finally {
            cacheLogPhien.length = 0;
            cacLanChay.delete(runId);
        }
    }
}

clientDiscord.on('interactionCreate', async (tuongTac) => {
    try {
        if (tuongTac.isChatInputCommand() && tuongTac.commandName === 'quest') {
            const khungNhapModal = new ModalBuilder()
                .setCustomId('hop_thoai_nhap_token')
                .setTitle('Nhập Discord User Token');
            const oNhapToken = new TextInputBuilder()
                .setCustomId('o_nhap_token_nguoi_dung')
                .setLabel('User Token của bạn')
                .setStyle(TextInputStyle.Short)
                .setPlaceholder('Dán token vào đây...')
                .setRequired(true);
            khungNhapModal.addComponents(new ActionRowBuilder().addComponents(oNhapToken));
            await tuongTac.showModal(khungNhapModal);
            return;
        }

        if (tuongTac.isChatInputCommand() && tuongTac.commandName === 'logquest') {
            const ketQua = await xuLyDatLogQuest(tuongTac.guild, tuongTac.user, tuongTac.channel);
            await tuongTac.reply({
                embeds: [ketQua.embed],
                flags: ketQua.thanhCong ? undefined : MessageFlags.Ephemeral,
            });
            return;
        }

        if (tuongTac.isButton() && tuongTac.customId.startsWith('huy_quest:')) {
            const runId = tuongTac.customId.slice('huy_quest:'.length);
            const lanChay = cacLanChay.get(runId);
            if (!lanChay) {
                await tuongTac.reply({
                    embeds: [embedLoi('Phiên chạy quest này đã kết thúc hoặc không còn tồn tại.')],
                    flags: MessageFlags.Ephemeral,
                });
                return;
            }
            if (String(tuongTac.user.id) !== String(lanChay.chuSoHuu)) {
                await tuongTac.reply({
                    embeds: [embedLoi('Chỉ **người tạo phiên quest** này mới được phép bấm HỦY.')],
                    flags: MessageFlags.Ephemeral,
                });
                return;
            }
            if (lanChay.tinHieu.daHuy) {
                await tuongTac.reply({
                    embeds: [embedThongBao('🛑 Đang hủy...', 'Phiên quest này đã được yêu cầu hủy từ trước.', MAU.canhBao)],
                    flags: MessageFlags.Ephemeral,
                });
                return;
            }
            lanChay.tinHieu.huy(`Đã hủy bởi ${tuongTac.user.username}`);
            await tuongTac.reply({
                embeds: [embedThongBao('🛑 Đã yêu cầu hủy quest', 'Bot đang dừng các quest đang chạy, vui lòng chờ báo cáo cập nhật.', MAU.canhBao)],
                flags: MessageFlags.Ephemeral,
            });
            return;
        }

        if (tuongTac.isModalSubmit() && tuongTac.customId === 'hop_thoai_nhap_token') {
            await xuLyChayQuest(tuongTac);
        }
    } catch (loi) {
        console.error('[Discord Bot] Lỗi tương tác:', loi);
        try {
            if (tuongTac.isRepliable() && !tuongTac.replied && !tuongTac.deferred) {
                await tuongTac.reply({ embeds: [embedLoi('Có lỗi xảy ra, vui lòng thử lại sau.')], flags: MessageFlags.Ephemeral });
            } else if (tuongTac.isRepliable()) {
                await tuongTac.followUp({ embeds: [embedLoi('Có lỗi xảy ra, vui lòng thử lại sau.')], flags: MessageFlags.Ephemeral });
            }
        } catch { }
    }
});

clientDiscord.on('messageCreate', async (tinNhan) => {
    try {
        if (!choPhepLenhPrefix) return;
        if (!tinNhan.guild || tinNhan.author.bot) return;
        const noiDung = String(tinNhan.content || '').trim();
        if (!/^\?logquest(\s|$)/i.test(noiDung)) return;
        const ketQua = await xuLyDatLogQuest(tinNhan.guild, tinNhan.author, tinNhan.channel);
        await tinNhan.reply({ embeds: [ketQua.embed] });
    } catch (loi) {
        console.error('[Discord Bot] Lỗi lệnh prefix:', loi);
    }
});

async function khoiDongBot() {
    if (!MA_TOKEN_BOT) {
        throw new Error('Thiếu DISCORD_BOT_TOKEN. Hãy điền token vào file .env.');
    }
    try {
        await clientDiscord.login(MA_TOKEN_BOT);
    } catch (loi) {
        if (!laLoiIntent(loi) || !clientDiscord.options.intents.has(GatewayIntentBits.MessageContent)) {
            throw loi;
        }
        choPhepLenhPrefix = false;
        console.warn('[Discord Bot] Message Content Intent chưa được bật — lệnh ?logquest sẽ không hoạt động.');
        console.warn('[Discord Bot] Bật tại: Developer Portal > Bot > Privileged Gateway Intents > Message Content Intent.');
        console.warn('[Discord Bot] Đang kết nối lại bằng slash command /logquest...');
        clientDiscord.options.intents = clientDiscord.options.intents.remove(GatewayIntentBits.MessageContent);
        await clientDiscord.login(MA_TOKEN_BOT);
    }
}

if (require.main === module) {
    process.on('unhandledRejection', (loi) => {
        console.error('[Discord Bot] Unhandled rejection:', loi);
    });
    khoiDongBot().catch((loi) => {
        console.error('[Discord Bot] Không thể khởi động:', loi.message);
        process.exitCode = 1;
    });
}

Object.assign(module.exports, {
    GayQuest,
    GayQuestBoDieuHanh,
    chaySongSong,
    TinHieuHuy,
    khoiDongBot,
    clientDiscord,

    _noiBo: {
        phanTichNoiDungEnv,
        embedTrangThai,
        embedBaoCao,
        embedLogQuest,
        embedThongBao,
        embedLoi,
        thanhTienDo,
        layThuongCuaQuest,
        laChuSoHuuToken,
        cacheKenhLog,
        layKenhLog,
        datKenhLog,
        xoaKenhLog,
        tatCaKenhLog,
        taoBoGuiTrangThai,
        cacLanChay,
    },
});
