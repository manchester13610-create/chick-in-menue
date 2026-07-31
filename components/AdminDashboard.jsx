"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/utils/supabase/client";

const emptyProduct = {
  id: "",
  name: "",
  category: "ساندوتشات فرايد تشيكن",
  description: "",
  image_url: "",
  old_price: "",
  badge: "",
  spice_required: false,
  is_active: true,
  variants_text: "سعر|0",
};

const emptyArea = { id: "", name: "", fee: "", is_pickup: false, is_other: false, is_active: true };

export default function AdminDashboard() {
  const [session, setSession] = useState(null);
  const [login, setLogin] = useState({ email: "", password: "" });
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("settings");
  const [settings, setSettings] = useState(null);
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [areas, setAreas] = useState([]);
  const [productForm, setProductForm] = useState(emptyProduct);
  const [editingProductId, setEditingProductId] = useState("");
  const [areaForm, setAreaForm] = useState(emptyArea);
  const [editingAreaId, setEditingAreaId] = useState("");
  const [toast, setToast] = useState("");

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
      if (data.session) fetchData();
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
      if (newSession) fetchData();
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const offers = useMemo(() => products.filter((p) => p.category === "العروض"), [products]);
  const normalProducts = useMemo(() => products.filter((p) => p.category !== "العروض"), [products]);

  function showToast(message) {
    setToast(message);
    window.clearTimeout(showToast.timer);
    showToast.timer = window.setTimeout(() => setToast(""), 1800);
  }

  async function handleLogin(e) {
    e.preventDefault();
    const { error } = await supabase.auth.signInWithPassword(login);
    if (error) return showToast("بيانات الدخول غير صحيحة أو المستخدم غير متعمل في Supabase");
    showToast("تم الدخول");
  }

  async function logout() {
    await supabase.auth.signOut();
    setSession(null);
  }

  async function fetchData() {
    const [{ data: settingsRow }, { data: categoryRows }, { data: productRows, error: productError }, { data: areaRows }] = await Promise.all([
      supabase.from("settings").select("*").eq("id", "main").maybeSingle(),
      supabase.from("categories").select("*").order("sort_order"),
      supabase.from("products").select("*, categories(name), product_variants(*)").order("sort_order"),
      supabase.from("delivery_areas").select("*").order("sort_order"),
    ]);
    if (productError) showToast("راجع تشغيل ملفات SQL الأول");
    setSettings(settingsRow);
    setCategories(categoryRows || []);
    setProducts((productRows || []).map(normalizeProduct));
    setAreas(areaRows || []);
  }

  async function saveSettings(e) {
    e.preventDefault();
    const { error } = await supabase.from("settings").upsert(settings);
    if (error) return showToast(error.message);
    showToast("تم حفظ الإعدادات");
  }

  async function ensureCategory(name) {
    const cleanName = name.trim();
    let category = categories.find((cat) => cat.name === cleanName);
    if (category) return category.id;

    const slug = `cat-${Date.now()}`;
    const { data, error } = await supabase.from("categories").insert({ name: cleanName, slug, sort_order: categories.length, is_active: true }).select().single();
    if (error) throw error;
    setCategories((old) => [...old, data]);
    return data.id;
  }

  async function uploadImage(file) {
    if (!file) return;
    const ext = file.name.split(".").pop();
    const filePath = `products/${Date.now()}-${Math.random().toString(16).slice(2)}.${ext}`;
    const { error } = await supabase.storage.from("menu-images").upload(filePath, file, { upsert: false });
    if (error) return showToast(error.message);
    const { data } = supabase.storage.from("menu-images").getPublicUrl(filePath);
    setProductForm((old) => ({ ...old, image_url: data.publicUrl }));
    showToast("تم رفع الصورة");
  }

  async function saveProduct(e) {
    e.preventDefault();
    try {
      const category_id = await ensureCategory(productForm.category);
      const id = slugify(productForm.id);
      if (!id) return showToast("اكتب ID صحيح بالإنجليزي");
      const variants = parseVariants(productForm.variants_text);
      const payload = {
        id,
        category_id,
        name: productForm.name.trim(),
        description: productForm.description.trim(),
        image_url: productForm.image_url.trim(),
        old_price: productForm.old_price === "" ? null : Number(productForm.old_price),
        badge: productForm.badge.trim(),
        spice_required: Boolean(productForm.spice_required),
        is_active: Boolean(productForm.is_active),
        sort_order: products.find((p) => p.id === editingProductId)?.sort_order ?? products.length,
      };

      const { error } = await supabase.from("products").upsert(payload);
      if (error) throw error;
      if (editingProductId && editingProductId !== id) await supabase.from("products").delete().eq("id", editingProductId);
      await supabase.from("product_variants").delete().eq("product_id", id);
      const variantRows = variants.map((variant, index) => ({ product_id: id, name: variant.name, price: variant.price, sort_order: index, is_active: true }));
      const { error: variantError } = await supabase.from("product_variants").insert(variantRows);
      if (variantError) throw variantError;

      setProductForm(emptyProduct);
      setEditingProductId("");
      await fetchData();
      showToast("تم حفظ الصنف");
    } catch (error) {
      showToast(error.message);
    }
  }

  function editProduct(product) {
    setTab("products");
    setEditingProductId(product.id);
    setProductForm({
      id: product.id,
      name: product.name || "",
      category: product.category || "",
      description: product.description || "",
      image_url: product.image_url || "",
      old_price: product.old_price ?? "",
      badge: product.badge || "",
      spice_required: Boolean(product.spice_required),
      is_active: product.is_active !== false,
      variants_text: (product.variants || []).map((v) => `${v.name}|${Number(v.price)}`).join("\n"),
    });
  }

  async function toggleProduct(product) {
    const { error } = await supabase.from("products").update({ is_active: !product.is_active }).eq("id", product.id);
    if (error) return showToast(error.message);
    await fetchData();
    showToast("تم تحديث الحالة");
  }

  async function deleteProduct(product) {
    if (!confirm("حذف الصنف؟")) return;
    const { error } = await supabase.from("products").delete().eq("id", product.id);
    if (error) return showToast(error.message);
    await fetchData();
    showToast("تم الحذف");
  }

  async function saveArea(e) {
    e.preventDefault();
    const id = slugify(areaForm.id);
    const payload = {
      id,
      name: areaForm.name.trim(),
      fee: areaForm.is_other || areaForm.fee === "" ? null : Number(areaForm.fee),
      is_pickup: Boolean(areaForm.is_pickup),
      is_other: Boolean(areaForm.is_other),
      is_active: Boolean(areaForm.is_active),
      sort_order: areas.find((a) => a.id === editingAreaId)?.sort_order ?? areas.length,
    };
    const { error } = await supabase.from("delivery_areas").upsert(payload);
    if (error) return showToast(error.message);
    if (editingAreaId && editingAreaId !== id) await supabase.from("delivery_areas").delete().eq("id", editingAreaId);
    setAreaForm(emptyArea);
    setEditingAreaId("");
    await fetchData();
    showToast("تم حفظ المنطقة");
  }

  function editArea(area) {
    setEditingAreaId(area.id);
    setAreaForm({ id: area.id, name: area.name, fee: area.fee ?? "", is_pickup: area.is_pickup, is_other: area.is_other, is_active: area.is_active });
  }

  async function toggleArea(area) {
    const { error } = await supabase.from("delivery_areas").update({ is_active: !area.is_active }).eq("id", area.id);
    if (error) return showToast(error.message);
    await fetchData();
    showToast("تم تحديث المنطقة");
  }

  async function deleteArea(area) {
    if (!confirm("حذف المنطقة؟")) return;
    const { error } = await supabase.from("delivery_areas").delete().eq("id", area.id);
    if (error) return showToast(error.message);
    await fetchData();
    showToast("تم حذف المنطقة");
  }

  if (loading) return <main className="admin-page"><div className="panel-card">جاري التحميل...</div></main>;
  if (!session) {
    return (
      <main className="login-page">
        <form className="login-card" onSubmit={handleLogin}>
          <div className="brand-mark big">CI</div>
          <h1>لوحة تحكم Check-In</h1>
          <p>ادخل بإيميل وباسورد الأدمن اللي هتعمله في Supabase Authentication.</p>
          <input type="email" placeholder="Email" value={login.email} onChange={(e) => setLogin({ ...login, email: e.target.value })} required />
          <input type="password" placeholder="Password" value={login.password} onChange={(e) => setLogin({ ...login, password: e.target.value })} required />
          <button>دخول</button>
          <a href="/" target="_blank">فتح الموقع</a>
        </form>
        <div className={toast ? "toast show" : "toast"}>{toast}</div>
      </main>
    );
  }

  return (
    <main className="admin-page">
      <header className="admin-header">
        <div>
          <p className="eyebrow">PRODUCTION DASHBOARD</p>
          <h1>إدارة Check-In</h1>
          <p>{session.user.email}</p>
        </div>
        <div className="admin-actions"><a href="/" target="_blank">فتح الموقع</a><button onClick={logout}>خروج</button></div>
      </header>

      <nav className="admin-tabs">
        {[["settings", "الإعدادات"], ["products", "المنتجات"], ["offers", "العروض"], ["areas", "التوصيل"]].map(([key, label]) => <button key={key} className={tab === key ? "active" : ""} onClick={() => setTab(key)}>{label}</button>)}
      </nav>

      {tab === "settings" && settings && (
        <section className="panel-card">
          <h2>إعدادات المطعم</h2>
          <form onSubmit={saveSettings} className="admin-form grid-2">
            <label>اسم المطعم<input value={settings.name || ""} onChange={(e) => setSettings({ ...settings, name: e.target.value })} /></label>
            <label>اسم البراند عربي<input value={settings.brand_ar || ""} onChange={(e) => setSettings({ ...settings, brand_ar: e.target.value })} /></label>
            <label>رقم واتساب<input value={settings.whatsapp_phone || ""} onChange={(e) => setSettings({ ...settings, whatsapp_phone: e.target.value })} /></label>
            <label>العملة<input value={settings.currency || ""} onChange={(e) => setSettings({ ...settings, currency: e.target.value })} /></label>
            <label>نص التوصيل غير المعروف<input value={settings.unknown_delivery_text || ""} onChange={(e) => setSettings({ ...settings, unknown_delivery_text: e.target.value })} /></label>
            <label>نص الإجمالي النهائي<input value={settings.final_total_text || ""} onChange={(e) => setSettings({ ...settings, final_total_text: e.target.value })} /></label>
            <label className="full">ملاحظة الدفع<input value={settings.payment_note || ""} onChange={(e) => setSettings({ ...settings, payment_note: e.target.value })} /></label>
            <label className="full">عنوان الفرع<input value={settings.address_hint || ""} onChange={(e) => setSettings({ ...settings, address_hint: e.target.value })} /></label>
            <button className="full">حفظ الإعدادات</button>
          </form>
        </section>
      )}

      {(tab === "products" || tab === "offers") && (
        <section className="panel-card">
          <h2>{editingProductId ? "تعديل صنف" : tab === "offers" ? "إضافة عرض" : "إضافة صنف"}</h2>
          <form onSubmit={saveProduct} className="admin-form grid-2">
            <label>ID بالإنجليزي<input value={productForm.id} onChange={(e) => setProductForm({ ...productForm, id: e.target.value })} placeholder="zinger-offer" required /></label>
            <label>الاسم<input value={productForm.name} onChange={(e) => setProductForm({ ...productForm, name: e.target.value })} required /></label>
            <label>القسم<input list="category-options" value={tab === "offers" && !editingProductId ? "العروض" : productForm.category} onChange={(e) => setProductForm({ ...productForm, category: e.target.value })} required /><datalist id="category-options">{categories.map((c) => <option key={c.id} value={c.name} />)}</datalist></label>
            <label>Badge<input value={productForm.badge} onChange={(e) => setProductForm({ ...productForm, badge: e.target.value })} placeholder="عرض خاص" /></label>
            <label>السعر القديم<input type="number" value={productForm.old_price} onChange={(e) => setProductForm({ ...productForm, old_price: e.target.value })} /></label>
            <label>رابط الصورة<input value={productForm.image_url} onChange={(e) => setProductForm({ ...productForm, image_url: e.target.value })} /></label>
            <label>رفع صورة<input type="file" accept="image/*" onChange={(e) => uploadImage(e.target.files?.[0])} /></label>
            <label className="check"><input type="checkbox" checked={productForm.spice_required} onChange={(e) => setProductForm({ ...productForm, spice_required: e.target.checked })} /> يحتاج عادي/سبايسي</label>
            <label className="check"><input type="checkbox" checked={productForm.is_active} onChange={(e) => setProductForm({ ...productForm, is_active: e.target.checked })} /> ظاهر في الموقع</label>
            <label className="full">الوصف<textarea value={productForm.description} onChange={(e) => setProductForm({ ...productForm, description: e.target.value })} /></label>
            <label className="full">الاختيارات والأسعار<textarea value={productForm.variants_text} onChange={(e) => setProductForm({ ...productForm, variants_text: e.target.value })} placeholder="سنجل|80\nدبل|120" required /></label>
            <button>حفظ الصنف</button><button type="button" className="secondary" onClick={() => { setProductForm(emptyProduct); setEditingProductId(""); }}>تفريغ</button>
          </form>
        </section>
      )}

      {tab === "products" && <ProductTable products={normalProducts} editProduct={editProduct} toggleProduct={toggleProduct} deleteProduct={deleteProduct} />}
      {tab === "offers" && <ProductTable products={offers} editProduct={editProduct} toggleProduct={toggleProduct} deleteProduct={deleteProduct} />}

      {tab === "areas" && (
        <section className="panel-card">
          <h2>مناطق التوصيل</h2>
          <form onSubmit={saveArea} className="admin-form grid-2">
            <label>ID<input value={areaForm.id} onChange={(e) => setAreaForm({ ...areaForm, id: e.target.value })} placeholder="inside-city" required /></label>
            <label>الاسم<input value={areaForm.name} onChange={(e) => setAreaForm({ ...areaForm, name: e.target.value })} required /></label>
            <label>سعر التوصيل<input type="number" value={areaForm.fee} onChange={(e) => setAreaForm({ ...areaForm, fee: e.target.value })} placeholder="اتركه فاضي لو العامل يحدده" /></label>
            <label className="check"><input type="checkbox" checked={areaForm.is_other} onChange={(e) => setAreaForm({ ...areaForm, is_other: e.target.checked })} /> أخرى</label>
            <label className="check"><input type="checkbox" checked={areaForm.is_pickup} onChange={(e) => setAreaForm({ ...areaForm, is_pickup: e.target.checked })} /> استلام من الفرع</label>
            <label className="check"><input type="checkbox" checked={areaForm.is_active} onChange={(e) => setAreaForm({ ...areaForm, is_active: e.target.checked })} /> ظاهرة</label>
            <button>حفظ المنطقة</button><button type="button" className="secondary" onClick={() => { setAreaForm(emptyArea); setEditingAreaId(""); }}>تفريغ</button>
          </form>
          <div className="table-wrap"><table><thead><tr><th>المنطقة</th><th>التوصيل</th><th>الحالة</th><th>إجراءات</th></tr></thead><tbody>{areas.map((area) => <tr key={area.id}><td>{area.name}<small>{area.id}</small></td><td>{area.fee === null ? "يحدده العامل" : area.fee}</td><td>{area.is_active ? "ظاهر" : "مخفي"}</td><td><button onClick={() => editArea(area)}>تعديل</button><button onClick={() => toggleArea(area)} className="secondary">{area.is_active ? "إخفاء" : "إظهار"}</button><button onClick={() => deleteArea(area)} className="danger">حذف</button></td></tr>)}</tbody></table></div>
        </section>
      )}
      <div className={toast ? "toast show" : "toast"}>{toast}</div>
    </main>
  );
}

