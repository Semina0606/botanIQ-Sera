# Faz 05 — Nem sensörü (isteğe bağlı, yalnızca ölçüm)
Donanım: Arduino Uno, kapasitif nem sensörü (A0), DHT11 (D2). Pompa/valf/röle yok.
- [x] `hardware/botaniq_uno.ino`: 10 okuma ortalaması, kuru/ıslak kalibrasyonu, 5 sn'de bir `{"moisture":44,"temp":22.5,"humidity":55}` (okunamayan değer `null`).
- [x] `gateway/gateway.py` (Python venv, `--mock` modu): seri portu oku, doğrula, `sensors/{UID}/{PLANT_ID}` altına `{moisture,temp,humidity,updatedAt}` yaz (değişince veya 60 sn'de bir).
- [x] `serviceAccountKey.json` ve `.env` asla Git'e girmez.
- [x] Uygulamada sensörlü bitkide nem %'si; eşik altında "Susamış olabilir" kartı. 10 dk'dan eski veride "Sensör verisi güncel değil" ve takvime dön.
- [x] (Uygulama kapalıyken sensör uyarısı) Development build + Expo push token; gateway Expo Push servisine gönderir, aynı bitki için en sık 12 saatte bir.

**Bitti sayılır:** `--mock` ile uygulamadaki nem değişiyor; kopuk sensör yanlış uyarı üretmiyor.
