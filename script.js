/*
 * SIDOGIRI EXPO POS
 * JavaScript utama — versi terstruktur
 *
 * Daftar bagian:
 * 01. Konfigurasi dan data demo
 * 02. Helper dan navigasi
 * 03. Dashboard
 * 04. Kasir dan keranjang
 * 05. Modal dan pembayaran
 * 06. Struk transaksi
 * 07. Manajemen produk
 * 08. Persediaan
 * 09. Riwayat transaksi
 * 10. Manajemen kasir
 * 11. Laporan dan ekspor
 * 12. Inisialisasi aplikasi
 *
 * Catatan: data masih tersimpan di memori halaman browser.
 * Refresh halaman akan menghapus transaksi dan perubahan demo.
 */

/* =========================================================
   01. KONFIGURASI DAN DATA DEMO
========================================================= */

const CONFIG = {
    storeName: 'SIDOGIRI EXPO',
    receiptSubtitle: 'Pameran Seni dan Kreativitas Santri',
    lowStockLimit: 10,
    currency: 'IDR',
    locale: 'id-ID'
};

const categories = [
    'Merchandise',
    'Sidogiri Coffee Week',
    'Pyrography',
    'Miniatur',
    'Art & Illustration'
];

let products = [
    { id: 1, sku: 'MRC-001', name: 'Kaos Sidogiri Expo', category: 'Merchandise', price: 90000, cost: 60000, stock: 80, active: true, icon: '✦', image: '' },
    { id: 2, sku: 'MRC-002', name: 'Pin Sidogiri Expo', category: 'Merchandise', price: 5000, cost: 2500, stock: 250, active: true, icon: '◉', image: '' },
    { id: 3, sku: 'MRC-003', name: 'Tote Bag Expo', category: 'Merchandise', price: 35000, cost: 20000, stock: 60, active: true, icon: '▱', image: '' },
    { id: 4, sku: 'CFW-001', name: 'Drip Coffee', category: 'Sidogiri Coffee Week', price: 18000, cost: 9000, stock: 100, active: true, icon: '☕', image: '' },
    { id: 5, sku: 'CFW-002', name: 'Es Kopi Susu', category: 'Sidogiri Coffee Week', price: 22000, cost: 11000, stock: 75, active: true, icon: '◒', image: '' },
    { id: 6, sku: 'PYR-001', name: 'Mini Pyrography', category: 'Pyrography', price: 75000, cost: 40000, stock: 15, active: true, icon: '✧', image: '' },
    { id: 7, sku: 'MIN-001', name: 'Miniatur Rumah', category: 'Miniatur', price: 125000, cost: 70000, stock: 8, active: true, icon: '⌂', image: '' },
    { id: 8, sku: 'ART-001', name: 'Print Ilustrasi', category: 'Art & Illustration', price: 25000, cost: 12000, stock: 45, active: true, icon: '▧', image: '' }
];

let transactions = [];
let cart = [];

let cashiers = [
    { name: 'Admin Expo', username: 'admin', role: 'Administrator', active: true },
    { name: 'Kasir 01', username: 'kasir01', role: 'Kasir', active: true },
    { name: 'Kasir 02', username: 'kasir02', role: 'Kasir', active: true }
];

let currentPage = 'dashboard';

/* =========================================================
   02. HELPER DAN NAVIGASI
========================================================= */

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];

function money(value) {
    return new Intl.NumberFormat(CONFIG.locale, {
        style: 'currency',
        currency: CONFIG.currency,
        maximumFractionDigits: 0
    }).format(Number(value) || 0);
}

function dateNow() {
    return new Date().toLocaleString(CONFIG.locale, {
        dateStyle: 'medium',
        timeStyle: 'short'
    });
}

function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[character]);
}

function statusLabel(status) {
    const labels = {
        completed: 'Selesai',
        pending_payment: 'Menunggu pembayaran',
        cancelled: 'Dibatalkan'
    };

    return labels[status] || status;
}

function paymentLabel(method) {
    const labels = {
        cash: 'Tunai',
        qris: 'QRIS',
        bank_transfer: 'Transfer bank'
    };

    return labels[method] || method;
}

function toast(message) {
    const element = $('#toast');
    if (!element) return;

    element.textContent = message;
    element.classList.add('show');

    window.setTimeout(() => {
        element.classList.remove('show');
    }, 2400);
}

function completed() {
    return transactions.filter(transaction => transaction.status === 'completed');
}

