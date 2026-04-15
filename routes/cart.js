const express = require('express');
const { prepare, saveDb } = require('../db/database');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

// All cart routes require authentication
router.use(authMiddleware);

// Get cart
router.get('/', (req, res) => {
  try {
    const items = prepare(`
      SELECT 
        ci.id, ci.quantity, ci.special_instructions,
        mi.id as menu_item_id, mi.name, mi.price, mi.image, mi.category,
        r.id as restaurant_id, r.name as restaurant_name, r.delivery_fee, r.image as restaurant_image
      FROM cart_items ci
      JOIN menu_items mi ON ci.menu_item_id = mi.id
      JOIN restaurants r ON ci.restaurant_id = r.id
      WHERE ci.user_id = ?
      ORDER BY ci.created_at DESC
    `).all(req.userId);

    const subtotal = items.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    const delivery_fee = items.length > 0 ? items[0].delivery_fee : 0;
    const tax = Math.round(subtotal * 0.05 * 100) / 100; // 5% GST
    const total = Math.round((subtotal + delivery_fee + tax) * 100) / 100;

    res.json({
      items,
      summary: {
        item_count: items.reduce((sum, item) => sum + item.quantity, 0),
        subtotal: Math.round(subtotal * 100) / 100,
        delivery_fee,
        tax,
        total
      }
    });
  } catch (err) {
    console.error('Get cart error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Add to cart
router.post('/', (req, res) => {
  try {
    const { menu_item_id, quantity = 1, special_instructions = '' } = req.body;

    // Get menu item details
    const menuItem = prepare('SELECT * FROM menu_items WHERE id = ?').get(menu_item_id);
    if (!menuItem) {
      return res.status(404).json({ error: 'Menu item not found' });
    }

    // Check if cart has items from a different restaurant
    const existingCart = prepare('SELECT restaurant_id FROM cart_items WHERE user_id = ? LIMIT 1').get(req.userId);
    if (existingCart && existingCart.restaurant_id !== menuItem.restaurant_id) {
      return res.status(409).json({
        error: 'Your cart has items from another restaurant. Clear your cart first.',
        conflict: true,
        current_restaurant_id: existingCart.restaurant_id
      });
    }

    // Check if item already in cart
    const existing = prepare(
      'SELECT id, quantity FROM cart_items WHERE user_id = ? AND menu_item_id = ?'
    ).get(req.userId, menu_item_id);

    if (existing) {
      prepare('UPDATE cart_items SET quantity = quantity + ? WHERE id = ?')
        .run(quantity, existing.id);
    } else {
      prepare(
        'INSERT INTO cart_items (user_id, menu_item_id, restaurant_id, quantity, special_instructions) VALUES (?, ?, ?, ?, ?)'
      ).run(req.userId, menu_item_id, menuItem.restaurant_id, quantity, special_instructions);
    }

    // Return updated cart count
    const countResult = prepare('SELECT SUM(quantity) as count FROM cart_items WHERE user_id = ?').get(req.userId);
    res.json({ message: 'Item added to cart', cart_count: countResult.count || 0 });
  } catch (err) {
    console.error('Add to cart error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Update cart item quantity
router.put('/:id', (req, res) => {
  try {
    const { quantity } = req.body;

    if (quantity <= 0) {
      prepare('DELETE FROM cart_items WHERE id = ? AND user_id = ?').run(parseInt(req.params.id), req.userId);
    } else {
      prepare('UPDATE cart_items SET quantity = ? WHERE id = ? AND user_id = ?')
        .run(quantity, parseInt(req.params.id), req.userId);
    }

    res.json({ message: 'Cart updated' });
  } catch (err) {
    console.error('Update cart error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Remove cart item
router.delete('/:id', (req, res) => {
  try {
    prepare('DELETE FROM cart_items WHERE id = ? AND user_id = ?').run(parseInt(req.params.id), req.userId);
    res.json({ message: 'Item removed from cart' });
  } catch (err) {
    console.error('Remove cart item error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Clear cart
router.delete('/', (req, res) => {
  try {
    prepare('DELETE FROM cart_items WHERE user_id = ?').run(req.userId);
    res.json({ message: 'Cart cleared' });
  } catch (err) {
    console.error('Clear cart error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
