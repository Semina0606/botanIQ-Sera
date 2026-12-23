# Faz 01 — Kurulum ve giriş
- [x] Mevcut `akilli-bitki-app` projesini TypeScript + `src/{app,features,components,services,stores,theme,types,utils}` yapısına geçir.
- [x] Firebase ayarlarını `.env`'e taşı, `.env.example` oluştur, `.gitignore`'u kontrol et.
- [x] E-posta/şifre ile kayıt, giriş, şifre sıfırlama, çıkış, hesap ve veri silme (Türkçe hata mesajları).
- [ ] `firebase/database.rules.json` dosyasını Console'da yayınla.
- [x] 4 sekme: **Bugün · Bitkilerim · Keşfet · Ayarlar**.
- [x] Zod tipleri: `Plant {id, speciesId, nickname, intervalDays, lastWateredAt, createdAt}`, `WaterLog {at, type:'watered'|'stillMoist'}`.

**Bitti sayılır:** tsc temiz; kayıt/giriş/çıkış çalışıyor; başka kullanıcının verisi okunamıyor.
