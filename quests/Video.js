const { taoKetNoiDiscord } = require('../bot');
const SO_LUOT_TOI_DA = 1200;

function choCoTheHuy(ms, tinHieu) {
    if (typeof tinHieu?.cho === 'function') return tinHieu.cho(ms);
    return new Promise((resolve) => setTimeout(() => resolve(true), ms));
}

class GayQuestXemVideo {
    constructor(tokenNguoiDung, hamGhiLog = console.log) {
        this.tokenNguoiDung = tokenNguoiDung;
        this.hamGhiLog = hamGhiLog;
    }
    kiemTraHoTro(loaiNhiemVu) {
        return loaiNhiemVu === 'WATCH_VIDEO' || loaiNhiemVu === 'WATCH_VIDEO_ON_MOBILE';
    }
    async lamNhiemVu(thongTinQuest, tinHieu) {
        const tenNhiemVu = thongTinQuest.name;
        const thoiGianMucTieu = Math.max(0, Number(thongTinQuest.getTarget()) || 0);
        const thoiDiemDangKy = new Date(thongTinQuest.userStatus?.enrolled_at || thongTinQuest.userStatus?.enrolledAt || Date.now()).getTime();
        const mocBatDau = Number.isFinite(thoiDiemDangKy) ? thoiDiemDangKy : Date.now();
        this.hamGhiLog(`[Xem Video] Bắt đầu: ${tenNhiemVu} (Mục tiêu: ${thoiGianMucTieu}s)`);
        const ketNoi = taoKetNoiDiscord(this.tokenNguoiDung);

        const docTienDo = (payload) => {
            if (typeof thongTinQuest.layTienDoTuPhanHoi === 'function') {
                return thongTinQuest.layTienDoTuPhanHoi(payload);
            }
            return payload?.progress?.WATCH_VIDEO?.value ?? payload?.progress?.WATCH_VIDEO_ON_MOBILE?.value ?? null;
        };
        const guiTienDo = async (timestamp) => {
            const ketQua = await ketNoi.post(`/quests/${thongTinQuest.id}/video-progress`, {
                body: { timestamp },
            });
            if (ketQua) thongTinQuest.refreshStatus(ketQua);
            return ketQua;
        };

        const daHuy = () => Boolean(tinHieu?.daHuy);
        const ketThucDoHuy = () => {
            this.hamGhiLog(`[Xem Video] Đã hủy quest: ${tenNhiemVu}`);
            return { thanhCong: false, daHuy: true, thongBao: 'Đã hủy theo yêu cầu' };
        };

        let tienDoHienTai = Math.max(0, Number(thongTinQuest.getProgress()) || 0);
        let daHoanThanh = false;
        let daGuiChot = false;
        let soLanKhongTang = 0;
        let thongBaoLoi = null;
        for (let luotLap = 0; luotLap < SO_LUOT_TOI_DA; luotLap++) {
            if (daHuy()) return ketThucDoHuy();
            if (thongTinQuest.isCompleted()) {
                daHoanThanh = true;
                break;
            }
            if (tienDoHienTai >= thoiGianMucTieu) {
                if (daGuiChot) break;
                daGuiChot = true;
                try {
                    const ketQuaChot = await guiTienDo(thoiGianMucTieu);
                    const tienDoChot = docTienDo(ketQuaChot);
                    if (typeof tienDoChot === 'number') tienDoHienTai = Math.max(tienDoHienTai, tienDoChot);
                    if (ketQuaChot?.completed_at || thongTinQuest.isCompleted() || tienDoHienTai >= thoiGianMucTieu) {
                        daHoanThanh = true;
                        break;
                    }
                } catch (loi) {
                    thongBaoLoi = loi.message;
                }
                if (!(await choCoTheHuy(1000, tinHieu))) return ketThucDoHuy();
                continue;
            }
            const thoiGianTroiQua = Math.floor((Date.now() - mocBatDau) / 1000);
            const tienDoToiDaChoPhep = thoiGianTroiQua + 10;
            if (tienDoToiDaChoPhep <= tienDoHienTai) {
                soLanKhongTang++;
                if (thoiGianMucTieu > 0 && tienDoHienTai >= thoiGianMucTieu * 0.95 && soLanKhongTang >= 15) break;
                if (!(await choCoTheHuy(1000, tinHieu))) return ketThucDoHuy();
                continue;
            }
            const buocNhay = Math.min(thoiGianMucTieu - tienDoHienTai, Math.max(10, tienDoToiDaChoPhep - tienDoHienTai));
            const giaTriTiep = tienDoHienTai + buocNhay;
            const mocGuiLen = giaTriTiep >= thoiGianMucTieu ? thoiGianMucTieu : Math.floor(giaTriTiep);
            if (mocGuiLen <= tienDoHienTai) {
                soLanKhongTang++;
                if (soLanKhongTang >= 10) break;
                if (!(await choCoTheHuy(1000, tinHieu))) return ketThucDoHuy();
                continue;
            }
            const tienDoTruoc = tienDoHienTai;
            try {
                const ketQua = await guiTienDo(mocGuiLen);
                const tienDoMoi = docTienDo(ketQua);
                if (typeof tienDoMoi === 'number') {
                    tienDoHienTai = Math.max(tienDoHienTai, tienDoMoi);
                } else if (ketQua && typeof ketQua === 'object') {
                    tienDoHienTai = Math.max(tienDoHienTai, mocGuiLen);
                }
                if (tienDoHienTai > tienDoTruoc) {
                    soLanKhongTang = 0;
                } else {
                    soLanKhongTang++;
                }
                if (ketQua?.completed_at || thongTinQuest.isCompleted()) {
                    daHoanThanh = true;
                    break;
                }
                if (mocGuiLen >= thoiGianMucTieu && soLanKhongTang >= 5) break;
                if (soLanKhongTang >= 20) break;
            } catch (loi) {
                thongBaoLoi = loi.message;
                soLanKhongTang++;
                this.hamGhiLog(`[Xem Video] Lỗi tạm thời: ${loi.message}`);
                const noiDungLoi = String(loi.message || '').toLowerCase();
                if (noiDungLoi.includes('403') || noiDungLoi.includes('404')) break;
                if (soLanKhongTang >= 15) break;
                if (!(await choCoTheHuy(2500, tinHieu))) return ketThucDoHuy();
            }
            if (!(await choCoTheHuy(800 + Math.floor(Math.random() * 400), tinHieu))) return ketThucDoHuy();
        }

        if (daHuy()) return ketThucDoHuy();

        if (!daHoanThanh) {
            try {
                const ketQuaCuoi = await guiTienDo(thoiGianMucTieu);
                if (ketQuaCuoi?.completed_at || thongTinQuest.isCompleted()) daHoanThanh = true;
            } catch (loi) {
                thongBaoLoi = loi.message;
            }
        }

        const daXong = daHoanThanh || thongTinQuest.isCompleted() || tienDoHienTai >= thoiGianMucTieu;
        return {
            thanhCong: daXong,
            thongBao: daXong
                ? `Đã xem xong video: ${tenNhiemVu}`
                : `Chưa hoàn thành video (${tienDoHienTai}/${thoiGianMucTieu}s)${thongBaoLoi ? ' - ' + thongBaoLoi : ''}`,
        };
    }
}
module.exports = { GayQuestXemVideo };
