"""BotanIQ Seri Port -> Firebase RTDB & Expo Push Gateway.

Kullanım:
  python gateway.py              # Arduino seri portundan okur
  python gateway.py --mock       # Sahte sensör verisiyle Firebase'e yazar
  python gateway.py --mock --dry-run  # Firebase olmadan konsolda test eder
"""

from __future__ import annotations

import argparse
import json
import math
import os
import sys
import time
from datetime import date
from pathlib import Path
from typing import Any, Optional

BASE_DIR = Path(__file__).resolve().parent
PUSH_STATE_PATH = BASE_DIR / ".push_state.json"
AI_USAGE_PATH = BASE_DIR / ".ai_usage.json"
EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send"
DEFAULT_HEARTBEAT_SECONDS = 60
DEFAULT_MOISTURE_THRESHOLD = 30
DEFAULT_PUSH_COOLDOWN_SECONDS = 12 * 60 * 60  # 12 saat
DEFAULT_AI_DAILY_LIMIT = 5
DEFAULT_GEMINI_MODEL = "gemini-2.5-flash"
AI_DISCLAIMER = "Bu analiz bilgilendirme amaçlıdır, kesin teşhis değildir."


def load_env_file() -> None:
    """Load gateway/.env if python-dotenv is installed."""
    env_path = BASE_DIR / ".env"
    if not env_path.exists():
        return
    try:
        from dotenv import load_dotenv

        load_dotenv(env_path)
    except ImportError:
        pass


def _is_valid_number(value: Any) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def parse_and_validate_reading(raw_line: str) -> Optional[dict[str, Any]]:
    """Parse a JSON line from Arduino and validate sensor bounds.

    Returns None when the line is malformed or contains no sensor keys.
    Out-of-range individual fields are coerced to None so a single faulty
    probe does not invalidate other readings or trigger false alerts.
    """
    text = raw_line.strip()
    if not text:
        return None

    try:
        data = json.loads(text)
    except json.JSONDecodeError:
        return None

    if not isinstance(data, dict):
        return None

    if not any(k in data for k in ("moisture", "temp", "humidity")):
        return None

    raw_moisture = data.get("moisture")
    if raw_moisture is None:
        moisture: Optional[int] = None
    elif _is_valid_number(raw_moisture) and 0 <= float(raw_moisture) <= 100:
        moisture = int(round(float(raw_moisture)))
    else:
        moisture = None

    raw_temp = data.get("temp")
    if raw_temp is None:
        temp: Optional[float] = None
    elif _is_valid_number(raw_temp) and -40.0 <= float(raw_temp) <= 80.0:
        temp = round(float(raw_temp), 1)
    else:
        temp = None

    raw_humidity = data.get("humidity")
    if raw_humidity is None:
        humidity: Optional[int] = None
    elif _is_valid_number(raw_humidity) and 0 <= float(raw_humidity) <= 100:
        humidity = int(round(float(raw_humidity)))
    else:
        humidity = None

    return {
        "moisture": moisture,
        "temp": temp,
        "humidity": humidity,
    }


def should_write_reading(
    last_written: Optional[dict[str, Any]],
    current: dict[str, Any],
    last_write_at: float,
    now: float,
    heartbeat_seconds: int = DEFAULT_HEARTBEAT_SECONDS,
) -> bool:
    """Return True if sensor values changed or the heartbeat interval elapsed."""
    if last_written is None:
        return True

    keys = ("moisture", "temp", "humidity")
    if any(last_written.get(k) != current.get(k) for k in keys):
        return True

    return (now - last_write_at) >= heartbeat_seconds


def should_send_push(
    moisture: Optional[int],
    threshold: int,
    last_push_at: Optional[float],
    now: float,
    cooldown_seconds: int = DEFAULT_PUSH_COOLDOWN_SECONDS,
) -> bool:
    """Return True only when moisture is valid, below threshold, and cooldown elapsed.

    Disconnected sensors (moisture is None) NEVER trigger a push notification.
    """
    if moisture is None:
        return False
    if moisture >= threshold:
        return False
    if last_push_at is not None and (now - last_push_at) < cooldown_seconds:
        return False
    return True


