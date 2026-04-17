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
constexpr uint8_t DEFAULT_BRIGHTNESS = 255;
constexpr uint32_t FAST_PATTERN_INTERVAL_MS = 35;
constexpr uint32_t RUNNING_LIGHT_INTERVAL_MS = 75;
constexpr uint32_t BLINK_INTERVAL_MS = 500;

enum class PatternMode {
  Solid,
  Run,
  Blink,
  Wipe,
  Pulse,
  Rainbow,
};

struct ColorDef {
  const char* name;
  uint8_t red;
  uint8_t green;
  uint8_t blue;
};

constexpr ColorDef COLORS[] = {
    {"red", 255, 0, 0},        {"green", 0, 255, 0},
    {"blue", 0, 0, 255},       {"white", 255, 255, 255},
    {"yellow", 255, 255, 0},   {"cyan", 0, 255, 255},
    {"magenta", 255, 0, 255},  {"orange", 255, 80, 0},
    {"purple", 128, 0, 255},   {"pink", 255, 40, 120},
    {"lime", 120, 255, 0},     {"teal", 0, 128, 128},
    {"violet", 180, 0, 255},   {"indigo", 75, 0, 130},
    {"amber", 255, 120, 0},    {"warmwhite", 255, 180, 120},
    {"coolwhite", 180, 220, 255},
};

WebServer server(80);
Adafruit_NeoPixel rgbLed(RGB_LED_COUNT, RGB_LED_PIN, NEO_GRB + NEO_KHZ800);

PatternMode activePattern = PatternMode::Solid;
uint8_t activeRed = 0;
uint8_t activeGreen = 0;
uint8_t activeBlue = 0;
uint8_t activeBrightness = DEFAULT_BRIGHTNESS;
uint16_t patternIndex = 0;
uint32_t lastPatternUpdateMs = 0;
bool blinkOn = false;

uint32_t activeColor() {
  return rgbLed.Color(activeRed, activeGreen, activeBlue);
}

const char* patternName(PatternMode pattern) {
  switch (pattern) {
    case PatternMode::Solid:
      return "solid";
    case PatternMode::Run:
      return "run";
    case PatternMode::Blink:
      return "blink";
    case PatternMode::Wipe:
      return "wipe";
    case PatternMode::Pulse:
      return "pulse";
    case PatternMode::Rainbow:
      return "rainbow";
  }

  return "unknown";
}

bool parsePattern(const String& name, PatternMode& pattern) {
  if (name == "solid") {
    pattern = PatternMode::Solid;
  } else if (name == "run" || name == "running" || name == "chase") {
    pattern = PatternMode::Run;
  } else if (name == "blink" || name == "flash") {
    pattern = PatternMode::Blink;
  } else if (name == "wipe") {
    pattern = PatternMode::Wipe;
  } else if (name == "pulse" || name == "breath" || name == "breathe") {
    pattern = PatternMode::Pulse;
  } else if (name == "rainbow") {
    pattern = PatternMode::Rainbow;
  } else {
    return false;
  }

  return true;
}

bool parseColorName(const String& name, uint8_t& red, uint8_t& green,
                    uint8_t& blue) {
  for (const ColorDef& color : COLORS) {
    if (name == color.name) {
      red = color.red;
      green = color.green;
      blue = color.blue;
      return true;
    }
  }

  if (name == "off" || name == "black") {
    red = 0;
    green = 0;
    blue = 0;
    return true;
  }

  return false;
}

bool isHexDigit(char value) {
  return (value >= '0' && value <= '9') || (value >= 'a' && value <= 'f') ||
         (value >= 'A' && value <= 'F');
}

bool parseHexColor(String value, uint8_t& red, uint8_t& green, uint8_t& blue) {
  if (value.startsWith("#")) {
    value.remove(0, 1);
  }

  if (value.length() != 6) {
    return false;
  }

  for (uint8_t i = 0; i < value.length(); ++i) {
    if (!isHexDigit(value[i])) {
      return false;
    }
  }

  const uint32_t rgb = strtoul(value.c_str(), nullptr, 16);
  red = (rgb >> 16) & 0xFF;
  green = (rgb >> 8) & 0xFF;
  blue = rgb & 0xFF;
  return true;
}

