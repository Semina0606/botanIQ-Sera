# Faz 04 — Bildirimler (yerel, ücretsiz)
- [x] `npx expo install expo-notifications`; Android kanalları: `sulama`, `gunluk-bilgi`.
- [x] İzni, önce ne işe yaradığını anlatan bir kartla iste.
- [x] **Sulama:** her bitkinin sonraki kontrol tarihine (varsayılan 09:00) bildirim planla: "Fesleğen'ini sulama zamanı. Önce toprağa parmağını batır." Dokununca bitki açılır.
- [x] **Günlük bilgi:** `veri/gunluk-bilgiler.json` içinden her gün farklı bir bilgi (varsayılan 18:00). Sıra bitince başa döner.
- [x] Tek bir `rescheduleAll()`: eski planları iptal et, sulamaları ve sonraki 30 günün bilgilerini yeniden planla (toplam en fazla 60; iOS bekleyen bildirimi sınırlar). Açılışta, bitki değişince ve Suladım'da çağır.
- [x] Ayarlar: iki bildirimi ayrı kapatma, saat seçimi, "Test bildirimi gönder".

## Bilinmesi gerekenler
- Yerel bildirimler Expo Go'da çalışır; uzaktan push Android'de development build ister. Sürümünde sorun çıkarsa development build ile dene.
- Uygulama 30 gün hiç açılmazsa günlük bilgiler biter; açılınca yenilenir.
- Android bildirimi birkaç dakika geç gösterebilir.

**Bitti sayılır:** gerçek telefonda uygulama arka plandayken ikisi de geliyor; izin reddedilince çökmüyor.
