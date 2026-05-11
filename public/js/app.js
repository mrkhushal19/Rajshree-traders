// SPA Router & Unified Logic
const API_URL = '/api';

document.addEventListener('DOMContentLoaded', () => {
    // Show body
    document.body.style.display = 'block';

    handleRoute();
    
    // Intercept all links to use SPA routing
    document.body.addEventListener('click', e => {
        if (e.target.tagName === 'A' && e.target.getAttribute('href') && e.target.getAttribute('href').startsWith('/')) {
            e.preventDefault();
            navigate(e.target.getAttribute('href'));
        }
        if (e.target.closest('button') && e.target.closest('button').getAttribute('onclick')?.includes('window.location.href')) {
            const btn = e.target.closest('button');
            const hrefMatch = btn.getAttribute('onclick').match(/window\.location\.href\s*=\s*'([^']+)'/);
            if(hrefMatch) {
                e.preventDefault();
                e.stopPropagation();
                navigate(hrefMatch[1]);
            }
        }
    });

    window.addEventListener('popstate', handleRoute);
    setupEventListeners();
});

function handleRoute() {
    const path = window.location.pathname;
    const token = localStorage.getItem('token');
    const role = localStorage.getItem('role');

    // Hide all views
    document.querySelectorAll('.view-section').forEach(el => el.style.display = 'none');

    // Redirect logic
    if (path === '/login') {
        if (token) return navigate(role === 'admin' ? '/admin' : '/');
        document.getElementById('view-login').style.display = 'flex';
        // Ensure login tab is active by default
        switchAuthTab('login');
    } else if (path === '/reset-password') {
        document.getElementById('view-reset-password').style.display = 'flex';
    } else if (path === '/dashboard') {
        if (!token || role !== 'user') return navigate('/login');
        document.getElementById('view-dashboard').style.display = 'block';
        initDashboard();
    } else if (path === '/admin') {
        if (!token || role !== 'admin') return navigate('/login');
        document.getElementById('view-admin').style.display = 'flex';
        initAdmin();
    } else { // Storefront ('/')
        // User's request: "if user ia admin redirect it to admin paned or if the user is client then redirect it to client page"
        // And they want the storefront to require login: "login page first after that..."
        if (!token) return navigate('/login');
        if (role === 'admin') return navigate('/admin');
        
        document.getElementById('view-store').style.display = 'block';
        initStorefront();
    }
}

function navigate(path) {
    window.history.pushState({}, '', path);
    handleRoute();
}

function authHeaders() {
    return {
        'Authorization': `Bearer ${localStorage.getItem('token')}`
    };
}

function logout() {
    localStorage.clear();
    navigate('/login');
}

window.navigate = navigate;
window.logout = logout;
window.logoutAdmin = logout;

// --- Event Listeners Setup ---
function setupEventListeners() {
    // Auth Forms
    document.getElementById('loginForm')?.addEventListener('submit', handleLogin);
    document.getElementById('registerForm')?.addEventListener('submit', handleRegister);
    document.getElementById('forgotForm')?.addEventListener('submit', handleForgotPassword);
    document.getElementById('resetPasswordForm')?.addEventListener('submit', handleResetPassword);

    // Dashboard Forms
    document.getElementById('changePasswordForm')?.addEventListener('submit', handleChangePassword);

    // Admin Forms
    document.getElementById('addProductForm')?.addEventListener('submit', handleAddProduct);

    // Storefront Forms
    document.getElementById('orderForm')?.addEventListener('submit', handleOrderSubmit);
    document.getElementById('customForm')?.addEventListener('submit', handleCustomSubmit);

    // Search input
    const searchInput = document.getElementById('searchInput');
    if (searchInput) {
        let debounceTimer;
        searchInput.addEventListener('input', (e) => {
            clearTimeout(debounceTimer);
            debounceTimer = setTimeout(() => {
                fetchProducts(e.target.value.trim());
            }, 300);
        });
    }

    // Image upload preview for custom form
    const customImageInput = document.getElementById('customImage');
    if (customImageInput) {
        customImageInput.addEventListener('change', function() {
            const imagePreview = document.getElementById('imagePreview');
            const uploadLabel = document.querySelector('.image-upload-label');
            if (this.files && this.files[0]) {
                const reader = new FileReader();
                reader.onload = function(e) {
                    imagePreview.style.backgroundImage = `url(${e.target.result})`;
                    imagePreview.classList.remove('hidden');
                    uploadLabel.querySelector('span').textContent = 'Image selected (click to change)';
                }
                reader.readAsDataURL(this.files[0]);
            }
        });
    }

    // Modal click outside
    window.addEventListener('click', (event) => {
        const modals = document.querySelectorAll('.modal');
        modals.forEach(modal => {
            if (event.target === modal) {
                closeModal(modal.id);
            }
        });
    });
}