def load_push_state(path: Path = PUSH_STATE_PATH) -> dict[str, float]:
    if not path.exists():
        return {}
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(raw, dict):
            return {
                str(k): float(v)
                for k, v in raw.items()
                if _is_valid_number(v)
            }
    except (OSError, json.JSONDecodeError):
        pass
    return {}


def save_push_state(state: dict[str, float], path: Path = PUSH_STATE_PATH) -> None:
    try:
        path.write_text(json.dumps(state, indent=2), encoding="utf-8")
    except OSError as exc:
        print(f"[uyarı] Push durumu kaydedilemedi: {exc}", file=sys.stderr)


def send_expo_push(
    token: str,
    plant_name: str,
    plant_id: str,
    moisture: int,
) -> bool:
    """Send a push notification via Expo Push API."""
    if not (
        token.startswith("ExponentPushToken[")
        or token.startswith("ExpoPushToken[")
    ):
        print(f"[uyarı] Geçersiz Expo push token formatı: {token[:24]}...")
        return False

    try:
        import requests
    except ImportError:
        print("[uyarı] 'requests' paketi kurulu değil; push gönderilemedi.")
        return False

    payload = {
        "to": token,
        "title": "Sulama kontrolü",
        "body": f"{plant_name} susamış olabilir (nem %{moisture}). Toprağı kontrol et.",
        "sound": "default",
        "channelId": "sulama",
        "data": {
            "type": "sensor-alert",
            "plantId": plant_id,
        },
    }

    try:
        resp = requests.post(
            EXPO_PUSH_URL,
            json=payload,
            headers={
                "Accept": "application/json",
                "Content-Type": "application/json",
            },
            timeout=10,
        )
        if resp.status_code >= 400:
            print(f"[uyarı] Expo Push API hata ({resp.status_code}): {resp.text}")
            return False
        body = resp.json()
        data = body.get("data") if isinstance(body, dict) else None
        if isinstance(data, dict) and data.get("status") == "error":
            print(f"[uyarı] Expo Push teslim hatası: {data.get('message')}")
            return False
        print(f"[push] Bildirim gönderildi ({plant_name}, nem %{moisture})")
        return True
    except Exception as exc:  # noqa: BLE001
        print(f"[uyarı] Expo Push isteği başarısız: {exc}")
        return False


def init_firebase() -> Any:
    """Initialize Firebase Admin SDK and return firebase_admin.db module."""
    try:
        import firebase_admin
        from firebase_admin import credentials, db
    except ImportError as exc:
        raise RuntimeError(
            "firebase-admin paketi kurulu değil. 'pip install -r requirements.txt' çalıştırın."
        ) from exc

    database_url = os.getenv("FIREBASE_DATABASE_URL", "").strip()
    if not database_url:
        raise RuntimeError("FIREBASE_DATABASE_URL ortam değişkeni eksik.")

    sa_env = os.getenv("FIREBASE_SERVICE_ACCOUNT", "serviceAccountKey.json").strip()
    sa_path = Path(sa_env)
    if not sa_path.is_absolute():
        candidate = BASE_DIR / sa_path
        if candidate.exists():
            sa_path = candidate
        else:
            sa_path = Path.cwd() / sa_path

    if not sa_path.exists():
        raise RuntimeError(
            f"Service account dosyası bulunamadı: {sa_path}. "
            "Firebase Console > Proje Ayarları > Hizmet Hesapları'ndan indirip "
            "gateway/serviceAccountKey.json olarak kaydedin."
        )

    if not firebase_admin._apps:  # noqa: SLF001
        cred = credentials.Certificate(str(sa_path))
        firebase_admin.initialize_app(cred, {"databaseURL": database_url})

    return db