function navigate(page) {
    currentPage = page;

    $$('.page').forEach(element => {
        element.classList.toggle('active', element.id === `page-${page}`);
    });

    $$('.nav-link[data-page]').forEach(button => {
        button.classList.toggle('active', button.dataset.page === page);
    });

    const pageTitles = {
        dashboard: 'Dashboard',
        cashier: 'Kasir / Transaksi',
        products: 'Produk',
        inventory: 'Persediaan',
        transactions: 'Riwayat Transaksi',
        cashiers: 'Manajemen Kasir',
        reports: 'Laporan',
        settings: 'Pengaturan'
    };

    $('#pageTitle').textContent = pageTitles[page] || 'Sidogiri Expo POS';
    $('#sidebar').classList.remove('open');

    renderAll();
}

function renderAll() {
    renderDashboard();
    renderPos();
    renderProducts();
    renderInventory();
    renderTransactions();
    renderCashiers();
    renderReports();
}

/* =========================================================
   03. DASHBOARD
========================================================= */

function transactionRow(transaction) {
    return `
        <tr>
            <td>${escapeHTML(transaction.invoice)}</td>
            <td>${escapeHTML(transaction.cashier)}</td>
            <td>${escapeHTML(transaction.timeText)}</td>
            <td>${paymentLabel(transaction.method)}</td>
            <td>${money(transaction.total)}</td>
            <td>
                <span class="status ${transaction.status}">
                    ${statusLabel(transaction.status)}
                </span>
            </td>
        </tr>
    `;
}

function renderDashboard() {
    const done = completed();

    const revenue = done.reduce((sum, transaction) => sum + transaction.total, 0);
    const itemCount = done.reduce((sum, transaction) => {
        return sum + transaction.items.reduce((itemSum, item) => itemSum + item.qty, 0);
    }, 0);

    $('#statRevenue').textContent = money(revenue);
    $('#statTransactions').textContent = done.length;
    $('#statItems').textContent = itemCount;
    $('#statPending').textContent = transactions.filter(
        transaction => transaction.status === 'pending_payment'
    ).length;

    $('#recentTransactions').innerHTML = transactions.length
        ? [...transactions].reverse().slice(0, 6).map(transactionRow).join('')
        : '<tr><td colspan="6" class="empty-cell">Belum ada transaksi.</td></tr>';

    renderPaymentBars($('#paymentSummary'));

    const days = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

    const values = days.map((day, index) => {
        return done
            .filter(transaction => new Date(transaction.time).getDay() === (index + 1) % 7)
            .reduce((sum, transaction) => sum + transaction.total, 0);
    });

    const maximum = Math.max(...values, 1);

    $('#salesChart').innerHTML = done.length
        ? `
            <div style="display:flex;align-items:end;gap:12px;height:155px;width:100%;padding:8px 12px">
                ${values.map((value, index) => `
                    <div style="flex:1;text-align:center;height:100%;display:flex;flex-direction:column;justify-content:end;gap:8px">
                        <div
                            title="${money(value)}"
                            style="height:${Math.max(5, value / maximum * 115)}px;background:#91a68e;border-radius:5px 5px 2px 2px">
                        </div>
                        <small style="font-size:9px;color:#929b94">${days[index]}</small>
                    </div>
                `).join('')}
            </div>
        `
        : '<div class="empty-state">Belum ada transaksi. Buat transaksi demo untuk melihat ringkasan.</div>';
}

function renderPaymentBars(target) {
    if (!target) return;

    const done = completed();
    const total = done.reduce((sum, transaction) => sum + transaction.total, 0);

    if (!done.length) {
        target.innerHTML = '<div class="empty-state">Belum ada data pembayaran.</div>';
        return;
    }

    const methods = ['cash', 'qris', 'bank_transfer'];

    target.innerHTML = methods.map(method => {
        const value = done
            .filter(transaction => transaction.method === method)
            .reduce((sum, transaction) => sum + transaction.total, 0);

        const percentage = total ? value / total * 100 : 0;

        return `
            <div class="payment-row">
                <span>${paymentLabel(method)}</span>
                <div class="bar-track">
                    <div class="bar-fill" style="width:${percentage}%"></div>
                </div>
                <b>${money(value)}</b>
            </div>
        `;
    }).join('');
}

/* =========================================================
   04. KASIR DAN KERANJANG
========================================================= */

function renderPos() {
    const query = ($('#productSearch')?.value || '').toLowerCase();
    const category = $('#categoryFilter')?.value || 'all';

    const filteredProducts = products.filter(product => {
        const matchesCategory = category === 'all' || product.category === category;
        const matchesSearch = `${product.name} ${product.sku}`.toLowerCase().includes(query);

        return product.active && matchesCategory && matchesSearch;
    });

    $('#posProducts').innerHTML = filteredProducts.length
        ? filteredProducts.map(product => `
            <button
                class="product-card"
                data-add="${product.id}"
                ${product.stock <= 0 ? 'disabled' : ''}>
                <div class="product-art">
                    ${product.image
                        ? `<img src="${product.image}" alt="${escapeHTML(product.name)}">`
                        : (product.icon || '◇')}
                </div>
                <h4>${escapeHTML(product.name)}</h4>
                <small>${escapeHTML(product.category)}</small>
                <span class="stock-note">Stok ${product.stock}</span>
                <span class="product-price">${money(product.price)}</span>
            </button>
        `).join('')
        : '<div class="empty-state">Produk tidak ditemukan.</div>';

    $$('[data-add]').forEach(button => {
        button.onclick = () => addCart(Number(button.dataset.add));
    });

    renderCart();
}

