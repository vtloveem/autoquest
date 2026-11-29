const { taoKetNoiDiscord } = require('../bot');
const SO_LUOT_TOI_DA = 1200;
const SO_LAN_CHOT_TOI_DA = 12;
const BUOC_NHAY_MAC_DINH = 7;
const KHOANG_DU_PHONG_TUONG_LAI = 8; // Giữ mức 8s (thấp hơn giới hạn 10s của Discord) để tránh lệch đồng hồ bị kẹt 99%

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
        const thoiDiemDangKy = new Date(
            thongTinQuest.userStatus?.enrolled_at || thongTinQuest.userStatus?.enrolledAt || Date.now()
        ).getTime();
        const mocBatDau = Number.isFinite(thoiDiemDangKy) ? thoiDiemDangKy : Date.now();
        this.hamGhiLog(`[Xem Video] Bắt đầu: ${tenNhiemVu} (Mục tiêu: ${thoiGianMucTieu}s)`);
        const ketNoi = taoKetNoiDiscord(this.tokenNguoiDung);

        const docTienDo = (payload) => {
            if (typeof thongTinQuest.layTienDoTuPhanHoi === 'function') {
                return thongTinQuest.layTienDoTuPhanHoi(payload);
            }
            const prog = payload?.progress ?? payload?.user_status?.progress ?? payload?.userStatus?.progress;
            return prog?.WATCH_VIDEO?.value ?? prog?.WATCH_VIDEO_ON_MOBILE?.value ?? null;
        };

        const guiTienDo = async (timestamp) => {
            const ketQua = await ketNoi.post(`/quests/${thongTinQuest.id}/video-progress`, {
                body: { timestamp },
            });
            if (ketQua) thongTinQuest.refreshStatus(ketQua);
            return ketQua;
        };

        const dongBoTuServer = async () => {
            try {
                const phanHoi = await ketNoi.get('/quests/@me');
                const questMoi = (phanHoi?.quests || []).find((q) => q.id === thongTinQuest.id);
                if (questMoi?.user_status) {
                    thongTinQuest.refreshStatus(questMoi.user_status);
                    return Number(thongTinQuest.getProgress()) || 0;
                }
            } catch { }
            return null;
        };

        const daHuy = () => Boolean(tinHieu?.daHuy);
        const ketThucDoHuy = () => {
            this.hamGhiLog(`[Xem Video] Đã hủy quest: ${tenNhiemVu}`);
            return { thanhCong: false, daHuy: true, thongBao: 'Đã hủy theo yêu cầu' };
        };

        let tienDoHienTai = Math.max(0, Number(thongTinQuest.getProgress()) || 0);
        let daHoanThanh = false;
        let soLanThuChot = 0;
        let thongBaoLoi = null;

        for (let luotLap = 0; luotLap < SO_LUOT_TOI_DA; luotLap++) {
            if (daHuy()) return ketThucDoHuy();
            if (thongTinQuest.isCompleted()) {
                daHoanThanh = true;
                break;
            }

            const thoiGianTroiQua = Math.max(0, (Date.now() - mocBatDau) / 1000);
            const tienDoToiDaChoPhep = thoiGianTroiQua + KHOANG_DU_PHONG_TUONG_LAI;

            // Giai đoạn chốt cuối (tránh treo 99% do số lẻ hoặc server chưa đóng completed_at)
            if (tienDoHienTai >= thoiGianMucTieu - 0.5) {
                if (soLanThuChot >= SO_LAN_CHOT_TOI_DA) break;

                // Đảm bảo thời gian thực đã đủ để server chấp nhận mốc chốt
                if (tienDoToiDaChoPhep < thoiGianMucTieu) {
                    const canChoMs = Math.min(2000, Math.ceil((thoiGianMucTieu - tienDoToiDaChoPhep) * 1000) + 250);
                    if (!(await choCoTheHuy(canChoMs, tinHieu))) return ketThucDoHuy();
                    continue;
                }

                soLanThuChot++;
                // Gửi timestamp có phần thập phân tăng nhẹ ở các lần chốt sau để ép Discord đóng completed_at
                const buTruChot = soLanThuChot === 1 ? 0 : (soLanThuChot === 2 ? 0.5 : 1);
                const mocChot = Number((thoiGianMucTieu + buTruChot).toFixed(3));
                try {
                    const ketQuaChot = await guiTienDo(mocChot);
                    const tienDoChot = docTienDo(ketQuaChot);
                    if (typeof tienDoChot === 'number') tienDoHienTai = Math.max(tienDoHienTai, tienDoChot);
                    if (ketQuaChot?.completed_at || thongTinQuest.isCompleted()) {
                        daHoanThanh = true;
                        break;
                    }
                } catch (loi) {
                    thongBaoLoi = loi.message;
                    const noiDungLoi = String(loi.message || '').toLowerCase();
                    if (noiDungLoi.includes('403') || noiDungLoi.includes('404')) break;
                }

                // Kiểm tra tiến độ thực tế trên server để tránh lệch trạng thái (local tưởng 100% nhưng server vẫn 99%)
                if (soLanThuChot >= 2) {
                    const tienDoServer = await dongBoTuServer();
                    if (thongTinQuest.isCompleted()) {
                        daHoanThanh = true;
                        break;
                    }
                    if (typeof tienDoServer === 'number' && tienDoServer < thoiGianMucTieu - 1) {
                        tienDoHienTai = tienDoServer;
                        soLanThuChot = 0;
                        if (!(await choCoTheHuy(1200, tinHieu))) return ketThucDoHuy();
                        continue;
                    }
                }

                if (!(await choCoTheHuy(1500 + Math.floor(Math.random() * 500), tinHieu))) return ketThucDoHuy();
                continue;
            }

            if (tienDoToiDaChoPhep <= tienDoHienTai + 0.5) {
                if (!(await choCoTheHuy(1000, tinHieu))) return ketThucDoHuy();
                continue;
            }

            const buocNhay = Math.min(
                thoiGianMucTieu - tienDoHienTai,
                BUOC_NHAY_MAC_DINH,
                tienDoToiDaChoPhep - tienDoHienTai
            );
            const leNgauNhien = tienDoHienTai + buocNhay < thoiGianMucTieu ? Math.random() * 0.4 : 0;
            const mocGuiLen = Number(Math.min(thoiGianMucTieu, tienDoHienTai + buocNhay + leNgauNhien).toFixed(3));

            if (mocGuiLen <= tienDoHienTai) {
                if (!(await choCoTheHuy(1000, tinHieu))) return ketThucDoHuy();
                continue;
            }

            try {
                const ketQua = await guiTienDo(mocGuiLen);
                const tienDoMoi = docTienDo(ketQua);
                if (typeof tienDoMoi === 'number') {
                    tienDoHienTai = Math.max(tienDoHienTai, tienDoMoi);
                } else if (ketQua && typeof ketQua === 'object') {
                    tienDoHienTai = Math.max(tienDoHienTai, mocGuiLen);
                }
                if (ketQua?.completed_at || thongTinQuest.isCompleted()) {
                    daHoanThanh = true;
                    break;
                }
            } catch (loi) {
                thongBaoLoi = loi.message;
                this.hamGhiLog(`[Xem Video] Lỗi tạm thời: ${loi.message}`);
                const noiDungLoi = String(loi.message || '').toLowerCase();
                if (noiDungLoi.includes('403') || noiDungLoi.includes('404')) break;
                const choLoi = noiDungLoi.includes('429') ? 4000 : 2500;
                if (!(await choCoTheHuy(choLoi, tinHieu))) return ketThucDoHuy();
                continue;
            }

            if (!(await choCoTheHuy(1000 + Math.floor(Math.random() * 350), tinHieu))) return ketThucDoHuy();
        }

        if (daHuy()) return ketThucDoHuy();

        if (!daHoanThanh) {
            try {
                const ketQuaCuoi = await guiTienDo(Number((thoiGianMucTieu + 0.5).toFixed(3)));
                if (ketQuaCuoi?.completed_at || thongTinQuest.isCompleted()) daHoanThanh = true;
            } catch (loi) {
                thongBaoLoi = loi.message;
            }
            if (!daHoanThanh) {
                await dongBoTuServer();
                if (thongTinQuest.isCompleted()) daHoanThanh = true;
            }
        }

        const daXong = daHoanThanh || thongTinQuest.isCompleted();
        return {
            thanhCong: daXong,
            thongBao: daXong
                ? `Đã xem xong video: ${tenNhiemVu}`
                : `Chưa hoàn thành video (${Math.floor(tienDoHienTai)}/${thoiGianMucTieu}s)${thongBaoLoi ? ' - ' + thongBaoLoi : ''}`,
        };
    }
}

module.exports = { GayQuestXemVideo };
