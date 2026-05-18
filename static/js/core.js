window.isAdsTab = window.location.pathname.includes('/ads');
window.isOrdersTab = window.location.pathname.includes('/orders');
window.selectedAccountIndex = null;
window.selectedAccountName = '';
window.currentGroup = '';
window.currentSide = "1"; 
window.allBuyAdsData = [];  
window.allSellAdsData = []; 
window.filteredBuyAds = [];
window.filteredSellAds = [];
window.currentPage = 1;
window.itemsPerPage = 10;
window.autoRefreshInterval = null;

window.showToast = function(message, type = 'success') {
    const toastEl = document.getElementById('liveToast');
    if(!toastEl) return;
    const toastBody = document.getElementById('toastMessage');
    toastBody.textContent = message;
    toastEl.className = `toast align-items-center text-white border-0 bg-${type}`;
    const toast = new bootstrap.Toast(toastEl, { delay: 4000 });
    toast.show();
};

window.restoreOriginalConfig = function() {
    try {
        if (typeof SERVER_CONFIG !== 'undefined') {
            if (SERVER_CONFIG.proxy) {
                if(document.getElementById('proxyIp')) document.getElementById('proxyIp').value = SERVER_CONFIG.proxy.ip || '';
                if(document.getElementById('proxyPort')) document.getElementById('proxyPort').value = SERVER_CONFIG.proxy.port || '';
                if(document.getElementById('proxyUser')) document.getElementById('proxyUser').value = SERVER_CONFIG.proxy.user || '';
                if(document.getElementById('proxyPass')) document.getElementById('proxyPass').value = SERVER_CONFIG.proxy.pass || '';
            }
            if (SERVER_CONFIG.filters) {
                if(document.getElementById('filterDeltaX')) document.getElementById('filterDeltaX').value = SERVER_CONFIG.filters.deltaX || '';
                if(document.getElementById('filterLimitY')) document.getElementById('filterLimitY').value = SERVER_CONFIG.filters.limitY || '';
                if(document.getElementById('filterLimitMax')) document.getElementById('filterLimitMax').value = SERVER_CONFIG.filters.limitMax || '';
                if(document.getElementById('filterPayment')) document.getElementById('filterPayment').value = SERVER_CONFIG.filters.payment || '';
                if(document.getElementById('filterMargin')) document.getElementById('filterMargin').value = SERVER_CONFIG.filters.margin || '';
                if(document.getElementById('autoRefreshSelect')) document.getElementById('autoRefreshSelect').value = SERVER_CONFIG.filters.autoRefresh || '0';
            }
            if (SERVER_CONFIG.bankBalances) {
                if(document.getElementById('bankFreedom')) document.getElementById('bankFreedom').value = SERVER_CONFIG.bankBalances.freedom || '';
                if(document.getElementById('bankBCC')) document.getElementById('bankBCC').value = SERVER_CONFIG.bankBalances.bcc || '';
            }
        }
        lockUI(selectedAccountName);
    } catch(e) { console.error("Lỗi restore config:", e); }
};

window.lockUI = function(accName) {
    try {
        if(document.getElementById('configArea')) document.getElementById('configArea').classList.add('locked-overlay');
        const actionBtn = document.getElementById('actionBtn');
        if(actionBtn) {
            actionBtn.innerHTML = '<i class="fas fa-lock-open"></i> MỞ KHÓA';
            actionBtn.className = 'btn-unlock';
        }
        
        const cancelBtn = document.getElementById('cancelConfigBtn');
        if(cancelBtn) cancelBtn.classList.add('d-none');

        if(document.getElementById('proxyEditMode')) document.getElementById('proxyEditMode').classList.add('d-none');
        if(document.getElementById('proxyViewMode')) document.getElementById('proxyViewMode').classList.remove('d-none');
        if(document.getElementById('proxyDisplayText') && document.getElementById('proxyIp')) document.getElementById('proxyDisplayText').textContent = document.getElementById('proxyIp').value;
        if(document.getElementById('accountSelectionRow')) document.getElementById('accountSelectionRow').classList.add('d-none');
        if(document.getElementById('lockedAccountDisplay')) document.getElementById('lockedAccountDisplay').classList.remove('d-none');
        if(document.getElementById('lockedAccountName')) document.getElementById('lockedAccountName').innerHTML = `<i class="fas fa-user-circle text-primary"></i> ${accName}`;
        
        if(document.getElementById('bankFreedom')) document.getElementById('bankFreedom').disabled = true;
        if(document.getElementById('bankBCC')) document.getElementById('bankBCC').disabled = true;
        if(document.getElementById('btnEditBank')) document.getElementById('btnEditBank').classList.remove('d-none');
        if(document.getElementById('btnSaveBank')) document.getElementById('btnSaveBank').classList.add('d-none');

        if (isAdsTab) {
            if(document.getElementById('postAdSection')) document.getElementById('postAdSection').classList.remove('d-none');
            if(document.getElementById('p2pMarketSection')) document.getElementById('p2pMarketSection').classList.add('d-none');
            if(document.getElementById('ordersSection')) document.getElementById('ordersSection').classList.add('d-none');
        } else if (isOrdersTab) {
            if(document.getElementById('ordersSection')) document.getElementById('ordersSection').classList.remove('d-none');
            if(document.getElementById('postAdSection')) document.getElementById('postAdSection').classList.add('d-none');
            if(document.getElementById('p2pMarketSection')) document.getElementById('p2pMarketSection').classList.add('d-none');
        } else {
            if(document.getElementById('p2pMarketSection')) document.getElementById('p2pMarketSection').classList.remove('d-none');
            if(document.getElementById('postAdSection')) document.getElementById('postAdSection').classList.add('d-none');
            if(document.getElementById('ordersSection')) document.getElementById('ordersSection').classList.add('d-none');
        }
    } catch(e) { console.error("Lỗi lockUI:", e); }
};