function addCart(productId) {
    const product = products.find(item => item.id === productId);

    if (!product || product.stock <= 0) {
        toast('Stok produk habis');
        return;
    }

    const cartItem = cart.find(item => item.id === productId);

    if (cartItem) {
        if (cartItem.qty >= product.stock) {
            toast('Jumlah melebihi stok');
            return;
        }

        cartItem.qty += 1;
    } else {
        cart.push({ id: productId, qty: 1 });
    }

    renderCart();
}

function changeQty(productId, change) {
    const cartItem = cart.find(item => item.id === productId);
    const product = products.find(item => item.id === productId);

    if (!cartItem || !product) return;

    if (cartItem.qty + change > product.stock) {
        toast('Jumlah melebihi stok');
        return;
    }

    cartItem.qty += change;

    if (cartItem.qty <= 0) {
        cart = cart.filter(item => item.id !== productId);
    }

    renderCart();
}

function getCartSummary() {
    const subtotal = cart.reduce((sum, item) => {
        const product = products.find(product => product.id === item.id);
        return sum + (product ? product.price * item.qty : 0);
    }, 0);

    const discount = Math.max(0, Number($('#discountInput')?.value) || 0);

    return {
        count: cart.reduce((sum, item) => sum + item.qty, 0),
        subtotal,
        discount,
        total: Math.max(0, subtotal - discount)
    };
}

function renderCart() {
    const summary = getCartSummary();

    $('#cartCount').textContent = summary.count;
    $('#cartSubtotal').textContent = money(summary.subtotal);
    $('#cartTotal').textContent = money(summary.total);
    $('#checkoutBtn').disabled = summary.count === 0;

    $('#cartItems').innerHTML = cart.length
        ? cart.map(item => {
            const product = products.find(product => product.id === item.id);
            if (!product) return '';

            return `
                <div class="cart-item">
                    <div class="cart-item-art">
                        ${product.image
                            ? `<img src="${product.image}" alt="">`
                            : (product.icon || '◇')}
                    </div>

                    <div class="cart-item-info">
                        <b>${escapeHTML(product.name)}</b>
                        <small>${money(product.price)} · ${money(product.price * item.qty)}</small>
                    </div>

                    <div class="qty-control">
                        <button data-minus="${product.id}" aria-label="Kurangi">−</button>
                        <span>${item.qty}</span>
                        <button data-plus="${product.id}" aria-label="Tambah">＋</button>
                    </div>
                </div>
            `;
        }).join('')
        : `
            <div class="cart-empty">
                <span>▣</span>
                <b>Keranjang masih kosong</b>
                <small>Pilih produk untuk memulai transaksi.</small>
            </div>
        `;

    $$('[data-minus]').forEach(button => {
        button.onclick = () => changeQty(Number(button.dataset.minus), -1);
    });

    $$('[data-plus]').forEach(button => {
        button.onclick = () => changeQty(Number(button.dataset.plus), 1);
    });
}
/* =========================================================
   05. MODAL DAN PEMBAYARAN
========================================================= */

function closeModal() {
    $('#modalBackdrop').classList.remove('show');
}

function openModal(title, content, onSubmit) {
    $('#modalTitle').textContent = title;
    $('#modalContent').innerHTML = content;
    $('#modalBackdrop').classList.add('show');

    const submitButton = $('#modalSubmit');

    if (submitButton && typeof onSubmit === 'function') {
        submitButton.onclick = () => {
            if (onSubmit() !== false) {
                closeModal();
            }
        };
    }

    $('#cancelModal')?.addEventListener('click', closeModal);
}

function createInvoiceNumber() {
    const datePart = new Date().toISOString().slice(0, 10).replaceAll('-', '');
    const sequence = String(transactions.length + 1).padStart(4, '0');

    return `SE27-${datePart}-${sequence}`;
}