// --- AUTH LOGIC ---
function switchAuthTab(tab) {
    document.getElementById('loginForm')?.classList.add('hidden');
    document.getElementById('registerForm')?.classList.add('hidden');
    document.getElementById('forgotForm')?.classList.add('hidden');
    document.getElementById('tab-login')?.classList.remove('active');
    document.getElementById('tab-register')?.classList.remove('active');
    
    const errDiv = document.getElementById('errorMessage');
    if(errDiv) errDiv.style.display = 'none';

    if (tab === 'forgot') {
        document.getElementById('forgotForm')?.classList.remove('hidden');
        document.getElementById('authTitle').textContent = 'Reset Password';
        document.getElementById('forgotPassLink').style.display = 'none';
        return;
    }

    document.getElementById(`tab-${tab}`)?.classList.add('active');
    document.getElementById(`${tab}Form`)?.classList.remove('hidden');
    document.getElementById('authTitle').textContent = tab === 'login' ? 'Welcome Back' : 'Create Account';
    if (document.getElementById('forgotPassLink')) {
        document.getElementById('forgotPassLink').style.display = tab === 'login' ? 'block' : 'none';
    }
}

function showError(msg) {
    const errDiv = document.getElementById('errorMessage');
    if (errDiv) {
        errDiv.textContent = msg;
        errDiv.style.display = 'block';
    } else {
        alert(msg);
    }
}

async function handleLogin(e) {
    e.preventDefault();
    const email = document.getElementById('loginEmail').value;
    const password = document.getElementById('loginPassword').value;
    
    try {
        const res = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
        });
        const data = await res.json();
        
        if (res.ok) {
            localStorage.setItem('token', data.token);
            localStorage.setItem('role', data.role);
            localStorage.setItem('name', data.name);
            navigate(data.role === 'admin' ? '/admin' : '/dashboard');
        } else {
            showError(data.error);
        }
    } catch (err) {
        showError('Network error occurred.');
    }
}

async function handleRegister(e) {
    e.preventDefault();
    const name = document.getElementById('regName').value;
    const email = document.getElementById('regEmail').value;
    const password = document.getElementById('regPassword').value;
    
    try {
        const res = await fetch('/api/auth/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, email, password })
        });
        const data = await res.json();
        
        if (res.ok) {
            localStorage.setItem('token', data.token);
            localStorage.setItem('role', data.role);
            localStorage.setItem('name', data.name);
            navigate('/dashboard');
        } else {
            showError(data.error);
        }
    } catch (err) {
        showError('Network error occurred.');
    }
}

async function handleForgotPassword(e) {
    e.preventDefault();
    const email = document.getElementById('forgotEmail').value;
    const submitBtn = e.target.querySelector('button');
    submitBtn.disabled = true;
    submitBtn.innerHTML = 'Sending...';
    
    try {
        const res = await fetch('/api/auth/forgot-password', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email })
        });
        const data = await res.json();
        
        if (res.ok) {
            alert('Reset link sent! Please check your terminal console for the Ethereal email preview link.');
            switchAuthTab('login');
            e.target.reset();
        } else {
            showError(data.error);
        }
    } catch (err) {
        showError('Network error occurred.');
    } finally {
        submitBtn.disabled = false;
        submitBtn.innerHTML = 'Send Reset Link';
    }
}

async function handleResetPassword(e) {
    e.preventDefault();
    const urlParams = new URLSearchParams(window.location.search);
    const token = urlParams.get('token');
    const new_password = document.getElementById('newPassword').value;
    
    if (!token) {
        showError('Invalid or missing reset token. Please request a new link.');
        return;
    }

    try {
        const res = await fetch('/api/auth/reset-password', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token, new_password })
        });
        const data = await res.json();
        
        if (res.ok) {
            alert('Password successfully reset! You can now log in.');
            navigate('/login');
        } else {
            showError(data.error);
        }
    } catch (err) {
        showError('Network error occurred.');
    }
}

