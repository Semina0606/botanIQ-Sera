# BotanIQ Gateway (Sensör Köprüsü)

Arduino Uno'dan gelen toprak nemi ve DHT11 verilerini okuyup Firebase Realtime Database'e (`sensors/{UID}/{PLANT_ID}`) yazar; nem eşik değerin altına düştüğünde (ve sensör kopuk değilse) Expo Push Notification gönderir.

## Kurulum (Python venv)

```powershell
cd gateway
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

## Yapılandırma

1. `gateway/.env.example` dosyasını `gateway/.env` olarak kopyalayıp doldurun.
2. Firebase Console > Proje Ayarları > Hizmet Hesapları altından indirdiğiniz anahtarı `gateway/serviceAccountKey.json` olarak kaydedin.
3. `.env` ve `serviceAccountKey.json` dosyaları `.gitignore` ile korunur; asla Git'e göndermeyin.

## Çalıştırma

- **Sahte sensör (Firebase'e yazar):**
  ```powershell
  python gateway.py --mock
  ```
- **Sahte sensör (Firebase olmadan yerel test):**
  ```powershell
  python gateway.py --mock --dry-run
  ```
- **Gerçek Arduino ile:**
  ```powershell
  python gateway.py --port COM3
  ```
- **Sensör + Yaprak Analizi birlikte:**
  ```powershell
  python gateway.py --port COM3 --with-ai
  ```
- **Yalnızca Yaprak Analizi dinleyicisi (sensör olmadan):**
  ```powershell
  python gateway.py --ai-only
  ```

> **Not:** `GEMINI_API_KEY` yalnızca `gateway/.env` içinde tutulur; mobil uygulamaya asla yazılmaz. Gateway her `aiRequests/{uid}/{id}` kaydını okuduktan hemen sonra siler ve `AI_DAILY_LIMIT` (varsayılan 5/gün) uygular.
