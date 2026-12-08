#include <WiFi.h>
#include <HTTPClient.h>

const char* WIFI_SSID = "NAMA_WIFI";
const char* WIFI_PASS = "PASSWORD_WIFI";
const char* SERVER_URL = "http://192.168.1.10:3000/api/data";
const char* DEVICE_ID = "esp32-1";

struct Sensor { const char* nama; uint8_t pin; };
Sensor sensors[] = {
  {"mq2", 0},
  {"mq3", 1},
  {"mq4", 3},
  {"mq9", 4},
};
const int JUMLAH = sizeof(sensors) / sizeof(sensors[0]);

const uint32_t WARMUP_MS = 60000;
const uint32_t INTERVAL_MS = 2000;
const int SAMPEL = 10;

int bacaRata(uint8_t pin) {
  long total = 0;
  for (int i = 0; i < SAMPEL; i++) {
    total += analogRead(pin);
    delay(5);
  }
  return total / SAMPEL;
}

void sambungWifi() {
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.printf("\nWiFi terhubung, IP %s\n", WiFi.localIP().toString().c_str());
}

void setup() {
  Serial.begin(115200);
  analogReadResolution(12);
  for (int i = 0; i < JUMLAH; i++) {
    pinMode(sensors[i].pin, INPUT);
    analogSetPinAttenuation(sensors[i].pin, ADC_11db);
  }
  sambungWifi();
  Serial.println("Pemanasan sensor...");
  delay(WARMUP_MS);
}

void loop() {
  static uint32_t terakhir = 0;
  if (millis() - terakhir < INTERVAL_MS) return;
  terakhir = millis();

  if (WiFi.status() != WL_CONNECTED) sambungWifi();

  String json = "{\"device\":\"" + String(DEVICE_ID) + "\"";
  for (int i = 0; i < JUMLAH; i++) {
    json += ",\"" + String(sensors[i].nama) + "\":" + String(bacaRata(sensors[i].pin));
  }
  json += "}";

  HTTPClient http;
  http.begin(SERVER_URL);
  http.addHeader("Content-Type", "application/json");
  int kode = http.POST(json);
  http.end();

  Serial.printf("%s -> %d\n", json.c_str(), kode);
}