// --- DASHBOARD LOGIC ---
function initDashboard() {
    const name = localStorage.getItem('name');
    if (document.getElementById('welcomeUser')) {
        document.getElementById('welcomeUser').textContent = `Welcome back, ${name}`;
    }
    fetchDashboardData();
}

function switchDashTab(tabId) {
    document.getElementById('btn-orders')?.classList.remove('active');
    document.getElementById('btn-custom')?.classList.remove('active');
    document.getElementById('btn-settings')?.classList.remove('active');
    
    document.getElementById(`btn-${tabId}`)?.classList.add('active');

    document.getElementById('ordersList')?.classList.add('hidden');
    document.getElementById('customList')?.classList.add('hidden');
    document.getElementById('settingsSection')?.classList.add('hidden');

    if (tabId === 'orders') {
        document.getElementById('ordersList')?.classList.remove('hidden');
    } else if (tabId === 'custom') {
        document.getElementById('customList')?.classList.remove('hidden');
    } else if (tabId === 'settings') {
        document.getElementById('settingsSection')?.classList.remove('hidden');
    }
}

async function fetchDashboardData() {
    try {
        const [ordersRes, customRes] = await Promise.all([
            fetch('/api/user/orders', { headers: authHeaders() }),
            fetch('/api/user/custom-requests', { headers: authHeaders() })
        ]);

        const orders = await ordersRes.json();
        const custom = await customRes.json();

        renderOrders(orders);
        renderCustom(custom);
    } catch (err) {
        console.error(err);
    }
}

function renderOrders(orders) {
    const container = document.getElementById('ordersList');
    if (!container) return;
    if (orders.length === 0) {
        container.innerHTML = '<div class="empty-dashboard">No standard orders found.</div>';
        return;
    }

    container.innerHTML = orders.map(o => `
        <div class="order-card">
            <div class="order-info">
                <h3>${o.product_name}</h3>
                <p>Quantity: ${o.quantity}</p>
                <p>Date: ${new Date(o.created_at).toLocaleDateString()}</p>
            </div>
            <div class="status-badge status-${o.status.replace(' ', '-')}">${o.status}</div>
        </div>
    `).join('');
}

function renderCustom(requests) {
    const container = document.getElementById('customList');
    if (!container) return;
    if (requests.length === 0) {
        container.innerHTML = '<div class="empty-dashboard">No custom requests found.</div>';
        return;
    }

    container.innerHTML = requests.map(r => `
        <div class="order-card">
            <div class="order-info">
                <h3>${r.product_name}</h3>
                <p>Quantity: ${r.quantity}</p>
                <p>Date: ${new Date(r.created_at).toLocaleDateString()}</p>
            </div>
            <div class="status-badge status-${r.status.replace(' ', '-')}">${r.status}</div>
        </div>
    `).join('');
}

async function handleChangePassword(e) {
    e.preventDefault();
    const current_password = document.getElementById('currentPassword').value;
    const new_password = document.getElementById('newDashPassword').value;
    
    try {
        const res = await fetch('/api/user/change-password', {
            method: 'POST',
            headers: { 
                'Content-Type': 'application/json',
                ...authHeaders()
            },
            body: JSON.stringify({ current_password, new_password })
        });
        const data = await res.json();
        
        if (res.ok) {
            alert('Password updated successfully!');
            e.target.reset();
        } else {
            alert('Error: ' + data.error);
        }
    } catch (err) {
        alert('Network error occurred.');
    }
}

// --- ADMIN LOGIC ---
function initAdmin() {
    fetchAdminData();
}

function switchTab(tabId) {
    document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
    document.getElementById(`tab-${tabId}`)?.classList.add('active');
    
    document.getElementById('ordersSection').style.display = 'none';
    document.getElementById('customSection').style.display = 'none';
    document.getElementById('catalogSection').style.display = 'none';
    if(document.getElementById('usersSection')) document.getElementById('usersSection').style.display = 'none';

    if (tabId === 'orders') {
        document.getElementById('ordersSection').style.display = 'block';
        document.getElementById('pageTitle').textContent = 'Standard Orders';
    } else if (tabId === 'custom') {
        document.getElementById('customSection').style.display = 'block';
        document.getElementById('pageTitle').textContent = 'Custom Requests';
    } else if (tabId === 'catalog') {
        document.getElementById('catalogSection').style.display = 'block';
        document.getElementById('pageTitle').textContent = 'Manage Catalog';
        fetchCatalog();
    } else if (tabId === 'users') {
        document.getElementById('usersSection').style.display = 'block';
        document.getElementById('pageTitle').textContent = 'Registered Clients';
        fetchUsers();
    }
}

