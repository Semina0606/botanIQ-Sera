# Faz 06 — Yaprak analizi (isteğe bağlı), test, yayın
- [ ] Analiz istenirse: fotoğraf küçültülür → `aiRequests/{uid}/{id}` → Python gateway (anahtar yalnızca `gateway/.env`) → `aiResults/{uid}/{id}`; ham istek silinir, günlük limit uygulanır. Gateway yazılmadan önce `AI_MODE=mock` ve "Demo" etiketi.
- [ ] Sonuçta "kesin teşhis değildir" notu.
- [ ] Test: iki hesapla yetki testi, uçak modu, bildirimler, telefon yeniden başlatma, büyük yazı boyutu.
- [ ] `npx expo-doctor`, EAS `preview` APK, ikon ve gizlilik metni.
- [ ] Sunum: bitki ekle → test bildirimi → Suladım → günün bilgisi → (varsa) sensörü ıslak peçeteye dokundur.