function checkout() {
    if (!cart.length) return;

    const summary = getCartSummary();

    const modalContent = `
        <div class="form-grid">
            <label class="wide">
                Total tagihan
                <input value="${money(summary.total)}" disabled>
            </label>

            <label class="wide">
                Metode pembayaran
                <select id="payMethod">
                    <option value="cash">Tunai</option>
                    <option value="qris">QRIS</option>
                    <option value="bank_transfer">Transfer bank</option>
                </select>
            </label>

            <label class="wide" id="cashField">
                Uang diterima (Rp)
                <input id="cashReceived" type="number" min="${summary.total}" value="${summary.total}">
            </label>

            <label class="wide">
                Nama kasir
                <input id="cashierName" value="Admin Expo">
            </label>
        </div>

        <p class="muted" id="paymentHint">
            Pembayaran tunai langsung diselesaikan.
        </p>

        <div class="modal-actions">
            <button class="secondary" id="cancelModal">Kembali</button>
            <button class="primary" id="modalSubmit">Simpan transaksi</button>
        </div>
    `;

    openModal('Konfirmasi pembayaran', modalContent, () => {
        const method = $('#payMethod').value;
        const received = Number($('#cashReceived')?.value || 0);

        if (method === 'cash' && received < summary.total) {
            toast('Uang diterima kurang');
            return false;
        }

        const hasInsufficientStock = cart.some(item => {
            const product = products.find(product => product.id === item.id);
            return !product || product.stock < item.qty;
        });

        if (hasInsufficientStock) {
            toast('Stok berubah, periksa keranjang');
            return false;
        }

        const items = cart.map(item => {
            const product = products.find(product => product.id === item.id);
            return { ...product, qty: item.qty };
        });

        const status = method === 'cash' ? 'completed' : 'pending_payment';

        // Stok hanya langsung dikurangi untuk pembayaran tunai yang selesai.
        // QRIS dan transfer menunggu verifikasi admin.
        if (status === 'completed') {
            items.forEach(item => {
                const product = products.find(product => product.id === item.id);
                product.stock -= item.qty;
            });
        }

        const transaction = {
            invoice: createInvoiceNumber(),
            cashier: $('#cashierName').value.trim() || 'Kasir',
            time: new Date().toISOString(),
            timeText: dateNow(),
            method,
            status,
            subtotal: summary.subtotal,
            discount: summary.discount,
            total: summary.total,
            received,
            change: method === 'cash' ? received - summary.total : 0,
            items
        };

        transactions.push(transaction);
        cart = [];
        $('#discountInput').value = 0;

        renderAll();

        toast(
            method === 'cash'
                ? 'Transaksi berhasil disimpan'
                : 'Transaksi menunggu verifikasi admin'
        );

        window.setTimeout(() => showReceipt(transaction), 100);
        return true;
    });

    $('#payMethod').onchange = () => {
        const isCash = $('#payMethod').value === 'cash';

        $('#cashField').style.display = isCash ? 'grid' : 'none';

        $('#paymentHint').textContent = isCash
            ? 'Pembayaran tunai langsung diselesaikan.'
            : 'Status menunggu verifikasi admin. Stok akan dikurangi setelah pembayaran dikonfirmasi.';
    };
}

function verifyTransaction(invoice) {
    const transaction = transactions.find(item => item.invoice === invoice);
    if (!transaction || transaction.status !== 'pending_payment') return;

    const hasInsufficientStock = transaction.items.some(item => {
        const product = products.find(product => product.id === item.id);
        return !product || product.stock < item.qty;
    });

    if (hasInsufficientStock) {
        toast('Stok tidak cukup untuk verifikasi');
        return;
    }

    transaction.items.forEach(item => {
        const product = products.find(product => product.id === item.id);
        product.stock -= item.qty;
    });

    transaction.status = 'completed';

    renderAll();
    toast('Pembayaran berhasil diverifikasi');
}

/* =========================================================
   06. STRUK TRANSAKSI
========================================================= */

function receiptMarkup(transaction) {
    const itemRows = transaction.items.map(item => `
        <div class="receipt-line">
            <span>${escapeHTML(item.name)} × ${item.qty}</span>
            <b>${money(item.price * item.qty)}</b>
        </div>
    `).join('');

    return `
        <div class="receipt" id="receiptPrint">
            <h3>${CONFIG.storeName}</h3>
            <p style="text-align:center">${CONFIG.receiptSubtitle}</p>

            <hr>

            <p>
                ${escapeHTML(transaction.invoice)}<br>
                ${escapeHTML(transaction.timeText)}<br>
                Kasir: ${escapeHTML(transaction.cashier)}
            </p>

            <hr>
            ${itemRows}
            <hr>

            <div class="receipt-line">
                <span>Subtotal</span>
                <b>${money(transaction.subtotal)}</b>
            </div>

            <div class="receipt-line">
                <span>Diskon</span>
                <b>${money(transaction.discount)}</b>
            </div>

            <div class="receipt-line">
                <strong>TOTAL</strong>
                <strong>${money(transaction.total)}</strong>
            </div>

            <div class="receipt-line">
                <span>Pembayaran</span>
                <b>${paymentLabel(transaction.method)}</b>
            </div>

            ${transaction.method === 'cash' ? `
                <div class="receipt-line">
                    <span>Diterima</span>
                    <b>${money(transaction.received)}</b>
                </div>

                <div class="receipt-line">
                    <span>Kembali</span>
                    <b>${money(transaction.change)}</b>
                </div>
            ` : ''}

            <hr>

            <p style="text-align:center">
                Terima kasih telah mendukung Sidogiri Expo.
            </p>
        </div>
    `;
}

