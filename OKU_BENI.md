# BotanIQ — Bitki Bakım Arkadaşın (v4)
Hangi bitkiyi ne zaman sulayacağını bilmeyenler için. **Uygulama sulama yapmaz; hatırlatır ve öğretir.** Pompa, valf ve röle yoktur.

## Özellikler
- Bitki rehberinden bitki ekle, sulama sıklığını ve kontrol yöntemini öğren.
- "Bitkini sulama zamanı" bildirimi → **Suladım** / **Toprak hâlâ nemli**.
- Her gün bir "Biliyor muydun?" bildirimi.
- İsteğe bağlı: Arduino nem sensörü ve yaprak fotoğrafı analizi.

## Antigravity'de kurulum
1. Bu klasörü proje içine `docs/roadmap/` olarak kopyala.
2. `AGENTS.md` içeriğini proje kökündeki `AGENTS.md` dosyasına yaz (**eski sera/valf kurallarını sil**).
3. Fazları sırayla, her biri yeni sohbette yap: `@AGENTS.md @docs/roadmap/fazlar/faz-01.md Sadece bu fazı uygula, sonunda npx tsc --noEmit çalıştır, 5 satır özet ver.`

## Faz listesi
- [ ] 01 Kurulum ve giriş
- [ ] 02 Tasarım sistemi
- [ ] 03 Bitkilerim ve bakım rehberi
- [ ] 04 Bildirimler
- [ ] 05 Sensör (isteğe bağlı)
- [ ] 06 Yaprak analizi, test ve yayın

Okul sunumu için 01–04 yeterli; sensörün varsa 05'i ekle.
