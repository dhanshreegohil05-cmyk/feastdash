const express = require('express');
const { prepare, saveDb } = require('../db/database');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

router.use(authMiddleware);

// Place order
router.post('/', (req, res) => {
  try {
    const { delivery_address, payment_method = 'card' } = req.body;

    // Get cart items
    const cartItems = prepare(`
      SELECT ci.*, mi.name, mi.price, mi.image
      FROM cart_items ci
      JOIN menu_items mi ON ci.menu_item_id = mi.id
      WHERE ci.user_id = ?
    `).all(req.userId);

    if (cartItems.length === 0) {
      return res.status(400).json({ error: 'Cart is empty' });
    }

    const restaurant_id = cartItems[0].restaurant_id;
    const restaurant = prepare('SELECT * FROM restaurants WHERE id = ?').get(restaurant_id);

    // Calculate totals
    const subtotal = cartItems.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    const delivery_fee = restaurant.delivery_fee;
    const tax = Math.round(subtotal * 0.05 * 100) / 100; // 5% GST
    const total_amount = Math.round((subtotal + delivery_fee + tax) * 100) / 100;

    // Use user's address if not provided
    let address = delivery_address;
    if (!address) {
      const user = prepare('SELECT address FROM users WHERE id = ?').get(req.userId);
      address = user.address || 'Not provided';
    }

    // Calculate estimated delivery
    const now = new Date();
    const minTime = parseInt(restaurant.delivery_time) || 30;
    const estDelivery = new Date(now.getTime() + minTime * 60000);
    const estimated_delivery = estDelivery.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

    // Create order
    const orderResult = prepare(`
      INSERT INTO orders (user_id, restaurant_id, total_amount, delivery_fee, tax, status, delivery_address, payment_method, estimated_delivery)
      VALUES (?, ?, ?, ?, ?, 'confirmed', ?, ?, ?)
    `).run(req.userId, restaurant_id, total_amount, delivery_fee, tax, address, payment_method, estimated_delivery);

    const orderId = orderResult.lastInsertRowid;

    // Copy cart items to order items
    for (const item of cartItems) {
      prepare(`
        INSERT INTO order_items (order_id, menu_item_id, name, quantity, price, special_instructions)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(orderId, item.menu_item_id, item.name, item.quantity, item.price, item.special_instructions || '');
    }

    // Clear cart
    prepare('DELETE FROM cart_items WHERE user_id = ?').run(req.userId);

    saveDb();

    res.status(201).json({
      message: 'Order placed successfully!',
      order: {
        id: orderId,
        total_amount,
        delivery_fee,
        tax,
        estimated_delivery,
        status: 'confirmed',
        restaurant_name: restaurant.name,
        restaurant_image: restaurant.image
      }
    });
  } catch (err) {
    console.error('Create order error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get user's orders
router.get('/', (req, res) => {
  try {
    const orders = prepare(`
      SELECT o.*, r.name as restaurant_name, r.image as restaurant_image
      FROM orders o
      JOIN restaurants r ON o.restaurant_id = r.id
      WHERE o.user_id = ?
      ORDER BY o.created_at DESC
    `).all(req.userId);

    res.json({ orders });
  } catch (err) {
    console.error('Get orders error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get single order
router.get('/:id', (req, res) => {
  try {
    const order = prepare(`
      SELECT o.*, r.name as restaurant_name, r.image as restaurant_image, r.delivery_time
      FROM orders o
      JOIN restaurants r ON o.restaurant_id = r.id
      WHERE o.id = ? AND o.user_id = ?
    `).get(parseInt(req.params.id), req.userId);

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    const items = prepare('SELECT * FROM order_items WHERE order_id = ?').all(parseInt(req.params.id));

    res.json({ order, items });
  } catch (err) {
    console.error('Get order error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
