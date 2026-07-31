"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/utils/supabase/client";

const DEFAULT_SETTINGS = {
  name: "Check-In Restaurant",
  brand_ar: "تشيك إن",
  whatsapp_phone: "201140333302",
  currency: "جنيه",
  unknown_delivery_text: "يحددها العامل حسب المنطقة",
  final_total_text: "يتم تأكيده من المطعم",
  payment_note: "الدفع عند الاستلام",
  address_hint: "بني علي - شارع المحكمة بجوار مدرسة التجارة بنات",
};

export default function MenuClient() {
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [products, setProducts] = useState([]);
  const [areas, setAreas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState("الكل");
  const [choices, setChoices] = useState({});
  const [cart, setCart] = useState([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [toast, setToast] = useState("");
  const [customer, setCustomer] = useState({ name: "", phone: "", areaId: "", otherArea: "", landmark: "", address: "", notes: "" });

  useEffect(() => {
    fetchData();
  }, []);

  async function fetchData() {
    setLoading(true);
    const [{ data: settingsRows }, { data: productRows, error: productError }, { data: areaRows }] = await Promise.all([
      supabase.from("settings").select("*").eq("id", "main").maybeSingle(),
      supabase
        .from("products")
        .select("*, categories(name, sort_order), product_variants(*)")
        .eq("is_active", true)
        .order("sort_order", { ascending: true }),
      supabase.from("delivery_areas").select("*").eq("is_active", true).order("sort_order", { ascending: true }),
    ]);

    if (productError) {
      showToast("تأكد إنك شغلت ملفات SQL في Supabase");
    }

    setSettings(settingsRows || DEFAULT_SETTINGS);
    setProducts((productRows || []).map(normalizeProduct));
    setAreas(areaRows || []);
    setLoading(false);
  }

  const categories = useMemo(() => {
    const unique = [...new Set(products.map((item) => item.category).filter(Boolean))];
    return ["الكل", ...unique];
  }, [products]);

  const visibleProducts = selectedCategory === "الكل" ? products : products.filter((item) => item.category === selectedCategory);
  const offers = products.filter((item) => item.category === "العروض");
  const itemTotal = cart.reduce((sum, item) => sum + item.price * item.qty, 0);
  const selectedArea = areas.find((area) => area.id === customer.areaId);
  const deliveryFee = selectedArea && selectedArea.fee !== null && selectedArea.fee !== undefined ? Number(selectedArea.fee) : null;
  const finalTotal = deliveryFee === null ? null : itemTotal + deliveryFee;

  function showToast(message) {
    setToast(message);
    window.clearTimeout(showToast.timer);
    showToast.timer = window.setTimeout(() => setToast(""), 1800);
  }

  function getChoice(product) {
    return choices[product.id] || { variantIndex: 0, spice: "" };
  }

  function updateChoice(productId, patch) {
    setChoices((old) => ({ ...old, [productId]: { ...(old[productId] || { variantIndex: 0, spice: "" }), ...patch } }));
  }

  function addToCart(product) {
    const choice = getChoice(product);
    const variant = product.variants[Number(choice.variantIndex)] || product.variants[0];
    if (product.spice_required && !choice.spice) {
      showToast("اختار عادي أو سبايسي الأول");
      return;
    }

    const key = `${product.id}-${variant.id || variant.name}-${choice.spice || "none"}`;
    setCart((old) => {
      const found = old.find((item) => item.key === key);
      if (found) return old.map((item) => (item.key === key ? { ...item, qty: item.qty + 1 } : item));
      return [...old, { key, productId: product.id, name: product.name, variantName: variant.name, price: Number(variant.price), spice: choice.spice, qty: 1 }];
    });
    showToast("اتضاف للسلة");
  }

  function changeQty(key, delta) {
    setCart((old) => old.map((item) => (item.key === key ? { ...item, qty: item.qty + delta } : item)).filter((item) => item.qty > 0));
  }

  function updateCustomer(field, value) {
    setCustomer((old) => ({ ...old, [field]: value }));
  }

  function validateOrder() {
    if (cart.length === 0) return "السلة فاضية";
    if (!customer.name.trim()) return "اكتب اسم العميل";
    if (!customer.phone.trim()) return "اكتب رقم الموبايل";
    if (!customer.areaId) return "اختار منطقة التوصيل";
    if (selectedArea?.is_other && !customer.otherArea.trim()) return "اكتب اسم المنطقة الأخرى";
    if (!selectedArea?.is_pickup && !customer.address.trim()) return "اكتب العنوان بالتفصيل";
    return null;
  }

  function buildWhatsappMessage() {
    const areaName = selectedArea?.is_other ? `أخرى - ${customer.otherArea}` : selectedArea?.name || "غير محدد";
    const orderLines = cart.map((item, index) => {
      const spice = item.spice ? ` - ${item.spice}` : "";
      return `${index + 1}) ${item.name} (${item.variantName}${spice}) × ${item.qty} = ${item.price * item.qty} ${settings.currency}`;
    });

    const deliveryText = deliveryFee === null ? settings.unknown_delivery_text : `${deliveryFee} ${settings.currency}`;
    const totalText = finalTotal === null ? settings.final_total_text : `${finalTotal} ${settings.currency}`;

    return [
      `🧾 طلب جديد من ${settings.brand_ar}`,
      "",
      "👤 بيانات العميل:",
      `الاسم: ${customer.name}`,
      `الموبايل: ${customer.phone}`,
      "",
      "📍 التوصيل:",
      `المنطقة: ${areaName}`,
      selectedArea?.is_pickup ? "طريقة الاستلام: استلام من الفرع" : `العنوان: ${customer.address}`,
      customer.landmark ? `علامة مميزة: ${customer.landmark}` : "",
      "",
      "🍗 الطلب:",
      ...orderLines,
      "",
      "💰 الحساب:",
      `إجمالي الأصناف: ${itemTotal} ${settings.currency}`,
      `التوصيل: ${deliveryText}`,
      `الإجمالي النهائي: ${totalText}`,
      `الدفع: ${settings.payment_note}`,
      customer.notes ? `\n📝 ملاحظات:\n${customer.notes}` : "",
    ].filter(Boolean).join("\n");
  }

  function sendWhatsapp() {
    const error = validateOrder();
    if (error) {
      showToast(error);
      return;
    }
    const phone = String(settings.whatsapp_phone || "").replace(/\D/g, "");
    const message = encodeURIComponent(buildWhatsappMessage());
    window.open(`https://wa.me/${phone}?text=${message}`, "_blank");
  }

  return (
    <main className="site">
      <header className="hero">
        <nav className="nav">
          <div className="brand">
            <span className="brand-mark">CI</span>
            <div>
              <strong>{settings.brand_ar}</strong>
              <small>منيو أونلاين وطلب واتساب</small>
            </div>
          </div>
          <button className="cart-button" onClick={() => setCartOpen(true)}>السلة ({cart.reduce((s, i) => s + i.qty, 0)})</button>
        </nav>

        <section className="hero-grid">
          <div>
            <p className="eyebrow">FRIED CHICKEN • BURGERS • WRAPS</p>
            <h1>اختار طلبك من {settings.brand_ar} وابعته واتساب جاهز.</h1>
            <p>{settings.address_hint}</p>
          </div>
          <img src="/assets/items/hero-tray.jpg" alt="Check-In meals" />
        </section>
      </header>

      {offers.length > 0 && <section className="offers"><strong>عروض اليوم:</strong> {offers.slice(0, 2).map((offer) => offer.name).join(" • ")}</section>}

      <section className="categories">
        {categories.map((category) => <button key={category} className={selectedCategory === category ? "active" : ""} onClick={() => setSelectedCategory(category)}>{category}</button>)}
      </section>

      {loading ? <section className="loading">جاري تحميل المنيو...</section> : (
        <section className="menu-grid">
          {visibleProducts.map((product) => <ProductCard key={product.id} product={product} choice={getChoice(product)} updateChoice={updateChoice} addToCart={addToCart} currency={settings.currency} />)}
        </section>
      )}

      {cart.length > 0 && !cartOpen && (
        <button className="floating-cart" onClick={() => setCartOpen(true)}>
          <span>🛒</span>
          <strong>{cart.reduce((s, i) => s + i.qty, 0)} صنف في السلة</strong>
          <small>{itemTotal} {settings.currency}</small>
        </button>
      )}

      {cartOpen && (
        <section className="cart-panel" aria-modal="true">
          <button className="cart-backdrop" aria-label="إغلاق" onClick={() => setCartOpen(false)} />
          <aside className="cart-drawer">
            <div className="cart-head">
              <h2>مراجعة الطلب</h2>
              <button onClick={() => setCartOpen(false)}>×</button>
            </div>

            <div className="cart-scroll">
              <section className="cart-items">
                {cart.length === 0 ? <p>السلة فاضية.</p> : cart.map((item) => (
                  <article className="cart-item" key={item.key}>
                    <div>
                      <strong>{item.name}</strong>
                      <small>{item.variantName}{item.spice ? ` - ${item.spice}` : ""}</small>
                    </div>
                    <div className="qty-row">
                      <button onClick={() => changeQty(item.key, -1)}>-</button>
                      <span>{item.qty}</span>
                      <button onClick={() => changeQty(item.key, 1)}>+</button>
                    </div>
                    <strong>{item.price * item.qty} {settings.currency}</strong>
                  </article>
                ))}
              </section>

              <section className="checkout-form">
                <h3>بيانات العميل</h3>
                <div className="form-grid">
                  <label>الاسم<input value={customer.name} onChange={(e) => updateCustomer("name", e.target.value)} /></label>
                  <label>رقم الموبايل<input value={customer.phone} onChange={(e) => updateCustomer("phone", e.target.value)} /></label>
                </div>

                <h3>عنوان التوصيل</h3>
                <div className="form-grid">
                  <label>المنطقة
                    <select value={customer.areaId} onChange={(e) => updateCustomer("areaId", e.target.value)}>
                      <option value="">اختار المنطقة</option>
                      {areas.map((area) => <option value={area.id} key={area.id}>{area.name}</option>)}
                    </select>
                  </label>
                  {selectedArea?.is_other && <label>اسم المنطقة الأخرى<input value={customer.otherArea} onChange={(e) => updateCustomer("otherArea", e.target.value)} /></label>}
                  {!selectedArea?.is_pickup && <label>أقرب علامة مميزة<input value={customer.landmark} onChange={(e) => updateCustomer("landmark", e.target.value)} /></label>}
                  {!selectedArea?.is_pickup && <label className="full">العنوان بالتفصيل<textarea value={customer.address} onChange={(e) => updateCustomer("address", e.target.value)} /></label>}
                </div>

                <section className="summary-lines">
                  <div><span>إجمالي الأصناف</span><strong>{itemTotal} {settings.currency}</strong></div>
                  <div><span>التوصيل</span><strong>{deliveryFee === null ? settings.unknown_delivery_text : `${deliveryFee} ${settings.currency}`}</strong></div>
                  <div><span>الإجمالي النهائي</span><strong>{finalTotal === null ? settings.final_total_text : `${finalTotal} ${settings.currency}`}</strong></div>
                </section>

                <label>ملاحظات<textarea value={customer.notes} onChange={(e) => updateCustomer("notes", e.target.value)} placeholder="بدون بصل، صوص زيادة..." /></label>
                <button className="whatsapp-button" onClick={sendWhatsapp}>إرسال الطلب واتساب</button>
              </section>
            </div>
          </aside>
        </section>
      )}

      <div className={toast ? "toast show" : "toast"}>{toast}</div>
    </main>
  );
}

function ProductCard({ product, choice, updateChoice, addToCart, currency }) {
  return (
    <article className="product-card">
      {product.badge && <span className="badge">{product.badge}</span>}
      <img src={product.image_url || "/assets/items/meal-generic.jpg"} alt={product.name} />
      <div className="card-content">
        <h3>{product.name}</h3>
        <p>{product.description}</p>
        <div className="product-options">
          <select value={choice.variantIndex} onChange={(e) => updateChoice(product.id, { variantIndex: e.target.value })}>
            {product.variants.map((variant, index) => <option key={variant.id || variant.name} value={index}>{variant.name} - {Number(variant.price)} {currency}</option>)}
          </select>
          {product.spice_required && (
            <select value={choice.spice} onChange={(e) => updateChoice(product.id, { spice: e.target.value })}>
              <option value="">اختار الطعم</option>
              <option value="عادي">عادي</option>
              <option value="سبايسي">سبايسي</option>
            </select>
          )}
        </div>
        <div className="card-footer">
          <strong>{Number(product.variants[Number(choice.variantIndex)]?.price || product.variants[0]?.price || 0)} {currency}</strong>
          {product.old_price && <small className="old-price">بدل {Number(product.old_price)} {currency}</small>}
          <button onClick={() => addToCart(product)}>إضافة</button>
        </div>
      </div>
    </article>
  );
}

function normalizeProduct(row) {
  return {
    ...row,
    category: row.categories?.name || "بدون قسم",
    variants: (row.product_variants || []).filter((v) => v.is_active !== false).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0)),
  };
}