window.unlockUI = function() {
    try {
        if(document.getElementById('configArea')) document.getElementById('configArea').classList.remove('locked-overlay');
        const actionBtn = document.getElementById('actionBtn');
        if(actionBtn) {
            actionBtn.textContent = 'LƯU CẤU HÌNH';
            actionBtn.className = 'btn-save';
        }
        
        const cancelBtn = document.getElementById('cancelConfigBtn');
        if(cancelBtn) cancelBtn.classList.remove('d-none');

        if(document.getElementById('proxyEditMode')) document.getElementById('proxyEditMode').classList.remove('d-none');
        if(document.getElementById('proxyViewMode')) document.getElementById('proxyViewMode').classList.add('d-none');
        if(document.getElementById('accountSelectionRow')) document.getElementById('accountSelectionRow').classList.remove('d-none');
        if(document.getElementById('lockedAccountDisplay')) document.getElementById('lockedAccountDisplay').classList.add('d-none');
        
        if(document.getElementById('bankFreedom')) document.getElementById('bankFreedom').disabled = false;
        if(document.getElementById('bankBCC')) document.getElementById('bankBCC').disabled = false;
        if(document.getElementById('btnEditBank')) document.getElementById('btnEditBank').classList.add('d-none');
        if(document.getElementById('btnSaveBank')) document.getElementById('btnSaveBank').classList.remove('d-none');

        if(document.getElementById('p2pMarketSection')) document.getElementById('p2pMarketSection').classList.add('d-none');
        if(document.getElementById('postAdSection')) document.getElementById('postAdSection').classList.add('d-none');
        if(document.getElementById('ordersSection')) document.getElementById('ordersSection').classList.add('d-none');
        
        clearInterval(autoRefreshInterval);
    } catch(e) { console.error("Lỗi unlockUI:", e); }
};

window.getFullConfigState = function(isLockedState) {
    let pendingIds = [], processedIds = [];
    if(typeof SERVER_CONFIG !== 'undefined' && SERVER_CONFIG.bankBalances) {
        pendingIds = SERVER_CONFIG.bankBalances.pendingKztIds || [];
        processedIds = SERVER_CONFIG.bankBalances.processedKztIds || [];
    }
    
    return {
        group: currentGroup,
        account_index: selectedAccountIndex,
        account_name: selectedAccountName,
        is_locked: isLockedState, 
        proxy: {
            ip: document.getElementById('proxyIp') ? document.getElementById('proxyIp').value.trim() : "",
            port: document.getElementById('proxyPort') ? document.getElementById('proxyPort').value.trim() : "",
            user: document.getElementById('proxyUser') ? document.getElementById('proxyUser').value.trim() : "",
            pass: document.getElementById('proxyPass') ? document.getElementById('proxyPass').value.trim() : ""
        },
        filters: {
            deltaX: document.getElementById('filterDeltaX') ? document.getElementById('filterDeltaX').value.trim() : "",
            limitY: document.getElementById('filterLimitY') ? document.getElementById('filterLimitY').value.trim() : "",
            limitMax: document.getElementById('filterLimitMax') ? document.getElementById('filterLimitMax').value.trim() : "",
            payment: document.getElementById('filterPayment') ? document.getElementById('filterPayment').value.trim() : "",
            margin: document.getElementById('filterMargin') ? document.getElementById('filterMargin').value.trim() : "",
            autoRefresh: document.getElementById('autoRefreshSelect') ? document.getElementById('autoRefreshSelect').value : "0"
        },
        bankBalances: {
            freedom: document.getElementById('bankFreedom') ? document.getElementById('bankFreedom').value.trim() : "",
            bcc: document.getElementById('bankBCC') ? document.getElementById('bankBCC').value.trim() : "",
            pendingKztIds: pendingIds,
            processedKztIds: processedIds
        }
    };
};