async function fetchAdminData() {
    await Promise.all([fetchOrders(), fetchCustomRequests()]);
}

async function fetchOrders() {
    const tbody = document.getElementById('ordersTableBody');
    if (!tbody) return;
    try {
        const res = await fetch('/api/admin/orders', { headers: authHeaders() });
        const orders = await res.json();
        
        tbody.innerHTML = '';
        if (orders.length === 0) {
            tbody.innerHTML = '<tr><td colspan="8" style="text-align: center;">No orders found</td></tr>';
            return;
        }

        orders.forEach(order => {
            const date = new Date(order.created_at).toLocaleString();
            tbody.innerHTML += `
                <tr>
                    <td>#${order.id}</td>
                    <td><strong>${order.customer_name}</strong></td>
                    <td>
                        <div>${order.phone}</div>
                        <small style="color:#64748b;">${order.address}</small>
                    </td>
                    <td><strong>${order.product_name}</strong></td>
                    <td>${order.quantity}</td>
                    <td><small>${order.notes || '-'}</small></td>
                    <td><small>${date}</small></td>
                    <td>
                        <select class="status-select status-${order.status.replace(' ', '-')}" onchange="updateStatus('orders', ${order.id}, this.value, this)">
                            <option value="Pending" ${order.status === 'Pending' ? 'selected' : ''}>Pending</option>
                            <option value="In Process" ${order.status === 'In Process' ? 'selected' : ''}>In Process</option>
                            <option value="Completed" ${order.status === 'Completed' ? 'selected' : ''}>Completed</option>
                        </select>
                    </td>
                </tr>
            `;
        });
    } catch (err) {
        tbody.innerHTML = '<tr><td colspan="8" style="text-align: center; color: red;">Error loading data</td></tr>';
    }
}

async function fetchCustomRequests() {
    const tbody = document.getElementById('customTableBody');
    if (!tbody) return;
    try {
        const res = await fetch('/api/admin/custom-requests', { headers: authHeaders() });
        const requests = await res.json();
        
        tbody.innerHTML = '';
        if (requests.length === 0) {
            tbody.innerHTML = '<tr><td colspan="8" style="text-align: center;">No custom requests found</td></tr>';
            return;
        }

        requests.forEach(req => {
            const date = new Date(req.created_at).toLocaleString();
            const imgHtml = req.image_url 
                ? `<img src="${req.image_url}" class="thumbnail" onclick="enlargeImage('${req.image_url}')" alt="Req Image">`
                : `<div class="no-image">No Img</div>`;
                
            tbody.innerHTML += `
                <tr>
                    <td>${imgHtml}</td>
                    <td><strong>${req.customer_name}</strong></td>
                    <td>${req.phone}</td>
                    <td><strong>${req.product_name}</strong></td>
                    <td>
                        <small><strong>Dims:</strong> ${req.dimensions || '-'}</small><br>
                        <small>${req.description || '-'}</small>
                    </td>
                    <td>${req.quantity}</td>
                    <td><small>${date}</small></td>
                    <td>
                        <select class="status-select status-${req.status.replace(' ', '-')}" onchange="updateStatus('custom-requests', ${req.id}, this.value, this)">
                            <option value="Pending" ${req.status === 'Pending' ? 'selected' : ''}>Pending</option>
                            <option value="In Process" ${req.status === 'In Process' ? 'selected' : ''}>In Process</option>
                            <option value="Completed" ${req.status === 'Completed' ? 'selected' : ''}>Completed</option>
                        </select>
                    </td>
                </tr>
            `;
        });
    } catch (err) {
        tbody.innerHTML = '<tr><td colspan="8" style="text-align: center; color: red;">Error loading data</td></tr>';
    }
}