function printReceipt(transaction) {
    const printWindow = window.open('', '_blank', 'width=420,height=650');

    if (!printWindow) {
        toast('Izinkan pop-up browser untuk mencetak struk');
        return;
    }

    printWindow.document.write(`
        <!DOCTYPE html>
        <html lang="id">
        <head>
            <meta charset="UTF-8">
            <title>Struk ${escapeHTML(transaction.invoice)}</title>
            <style>
                body {
                    max-width: 340px;
                    margin: 0 auto;
                    padding: 18px;
                    color: #222;
                    font: 12px monospace;
                }

                h3 { text-align: center; }

                hr {
                    border: 0;
                    border-top: 1px dashed #999;
                }

                .receipt-line {
                    display: flex;
                    justify-content: space-between;
                    gap: 12px;
                    margin: 8px 0;
                }

                @media print {
                    body { padding: 0; }
                }
            </style>
        </head>
        <body>
            ${receiptMarkup(transaction)}
            <script>
                window.onload = () => {
                    window.print();
                };
            <\/script>
        </body>
        </html>
    `);

    printWindow.document.close();
}

function showReceipt(transaction) {
    const content = `
        ${receiptMarkup(transaction)}

        <div class="modal-actions">
            <button class="secondary" id="receiptClose">Tutup</button>
            <button class="primary" id="printReceipt">Cetak / Simpan PDF</button>
        </div>
    `;

    openModal('Struk transaksi', content, null);

    $('#receiptClose').onclick = closeModal;
    $('#printReceipt').onclick = () => printReceipt(transaction);
}

/* =========================================================
   07. MANAJEMEN PRODUK
========================================================= */

function renderProducts() {
    const query = ($('#adminProductSearch')?.value || '').toLowerCase();

    const filteredProducts = products.filter(product => {
        return `${product.name} ${product.sku}`.toLowerCase().includes(query);
    });

    $('#productCountLabel').textContent = `${products.length} produk`;

    $('#productTable').innerHTML = filteredProducts.length
        ? filteredProducts.map(product => `
            <tr>
                <td>${escapeHTML(product.name)}</td>
                <td>${escapeHTML(product.sku)}</td>
                <td>${escapeHTML(product.category)}</td>
                <td>${money(product.price)}</td>
                <td>${product.stock}</td>
                <td>
                    <span class="status ${product.active ? 'completed' : 'cancelled'}">
                        ${product.active ? 'Aktif' : 'Nonaktif'}
                    </span>
                </td>
                <td>
                    <button class="text-button" data-edit="${product.id}">Edit</button>
                </td>
            </tr>
        `).join('')
        : '<tr><td colspan="7" class="empty-cell">Produk tidak ditemukan.</td></tr>';

    $$('[data-edit]').forEach(button => {
        button.onclick = () => editProduct(Number(button.dataset.edit));
    });
}

function productForm(product = {}) {
    const data = {
        name: '',
        sku: '',
        category: categories[0],
        price: '',
        cost: '',
        stock: 0,
        active: true,
        image: '',
        ...product
    };

    return `
        <div class="form-grid">
            <label class="wide">
                Nama produk
                <input id="fName" value="${escapeHTML(data.name)}" required>
            </label>

            <label class="wide">
                Foto produk
                <span class="field-hint">Format JPG / PNG · Maksimal 5 MB</span>

                <div class="image-upload-box">
                    <input
                        id="fImage"
                        type="file"
                        accept="image/jpeg,image/png,.jpg,.jpeg,.png"
                    >

                    <div class="image-preview" id="fImagePreview">
                        ${data.image
                            ? `<img src="${data.image}" alt="Foto produk">`
                            : '<span class="image-preview-icon">＋</span><span>Tambah foto produk</span>'}
                    </div>

                    <input type="hidden" id="fImageData" value="${data.image}">
                </div>
            </label>

            <label>
                Kode SKU
                <input id="fSku" value="${escapeHTML(data.sku)}">
            </label>

            <label>
                Kategori
                <select id="fCategory">
                    ${categories.map(category => `
                        <option value="${escapeHTML(category)}" ${category === data.category ? 'selected' : ''}>
                            ${escapeHTML(category)}
                        </option>
                    `).join('')}
                </select>
            </label>

            <label>
                Harga jual
                <input id="fPrice" type="number" min="0" value="${data.price}">
            </label>

            <label>
                Harga modal
                <input id="fCost" type="number" min="0" value="${data.cost}">
            </label>

            <label>
                Stok
                <input id="fStock" type="number" min="0" value="${data.stock}">
            </label>

            <label>
                Status
                <select id="fActive">
                    <option value="true" ${data.active ? 'selected' : ''}>Aktif</option>
                    <option value="false" ${!data.active ? 'selected' : ''}>Nonaktif</option>
                </select>
            </label>
        </div>

        <div class="modal-actions">
            <button class="secondary" id="cancelModal">Batal</button>
            <button class="primary" id="modalSubmit">Simpan produk</button>
        </div>
    `;
}