function ProductTable({ products, editProduct, toggleProduct, deleteProduct }) {
  return <section className="panel-card"><div className="table-wrap"><table><thead><tr><th>الصنف</th><th>القسم</th><th>السعر</th><th>الحالة</th><th>إجراءات</th></tr></thead><tbody>{products.map((product) => <tr key={product.id}><td><strong>{product.name}</strong><small>{product.id}</small></td><td>{product.category}</td><td>{Number(product.variants?.[0]?.price || 0)}</td><td>{product.is_active ? "ظاهر" : "مخفي"}</td><td><button onClick={() => editProduct(product)}>تعديل</button><button className="secondary" onClick={() => toggleProduct(product)}>{product.is_active ? "إخفاء" : "إظهار"}</button><button className="danger" onClick={() => deleteProduct(product)}>حذف</button></td></tr>)}</tbody></table></div></section>;
}

function normalizeProduct(row) {
  return { ...row, category: row.categories?.name || "بدون قسم", variants: (row.product_variants || []).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0)) };
}
function parseVariants(text) {
  return text.split("\n").map((line) => line.trim()).filter(Boolean).map((line) => {
    const [name, price] = line.split("|").map((part) => part?.trim());
    if (!name || price === undefined || Number.isNaN(Number(price))) throw new Error("صيغة الاختيارات: الاسم|السعر");
    return { name, price: Number(price) };
  });
}
function slugify(value) {
  return String(value).trim().replace(/\s+/g, "-").replace(/[^a-zA-Z0-9-_]/g, "").toLowerCase();
}
