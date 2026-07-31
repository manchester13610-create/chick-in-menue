# Check-In Production — Supabase Version

دي نسخة Production حقيقية متوصلة بـ Supabase Database.

## الملفات المهمة

- `app/page.jsx` صفحة العميل.
- `app/admin/page.jsx` لوحة التحكم.
- `components/MenuClient.jsx` منيو العميل + السلة + واتساب.
- `components/AdminDashboard.jsx` إدارة المنتجات والعروض والتوصيل.
- `supabase/schema.sql` إنشاء الجداول والسيكيورتي والـ Storage bucket.
- `supabase/seed.sql` إدخال المنيو الأولي.
- `.env.example` مفاتيح Supabase العامة.

## 1) تشغيل الداتابيز على Supabase

افتح Supabase Dashboard للمشروع.

ادخل:

SQL Editor → New query

انسخ محتوى:

```text
supabase/schema.sql
```

وشغله.

بعدها افتح Query جديد وانسخ محتوى:

```text
supabase/seed.sql
```

وشغله.

## 2) عمل حساب أدمن للداشبورد

في Supabase:

```text
Authentication → Users → Add user
```

اعمل user للمطعم بإيميل وباسورد.

بعد كده الأفضل تقفل التسجيل العام:

```text
Authentication → Providers → Email → Disable signups
```

الفكرة إن أي user متعمل في Auth يعتبر Admin، فخلي المستخدمين اللي هناك للمطعم بس.

## 3) تشغيل المشروع محليًا

انسخ `.env.example` واعمله باسم `.env.local`:

```bash
cp .env.example .env.local
npm install
npm run dev
```

افتح:

```text
http://localhost:3000
```

الداشبورد:

```text
http://localhost:3000/admin
```

## 4) رفعه وتسليمه للعميل

ارفع المشروع على GitHub وبعدها Vercel.

في Vercel ضيف Environment Variables:

```text
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
```

بعد النشر تسلم العميل:

```text
لينك الموقع: https://your-domain.com
لينك الداشبورد: https://your-domain.com/admin
إيميل الأدمن: الإيميل اللي عملته في Supabase Auth
باسورد مؤقت: الباسورد اللي عملته للعميل
```

## ملاحظات

- الطلبات مازالت تروح واتساب، مفيش جدول orders حاليًا.
- الصور القديمة موجودة داخل `public/assets`.
- الصور الجديدة من الداشبورد تترفع في Supabase Storage bucket باسم `menu-images`.
- مفتاح `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` مفتاح public عادي للفرونت، لكن لا تستخدم أو تنشر service_role key.