function setupProductImageInput(existingImage = '') {
    const fileInput = $('#fImage');
    if (!fileInput) return;

    fileInput.onchange = () => {
        const file = fileInput.files?.[0];
        if (!file) return;

        const validType = ['image/jpeg', 'image/png'].includes(file.type);
        const maxSize = 5 * 1024 * 1024;

        if (!validType) {
            toast('Foto harus berformat JPG atau PNG');
            fileInput.value = '';
            return;
        }

        if (file.size > maxSize) {
            toast('Ukuran foto maksimal 5 MB');
            fileInput.value = '';
            return;
        }

        const reader = new FileReader();

        reader.onload = () => {
            const imageData = String(reader.result || '');
            $('#fImageData').value = imageData;
            $('#fImagePreview').innerHTML = `
                <img src="${imageData}" alt="Preview foto produk">
            `;
        };

        reader.onerror = () => toast('Foto gagal dibaca');

        reader.readAsDataURL(file);
    };

    $('#fImageData').value = existingImage;
}
function readProductForm() {
    const name = $('#fName').value.trim();
    const sku = $('#fSku').value.trim();
    const priceValue = $('#fPrice').value;

    if (!name || !sku || priceValue === '') {
        toast('Lengkapi nama, SKU, dan harga');
        return null;
    }

    const price = Number(priceValue);
    const cost = Number($('#fCost').value || 0);
    const stock = Number($('#fStock').value || 0);

    if ([price, cost, stock].some(value => !Number.isFinite(value) || value < 0)) {
        toast('Harga dan stok harus berupa angka nol atau lebih');
        return null;
    }

    return {
        name,
        sku,
        category: $('#fCategory').value,
        price,
        cost,
        stock,
        active: $('#fActive').value === 'true',
        image: $('#fImageData')?.value || '',
        icon: '◇'
    };
}

function editProduct(productId) {
    const product = products.find(item => item.id === productId);
    if (!product) return;

    openModal('Edit produk', productForm(product), () => {
        const updatedProduct = readProductForm();
        if (!updatedProduct) return false;

        const duplicateSku = products.some(item =>
            item.id !== productId && item.sku.toLowerCase() === updatedProduct.sku.toLowerCase()
        );

        if (duplicateSku) {
            toast('SKU sudah digunakan');
            return false;
        }

        Object.assign(product, updatedProduct);
        renderAll();
        toast('Produk diperbarui');
        return true;
    });

    setupProductImageInput(product.image);
}

function addProduct() {
    openModal('Tambah produk', productForm(), () => {
        const product = readProductForm();
        if (!product) return false;

        const duplicateSku = products.some(item =>
            item.sku.toLowerCase() === product.sku.toLowerCase()
        );

        if (duplicateSku) {
            toast('SKU sudah digunakan');
            return false;
        }

        product.id = Math.max(0, ...products.map(item => item.id)) + 1;
        products.push(product);

        renderAll();
        toast('Produk ditambahkan');
        return true;
    });

    setupProductImageInput();
}

/* =========================================================
   08. PERSEDIAAN
========================================================= */

function renderInventory() {
    $('#inventoryKinds').textContent = products.length;

    $('#inventoryUnits').textContent = products.reduce(
        (sum, product) => sum + product.stock,
        0
    );

    $('#inventoryLow').textContent = products.filter(
        product => product.stock <= CONFIG.lowStockLimit
    ).length;

    $('#inventoryTable').innerHTML = products.map(product => `
        <tr>
            <td>${escapeHTML(product.name)}</td>
            <td>${escapeHTML(product.sku)}</td>
            <td>${escapeHTML(product.category)}</td>
            <td><b>${product.stock}</b></td>
            <td>
                <span class="status ${product.stock <= CONFIG.lowStockLimit ? 'pending_payment' : 'completed'}">
                    ${product.stock <= CONFIG.lowStockLimit ? 'Stok menipis' : 'Aman'}
                </span>
            </td>
        </tr>
    `).join('');
}

