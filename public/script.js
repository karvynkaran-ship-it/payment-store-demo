const productsDiv = document.getElementById('products');
const cartDiv = document.getElementById('cart');
const cartTotal = document.getElementById('cart-total');

let products = []; // the list we get from the server
let cart = {};     // { productId: quantity }, for example { 1: 2, 3: 1 }

// Ask the server for the products and build a card for each one
async function loadProducts() {
  const res = await fetch('/products');
  products = await res.json();

  products.forEach((product) => {
    const card = document.createElement('div');
    card.className = 'product';
    card.innerHTML = `
      <h3>${product.name}</h3>
      <p>${product.description}</p>
      <p class="price">$${(product.price / 100).toFixed(2)}</p>
      <button class="add-btn">Add to cart</button>
    `;
    card
      .querySelector('.add-btn')
      .addEventListener('click', () => addToCart(product.id));
    productsDiv.appendChild(card);
  });

  renderCart();
}

// Add one of this product to the cart
function addToCart(id) {
  cart[id] = (cart[id] || 0) + 1;
  renderCart();
}

// Change the quantity by +1 or -1; remove the item if it reaches 0
function changeQty(id, change) {
  cart[id] = cart[id] + change;
  if (cart[id] <= 0) {
    delete cart[id];
  }
  renderCart();
}

// Redraw the whole cart from the cart object
function renderCart() {
  cartDiv.innerHTML = '';
  const ids = Object.keys(cart);

  if (ids.length === 0) {
    cartDiv.textContent = 'Your cart is empty.';
    cartTotal.textContent = '';
    return;
  }

  let total = 0;

  ids.forEach((id) => {
    const product = products.find((p) => p.id === Number(id));
    const qty = cart[id];
    const lineTotal = product.price * qty;
    total += lineTotal;

    const row = document.createElement('div');
    row.className = 'cart-row';
    row.innerHTML = `
      <span>${product.name}</span>
      <span>
        <button class="minus">-</button>
        ${qty}
        <button class="plus">+</button>
      </span>
      <span>$${(lineTotal / 100).toFixed(2)}</span>
    `;
    row
      .querySelector('.minus')
      .addEventListener('click', () => changeQty(product.id, -1));
    row
      .querySelector('.plus')
      .addEventListener('click', () => changeQty(product.id, 1));
    cartDiv.appendChild(row);
  });

  cartTotal.textContent = `Total: $${(total / 100).toFixed(2)}`;
}

loadProducts();

// Old Pay Now code (unchanged for now)
// Send the cart to the server and go to Stripe's checkout
document.getElementById('pay-btn').addEventListener('click', async () => {
  // Turn { 1: 2, 3: 1 } into [{ id: 1, quantity: 2 }, { id: 3, quantity: 1 }]
  const items = Object.keys(cart).map((id) => ({
    id: Number(id),
    quantity: cart[id],
  }));

  if (items.length === 0) {
    alert('Your cart is empty.');
    return;
  }

  const res = await fetch('/create-checkout-session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items }),
  });

  const data = await res.json();

  if (!res.ok) {
    alert(data.error || 'Something went wrong.');
    return;
  }

  window.location.href = data.url;
});