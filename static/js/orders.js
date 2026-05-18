document.addEventListener('DOMContentLoaded', () => {
    if (!isOrdersTab) return;

    let pendingIds = new Set();
    let orderDetailModal;
    if(document.getElementById('orderDetailModal')) {
        orderDetailModal = new bootstrap.Modal(document.getElementById('orderDetailModal'), { backdrop: 'static' });
    }
    let currentViewingOrder = null;
    let chatRefreshInterval = null;

    window.myPersonalAds_OrdersTab = [];
    window.autoUpdateAds = window.autoUpdateAds || new Set();

    const bFree = document.getElementById('bankFreedom');
    if(bFree) bFree.addEventListener('input', function() { this.value = this.value.replace(/[^0-9.]/g, ''); });
    const bBCC = document.getElementById('bankBCC');
    if(bBCC) bBCC.addEventListener('input', function() { this.value = this.value.replace(/[^0-9.]/g, ''); });

    function getTimestampStr() {
        const now = new Date();
        return `Cập nhật: ${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')}`;
    }

    function getOrderStatusConfig(status) {
        switch(status) {
            case 5: return { text: "Chờ xác nhận chuỗi", class: "text-dark" };
            case 10: return { text: "Chờ thanh toán", class: "text-warning" };
            case 20: return { text: "Chờ mở khóa", class: "text-warning" };
            case 30: return { text: "Đang khiếu nại", class: "text-danger" };
            case 40: return { text: "Đã hủy", class: "text-secondary" };
            case 50: return { text: "Hoàn thành", class: "text-dark" };
            case 60: return { text: "Đang thanh toán", class: "text-info" };
            case 70: return { text: "Thanh toán thất bại", class: "text-danger" };
            case 80: return { text: "Hủy do ngoại lệ", class: "text-secondary" };
            case 90: return { text: "Chờ chọn Token", class: "text-info" };
            case 100: return { text: "Đang phản đối", class: "text-danger" };
            case 110: return { text: "Chờ nêu phản đối", class: "text-warning" };
            default: return { text: `Không xác định (${status})`, class: "text-dark" };
        }
    }

    // --- 1. HIỂN THỊ QUẢNG CÁO ONLINE ---
    function renderOnlineAds() {
        const tbody = document.getElementById('onlineAdsBodyOrdersTab');
        if(!tbody) return;
        
        const onlineAds = window.myPersonalAds_OrdersTab.filter(ad => parseInt(ad.status) === 10);
        
        if(onlineAds.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4" class="text-center text-muted py-3">Không có quảng cáo nào đang Online</td></tr>';
            if(document.getElementById('timeRefreshOnlineAds')) document.getElementById('timeRefreshOnlineAds').innerText = getTimestampStr();
            return;
        }

        tbody.innerHTML = '';
        onlineAds.forEach(ad => {
            const sideHtml = ad.side === 0 ? '<span class="badge bg-success">MUA</span>' : '<span class="badge bg-danger">BÁN</span>';
            const price = parseFloat(ad.price).toLocaleString();
            const min = parseFloat(ad.minAmount).toLocaleString();
            const max = parseFloat(ad.maxAmount).toLocaleString();
            const qty = parseFloat(ad.quantity || ad.lastQuantity).toLocaleString();
            const adId = ad.id;
            
            let isAuto = window.autoUpdateAds.has(adId.toString());

            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>
                    <div class="fw-bold text-dark">${adId}</div>
                    <div class="mt-1">${sideHtml} <span class="text-secondary fw-bold">${ad.tokenId}</span></div>
                </td>
                <td><span class="fw-bold text-dark price-text" id="ad_price_ord_${adId}" style="font-size: 15px;">${price}</span></td>
                <td>
                    <div class="text-primary fw-bold">${qty} ${ad.tokenId}</div>
                    <div class="text-muted mt-1" style="font-size: 11px;">${min} - ${max} ${ad.currencyId}</div>
                </td>
                <td class="text-end" style="min-width: 180px;">
                    <div class="d-flex justify-content-end gap-1 mb-2">
                        <button class="btn btn-sm btn-outline-primary btn-edit-ad-ext" data-id="${adId}"><i class="fas fa-edit"></i> Sửa</button>
                        <button class="btn btn-sm btn-outline-danger btn-offline-ad-ext" data-id="${adId}"><i class="fas fa-power-off"></i> Tắt QC</button>
                    </div>
                    <div class="form-check form-switch d-flex align-items-center justify-content-end mb-0">
                        <input class="form-check-input auto-price-switch-ext" type="checkbox" id="auto_ord_${adId}" data-id="${adId}" ${isAuto ? 'checked' : ''}>
                        <label class="form-check-label ms-1 text-secondary" style="font-size:11px;" for="auto_ord_${adId}">
                            Auto cập nhật giá
                        </label>
                    </div>
                </td>
            `;
            tbody.appendChild(tr);
        });

        if(document.getElementById('timeRefreshOnlineAds')) document.getElementById('timeRefreshOnlineAds').innerText = getTimestampStr();

        // Nút Tắt QC
        tbody.querySelectorAll('.btn-offline-ad-ext').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const itemId = e.currentTarget.dataset.id;
                e.currentTarget.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
                e.currentTarget.disabled = true;
                try {
                    const proxyConfig = { ip: document.getElementById('proxyIp') ? document.getElementById('proxyIp').value.trim() : "", port: document.getElementById('proxyPort') ? document.getElementById('proxyPort').value.trim() : "", user: document.getElementById('proxyUser') ? document.getElementById('proxyUser').value.trim() : "", pass: document.getElementById('proxyPass') ? document.getElementById('proxyPass').value.trim() : "" };
                    const res = await fetch('/api/cancel_ad', {
                        method: 'POST', headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ group: currentGroup, account_index: selectedAccountIndex, proxy: proxyConfig, itemId: itemId })
                    });
                    const d = await res.json();
                    if(d.status === 'success') {
                        showToast(`Đã tắt quảng cáo ${itemId}`, 'success');
                        window.autoUpdateAds.delete(itemId.toString());
                        fetchMyAdsBackground(); 
                    } else { showToast(`Lỗi tắt QC: ${d.message}`, 'danger'); }
                } catch(err) { showToast('Lỗi kết nối', 'danger'); }
            });
        });

        // Nút Sửa QC
        tbody.querySelectorAll('.btn-edit-ad-ext').forEach(btn => {
            btn.addEventListener('click', () => {
                showToast('Vui lòng sang tab QUẢNG CÁO để chỉnh sửa thông số!', 'info');
            });
        });

        // Switch Auto cập nhật giá đồng bộ sang tab Ads
        tbody.querySelectorAll('.auto-price-switch-ext').forEach(sw => {
            sw.addEventListener('change', (e) => {
                const adIdStr = e.target.dataset.id.toString();
                if(e.target.checked) {
                    window.autoUpdateAds.add(adIdStr);
                    showToast(`BẬT Auto cập nhật giá cho QC ${adIdStr}`, 'success');
                } else {
                    window.autoUpdateAds.delete(adIdStr);
                    showToast(`TẮT Auto cập nhật giá cho QC ${adIdStr}`, 'info');
                }
                
                const mainTabSwitch = document.getElementById(`auto_${adIdStr}`);
                if(mainTabSwitch) mainTabSwitch.checked = e.target.checked;
            });
        });
    }

    if(document.getElementById('btnRefreshOnlineAds')) {
        document.getElementById('btnRefreshOnlineAds').addEventListener('click', (e) => {
            const btn = e.currentTarget;
            btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
            fetchMyAdsBackground().finally(() => {
                btn.innerHTML = '<i class="fas fa-sync-alt"></i>';
            });
        });
    }

    // --- 2. HÀM CHẠY NGẦM LẤY DATA MY ADS ---
    async function fetchMyAdsBackground() {
        const proxyConfig = { ip: document.getElementById('proxyIp') ? document.getElementById('proxyIp').value.trim() : "", port: document.getElementById('proxyPort') ? document.getElementById('proxyPort').value.trim() : "", user: document.getElementById('proxyUser') ? document.getElementById('proxyUser').value.trim() : "", pass: document.getElementById('proxyPass') ? document.getElementById('proxyPass').value.trim() : "" };
        try {
            const response = await fetch('/api/my_ads', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ group: currentGroup, account_index: selectedAccountIndex, proxy: proxyConfig, payload: { tokenId: "USDT", currencyId: "KZT" } })
            });
            const data = await response.json();
            if (data.status === 'success') {
                const items = data.data.items || [];
                window.myPersonalAds_OrdersTab = items;
            }
            if(isOrdersTab) renderOnlineAds();
        } catch(e) { console.error("Lỗi lấy QC của tôi", e); }
    }

    setInterval(() => {
        if (typeof SERVER_CONFIG !== 'undefined' && SERVER_CONFIG.is_locked) {
            fetchMyAdsBackground();
        }
    }, 25000);

    document.querySelectorAll('#ordersSubTabs .nav-link').forEach(tab => {
        tab.addEventListener('click', (e) => {
            document.querySelectorAll('#ordersSubTabs .nav-link').forEach(t => t.classList.remove('active'));
            e.target.classList.add('active');
            const targetId = e.target.dataset.target;
            if(document.getElementById('pendingOrdersList')) document.getElementById('pendingOrdersList').classList.add('d-none');
            if(document.getElementById('oldOrdersList')) document.getElementById('oldOrdersList').classList.add('d-none');
            if(document.getElementById(targetId)) document.getElementById(targetId).classList.remove('d-none');
            
            if (targetId === 'pendingOrdersList' && document.getElementById('pendingOrdersBody') && document.getElementById('pendingOrdersBody').innerHTML.includes('Bấm "Làm Mới"')) loadPendingOrders();
            if (targetId === 'oldOrdersList' && document.getElementById('oldOrdersBody') && document.getElementById('oldOrdersBody').innerHTML.includes('Bấm "Làm Mới"')) loadOldOrders();
        });
    });

    if(document.getElementById('btnRefreshPending')) document.getElementById('btnRefreshPending').addEventListener('click', loadPendingOrders);
    if(document.getElementById('btnRefreshOld')) document.getElementById('btnRefreshOld').addEventListener('click', loadOldOrders);
    if(document.getElementById('btnRefreshUsdt')) document.getElementById('btnRefreshUsdt').addEventListener('click', loadUsdtBalance);

    setTimeout(() => { 
        if (typeof SERVER_CONFIG !== 'undefined' && SERVER_CONFIG.is_locked) {
            loadPendingOrders();
            loadOldOrders();
            loadUsdtBalance(); 
            fetchMyAdsBackground(); 
            
            setInterval(() => {
                const confArea = document.getElementById('configArea');
                if(confArea && confArea.classList.contains('locked-overlay')) {
                    if(isOrdersTab) {
                        loadPendingOrders();
                        loadOldOrders();
                        loadUsdtBalance();
                    }
                }
            }, 30000);
        }
    }, 500); 

    async function resolveFinishedKztOrders(currentPendingKztIds) {
        if(typeof SERVER_CONFIG === 'undefined') return;
        if(!SERVER_CONFIG.bankBalances) SERVER_CONFIG.bankBalances = { freedom: "", bcc: "", pendingKztIds: [], processedKztIds: [] };
        if(!SERVER_CONFIG.bankBalances.pendingKztIds) SERVER_CONFIG.bankBalances.pendingKztIds = [];
        if(!SERVER_CONFIG.bankBalances.processedKztIds) SERVER_CONFIG.bankBalances.processedKztIds = [];

        let dbPending = SERVER_CONFIG.bankBalances.pendingKztIds;
        let dbProcessed = SERVER_CONFIG.bankBalances.processedKztIds;
        let needsDbUpdate = false;

        let disappearedIds = dbPending.filter(id => !currentPendingKztIds.includes(id));
        
        for(let id of disappearedIds) {
            if(dbProcessed.includes(id)) continue; 
            
            const proxyConfig = { ip: document.getElementById('proxyIp') ? document.getElementById('proxyIp').value.trim() : "", port: document.getElementById('proxyPort') ? document.getElementById('proxyPort').value.trim() : "", user: document.getElementById('proxyUser') ? document.getElementById('proxyUser').value.trim() : "", pass: document.getElementById('proxyPass') ? document.getElementById('proxyPass').value.trim() : "" };
            try {
                const res = await fetch('/api/order_info', {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ group: currentGroup, account_index: selectedAccountIndex, proxy: proxyConfig, payload: { orderId: id } })
                });
                const d = await res.json();
                if(d.status === 'success') {
                    const ord = d.data;
                    if(ord.status === 50) { 
                        let payName = "";
                        if (ord.confirmedPayTerm && ord.confirmedPayTerm.paymentConfigVo) {
                            payName = ord.confirmedPayTerm.paymentConfigVo.paymentName;
                        } else if (ord.paymentTermList && ord.paymentTermList.length > 0 && ord.paymentTermList[0].paymentConfigVo) {
                            payName = ord.paymentTermList[0].paymentConfigVo.paymentName;
                        }
                        payName = payName.toLowerCase();
                        
                        let isFreedom = payName.includes("freedom");
                        let isBCC = payName.includes("center credit") || payName.includes("bcc") || payName.includes("centercredit");
                        
                        if(isFreedom || isBCC) {
                            let amount = parseFloat(ord.amount);
                            let isSell = ord.side === 1; 
                            let change = isSell ? amount : -amount;
                            
                            if(isFreedom && document.getElementById('bankFreedom')) {
                                let currentFreedom = parseFloat(document.getElementById('bankFreedom').value || 0);
                                document.getElementById('bankFreedom').value = (currentFreedom + change).toFixed(2);
                            } else if(isBCC && document.getElementById('bankBCC')) {
                                let currentBcc = parseFloat(document.getElementById('bankBCC').value || 0);
                                document.getElementById('bankBCC').value = (currentBcc + change).toFixed(2);
                            }
                            showToast(`Đơn ${id} hoàn thành: ${isSell ? '+' : '-'}${amount} KZT vào ${isFreedom ? 'Freedom' : 'BCC'}`, 'success');
                            needsDbUpdate = true;
                        }
                    }
                    dbProcessed.push(id);
                    needsDbUpdate = true;
                }
            } catch(e) { console.error("Lỗi tracking đơn KZT", id); }
        }

        let newPendingDb = [...currentPendingKztIds];
        if(newPendingDb.sort().join(',') !== dbPending.sort().join(',')) {
            SERVER_CONFIG.bankBalances.pendingKztIds = newPendingDb;
            needsDbUpdate = true;
        }
        
        if(needsDbUpdate) {
            SERVER_CONFIG.bankBalances.processedKztIds = dbProcessed;
            const fullState = window.getFullConfigState(true); 
            await fetch('/api/config', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(fullState)
            });
        }
    }

    async function loadUsdtBalance() {
        const btn = document.getElementById('btnRefreshUsdt');
        if(!btn) return;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Làm mới USDT';
        
        try {
            const proxyConfig = { ip: document.getElementById('proxyIp') ? document.getElementById('proxyIp').value.trim() : "", port: document.getElementById('proxyPort') ? document.getElementById('proxyPort').value.trim() : "", user: document.getElementById('proxyUser') ? document.getElementById('proxyUser').value.trim() : "", pass: document.getElementById('proxyPass') ? document.getElementById('proxyPass').value.trim() : "" };
            const response = await fetch('/api/usdt_balance', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ group: currentGroup, account_index: selectedAccountIndex, proxy: proxyConfig })
            });
            const resData = await response.json();
            
            if (resData.status === 'success') {
                let totalAvail = 0, totalLock = 0;
                ['FUND', 'UNIFIED', 'EARN'].forEach(type => {
                    let avail = 0, lock = 0;
                    const accData = resData.data[type];
                    if (accData && accData.retCode === 0 && accData.result && accData.result.balance) {
                        const usdtObj = accData.result.balance.find(b => b.coin === "USDT");
                        if (usdtObj) {
                            const walletBal = parseFloat(usdtObj.walletBalance || 0);
                            avail = parseFloat(usdtObj.transferBalance || 0);
                            lock = walletBal - avail;
                        }
                    }
                    totalAvail += avail; totalLock += lock;
                    const prefix = type.charAt(0).toUpperCase() + type.slice(1).toLowerCase();
                    if(document.getElementById(`bal${prefix}Avail`)) document.getElementById(`bal${prefix}Avail`).innerText = avail.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 4});
                    if(document.getElementById(`bal${prefix}Lock`)) document.getElementById(`bal${prefix}Lock`).innerText = lock.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 4});
                });
                
                if(document.getElementById('balTotalAvail')) document.getElementById('balTotalAvail').innerText = totalAvail.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 4});
                if(document.getElementById('balTotalLock')) document.getElementById('balTotalLock').innerText = totalLock.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 4});
                if(document.getElementById('balTotalAll')) document.getElementById('balTotalAll').innerText = (totalAvail + totalLock).toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 4});
                
                if(document.getElementById('timeRefreshUsdt')) document.getElementById('timeRefreshUsdt').innerText = getTimestampStr();
            }
        } catch(e) { console.error("Lỗi lấy số dư", e); } 
        finally { btn.innerHTML = '<i class="fas fa-sync-alt"></i> Làm mới USDT'; }
    }

    function renderOrderTable(tbodyId, items) {
        const tbody = document.getElementById(tbodyId);
        if(!tbody) return;
        if(items.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted py-4">Không có đơn hàng nào.</td></tr>';
            return;
        }
        tbody.innerHTML = '';
        items.forEach(ord => {
            const dateStr = new Date(parseInt(ord.createDate)).toLocaleDateString('vi-VN') + ' ' + new Date(parseInt(ord.createDate)).toLocaleTimeString('vi-VN');
            const sideHtml = ord.side === 0 ? '<span class="badge bg-success">MUA</span>' : '<span class="badge bg-danger">BÁN</span>';
            const price = parseFloat(ord.price).toLocaleString();
            const amountFiat = parseFloat(ord.amount).toLocaleString();
            const qtyUSDT = (parseFloat(ord.amount) / parseFloat(ord.price)).toLocaleString(undefined, {maximumFractionDigits: 2});
            
            let statusBadge = 'bg-secondary';
            if(ord.status === 10 || ord.status === 20 || ord.status === 60) statusBadge = 'bg-warning text-dark';
            else if(ord.status === 30 || ord.status === 100 || ord.status === 110) statusBadge = 'bg-danger';
            else if(ord.status === 50) statusBadge = 'bg-success';
            
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td><div class="fw-bold text-dark">${dateStr}</div><div class="text-secondary mt-1" style="font-size: 12px;">ID: <a href="javascript:void(0)" class="order-detail-link text-decoration-none fw-bold" data-id="${ord.id}">${ord.id}</a></div></td>
                <td>
                    <div class="fw-bold text-primary">${ord.targetNickName || 'N/A'}</div>
                    <div style="font-size: 11px; color: #848e9c;">Real: ${ord.buyerRealName || ord.sellerRealName || 'N/A'} | UID: ${ord.targetUserId || 'N/A'}</div>
                </td>
                <td>
                    <div class="limit-text">${qtyUSDT} ${ord.tokenId}</div>
                    <div class="limit-subtext">${amountFiat} ${ord.currencyId}</div>
                </td>
                <td>${sideHtml} <span class="fw-bold">${price}</span></td>
                <td><span class="badge ${statusBadge}">${getOrderStatusConfig(ord.status).text}</span></td>
            `;
            tbody.appendChild(tr);
        });

        tbody.querySelectorAll('.order-detail-link').forEach(link => {
            link.addEventListener('click', (e) => showOrderDetail(e.currentTarget.dataset.id));
        });
    }

    async function loadPendingOrders() {
        const tbody = document.getElementById('pendingOrdersBody');
        if(!tbody) return;
        tbody.innerHTML = '<tr><td colspan="5" class="text-center py-4"><i class="fas fa-spinner fa-spin text-primary fa-2x"></i></td></tr>';

        try {
            const proxyConfig = { ip: document.getElementById('proxyIp') ? document.getElementById('proxyIp').value.trim() : "", port: document.getElementById('proxyPort') ? document.getElementById('proxyPort').value.trim() : "", user: document.getElementById('proxyUser') ? document.getElementById('proxyUser').value.trim() : "", pass: document.getElementById('proxyPass') ? document.getElementById('proxyPass').value.trim() : "" };
            const response = await fetch('/api/pending_orders', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ group: currentGroup, account_index: selectedAccountIndex, proxy: proxyConfig, payload: { page: 1, size: 30 } })
            });
            const data = await response.json();
            if (data.status === 'success') {
                const items = data.data?.items || [];
                pendingIds = new Set(items.map(i => i.id)); 
                renderOrderTable('pendingOrdersBody', items);
                if(document.getElementById('timeRefreshPending')) document.getElementById('timeRefreshPending').innerText = getTimestampStr();
                
                const confArea = document.getElementById('configArea');
                if(confArea && confArea.classList.contains('locked-overlay')) {
                    const currentPendingKztIds = items.filter(i => i.currencyId === "KZT").map(i => i.id);
                    await resolveFinishedKztOrders(currentPendingKztIds);
                }
            } else { tbody.innerHTML = `<tr><td colspan="5" class="text-center text-danger py-4">${data.message}</td></tr>`; }
        } catch(e) { tbody.innerHTML = `<tr><td colspan="5" class="text-center text-danger py-4">Lỗi kết nối Server!</td></tr>`; }
    }

    async function loadOldOrders() {
        const tbody = document.getElementById('oldOrdersBody');
        if(!tbody) return;
        tbody.innerHTML = '<tr><td colspan="5" class="text-center py-4"><i class="fas fa-spinner fa-spin text-primary fa-2x"></i></td></tr>';

        try {
            const proxyConfig = { ip: document.getElementById('proxyIp') ? document.getElementById('proxyIp').value.trim() : "", port: document.getElementById('proxyPort') ? document.getElementById('proxyPort').value.trim() : "", user: document.getElementById('proxyUser') ? document.getElementById('proxyUser').value.trim() : "", pass: document.getElementById('proxyPass') ? document.getElementById('proxyPass').value.trim() : "" };
            const response = await fetch('/api/all_orders', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ group: currentGroup, account_index: selectedAccountIndex, proxy: proxyConfig, payload: { page: 1, size: 30 } })
            });
            const data = await response.json();
            if (data.status === 'success') {
                let items = data.data?.items || [];
                items = items.filter(ord => !pendingIds.has(ord.id));
                renderOrderTable('oldOrdersBody', items);
                if(document.getElementById('timeRefreshOld')) document.getElementById('timeRefreshOld').innerText = getTimestampStr();
            } else { tbody.innerHTML = `<tr><td colspan="5" class="text-center text-danger py-4">${data.message}</td></tr>`; }
        } catch(e) { tbody.innerHTML = `<tr><td colspan="5" class="text-center text-danger py-4">Lỗi kết nối Server!</td></tr>`; }
    }

    if(document.getElementById('btnEditBank')) {
        document.getElementById('btnEditBank').addEventListener('click', () => {
            document.getElementById('bankFreedom').disabled = false;
            document.getElementById('bankBCC').disabled = false;
            document.getElementById('btnEditBank').classList.add('d-none');
            document.getElementById('btnSaveBank').classList.remove('d-none');
            document.getElementById('bankFreedom').focus();
        });
    }

    if(document.getElementById('btnSaveBank')) {
        document.getElementById('btnSaveBank').addEventListener('click', async () => {
            const btnSave = document.getElementById('btnSaveBank');
            btnSave.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Đang lưu...';
            btnSave.disabled = true;

            try {
                const fullState = window.getFullConfigState(true); 
                const res = await fetch('/api/config', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(fullState)
                });
                const data = await res.json();
                if (data.status === 'success') {
                    showToast('Lưu số dư ngân hàng thành công!', 'success');
                    if(typeof SERVER_CONFIG !== 'undefined') SERVER_CONFIG.bankBalances = fullState.bankBalances;
                    
                    document.getElementById('bankFreedom').disabled = true;
                    document.getElementById('bankBCC').disabled = true;
                    document.getElementById('btnSaveBank').classList.add('d-none');
                    document.getElementById('btnEditBank').classList.remove('d-none');
                } else {
                    showToast('Lỗi lưu ngân hàng: ' + data.message, 'danger');
                }
            } catch(e) { showToast('Lỗi kết nối khi lưu ngân hàng', 'danger'); } 
            finally { btnSave.innerHTML = '<i class="fas fa-save"></i> Lưu KZT'; btnSave.disabled = false; }
        });
    }

    if(document.getElementById('orderDetailModal')) {
        document.getElementById('orderDetailModal').addEventListener('hidden.bs.modal', () => {
            if(chatRefreshInterval) clearInterval(chatRefreshInterval);
            currentViewingOrder = null;
        });
    }

    async function showOrderDetail(orderId) {
        if(document.getElementById('dtOrderIdVal')) document.getElementById('dtOrderIdVal').innerText = orderId;
        if(document.getElementById('dtAccountName')) document.getElementById('dtAccountName').innerText = `${selectedAccountName} (Nhóm: ${currentGroup})`;
        if(document.getElementById('dtCreateTime')) document.getElementById('dtCreateTime').innerText = '...';
        
        if(document.getElementById('dtPartnerName')) document.getElementById('dtPartnerName').innerText = '...';
        if(document.getElementById('dtPartnerUID')) document.getElementById('dtPartnerUID').innerText = '...';
        if(document.getElementById('dtPartnerInitials')) document.getElementById('dtPartnerInitials').innerText = 'U';

        if(document.getElementById('orderDetailLoading')) document.getElementById('orderDetailLoading').classList.remove('d-none');
        if(document.getElementById('orderDetailBody')) document.getElementById('orderDetailBody').classList.add('d-none');
        if(document.getElementById('chatMessagesArea')) document.getElementById('chatMessagesArea').innerHTML = '<div class="text-center py-4 text-muted"><i class="fas fa-spinner fa-spin"></i> Đang tải tin nhắn...</div>';
        
        if(orderDetailModal) orderDetailModal.show();

        try {
            const proxyConfig = { ip: document.getElementById('proxyIp') ? document.getElementById('proxyIp').value.trim() : "", port: document.getElementById('proxyPort') ? document.getElementById('proxyPort').value.trim() : "", user: document.getElementById('proxyUser') ? document.getElementById('proxyUser').value.trim() : "", pass: document.getElementById('proxyPass') ? document.getElementById('proxyPass').value.trim() : "" };
            const response = await fetch('/api/order_info', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ group: currentGroup, account_index: selectedAccountIndex, proxy: proxyConfig, payload: { orderId: orderId } })
            });
            const data = await response.json();
            
            if (data.status === 'success') {
                const ord = data.data;
                currentViewingOrder = ord; 

                const dateStr = new Date(parseInt(ord.createDate)).toLocaleTimeString('vi-VN') + ' ' + new Date(parseInt(ord.createDate)).toLocaleDateString('vi-VN');
                if(document.getElementById('dtCreateTime')) document.getElementById('dtCreateTime').innerText = dateStr;
                
                const pName = ord.targetNickName || 'User';
                if(document.getElementById('dtPartnerName')) document.getElementById('dtPartnerName').innerText = pName;
                if(document.getElementById('dtPartnerUID')) document.getElementById('dtPartnerUID').innerText = ord.targetUserId || 'N/A';
                if(document.getElementById('dtPartnerInitials')) document.getElementById('dtPartnerInitials').innerText = pName.charAt(0).toUpperCase();

                const st = getOrderStatusConfig(ord.status);
                const sideText = ord.side === 0 ? '<span class="text-success fw-bold">MUA (BUY)</span>' : '<span class="text-danger fw-bold">BÁN (SELL)</span>';
                
                let payInfo = 'Không có';
                if (ord.confirmedPayTerm && ord.confirmedPayTerm.paymentConfigVo) {
                    payInfo = `${ord.confirmedPayTerm.paymentConfigVo.paymentName}`;
                } else if (ord.paymentTermList && ord.paymentTermList.length > 0 && ord.paymentTermList[0].paymentConfigVo) {
                    payInfo = `${ord.paymentTermList[0].paymentConfigVo.paymentName}`;
                }

                let fullPayDetails = 'Không có thông tin chi tiết';
                if (ord.confirmedPayTerm && ord.confirmedPayTerm.accountNo) {
                    const ct = ord.confirmedPayTerm;
                    fullPayDetails = `${ct.paymentConfigVo?.paymentName || ''} - ${ct.bankName || ''} - ${ct.accountNo} (${ct.realName || ord.sellerRealName || ord.buyerRealName})`;
                }

                const priceStr = parseFloat(ord.price).toLocaleString();
                const qtyStr = parseFloat(ord.quantity).toLocaleString();
                const amountStr = parseFloat(ord.amount).toLocaleString();

                if(document.getElementById('orderDetailBody')) {
                    document.getElementById('orderDetailBody').innerHTML = `
                        <div class="row border-bottom py-3">
                            <div class="col-6">
                                <div class="text-secondary mb-1" style="font-size: 13px;">Trạng thái</div>
                                <div class="fw-bold ${st.class}" style="font-size: 15px;">${st.text}</div>
                            </div>
                            <div class="col-6">
                                <div class="text-secondary mb-1" style="font-size: 13px;">Loại</div>
                                <div style="font-size: 15px;">${sideText}</div>
                            </div>
                        </div>
                        <div class="row border-bottom py-3">
                            <div class="col-6">
                                <div class="text-secondary mb-1" style="font-size: 13px;">Giá</div>
                                <div class="fw-bold text-dark" style="font-size: 15px;">${priceStr} ${ord.currencyId}/${ord.tokenId}</div>
                            </div>
                            <div class="col-6">
                                <div class="text-secondary mb-1" style="font-size: 13px;">Số lượng Coin</div>
                                <div class="fw-bold text-dark" style="font-size: 15px;">${qtyStr} ${ord.tokenId}</div>
                            </div>
                        </div>
                        <div class="row border-bottom py-3">
                            <div class="col-6">
                                <div class="text-secondary mb-1" style="font-size: 13px;">Số tiền</div>
                                <div class="fw-bold text-dark" style="font-size: 15px;">${amountStr} ${ord.currencyId}</div>
                            </div>
                            <div class="col-6">
                                <div class="text-secondary mb-1" style="font-size: 13px;">Phương thức thanh toán đã sử dụng</div>
                                <div class="fw-bold text-dark" style="font-size: 15px;">${payInfo}</div>
                            </div>
                        </div>
                        <div class="row border-bottom py-3">
                            <div class="col-6">
                                <div class="text-secondary mb-1" style="font-size: 13px;">Thời gian đánh dấu thanh toán</div>
                                <div class="fw-bold text-dark" style="font-size: 15px;">${ord.transferDate !== "0" ? new Date(parseInt(ord.transferDate)).toLocaleString('vi-VN') : 'Chưa thanh toán'}</div>
                            </div>
                            <div class="col-6">
                                <div class="text-secondary mb-1" style="font-size: 13px;">Thời gian chờ thanh toán còn lại</div>
                                <div class="fw-bold text-danger" style="font-size: 15px;">${ord.transferLastSeconds} giây</div>
                            </div>
                        </div>
                        <div class="row py-3">
                            <div class="col-12">
                                <div class="text-secondary mb-1" style="font-size: 13px;">Phương thức thanh toán (Seller cung cấp)</div>
                                <div class="fw-bold text-dark" style="font-size: 15px; word-wrap: break-word;">${fullPayDetails}</div>
                            </div>
                        </div>
                    `;
                }

                if(document.getElementById('orderDetailLoading')) document.getElementById('orderDetailLoading').classList.add('d-none');
                if(document.getElementById('orderDetailBody')) document.getElementById('orderDetailBody').classList.remove('d-none');

                loadChatMessages();
                if(chatRefreshInterval) clearInterval(chatRefreshInterval);
                chatRefreshInterval = setInterval(loadChatMessages, 5000);
            } else {
                if(document.getElementById('orderDetailBody')) document.getElementById('orderDetailBody').innerHTML = `<div class="alert alert-danger text-center mt-3">${data.message}</div>`;
                if(document.getElementById('orderDetailLoading')) document.getElementById('orderDetailLoading').classList.add('d-none');
                if(document.getElementById('orderDetailBody')) document.getElementById('orderDetailBody').classList.remove('d-none');
            }
        } catch(e) {
            if(document.getElementById('orderDetailBody')) document.getElementById('orderDetailBody').innerHTML = `<div class="alert alert-danger text-center mt-3">Lỗi kết nối Server!</div>`;
            if(document.getElementById('orderDetailLoading')) document.getElementById('orderDetailLoading').classList.add('d-none');
            if(document.getElementById('orderDetailBody')) document.getElementById('orderDetailBody').classList.remove('d-none');
        }
    }

    async function loadChatMessages() {
        const order = currentViewingOrder;
        if(!order) return;

        const proxyConfig = { ip: document.getElementById('proxyIp') ? document.getElementById('proxyIp').value.trim() : "", port: document.getElementById('proxyPort') ? document.getElementById('proxyPort').value.trim() : "", user: document.getElementById('proxyUser') ? document.getElementById('proxyUser').value.trim() : "", pass: document.getElementById('proxyPass') ? document.getElementById('proxyPass').value.trim() : "" };
        
        try {
            const response = await fetch('/api/chat_messages', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ group: currentGroup, account_index: selectedAccountIndex, proxy: proxyConfig, payload: { orderId: order.id, size: "30" } })
            });
            const data = await response.json();

            if (!currentViewingOrder || currentViewingOrder.id !== order.id) return;

            if (data.status === 'success') {
                const msgs = data.data || [];
                const chatArea = document.getElementById('chatMessagesArea');
                if(!chatArea) return;
                chatArea.innerHTML = '';
                
                if(msgs.length === 0) {
                    chatArea.innerHTML = '<div class="text-center py-4 text-muted" style="width: 100%;">Chưa có tin nhắn nào.</div>';
                    return;
                }

                msgs.forEach(msg => {
                    const isSystem = msg.msgType === 0;
                    const isPartner = msg.userId === order.targetUserId;
                    
                    const timeStr = new Date(parseInt(msg.createDate)).toLocaleTimeString('vi-VN', {hour: '2-digit', minute:'2-digit', second:'2-digit'}) + ' ' + new Date(parseInt(msg.createDate)).toLocaleDateString('vi-VN');
                    const div = document.createElement('div');
                    div.className = "mb-3 w-100";
                    
                    if(isSystem) {
                        div.innerHTML = `<div class="text-center text-muted" style="font-size: 12.5px; margin: 15px 0;"><i class="fas fa-bullhorn text-danger me-1"></i> [Hệ thống] ${msg.message}</div>`;
                    } else {
                        let msgContent = `<div style="word-wrap: break-word; white-space: pre-wrap;">${msg.message}</div>`;
                        if(msg.contentType === "pic" || msg.contentType === "IMAGE" || msg.msgType === 2 || msg.msgType === 6 || msg.message.match(/\.(jpeg|jpg|gif|png|webp)$/i)) {
                            let imgUrl = msg.message;
                            if(imgUrl.startsWith('/')) imgUrl = "https://api.bybit.com" + imgUrl;
                            msgContent = `<a href="${imgUrl}" target="_blank"><img src="${imgUrl}" style="max-width: 100%; max-height: 200px; border-radius: 5px;" alt="Image"></a>`;
                        }

                        if (isPartner) {
                            div.innerHTML = `
                                <div class="text-start">
                                    <div class="mb-1" style="font-size: 11.5px;"><span class="fw-bold text-primary">${msg.nickName || 'Đối tác'}</span> <span class="text-muted ms-1">${timeStr}</span></div>
                                    <div class="d-inline-block bg-white border p-3 rounded-3 shadow-sm" style="max-width: 85%; font-size: 14px; color: #333;">
                                        ${msgContent}
                                    </div>
                                </div>
                            `;
                        } else {
                            div.innerHTML = `
                                <div class="text-end">
                                    <div class="mb-1 text-muted" style="font-size: 11.5px;">Tôi <span class="ms-1">${timeStr}</span></div>
                                    <div class="d-inline-block p-3 rounded-3 shadow-sm text-start" style="max-width: 85%; font-size: 14px; background-color: #fff9c4; border: 1px solid #f0e68c; color: #333;">
                                        ${msgContent}
                                    </div>
                                </div>
                            `;
                        }
                    }
                    chatArea.appendChild(div);
                });
            }
        } catch(e) { console.error("Lỗi tải chat", e); }
    }

    if(document.getElementById('btnSendChat')) {
        document.getElementById('btnSendChat').addEventListener('click', async () => {
            if(!currentViewingOrder) return;
            const input = document.getElementById('chatInputMessage');
            if(!input) return;
            const text = input.value.trim();
            if(!text) return;

            const btn = document.getElementById('btnSendChat');
            input.disabled = true; btn.disabled = true;

            try {
                const proxyConfig = { ip: document.getElementById('proxyIp') ? document.getElementById('proxyIp').value.trim() : "", port: document.getElementById('proxyPort') ? document.getElementById('proxyPort').value.trim() : "", user: document.getElementById('proxyUser') ? document.getElementById('proxyUser').value.trim() : "", pass: document.getElementById('proxyPass') ? document.getElementById('proxyPass').value.trim() : "" };
                const response = await fetch('/api/send_chat_message', {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ group: currentGroup, account_index: selectedAccountIndex, proxy: proxyConfig, payload: { orderId: currentViewingOrder.id, message: text, contentType: "str" } })
                });
                const data = await response.json();
                if (data.status === 'success') {
                    input.value = '';
                    loadChatMessages();
                } else { showToast("Gửi lỗi: " + data.message, "danger"); }
            } catch(e) { showToast("Lỗi kết nối", "danger"); } 
            finally {
                input.disabled = false; btn.disabled = false;
                input.focus();
            }
        });
    }

    if(document.getElementById('chatInputMessage')) {
        document.getElementById('chatInputMessage').addEventListener('keypress', (e) => {
            if(e.key === 'Enter') document.getElementById('btnSendChat').click();
        });
    }

    if(document.getElementById('btnAttachFile')) {
        document.getElementById('btnAttachFile').addEventListener('click', () => {
            document.getElementById('chatFileInput').click();
        });
    }

    if(document.getElementById('chatFileInput')) {
        document.getElementById('chatFileInput').addEventListener('change', async (e) => {
            if(!currentViewingOrder || !e.target.files.length) return;
            const file = e.target.files[0];
            if(file.size > 5 * 1024 * 1024) return showToast("File quá lớn (Tối đa 5MB)!", "danger");

            const btnAttach = document.getElementById('btnAttachFile');
            btnAttach.disabled = true; btnAttach.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';

            try {
                const formData = new FormData();
                formData.append('file', file);
                formData.append('group', currentGroup);
                formData.append('account_index', selectedAccountIndex);
                formData.append('proxy_ip', document.getElementById('proxyIp') ? document.getElementById('proxyIp').value.trim() : "");
                formData.append('proxy_port', document.getElementById('proxyPort') ? document.getElementById('proxyPort').value.trim() : "");
                formData.append('proxy_user', document.getElementById('proxyUser') ? document.getElementById('proxyUser').value.trim() : "");
                formData.append('proxy_pass', document.getElementById('proxyPass') ? document.getElementById('proxyPass').value.trim() : "");

                const resUpload = await fetch('/api/upload_chat_file', { method: 'POST', body: formData });
                const dataUpload = await resUpload.json();
                
                if (dataUpload.status === 'success' && dataUpload.data.url) {
                    const fileUrl = dataUpload.data.url;
                    const fileType = dataUpload.data.type === "IMAGE" ? "pic" : "pdf"; 

                    const proxyConfig = { ip: document.getElementById('proxyIp') ? document.getElementById('proxyIp').value.trim() : "", port: document.getElementById('proxyPort') ? document.getElementById('proxyPort').value.trim() : "", user: document.getElementById('proxyUser') ? document.getElementById('proxyUser').value.trim() : "", pass: document.getElementById('proxyPass') ? document.getElementById('proxyPass').value.trim() : "" };
                    const resSend = await fetch('/api/send_chat_message', {
                        method: 'POST', headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ 
                            group: currentGroup, account_index: selectedAccountIndex, proxy: proxyConfig, 
                            payload: { orderId: currentViewingOrder.id, message: fileUrl, contentType: fileType } 
                        })
                    });
                    const dataSend = await resSend.json();
                    
                    if (dataSend.status === 'success') {
                        showToast("Đã gửi ảnh thành công!", "success");
                        loadChatMessages();
                    } else {
                        showToast("Lỗi gửi tin nhắn: " + dataSend.message, "danger");
                    }
                } else {
                    showToast(dataUpload.message, "danger");
                }
            } catch(err) {
                showToast("Lỗi kết nối khi tải ảnh", "danger");
            } finally {
                btnAttach.disabled = false; btnAttach.innerHTML = '<i class="fas fa-plus fw-bold"></i>';
                e.target.value = ""; 
            }
        });
    }
});