function openStockModal() {
    const content = `
        <div class="form-grid">
            <label class="wide">
                Produk
                <select id="stockProduct">
                    ${products.map(product => `
                        <option value="${product.id}">
                            ${escapeHTML(product.name)} (stok ${product.stock})
                        </option>
                    `).join('')}
                </select>
            </label>

            <label>
                Jenis
                <select id="stockType">
                    <option value="in">Tambah stok</option>
                    <option value="out">Kurangi stok</option>
                    <option value="set">Atur jumlah akhir</option>
                </select>
            </label>

            <label>
                Jumlah
                <input id="stockQty" type="number" min="0" value="1">
            </label>

            <label class="wide">
                Catatan
                <input id="stockNote" placeholder="Alasan penyesuaian">
            </label>
        </div>

        <div class="modal-actions">
            <button class="secondary" id="cancelModal">Batal</button>
            <button class="primary" id="modalSubmit">Simpan stok</button>
        </div>
    `;

    openModal('Penyesuaian stok', content, () => {
        const product = products.find(item => item.id === Number($('#stockProduct').value));
        const quantity = Number($('#stockQty').value);
        const type = $('#stockType').value;

        if (!product || !Number.isFinite(quantity) || quantity < 0) {
            toast('Jumlah tidak valid');
            return false;
        }

        const nextStock = type === 'in'
            ? product.stock + quantity
            : type === 'out'
                ? product.stock - quantity
                : quantity;

        if (nextStock < 0) {
            toast('Stok tidak boleh negatif');
            return false;
        }

        product.stock = nextStock;

        renderAll();
        toast('Stok berhasil diperbarui');
        return true;
    });
}

/* =========================================================
   09. RIWAYAT TRANSAKSI
========================================================= */

function renderTransactions() {
    const query = ($('#transactionSearch')?.value || '').toLowerCase();
    const status = $('#transactionStatus')?.value || 'all';

    const filteredTransactions = transactions.filter(transaction => {
        const matchesStatus = status === 'all' || transaction.status === status;
        const searchText = `${transaction.invoice} ${transaction.cashier}`.toLowerCase();

        return matchesStatus && searchText.includes(query);
    });

    $('#transactionTable').innerHTML = filteredTransactions.length
        ? [...filteredTransactions].reverse().map(transaction => `
            <tr>
                <td>${escapeHTML(transaction.invoice)}</td>
                <td>${escapeHTML(transaction.cashier)}</td>
                <td>${escapeHTML(transaction.timeText)}</td>
                <td>${paymentLabel(transaction.method)}</td>
                <td>${money(transaction.total)}</td>
                <td>
                    <span class="status ${transaction.status}">
                        ${statusLabel(transaction.status)}
                    </span>
                </td>
                <td class="transaction-actions">
                    <button class="text-button" data-receipt="${escapeHTML(transaction.invoice)}">
                        Lihat struk
                    </button>

                    ${transaction.status === 'pending_payment' ? `
                        <button class="text-button" data-verify="${escapeHTML(transaction.invoice)}">
                            Verifikasi
                        </button>
                    ` : ''}
                </td>
            </tr>
        `).join('')
        : '<tr><td colspan="7" class="empty-cell">Belum ada transaksi yang sesuai.</td></tr>';

    $$('[data-receipt]').forEach(button => {
        button.onclick = () => {
            const transaction = transactions.find(
                item => item.invoice === button.dataset.receipt
            );

            if (transaction) showReceipt(transaction);
        };
    });

    $$('[data-verify]').forEach(button => {
        button.onclick = () => verifyTransaction(button.dataset.verify);
    });
}

/* =========================================================
   10. MANAJEMEN KASIR
========================================================= */

function renderCashiers() {
    $('#cashierTable').innerHTML = cashiers.map(cashier => {
        const transactionCount = transactions.filter(transaction => {
            return transaction.cashier === cashier.name && transaction.status === 'completed';
        }).length;

        return `
            <tr>
                <td>${escapeHTML(cashier.name)}</td>
                <td>${escapeHTML(cashier.username)}</td>
                <td>${escapeHTML(cashier.role)}</td>
                <td>
                    <span class="status ${cashier.active ? 'completed' : 'cancelled'}">
                        ${cashier.active ? 'Aktif' : 'Nonaktif'}
                    </span>
                </td>
                <td>${transactionCount}</td>
            </tr>
        `;
    }).join('');
}

