require('dotenv').config();
const fs = require('fs');
const path = require('path');
const express = require('express');
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);

const app = express();

// Settings that change between your computer and the live site
const DOMAIN = process.env.DOMAIN || 'http://localhost:3000';
const PORT = process.env.PORT || 3000;

// Where paid orders are saved
const ORDERS_FILE = path.join(__dirname, 'orders.json');

function readOrders() {
  try {
    return JSON.parse(fs.readFileSync(ORDERS_FILE, 'utf8'));
  } catch (err) {
    return [];
  }
}

function saveOrder(order) {
  const orders = readOrders();
  const alreadySaved = orders.some((o) => o.sessionId === order.sessionId);
  if (alreadySaved) return;

  orders.push(order);
  fs.writeFileSync(ORDERS_FILE, JSON.stringify(orders, null, 2));
}

// The webhook route. It must come BEFORE express.json()
app.post(
  '/webhook',
  express.raw({ type: 'application/json' }),
  (req, res) => {
    const signature = req.headers['stripe-signature'];
    let event;

    try {
      event = stripe.webhooks.constructEvent(
        req.body,
        signature,
        process.env.STRIPE_WEBHOOK_SECRET
      );
    } catch (err) {
      console.error('Webhook signature check failed:', err.message);
      return res.status(400).send('Invalid signature');
    }

    if (event.type === 'checkout.session.completed') {
      const session = event.data.object;

      console.log(
        'PAID:',
        session.id,
        session.customer_details?.email,
        session.amount_total / 100,
        session.currency
      );

      saveOrder({
        sessionId: session.id,
        email: session.customer_details?.email,
        total: session.amount_total / 100,
        currency: session.currency,
        paidAt: new Date().toISOString(),
      });
    }

    res.json({ received: true });
  }
);

app.use(express.static('public'));
app.use(express.json());

const products = [
  { id: 1, name: 'Classic T-Shirt', price: 1500, description: 'Soft cotton tee' },
  { id: 2, name: 'Coffee Mug', price: 1000, description: 'Ceramic, 350 ml' },
  { id: 3, name: 'Canvas Tote Bag', price: 1800, description: 'Strong and washable' },
];

app.get('/products', (req, res) => {
  res.json(products);
});

app.post('/create-checkout-session', async (req, res) => {
  try {
    const items = req.body.items;

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Cart is empty' });
    }

    const line_items = [];
    for (const item of items) {
      const product = products.find((p) => p.id === item.id);
      const quantity = item.quantity;

      if (!product || !Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
        return res.status(400).json({ error: 'Invalid cart item' });
      }

      line_items.push({
        price_data: {
          currency: 'usd',
          product_data: { name: product.name },
          unit_amount: product.price,
        },
        quantity: quantity,
      });
    }

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      line_items: line_items,
      success_url: `${DOMAIN}/success.html`,
      cancel_url: `${DOMAIN}/`,
    });

    res.json({ url: session.url });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ error: 'Could not create checkout' });
  }
});

app.listen(PORT, () => {
  console.log(`Server running at ${DOMAIN} (port ${PORT})`);
});