def generate_mock_line(step: int, scenario: str) -> str:
    """Generate a mock JSON line matching Arduino Uno output."""
    if scenario == "disconnected":
        return json.dumps({"moisture": None, "temp": 22.4, "humidity": 50})
    if scenario == "dry":
        moisture = max(12, 26 - (step % 5) * 2)
        return json.dumps({"moisture": moisture, "temp": 24.1, "humidity": 42})
    if scenario == "normal":
        moisture = 52 + ((step % 5) - 2) * 2
        return json.dumps({"moisture": moisture, "temp": 22.5, "humidity": 55})

    # cycle: normal -> kuru -> normal -> kopuk
    cycle_values = [54, 46, 35, 24, 19, 28, 48, 62, None]
    moisture = cycle_values[step % len(cycle_values)]
    temp = round(22.0 + (step % 4) * 0.4, 1)
    humidity = 50 + (step % 6) * 2
    return json.dumps({"moisture": moisture, "temp": temp, "humidity": humidity})


def fetch_plant_context(db_mod: Any, uid: str, plant_id: str, default_threshold: int) -> tuple[str, int, Optional[str]]:
    """Read plant nickname, optional threshold, and user's Expo push token from RTDB."""
    plant_name = "Bitkin"
    threshold = default_threshold
    push_token: Optional[str] = None

    try:
        plant_snap = db_mod.reference(f"users/{uid}/plants/{plant_id}").get()
        if isinstance(plant_snap, dict):
            nickname = plant_snap.get("nickname")
            if isinstance(nickname, str) and nickname.strip():
                plant_name = nickname.strip()
            custom_thresh = plant_snap.get("moistureThreshold")
            if _is_valid_number(custom_thresh) and 5 <= float(custom_thresh) <= 80:
                threshold = int(round(float(custom_thresh)))
    except Exception as exc:  # noqa: BLE001
        print(f"[uyarı] Bitki bilgisi okunamadı: {exc}")

    try:
        token_snap = db_mod.reference(f"users/{uid}/pushToken").get()
        if isinstance(token_snap, dict):
            tok = token_snap.get("token")
            if isinstance(tok, str) and tok.strip():
                push_token = tok.strip()
        elif isinstance(token_snap, str) and token_snap.strip():
            push_token = token_snap.strip()
    except Exception as exc:  # noqa: BLE001
        print(f"[uyarı] Push token okunamadı: {exc}")

    return plant_name, threshold, push_token


def load_ai_usage(path: Path = AI_USAGE_PATH) -> dict[str, dict[str, int]]:
    if not path.exists():
        return {}
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(raw, dict):
            cleaned: dict[str, dict[str, int]] = {}
            for day_key, users in raw.items():
                if isinstance(users, dict):
                    cleaned[str(day_key)] = {
                        str(u): int(c)
                        for u, c in users.items()
                        if _is_valid_number(c) and int(c) >= 0
                    }
            return cleaned
    except (OSError, json.JSONDecodeError):
        pass
    return {}


def save_ai_usage(usage: dict[str, dict[str, int]], path: Path = AI_USAGE_PATH) -> None:
    try:
        path.write_text(json.dumps(usage, indent=2), encoding="utf-8")
    except OSError as exc:
        print(f"[uyarı] AI kullanım durumu kaydedilemedi: {exc}", file=sys.stderr)


def check_and_increment_ai_quota(
    uid: str,
    limit: int = DEFAULT_AI_DAILY_LIMIT,
    today: Optional[str] = None,
    path: Path = AI_USAGE_PATH,
) -> bool:
    """Return True if uid is within daily limit and increment usage, else False."""
    day_key = today or date.today().isoformat()
    usage = load_ai_usage(path)
    day_counts = usage.get(day_key, {})
    current = day_counts.get(uid, 0)
    if current >= limit:
        return False
    # Keep only today's bucket so the file stays small.
    new_usage = {day_key: {**day_counts, uid: current + 1}}
    save_ai_usage(new_usage, path)
    return True


KNOWN_SPECIES_IDS = (
    "feslegen",
    "domates",
    "biber",
    "cilek",
    "nane",
    "monstera",
    "pothos",
    "baris",
    "pasa",
    "aloe",
    "kaktus",
    "orkide",
)
VALID_HEALTH_STATUSES = ("healthy", "attention", "sick", "unclear")


