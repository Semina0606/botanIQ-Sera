/*
 * BotanIQ — Arduino Uno Toprak Nem & Ortam Sensörü (Yalnızca Ölçüm)
 *
 * Donanım:
 * - Kapasitif toprak nem sensörü -> A0
 * - DHT11 sıcaklık ve nem sensörü -> D2 (10k pull-up direnci veya modül içi direnç)
 *
 * Not: Pompa, valf veya röle YOKTUR. Bu kod yalnızca ölçüm yapar ve
 * 5 saniyede bir seri porta tek satır JSON yazar:
 * {"moisture":44,"temp":22.5,"humidity":55}
 * Okunamayan değerler JSON `null` olarak gönderilir.
 *
 * Gerekli kütüphane: Adafruit "DHT sensor library" (+ Adafruit Unified Sensor)
 */

#include <DHT.h>

// Pin tanımları
constexpr uint8_t PIN_SOIL_MOISTURE = A0;
constexpr uint8_t PIN_DHT = 2;
constexpr uint8_t DHT_TYPE = DHT11;

// Kalibrasyon değerleri (kendi sensörüne göre Serial Monitor ile ölçüp güncelle)
// DRY_RAW: Sensör tamamen kuruyken (havada) okunan ham ADC değeri
// WET_RAW: Sensör temiz suya batırıldığında okunan ham ADC değeri
constexpr int DRY_RAW = 620;
constexpr int WET_RAW = 260;

// Kopuk / kısa devre sensör tespiti için geçerli ham ADC aralığı
constexpr int MIN_VALID_RAW = 30;
constexpr int MAX_VALID_RAW = 990;

// Örnekleme ve gönderim ayarları
constexpr uint8_t SAMPLE_COUNT = 10;
constexpr unsigned long SAMPLE_DELAY_MS = 20;
constexpr unsigned long SEND_INTERVAL_MS = 5000;

DHT dht(PIN_DHT, DHT_TYPE);
unsigned long lastSendAt = 0;

/**
 * Kapasitif nem sensöründen 10 okuma ortalaması alır.
 * Sensör kopuksa veya kısa devre ise -1 döner.
 */
int readSoilMoisturePercent() {
  long sum = 0;
  for (uint8_t i = 0; i < SAMPLE_COUNT; i++) {
    sum += analogRead(PIN_SOIL_MOISTURE);
    delay(SAMPLE_DELAY_MS);
  }

  int avgRaw = static_cast<int>(sum / SAMPLE_COUNT);

  // Kopuk kablo veya kısa devre durumunda yanlış uyarı üretmemek için null bildir
  if (avgRaw <= MIN_VALID_RAW || avgRaw >= MAX_VALID_RAW) {
    return -1;
  }

  // Kapasitif sensörde kuru değer yüksek, ıslak değer düşüktür
  long pct = map(avgRaw, DRY_RAW, WET_RAW, 0, 100);
  if (pct < 0) pct = 0;
  if (pct > 100) pct = 100;
  return static_cast<int>(pct);
}

void setup() {
  Serial.begin(9600);
  dht.begin();
  // İlk okumayı hemen göndermemek için başlangıç zamanını ayarla
  lastSendAt = millis();
}

void loop() {
  unsigned long now = millis();
  if (now - lastSendAt < SEND_INTERVAL_MS) {
    return;
  }
  lastSendAt = now;

  int moisture = readSoilMoisturePercent();
  float temp = dht.readTemperature();
  float humidity = dht.readHumidity();

  bool tempValid = !isnan(temp) && temp >= -40.0f && temp <= 80.0f;
  bool humidityValid = !isnan(humidity) && humidity >= 0.0f && humidity <= 100.0f;

  Serial.print(F("{\"moisture\":"));
  if (moisture >= 0) {
    Serial.print(moisture);
  } else {
    Serial.print(F("null"));
  }

  Serial.print(F(",\"temp\":"));
  if (tempValid) {
    Serial.print(temp, 1);
  } else {
    Serial.print(F("null"));
  }

  Serial.print(F(",\"humidity\":"));
  if (humidityValid) {
    Serial.print(static_cast<int>(round(humidity)));
  } else {
    Serial.print(F("null"));
  }

  Serial.println(F("}"));
}