bool parseBrightness(const String& value, uint8_t& brightness) {
  if (value.length() == 0) {
    return false;
  }

  for (uint8_t i = 0; i < value.length(); ++i) {
    if (!isDigit(value[i])) {
      return false;
    }
  }

  const int parsed = value.toInt();
  if (parsed < 0 || parsed > 255) {
    return false;
  }

  brightness = parsed;
  return true;
}

void fillStrip(uint32_t color) {
  for (uint16_t i = 0; i < RGB_LED_COUNT; ++i) {
    rgbLed.setPixelColor(i, color);
  }
}

uint32_t scaledActiveColor(uint8_t level) {
  return rgbLed.Color((static_cast<uint16_t>(activeRed) * level) / 255,
                      (static_cast<uint16_t>(activeGreen) * level) / 255,
                      (static_cast<uint16_t>(activeBlue) * level) / 255);
}

void showSolidColor() {
  fillStrip(activeColor());
  rgbLed.show();
}

void startPattern(PatternMode pattern, uint8_t red, uint8_t green, uint8_t blue,
                  uint8_t brightness) {
  activePattern = pattern;
  activeRed = red;
  activeGreen = green;
  activeBlue = blue;
  activeBrightness = brightness;
  patternIndex = 0;
  lastPatternUpdateMs = 0;
  blinkOn = false;

  rgbLed.setBrightness(activeBrightness);
  fillStrip(0);

  if (activePattern == PatternMode::Solid) {
    showSolidColor();
  } else {
    rgbLed.show();
  }
}

bool patternIntervalReady(uint32_t intervalMs) {
  const uint32_t now = millis();
  if (now - lastPatternUpdateMs < intervalMs) {
    return false;
  }

  lastPatternUpdateMs = now;
  return true;
}

void updateRunPattern() {
  if (!patternIntervalReady(RUNNING_LIGHT_INTERVAL_MS)) {
    return;
  }

  fillStrip(0);
  rgbLed.setPixelColor(patternIndex, activeColor());
  rgbLed.show();
  patternIndex = (patternIndex + 1) % RGB_LED_COUNT;
}

void updateBlinkPattern() {
  if (!patternIntervalReady(BLINK_INTERVAL_MS)) {
    return;
  }

  blinkOn = !blinkOn;
  fillStrip(blinkOn ? activeColor() : 0);
  rgbLed.show();
}

void updateWipePattern() {
  if (!patternIntervalReady(RUNNING_LIGHT_INTERVAL_MS)) {
    return;
  }

  fillStrip(0);
  for (uint16_t i = 0; i <= patternIndex && i < RGB_LED_COUNT; ++i) {
    rgbLed.setPixelColor(i, activeColor());
  }
  rgbLed.show();
  patternIndex = (patternIndex + 1) % RGB_LED_COUNT;
}

void updatePulsePattern() {
  if (!patternIntervalReady(FAST_PATTERN_INTERVAL_MS)) {
    return;
  }

  const uint16_t phase = patternIndex % 510;
  const uint8_t level = phase <= 255 ? phase : 510 - phase;
  fillStrip(scaledActiveColor(level));
  rgbLed.show();
  patternIndex = (patternIndex + 6) % 510;
}

void updateRainbowPattern() {
  if (!patternIntervalReady(FAST_PATTERN_INTERVAL_MS)) {
    return;
  }

  for (uint16_t i = 0; i < RGB_LED_COUNT; ++i) {
    const uint16_t hue =
        patternIndex + (static_cast<uint32_t>(i) * 65535 / RGB_LED_COUNT);
    rgbLed.setPixelColor(i, rgbLed.ColorHSV(hue));
  }
  rgbLed.show();
  patternIndex += 256;
}

