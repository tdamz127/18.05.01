document.addEventListener('DOMContentLoaded', () => {
    // Biến lưu trữ dữ liệu P2P
    window.allBuyAdsData = [];  
    window.allSellAdsData = []; 
    window.filteredBuyAds = [];
    window.filteredSellAds = [];
    
    let currentPage = 1;
    const itemsPerPage = 10;
    
    // --- LUÔN LUÔN CHẠY NGẦM THỊ TRƯỜNG MỖI 10 GIÂY ---
    setInterval(() => {
        if (selectedAccountIndex !== null && !document.getElementById('configArea').classList.contains('locked-overlay')) {
            return;
        }
        if (selectedAccountIndex !== null) {
            fetchP2PData(true);
        }
    }, 10000);

    if (SERVER_CONFIG && SERVER_CONFIG.is_locked) {
        fetchP2PData(true);
    }

    if (!isAdsTab) {
        document.getElementById('btnApplyFilters').addEventListener('click', async () => {
            const isUILocked = document.getElementById('configArea').classList.contains('locked-overlay');
            await fetch('/api/config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(getFullConfigState(isUILocked)) });
            applyFiltersAndRender();
        });

        document.querySelectorAll('#tradeTabs .nav-link').forEach(tab => {
            tab.addEventListener('click', (e) => {
                document.querySelectorAll('#tradeTabs .nav-link').forEach(t => t.classList.remove('active'));
                e.target.closest('.nav-link').classList.add('active');
                currentSide = e.target.closest('.nav-link').dataset.side;
                currentPage = 1; 
                renderPage(); 
            });
        });

        document.getElementById('refreshMarketBtn').addEventListener('click', () => fetchP2PData(false));
    }

    async function fetchP2PData(isBackground = false) {
        const proxyConfig = {
            ip: document.getElementById('proxyIp').value.trim(), port: document.getElementById('proxyPort').value.trim(),
            user: document.getElementById('proxyUser').value.trim(), pass: document.getElementById('proxyPass').value.trim()
        };

        const bgLoadingSpinner = document.getElementById('bgLoadingSpinner');
        const lastUpdateTimeText = document.getElementById('lastUpdateTimeText');

        if (!isBackground && !isAdsTab) {
            document.getElementById('p2pTableBody').innerHTML = '<tr><td colspan="4" class="text-center py-5"><i class="fas fa-spinner fa-spin fa-2x text-primary"></i><p class="mt-2">Đang tải dữ liệu...</p></td></tr>';
            document.getElementById('paginationControls').innerHTML = '';
            if(lastUpdateTimeText) lastUpdateTimeText.innerText = "Đang tải...";
        } else {
            if(bgLoadingSpinner) bgLoadingSpinner.classList.remove('d-none');
        }

        try {
            const baseBody = { group: currentGroup, account_index: selectedAccountIndex, proxy: proxyConfig };
            const [res0, res1] = await Promise.all([
                fetch('/api/market', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({...baseBody, side: "0"}) }),
                fetch('/api/market', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({...baseBody, side: "1"}) })
            ]);
            const data0 = await res0.json();
            const data1 = await res1.json();
            
            if (data0.status === 'success' && data1.status === 'success') {
                window.allBuyAdsData = data0.data;   
                window.allSellAdsData = data1.data;  
                
                if (!isBackground) currentPage = 1;
                applyFiltersAndRender();
                
                const now = new Date();
                if(lastUpdateTimeText) lastUpdateTimeText.innerText = "Cập nhật: " + now.toLocaleTimeString('vi-VN', { hour12: false });
            }
        } catch (err) {
            console.error("Lỗi lấy dữ liệu P2P ngầm", err);
        } finally {
            if(bgLoadingSpinner) bgLoadingSpinner.classList.add('d-none');
        }
    }

    function filterAdsList(adsArray) {
        const deltaX_Str = document.getElementById('filterDeltaX').value.trim();
        const limitY_Str = document.getElementById('filterLimitY').value.trim();
        const limitMax_Str = document.getElementById('filterLimitMax').value.trim();
        const payText = document.getElementById('filterPayment').value.trim().toLowerCase();

        const deltaX = deltaX_Str ? parseFloat(deltaX_Str) : 0;
        const limitY = limitY_Str ? parseFloat(limitY_Str) : Infinity;
        const limitMax = limitMax_Str ? parseFloat(limitMax_Str) : 0;

        return adsArray.filter(ad => {
            const price = parseFloat(ad.price);
            const minUSDT = parseFloat(ad.minAmount) / price;
            const maxUSDT = parseFloat(ad.maxAmount) / price;
            const delta = maxUSDT - minUSDT;

            if (deltaX_Str && delta < deltaX) return false;
            if (limitY_Str && minUSDT > limitY) return false;
            if (limitMax_Str && maxUSDT < limitMax) return false;

            if (payText) {
                let hasMatchingPay = false;
                if(ad.payments && Array.isArray(ad.payments)) {
                    for(let payId of ad.payments) {
                        const payName = (typeof PAYMENT_METHODS !== 'undefined' && PAYMENT_METHODS[payId] ? PAYMENT_METHODS[payId] : `Bank Transfer (${payId})`).toLowerCase();
                        if (payName.includes(payText)) { hasMatchingPay = true; break; }
                    }
                }
                if (!hasMatchingPay) return false;
            }
            return true;
        });
    }

    function calculateRecommendations() {
        const marginStr = document.getElementById('filterMargin') ? document.getElementById('filterMargin').value.trim() : "";
        const payStr = document.getElementById('filterPayment') ? document.getElementById('filterPayment').value.trim() : "";
        const minStr = document.getElementById('filterLimitY') ? document.getElementById('filterLimitY').value.trim() : "";
        const maxStr = document.getElementById('filterLimitMax') ? document.getElementById('filterLimitMax').value.trim() : "";
        const deltaStr = document.getElementById('filterDeltaX') ? document.getElementById('filterDeltaX').value.trim() : "";
        
        const recPanelMarket = document.getElementById('recommendationPanel');
        const errTextMarket = document.getElementById('recErrorMsg');
        const errTextAd = document.getElementById('adRecErrorMsg');

        if (!marginStr || window.filteredSellAds.length === 0 || window.filteredBuyAds.length === 0) {
            if(recPanelMarket) recPanelMarket.classList.add('d-none');
            if(errTextAd) errTextAd.classList.remove('d-none');
            return;
        }
        
        if(recPanelMarket) recPanelMarket.classList.remove('d-none');
        const desiredMargin = parseFloat(marginStr) / 100;

        let maxDecimals = 0;
        [...window.filteredBuyAds, ...window.filteredSellAds].forEach(ad => {
            const parts = String(ad.price).split('.');
            if (parts.length > 1 && parts[1].length > maxDecimals) maxDecimals = parts[1].length;
        });

        let tickSize = maxDecimals > 0 ? Math.pow(10, -maxDecimals) : 1;

        let validPairs = [];
        for (let s = 0; s < window.filteredSellAds.length; s++) {
            for (let b = 0; b < window.filteredBuyAds.length; b++) {
                const competitorSell = parseFloat(window.filteredSellAds[s].price);
                const competitorBuy = parseFloat(window.filteredBuyAds[b].price);
                const mySellPrice = competitorSell - tickSize;
                const myBuyPrice = competitorBuy + tickSize;
                const actualMargin = (mySellPrice - myBuyPrice) / myBuyPrice;
                
                if (actualMargin >= desiredMargin) {
                    validPairs.push({ s: s, b: b, pSell: mySellPrice, pBuy: myBuyPrice, margin: actualMargin * 100 });
                }
            }
        }
        
        if (validPairs.length > 0) {
            validPairs.sort((pairA, pairB) => {
                const diffA = Math.abs(pairA.s - pairA.b);
                const diffB = Math.abs(pairB.s - pairB.b);
                if (diffA !== diffB) return diffA - diffB;
                if (pairA.s !== pairB.s) return pairA.s - pairB.s; 
                return pairA.b - pairB.b;
            });
            
            const bestPair = validPairs[0];
            const sellStr = bestPair.pSell.toLocaleString(undefined, {minimumFractionDigits: maxDecimals, maximumFractionDigits: maxDecimals});
            const buyStr = bestPair.pBuy.toLocaleString(undefined, {minimumFractionDigits: maxDecimals, maximumFractionDigits: maxDecimals});
            const nowTime = new Date().toLocaleTimeString('vi-VN', { hour12: false });

            if(document.getElementById('recSellPrice')) {
                document.getElementById('recSellPrice').innerText = sellStr;
                document.getElementById('recSellRank').innerText = bestPair.s + 1;
                document.getElementById('recBuyPrice').innerText = buyStr;
                document.getElementById('recBuyRank').innerText = bestPair.b + 1;
                document.getElementById('recActualMargin').innerText = bestPair.margin.toFixed(3) + '%';
                
                let timeElMarket = document.getElementById('marketRecTime');
                if(!timeElMarket && document.getElementById('recommendationPanel')) {
                    timeElMarket = document.createElement('div');
                    timeElMarket.id = 'marketRecTime';
                    timeElMarket.className = 'ms-auto text-muted';
                    timeElMarket.style.fontSize = '12px';
                    document.getElementById('recommendationPanel').appendChild(timeElMarket);
                }
                if(timeElMarket) timeElMarket.innerHTML = `<i class="fas fa-clock"></i> ${nowTime}`;
                if(errTextMarket) errTextMarket.classList.add('d-none');
            }

            if(document.getElementById('adRecSellPrice')) {
                document.getElementById('adRecSellPrice').innerText = sellStr;
                document.getElementById('adRecSellRank').innerText = bestPair.s + 1;
                document.getElementById('adRecBuyPrice').innerText = buyStr;
                document.getElementById('adRecBuyRank').innerText = bestPair.b + 1;
                document.getElementById('adRecActualMargin').innerText = bestPair.margin.toFixed(3) + '%';
                
                if(document.getElementById('adRecUpdateTime')) document.getElementById('adRecUpdateTime').innerText = nowTime;
                if(document.getElementById('adRecPayment')) document.getElementById('adRecPayment').innerText = payStr ? payStr : "Tất cả PTTT";
                if(document.getElementById('adRecFilterMin')) document.getElementById('adRecFilterMin').innerText = minStr ? minStr : "0";
                if(document.getElementById('adRecFilterMax')) document.getElementById('adRecFilterMax').innerText = maxStr ? maxStr : "0";
                if(document.getElementById('adRecFilterDelta')) document.getElementById('adRecFilterDelta').innerText = deltaStr ? deltaStr : "0";
                if(errTextAd) errTextAd.classList.add('d-none');
            }

            // GỌI HÀM AUTO UPDATE CỦA ADS.JS NGAY KHI CÓ GIÁ MỚI
            if (window.triggerAutoUpdateAds) {
                window.triggerAutoUpdateAds(buyStr, sellStr);
            }

        } else {
            if(errTextMarket) errTextMarket.classList.remove('d-none');
            if(errTextAd) errTextAd.classList.remove('d-none');
        }
    }

    function applyFiltersAndRender() {
        window.filteredBuyAds = filterAdsList(window.allBuyAdsData);
        window.filteredSellAds = filterAdsList(window.allSellAdsData);
        calculateRecommendations();
        if(!isAdsTab) renderPage();
    }

    function renderPage() {
        if(isAdsTab) return;
        const currentDataList = (currentSide === "1") ? window.filteredSellAds : window.filteredBuyAds;
        const p2pTableBody = document.getElementById('p2pTableBody');
        
        p2pTableBody.innerHTML = '';
        const totalItems = currentDataList.length;
        const totalPages = Math.ceil(totalItems / itemsPerPage) || 1;
        
        if (currentPage > totalPages) currentPage = totalPages;
        if (currentPage < 1) currentPage = 1;
        
        if(totalItems === 0) {
            p2pTableBody.innerHTML = '<tr><td colspan="4" class="text-center py-4">Không có quảng cáo nào phù hợp.</td></tr>';
            document.getElementById('paginationControls').innerHTML = '';
            return;
        }

        const startIndex = (currentPage - 1) * itemsPerPage;
        const endIndex = Math.min(startIndex + itemsPerPage, totalItems);
        const pageData = currentDataList.slice(startIndex, endIndex);

        pageData.forEach((ad, idx) => {
            const globalRank = startIndex + idx + 1; 
            const price = parseFloat(ad.price).toLocaleString();
            const lastQty = parseFloat(ad.lastQuantity).toLocaleString();
            const minKZT = parseFloat(ad.minAmount).toLocaleString();
            const maxKZT = parseFloat(ad.maxAmount).toLocaleString();
            const minUSDT = (parseFloat(ad.minAmount) / parseFloat(ad.price)).toLocaleString(undefined, {maximumFractionDigits: 0});
            const maxUSDT = (parseFloat(ad.maxAmount) / parseFloat(ad.price)).toLocaleString(undefined, {maximumFractionDigits: 0});

            let paymentHtml = '';
            if(ad.payments && Array.isArray(ad.payments)) {
                ad.payments.forEach(payId => {
                    const payName = typeof PAYMENT_METHODS !== 'undefined' && PAYMENT_METHODS[payId] ? PAYMENT_METHODS[payId] : `Bank Transfer (${payId})`;
                    paymentHtml += `<span class="payment-badge">${payName}</span>`;
                });
            }

            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td style="padding-left: 20px;">
                    <div class="fw-bold text-dark d-flex align-items-center gap-2"><span class="badge bg-secondary">Top ${globalRank}</span> ${ad.nickName}</div>
                    <div style="font-size: 12px; color: #848e9c; margin-top: 4px;">${ad.recentOrderNum || 0} lệnh | Tỉ lệ: ${ad.recentExecuteRate || 0}%</div>
                </td>
                <td><div class="price-text" style="color: ${currentSide === "1" ? '#0ecb81' : '#f6465d'}">${price}</div></td>
                <td>
                    <div class="limit-text">${lastQty} USDT</div>
                    <div class="limit-subtext">${minKZT} - ${maxKZT} KZT</div>
                    <div class="limit-subtext">≈ ${minUSDT} - ${maxUSDT} USDT</div>
                </td>
                <td style="max-width: 250px;">${paymentHtml}</td>
            `;
            p2pTableBody.appendChild(tr);
        });

        let pagHtml = `<li class="${currentPage === 1 ? 'disabled' : ''}"><a class="page-link" href="#" data-page="${currentPage - 1}"><i class="fas fa-chevron-left" style="font-size: 11px;"></i></a></li>`;
        let pages = [];
        if (totalPages <= 7) { for(let i = 1; i <= totalPages; i++) pages.push(i); } 
        else {
            if (currentPage <= 4) pages = [1, 2, 3, 4, 5, '...', totalPages];
            else if (currentPage >= totalPages - 3) pages = [1, '...', totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
            else pages = [1, '...', currentPage - 1, currentPage, currentPage + 1, '...', totalPages];
        }

        pages.forEach(p => {
            if(p === '...') pagHtml += `<li><span class="ellipsis">...</span></li>`;
            else pagHtml += `<li class="${currentPage === p ? 'active' : ''}"><a class="page-link" href="#" data-page="${p}">${p}</a></li>`;
        });
        pagHtml += `<li class="${currentPage === totalPages ? 'disabled' : ''}"><a class="page-link" href="#" data-page="${currentPage + 1}"><i class="fas fa-chevron-right" style="font-size: 11px;"></i></a></li>`;
        
        const pagContainer = document.getElementById('paginationControls');
        pagContainer.innerHTML = pagHtml;
        pagContainer.querySelectorAll('.page-link').forEach(link => {
            link.addEventListener('click', (e) => {
                e.preventDefault();
                const targetPage = parseInt(e.currentTarget.dataset.page);
                if(targetPage >= 1 && targetPage <= totalPages && targetPage !== currentPage) {
                    currentPage = targetPage; renderPage();
                }
            });
        });
    }
});