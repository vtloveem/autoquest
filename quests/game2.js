const { taoKetNoiDiscord, USER_AGENT, taoClientProps, layBuildNumberMoiNhat, lamSachToken } = require('../bot');
const THOI_GIAN_CHO_MANG = 15000;
const CHU_KY_HEARTBEAT_MS = 15000;
const SO_LAN_CHOT_TOI_DA = 5;

function choCoTheHuy(ms, tinHieu) {
    if (typeof tinHieu?.cho === 'function') return tinHieu.cho(ms);
    return new Promise((resolve) => setTimeout(() => resolve(true), ms));
}

class GayQuestChoiGameDiscord {
    constructor(tokenNguoiDung, hamGhiLog = console.log) {
        this.tokenNguoiDung = tokenNguoiDung;
        this.hamGhiLog = hamGhiLog;
    }

    kiemTraHoTro(loaiNhiemVu) {
        return loaiNhiemVu === 'PLAY_ACTIVITY' || loaiNhiemVu === 'STREAM_ON_DESKTOP';
    }

    hoTroDuPhong(loaiNhiemVu) {
        return typeof loaiNhiemVu === 'string'
            && (loaiNhiemVu.toUpperCase().includes('ACTIVITY') || loaiNhiemVu === 'STREAM_ON_DESKTOP');
    }

    async lamNhiemVu(thongTinQuest, tinHieu) {
        const tenNhiemVu = thongTinQuest.name;
        const thoiGianMucTieu = Math.max(0, Number(thongTinQuest.getTarget()) || 0);
        let tienDoHienTai = Math.max(0, Number(thongTinQuest.getProgress()) || 0);
        this.hamGhiLog(`[Game Discord] Bắt đầu hoạt động: ${tenNhiemVu} (Mục tiêu: ${thoiGianMucTieu}s | Hiện tại: ${tienDoHienTai}s)`);
        const ketNoi = taoKetNoiDiscord(this.tokenNguoiDung);

        if (!thongTinQuest.isEnrolled()) {
            try {
                const resEnroll = await ketNoi.post(`/quests/${thongTinQuest.id}/enroll`, {
                    body: { location: 11, is_targeted: false, metadata_raw: null }
                });
                thongTinQuest.refreshStatus(resEnroll);
            } catch { }
        }

        const khoaPhatLuong = 'call:0:1';
        const docTienDo = (payload) => {
            if (typeof thongTinQuest.layTienDoTuPhanHoi === 'function') {
                return thongTinQuest.layTienDoTuPhanHoi(payload);
            }
            const prog = payload?.progress ?? payload?.user_status?.progress ?? payload?.userStatus?.progress;
            return prog?.[thongTinQuest.detectTaskType?.()]?.value ?? null;
        };

        const guiHeartbeat = (terminal) => ketNoi.post(`/quests/${thongTinQuest.id}/heartbeat`, {
            body: { stream_key: khoaPhatLuong, terminal },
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

        let soLuotGui = 0;
        let soLuotKhongTang = 0;
        let soLanChot = 0;
        const soGiayCanCay = Math.max(0, thoiGianMucTieu - tienDoHienTai);
        const soLuotToiDa = Math.ceil(soGiayCanCay / 15) + 45;
        const ketThucDoHuy = () => {
            this.hamGhiLog(`[Game Discord] Đã hủy quest: ${tenNhiemVu}`);
            return { thanhCong: false, daHuy: true, thongBao: 'Đã hủy theo yêu cầu' };
        };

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
                } else {
                    soLuotKhongTang++;
                }
                if (ketQua?.completed_at || thongTinQuest.isCompleted() || (typeof tienDo === 'number' && tienDo >= thoiGianMucTieu)) {
                    break;
                }
            } catch (loi) {
                this.hamGhiLog(`[Game Discord] Lỗi heartbeat: ${loi.message}`);
                const noiDungLoi = String(loi.message || '').toLowerCase();
                if (noiDungLoi.includes('403') || noiDungLoi.includes('404') || noiDungLoi.includes('hết hạn')) break;
                const choLoi = noiDungLoi.includes('429') ? 6000 : 3000;
                if (!(await choCoTheHuy(choLoi, tinHieu))) return ketThucDoHuy();
                soLuotGui++;
                continue;
            }

            if (thongTinQuest.isCompleted()) break;

            // Chống treo 99%: nếu gần đích mà tiến độ đứng yên >= 3 nhịp -> flush terminal: true và đồng bộ server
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
                ? `Đã hoàn thành hoạt động Discord: ${tenNhiemVu}`
                : `Chưa hoàn thành hoạt động Discord (${Math.floor(tienDoHienTai)}/${thoiGianMucTieu}s): ${tenNhiemVu}`,
        };
    }
}