void updatePattern() {
  switch (activePattern) {
    case PatternMode::Solid:
      return;
    case PatternMode::Run:
      updateRunPattern();
      return;
    case PatternMode::Blink:
      updateBlinkPattern();
      return;
    case PatternMode::Wipe:
      updateWipePattern();
      return;
    case PatternMode::Pulse:
      updatePulsePattern();
      return;
    case PatternMode::Rainbow:
      updateRainbowPattern();
      return;
  }
}

void sendPatternResponse() {
  char response[96];
  snprintf(response, sizeof(response), "%s #%02X%02X%02X brightness %u\n",
           patternName(activePattern), activeRed, activeGreen, activeBlue,
           activeBrightness);
  server.send(200, "text/plain", response);
}

void handleRoot() {
  server.send(
      200, "text/plain",
      "ESP RGB LED control\n"
      "Colors: /red, /green, /blue, /white, /yellow, /cyan, /magenta,\n"
      "        /orange, /purple, /pink, /lime, /teal, /violet, /indigo,\n"
      "        /amber, /warmwhite, /coolwhite, /off\n"
      "Patterns: /solid/red, /run/red, /blink/red, /wipe/red, /pulse/red,\n"
      "          /rainbow\n"
      "Brightness: add /0-255 at the end, like /red/80, /run/purple/120,\n"
      "            or /rainbow/50\n"
      "Custom color: /hex/FF00AA or /run/hex/FF00AA/100\n"
      "Status: /status\n");
}

void handleStatus() {
  sendPatternResponse();
}

void handleRequest() {
  String path = server.uri();
  path.toLowerCase();

  if (path == "/off") {
    startPattern(PatternMode::Solid, 0, 0, 0, activeBrightness);
    sendPatternResponse();
    return;
  }

  while (path.startsWith("/")) {
    path.remove(0, 1);
  }
  while (path.endsWith("/")) {
    path.remove(path.length() - 1);
  }

  String parts[4];
  uint8_t partCount = 0;
  while (path.length() > 0 && partCount < 4) {
    const int slashIndex = path.indexOf('/');
    if (slashIndex < 0) {
      parts[partCount++] = path;
      break;
    }

    parts[partCount++] = path.substring(0, slashIndex);
    path.remove(0, slashIndex + 1);
  }

  PatternMode pattern = PatternMode::Solid;
  uint8_t index = 0;
  if (partCount > 0 && parsePattern(parts[0], pattern)) {
    index = 1;
  }

  uint8_t brightness = activeBrightness;
  if (partCount > index) {
    uint8_t parsedBrightness = brightness;
    if (parseBrightness(parts[partCount - 1], parsedBrightness)) {
      brightness = parsedBrightness;
      --partCount;
    }
  }

  uint8_t red = activeRed;
  uint8_t green = activeGreen;
  uint8_t blue = activeBlue;

  if (pattern == PatternMode::Rainbow && index >= partCount) {
    red = 255;
    green = 255;
    blue = 255;
  } else if (partCount > index && parts[index] == "hex" &&
             partCount > index + 1) {
    if (!parseHexColor(parts[index + 1], red, green, blue)) {
      server.send(400, "text/plain", "Invalid hex color. Use RRGGBB.\n");
      return;
    }
  } else if (partCount > index) {
    if (!parseColorName(parts[index], red, green, blue)) {
      server.send(404, "text/plain", "Unknown color or pattern.\n");
      return;
    }
  } else {
    server.send(404, "text/plain", "Missing color.\n");
    return;
  }

  startPattern(pattern, red, green, blue, brightness);
  sendPatternResponse();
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
  startPattern(PatternMode::Solid, 0, 0, 0, DEFAULT_BRIGHTNESS);

  connectToWifi();

  server.on("/", handleRoot);
  server.on("/status", handleStatus);
  server.onNotFound(handleRequest);
  server.begin();

  Serial.println("HTTP server started.");
}

void loop() {
  server.handleClient();
  updatePattern();
}