def build_mock_ai_result(
    species_id: str,
    nickname: str,
    scan_focus: str = "full",
) -> dict[str, Any]:
    label = nickname.strip() or species_id.strip() or "Deve Tabanı (Monstera)"
    matched_id = species_id.strip() if species_id.strip() in KNOWN_SPECIES_IDS else "monstera"
    needs_closeup = scan_focus != "leaf_closeup"
    return {
        "detectedSpecies": label,
        "scientificName": "Monstera deliciosa",
        "matchedSpeciesId": matched_id,
        "temperatureRange": "18–26 °C",
        "humidityRange": "%50–70",
        "lightNeed": "Parlak, dolaylı ışık",
        "wateringIntervalHint": "7–10 günde bir",
        "soilTip": "Üst 3-5 cm toprak kuruysa sula",
        "petWarning": "Kedi ve köpek için zehirli olabilir" if matched_id in ("monstera", "pothos", "baris", "pasa") else None,
        "healthStatus": "healthy",
        "healthScore": 88,
        "healthHeadline": "Genel görünüm sağlıklı, yaprak uçlarında hafif kuruluk izlenebilir",
        "diseaseFindings": [
            "Belirgin mantar veya bakteriyel leke tespit edilmedi.",
            "Yaprak uçlarında düşük nem kaynaklı hafif kuruluk izi olabilir.",
        ],
        "needsLeafCloseUp": needs_closeup,
        "leafPromptMessage": (
            "Daha detaylı hastalık ve zararlı kontrolü için bitkinin tek bir yaprağını 15-20 cm mesafeden çekip gönder."
            if needs_closeup
            else None
        ),
        "summary": f"{label} yaprağı genel olarak sağlıklı görünüyor; uçlarda hafif kuruluk veya ışık stresi olabilir.",
        "observations": [
            "Yaprak rengi genel olarak canlı yeşil tonda.",
            "Uçlarda hafif kuruma veya düşük ortam nemi izi görülüyor.",
            "Belirgin mantar veya zararlı lekesi saptanmadı.",
        ],
        "suggestions": [
            "Ortam sıcaklığını 18–26 °C aralığında tut.",
            "Sulama öncesi toprağın üst 2-3 cm derinliğini parmağınla kontrol et.",
            "Doğrudan öğle güneşi yerine aydınlık dolaylı ışık tercih et.",
        ],
        "disclaimer": AI_DISCLAIMER,
        "isDemo": True,
    }


