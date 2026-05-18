document.addEventListener('DOMContentLoaded', () => {
    if(typeof isAdsTab === 'undefined' || !isAdsTab) return;

    window.autoUpdateAds = window.autoUpdateAds || new Set();
    window.autoUpdateActiveAds = new Set();
    window.currentMyAds = [];

    // --- 1. KHỞI TẠO MODAL AN TOÀN ---
    const confirmModalEl = document.getElementById('actionConfirmModal');
    const confirmModal = confirmModalEl ? new bootstrap.Modal(confirmModalEl) : null;
    
    const editAdModalEl = document.getElementById('editAdModal');
    const editAdModal = editAdModalEl ? new bootstrap.Modal(editAdModalEl) : null;

    const confirmBtn = document.getElementById('btnConfirmAction');
    let currentActionCallback = null;
    let windowEditAdContext = null; 

    if (confirmBtn) {
        confirmBtn.addEventListener('click', () => {
            if(currentActionCallback) currentActionCallback();
            if(confirmModal) confirmModal.hide();
        });
    }

    function promptConfirm(title, message, btnClass, callback) {
        const titleEl = document.getElementById('actionConfirmTitle');
        const msgEl = document.getElementById('actionConfirmMsg');
        if (titleEl) titleEl.innerText = title;
        if (msgEl) msgEl.innerHTML = message;
        if (confirmBtn) confirmBtn.className = `btn ${btnClass} px-4 fw-bold`;
        currentActionCallback = callback;
        if (confirmModal) confirmModal.show();
    }

    function addTerminalLog(msg, type = "info") {
        const term = document.getElementById('terminalLog');
        if(!term) return;
        const time = new Date().toLocaleTimeString('vi-VN');
        const color = type === 'success' ? '#0f0' : (type === 'danger' ? '#f55' : '#0ff');
        const div = document.createElement('div');
        div.style.color = color;
        div.innerHTML = `[${time}] ${msg}`;
        term.prepend(div);
    }

    // --- 2. TÍNH NĂNG AUTO CẬP NHẬT GIÁ ---
    window.triggerAutoUpdateAds = async (buyPriceStr, sellPriceStr) => {
        for(let adId of window.autoUpdateAds) {
            if(window.autoUpdateActiveAds.has(adId)) continue;
            
            const ad = window.currentMyAds.find(a => a.id === adId);
            if(!ad) continue;
            
            const targetPrice = ad.side === 0 ? buyPriceStr : sellPriceStr;
            
            if(parseFloat(ad.price) !== parseFloat(targetPrice)) {
                window.autoUpdateActiveAds.add(adId);
                addTerminalLog(`Ad ${adId} (${ad.side === 0 ? 'Mua' : 'Bán'}) đang cập nhật giá: ${ad.price} -> ${targetPrice}...`, 'info');
                
                try {
                    const fetchCtx = await fetchAdAndMapPayments(adId);
                    if (fetchCtx.error) throw new Error(fetchCtx.error);
                    
                    const { ad: adDetails, validPaymentIds, buildPref, proxyConfig } = fetchCtx;
                    
                    const modifyPayload = {
                        id: adDetails.id.toString(), priceType: adDetails.priceType.toString(), premium: adDetails.premium ? adDetails.premium.toString() : "0",
                        price: targetPrice.toString(), minAmount: adDetails.minAmount.toString(), maxAmount: adDetails.maxAmount.toString(),
                        remark: adDetails.remark || "", tradingPreferenceSet: buildPref, paymentIds: validPaymentIds,
                        actionType: "MODIFY", quantity: adDetails.quantity.toString(), paymentPeriod: adDetails.paymentPeriod ? adDetails.paymentPeriod.toString() : "15"
                    };

                    const resUpdate = await fetch('/api/relist_ad', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ group: currentGroup, account_index: selectedAccountIndex, proxy: proxyConfig, payload: modifyPayload }) });
                    const updateData = await resUpdate.json();
                    
                    if (updateData.status === 'success') { 
                        addTerminalLog(`[Thành công] Ad ${adId} giá mới: ${targetPrice}`, 'success');
                        ad.price = targetPrice.toString(); 
                        const priceDOM = document.getElementById(`ad_price_${adId}`);
                        if(priceDOM) priceDOM.innerText = parseFloat(targetPrice).toLocaleString();
                        
                        const priceOrdDOM = document.getElementById(`ad_price_ord_${adId}`);
                        if(priceOrdDOM) priceOrdDOM.innerText = parseFloat(targetPrice).toLocaleString();
                    } else { 
                        throw new Error(updateData.message);
                    }
                } catch(e) {
                    addTerminalLog(`[Lỗi] Ad ${adId}: ${e.message}. (Đã tự động tắt Auto)`, 'danger');
                    window.autoUpdateAds.delete(adId);
                    const sw = document.getElementById(`auto_${adId}`);
                    if(sw) sw.checked = false;
                    const swOrd = document.getElementById(`auto_ord_${adId}`);
                    if(swOrd) swOrd.checked = false;
                } finally {
                    window.autoUpdateActiveAds.delete(adId);
                }
            }
        }
    };

    // --- 3. HÀM MAP DỮ LIỆU THANH TOÁN (GỐC) ---
    async function fetchAdAndMapPayments(itemId) {
        const proxyConfig = { 
            ip: document.getElementById('proxyIp') ? document.getElementById('proxyIp').value.trim() : "", 
            port: document.getElementById('proxyPort') ? document.getElementById('proxyPort').value.trim() : "", 
            user: document.getElementById('proxyUser') ? document.getElementById('proxyUser').value.trim() : "", 
            pass: document.getElementById('proxyPass') ? document.getElementById('proxyPass').value.trim() : "" 
        };
        
        const resInfo = await fetch('/api/ad_info', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ group: currentGroup, account_index: selectedAccountIndex, proxy: proxyConfig, itemId: itemId }) });
        const infoData = await resInfo.json();
        if (infoData.status !== 'success') return { error: "Lỗi lấy thông tin: " + infoData.message };
        
        const ad = infoData.data;
        const resPay = await fetch('/api/payments', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ group: currentGroup, account_index: selectedAccountIndex, proxy: proxyConfig }) });
        const payData = await resPay.json();
        
        let validPaymentIds = [];
        if (payData.status === 'success' && Array.isArray(payData.data)) {
            const userPayments = payData.data;
            if (ad.paymentTerms && ad.paymentTerms.length > 0) {
                ad.paymentTerms.forEach(pt => { if (pt.id && pt.id !== "-1" && userPayments.find(up => up.id == pt.id)) validPaymentIds.push(pt.id.toString()); });
            }
            if (validPaymentIds.length === 0) {
                (ad.payments || []).forEach(pType => {
                    const match = userPayments.find(p => p.paymentType == pType);
                    if (match) validPaymentIds.push(match.id.toString());
                });
            }
        }
        if (validPaymentIds.length === 0) return { error: "Không tìm thấy Phương thức thanh toán phù hợp trong tài khoản để thực hiện!" };
        validPaymentIds = [...new Set(validPaymentIds)].slice(0, 5);

        const pref = ad.tradingPreferenceSet || {};
        const buildPref = {
            hasUnPostAd: (pref.hasUnPostAd || 0).toString(), isKyc: (pref.isKyc || 0).toString(),
            isEmail: (pref.isEmail || 0).toString(), isMobile: (pref.isMobile || 0).toString(),
            hasRegisterTime: (pref.hasRegisterTime || 0).toString(), registerTimeThreshold: (pref.registerTimeThreshold || 0).toString(),
            hasOrderFinishNumberDay30: (pref.hasOrderFinishNumberDay30 || 0).toString(), orderFinishNumberDay30: (pref.orderFinishNumberDay30 || 0).toString(),
            hasCompleteRateDay30: (pref.hasCompleteRateDay30 || 0).toString(), completeRateDay30: (pref.completeRateDay30 || 0).toString(),
            hasNationalLimit: (pref.hasNationalLimit || 0).toString(), nationalLimit: pref.nationalLimit || ""
        };

        return { ad, validPaymentIds, buildPref, proxyConfig };
    }

    // --- 4. XỬ LÝ CÁC TAB ---
    document.querySelectorAll('#adsSubTabs .nav-link').forEach(tab => {
        tab.addEventListener('click', (e) => {
            document.querySelectorAll('#adsSubTabs .nav-link').forEach(t => t.classList.remove('active'));
            e.target.classList.add('active');
            const targetId = e.target.dataset.target;
            if (document.getElementById('postAdForm')) document.getElementById('postAdForm').classList.add('d-none');
            if (document.getElementById('myAdsList')) document.getElementById('myAdsList').classList.add('d-none');
            if (document.getElementById(targetId)) document.getElementById(targetId).classList.remove('d-none');
            if (targetId === 'myAdsList') {
                const tbody = document.getElementById('myAdsTableBody');
                if (tbody && tbody.innerHTML.includes('Đang tải')) loadMyAdsList();
            }
        });
    });

    const btnRefreshMyAds = document.getElementById('btnRefreshMyAds');
    if (btnRefreshMyAds) {
        btnRefreshMyAds.addEventListener('click', () => loadMyAdsList());
    }

    // Tự động tải lúc đầu
    setTimeout(() => {
        if (typeof SERVER_CONFIG !== 'undefined' && SERVER_CONFIG.is_locked) {
            loadMyAdsList();
        }
    }, 500); 

    // --- 5. HÀM TẢI DANH SÁCH QUẢNG CÁO ---
    async function loadMyAdsList() {
        const tbody = document.getElementById('myAdsTableBody');
        if(!tbody) return;
        tbody.innerHTML = '<tr><td colspan="6" class="text-center py-4"><i class="fas fa-spinner fa-spin text-primary fa-2x"></i><div class="mt-2">Đang tải danh sách quảng cáo...</div></td></tr>';

        try {
            const proxyConfig = { 
                ip: document.getElementById('proxyIp') ? document.getElementById('proxyIp').value.trim() : "", 
                port: document.getElementById('proxyPort') ? document.getElementById('proxyPort').value.trim() : "", 
                user: document.getElementById('proxyUser') ? document.getElementById('proxyUser').value.trim() : "", 
                pass: document.getElementById('proxyPass') ? document.getElementById('proxyPass').value.trim() : "" 
            };
            const currentToken = document.getElementById('adTokenId') ? document.getElementById('adTokenId').value.trim() : "USDT";
            const currentFiat = document.getElementById('adCurrencyId') ? document.getElementById('adCurrencyId').value.trim() : "KZT";
            const filterPaymentEl = document.getElementById('filterPayment');
            const filterPayment = filterPaymentEl ? filterPaymentEl.value.trim().toLowerCase() : "";

            const response = await fetch('/api/my_ads', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ group: currentGroup, account_index: selectedAccountIndex, proxy: proxyConfig, payload: { "tokenId": currentToken, "currencyId": currentFiat } })
            });
            const data = await response.json();
            
            if (data.status === 'success') {
                const items = data.data.items || [];
                window.currentMyAds = items; // Cập nhật cho Auto Update
                
                if(items.length === 0) { tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted py-4">Chưa có quảng cáo nào.</td></tr>'; return; }

                tbody.innerHTML = '';
                items.forEach(ad => {
                    const dateStr = new Date(parseInt(ad.createDate)).toLocaleDateString('vi-VN') + ' ' + new Date(parseInt(ad.createDate)).toLocaleTimeString('vi-VN');
                    const sideHtml = ad.side === 0 ? '<span class="badge bg-success">MUA</span>' : '<span class="badge bg-danger">BÁN</span>';
                    
                    let statusHtml = '';
                    if (ad.status === 10) statusHtml = '<span class="badge bg-success">Online</span>';
                    else if (ad.status === 20) statusHtml = '<span class="badge bg-secondary">Offline</span>';
                    else if (ad.status === 30) statusHtml = '<span class="badge bg-primary">Hoàn thành</span>';
                    else statusHtml = `<span class="badge bg-dark">${ad.status}</span>`;

                    let paymentNames = (ad.payments || []).map(pId => { return (typeof PAYMENT_METHODS !== 'undefined' && PAYMENT_METHODS[pId]) ? PAYMENT_METHODS[pId] : `Bank (${pId})`; }).join(', ');

                    let actionHtml = '';
                    if (ad.status === 10) {
                        actionHtml += `<button class="btn btn-sm btn-outline-primary btn-edit-ad mb-1 w-100" data-id="${ad.id}"><i class="fas fa-edit"></i> Sửa QC</button>`;
                        actionHtml += `<button class="btn btn-sm btn-outline-danger btn-cancel-ad mb-1 w-100" data-id="${ad.id}"><i class="fas fa-power-off"></i> Tắt QC</button>`;
                    }
                    if (ad.status === 20) {
                        actionHtml += `<button class="btn btn-sm btn-outline-primary btn-edit-ad mb-1 w-100" data-id="${ad.id}"><i class="fas fa-edit"></i> Sửa QC</button>`;
                        actionHtml += `<button class="btn btn-sm btn-outline-danger btn-cancel-ad mb-1 w-100" data-id="${ad.id}"><i class="fas fa-trash"></i> Hủy QC</button>`;
                        actionHtml += `<button class="btn btn-sm btn-outline-success btn-relist-ad w-100" data-id="${ad.id}"><i class="fas fa-sync"></i> Đăng Lại</button>`;
                    }

                    // Tính logic cho nút Switch Auto Update
                    let isOnline = ad.status === 10;
                    let matchPair = (ad.tokenId === currentToken && ad.currencyId === currentFiat);
                    let matchPay = true;
                    if (filterPayment && ad.payments) {
                        matchPay = false;
                        for(let payId of ad.payments) {
                            const payName = (typeof PAYMENT_METHODS !== 'undefined' && PAYMENT_METHODS[payId] ? PAYMENT_METHODS[payId] : `Bank Transfer (${payId})`).toLowerCase();
                            if (payName.includes(filterPayment)) { matchPay = true; break; }
                        }
                    }

                    let errTexts = [];
                    if (!matchPair) errTexts.push("Sai cặp");
                    if (!matchPay) errTexts.push("Sai PTTT");
                    
                    let isDisabled = !isOnline || !matchPair || !matchPay;
                    let switchLabel = isDisabled ? (isOnline ? errTexts.join(' & ') : 'Đang Offline') : 'Auto cập nhật giá';
                        
                    if(isDisabled && window.autoUpdateAds.has(ad.id.toString())) window.autoUpdateAds.delete(ad.id.toString());

                    let autoHtml = `
                        <div class="form-check form-switch mt-2 d-flex align-items-center justify-content-center">
                            <input class="form-check-input auto-price-switch" type="checkbox" id="auto_${ad.id}" data-id="${ad.id}" ${isDisabled ? 'disabled' : ''} ${window.autoUpdateAds.has(ad.id.toString()) ? 'checked' : ''}>
                            <label class="form-check-label ms-1 text-${isDisabled ? 'danger' : 'secondary'}" style="font-size:10.5px; margin-top:2px;" for="auto_${ad.id}">
                                ${switchLabel}
                            </label>
                        </div>
                    `;

                    const tr = document.createElement('tr');
                    tr.innerHTML = `
                        <td><div class="fw-bold text-dark">${dateStr}</div><div class="text-secondary" style="font-size: 11px;">ID: ${ad.id}</div></td>
                        <td>${sideHtml} <div class="mt-1 fw-bold text-secondary" style="font-size: 12px;">${ad.tokenId}/${ad.currencyId}</div></td>
                        <td><div class="price-text" id="ad_price_${ad.id}" style="font-size: 16px;">${parseFloat(ad.price).toLocaleString()}</div><div style="font-size: 12px; color: #848e9c; max-width: 180px;">${paymentNames}</div></td>
                        <td><div class="limit-text">${parseFloat(ad.lastQuantity).toLocaleString()} USDT</div><div class="limit-subtext">${parseFloat(ad.minAmount).toLocaleString()} - ${parseFloat(ad.maxAmount).toLocaleString()} ${ad.currencyId}</div></td>
                        <td>${statusHtml} ${autoHtml}</td>
                        <td style="width: 110px;">${actionHtml}</td>
                    `;
                    tbody.appendChild(tr);
                });

                // Bắt sự kiện cho Switch Auto Update
                document.querySelectorAll('.auto-price-switch').forEach(sw => {
                    sw.addEventListener('change', (e) => {
                        const adIdStr = e.target.dataset.id.toString();
                        if(e.target.checked) {
                            window.autoUpdateAds.add(adIdStr);
                            addTerminalLog(`BẬT Auto cập nhật giá cho Ad: ${adIdStr}`, 'info');
                        } else {
                            window.autoUpdateAds.delete(adIdStr);
                            addTerminalLog(`TẮT Auto cập nhật giá cho Ad: ${adIdStr}`, 'info');
                        }
                        // Đồng bộ sang tab Order nếu có
                        const ordTabSwitch = document.getElementById(`auto_ord_${adIdStr}`);
                        if(ordTabSwitch) ordTabSwitch.checked = e.target.checked;
                    });
                });

                // Bắt sự kiện Tắt QC
                document.querySelectorAll('.btn-cancel-ad').forEach(btn => {
                    btn.addEventListener('click', (e) => {
                        const btnNode = e.currentTarget; 
                        const itemId = btnNode.dataset.id;
                        promptConfirm("Tắt Quảng Cáo", `Tắt / Hủy quảng cáo <strong class="text-danger">${itemId}</strong>?`, "btn-danger", async () => {
                            const originalHtml = btnNode.innerHTML; 
                            btnNode.disabled = true; 
                            btnNode.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
                            try {
                                const proxyConfig = { ip: document.getElementById('proxyIp') ? document.getElementById('proxyIp').value.trim() : "", port: document.getElementById('proxyPort') ? document.getElementById('proxyPort').value.trim() : "", user: document.getElementById('proxyUser') ? document.getElementById('proxyUser').value.trim() : "", pass: document.getElementById('proxyPass') ? document.getElementById('proxyPass').value.trim() : "" };
                                const response = await fetch('/api/cancel_ad', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ group: currentGroup, account_index: selectedAccountIndex, proxy: proxyConfig, itemId: itemId }) });
                                const resData = await response.json();
                                if (resData.status === 'success') { showToast("Thành công!", "success"); window.autoUpdateAds.delete(itemId.toString()); loadMyAdsList(); } 
                                else { showToast("Lỗi: " + resData.message, "danger"); btnNode.disabled = false; btnNode.innerHTML = originalHtml; }
                            } catch(err) { showToast("Lỗi kết nối", "danger"); btnNode.disabled = false; btnNode.innerHTML = originalHtml; }
                        });
                    });
                });

                // Bắt sự kiện Đăng Lại
                document.querySelectorAll('.btn-relist-ad').forEach(btn => {
                    btn.addEventListener('click', (e) => {
                        const btnNode = e.currentTarget; 
                        const itemId = btnNode.dataset.id;
                        promptConfirm("Đăng Lại Quảng Cáo", `Hệ thống sẽ đăng lại QC <strong class="text-success">${itemId}</strong>. Đồng ý?`, "btn-success", async () => {
                            const originalHtml = btnNode.innerHTML; 
                            btnNode.disabled = true; 
                            btnNode.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
                            try {
                                const fetchCtx = await fetchAdAndMapPayments(itemId);
                                if (fetchCtx.error) { showToast(fetchCtx.error, "danger"); btnNode.disabled = false; btnNode.innerHTML = originalHtml; return; }
                                
                                const { ad, validPaymentIds, buildPref, proxyConfig } = fetchCtx;
                                const relistPayload = {
                                    id: ad.id.toString(), priceType: ad.priceType.toString(), premium: ad.premium ? ad.premium.toString() : "0",
                                    price: ad.price.toString(), minAmount: ad.minAmount.toString(), maxAmount: ad.maxAmount.toString(),
                                    remark: ad.remark || "", tradingPreferenceSet: buildPref, paymentIds: validPaymentIds,
                                    actionType: "ACTIVE", quantity: ad.quantity.toString(), paymentPeriod: ad.paymentPeriod ? ad.paymentPeriod.toString() : "15"
                                };

                                const resUpdate = await fetch('/api/relist_ad', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ group: currentGroup, account_index: selectedAccountIndex, proxy: proxyConfig, payload: relistPayload }) });
                                const updateData = await resUpdate.json();
                                if (updateData.status === 'success') { showToast("Đăng lại thành công!", "success"); loadMyAdsList(); } 
                                else { console.error(updateData.raw); showToast("Lỗi: " + updateData.message, "danger"); btnNode.disabled = false; btnNode.innerHTML = originalHtml; }
                            } catch(err) { showToast("Lỗi kết nối", "danger"); btnNode.disabled = false; btnNode.innerHTML = originalHtml; }
                        });
                    });
                });

                // Bắt sự kiện MỞ FORM SỬA QC
                document.querySelectorAll('.btn-edit-ad').forEach(btn => {
                    btn.addEventListener('click', async (e) => {
                        const btnNode = e.currentTarget; 
                        const itemId = btnNode.dataset.id;
                        const originalHtml = btnNode.innerHTML;
                        btnNode.disabled = true; 
                        btnNode.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
                        
                        try {
                            const fetchCtx = await fetchAdAndMapPayments(itemId);
                            btnNode.disabled = false; 
                            btnNode.innerHTML = originalHtml;
                            
                            if (fetchCtx.error) { showToast(fetchCtx.error, "danger"); return; }
                            
                            const { ad, validPaymentIds, buildPref, proxyConfig } = fetchCtx;
                            
                            if(document.getElementById('editAdIdText')) document.getElementById('editAdIdText').innerText = `(#${ad.id})`;
                            if(document.getElementById('editAdPrice')) document.getElementById('editAdPrice').value = ad.price;
                            if(document.getElementById('editAdQuantity')) document.getElementById('editAdQuantity').value = ad.quantity;
                            if(document.getElementById('editAdMin')) document.getElementById('editAdMin').value = ad.minAmount;
                            if(document.getElementById('editAdMax')) document.getElementById('editAdMax').value = ad.maxAmount;
                            if(document.getElementById('editAdRemark')) document.getElementById('editAdRemark').value = ad.remark || "";
                            
                            // Lưu Context để khi Submit gọi API
                            windowEditAdContext = { 
                                ad: ad, 
                                validPaymentIds: validPaymentIds, 
                                buildPref: buildPref, 
                                proxyConfig: proxyConfig 
                            };
                            
                            if (editAdModal) {
                                editAdModal.show();
                            } else {
                                showToast("Lỗi: Không tìm thấy giao diện Modal sửa!", "danger");
                            }
                        } catch(err) {
                            showToast("Lỗi kết nối form sửa", "danger");
                            btnNode.disabled = false; 
                            btnNode.innerHTML = originalHtml;
                        }
                    });
                });

            } else { tbody.innerHTML = `<tr><td colspan="6" class="text-center text-danger py-4">${data.message}</td></tr>`; }
        } catch(e) { tbody.innerHTML = `<tr><td colspan="6" class="text-center text-danger py-4">Lỗi kết nối Server!</td></tr>`; }
    }

    // --- 6. LOGIC SUBMIT FORM SỬA ---
    const btnSubmitEdit = document.getElementById('btnSubmitEditAd');
    if (btnSubmitEdit) {
        btnSubmitEdit.addEventListener('click', async (e) => {
            if (!windowEditAdContext) return;
            
            const price = document.getElementById('editAdPrice') ? document.getElementById('editAdPrice').value.trim() : "";
            const quantity = document.getElementById('editAdQuantity') ? document.getElementById('editAdQuantity').value.trim() : "";
            const minAmount = document.getElementById('editAdMin') ? document.getElementById('editAdMin').value.trim() : "";
            const maxAmount = document.getElementById('editAdMax') ? document.getElementById('editAdMax').value.trim() : "";
            const remark = document.getElementById('editAdRemark') ? document.getElementById('editAdRemark').value.trim() : "";

            if(!price || !quantity || !minAmount || !maxAmount) return showToast("Vui lòng nhập đủ thông tin!", "warning");

            const btn = e.currentTarget;
            btn.disabled = true; 
            btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Đang lưu...';

            try {
                const { ad, validPaymentIds, buildPref, proxyConfig } = windowEditAdContext;
                
                const modifyPayload = {
                    id: ad.id.toString(),
                    priceType: ad.priceType.toString(),
                    premium: ad.premium ? ad.premium.toString() : "0",
                    price: price,
                    minAmount: minAmount,
                    maxAmount: maxAmount,
                    remark: remark,
                    tradingPreferenceSet: buildPref,
                    paymentIds: validPaymentIds,
                    actionType: "MODIFY",
                    quantity: quantity,
                    paymentPeriod: ad.paymentPeriod ? ad.paymentPeriod.toString() : "15"
                };

                const response = await fetch('/api/relist_ad', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ group: currentGroup, account_index: selectedAccountIndex, proxy: proxyConfig, payload: modifyPayload }) });
                const data = await response.json();
                
                if (data.status === 'success') { 
                    showToast("Đã cập nhật quảng cáo thành công!", "success"); 
                    if(editAdModal) editAdModal.hide();
                    loadMyAdsList();
                } else { 
                    console.error(data.raw);
                    showToast("Lỗi: " + data.message, "danger"); 
                }
            } catch(err) {
                showToast("Lỗi kết nối Server!", "danger");
            } finally {
                btn.disabled = false; btn.innerHTML = 'Lưu Thay Đổi';
            }
        });
    }

    // --- 7. LOGIC FORM TẠO QUẢNG CÁO MỚI ---
    const btnLoadP = document.getElementById('btnLoadPayments');
    if (btnLoadP) {
        btnLoadP.addEventListener('click', async () => {
            const container = document.getElementById('paymentListContainer');
            if(!container) return;
            container.innerHTML = '<div class="text-center py-3"><i class="fas fa-spinner fa-spin text-primary"></i> Đang tải...</div>';
            try {
                const proxyConfig = { 
                    ip: document.getElementById('proxyIp') ? document.getElementById('proxyIp').value.trim() : "", 
                    port: document.getElementById('proxyPort') ? document.getElementById('proxyPort').value.trim() : "", 
                    user: document.getElementById('proxyUser') ? document.getElementById('proxyUser').value.trim() : "", 
                    pass: document.getElementById('proxyPass') ? document.getElementById('proxyPass').value.trim() : "" 
                };
                const response = await fetch('/api/payments', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ group: currentGroup, account_index: selectedAccountIndex, proxy: proxyConfig }) });
                const data = await response.json();
                if (data.status === 'success') {
                    container.innerHTML = '';
                    const items = data.data || [];
                    if(items.length === 0) { container.innerHTML = '<div class="text-center text-muted">Tài khoản chưa có PTTT.</div>'; return; }
                    items.forEach(item => {
                        let payName = item.paymentConfigVo ? item.paymentConfigVo.paymentName : "Unknown";
                        if (!item.paymentConfigVo && typeof PAYMENT_METHODS !== 'undefined') payName = PAYMENT_METHODS[item.paymentType] || payName;
                        const div = document.createElement('div'); div.className = 'form-check mb-2 pb-1 border-bottom';
                        div.innerHTML = `<input class="form-check-input pay-checkbox" type="checkbox" value="${item.id}" id="pay_${item.id}">
                            <label class="form-check-label w-100" for="pay_${item.id}" style="font-size: 13px; cursor: pointer;">
                                <strong>${payName}</strong><span class="text-secondary">${item.accountNo?` - STK: ${item.accountNo}`:''}${item.bankName?` (${item.bankName})`:''}</span> 
                                <span class="badge bg-secondary float-end mt-1">ID: ${item.id}</span>
                            </label>`;
                        container.appendChild(div);
                    });
                    document.querySelectorAll('.pay-checkbox').forEach(cb => {
                        cb.addEventListener('change', () => {
                            if (document.querySelectorAll('.pay-checkbox:checked').length > 5) { cb.checked = false; showToast("Tối đa 5 PTTT!", "warning"); return; }
                            const payIdsEl = document.getElementById('adPaymentIds');
                            if(payIdsEl) payIdsEl.value = Array.from(document.querySelectorAll('.pay-checkbox:checked')).map(c => c.value).join(',');
                        });
                    });
                } else { container.innerHTML = `<div class="text-center text-danger">${data.message}</div>`; }
            } catch(e) { container.innerHTML = `<div class="text-center text-danger">Lỗi kết nối Server!</div>`; }
        });
    }

    const btnSubmitNewAd = document.getElementById('btnSubmitAd');
    if (btnSubmitNewAd) {
        btnSubmitNewAd.addEventListener('click', async () => {
            const paymentsStr = document.getElementById('adPaymentIds') ? document.getElementById('adPaymentIds').value : "";
            const payments = paymentsStr.split(',').map(s => s.trim()).filter(x => x);
            if (payments.length === 0) return showToast("Vui lòng tải và chọn ít nhất 1 PTTT!", "warning");
            
            const payload = {
                tokenId: document.getElementById('adTokenId') ? document.getElementById('adTokenId').value.trim().toUpperCase() : "USDT", 
                currencyId: document.getElementById('adCurrencyId') ? document.getElementById('adCurrencyId').value.trim().toUpperCase() : "KZT",
                side: document.getElementById('adSide') ? document.getElementById('adSide').value : "1", 
                priceType: "0", premium: "0",
                price: document.getElementById('adPrice') ? document.getElementById('adPrice').value.trim() : "", 
                minAmount: document.getElementById('adMinAmount') ? document.getElementById('adMinAmount').value.trim() : "", 
                maxAmount: document.getElementById('adMaxAmount') ? document.getElementById('adMaxAmount').value.trim() : "",
                remark: document.getElementById('adRemark') ? document.getElementById('adRemark').value.trim() : "", 
                quantity: document.getElementById('adQuantity') ? document.getElementById('adQuantity').value.trim() : "", 
                paymentPeriod: document.getElementById('adPaymentPeriod') ? document.getElementById('adPaymentPeriod').value.trim() : "15",
                itemType: "ORIGIN", paymentIds: payments,
                tradingPreferenceSet: {
                    hasUnPostAd: "0", 
                    isKyc: document.getElementById('adIsKyc') && document.getElementById('adIsKyc').checked ? "1" : "0", 
                    isEmail: "0", isMobile: "0", hasRegisterTime: "0", registerTimeThreshold: "0", nationalLimit: "",
                    hasOrderFinishNumberDay30: document.getElementById('adHasOrderFinishNumberDay30') && document.getElementById('adHasOrderFinishNumberDay30').checked ? "1" : "0",
                    orderFinishNumberDay30: document.getElementById('adHasOrderFinishNumberDay30') && document.getElementById('adHasOrderFinishNumberDay30').checked ? (document.getElementById('adOrderFinishNumberDay30') ? document.getElementById('adOrderFinishNumberDay30').value : "0") : "0",
                    hasCompleteRateDay30: "0", completeRateDay30: "0"
                }
            };
            if(!payload.price || !payload.quantity || !payload.minAmount || !payload.maxAmount) return showToast("Vui lòng điền đủ: Giá, Số lượng, Min, Max.", "warning");
            
            btnSubmitNewAd.disabled = true; btnSubmitNewAd.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Đang xử lý...';
            try {
                const proxyConfig = { 
                    ip: document.getElementById('proxyIp') ? document.getElementById('proxyIp').value.trim() : "", 
                    port: document.getElementById('proxyPort') ? document.getElementById('proxyPort').value.trim() : "", 
                    user: document.getElementById('proxyUser') ? document.getElementById('proxyUser').value.trim() : "", 
                    pass: document.getElementById('proxyPass') ? document.getElementById('proxyPass').value.trim() : "" 
                };
                const response = await fetch('/api/post_ad', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ group: currentGroup, account_index: selectedAccountIndex, proxy: proxyConfig, ad_data: payload }) });
                const data = await response.json();
                if (data.status === 'success') { 
                    showToast("Tạo quảng cáo thành công!", "success"); 
                    if (document.getElementById('adQuantity')) document.getElementById('adQuantity').value = ''; 
                    loadMyAdsList(); 
                } 
                else { showToast("Lỗi: " + data.message, "danger"); }
            } catch(e) { showToast("Lỗi kết nối Server!", "danger"); } 
            finally { btnSubmitNewAd.disabled = false; btnSubmitNewAd.innerHTML = '<i class="fas fa-paper-plane"></i> ĐĂNG QUẢNG CÁO LÊN BYBIT'; }
        });
    }
});