class GayQuestHoatDongNhung {
    constructor(tokenNguoiDung, hamGhiLog = () => { }) {
        this.tokenNguoiDung = typeof lamSachToken === 'function'
            ? lamSachToken(tokenNguoiDung)
            : String(tokenNguoiDung || '').replace(/^Bot\s+/i, '').replace(/^[ "']+|[ "']+$/g, '').trim();
        this.hamGhiLog = hamGhiLog;
        this._tinHieu = null;
    }

    _taoSignal() {
        const hetGio = AbortSignal.timeout(THOI_GIAN_CHO_MANG);
        const nutHuy = this._tinHieu?.signal;
        if (nutHuy && typeof AbortSignal.any === 'function') {
            try { return AbortSignal.any([hetGio, nutHuy]); } catch { return hetGio; }
        }
        return hetGio;
    }

    kiemTraHoTro(loaiNhiemVu) {
        return loaiNhiemVu === 'ACHIEVEMENT_IN_ACTIVITY' || loaiNhiemVu === 'LAUNCH_ACTIVITY';
    }

    layMaUngDung(thongTinQuest) {
        const dsTasks = thongTinQuest.getTasks ? thongTinQuest.getTasks() : (thongTinQuest.config?.task_config_v2?.tasks || thongTinQuest.config?.task_config?.tasks);
        const taskHoatDong = dsTasks?.ACHIEVEMENT_IN_ACTIVITY || dsTasks?.LAUNCH_ACTIVITY;
        let danhSachUngDung = taskHoatDong?.applications;
        if (!danhSachUngDung && dsTasks) {
            const khoaActivity = Object.keys(dsTasks).find(k => k.toUpperCase().includes('ACTIVITY'));
            if (khoaActivity && dsTasks[khoaActivity]?.applications) {
                danhSachUngDung = dsTasks[khoaActivity].applications;
            }
        }
        if (Array.isArray(danhSachUngDung) && danhSachUngDung.length > 0) {
            const ungDungDau = danhSachUngDung[0];
            if (typeof ungDungDau === 'string') return ungDungDau;
            if (ungDungDau && typeof ungDungDau === 'object' && ungDungDau.id) return String(ungDungDau.id);
        }
        if (thongTinQuest.config?.application?.id) return String(thongTinQuest.config.application.id);
        if (thongTinQuest.config?.application_id) return String(thongTinQuest.config.application_id);
        if (thongTinQuest.config?.applicationId) return String(thongTinQuest.config.applicationId);
        return null;
    }

    async taoSuperProps() {
        const props = typeof taoClientProps === 'function' ? taoClientProps() : {};
        try {
            props.client_build_number = await layBuildNumberMoiNhat();
        } catch { }
        return Buffer.from(JSON.stringify(props)).toString('base64');
    }

    async layMaUyQuyen(tokenNguoiDung, maUngDung, redirectUri = null) {
        let urlUyQuyen = `https://discord.com/api/v9/oauth2/authorize?client_id=${maUngDung}&response_type=code&scope=identify`;
        if (redirectUri) {
            urlUyQuyen += `&redirect_uri=${encodeURIComponent(redirectUri)}`;
        }
        const superProps = await this.taoSuperProps();
        const phanHoi = await fetch(urlUyQuyen, {
            method: 'POST',
            headers: {
                'Authorization': tokenNguoiDung,
                'Content-Type': 'application/json',
                'User-Agent': USER_AGENT,
                'origin': 'https://discord.com',
                'referer': 'https://discord.com/channels/@me',
                'x-super-properties': superProps,
                'x-discord-locale': 'vi',
                'x-discord-timezone': 'Asia/Saigon',
                'sec-fetch-dest': 'empty',
                'sec-fetch-mode': 'cors',
                'sec-fetch-site': 'same-origin'
            },
            body: JSON.stringify({ authorize: true, permissions: '0' }),
            redirect: 'manual',
            signal: this._taoSignal()
        });

        const viTriChuyenHuong = phanHoi.headers.get('location');
        if (viTriChuyenHuong) {
            const timThay = viTriChuyenHuong.match(/[?&]code=([^&]+)/);
            if (timThay) return decodeURIComponent(timThay[1]);
        }

        const duLieuText = await phanHoi.text();
        let duLieu = null;
        try {
            duLieu = duLieuText ? JSON.parse(duLieuText) : null;
        } catch { }

        if (duLieu && typeof duLieu === 'object') {
            if (typeof duLieu.code === 'string' && duLieu.code) return duLieu.code;
            if (typeof duLieu.location === 'string') {
                const timThay = duLieu.location.match(/[?&]code=([^&]+)/);
                if (timThay) return decodeURIComponent(timThay[1]);
            }
            if (duLieu.message) {
                throw new Error(`Discord OAuth2 lỗi: ${duLieu.message}`);
            }
        }
        throw new Error(`Không thể lấy mã ủy quyền code từ Discord (HTTP ${phanHoi.status})${duLieuText ? ': ' + duLieuText.slice(0, 200) : ''}`);
    }

    async doiTokenTroChoi(maUngDung, maUyQuyen, maNhiemVu) {
        const urlTroChoi = `https://${maUngDung}.discordsays.com/.proxy/acf/authorize`;
        const phanHoi = await fetch(urlTroChoi, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'User-Agent': USER_AGENT,
                'origin': `https://${maUngDung}.discordsays.com`,
                'referer': `https://${maUngDung}.discordsays.com/`,
                'X-Discord-Activity-Id': String(maUngDung),
                'X-Discord-Hostname': `${maUngDung}.discordsays.com`
            },
            body: JSON.stringify({ code: maUyQuyen, activityId: String(maUngDung) }),
            signal: this._taoSignal()
        });
        let tokenTroChoi = phanHoi.headers.get('x-auth-token');
        const duLieuText = await phanHoi.text();
        if (duLieuText) {
            try {
                const duLieu = JSON.parse(duLieuText);
                if (duLieu.token) tokenTroChoi = duLieu.token;
                else if (duLieu.auth_token) tokenTroChoi = duLieu.auth_token;
                else if (duLieu.data?.token) tokenTroChoi = duLieu.data.token;
                else if (duLieu.access_token) tokenTroChoi = duLieu.access_token;
            } catch { }
        }
        if (!tokenTroChoi) {
            throw new Error(`Không lấy được token trò chơi từ discordsays.com (HTTP ${phanHoi.status}): ${duLieuText.slice(0, 200)}`);
        }
        return tokenTroChoi;
    }

