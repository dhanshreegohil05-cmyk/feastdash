const express = require('express');
const { prepare } = require('../db/database');

const router = express.Router();

// Get all restaurants (with search and filters)
router.get('/', (req, res) => {
  try {
    const { search, cuisine, sort, min_rating } = req.query;

    let query = 'SELECT * FROM restaurants WHERE is_open = 1';
    const params = [];

    if (search) {
      query += ' AND (name LIKE ? OR cuisine_type LIKE ? OR description LIKE ?)';
      const s = `%${search}%`;
      params.push(s, s, s);
    }

    if (cuisine && cuisine !== 'All') {
      query += ' AND cuisine_type = ?';
      params.push(cuisine);
    }

    if (min_rating) {
      query += ' AND rating >= ?';
      params.push(parseFloat(min_rating));
    }

    if (sort === 'rating') {
      query += ' ORDER BY rating DESC';
    } else if (sort === 'delivery_time') {
      query += ' ORDER BY delivery_time ASC';
    } else if (sort === 'delivery_fee') {
      query += ' ORDER BY delivery_fee ASC';
    } else if (sort === 'name') {
      query += ' ORDER BY name ASC';
    } else {
      query += ' ORDER BY rating DESC, review_count DESC';
    }

    const restaurants = prepare(query).all(...params);
    res.json({ restaurants });
  } catch (err) {
    console.error('Get restaurants error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get cuisine types
router.get('/cuisines', (req, res) => {
  try {
    const cuisines = prepare('SELECT DISTINCT cuisine_type FROM restaurants ORDER BY cuisine_type').all();
    res.json({ cuisines: cuisines.map(c => c.cuisine_type) });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Get single restaurant
router.get('/:id', (req, res) => {
  try {
    const restaurant = prepare('SELECT * FROM restaurants WHERE id = ?').get(parseInt(req.params.id));

    if (!restaurant) {
      return res.status(404).json({ error: 'Restaurant not found' });
    }

    res.json({ restaurant });
  } catch (err) {
    console.error('Get restaurant error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get restaurant menu
router.get('/:id/menu', (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const restaurant = prepare('SELECT * FROM restaurants WHERE id = ?').get(id);

    if (!restaurant) {
      return res.status(404).json({ error: 'Restaurant not found' });
    }

    const items = prepare(
      'SELECT * FROM menu_items WHERE restaurant_id = ? AND is_available = 1 ORDER BY category, name'
    ).all(id);

    // Group by category
    const menu = {};
    items.forEach(item => {
      if (!menu[item.category]) {
        menu[item.category] = [];
      }
      menu[item.category].push(item);
    });

    res.json({ restaurant, menu, items });
  } catch (err) {
    console.error('Get menu error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
