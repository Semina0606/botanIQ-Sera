# Faz 03 — Bitkilerim ve bakım rehberi
- [x] `veri/bitkiler.json` dosyasını uygulamaya al.
- [x] Bitki ekleme: rehberden seç → takma ad → "En son ne zaman suladın?" (Bugün / Birkaç gün önce / Bilmiyorum → hemen toprak kontrolü).
- [x] Bitki detayı: nasıl kontrol edilir, ne sıklıkla, ışık, susuzluk ve fazla su belirtileri, evcil hayvan uyarısı.
- [x] **Bugün** ekranı: kontrol zamanı gelen bitkiler + günün bilgisi.
- [x] Sonraki kontrol = `lastWateredAt + intervalDays`. Kasım–Mart arasında aralığı 1,5 ile çarp (yaklaşık değerdir, kullanıcı değiştirebilir).
- [x] **Suladım:** `lastWateredAt` güncellenir, log yazılır. **Toprak hâlâ nemli:** 2 gün ertele; üst üste 2 kez olursa aralığı 1 gün uzatmayı öner.
- [x] Rehberde olmayan bitki için elle aralık girme.

**Bitti sayılır:** ekle → hatırlatma tarihi → Suladım akışı ve geçmiş çalışıyor.