function addCashier() {
    const content = `
        <div class="form-grid">
            <label class="wide">
                Nama kasir
                <input id="newCashierName" placeholder="Nama lengkap">
            </label>

            <label class="wide">
                Username
                <input id="newCashierUser" placeholder="contoh: kasir03">
            </label>
        </div>

        <p class="muted">
            Ini hanya menambah data tampilan demo, belum membuat akun login Supabase.
        </p>

        <div class="modal-actions">
            <button class="secondary" id="cancelModal">Batal</button>
            <button class="primary" id="modalSubmit">Tambah kasir</button>
        </div>
    `;

    openModal('Tambah kasir demo', content, () => {
        const name = $('#newCashierName').value.trim();
        const username = $('#newCashierUser').value.trim();

        if (!name || !username) {
            toast('Nama dan username wajib diisi');
            return false;
        }

        const usernameExists = cashiers.some(cashier =>
            cashier.username.toLowerCase() === username.toLowerCase()
        );

        if (usernameExists) {
            toast('Username sudah digunakan');
            return false;
        }

        cashiers.push({
            name,
            username,
            role: 'Kasir',
            active: true
        });

        renderCashiers();
        toast('Kasir demo ditambahkan');
        return true;
    });
}

/* =========================================================
   11. LAPORAN DAN EKSPOR
========================================================= */

function renderReports() {
    const done = completed();
    const revenue = done.reduce((sum, transaction) => sum + transaction.total, 0);

    $('#reportRevenue').textContent = money(revenue);
    $('#reportCount').textContent = done.length;
    $('#reportAverage').textContent = money(done.length ? revenue / done.length : 0);

    $('#reportPending').textContent = transactions.filter(
        transaction => transaction.status === 'pending_payment'
    ).length;

    renderPaymentBars($('#reportPayments'));
}

function csvExport(filename, rows) {
    const csv = rows.map(row => {
        return row.map(value => {
            return `"${String(value ?? '').replaceAll('"', '""')}"`;
        }).join(',');
    }).join('\n');

    const blob = new Blob(['\ufeff' + csv], {
        type: 'text/csv;charset=utf-8;'
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    link.href = url;
    link.download = filename;
    link.click();

    URL.revokeObjectURL(url);
}

function exportTransactions() {
    const rows = [
        ['Invoice', 'Kasir', 'Tanggal', 'Metode', 'Total', 'Status'],
        ...transactions.map(transaction => [
            transaction.invoice,
            transaction.cashier,
            transaction.timeText,
            paymentLabel(transaction.method),
            transaction.total,
            statusLabel(transaction.status)
        ])
    ];

    csvExport('sidogiri-expo-transaksi.csv', rows);
}

function exportReport() {
    const rows = [
        ['Invoice', 'Kasir', 'Tanggal', 'Metode', 'Total', 'Status'],
        ...completed().map(transaction => [
            transaction.invoice,
            transaction.cashier,
            transaction.timeText,
            paymentLabel(transaction.method),
            transaction.total,
            statusLabel(transaction.status)
        ])
    ];

    csvExport('sidogiri-expo-laporan.csv', rows);
}

/* =========================================================
   12. INISIALISASI APLIKASI
========================================================= */

function bindEvents() {
    // Navigasi utama
    $$('.nav-link[data-page]').forEach(button => {
        button.addEventListener('click', () => navigate(button.dataset.page));
    });

    $$('[data-goto]').forEach(button => {
        button.addEventListener('click', () => navigate(button.dataset.goto));
    });

    $('#mobileMenu').onclick = () => {
        $('#sidebar').classList.toggle('open');
    };

    // Modal umum
    $('#closeModal').onclick = closeModal;

    $('#modalBackdrop').onclick = event => {
        if (event.target.id === 'modalBackdrop') closeModal();
    };

    // Kasir / keranjang
    $('#productSearch').oninput = renderPos;
    $('#categoryFilter').onchange = renderPos;
    $('#discountInput').oninput = renderCart;

    $('#clearCart').onclick = () => {
        cart = [];
        $('#discountInput').value = 0;
        renderCart();
    };

    $('#checkoutBtn').onclick = checkout;

    // Produk
    $('#addProductBtn').onclick = addProduct;
    $('#adminProductSearch').oninput = renderProducts;

    // Persediaan
    $('#stockBtn').onclick = openStockModal;

    // Riwayat transaksi
    $('#transactionSearch').oninput = renderTransactions;
    $('#transactionStatus').onchange = renderTransactions;

    // Manajemen kasir
    $('#addCashierBtn').onclick = addCashier;

    // Laporan
    $('#exportTransactions').onclick = exportTransactions;
    $('#exportReport').onclick = exportReport;

    // Pengaturan demo
    $('#saveSettings').onclick = () => {
        toast('Pengaturan demo tersimpan untuk sesi ini');
    };
}

function initializeApp() {
    $('#today').textContent = new Date().toLocaleDateString(CONFIG.locale, {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric'
    });

    const categorySelect = $('#categoryFilter');

    categories.forEach(category => {
        const option = document.createElement('option');
        option.value = category;
        option.textContent = category;
        categorySelect.appendChild(option);
    });

    bindEvents();
    renderAll();
}

initializeApp();