/**
 * AquaPure Mobile PWA Controller
 * Manages Catalog (54 items), Customer/Dealer Role Pricing, Cart, Referral,
 * OpenStreetMap (Leaflet) Pin Picker, Razorpay Test Checkout, Orders,
 * Service Booking, Dark Mode, Lightbox Zoom, and Notifications.
 */
(function () {
  const LS_CART = "aquapure_cart";
  const LS_THEME = "aquapure_theme";

  const state = {
    products: [],
    category: "All",
    search: "",
    sort: "featured",
    user: null,
    isFirebaseLive: false,
    cart: JSON.parse(localStorage.getItem(LS_CART) || "[]"),
    referralDiscount: 0,
    appliedReferral: "",
    orders: [],
    services: [],
    notifs: [],
    detailProduct: null,
    authRole: "customer",
    authAction: "login",
    checkoutCoords: { lat: 19.076, lng: 72.8777 },
    serviceCoords: { lat: 19.076, lng: 72.8777 },
  };

  let checkoutMap = null;
  let checkoutMarker = null;
  let serviceMap = null;
  let serviceMarker = null;

  const $ = (id) => document.getElementById(id);

  function showToast(msg) {
    const box = document.createElement("div");
    box.className = "toast";
    box.textContent = msg;
    $("toastContainer").appendChild(box);
    setTimeout(() => box.remove(), 3400);
  }

  function isApprovedDealer() {
    return state.user?.role === "dealer" && state.user?.dealerStatus === "approved";
  }

  function activePrice(product) {
    return isApprovedDealer() ? product.wholesale_price : product.retail_price;
  }

  function formatINR(num) {
    return "₹" + Number(num || 0).toLocaleString("en-IN");
  }

  // ==================== THEME (Dark Mode Bonus) ====================
  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    $("themeIcon").textContent = theme === "dark" ? "☀️" : "🌙";
    localStorage.setItem(LS_THEME, theme);
  }
  function toggleTheme() {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    applyTheme(next);
  }

  // ==================== NAVIGATION ====================
  window.switchTab = function (tabName) {
    document.querySelectorAll(".tab-view").forEach((el) => el.classList.remove("active"));
    document.querySelectorAll(".nav-item").forEach((el) => el.classList.remove("active"));
    $("tab-" + tabName).classList.add("active");
    document.querySelector(`.nav-item[data-tab="${tabName}"]`)?.classList.add("active");

    if (tabName === "cart") {
      setTimeout(() => {
        initCheckoutMap();
        checkoutMap?.invalidateSize();
      }, 100);
    }
    if (tabName === "service") {
      setTimeout(() => {
        initServiceMap();
        serviceMap?.invalidateSize();
      }, 100);
    }
  };

  // ==================== CATALOG ====================
  async function loadProducts() {
    const roleParam = isApprovedDealer() ? "dealer" : "customer";
    const res = await fetch(`/api/products?role=${roleParam}`);
    const data = await res.json();
    state.products = data.products || [];
    populateServiceModels();
    renderCatalog();
  }

  function populateServiceModels() {
    const select = $("srvModel");
    if (!select || select.options.length > 0) return;
    const purifiers = state.products.filter((p) => p.category === "Purifiers" || p.category === "Dispensers");
    purifiers.forEach((p) => {
      const opt = document.createElement("option");
      opt.value = p.name;
      opt.textContent = p.name;
      select.appendChild(opt);
    });
    const other = document.createElement("option");
    other.value = "Other / Multi-Brand RO Purifier";
    other.textContent = "Other / Multi-Brand RO Purifier";
    select.appendChild(other);
  }

  function renderCatalog() {
    let list = [...state.products];
    if (state.category !== "All") {
      list = list.filter((p) => p.category === state.category);
    }
    if (state.search.trim()) {
      const q = state.search.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.short_tagline.toLowerCase().includes(q)
      );
    }
    if (state.sort === "price_asc") list.sort((a, b) => activePrice(a) - activePrice(b));
    if (state.sort === "price_desc") list.sort((a, b) => activePrice(b) - activePrice(a));
    if (state.sort === "rating") list.sort((a, b) => b.rating - a.rating);

    $("catalogCount").textContent = `${list.length} product${list.length === 1 ? "" : "s"}`;
    $("priceModeLabel").textContent = isApprovedDealer() ? "Dealer Wholesale Rates" : "Customer Retail Rates";

    const grid = $("productGrid");
    if (!list.length) {
      grid.innerHTML = `<div class="empty-card" style="grid-column:1/-1"><h3>No products matched</h3><p class="small-muted">Try a different keyword or category.</p></div>`;
      return;
    }

    grid.innerHTML = list
      .map((p) => {
        const price = activePrice(p);
        const strike = isApprovedDealer() ? p.retail_price : p.mrp;
        const badgeHtml = p.badge ? `<span class="prod-badge">${p.badge}</span>` : "";
        return `
          <article class="product-card">
            <div class="product-img-box" onclick="openProductModal('${p.id}')">
              <img src="${p.image}" alt="${p.name}" loading="lazy" />
              ${badgeHtml}
            </div>
            <div class="prod-body">
              <div class="prod-cat">${p.category} · ★ ${p.rating}</div>
              <div class="prod-title" onclick="openProductModal('${p.id}')">${p.name}</div>
              <div class="prod-price-row">
                <span class="prod-price">${formatINR(price)}</span>
                <span class="prod-mrp">${formatINR(strike)}</span>
              </div>
              <div class="prod-btn-row">
                <button class="btn-add-sm" onclick="addToCart('${p.id}', ${isApprovedDealer() ? p.min_bulk_qty : 1})">
                  ${isApprovedDealer() ? `+ Bulk (${p.min_bulk_qty})` : "Add to Cart"}
                </button>
              </div>
            </div>
          </article>
        `;
      })
      .join("");
  }

  // ==================== PRODUCT DETAIL & LIGHTBOX ====================
  window.openProductModal = function (productId) {
    const p = state.products.find((item) => item.id === productId);
    if (!p) return;
    state.detailProduct = p;
    $("detailImg").src = p.image;
    $("detailCat").textContent = `${p.category} · ${p.sku}`;
    $("detailRating").textContent = `★ ${p.rating} (${p.reviews_count})`;
    $("detailName").textContent = p.name;
    $("detailTagline").textContent = p.short_tagline;

    const price = activePrice(p);
    const strike = isApprovedDealer() ? p.retail_price : p.mrp;
    const pct = Math.round((1 - price / strike) * 100);
    $("detailPrice").textContent = formatINR(price);
    $("detailMrp").textContent = formatINR(strike);
    $("detailDiscount").textContent = isApprovedDealer() ? `${pct}% DEALER MARGIN` : `${pct}% OFF`;
    $("detailDesc").textContent = p.description;
    $("detailWarranty").textContent = `🛡️ ${p.warranty} · In Stock (${p.stock} units)`;

    $("detailSpecs").innerHTML = Object.entries(p.specs || {})
      .map(([k, v]) => `<div class="spec-cell"><span>${k}</span><strong>${v}</strong></div>`)
      .join("");

    if (isApprovedDealer()) {
      $("detailBulkBar").classList.remove("hidden");
      $("detailAddBtn").textContent = `Add Bulk (${p.min_bulk_qty} units) · ${formatINR(price * p.min_bulk_qty)}`;
      $("detailAddBtn").onclick = () => addDetailToCart(p.min_bulk_qty);
    } else {
      $("detailBulkBar").classList.add("hidden");
      $("detailAddBtn").textContent = `Add to Cart · ${formatINR(price)}`;
      $("detailAddBtn").onclick = () => addDetailToCart(1);
    }

    $("productModal").classList.remove("hidden");
  };

  window.closeProductModal = () => $("productModal").classList.add("hidden");

  window.addDetailToCart = function (qty) {
    if (!state.detailProduct) return;
    addToCart(state.detailProduct.id, qty);
    closeProductModal();
  };

  window.openLightbox = function (src, caption) {
    $("lightboxImg").src = src;
    $("lightboxCaption").textContent = caption;
    $("lightboxModal").classList.remove("hidden");
  };
  window.closeLightbox = () => $("lightboxModal").classList.add("hidden");

  // ==================== CART & REFERRAL ====================
  function saveCart() {
    localStorage.setItem(LS_CART, JSON.stringify(state.cart));
  }

  window.addToCart = function (productId, qty = 1) {
    const p = state.products.find((x) => x.id === productId);
    if (!p) return;
    const existing = state.cart.find((c) => c.id === productId);
    if (existing) existing.qty += qty;
    else state.cart.push({ id: p.id, qty });
    saveCart();
    renderCart();
    showToast(`Added ${qty}× ${p.name.replace("AquaPure ", "")}`);
  };

  window.updateCartQty = function (productId, delta) {
    const idx = state.cart.findIndex((c) => c.id === productId);
    if (idx === -1) return;
    state.cart[idx].qty += delta;
    if (state.cart[idx].qty <= 0) state.cart.splice(idx, 1);
    saveCart();
    renderCart();
  };

  function getCartBreakdown() {
    let subtotal = 0;
    let totalUnits = 0;
    const lines = [];
    for (const item of state.cart) {
      const p = state.products.find((x) => x.id === item.id);
      if (!p) continue;
      const unitPrice = activePrice(p);
      const lineTotal = unitPrice * item.qty;
      subtotal += lineTotal;
      totalUnits += item.qty;
      lines.push({
        productId: p.id,
        sku: p.sku,
        name: p.name,
        category: p.category,
        image: p.image,
        qty: item.qty,
        unitPrice,
        lineTotal,
      });
    }
    const discount = subtotal > 0 ? Math.min(state.referralDiscount, Math.floor(subtotal * 0.25)) : 0;
    const total = Math.max(0, subtotal - discount);
    return { lines, subtotal, discount, total, totalUnits };
  }

  function renderCart() {
    const { lines, subtotal, discount, total, totalUnits } = getCartBreakdown();
    const badge = $("cartBadge");
    badge.textContent = totalUnits;
    badge.classList.toggle("hidden", totalUnits === 0);

    $("cartEmptyState").classList.toggle("hidden", lines.length > 0);
    $("cartFilledState").classList.toggle("hidden", lines.length === 0);

    $("cartList").innerHTML = lines
      .map(
        (l) => `
      <div class="cart-item">
        <img src="${l.image}" alt="${l.name}" />
        <div class="cart-item-info">
          <div class="cart-item-title">${l.name}</div>
          <div class="small-muted">${formatINR(l.unitPrice)} × ${l.qty} = <strong>${formatINR(l.lineTotal)}</strong></div>
          <div class="qty-ctrl">
            <button class="qty-btn" onclick="updateCartQty('${l.productId}', -1)">−</button>
            <strong>${l.qty}</strong>
            <button class="qty-btn" onclick="updateCartQty('${l.productId}', 1)">+</button>
            ${isApprovedDealer() ? `<button class="btn-secondary-sm" onclick="updateCartQty('${l.productId}', 5)">+5</button>` : ""}
          </div>
        </div>
      </div>`
      )
      .join("");

    $("billSubtotal").textContent = formatINR(subtotal);
    $("billDiscountRow").classList.toggle("hidden", discount === 0);
    $("billDiscount").textContent = `-${formatINR(discount)}`;
    $("billTotal").textContent = formatINR(total);
  }

  function applyReferralCode() {
    const code = $("referralInput").value.trim().toUpperCase();
    if (!code) return;
    if (code === "AQUA250" || code.startsWith("AQUA-") || code.length >= 6) {
      state.referralDiscount = 250;
      state.appliedReferral = code;
      $("referralFeedback").textContent = `Code ${code} applied! ₹250 instant discount unlocked.`;
      renderCart();
      showToast("Referral discount applied: ₹250 off!");
    } else {
      $("referralFeedback").textContent = "Invalid code. Try AQUA250.";
    }
  }

  // ==================== OPENSTREETMAP (LEAFLET + NOMINATIM) ====================
  async function reverseGeocode(lat, lng, targetTextareaId) {
    try {
      const resp = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`);
      const data = await resp.json();
      if (data.display_name) $(targetTextareaId).value = data.display_name;
    } catch (_) {}
  }

  function initCheckoutMap() {
    if (checkoutMap || typeof L === "undefined") return;
    checkoutMap = L.map("checkoutMap").setView([state.checkoutCoords.lat, state.checkoutCoords.lng], 12);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "© OpenStreetMap",
    }).addTo(checkoutMap);
    checkoutMarker = L.marker([state.checkoutCoords.lat, state.checkoutCoords.lng], { draggable: true }).addTo(checkoutMap);

    const updatePin = (lat, lng) => {
      state.checkoutCoords = { lat: +lat.toFixed(5), lng: +lng.toFixed(5) };
      $("checkoutCoords").textContent = `Pin: ${state.checkoutCoords.lat}, ${state.checkoutCoords.lng}`;
      reverseGeocode(lat, lng, "checkoutAddress");
    };
    checkoutMap.on("click", (e) => {
      checkoutMarker.setLatLng(e.latlng);
      updatePin(e.latlng.lat, e.latlng.lng);
    });
    checkoutMarker.on("dragend", () => {
      const pos = checkoutMarker.getLatLng();
      updatePin(pos.lat, pos.lng);
    });
  }

  function initServiceMap() {
    if (serviceMap || typeof L === "undefined") return;
    serviceMap = L.map("serviceMap").setView([state.serviceCoords.lat, state.serviceCoords.lng], 12);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "© OpenStreetMap",
    }).addTo(serviceMap);
    serviceMarker = L.marker([state.serviceCoords.lat, state.serviceCoords.lng], { draggable: true }).addTo(serviceMap);

    const updatePin = (lat, lng) => {
      state.serviceCoords = { lat: +lat.toFixed(5), lng: +lng.toFixed(5) };
      reverseGeocode(lat, lng, "srvAddress");
    };
    serviceMap.on("click", (e) => {
      serviceMarker.setLatLng(e.latlng);
      updatePin(e.latlng.lat, e.latlng.lng);
    });
  }

  async function searchLocationOnMap() {
    const q = $("checkoutMapSearch").value.trim();
    if (!q) return;
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`);
      const arr = await res.json();
      if (arr.length) {
        const lat = parseFloat(arr[0].lat);
        const lng = parseFloat(arr[0].lon);
        checkoutMap.setView([lat, lng], 15);
        checkoutMarker.setLatLng([lat, lng]);
        state.checkoutCoords = { lat: +lat.toFixed(5), lng: +lng.toFixed(5) };
        $("checkoutCoords").textContent = `Pin: ${state.checkoutCoords.lat}, ${state.checkoutCoords.lng}`;
        $("checkoutAddress").value = arr[0].display_name;
      } else {
        showToast("Location not found. Try a city or pincode.");
      }
    } catch (_) {
      showToast("Map search unavailable offline.");
    }
  }

  function detectGps() {
    if (!navigator.geolocation) return showToast("GPS not supported in this browser.");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        initCheckoutMap();
        checkoutMap.setView([latitude, longitude], 15);
        checkoutMarker.setLatLng([latitude, longitude]);
        state.checkoutCoords = { lat: +latitude.toFixed(5), lng: +longitude.toFixed(5) };
        $("checkoutCoords").textContent = `Pin: ${state.checkoutCoords.lat}, ${state.checkoutCoords.lng}`;
        reverseGeocode(latitude, longitude, "checkoutAddress");
      },
      () => showToast("Location permission denied.")
    );
  }

  // ==================== RAZORPAY CHECKOUT & ORDER CREATION ====================
  async function handleCheckout() {
    const { lines, subtotal, discount, total } = getCartBreakdown();
    if (!lines.length) return showToast("Your cart is empty.");

    const address = $("checkoutAddress").value.trim();
    const customerName = $("checkoutName").value.trim() || state.user?.name || "Customer";
    const customerPhone = $("checkoutPhone").value.trim() || state.user?.phone || "";
    const customerEmail = $("checkoutEmail").value.trim() || state.user?.email || "";

    if (!address) return showToast("Please enter or pin a delivery address.");

    const orderNumber = "AQ-" + Math.floor(100000 + Math.random() * 900000);
    $("razorpayPayBtn").disabled = true;
    $("razorpayPayBtn").textContent = "Initiating Razorpay...";

    try {
      const rzpRes = await fetch("/api/payments/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount_inr: total,
          receipt: orderNumber,
          customer_name: customerName,
          role: isApprovedDealer() ? "dealer" : "customer",
        }),
      });
      const rzpData = await rzpRes.json();

      const finalizeOrder = async (paymentId, signature, mode) => {
        await fetch("/api/payments/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            razorpay_order_id: rzpData.order_id,
            razorpay_payment_id: paymentId,
            razorpay_signature: signature || "",
          }),
        });

        const orderDoc = {
          orderNumber,
          userId: state.user?.uid || "guest_" + Date.now(),
          customerName,
          customerEmail,
          customerPhone,
          role: isApprovedDealer() ? "dealer" : "customer",
          items: lines,
          subtotal,
          discount,
          referralCode: state.appliedReferral,
          total,
          paymentId,
          razorpayOrderId: rzpData.order_id,
          paymentMode: mode,
          address,
          lat: state.checkoutCoords.lat,
          lng: state.checkoutCoords.lng,
          status: "Placed",
        };

        await window.FirebaseBridge.createOrder(orderDoc);
        if (!window.FirebaseBridge.isLive()) {
          state.orders.unshift({ id: orderNumber, ...orderDoc, createdAtLabel: new Date().toLocaleString() });
          renderOrders();
        }

        // Fire EmailJS + TextBee SMS notifications
        fetch("/api/notifications/send", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            event_type: "order_placed",
            recipient_name: customerName,
            recipient_email: customerEmail,
            recipient_phone: customerPhone,
            reference_id: orderNumber,
            summary: `Order placed (${lines.length} item types) via ${mode}`,
            amount_inr: total,
          }),
        }).catch(() => {});

        state.cart = [];
        saveCart();
        renderCart();
        showToast(`Order ${orderNumber} placed successfully!`);
        switchTab("orders");
      };

      if (rzpData.mode === "razorpay_test" && typeof Razorpay !== "undefined") {
        const options = {
          key: rzpData.key_id,
          amount: rzpData.amount,
          currency: rzpData.currency,
          name: "AquaPure Water Solutions",
          description: `Order ${orderNumber}`,
          order_id: rzpData.order_id,
          prefill: { name: customerName, email: customerEmail, contact: customerPhone },
          theme: { color: "#0284c7" },
          handler: (response) =>
            finalizeOrder(response.razorpay_payment_id, response.razorpay_signature, "Razorpay Test"),
        };
        const rzp = new Razorpay(options);
        rzp.open();
      } else {
        // Test simulation mode when rzp_test secret isn't pasted yet
        await finalizeOrder("pay_test_" + Math.random().toString(36).slice(2, 10), "", "Razorpay Test (Simulated)");
      }
    } catch (err) {
      showToast("Checkout failed: " + err.message);
    } finally {
      $("razorpayPayBtn").disabled = false;
      $("razorpayPayBtn").textContent = "Pay & Place Order (Razorpay Test)";
    }
  }

  // ==================== ORDERS & SERVICE RENDERING ====================
  function renderOrders() {
    const el = $("ordersList");
    if (!state.orders.length) {
      el.innerHTML = `<div class="empty-card"><div class="empty-emoji">📦</div><h3>No orders yet</h3><p class="small-muted">Place an order from the Shop tab to watch it sync live to Firebase & Admin Panel.</p></div>`;
      return;
    }
    el.innerHTML = state.orders
      .map((o) => {
        const cls = (o.status || "placed").toLowerCase();
        const itemSummary = (o.items || []).map((i) => `${i.qty}× ${i.name.replace("AquaPure ", "")}`).join(", ");
        return `
        <div class="order-card">
          <div class="card-title-row">
            <span>${o.orderNumber || o.id} · ${o.role === "dealer" ? "Dealer Bulk" : "Customer"}</span>
            <span class="status-badge ${cls}">${o.status || "Placed"}</span>
          </div>
          <div class="small-muted mt-8">${itemSummary}</div>
          <div class="card-title-row mt-8">
            <strong>${formatINR(o.total)}</strong>
            <span class="small-muted">${o.paymentId || ""}</span>
          </div>
          <div class="small-muted mt-8">📍 ${o.address || ""}</div>
          <div class="small-muted">${o.createdAtLabel || ""}</div>
        </div>`;
      })
      .join("");
  }

  async function handleServiceSubmit(e) {
    e.preventDefault();
    const ticketNumber = "SRV-" + Math.floor(10000 + Math.random() * 90000);
    const payload = {
      ticketNumber,
      userId: state.user?.uid || "guest_" + Date.now(),
      customerName: $("srvName").value.trim(),
      customerPhone: $("srvPhone").value.trim(),
      customerEmail: state.user?.email || "",
      serviceType: $("srvType").value,
      productModel: $("srvModel").value,
      preferredDate: $("srvDate").value,
      timeSlot: $("srvSlot").value,
      address: $("srvAddress").value.trim(),
      lat: state.serviceCoords.lat,
      lng: state.serviceCoords.lng,
      notes: $("srvNotes").value.trim(),
    };

    await window.FirebaseBridge.createServiceBooking(payload);
    if (!window.FirebaseBridge.isLive()) {
      state.services.unshift({ id: ticketNumber, status: "Open", ...payload, createdAtLabel: new Date().toLocaleString() });
      renderServices();
    }

    fetch("/api/notifications/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        event_type: "service_booked",
        recipient_name: payload.customerName,
        recipient_email: payload.customerEmail,
        recipient_phone: payload.customerPhone,
        reference_id: ticketNumber,
        summary: `${payload.serviceType} for ${payload.productModel} on ${payload.preferredDate}`,
      }),
    }).catch(() => {});

    e.target.reset();
    showToast(`Service ticket ${ticketNumber} booked!`);
  }

  function renderServices() {
    const el = $("serviceList");
    if (!state.services.length) {
      el.innerHTML = `<div class="empty-card"><p class="small-muted">No service requests booked yet.</p></div>`;
      return;
    }
    el.innerHTML = state.services
      .map((s) => {
        const cls = (s.status || "open").toLowerCase();
        return `
        <div class="service-card">
          <div class="card-title-row">
            <span>${s.ticketNumber || s.id} · ${s.serviceType}</span>
            <span class="status-badge ${cls}">${s.status || "Open"}</span>
          </div>
          <div class="small-muted mt-8">Model: ${s.productModel}</div>
          <div class="small-muted">Slot: ${s.preferredDate} (${s.timeSlot})</div>
          <div class="small-muted">📍 ${s.address}</div>
        </div>`;
      })
      .join("");
  }

  function renderNotifs() {
    const count = state.notifs.length;
    $("notifBadge").textContent = count;
    $("notifBadge").classList.toggle("hidden", count === 0);

    const el = $("notifList");
    if (!count) {
      el.innerHTML = `<div class="empty-card"><p class="small-muted">No alerts yet. Place an order or book a service to receive live updates.</p></div>`;
      return;
    }
    el.innerHTML = state.notifs
      .map(
        (n) => `
      <div class="order-card">
        <div class="card-title-row"><span>${n.title}</span><span class="small-muted">${n.createdAtLabel || ""}</span></div>
        <div class="small-muted mt-8">${n.body}</div>
      </div>`
      )
      .join("");
  }

  // ==================== AUTH & PROFILE ====================
  window.openAuthModal = function (role = "customer") {
    setAuthRole(role);
    $("authModal").classList.remove("hidden");
  };
  window.closeAuthModal = () => $("authModal").classList.add("hidden");

  window.setAuthRole = function (role) {
    state.authRole = role;
    document.querySelectorAll(".auth-tab").forEach((b) => b.classList.toggle("active", b.dataset.mode === role));
    updateAuthUi();
  };

  window.setAuthAction = function (action) {
    state.authAction = action;
    $("authLoginModeBtn").classList.toggle("active", action === "login");
    $("authSignupModeBtn").classList.toggle("active", action === "signup");
    updateAuthUi();
  };

  function updateAuthUi() {
    const isSignup = state.authAction === "signup";
    const isDealer = state.authRole === "dealer";
    $("authTitle").textContent = `${isSignup ? "Create" : "Sign In"} ${isDealer ? "Dealer" : "Customer"} Account`;
    $("authSubtitle").textContent = isDealer
      ? "Access wholesale bulk pricing once approved by Admin."
      : "Shop 54+ purifiers, track orders & book RO service.";
    $("authName").classList.toggle("hidden", !isSignup);
    $("authPhone").classList.toggle("hidden", !isSignup);
    $("authDealerCompany").classList.toggle("hidden", !(isSignup && isDealer));
    $("authDealerCity").classList.toggle("hidden", !(isSignup && isDealer));
    $("authName").required = isSignup;
    $("authSubmitBtn").textContent = isSignup ? (isDealer ? "Submit Dealer Application" : "Create Account") : "Sign In";
  }

  async function handleAuthSubmit(e) {
    e.preventDefault();
    const email = $("authEmail").value.trim();
    const password = $("authPassword").value;
    try {
      let user;
      if (state.authAction === "signup") {
        user = await window.FirebaseBridge.signUp({
          name: $("authName").value.trim(),
          email,
          password,
          phone: $("authPhone").value.trim(),
          role: state.authRole,
          companyName: $("authDealerCompany").value.trim(),
          city: $("authDealerCity").value.trim(),
        });
      } else {
        user = await window.FirebaseBridge.signIn({
          email,
          password,
          requestedRole: state.authRole,
        });
      }
      if (!window.FirebaseBridge.isLive()) {
        onUserUpdated(user);
      }
      closeAuthModal();
      showToast(state.authAction === "signup" ? "Account created!" : "Signed in successfully!");
    } catch (err) {
      showToast(err.message || "Authentication error");
    }
  }

  function onUserUpdated(user) {
    state.user = user;
    const loggedIn = Boolean(user);
    $("authActionBtn").textContent = loggedIn ? (user.role === "dealer" ? "Dealer" : "Account") : "Sign In";
    $("logoutBtn").classList.toggle("hidden", !loggedIn);

    if (!loggedIn) {
      $("roleBadge").textContent = "Customer Store";
      $("profileName").textContent = "Guest Shopper";
      $("profileEmail").textContent = "Sign in to sync orders with Firebase";
      $("profileAvatar").textContent = "A";
      $("profileRoleChip").textContent = "Customer";
      $("dealerStatusChip").classList.add("hidden");
      $("myReferralCode").textContent = "AQUA250";
      $("dealerStrip").classList.add("hidden");
    } else {
      $("profileName").textContent = user.name || user.email;
      $("profileEmail").textContent = user.email;
      $("profileAvatar").textContent = (user.name || user.email || "A")[0].toUpperCase();
      $("myReferralCode").textContent = user.referralCode || "AQUA-MEMBER";
      $("checkoutName").value = $("checkoutName").value || user.name || "";
      $("checkoutPhone").value = $("checkoutPhone").value || user.phone || "";
      $("checkoutEmail").value = $("checkoutEmail").value || user.email || "";
      $("srvName").value = $("srvName").value || user.name || "";
      $("srvPhone").value = $("srvPhone").value || user.phone || "";

      if (user.role === "dealer") {
        const status = user.dealerStatus || "pending";
        $("profileRoleChip").textContent = "Dealer";
        $("dealerStatusChip").textContent = status.toUpperCase();
        $("dealerStatusChip").className = `status-chip status-badge ${status}`;
        $("dealerStatusChip").classList.remove("hidden");

        if (status === "approved") {
          $("roleBadge").textContent = "Dealer Wholesale";
          $("dealerStrip").classList.remove("hidden");
          $("dealerStripTitle").textContent = `Welcome, ${user.companyName || user.name}`;
          $("dealerStripDesc").textContent = "Wholesale prices & bulk packs (+5/+10/+25) unlocked.";
        } else {
          $("roleBadge").textContent = `Dealer (${status})`;
          $("dealerStrip").classList.remove("hidden");
          $("dealerStripTitle").textContent = `Dealer Account: ${status.toUpperCase()}`;
          $("dealerStripDesc").textContent = "Approve this dealer in the Admin Panel to unlock wholesale prices.";
        }
      } else {
        $("roleBadge").textContent = "Customer";
        $("profileRoleChip").textContent = "Customer";
        $("dealerStatusChip").classList.add("hidden");
        $("dealerStrip").classList.add("hidden");
      }
    }
    loadProducts();
    renderCart();
  }

  // ==================== FIREBASE QUICK CONFIG & MODALS ====================
  window.closeNotifModal = () => $("notifModal").classList.add("hidden");
  window.closeFirebaseSetup = () => $("firebaseSetupModal").classList.add("hidden");
  window.saveFirebaseJson = function () {
    try {
      window.FirebaseBridge.saveConfigJson($("firebaseJsonInput").value);
      closeFirebaseSetup();
      location.reload();
    } catch (e) {
      showToast(e.message);
    }
  };
  window.clearSavedFirebase = function () {
    window.FirebaseBridge.clearConfigJson();
    closeFirebaseSetup();
    location.reload();
  };

  // ==================== BOOTSTRAP ====================
  document.addEventListener("DOMContentLoaded", () => {
    applyTheme(localStorage.getItem(LS_THEME) || "light");

    // Default service date to tomorrow
    const tomorrow = new Date(Date.now() + 86400000).toISOString().split("T")[0];
    if ($("srvDate")) $("srvDate").value = tomorrow;

    $("themeToggleBtn").onclick = toggleTheme;
    $("profileDarkBtn").onclick = toggleTheme;
    $("authActionBtn").onclick = () => (state.user ? switchTab("profile") : openAuthModal("customer"));
    $("profileAuthBtn").onclick = () => openAuthModal("customer");
    $("notifBtn").onclick = () => $("notifModal").classList.remove("hidden");
    $("openFirebaseSetupBtn").onclick = () => $("firebaseSetupModal").classList.remove("hidden");
    $("logoutBtn").onclick = async () => {
      await window.FirebaseBridge.signOut();
      if (!window.FirebaseBridge.isLive()) onUserUpdated(null);
      showToast("Signed out.");
    };

    $("detailImgWrap").onclick = () => {
      if (state.detailProduct) openLightbox(state.detailProduct.image, state.detailProduct.name);
    };

    $("searchInput").addEventListener("input", (e) => {
      state.search = e.target.value;
      renderCatalog();
    });
    $("sortSelect").addEventListener("change", (e) => {
      state.sort = e.target.value;
      renderCatalog();
    });
    $("categoryStrip").addEventListener("click", (e) => {
      const btn = e.target.closest(".cat-pill");
      if (!btn) return;
      document.querySelectorAll(".cat-pill").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.category = btn.dataset.cat;
      renderCatalog();
    });

    $("clearCartBtn").onclick = () => {
      state.cart = [];
      saveCart();
      renderCart();
    };
    $("applyReferralBtn").onclick = applyReferralCode;
    $("checkoutMapSearchBtn").onclick = searchLocationOnMap;
    $("detectGpsBtn").onclick = detectGps;
    $("razorpayPayBtn").onclick = handleCheckout;
    $("serviceForm").addEventListener("submit", handleServiceSubmit);
    $("authForm").addEventListener("submit", handleAuthSubmit);

    $("copyRefBtn").onclick = async () => {
      const code = $("myReferralCode").textContent;
      try {
        await navigator.clipboard.writeText(code);
      } catch (_) {}
      showToast(`Referral code ${code} copied! Share for ₹250 off.`);
    };

    $("enablePushBtn").onclick = async () => {
      const res = await window.FirebaseBridge.enablePushAlerts(state.user?.uid);
      $("fcmStatusText").textContent = res.message;
      showToast(res.message);
    };

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    window.FirebaseBridge.init({
      onModeChange: (live, text) => {
        state.isFirebaseLive = live;
        $("modeBannerText").textContent = text;
      },
      onUserChange: onUserUpdated,
      onOrdersChange: (orders) => {
        state.orders = orders;
        renderOrders();
      },
      onServicesChange: (services) => {
        state.services = services;
        renderServices();
      },
      onNotifsChange: (notifs) => {
        state.notifs = notifs;
        renderNotifs();
      },
      onPushMessage: (msg) => showToast("🔔 " + msg),
    });

    loadProducts();
    renderCart();
  });
})();
