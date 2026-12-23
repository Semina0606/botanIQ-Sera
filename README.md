# BotanIQ — Akıllı Bitki Bakım Arkadaşı

BotanIQ, hangi bitkiyi ne zaman sulayacağını bilmeyen kullanıcılar için geliştirilmiş, **Expo / React Native** tabanlı bir mobil bitki bakım uygulamasıdır. Uygulama otomatik sulama (pompa, valf veya röle) yapmaz; **hatırlatır, takip eder ve öğretir.**

---

## Özellikler

- **Bugün Ekranı (`Today`)**: Günlük sulama durumu, yaklaşan bakım görevleri ve günün *"Biliyor muydun?"* bitki bilgisi kartı.
- **Bitkilerim (`Plants`)**: Bitki koleksiyonu yönetimi, sulama halkası (`WaterRing`) ile kalan gün takibi, *"Suladım"* / *"Toprak hâlâ nemli"* aksiyonları ve detaylı bitki kartları.
- **Keşfet (`Discover`)**: Tür rehberinden (`speciesGuide`) bitki arama, sulama sıklığı, ışık ve toprak kontrol yöntemlerini öğrenerek tek dokunuşla koleksiyona ekleme.
- **Bildirimler**: Kişiselleştirilebilir sulama hatırlatıcıları ve günlük *"Biliyor muydun?"* bildirimleri (`expo-notifications`).
- **İsteğe Bağlı Donanım Desteği (Arduino Uno)**: Kapasitif toprak nem sensörü (`A0`) ve `DHT11` sıcaklık/nem sensörü (`D2`) ile canlı ortam verisi takibi.
- **İsteğe Bağlı Yaprak Analizi (AI)**: Kamera veya galeriden seçilen yaprak fotoğraflarını `mock` (demo) modunda veya Python Gateway üzerinden Gemini API ile analiz etme.
- **Tema ve Çevrimdışı Farkındalık**: Açık/koyu tema desteği (`useThemeStore`) ve ağ durumu takibi (`useNetworkStore`).

---

## Teknoloji Yığını

| Katman | Teknolojiler |
| :--- | :--- |
| **Mobil Uygulama** | Expo (`~58.1.5`), React Native (`0.88.2`), React (`19.3.0`), TypeScript (`~6.0.3`) |
| **Navigasyon & UI** | `@react-navigation/native`, `@react-navigation/bottom-tabs`, `react-native-reanimated`, `react-native-svg`, `expo-linear-gradient` |
| **Durum Yönetimi** | Zustand (`^5.1.1`), `@react-native-async-storage/async-storage`, Zod (`^4.6.7`) |
| **Backend & Senkronizasyon** | Firebase Auth & Firebase Realtime Database (`firebase ^13.5.1`) |
| **Sensör & AI Köprüsü** | Python (`gateway/gateway.py`), PySerial, Firebase Admin SDK, Google Gemini API |
| **Donanım (Opsiyonel)** | Arduino Uno, Kapasitif Toprak Nem Sensörü, DHT11 |

---

## Proje Yapısı

```text
BotanIQ/
├── App.tsx                     # Uygulama giriş noktası ve font/store başlatıcı
├── app.json                    # Expo yapılandırması ve izinler
├── eas.json                    # EAS Build profilleri (development, preview, production)
├── src/
│   ├── app/                    # RootNavigator ve alt sekme navigasyonu
│   ├── components/             # Tekrar kullanılabilir UI bileşenleri (PlantCard, WaterRing, vb.)
│   ├── data/                   # Tür bakım rehberi verileri (speciesGuide.ts)
│   ├── features/               # Ana ekranlar: auth, today, plants, discover, settings
│   ├── services/               # Firebase, bildirim, bitki ve yaprak analizi servisleri
│   ├── stores/                 # Zustand store'ları (auth, plants, notifications, network, theme)
│   ├── theme/                  # Renk paleti ve tipografi tanımları
│   ├── types/                  # TypeScript tip tanımları
│   └── utils/                  # Yardımcı fonksiyonlar (takvim, sensör durumu, hata mesajları)
├── gateway/                    # Arduino seri port + Gemini AI köprüsü (Python)
├── hardware/                   # Arduino Uno ölçüm kodu (botaniq_uno.ino)
├── firebase/                   # Firebase Realtime Database güvenlik kuralları (database.rules.json)
└── veri/                       # Bitki ve günlük bilgi JSON veri setleri
```

---

## Kurulum

### 1. Mobil Uygulama

**Gereksinimler:** Node.js, npm (veya bun), Expo Go / Android Emulator / iOS Simulator.

```bash
# Bağımlılıkları yükle
npm install

# Ortam değişkenleri dosyasını oluştur
cp .env.example .env
```

`.env` dosyasını Firebase Console > Proje Ayarları > Genel bölümünden aldığınız web uygulaması bilgileriyle doldurun:

```env
EXPO_PUBLIC_FIREBASE_API_KEY=
EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN=
EXPO_PUBLIC_FIREBASE_DATABASE_URL=
EXPO_PUBLIC_FIREBASE_PROJECT_ID=
EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET=
EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
EXPO_PUBLIC_FIREBASE_APP_ID=

# Yaprak analizi modu: "mock" (varsayılan) veya "gateway"
EXPO_PUBLIC_AI_MODE=mock
```

Uygulamayı başlatın:

```bash
npx expo start
```

### 2. Python Gateway (İsteğe Bağlı — Sensör ve AI Köprüsü)

Arduino sensör verilerini Firebase Realtime Database'e aktarmak ve yaprak analizi isteklerini işlemek için `gateway/` klasörünü kullanabilirsiniz. Ayrıntılı komutlar için [`gateway/README.md`](gateway/README.md) dosyasına bakın.

```powershell
cd gateway
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt

# Sahte sensör verisi ile yerel test
python gateway.py --mock --dry-run

# Gerçek Arduino + AI analizi ile çalıştırma
python gateway.py --port COM3 --with-ai
```

### 3. Arduino Uno (İsteğe Bağlı)

[`hardware/botaniq_uno.ino`](hardware/botaniq_uno.ino) dosyasını Arduino IDE ile kartınıza yükleyin:
- Kapasitif toprak nem sensörü -> `A0`
- `DHT11` sıcaklık/nem sensörü -> `D2`
- Gerekli kütüphaneler: `DHT sensor library` ve `Adafruit Unified Sensor`

---

## Geliştirme ve Doğrulama Komutları

```bash
# TypeScript tip kontrolü
npx tsc --noEmit

# ESLint / Expo lint kontrolü
npx expo lint

# Gateway birim testleri
cd gateway && pytest
```

---

## Güvenlik Notları

- `.env`, `gateway/.env` ve `gateway/serviceAccountKey.json` dosyaları `.gitignore` ile hariç tutulmuştur; gizli anahtarları asla Git deposuna eklemeyin.
- `GEMINI_API_KEY` yalnızca `gateway/.env` içinde tutulur; mobil istemci tarafında (`EXPO_PUBLIC_*`) yer almaz.
- Firebase Realtime Database erişim kuralları [`firebase/database.rules.json`](firebase/database.rules.json) içinde tanımlıdır.

---

## Lisans

Bu proje [MIT Lisansı](LICENSE) altında lisanslanmıştır.