def analyze_leaf_with_gemini(
    image_base64: str,
    species_id: str,
    nickname: str,
    api_key: str,
    model: str = DEFAULT_GEMINI_MODEL,
    scan_focus: str = "full",
) -> dict[str, Any]:
    """Call Gemini Vision REST API with the resized leaf image."""
    import requests

    clean_b64 = image_base64.split(",", 1)[-1].strip()
    plant_label = nickname.strip() or species_id.strip() or "ev bitkisi"
    known_ids_text = ", ".join(KNOWN_SPECIES_IDS)
    prompt = (
        f"Bu fotoğraf bir '{plant_label}' bitkisine veya yaprağına aittir (çekim modu: {scan_focus}). "
        "Fotoğraftaki bitkinin hangi bitki olduğunu, bakım özelliklerini, hasta olup olmadığını (sağlık kontrolü) "
        "ve bakım önerilerini Türkçe olarak kısa JSON ile ver. "
        "Eğer fotoğrafta bitki uzaktaysa, bulanıksa veya yaprak yüzeyi net seçilemiyorsa "
        "needsLeafCloseUp alanını true yap ve leafPromptMessage alanında kullanıcıya bitkinin yaprağını yakından çekip göndermesini söyle. "
        f"Eğer tür şu rehber ID'lerinden birine uyuyorsa matchedSpeciesId alanına yaz, uymuyorsa boş bırak: [{known_ids_text}]. "
        "Kesin tıbbi/zirai teşhis koyma; görsel gözlem ve bakım önerisi sun. "
        "JSON şeması tam olarak şu alanları içersin: "
        '{"detectedSpecies": "Bitkinin Türkçe adı", '
        '"scientificName": "Latince bilimsel adı", '
        '"matchedSpeciesId": "monstera veya boş", '
        '"temperatureRange": "18-26 °C", '
        '"humidityRange": "%50-70", '
        '"lightNeed": "Parlak, dolaylı ışık", '
        '"wateringIntervalHint": "7-10 günde bir", '
        '"soilTip": "Toprak kontrol yöntemi", '
        '"petWarning": "Evcil hayvan uyarısı varsa yaz yoksa null", '
        '"healthStatus": "healthy | attention | sick | unclear", '
        '"healthScore": 85, '
        '"healthHeadline": "Kısa sağlık durumu başlığı (örn. Sağlıklı görünüyor / Yaprakta leke ve stres belirtisi var)", '
        '"diseaseFindings": ["hastalık/zararlı/stres kontrol bulgusu 1", "bulgu 2"], '
        '"needsLeafCloseUp": false, '
        '"leafPromptMessage": "Yaprağı yakından çekip göndermesi gerekiyorsa uyarı mesajı", '
        '"summary": "1-2 cümlelik özet", '
        '"observations": ["gözlem 1", "gözlem 2"], '
        '"suggestions": ["bakım önerisi 1", "bakım önerisi 2", "bakım önerisi 3"]}.'
    )

    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    payload = {
        "contents": [
            {
                "parts": [
                    {"text": prompt},
                    {
                        "inline_data": {
                            "mime_type": "image/jpeg",
                            "data": clean_b64,
                        }
                    },
                ]
            }
        ],
        "generationConfig": {
            "responseMimeType": "application/json",
            "temperature": 0.3,
        },
    }

    resp = requests.post(
        url,
        params={"key": api_key},
        json=payload,
        timeout=30,
    )
    if resp.status_code >= 400:
        raise RuntimeError(f"Gemini API hata ({resp.status_code}): {resp.text[:200]}")

    data = resp.json()
    text = (
        data.get("candidates", [{}])[0]
        .get("content", {})
        .get("parts", [{}])[0]
        .get("text", "")
    )
    parsed = json.loads(text)
    summary = str(parsed.get("summary") or "Yaprak görüntüsü incelendi.").strip()
    observations = [
        str(item).strip()
        for item in (parsed.get("observations") or [])
        if str(item).strip()
    ][:4]
    suggestions = [
        str(item).strip()
        for item in (parsed.get("suggestions") or [])
        if str(item).strip()
    ][:5]
    disease_findings = [
        str(item).strip()
        for item in (parsed.get("diseaseFindings") or [])
        if str(item).strip()
    ][:4]

    raw_status = str(parsed.get("healthStatus") or "healthy").strip().lower()
    health_status = raw_status if raw_status in VALID_HEALTH_STATUSES else "healthy"

    raw_score = parsed.get("healthScore")
    health_score: Optional[int] = None
    if _is_valid_number(raw_score):
        health_score = max(0, min(100, int(round(float(raw_score)))))

    raw_matched = str(parsed.get("matchedSpeciesId") or "").strip().lower()
    matched_species_id = raw_matched if raw_matched in KNOWN_SPECIES_IDS else None

    needs_leaf_closeup = bool(parsed.get("needsLeafCloseUp")) or health_status == "unclear"

    return {
        "detectedSpecies": str(parsed.get("detectedSpecies") or "").strip() or None,
        "scientificName": str(parsed.get("scientificName") or "").strip() or None,
        "matchedSpeciesId": matched_species_id,
        "temperatureRange": str(parsed.get("temperatureRange") or "").strip() or None,
        "humidityRange": str(parsed.get("humidityRange") or "").strip() or None,
        "lightNeed": str(parsed.get("lightNeed") or "").strip() or None,
        "wateringIntervalHint": str(parsed.get("wateringIntervalHint") or "").strip() or None,
        "soilTip": str(parsed.get("soilTip") or "").strip() or None,
        "petWarning": str(parsed.get("petWarning") or "").strip() or None,
        "healthStatus": health_status,
        "healthScore": health_score,
        "healthHeadline": str(parsed.get("healthHeadline") or "").strip() or None,
        "diseaseFindings": disease_findings,
        "needsLeafCloseUp": needs_leaf_closeup,
        "leafPromptMessage": str(parsed.get("leafPromptMessage") or "").strip() or None,
        "summary": summary,
        "observations": observations,
        "suggestions": suggestions,
        "disclaimer": AI_DISCLAIMER,
        "isDemo": False,
    }


