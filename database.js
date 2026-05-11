const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const bcrypt = require('bcryptjs');

const dbPath = path.resolve(__dirname, 'database.sqlite');
const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
        console.error('Error connecting to SQLite database:', err.message);
    } else {
        console.log('Connected to the SQLite database.');
        initializeDatabase();
    }
});

function initializeDatabase() {
    db.serialize(() => {
        // Users Table
        db.run(`
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                role TEXT DEFAULT 'user',
                reset_token TEXT,
                reset_token_expiry DATETIME,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `);

        // Products Table
        db.run(`
            CREATE TABLE IF NOT EXISTS products (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                category TEXT NOT NULL,
                image_url TEXT NOT NULL,
                description TEXT
            )
        `);

        // Orders Table
        db.run(`
            CREATE TABLE IF NOT EXISTS orders (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER,
                customer_name TEXT NOT NULL,
                phone TEXT NOT NULL,
                address TEXT NOT NULL,
                product_name TEXT NOT NULL,
                quantity INTEGER DEFAULT 1,
                notes TEXT,
                status TEXT DEFAULT 'Pending',
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users (id)
            )
        `);

        // Custom Requests Table
        db.run(`
            CREATE TABLE IF NOT EXISTS custom_requests (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER,
                customer_name TEXT NOT NULL,
                phone TEXT NOT NULL,
                product_name TEXT NOT NULL,
                dimensions TEXT,
                description TEXT,
                image_url TEXT,
                quantity INTEGER DEFAULT 1,
                status TEXT DEFAULT 'Pending',
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users (id)
            )
        `);

        // Seed admin user
        db.get('SELECT count(*) as count FROM users', async (err, row) => {
            if (row && row.count === 0) {
                const salt = await bcrypt.genSalt(10);
                const hash = await bcrypt.hash('admin123', salt);
                db.run('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)', 
                    ['Admin', 'admin@rajshreetraders.com', hash, 'admin']
                );
            }
        });

        // Insert some dummy products if empty
        db.get('SELECT count(*) as count FROM products', (err, row) => {
            if (row && row.count === 0) {
                const insert = db.prepare('INSERT INTO products (name, category, image_url, description) VALUES (?, ?, ?, ?)');
                insert.run('Premium Teakwood Chair', 'Furniture', 'https://images.unsplash.com/photo-1506898667547-42e22a46e125?q=80&w=600&auto=format&fit=crop', 'High quality teakwood chair with comfortable seating.');
                insert.run('Brass Antique Lamp', 'Decor', 'https://images.unsplash.com/photo-1513506003901-1e6a229e2d15?q=80&w=600&auto=format&fit=crop', 'Vintage style brass lamp for elegant lighting.');
                insert.run('Handwoven Silk Saree', 'Clothing', 'https://images.unsplash.com/photo-1610189012644-88737db6a5f9?q=80&w=600&auto=format&fit=crop', 'Authentic handwoven silk saree in vibrant colors.');
                insert.run('Copper Water Dispenser', 'Kitchenware', 'https://images.unsplash.com/photo-1632049890919-61266b3b5550?q=80&w=600&auto=format&fit=crop', 'Health-beneficial pure copper water dispenser.');
                insert.run('Wooden Dining Table', 'Furniture', 'https://images.unsplash.com/photo-1577140917170-285929fb55b7?q=80&w=600&auto=format&fit=crop', 'Spacious 6-seater wooden dining table.');
                insert.run('Marble Showpiece', 'Decor', 'https://images.unsplash.com/photo-1606722590583-6951b5ea92ad?q=80&w=600&auto=format&fit=crop', 'Intricately carved marble decorative showpiece.');
                insert.finalize();
            }
        });
    });
}

module.exports = db;
