#include <Arduino.h>
#include <Adafruit_NeoPixel.h>
#include <WiFi.h>
#include <WebServer.h>

namespace {

constexpr char WIFI_SSID[] = "Mayya4g";
constexpr char WIFI_PASSWORD[] = "password";
constexpr char AP_SSID[] = "ESP32-LED-Control";
constexpr char AP_PASSWORD[] = "12345678";

constexpr uint8_t RGB_LED_PIN = 25;
constexpr uint16_t RGB_LED_COUNT = 60;
constexpr uint32_t RUNNING_LIGHT_INTERVAL_MS = 75;

WebServer server(80);
Adafruit_NeoPixel rgbLed(RGB_LED_COUNT, RGB_LED_PIN, NEO_GRB + NEO_KHZ800);
uint32_t activeColor = 0;
uint16_t runningLightIndex = 0;
uint32_t lastRunningLightUpdateMs = 0;
bool runningLightEnabled = false;

void fillStrip(uint32_t color) {
  for (uint16_t i = 0; i < RGB_LED_COUNT; ++i) {
    rgbLed.setPixelColor(i, color);
  }
}

void showSolidColor(uint8_t red, uint8_t green, uint8_t blue) {
  runningLightEnabled = false;
  activeColor = rgbLed.Color(red, green, blue);
  fillStrip(activeColor);
  rgbLed.show();
}

void setColor(uint8_t red, uint8_t green, uint8_t blue) {
  showSolidColor(red, green, blue);
}

void startRunningLight(uint8_t red, uint8_t green, uint8_t blue) {
  activeColor = rgbLed.Color(red, green, blue);
  runningLightIndex = 0;
  runningLightEnabled = true;
  lastRunningLightUpdateMs = 0;
}

void updateRunningLight() {
  if (!runningLightEnabled) {
    return;
  }

  const uint32_t now = millis();
  if (now - lastRunningLightUpdateMs < RUNNING_LIGHT_INTERVAL_MS) {
    return;
  }

  lastRunningLightUpdateMs = now;
  fillStrip(0);
  rgbLed.setPixelColor(runningLightIndex, activeColor);
  rgbLed.show();
  runningLightIndex = (runningLightIndex + 1) % RGB_LED_COUNT;
}

void handleRoot() {
  server.send(200, "text/plain",
              "ESP RGB LED control\nUse /red, /green, /blue, /white, /off, /status,\n"
              "or /run/red, /run/green, /run/blue, /run/white\n");
}

void handleRed() {
  setColor(255, 0, 0);
  server.send(200, "text/plain", "RGB LED RED\n");
}

void handleGreen() {
  setColor(0, 255, 0);
  server.send(200, "text/plain", "RGB LED GREEN\n");
}

void handleBlue() {
  setColor(0, 0, 255);
  server.send(200, "text/plain", "RGB LED BLUE\n");
}

void handleWhite() {
  setColor(255, 255, 255);
  server.send(200, "text/plain", "RGB LED WHITE\n");
}

void handleRunRed() {
  startRunningLight(255, 0, 0);
  server.send(200, "text/plain", "RUNNING LIGHT RED\n");
}

void handleRunGreen() {
  startRunningLight(0, 255, 0);
  server.send(200, "text/plain", "RUNNING LIGHT GREEN\n");
}

void handleRunBlue() {
  startRunningLight(0, 0, 255);
  server.send(200, "text/plain", "RUNNING LIGHT BLUE\n");
}

void handleRunWhite() {
  startRunningLight(255, 255, 255);
  server.send(200, "text/plain", "RUNNING LIGHT WHITE\n");
}

void handleOff() {
  setColor(0, 0, 0);
  server.send(200, "text/plain", "RGB LED OFF\n");
}

void handleStatus() {
  const uint32_t currentColor =
      runningLightEnabled ? activeColor : rgbLed.getPixelColor(0);
  char response[64];
  snprintf(response, sizeof(response), "%s #%06lX\n",
           runningLightEnabled ? "RUNNING" : "SOLID",
           static_cast<unsigned long>(currentColor & 0x00FFFFFF));
  server.send(200, "text/plain", response);
}

void connectToWifi() {
  const bool useStationMode = String(WIFI_SSID) != "YOUR_WIFI_NAME";

  if (!useStationMode) {
    WiFi.mode(WIFI_AP);
    WiFi.softAP(AP_SSID, AP_PASSWORD);
    Serial.print("Access point started. Connect to ");
    Serial.print(AP_SSID);
    Serial.print(" and open ");
    Serial.println(WiFi.softAPIP());
    return;
  }

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  Serial.print("Connecting to WiFi");
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println();
  Serial.print("Connected. Open this IP in your browser: ");
  Serial.println(WiFi.localIP());
}

}  // namespace

void setup() {
  Serial.begin(115200);
  rgbLed.begin();
  setColor(0, 0, 0);

  connectToWifi();

  server.on("/", handleRoot);
  server.on("/red", handleRed);
  server.on("/green", handleGreen);
  server.on("/blue", handleBlue);
  server.on("/white", handleWhite);
  server.on("/run/red", handleRunRed);
  server.on("/run/green", handleRunGreen);
  server.on("/run/blue", handleRunBlue);
  server.on("/run/white", handleRunWhite);
  server.on("/off", handleOff);
  server.on("/status", handleStatus);
  server.begin();

  Serial.println("HTTP server started.");
}

void loop() {
  server.handleClient();
  updateRunningLight();
}
