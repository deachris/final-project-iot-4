# Deteksi Keaslian Parfum (MQ-2, MQ-3, MQ-4, MQ-9)

## Jalankan server dan dashboard (Node 22.5 ke atas)
    cd server
    npm install   # hanya express, tidak ada kompilasi
    npm run seed     # opsional: isi dummy data dan buat data/dummy_parfum.csv
    npm start        # buka http://localhost:3000

## Firmware ESP32
1. Buka `firmware/parfum_sensor/parfum_sensor.ino` di Arduino IDE (board ESP32).
2. Isi `WIFI_SSID`, `WIFI_PASS`, dan `SERVER_URL` (IP laptop yang menjalankan server, satu WiFi dengan ESP32).
3. Upload, lalu buka Serial Monitor 115200.

## Tambah sensor baru
Tambah satu baris di array `sensors[]` pada firmware, misalnya `{"mq135", 36}`.
Sensor baru otomatis muncul di grafik, tabel, dan kolom CSV tanpa mengubah server.

## API
- `POST /api/data` body JSON `{"device":"esp32-1","mq2":1200,"mq3":900,"mq4":700,"mq9":650}`
- `GET /api/export.csv` (opsional `?sesi=ID`, `?label=Palsu`, `?sep=;`)