async function fetchCatalog() {
    const tbody = document.getElementById('catalogTableBody');
    if (!tbody) return;
    try {
        const res = await fetch('/api/products');
        const products = await res.json();
        
        tbody.innerHTML = '';
        if (products.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4" style="text-align: center;">No products in catalog</td></tr>';
            return;
        }

        products.forEach(p => {
            tbody.innerHTML += `
                <tr>
                    <td><img src="${p.image_url}" class="thumbnail" alt="Image"></td>
                    <td><strong>${p.name}</strong></td>
                    <td>${p.category}</td>
                    <td>
                        <button class="btn btn-outline" style="color: red; border-color: red; padding: 0.2rem 0.5rem;" onclick="deleteProduct(${p.id})">Remove</button>
                    </td>
                </tr>
            `;
        });
    } catch (err) {
        tbody.innerHTML = '<tr><td colspan="4" style="text-align: center; color: red;">Error loading data</td></tr>';
    }
}

async function fetchUsers() {
    const tbody = document.getElementById('usersTableBody');
    if (!tbody) return;
    try {
        const res = await fetch('/api/admin/users', { headers: authHeaders() });
        const users = await res.json();
        
        tbody.innerHTML = '';
        if (users.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" style="text-align: center;">No registered clients found</td></tr>';
            return;
        }

        users.forEach(user => {
            const date = new Date(user.created_at).toLocaleString();
            const badgeClass = user.role === 'admin' ? 'status-Pending' : 'status-In';
            tbody.innerHTML += `
                <tr>
                    <td>#${user.id}</td>
                    <td><strong>${user.name}</strong></td>
                    <td>${user.email}</td>
                    <td><span class="status-badge ${badgeClass}">${user.role}</span></td>
                    <td><small>${date}</small></td>
                </tr>
            `;
        });
    } catch (err) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align: center; color: red;">Error loading data</td></tr>';
    }
}

async function updateStatus(type, id, newStatus, selectElement) {
    try {
        const res = await fetch(`/api/admin/${type}/${id}/status`, {
            method: 'PATCH',
            headers: { 
                'Content-Type': 'application/json',
                ...authHeaders()
            },
            body: JSON.stringify({ status: newStatus })
        });
        
        if (res.ok) {
            selectElement.className = `status-select status-${newStatus.replace(' ', '-')}`;
        } else {
            alert('Failed to update status');
            fetchAdminData();
        }
    } catch (err) {
        alert('Network error');
        fetchAdminData();
    }
}

async function deleteProduct(id) {
    if (!confirm('Are you sure you want to remove this product?')) return;
    try {
        const res = await fetch(`/api/admin/products/${id}`, {
            method: 'DELETE',
            headers: authHeaders()
        });
        if (res.ok) {
            fetchCatalog();
        } else {
            alert('Failed to delete product');
        }
    } catch (err) {
        alert('Network error');
    }
}

