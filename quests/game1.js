const { taoKetNoiDiscord } = require('../bot');

function choCoTheHuy(ms, tinHieu) {
    if (typeof tinHieu?.cho === 'function') return tinHieu.cho(ms);
    return new Promise((resolve) => setTimeout(() => resolve(true), ms));
}

class GayQuestChoiGameMayTinh {
    constructor(tokenNguoiDung, hamGhiLog = console.log) {
        this.tokenNguoiDung = tokenNguoiDung;
        this.hamGhiLog = hamGhiLog;
    }
    kiemTraHoTro(loaiNhiemVu) {
        return loaiNhiemVu === 'PLAY_ON_DESKTOP';
    }
    layMaUngDung(thongTinQuest) {
        const danhSachTacVu = typeof thongTinQuest.getTasks === 'function'
            ? thongTinQuest.getTasks()
            : (thongTinQuest.config?.task_config_v2?.tasks ?? thongTinQuest.config?.task_config?.tasks);
        const doiTuongApp = danhSachTacVu?.PLAY_ON_DESKTOP?.applications?.[0];
        return (typeof doiTuongApp === 'object' ? doiTuongApp?.id : doiTuongApp)
            ?? thongTinQuest.config?.application?.id
            ?? thongTinQuest.config?.application_id
            ?? thongTinQuest.config?.applicationId
            ?? null;
    }
    async lamNhiemVu(thongTinQuest, tinHieu) {
        const tenNhiemVu = thongTinQuest.name;
        const thoiGianMucTieu = Math.max(1, Number(thongTinQuest.getTarget()) || 0);
        let tienDoHienTai = Math.max(0, Number(thongTinQuest.getProgress()) || 0);
        this.hamGhiLog(`[Game Máy Tính] Bắt đầu chơi: ${tenNhiemVu} (Mục tiêu: ${thoiGianMucTieu}s | Hiện tại: ${tienDoHienTai}s)`);
        const ketNoi = taoKetNoiDiscord(this.tokenNguoiDung);
        const maUngDung = this.layMaUngDung(thongTinQuest);
        if (!maUngDung) {
            return { thanhCong: false, thongBao: 'Không xác định được application_id của quest.' };
        }
        const docTienDo = (payload) => {
            if (typeof thongTinQuest.layTienDoTuPhanHoi === 'function') {
                return thongTinQuest.layTienDoTuPhanHoi(payload);
            }
            return payload?.progress?.PLAY_ON_DESKTOP?.value ?? null;
        };
        const guiHeartbeat = (terminal) => ketNoi.post(`/quests/${thongTinQuest.id}/heartbeat`, {
            body: { application_id: maUngDung, terminal },
        });

        let soLuotGui = 0;
        let soLanKhongTang = 0;
        const soGiayCanCay = Math.max(0, thoiGianMucTieu - tienDoHienTai);
        const soLuotToiDa = Math.ceil(soGiayCanCay / 10) + 15;
        while (!thongTinQuest.isCompleted() && soLuotGui < soLuotToiDa) {
            if (tinHieu?.daHuy) {
                this.hamGhiLog(`[Game Máy Tính] Đã hủy quest: ${tenNhiemVu}`);
                return { thanhCong: false, daHuy: true, thongBao: 'Đã hủy theo yêu cầu' };
            }
            const tienDoTruoc = tienDoHienTai;
            try {
                const ketQua = await guiHeartbeat(false);
                thongTinQuest.refreshStatus(ketQua);
                const tienDo = docTienDo(ketQua);
                if (typeof tienDo === 'number') {
                    tienDoHienTai = Math.max(tienDoHienTai, tienDo);
                    if (tienDoHienTai >= thoiGianMucTieu) break;
                }
                if (tienDoHienTai > tienDoTruoc) {
                    soLanKhongTang = 0;
                } else {
                    soLanKhongTang++;
                }
                if ((tienDoHienTai >= thoiGianMucTieu * 0.95 && soLanKhongTang >= 3) || soLanKhongTang >= 8) {
                    try {
                        const ketQuaChot = await guiHeartbeat(true);
                        thongTinQuest.refreshStatus(ketQuaChot);
                        const tienDoChot = docTienDo(ketQuaChot);
                        if (typeof tienDoChot === 'number') tienDoHienTai = Math.max(tienDoHienTai, tienDoChot);
                    } catch { }
                    break;
                }
            } catch (loi) {
                soLanKhongTang++;
                this.hamGhiLog(`[Game Máy Tính] Lỗi heartbeat: ${loi.message}`);
                const noiDungLoi = String(loi.message || '').toLowerCase();
                if (noiDungLoi.includes('403') || noiDungLoi.includes('404') || noiDungLoi.includes('hết hạn') || soLanKhongTang >= 8) break;
                if (!(await choCoTheHuy(3000, tinHieu))) {
                    return { thanhCong: false, daHuy: true, thongBao: 'Đã hủy theo yêu cầu' };
                }
            }
            if (thongTinQuest.isCompleted()) break;
            const doTreNgauNhien = Math.floor(Math.random() * 500) + 200;
            if (!(await choCoTheHuy(10500 + doTreNgauNhien, tinHieu))) {
                this.hamGhiLog(`[Game Máy Tính] Đã hủy quest: ${tenNhiemVu}`);
                return { thanhCong: false, daHuy: true, thongBao: 'Đã hủy theo yêu cầu' };
            }
            soLuotGui++;
        }
        if (tinHieu?.daHuy) {
            this.hamGhiLog(`[Game Máy Tính] Đã hủy quest: ${tenNhiemVu}`);
            return { thanhCong: false, daHuy: true, thongBao: 'Đã hủy theo yêu cầu' };
        }
        try {
            const ketQuaKetThuc = await guiHeartbeat(true);
            thongTinQuest.refreshStatus(ketQuaKetThuc);
            const tienDoCuoi = docTienDo(ketQuaKetThuc);
            if (typeof tienDoCuoi === 'number') tienDoHienTai = Math.max(tienDoHienTai, tienDoCuoi);
        } catch { }
        if (!thongTinQuest.isCompleted()) {
            try {
                const ds = await ketNoi.get('/quests/@me');
                const capNhat = (ds?.quests || []).find(q => q.id === thongTinQuest.id);
                if (capNhat) thongTinQuest.refreshStatus(capNhat);
            } catch { }
        }
        const daXong = thongTinQuest.isCompleted() || tienDoHienTai >= thoiGianMucTieu;
        return {
            thanhCong: daXong,
            thongBao: daXong
                ? `Đã hoàn thành chơi game PC: ${tenNhiemVu}`
                : `Chưa hoàn thành game PC (${soLuotGui}/${soLuotToiDa} lượt): ${tenNhiemVu}`,
        };
    }
}
module.exports = { GayQuestChoiGameMayTinh };
