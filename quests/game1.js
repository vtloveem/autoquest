const { taoKetNoiDiscord } = require('../bot');
const CHU_KY_HEARTBEAT_MS = 15000;
const SO_LAN_CHOT_TOI_DA = 5;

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
            const prog = payload?.progress ?? payload?.user_status?.progress ?? payload?.userStatus?.progress;
            return prog?.PLAY_ON_DESKTOP?.value ?? null;
        };

        const guiHeartbeat = (terminal) => ketNoi.post(`/quests/${thongTinQuest.id}/heartbeat`, {
            body: { application_id: maUngDung, terminal },
        });

        const dongBoTuServer = async () => {
            try {
                const phanHoi = await ketNoi.get('/quests/@me');
                const questMoi = (phanHoi?.quests || []).find((q) => q.id === thongTinQuest.id);
                if (questMoi?.user_status) {
                    thongTinQuest.refreshStatus(questMoi.user_status);
                    const td = Number(thongTinQuest.getProgress());
                    if (Number.isFinite(td)) tienDoHienTai = Math.max(tienDoHienTai, td);
                }
            } catch { }
        };

        const ketThucDoHuy = () => {
            this.hamGhiLog(`[Game Máy Tính] Đã hủy quest: ${tenNhiemVu}`);
            return { thanhCong: false, daHuy: true, thongBao: 'Đã hủy theo yêu cầu' };
        };

        let soLuotGui = 0;
        let soLuotKhongTang = 0;
        let soLanChot = 0;
        const soGiayCanCay = Math.max(0, thoiGianMucTieu - tienDoHienTai);
        const soLuotToiDa = Math.ceil(soGiayCanCay / 15) + 45;

        while (!thongTinQuest.isCompleted() && soLuotGui < soLuotToiDa) {
            if (tinHieu?.daHuy) return ketThucDoHuy();
            try {
                const ketQua = await guiHeartbeat(false);
                thongTinQuest.refreshStatus(ketQua);
                const tienDo = docTienDo(ketQua);
                if (typeof tienDo === 'number') {
                    if (tienDo > tienDoHienTai) {
                        tienDoHienTai = tienDo;
                        soLuotKhongTang = 0;
                    } else {
                        soLuotKhongTang++;
                    }
                    if (tienDoHienTai >= thoiGianMucTieu) break;
                } else {
                    soLuotKhongTang++;
                }
            } catch (loi) {
                this.hamGhiLog(`[Game Máy Tính] Lỗi heartbeat: ${loi.message}`);
                const noiDungLoi = String(loi.message || '').toLowerCase();
                if (noiDungLoi.includes('403') || noiDungLoi.includes('404') || noiDungLoi.includes('hết hạn')) break;
                const choLoi = noiDungLoi.includes('429') ? 6000 : 3000;
                if (!(await choCoTheHuy(choLoi, tinHieu))) return ketThucDoHuy();
                soLuotGui++;
                continue;
            }

            if (thongTinQuest.isCompleted()) break;

            // Xử lý chống treo 99%: nếu gần đích mà tiến độ đứng yên >= 3 nhịp -> gửi terminal: true để flush và kiểm tra server
            const ganDich = tienDoHienTai >= Math.max(0, thoiGianMucTieu - 15);
            if (ganDich && soLuotKhongTang >= 3) {
                soLanChot++;
                try {
                    const ketQuaChot = await guiHeartbeat(true);
                    thongTinQuest.refreshStatus(ketQuaChot);
                } catch { }
                if (!(await choCoTheHuy(1500, tinHieu))) return ketThucDoHuy();
                await dongBoTuServer();
                if (thongTinQuest.isCompleted() || tienDoHienTai >= thoiGianMucTieu) break;
                soLuotKhongTang = 0;
                if (soLanChot >= SO_LAN_CHOT_TOI_DA) break;
            }

            const doTreNgauNhien = Math.floor(Math.random() * 500) + 200;
            if (!(await choCoTheHuy(CHU_KY_HEARTBEAT_MS + doTreNgauNhien, tinHieu))) return ketThucDoHuy();
            soLuotGui++;
        }

        if (tinHieu?.daHuy) return ketThucDoHuy();

        try {
            const ketQuaKetThuc = await guiHeartbeat(true);
            thongTinQuest.refreshStatus(ketQuaKetThuc);
        } catch { }

        if (!thongTinQuest.isCompleted()) {
            if (!(await choCoTheHuy(1500, tinHieu))) return ketThucDoHuy();
            await dongBoTuServer();
        }

        const daXong = thongTinQuest.isCompleted() || tienDoHienTai >= thoiGianMucTieu;
        return {
            thanhCong: daXong,
            thongBao: daXong
                ? `Đã hoàn thành chơi game PC: ${tenNhiemVu}`
                : `Chưa hoàn thành game PC (${Math.floor(tienDoHienTai)}/${thoiGianMucTieu}s): ${tenNhiemVu}`,
        };
    }
}

module.exports = { GayQuestChoiGameMayTinh };
