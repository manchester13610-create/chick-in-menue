# خطوات التسليم السريعة بالعربي

1. افتح Supabase → SQL Editor.
2. شغّل `supabase/schema.sql`.
3. شغّل `supabase/seed.sql`.
4. اعمل مستخدم أدمن من Authentication → Users → Add user.
5. اقفل التسجيل العام من Authentication → Providers → Email → Disable signups.
6. شغّل المشروع:

```bash
cp .env.example .env.local
npm install
npm run dev
```

7. افتح `/admin` وسجل دخول بإيميل وباسورد الأدمن.
8. بعد التأكد، ارفعه على Vercel وحط نفس env variables.
