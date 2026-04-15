const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');

const DB_PATH = path.join(__dirname, '..', 'feastdash.db');
let db = null;
let dbReady = null;

function getDb() {
  return db;
}

async function initDatabase() {
  if (dbReady) return dbReady;

  dbReady = (async () => {
    const SQL = await initSqlJs();

    // Load existing DB or create new
    if (fs.existsSync(DB_PATH)) {
      const buffer = fs.readFileSync(DB_PATH);
      db = new SQL.Database(buffer);
    } else {
      db = new SQL.Database();
    }

    // Create tables
    db.run(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        phone TEXT DEFAULT '',
        address TEXT DEFAULT '',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    db.run(`
      CREATE TABLE IF NOT EXISTS restaurants (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        description TEXT,
        image TEXT,
        cuisine_type TEXT,
        rating REAL DEFAULT 4.0,
        review_count INTEGER DEFAULT 0,
        delivery_time TEXT DEFAULT '30-45 min',
        delivery_fee REAL DEFAULT 29,
        min_order REAL DEFAULT 199,
        is_open INTEGER DEFAULT 1,
        address TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    db.run(`
      CREATE TABLE IF NOT EXISTS menu_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        restaurant_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        description TEXT,
        price REAL NOT NULL,
        image TEXT,
        category TEXT,
        is_available INTEGER DEFAULT 1,
        is_vegetarian INTEGER DEFAULT 0,
        is_popular INTEGER DEFAULT 0,
        spice_level INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (restaurant_id) REFERENCES restaurants(id)
      )
    `);

    db.run(`
      CREATE TABLE IF NOT EXISTS cart_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        menu_item_id INTEGER NOT NULL,
        restaurant_id INTEGER NOT NULL,
        quantity INTEGER DEFAULT 1,
        special_instructions TEXT DEFAULT '',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id),
        FOREIGN KEY (menu_item_id) REFERENCES menu_items(id),
        FOREIGN KEY (restaurant_id) REFERENCES restaurants(id)
      )
    `);

    db.run(`
      CREATE TABLE IF NOT EXISTS orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        restaurant_id INTEGER NOT NULL,
        total_amount REAL NOT NULL,
        delivery_fee REAL DEFAULT 29,
        tax REAL DEFAULT 0,
        status TEXT DEFAULT 'confirmed',
        delivery_address TEXT,
        payment_method TEXT DEFAULT 'upi',
        estimated_delivery TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id),
        FOREIGN KEY (restaurant_id) REFERENCES restaurants(id)
      )
    `);

    db.run(`
      CREATE TABLE IF NOT EXISTS order_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id INTEGER NOT NULL,
        menu_item_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        quantity INTEGER NOT NULL,
        price REAL NOT NULL,
        special_instructions TEXT DEFAULT '',
        FOREIGN KEY (order_id) REFERENCES orders(id),
        FOREIGN KEY (menu_item_id) REFERENCES menu_items(id)
      )
    `);

    // Seed data if empty
    const result = db.exec('SELECT COUNT(*) as cnt FROM restaurants');
    const count = result.length > 0 ? result[0].values[0][0] : 0;
    if (count === 0) {
      seedData(db);
    }

    saveDb();
    console.log('  ✓ Database initialized');
  })();

  return dbReady;
}

function saveDb() {
  if (db) {
    const data = db.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(DB_PATH, buffer);
  }
}

// Helper to simulate better-sqlite3-style API
function prepare(sql) {
  return {
    get(...params) {
      const stmt = db.prepare(sql);
      if (params.length > 0) stmt.bind(params);
      if (stmt.step()) {
        const row = stmt.getAsObject();
        stmt.free();
        return row;
      }
      stmt.free();
      return undefined;
    },
    all(...params) {
      const stmt = db.prepare(sql);
      if (params.length > 0) stmt.bind(params);
      const results = [];
      while (stmt.step()) {
        results.push(stmt.getAsObject());
      }
      stmt.free();
      return results;
    },
    run(...params) {
      if (params.length > 0) {
        db.run(sql, params);
      } else {
        db.run(sql);
      }
      saveDb();
      const lastId = db.exec('SELECT last_insert_rowid() as id');
      const changes = db.exec('SELECT changes() as cnt');
      return {
        lastInsertRowid: lastId.length > 0 ? lastId[0].values[0][0] : 0,
        changes: changes.length > 0 ? changes[0].values[0][0] : 0,
      };
    }
  };
}

function seedData(db) {
  // Create demo user with Indian details
  const hash = bcrypt.hashSync('password123', 10);
  db.run('INSERT INTO users (name, email, password_hash, phone, address) VALUES (?, ?, ?, ?, ?)',
    ['Demo User', 'demo@feastdash.com', hash, '+91 98765 43210', 'Flat 4B, Sunrise Apartments, Koregaon Park, Pune 411001']);

  // Seed restaurants with Indian context
  const restaurants = [
    ['Spice Garden', 'Authentic North Indian cuisine with rich flavors and aromatic spices. From butter chicken to biryani, every dish is a celebration of Indian cooking.', '🍛', 'North Indian', 4.7, 342, '35-50 min', 39, 249],
    ['Tokyo Ramen House', 'Traditional Japanese ramen crafted with 12-hour bone broth. Sushi, donburi, and more straight from the heart of Tokyo.', '🍜', 'Japanese', 4.8, 518, '25-40 min', 49, 299],
    ['Bella Italia', 'Handmade pasta, wood-fired pizza, and classic Italian desserts. Family recipes passed down through generations.', '🍝', 'Italian', 4.6, 289, '30-45 min', 39, 249],
    ['The Burger Joint', 'Gourmet burgers with premium patties, artisan buns, and creative toppings. Fries, shakes, and all-American classics.', '🍔', 'American', 4.5, 456, '20-35 min', 29, 199],
    ['Dragon Palace', 'Classic Chinese dishes from Szechuan to Cantonese. Wok-fired perfection with fresh ingredients and bold flavors.', '🥡', 'Chinese', 4.4, 267, '25-40 min', 39, 249],
    ['Taco Fiesta', 'Street-style Mexican food with handmade tortillas, slow-cooked meats, and fresh salsas. Muy delicioso!', '🌮', 'Mexican', 4.6, 389, '20-30 min', 29, 199],
    ['Dakshin Kitchen', 'Authentic South Indian flavors: crispy dosas, fluffy idlis, spicy Chettinad curries, and filter coffee from the heartland.', '🥙', 'South Indian', 4.7, 198, '30-45 min', 29, 149],
    ['Sweet Tooth Bakery', 'Artisan cakes, pastries, donuts, and desserts. Freshly baked with love using premium ingredients.', '🧁', 'Desserts', 4.9, 612, '15-25 min', 19, 149],
    ['Green Bowl', 'Plant-based paradise with creative vegan and vegetarian dishes. Smoothie bowls, salads, and wholesome meals.', '🥗', 'Healthy', 4.5, 176, '20-35 min', 29, 199],
    ['Pizza Planet', 'Hand-tossed pizza with premium toppings, loaded garlic bread, and Italian favorites delivered hot to your door.', '🍕', 'Pizza', 4.6, 534, '25-35 min', 29, 199],
  ];

  const rStmt = db.prepare('INSERT INTO restaurants (name, description, image, cuisine_type, rating, review_count, delivery_time, delivery_fee, min_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
  for (const r of restaurants) {
    rStmt.bind(r);
    rStmt.step();
    rStmt.reset();
  }
  rStmt.free();

  // Seed menu items with INR prices
  // [restaurant_id, name, description, price, category, is_vegetarian, is_popular, spice_level, image]
  const menuItems = [
    // Spice Garden (1) - North Indian
    [1, 'Butter Chicken', 'Tender chicken in creamy tomato-butter sauce with aromatic spices', 349, 'Mains', 0, 1, 2, '🍗'],
    [1, 'Chicken Biryani', 'Fragrant basmati rice layered with spiced chicken, saffron & fried onions', 379, 'Mains', 0, 1, 2, '🍚'],
    [1, 'Paneer Tikka', 'Grilled cottage cheese marinated in yogurt and tandoori spices', 299, 'Starters', 1, 0, 1, '🧀'],
    [1, 'Samosas (4 pcs)', 'Crispy pastry filled with spiced aloo and matar, served with chutney', 129, 'Starters', 1, 1, 1, '🥟'],
    [1, 'Garlic Naan', 'Freshly baked tandoori flatbread with garlic and butter', 69, 'Breads', 1, 0, 0, '🫓'],
    [1, 'Dal Makhani', 'Slow-cooked black dal in creamy tomato-butter gravy', 269, 'Mains', 1, 0, 1, '🥘'],
    [1, 'Mango Lassi', 'Chilled yogurt smoothie with fresh Alphonso mango pulp', 119, 'Drinks', 1, 0, 0, '🥭'],
    [1, 'Gulab Jamun (3 pcs)', 'Soft khoya dumplings soaked in rose-cardamom sugar syrup', 129, 'Desserts', 1, 0, 0, '🍩'],

    // Tokyo Ramen House (2) - Japanese
    [2, 'Tonkotsu Ramen', '12-hour pork bone broth with chashu, ajitama egg, and nori', 449, 'Ramen', 0, 1, 0, '🍜'],
    [2, 'Spicy Miso Ramen', 'Rich miso broth with chili oil, ground pork, and sweet corn', 429, 'Ramen', 0, 0, 2, '🌶️'],
    [2, 'Salmon Sushi Roll (8 pcs)', 'Fresh Atlantic salmon with avocado and cucumber maki', 499, 'Sushi', 0, 1, 0, '🍣'],
    [2, 'Chicken Katsu Don', 'Crispy breaded chicken cutlet over rice with egg and dashi', 399, 'Donburi', 0, 0, 0, '🍱'],
    [2, 'Edamame', 'Steamed soybeans with sea salt flakes', 179, 'Sides', 1, 0, 0, '🫛'],
    [2, 'Gyoza (6 pcs)', 'Pan-fried pork dumplings with ponzu dipping sauce', 249, 'Sides', 0, 1, 0, '🥟'],
    [2, 'Matcha Ice Cream', 'Creamy Japanese green tea flavored ice cream', 199, 'Desserts', 1, 0, 0, '🍨'],
    [2, 'Ramune Soda', 'Classic Japanese marble soda, original flavor', 149, 'Drinks', 1, 0, 0, '🥤'],

    // Bella Italia (3) - Italian
    [3, 'Spaghetti Carbonara', 'Classic Roman pasta with pancetta, egg, parmesan, and black pepper', 399, 'Pasta', 0, 1, 0, '🍝'],
    [3, 'Margherita Pizza', 'San Marzano tomato, fresh mozzarella, basil on wood-fired crust', 349, 'Pizza', 1, 1, 0, '🍕'],
    [3, 'Lasagna Bolognese', 'Layers of pasta, rich meat ragu, bechamel, and mozzarella', 449, 'Pasta', 0, 0, 0, '🫕'],
    [3, 'Bruschetta', 'Toasted ciabatta topped with diced tomato, basil, and extra virgin olive oil', 199, 'Starters', 1, 0, 0, '🥖'],
    [3, 'Tiramisu', 'Classic Italian dessert with espresso-soaked ladyfingers and mascarpone', 249, 'Desserts', 1, 1, 0, '🍰'],
    [3, 'Caesar Salad', 'Crisp romaine, shaved parmesan, croutons, and house-made Caesar dressing', 279, 'Salads', 0, 0, 0, '🥗'],
    [3, 'Risotto ai Funghi', 'Creamy arborio rice with porcini mushrooms and truffle oil', 429, 'Mains', 1, 0, 0, '🍄'],
    [3, 'Virgin Mojito', 'Fresh lime, mint, soda, and a hint of sugar', 149, 'Drinks', 1, 0, 0, '🍹'],

    // The Burger Joint (4) - American
    [4, 'Classic Smash Burger', 'Double smashed patties, American cheese, pickles, and special sauce', 299, 'Burgers', 0, 1, 0, '🍔'],
    [4, 'BBQ Bacon Burger', 'Juicy patty, crispy bacon, cheddar, BBQ sauce, and onion rings', 349, 'Burgers', 0, 1, 0, '🥓'],
    [4, 'Truffle Fries', 'Crispy fries with truffle oil, parmesan shavings, and herbs', 199, 'Sides', 1, 1, 0, '🍟'],
    [4, 'Chicken Wings (8 pcs)', 'Crispy wings tossed in your choice of buffalo or honey garlic glaze', 329, 'Sides', 0, 0, 1, '🍗'],
    [4, 'Veggie Burger', 'Plant-based patty with avocado, sprouts, tomato, and vegan aioli', 279, 'Burgers', 1, 0, 0, '🌱'],
    [4, 'Chocolate Milkshake', 'Thick and creamy Belgian chocolate milkshake with whipped cream', 179, 'Drinks', 1, 0, 0, '🥛'],
    [4, 'Onion Rings', 'Beer-battered onion rings with smoky ranch dipping sauce', 169, 'Sides', 1, 0, 0, '🧅'],
    [4, 'Apple Pie', 'Warm homestyle apple pie served with vanilla ice cream', 199, 'Desserts', 1, 0, 0, '🥧'],

    // Dragon Palace (5) - Chinese
    [5, 'Kung Pao Chicken', 'Wok-fired chicken with peanuts, dry red chillies, and Szechuan pepper', 329, 'Mains', 0, 1, 3, '🌶️'],
    [5, 'Sweet & Sour Pork', 'Crispy pork bites in tangy sweet and sour sauce with pineapple', 319, 'Mains', 0, 0, 0, '🍖'],
    [5, 'Dim Sum Platter', 'Assorted steamed dumplings: har gow, siu mai, and char siu bao', 399, 'Starters', 0, 1, 0, '🥟'],
    [5, 'Veg Fried Rice', 'Wok-tossed rice with mixed vegetables, egg, and soy sauce', 219, 'Rice', 1, 0, 0, '🍚'],
    [5, 'Spring Rolls (4 pcs)', 'Crispy vegetable spring rolls with sweet chilli dip', 179, 'Starters', 1, 0, 0, '🥢'],
    [5, 'Mapo Tofu', 'Silken tofu in fiery Szechuan chilli bean sauce with minced pork', 289, 'Mains', 0, 0, 3, '🥵'],
    [5, 'Hakka Noodles', 'Stir-fried noodles with vegetables, Indo-Chinese style', 239, 'Noodles', 1, 0, 0, '🍜'],
    [5, 'Jasmine Tea', 'Fragrant Chinese jasmine pearl tea', 99, 'Drinks', 1, 0, 0, '🍵'],

    // Taco Fiesta (6) - Mexican
    [6, 'Carne Asada Tacos (3)', 'Grilled steak, onion, cilantro, and salsa verde on corn tortillas', 349, 'Tacos', 0, 1, 1, '🌮'],
    [6, 'Burrito Supreme', 'Massive flour tortilla stuffed with rice, beans, meat, cheese, and salsa', 329, 'Burritos', 0, 1, 0, '🌯'],
    [6, 'Guacamole & Nachos', 'Fresh avocado guacamole with crispy seasoned tortilla chips', 229, 'Starters', 1, 0, 0, '🥑'],
    [6, 'Quesadilla', 'Grilled flour tortilla stuffed with melted cheese, peppers, and onions', 249, 'Mains', 1, 0, 0, '🧀'],
    [6, 'Nachos Grande', 'Loaded nachos with jalapenos, refried beans, cheese, sour cream & salsa', 279, 'Starters', 0, 0, 2, '🫔'],
    [6, 'Churros (5 pcs)', 'Cinnamon sugar churros with warm chocolate dipping sauce', 199, 'Desserts', 1, 0, 0, '🍫'],
    [6, 'Horchata', 'Sweet Mexican rice milk with cinnamon and vanilla', 129, 'Drinks', 1, 0, 0, '🥛'],
    [6, 'Elote (Street Corn)', 'Grilled corn with chipotle mayo, cotija cheese, chili, and lime', 149, 'Sides', 1, 0, 0, '🌽'],

    // Dakshin Kitchen (7) - South Indian
    [7, 'Masala Dosa', 'Crispy rice-lentil crepe filled with spiced potato, served with sambar and chutneys', 149, 'Dosas', 1, 1, 1, '🥙'],
    [7, 'Idli Sambar (4 pcs)', 'Steamed rice cakes with piping hot sambar and coconut chutney', 99, 'Breakfast', 1, 1, 0, '🍚'],
    [7, 'Chettinad Chicken', 'Fiery chicken curry with freshly ground spices from Chettinad region', 329, 'Mains', 0, 1, 3, '🍗'],
    [7, 'Medu Vada (3 pcs)', 'Crispy urad dal fritters served with sambar and chutney', 109, 'Starters', 1, 0, 0, '🧆'],
    [7, 'Kerala Fish Curry', 'Tangy fish curry cooked in clay pot with coconut and kokum', 349, 'Mains', 0, 1, 2, '🐟'],
    [7, 'Hyderabadi Biryani', 'Fragrant dum biryani with tender meat, saffron, and fried onions', 369, 'Biryanis', 0, 1, 2, '🍛'],
    [7, 'Filter Coffee', 'Authentic South Indian decoction coffee with frothy milk', 59, 'Drinks', 1, 1, 0, '☕'],
    [7, 'Payasam', 'Creamy vermicelli kheer with cardamom, cashews, and raisins', 119, 'Desserts', 1, 0, 0, '🍮'],

    // Sweet Tooth Bakery (8)
    [8, 'Red Velvet Cake Slice', 'Rich red velvet cake with cream cheese frosting', 199, 'Cakes', 1, 1, 0, '🍰'],
    [8, 'Chocolate Lava Cake', 'Warm molten chocolate cake served with vanilla ice cream', 249, 'Cakes', 1, 1, 0, '🍫'],
    [8, 'Glazed Donuts (6)', 'Classic ring donuts with sweet vanilla glaze', 199, 'Donuts', 1, 0, 0, '🍩'],
    [8, 'Butter Croissant (3)', 'Flaky French butter croissants, baked fresh daily', 229, 'Pastries', 1, 0, 0, '🥐'],
    [8, 'Cheesecake', 'New York-style baked cheesecake with mixed berry compote', 229, 'Cakes', 1, 1, 0, '🧁'],
    [8, 'Macaron Box (12)', 'Assorted French macarons in seasonal flavors', 499, 'Pastries', 1, 0, 0, '🌈'],
    [8, 'Iced Latte', 'Double espresso with cold milk over ice', 179, 'Drinks', 1, 0, 0, '☕'],
    [8, 'Cinnamon Roll', 'Warm cinnamon swirl with cream cheese icing', 149, 'Pastries', 1, 0, 0, '🌀'],

    // Green Bowl (9) - Healthy
    [9, 'Acai Power Bowl', 'Acai blend topped with granola, banana, berries, and honey', 349, 'Bowls', 1, 1, 0, '🫐'],
    [9, 'Buddha Bowl', 'Quinoa, roasted sweet potato, chickpeas, avocado, and tahini dressing', 329, 'Bowls', 1, 1, 0, '🥗'],
    [9, 'Green Goddess Smoothie', 'Spinach, banana, mango, and coconut milk power blend', 199, 'Smoothies', 1, 0, 0, '🥤'],
    [9, 'Avocado Toast', 'Sourdough with smashed avocado, cherry tomatoes, and microgreens', 249, 'Toasts', 1, 0, 0, '🥑'],
    [9, 'Grilled Paneer Salad', 'Marinated paneer with mixed greens, sprouts, and sesame dressing', 279, 'Salads', 1, 0, 0, '🥬'],
    [9, 'Protein Energy Balls (6)', 'Oats, peanut butter, dates, and dark chocolate energy bites', 179, 'Snacks', 1, 0, 0, '🍫'],
    [9, 'Fresh Pressed Juice', 'Cold-pressed juice: apple, beetroot, ginger, and lemon', 169, 'Drinks', 1, 0, 0, '🧃'],
    [9, 'Vegan Wrap', 'Rajma, corn, avocado, and chipotle aioli in whole wheat roti', 249, 'Wraps', 1, 0, 0, '🌯'],

    // Pizza Planet (10) - Pizza
    [10, 'Pepperoni Pizza', 'Classic pepperoni with mozzarella on hand-tossed crust', 399, 'Pizza', 0, 1, 0, '🍕'],
    [10, 'BBQ Chicken Pizza', 'Smoky BBQ sauce, grilled chicken, red onion, and fresh cilantro', 449, 'Pizza', 0, 1, 0, '🍖'],
    [10, 'Veggie Supreme Pizza', 'Bell peppers, mushrooms, olives, onions, jalapenos, and fresh tomato', 379, 'Pizza', 1, 0, 0, '🌿'],
    [10, 'Garlic Bread (8 pcs)', 'Cheesy garlic bread with herbs and butter, golden baked', 179, 'Sides', 1, 1, 0, '🥖'],
    [10, 'Calzone', 'Folded pizza dough stuffed with ricotta, mozzarella, and chicken', 349, 'Calzones', 0, 0, 0, '🫓'],
    [10, 'Paneer Tikka Pizza', 'Tandoori paneer, capsicum, onion, and mint chutney drizzle', 429, 'Pizza', 1, 0, 2, '🔥'],
    [10, 'Cannoli (2 pcs)', 'Crispy shells filled with sweet ricotta cream and choco chips', 199, 'Desserts', 1, 0, 0, '🍬'],
    [10, 'Cold Coffee', 'Chilled blended coffee with ice cream and chocolate drizzle', 149, 'Drinks', 1, 0, 0, '🥤'],
  ];

  const mStmt = db.prepare('INSERT INTO menu_items (restaurant_id, name, description, price, category, is_vegetarian, is_popular, spice_level, image) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
  for (const m of menuItems) {
    mStmt.bind(m);
    mStmt.step();
    mStmt.reset();
  }
  mStmt.free();

  console.log('  ✓ Seed data loaded (10 restaurants, 80 menu items) [INR ₹]');
}

module.exports = { getDb, initDatabase, prepare, saveDb };