def process_ai_request(
    db_mod: Any,
    uid: str,
    req_id: str,
    req_data: Any,
    *,
    ai_mode: str = "mock",
    api_key: str = "",
    model: str = DEFAULT_GEMINI_MODEL,
    daily_limit: int = DEFAULT_AI_DAILY_LIMIT,
    usage_path: Path = AI_USAGE_PATH,
) -> dict[str, Any]:
    """Process one aiRequests/{uid}/{req_id} item, delete raw request, and write aiResults."""
    req_ref = db_mod.reference(f"aiRequests/{uid}/{req_id}")
    res_ref = db_mod.reference(f"aiResults/{uid}/{req_id}")

    # Ham istek okunduktan hemen sonra silinir.
    try:
        req_ref.delete()
    except Exception as exc:  # noqa: BLE001
        print(f"[uyarı] Ham AI isteği silinemedi ({uid}/{req_id}): {exc}")

    now_ms = int(time.time() * 1000)

    if not isinstance(req_data, dict) or not isinstance(req_data.get("image"), str) or not req_data["image"].strip():
        error_payload = {
            "error": "Geçersiz yaprak analizi isteği.",
            "disclaimer": AI_DISCLAIMER,
            "createdAt": now_ms,
        }
        res_ref.set(error_payload)
        return error_payload

    if not check_and_increment_ai_quota(uid, limit=daily_limit, path=usage_path):
        limit_payload = {
            "error": f"Günlük yaprak analizi limitine ({daily_limit}) ulaşıldı.",
            "disclaimer": AI_DISCLAIMER,
            "createdAt": now_ms,
        }
        res_ref.set(limit_payload)
        return limit_payload

    species_id = str(req_data.get("speciesId") or "")
    nickname = str(req_data.get("nickname") or "")
    scan_focus = str(req_data.get("scanFocus") or "full")

    try:
        if ai_mode == "gemini" and api_key.strip():
            result_body = analyze_leaf_with_gemini(
                req_data["image"],
                species_id,
                nickname,
                api_key.strip(),
                model,
                scan_focus=scan_focus,
            )
        else:
            result_body = build_mock_ai_result(
                species_id,
                nickname,
                scan_focus=scan_focus,
            )
    except Exception as exc:  # noqa: BLE001
        error_payload = {
            "error": f"Yaprak analizi tamamlanamadı: {exc}",
            "disclaimer": AI_DISCLAIMER,
            "createdAt": now_ms,
        }
        res_ref.set(error_payload)
        return error_payload

    final_payload = {
        **result_body,
        "plantId": req_data.get("plantId"),
        "disclaimer": AI_DISCLAIMER,
        "createdAt": now_ms,
    }
    res_ref.set(final_payload)
    print(f"[ai] aiResults/{uid}/{req_id} yazıldı (isDemo={final_payload['isDemo']})")
    return final_payload