async function handleAddProduct(e) {
    e.preventDefault();
    const formData = new FormData(e.target);
    
    try {
        const res = await fetch('/api/admin/products', {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` },
            body: formData
        });
        if (res.ok) {
            alert('Product added successfully!');
            e.target.reset();
            fetchCatalog();
        } else {
            alert('Failed to add product.');
        }
    } catch (err) {
        console.error(err);
        alert('Network Error');
    }
}

function enlargeImage(url) {
    document.getElementById('enlargedImage').src = url;
    document.getElementById('imageModal')?.classList.add('active');
}

// --- STOREFRONT LOGIC ---
function initStorefront() {
    const navLinks = document.getElementById('navLinks');
    const token = localStorage.getItem('token');
    const role = localStorage.getItem('role');
    
    if (token && navLinks) {
        if (role === 'admin') {
            navLinks.innerHTML = `
                <button class="btn btn-outline" onclick="navigate('/admin')">Admin Panel</button>
                <button class="btn btn-outline" onclick="logout()">Logout</button>
            `;
        } else {
            navLinks.innerHTML = `
                <button class="btn btn-outline" onclick="openCustomRequestModal()">Custom Request</button>
                <button class="btn btn-primary" onclick="navigate('/dashboard')">My Dashboard</button>
                <button class="btn btn-outline" style="border:none;" onclick="logout()">Logout</button>
            `;
        }
    }
    fetchProducts();
}

async function fetchProducts(query = '') {
    const productsGrid = document.getElementById('productsGrid');
    const emptyState = document.getElementById('emptyState');
    const productCount = document.getElementById('productCount');
    
    if (!productsGrid) return;

    try {
        const response = await fetch(`/api/products${query ? `?query=${encodeURIComponent(query)}` : ''}`);
        const products = await response.json();
        
        productsGrid.innerHTML = '';
        
        if (products.length === 0) {
            productsGrid.classList.add('hidden');
            emptyState.classList.remove('hidden');
            productCount.textContent = '0 items found';
            
            if (query) {
                document.getElementById('customProductName').value = query;
            }
        } else {
            productsGrid.classList.remove('hidden');
            emptyState.classList.add('hidden');
            productCount.textContent = `Showing ${products.length} items`;
            
            products.forEach(product => {
                const card = document.createElement('div');
                card.className = 'product-card';
                card.innerHTML = `
                    <img src="${product.image_url}" alt="${product.name}" class="product-image">
                    <div class="product-info">
                        <span class="product-category">${product.category}</span>
                        <h3 class="product-title">${product.name}</h3>
                        <p class="product-desc">${product.description || ''}</p>
                        <button class="btn btn-primary btn-block" onclick='openOrderModal(${JSON.stringify(product).replace(/'/g, "&#39;")})'>
                            Send Order Request
                        </button>
                    </div>
                `;
                productsGrid.appendChild(card);
            });
        }
    } catch (error) {
        console.error('Error fetching products:', error);
        productCount.textContent = 'Failed to load products.';
    }
}

function openOrderModal(product) {
    document.getElementById('hiddenProductName').value = product.name;
    document.getElementById('orderProductName').textContent = product.name;
    document.getElementById('orderProductCategory').textContent = product.category;
    document.getElementById('orderProductImage').src = product.image_url;
    
    document.getElementById('customerName').value = localStorage.getItem('name') || '';

    const modal = document.getElementById('orderModal');
    modal.classList.add('active');
    document.body.style.overflow = 'hidden';
}

function openCustomRequestModal() {
    document.getElementById('customCustomerName').value = localStorage.getItem('name') || '';

    const modal = document.getElementById('customModal');
    modal.classList.add('active');
    document.body.style.overflow = 'hidden';
}

function closeModal(modalId) {
    document.getElementById(modalId)?.classList.remove('active');
    document.body.style.overflow = 'auto';
}

async function handleOrderSubmit(e) {
    e.preventDefault();
    const submitBtn = e.target.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Sending...';

    const formData = new FormData(e.target);
    const data = Object.fromEntries(formData.entries());

    try {
        const response = await fetch('/api/orders', {
            method: 'POST',
            headers: { 
                'Content-Type': 'application/json',
                ...authHeaders()
            },
            body: JSON.stringify(data)
        });

        if (response.ok) {
            closeModal('orderModal');
            showSuccessOverlay();
            e.target.reset();
        } else {
            alert('Error submitting request. Please try again.');
        }
    } catch (error) {
        console.error('Error:', error);
        alert('An error occurred.');
    } finally {
        submitBtn.disabled = false;
        submitBtn.innerHTML = 'Send Request <i class="fa-solid fa-paper-plane"></i>';
    }
}

async function handleCustomSubmit(e) {
    e.preventDefault();
    const submitBtn = e.target.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Sending...';

    const formData = new FormData(e.target);

    try {
        const response = await fetch('/api/custom-requests', {
            method: 'POST',
            headers: authHeaders(),
            body: formData
        });

        if (response.ok) {
            closeModal('customModal');
            showSuccessOverlay();
            e.target.reset();
            document.getElementById('imagePreview')?.classList.add('hidden');
            const uploadLabel = document.querySelector('.image-upload-label span');
            if(uploadLabel) uploadLabel.textContent = 'Click to upload reference image';
        } else {
            alert('Error submitting custom request. Please try again.');
        }
    } catch (error) {
        console.error('Error:', error);
        alert('An error occurred.');
    } finally {
        submitBtn.disabled = false;
        submitBtn.innerHTML = 'Submit Custom Request <i class="fa-solid fa-paper-plane"></i>';
    }
}

function showSuccessOverlay() {
    const overlay = document.getElementById('successOverlay');
    overlay?.classList.remove('hidden');
}

function closeSuccessOverlay() {
    document.getElementById('successOverlay')?.classList.add('hidden');
}

// Ensure the necessary global functions remain accessible from inline HTML event handlers
window.switchAuthTab = switchAuthTab;
window.switchDashTab = switchDashTab;
window.switchTab = switchTab;
window.openOrderModal = openOrderModal;
window.openCustomRequestModal = openCustomRequestModal;
window.closeModal = closeModal;
window.closeSuccessOverlay = closeSuccessOverlay;
window.updateStatus = updateStatus;
window.deleteProduct = deleteProduct;
window.enlargeImage = enlargeImage;