    async guiTienDoThanhTich(maUngDung, maNhiemVu, tokenTroChoi, tienDoMucTieu) {
        const urlTienDo = `https://${maUngDung}.discordsays.com/.proxy/acf/quest/progress`;
        const phanHoi = await fetch(urlTienDo, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'User-Agent': USER_AGENT,
                'origin': `https://${maUngDung}.discordsays.com`,
                'referer': `https://${maUngDung}.discordsays.com/`,
                'X-Auth-Token': tokenTroChoi,
                'X-Discord-Quest-ID': String(maNhiemVu),
                'X-Discord-Activity-Id': String(maUngDung),
                'X-Discord-Hostname': `${maUngDung}.discordsays.com`
            },
            body: JSON.stringify({ progress: Number(tienDoMucTieu), quest_id: String(maNhiemVu) }),
            signal: this._taoSignal()
        });
        if (!phanHoi.ok) {
            const loiText = await phanHoi.text().catch(() => '');
            throw new Error(`Gửi tiến độ thất bại (HTTP ${phanHoi.status}): ${loiText.slice(0, 200)}`);
        }
        return true;
    }

    async thuHoiUyQuyen(tokenNguoiDung, maUngDung) {
        try {
            const urlThuHoi = `https://discord.com/api/v9/oauth2/tokens/${maUngDung}`;
            const superProps = await this.taoSuperProps();
            const phanHoi = await fetch(urlThuHoi, {
                method: 'DELETE',
                headers: {
                    'Authorization': tokenNguoiDung,
                    'User-Agent': USER_AGENT,
                    'origin': 'https://discord.com',
                    'referer': 'https://discord.com/channels/@me',
                    'x-super-properties': superProps
                },
                signal: this._taoSignal()
            });
            return phanHoi.ok;
        } catch {
            return false;
        }
    }

    async lamNhiemVu(thongTinQuest, tinHieu) {
        const tenNhiemVu = thongTinQuest.name;
        this._tinHieu = tinHieu || null;
        const ketThucDoHuy = () => {
            this.hamGhiLog(`[Hoạt động Discord] Đã hủy quest: ${tenNhiemVu}`);
            return { thanhCong: false, daHuy: true, thongBao: 'Đã hủy theo yêu cầu' };
        };
        if (tinHieu?.daHuy) return ketThucDoHuy();
        if (thongTinQuest.isCompleted()) {
            this.hamGhiLog(`[Hoạt động Discord] Nhiệm vụ ${tenNhiemVu} đã hoàn thành từ trước.`);
            return { thanhCong: true, thongBao: 'Đã hoàn thành từ trước: ' + tenNhiemVu };
        }
        const maUngDung = this.layMaUngDung(thongTinQuest);
        if (!maUngDung) {
            this.hamGhiLog(`[Hoạt động Discord] Bỏ qua ${tenNhiemVu}: Không trích xuất được mã ứng dụng (application_id).`);
            return { thanhCong: false, thongBao: 'Không trích xuất được mã ứng dụng (application_id)' };
        }
        const tienDoMucTieu = thongTinQuest.getTarget() || 1;
        const tienDoHienTai = thongTinQuest.getProgress();
        this.hamGhiLog(`[Hoạt động Discord] Bắt đầu tự động: ${tenNhiemVu} (App: ${maUngDung} | Mục tiêu: ${tienDoMucTieu} | Hiện tại: ${tienDoHienTai})`);
        try {
            this.hamGhiLog(`[Hoạt động Discord] Đang yêu cầu cấp quyền OAuth2 từ Discord API...`);
            let maUyQuyen = await this.layMaUyQuyen(this.tokenNguoiDung, maUngDung);
            this.hamGhiLog(`[Hoạt động Discord] Đã lấy mã ủy quyền OAuth2.`);
            this.hamGhiLog(`[Hoạt động Discord] Đang kết nối tới discordsays.com ACF proxy...`);
            let tokenTroChoi = null;
            try {
                tokenTroChoi = await this.doiTokenTroChoi(maUngDung, maUyQuyen, thongTinQuest.id);
            } catch {
                maUyQuyen = await this.layMaUyQuyen(this.tokenNguoiDung, maUngDung, `https://${maUngDung}.discordsays.com`);
                tokenTroChoi = await this.doiTokenTroChoi(maUngDung, maUyQuyen, thongTinQuest.id);
            }
            this.hamGhiLog(`[Hoạt động Discord] Đã xác thực phiên trò chơi thành công.`);
            if (tinHieu?.daHuy) return ketThucDoHuy();
            this.hamGhiLog(`[Hoạt động Discord] Đang gửi chốt tiến độ thành tích (${tienDoMucTieu}/${tienDoMucTieu})...`);
            await this.guiTienDoThanhTich(maUngDung, thongTinQuest.id, tokenTroChoi, tienDoMucTieu);
            this.hamGhiLog(`[Hoạt động Discord] Gửi tiến độ thành tích thành công!`);
            await this.thuHoiUyQuyen(this.tokenNguoiDung, maUngDung);

            const ketNoi = taoKetNoiDiscord(this.tokenNguoiDung);
            for (let lan = 0; lan < 2; lan++) {
                if (!(await choCoTheHuy(1500, tinHieu))) return ketThucDoHuy();
                try {
                    const phanHoi = await ketNoi.get('/quests/@me');
                    const questMoi = (phanHoi.quests || []).find(q => q.id === thongTinQuest.id);
                    if (questMoi && questMoi.user_status) {
                        thongTinQuest.refreshStatus(questMoi.user_status);
                    }
                    if (thongTinQuest.isCompleted()) break;
                } catch (loiLamMoi) {
                    this.hamGhiLog(`[Hoạt động Discord] Lỗi cập nhật trạng thái sau khi nộp tiến độ: ${loiLamMoi.message}`);
                }
            }

            if (thongTinQuest.isCompleted()) {
                this.hamGhiLog(`[Hoạt động Discord] Đã hoàn thành 100% nhiệm vụ: ${tenNhiemVu}`);
            } else {
                this.hamGhiLog(`[Hoạt động Discord] Đã gửi tiến độ hoàn tất cho ${tenNhiemVu}.`);
            }
            return {
                thanhCong: true,
                thongBao: thongTinQuest.isCompleted()
                    ? ('Đã hoàn thành 100% nhiệm vụ: ' + tenNhiemVu)
                    : ('Đã gửi tiến độ hoàn tất cho ' + tenNhiemVu)
            };
        } catch (loi) {
            if (this._tinHieu?.daHuy) return ketThucDoHuy();
            this.hamGhiLog(`[Hoạt động Discord] Lỗi khi thực hiện nhiệm vụ ${tenNhiemVu}: ${loi.message}`);
            try {
                await this.thuHoiUyQuyen(this.tokenNguoiDung, maUngDung);
            } catch { }
            return { thanhCong: false, thongBao: 'Lỗi: ' + loi.message };
        }
    }
}

module.exports = { GayQuestChoiGameDiscord, GayQuestHoatDongNhung };
