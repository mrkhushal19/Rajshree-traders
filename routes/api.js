const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');
const crypto = require('crypto');
const db = require('../database');

const JWT_SECRET = 'rajshree_super_secret_key_123'; // In production, use env var

// Middleware to verify JWT
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    
    if (!token) return res.status(401).json({ error: 'Access denied. No token provided.' });
    
    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) return res.status(403).json({ error: 'Invalid token.' });
        req.user = user;
        next();
    });
};

const authenticateAdmin = (req, res, next) => {
    authenticateToken(req, res, () => {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ error: 'Access denied. Admin only.' });
        }
        next();
    });
};

// Configure Multer for file uploads
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, path.join(__dirname, '../uploads/'));
    },
    filename: function (req, file, cb) {
        cb(null, Date.now() + '-' + Math.round(Math.random() * 1E9) + path.extname(file.originalname));
    }
});
const upload = multer({ storage: storage });

// --- AUTH ROUTES ---

router.post('/auth/register', async (req, res) => {
    const { name, email, password } = req.body;
    if (!name || !email || !password) return res.status(400).json({ error: 'All fields required' });

    try {
        db.get('SELECT * FROM users WHERE email = ?', [email], async (err, row) => {
            if (row) return res.status(400).json({ error: 'Email already exists' });
            
            const salt = await bcrypt.genSalt(10);
            const hash = await bcrypt.hash(password, salt);
            
            db.run('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)', [name, email, hash], function(err) {
                if (err) return res.status(500).json({ error: 'Database error' });
                const token = jwt.sign({ id: this.lastID, role: 'user' }, JWT_SECRET, { expiresIn: '24h' });
                res.status(201).json({ token, role: 'user', name });
            });
        });
    } catch (err) {
        res.status(500).json({ error: 'Server error' });
    }
});

router.post('/auth/login', (req, res) => {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'All fields required' });

    db.get('SELECT * FROM users WHERE email = ?', [email], async (err, user) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        if (!user) return res.status(400).json({ error: 'Invalid email or password' });

        const validPassword = await bcrypt.compare(password, user.password_hash);
        if (!validPassword) return res.status(400).json({ error: 'Invalid email or password' });

        const token = jwt.sign({ id: user.id, role: user.role }, JWT_SECRET, { expiresIn: '24h' });
        res.json({ token, role: user.role, name: user.name });
    });
});

router.post('/auth/forgot-password', async (req, res) => {
    const { email } = req.body;
    if (!email) return res.status(400).json({ error: 'Email is required' });

    db.get('SELECT * FROM users WHERE email = ?', [email], async (err, user) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        if (!user) return res.status(400).json({ error: 'Email not found' });
        if (user.role === 'admin') return res.status(403).json({ error: 'Admin accounts cannot be reset via this method. Please log in to your dashboard.' });

        const reset_token = crypto.randomBytes(32).toString('hex');
        const expiry = new Date(Date.now() + 3600000).toISOString(); // 1 hour

        db.run('UPDATE users SET reset_token = ?, reset_token_expiry = ? WHERE id = ?', [reset_token, expiry, user.id], async (err) => {
            if (err) return res.status(500).json({ error: 'Database error' });

            try {
                let testAccount = await nodemailer.createTestAccount();
                let transporter = nodemailer.createTransport({
                    host: "smtp.ethereal.email",
                    port: 587,
                    secure: false,
                    auth: {
                        user: testAccount.user,
                        pass: testAccount.pass,
                    },
                });

                const resetLink = `http://localhost:3000/reset-password?token=${reset_token}`;

                let info = await transporter.sendMail({
                    from: '"Rajshree Support" <support@rajshreetraders.com>',
                    to: email,
                    subject: "Password Reset Request",
                    text: `Click here to reset your password: ${resetLink}`,
                    html: `<p>Click here to reset your password: <a href="${resetLink}">${resetLink}</a></p>`,
                });

                console.log("====================================");
                console.log("PASSWORD RESET EMAIL SENT!");
                console.log("Preview URL: %s", nodemailer.getTestMessageUrl(info));
                console.log("====================================");

                res.json({ message: 'Reset link sent to your email', previewUrl: nodemailer.getTestMessageUrl(info) });
            } catch (err) {
                console.error(err);
                res.status(500).json({ error: 'Error sending email' });
            }
        });
    });
});

router.post('/auth/reset-password', async (req, res) => {
    const { token, new_password } = req.body;
    if (!token || !new_password) return res.status(400).json({ error: 'Token and new password are required' });

    db.get('SELECT * FROM users WHERE reset_token = ? AND reset_token_expiry > ?', [token, new Date().toISOString()], async (err, user) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        if (!user) return res.status(400).json({ error: 'Invalid or expired reset token' });

        const salt = await bcrypt.genSalt(10);
        const hash = await bcrypt.hash(new_password, salt);

        db.run('UPDATE users SET password_hash = ?, reset_token = NULL, reset_token_expiry = NULL WHERE id = ?', [hash, user.id], function(err) {
            if (err) return res.status(500).json({ error: 'Database error' });
            res.json({ message: 'Password has been reset successfully' });
        });
    });
});