document.addEventListener('DOMContentLoaded', () => {
    try {
        const actionBtn = document.getElementById('actionBtn');
        if (actionBtn && !document.getElementById('cancelConfigBtn')) {
            const cancelBtn = document.createElement('button');
            cancelBtn.id = 'cancelConfigBtn';
            cancelBtn.className = 'btn btn-secondary d-none ms-2 fw-bold';
            cancelBtn.innerHTML = '<i class="fas fa-undo"></i> HỦY';
            actionBtn.parentNode.insertBefore(cancelBtn, actionBtn.nextSibling);
            actionBtn.parentNode.classList.add('d-flex');

            cancelBtn.addEventListener('click', () => {
                window.restoreOriginalConfig();
            });
        }

        if (isAdsTab) {
            if(document.getElementById('navAds')) document.getElementById('navAds').classList.add('active');
            if(document.getElementById('navMarket')) document.getElementById('navMarket').classList.remove('active');
            if(document.getElementById('navOrders')) document.getElementById('navOrders').classList.remove('active');
        } else if (isOrdersTab) {
            if(document.getElementById('navOrders')) document.getElementById('navOrders').classList.add('active');
            if(document.getElementById('navMarket')) document.getElementById('navMarket').classList.remove('active');
            if(document.getElementById('navAds')) document.getElementById('navAds').classList.remove('active');
        } else {
            if(document.getElementById('navMarket')) document.getElementById('navMarket').classList.add('active');
            if(document.getElementById('navAds')) document.getElementById('navAds').classList.remove('active');
            if(document.getElementById('navOrders')) document.getElementById('navOrders').classList.remove('active');
        }

        if (typeof SERVER_CONFIG !== 'undefined') {
            if (SERVER_CONFIG.proxy) {
                if(document.getElementById('proxyIp')) document.getElementById('proxyIp').value = SERVER_CONFIG.proxy.ip || '';
                if(document.getElementById('proxyPort')) document.getElementById('proxyPort').value = SERVER_CONFIG.proxy.port || '';
                if(document.getElementById('proxyUser')) document.getElementById('proxyUser').value = SERVER_CONFIG.proxy.user || '';
                if(document.getElementById('proxyPass')) document.getElementById('proxyPass').value = SERVER_CONFIG.proxy.pass || '';
            }
            if (SERVER_CONFIG.filters) {
                if(document.getElementById('filterDeltaX')) document.getElementById('filterDeltaX').value = SERVER_CONFIG.filters.deltaX || '';
                if(document.getElementById('filterLimitY')) document.getElementById('filterLimitY').value = SERVER_CONFIG.filters.limitY || '';
                if(document.getElementById('filterLimitMax')) document.getElementById('filterLimitMax').value = SERVER_CONFIG.filters.limitMax || '';
                if(document.getElementById('filterPayment')) document.getElementById('filterPayment').value = SERVER_CONFIG.filters.payment || '';
                if(document.getElementById('filterMargin')) document.getElementById('filterMargin').value = SERVER_CONFIG.filters.margin || '';
                if(document.getElementById('autoRefreshSelect')) document.getElementById('autoRefreshSelect').value = SERVER_CONFIG.filters.autoRefresh || '0';
            }
            if (SERVER_CONFIG.bankBalances) {
                if(document.getElementById('bankFreedom')) document.getElementById('bankFreedom').value = SERVER_CONFIG.bankBalances.freedom || '';
                if(document.getElementById('bankBCC')) document.getElementById('bankBCC').value = SERVER_CONFIG.bankBalances.bcc || '';
            }

            if (SERVER_CONFIG.group) {
                currentGroup = SERVER_CONFIG.group;
                if(document.getElementById('groupSelect')) document.getElementById('groupSelect').innerHTML = `<option value="${currentGroup}">${currentGroup}</option>`;
                selectedAccountIndex = SERVER_CONFIG.account_index;
                selectedAccountName = SERVER_CONFIG.account_name || 'Đã Chọn';
            }
        }
    } catch(e) { console.error("Lỗi core DOMContentLoaded:", e); }
});