def poll_ai_requests(
    db_mod: Any,
    *,
    ai_mode: str,
    api_key: str,
    model: str,
    daily_limit: int,
) -> int:
    """Poll aiRequests root and process any pending leaf analysis requests."""
    try:
        snapshot = db_mod.reference("aiRequests").get()
    except Exception as exc:  # noqa: BLE001
        print(f"[uyarı] aiRequests okunamadı: {exc}")
        return 0

    if not isinstance(snapshot, dict):
        return 0

    processed = 0
    for uid, user_requests in snapshot.items():
        if not isinstance(user_requests, dict):
            continue
        for req_id, req_data in user_requests.items():
            process_ai_request(
                db_mod,
                str(uid),
                str(req_id),
                req_data,
                ai_mode=ai_mode,
                api_key=api_key,
                model=model,
                daily_limit=daily_limit,
            )
            processed += 1
    return processed


def run_gateway(args: argparse.Namespace) -> int:
    load_env_file()

    uid = (args.uid or os.getenv("BOTANIQ_UID", "")).strip()
    plant_id = (args.plant_id or os.getenv("BOTANIQ_PLANT_ID", "")).strip()
    port = (args.port or os.getenv("SERIAL_PORT", "COM3")).strip()
    baud = int(os.getenv("SERIAL_BAUD", "9600"))
    default_threshold = int(
        os.getenv("MOISTURE_THRESHOLD", str(DEFAULT_MOISTURE_THRESHOLD))
    )
    heartbeat_seconds = int(
        os.getenv("HEARTBEAT_SECONDS", str(DEFAULT_HEARTBEAT_SECONDS))
    )
    cooldown_seconds = int(
        os.getenv("PUSH_COOLDOWN_SECONDS", str(DEFAULT_PUSH_COOLDOWN_SECONDS))
    )
    ai_mode = (os.getenv("AI_MODE", "mock") or "mock").strip().lower()
    gemini_api_key = os.getenv("GEMINI_API_KEY", "").strip()
    gemini_model = (os.getenv("GEMINI_MODEL", DEFAULT_GEMINI_MODEL) or DEFAULT_GEMINI_MODEL).strip()
    ai_daily_limit = int(os.getenv("AI_DAILY_LIMIT", str(DEFAULT_AI_DAILY_LIMIT)))
    ai_enabled = bool(args.ai_only or args.with_ai)

    db_mod = None
    if not args.dry_run:
        if not args.ai_only and (not uid or not plant_id):
            print(
                "[hata] BOTANIQ_UID ve BOTANIQ_PLANT_ID ayarlanmalı "
                "(gateway/.env veya --uid / --plant-id).",
                file=sys.stderr,
            )
            return 1
        try:
            db_mod = init_firebase()
        except RuntimeError as exc:
            print(f"[hata] {exc}", file=sys.stderr)
            return 1

    if args.ai_only:
        if args.dry_run:
            print("[dry-run] AI dinleyicisi Firebase olmadan beklemede.")
            return 0
        print(f"[ai] Yalnızca yaprak analizi dinleniyor (AI_MODE={ai_mode}, limit={ai_daily_limit}/gün)...")
        try:
            while True:
                assert db_mod is not None
                poll_ai_requests(
                    db_mod,
                    ai_mode=ai_mode,
                    api_key=gemini_api_key,
                    model=gemini_model,
                    daily_limit=ai_daily_limit,
                )
                if args.once:
                    break
                time.sleep(2.0)
        except KeyboardInterrupt:
            print("\n[gateway] AI dinleyicisi durduruldu.")
        return 0

    ser = None
    if not args.mock:
        try:
            import serial
        except ImportError:
            print(
                "[hata] 'pyserial' kurulu değil. 'pip install -r requirements.txt' çalıştırın.",
                file=sys.stderr,
            )
            return 1
        try:
            ser = serial.Serial(port, baud, timeout=2)
            print(f"[seri] {port} ({baud} baud) dinleniyor...")
        except Exception as exc:  # noqa: BLE001
            print(f"[hata] Seri port açılamadı ({port}): {exc}", file=sys.stderr)
            return 1
    else:
        print(
            f"[mock] Sahte sensör modu aktif (senaryo={args.mock_scenario}, "
            f"dry_run={args.dry_run}). Çıkmak için Ctrl+C."
        )

    last_written: Optional[dict[str, Any]] = None
    last_write_at = 0.0
    push_state = load_push_state()
    step = 0

    try:
        while True:
            if args.mock:
                raw_line = generate_mock_line(step, args.mock_scenario)
                step += 1
            else:
                assert ser is not None
                raw_bytes = ser.readline()
                if not raw_bytes:
                    continue
                raw_line = raw_bytes.decode("utf-8", errors="ignore")

            reading = parse_and_validate_reading(raw_line)
            if reading is None:
                if raw_line.strip():
                    print(f"[atlandı] Geçersiz veri: {raw_line.strip()}")
                if args.mock:
                    time.sleep(args.interval)
                continue

            now = time.time()
            if should_write_reading(
                last_written, reading, last_write_at, now, heartbeat_seconds
            ):
                payload = {
                    **reading,
                    "updatedAt": int(now * 1000),
                }
                if args.dry_run:
                    print(f"[dry-run] sensors/{uid or '<UID>'}/{plant_id or '<PLANT_ID>'} -> {json.dumps(payload)}")
                else:
                    assert db_mod is not None
                    db_mod.reference(f"sensors/{uid}/{plant_id}").set(payload)
                    print(f"[rtdb] sensors/{uid}/{plant_id} -> {json.dumps(payload)}")

                last_written = reading
                last_write_at = now

            if not args.dry_run and db_mod is not None:
                plant_name, threshold, push_token = fetch_plant_context(
                    db_mod, uid, plant_id, default_threshold
                )
                last_push_at = push_state.get(plant_id)
                if should_send_push(
                    reading["moisture"],
                    threshold,
                    last_push_at,
                    now,
                    cooldown_seconds,
                ):
                    if push_token and reading["moisture"] is not None:
                        sent = send_expo_push(
                            push_token,
                            plant_name,
                            plant_id,
                            reading["moisture"],
                        )
                        if sent:
                            push_state[plant_id] = now
                            save_push_state(push_state)
                    elif not push_token:
                        print(
                            "[bilgi] Nem düşük ancak kullanıcıda kayıtlı Expo push token yok."
                        )

            if ai_enabled and not args.dry_run and db_mod is not None:
                poll_ai_requests(
                    db_mod,
                    ai_mode=ai_mode,
                    api_key=gemini_api_key,
                    model=gemini_model,
                    daily_limit=ai_daily_limit,
                )

            if args.once:
                break

            if args.mock:
                time.sleep(args.interval)

    except KeyboardInterrupt:
        print("\n[gateway] Durduruldu.")
    finally:
        if ser is not None and ser.is_open:
            ser.close()

    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="BotanIQ Arduino sensör -> Firebase RTDB & Expo Push gateway"
    )
    parser.add_argument(
        "--mock",
        action="store_true",
        help="Arduino olmadan sahte sensör verisi üret",
    )
    parser.add_argument(
        "--mock-scenario",
        choices=("cycle", "normal", "dry", "disconnected"),
        default="cycle",
        help="Mock veri senaryosu (varsayılan: cycle)",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Firebase'e yazmadan yalnızca konsola yazdır",
    )
    parser.add_argument(
        "--interval",
        type=float,
        default=5.0,
        help="Mock modunda okuma aralığı (saniye, varsayılan: 5)",
    )
    parser.add_argument(
        "--once",
        action="store_true",
        help="Tek bir okuma işleyip çık",
    )
    parser.add_argument("--uid", help="BOTANIQ_UID üzerine yazar")
    parser.add_argument("--plant-id", help="BOTANIQ_PLANT_ID üzerine yazar")
    parser.add_argument("--port", help="SERIAL_PORT üzerine yazar")
    parser.add_argument(
        "--with-ai",
        action="store_true",
        help="Sensör döngüsüyle birlikte aiRequests yaprak analizlerini de işle",
    )
    parser.add_argument(
        "--ai-only",
        action="store_true",
        help="Sensör olmadan yalnızca aiRequests yaprak analizlerini işle",
    )
    return parser


if __name__ == "__main__":
    sys.exit(run_gateway(build_parser().parse_args()))