// --- PUBLIC ROUTES ---

router.get('/products', (req, res) => {
    const { query } = req.query;
    let sql = 'SELECT * FROM products';
    let params = [];
    
    if (query) {
        sql += ' WHERE name LIKE ? OR category LIKE ?';
        params = [`%${query}%`, `%${query}%`];
    }
    
    db.all(sql, params, (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

// --- PROTECTED USER ROUTES ---

router.post('/orders', authenticateToken, (req, res) => {
    const { customer_name, phone, address, product_name, quantity, notes } = req.body;
    
    if (!customer_name || !phone || !address || !product_name) {
        return res.status(400).json({ error: 'Missing required fields' });
    }
    
    const sql = `INSERT INTO orders (user_id, customer_name, phone, address, product_name, quantity, notes) VALUES (?, ?, ?, ?, ?, ?, ?)`;
    const params = [req.user.id, customer_name, phone, address, product_name, quantity || 1, notes];
    
    db.run(sql, params, function(err) {
        if (err) return res.status(500).json({ error: err.message });
        res.status(201).json({ id: this.lastID, message: 'Order submitted successfully' });
    });
});

router.post('/custom-requests', authenticateToken, upload.single('image'), (req, res) => {
    const { customer_name, phone, product_name, dimensions, description, quantity } = req.body;
    
    if (!customer_name || !phone || !product_name) {
        return res.status(400).json({ error: 'Missing required fields' });
    }
    
    const image_url = req.file ? `/uploads/${req.file.filename}` : null;
    
    const sql = `INSERT INTO custom_requests (user_id, customer_name, phone, product_name, dimensions, description, image_url, quantity) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`;
    const params = [req.user.id, customer_name, phone, product_name, dimensions, description, image_url, quantity || 1];
    
    db.run(sql, params, function(err) {
        if (err) return res.status(500).json({ error: err.message });
        res.status(201).json({ id: this.lastID, message: 'Custom request submitted successfully' });
    });
});

router.get('/user/orders', authenticateToken, (req, res) => {
    db.all('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC', [req.user.id], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

router.get('/user/custom-requests', authenticateToken, (req, res) => {
    db.all('SELECT * FROM custom_requests WHERE user_id = ? ORDER BY created_at DESC', [req.user.id], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

router.post('/user/change-password', authenticateToken, async (req, res) => {
    const { current_password, new_password } = req.body;
    if (!current_password || !new_password) return res.status(400).json({ error: 'All fields are required' });

    db.get('SELECT * FROM users WHERE id = ?', [req.user.id], async (err, user) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        if (!user) return res.status(404).json({ error: 'User not found' });

        const validPassword = await bcrypt.compare(current_password, user.password_hash);
        if (!validPassword) return res.status(400).json({ error: 'Incorrect current password' });

        const salt = await bcrypt.genSalt(10);
        const hash = await bcrypt.hash(new_password, salt);

        db.run('UPDATE users SET password_hash = ? WHERE id = ?', [hash, req.user.id], function(err) {
            if (err) return res.status(500).json({ error: 'Database error' });
            res.json({ message: 'Password changed successfully' });
        });
    });
});

// --- ADMIN ROUTES ---

router.get('/admin/users', authenticateAdmin, (req, res) => {
    db.all('SELECT id, name, email, role, created_at FROM users ORDER BY created_at DESC', [], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

router.get('/admin/orders', authenticateAdmin, (req, res) => {
    db.all('SELECT * FROM orders ORDER BY created_at DESC', [], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

router.get('/admin/custom-requests', authenticateAdmin, (req, res) => {
    db.all('SELECT * FROM custom_requests ORDER BY created_at DESC', [], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

router.patch('/admin/orders/:id/status', authenticateAdmin, (req, res) => {
    const { status } = req.body;
    const { id } = req.params;
    
    db.run('UPDATE orders SET status = ? WHERE id = ?', [status, id], function(err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: 'Order status updated' });
    });
});

router.patch('/admin/custom-requests/:id/status', authenticateAdmin, (req, res) => {
    const { status } = req.body;
    const { id } = req.params;
    
    db.run('UPDATE custom_requests SET status = ? WHERE id = ?', [status, id], function(err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: 'Custom request status updated' });
    });
});

router.post('/admin/products', authenticateAdmin, upload.single('image'), (req, res) => {
    const { name, category, description } = req.body;
    if (!name || !category || !req.file) return res.status(400).json({ error: 'Name, category, and image are required' });
    
    const image_url = `/uploads/${req.file.filename}`;
    db.run('INSERT INTO products (name, category, image_url, description) VALUES (?, ?, ?, ?)', [name, category, image_url, description], function(err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: 'Product added' });
    });
});

router.delete('/admin/products/:id', authenticateAdmin, (req, res) => {
    const { id } = req.params;
    db.run('DELETE FROM products WHERE id = ?', [id], function(err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: 'Product deleted' });
    });
});

module.exports = router;
