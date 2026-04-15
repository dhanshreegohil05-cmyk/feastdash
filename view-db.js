const initSqlJs = require('sql.js');
const fs = require('fs');

(async () => {
  const SQL = await initSqlJs();
  const buf = fs.readFileSync('./feastdash.db');
  const db = new SQL.Database(buf);

  console.log('\n  ╔══════════════════════════════════════╗');
  console.log('  ║      FeastDash Database Viewer       ║');
  console.log('  ╚══════════════════════════════════════╝\n');

  // Tables
  const tables = db.exec("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name");
  console.log('  📋 TABLES:');
  tables[0].values.forEach(t => console.log('     • ' + t[0]));

  // Users
  console.log('\n  👤 USERS:');
  const users = db.exec('SELECT id, name, email, phone, address FROM users');
  if (users.length) {
    console.log('     ID | Name            | Email                   | Phone        | Address');
    console.log('     ---|-----------------|-------------------------|--------------|--------');
    users[0].values.forEach(r => {
      console.log(`     ${String(r[0]).padEnd(2)} | ${String(r[1]).padEnd(15)} | ${String(r[2]).padEnd(23)} | ${String(r[3]).padEnd(12)} | ${r[4]}`);
    });
  }

  // Restaurants
  const rCount = db.exec('SELECT COUNT(*) FROM restaurants')[0].values[0][0];
  console.log(`\n  🍽️  RESTAURANTS (${rCount}):`);
  const rest = db.exec('SELECT id, name, cuisine_type, rating, review_count, delivery_time, delivery_fee FROM restaurants');
  if (rest.length) {
    console.log('     ID | Name                   | Cuisine       | Rating | Reviews | Time       | Fee');
    console.log('     ---|------------------------|---------------|--------|---------|------------|-----');
    rest[0].values.forEach(r => {
      console.log(`     ${String(r[0]).padEnd(2)} | ${String(r[1]).padEnd(22)} | ${String(r[2]).padEnd(13)} | ★ ${String(r[3]).padEnd(4)} | ${String(r[4]).padEnd(7)} | ${String(r[5]).padEnd(10)} | $${r[6]}`);
    });
  }

  // Menu Items
  const mCount = db.exec('SELECT COUNT(*) FROM menu_items')[0].values[0][0];
  console.log(`\n  🍕 MENU ITEMS (${mCount}):`);
  const mi = db.exec('SELECT mi.id, r.name, mi.name, mi.price, mi.category, mi.is_vegetarian, mi.is_popular FROM menu_items mi JOIN restaurants r ON mi.restaurant_id = r.id ORDER BY mi.restaurant_id, mi.category');
  if (mi.length) {
    console.log('     ID | Restaurant             | Item                      | Price  | Category   | Veg | Pop');
    console.log('     ---|------------------------|---------------------------|--------|------------|-----|----');
    mi[0].values.forEach(r => {
      console.log(`     ${String(r[0]).padEnd(2)} | ${String(r[1]).padEnd(22)} | ${String(r[2]).padEnd(25)} | $${String(Number(r[3]).toFixed(2)).padEnd(5)} | ${String(r[4]).padEnd(10)} | ${r[5] ? '✅' : '  '}  | ${r[6] ? '🔥' : '  '}`);
    });
  }

  // Cart Items
  const cCount = db.exec('SELECT COUNT(*) FROM cart_items')[0].values[0][0];
  console.log(`\n  🛒 CART ITEMS (${cCount}):`);
  if (cCount > 0) {
    const cart = db.exec('SELECT ci.id, u.name, mi.name, ci.quantity, mi.price FROM cart_items ci JOIN users u ON ci.user_id = u.id JOIN menu_items mi ON ci.menu_item_id = mi.id');
    if (cart.length) {
      cart[0].values.forEach(r => {
        console.log(`     #${r[0]} | ${r[1]} | ${r[2]} x${r[3]} | $${(r[4] * r[3]).toFixed(2)}`);
      });
    }
  } else {
    console.log('     (empty)');
  }

  // Orders
  const oCount = db.exec('SELECT COUNT(*) FROM orders')[0].values[0][0];
  console.log(`\n  📦 ORDERS (${oCount}):`);
  if (oCount > 0) {
    const orders = db.exec('SELECT o.id, u.name, r.name, o.total_amount, o.status, o.payment_method, o.created_at FROM orders o JOIN users u ON o.user_id = u.id JOIN restaurants r ON o.restaurant_id = r.id ORDER BY o.created_at DESC');
    if (orders.length) {
      console.log('     ID | User            | Restaurant             | Total   | Status    | Payment | Date');
      console.log('     ---|-----------------|------------------------|---------|-----------|---------|-----');
      orders[0].values.forEach(r => {
        console.log(`     ${String(r[0]).padEnd(2)} | ${String(r[1]).padEnd(15)} | ${String(r[2]).padEnd(22)} | $${String(Number(r[3]).toFixed(2)).padEnd(6)} | ${String(r[4]).padEnd(9)} | ${String(r[5]).padEnd(7)} | ${r[6]}`);
      });
    }
  } else {
    console.log('     (no orders yet)');
  }

  console.log('\n  ─────────────────────────────────────────');
  console.log(`  Total: ${rCount} restaurants, ${mCount} menu items, ${users.length ? users[0].values.length : 0} users, ${cCount} cart items, ${oCount} orders`);
  console.log('');
})();
