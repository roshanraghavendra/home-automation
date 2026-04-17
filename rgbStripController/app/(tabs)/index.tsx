import { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  GestureResponderEvent,
  LayoutChangeEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';

const ESP_IP = '192.168.29.79';
const BASE_URL = `http://${ESP_IP}`;
const REQUEST_TIMEOUT_MS = 4500;

type Pattern = 'solid' | 'run' | 'blink' | 'wipe' | 'pulse' | 'rainbow';

type PaletteColor = {
  name: string;
  route: string;
  hex: string;
};

type SendOptions = {
  quiet?: boolean;
};

const COLORS: PaletteColor[] = [
  { name: 'Red', route: 'red', hex: '#ff2438' },
  { name: 'Green', route: 'green', hex: '#18c964' },
  { name: 'Blue', route: 'blue', hex: '#2f6bff' },
  { name: 'White', route: 'white', hex: '#f8fbff' },
  { name: 'Yellow', route: 'yellow', hex: '#ffd21f' },
  { name: 'Cyan', route: 'cyan', hex: '#16d5d5' },
  { name: 'Magenta', route: 'magenta', hex: '#ed45d0' },
  { name: 'Orange', route: 'orange', hex: '#ff7a1a' },
  { name: 'Purple', route: 'purple', hex: '#8a4dff' },
  { name: 'Pink', route: 'pink', hex: '#ff4f92' },
  { name: 'Lime', route: 'lime', hex: '#9be331' },
  { name: 'Warm', route: 'warmwhite', hex: '#ffc18a' },
];

const PATTERNS: { label: string; value: Pattern }[] = [
  { label: 'Solid', value: 'solid' },
  { label: 'Run', value: 'run' },
  { label: 'Blink', value: 'blink' },
  { label: 'Wipe', value: 'wipe' },
  { label: 'Pulse', value: 'pulse' },
  { label: 'Rainbow', value: 'rainbow' },
];

const BRIGHTNESS_LEVELS = [30, 80, 140, 200, 255];

function normalizeHex(value: string) {
  return value.replace(/[^0-9a-f]/gi, '').slice(0, 6).toUpperCase();
}

export default function HomeScreen() {
  const { height, width } = useWindowDimensions();
  const [selectedColor, setSelectedColor] = useState(COLORS[0]);
  const [pattern, setPattern] = useState<Pattern>('solid');
  const [brightness, setBrightness] = useState(180);
  const [customHex, setCustomHex] = useState('FF00AA');
  const [status, setStatus] = useState('Ready');
  const [isSending, setIsSending] = useState(false);
  const [lastCommand, setLastCommand] = useState<string | null>(null);
  const [brightnessControlWidth, setBrightnessControlWidth] = useState(1);
  const [isBrightnessDragging, setIsBrightnessDragging] = useState(false);
  const brightnessAnim = useRef(new Animated.Value(180)).current;
  const lastBrightnessSendAt = useRef(0);
  const lastBrightnessSentLevel = useRef(180);
  const pendingBrightness = useRef(180);
  const brightnessFrame = useRef<number | null>(null);

  const previewColor = useMemo(() => `#${normalizeHex(customHex).padEnd(6, '0')}`, [customHex]);
  const animatedSliderWidth = useMemo(
    () =>
      brightnessAnim.interpolate({
        inputRange: [1, 255],
        outputRange: [0, brightnessControlWidth],
      }),
    [brightnessAnim, brightnessControlWidth],
  );

  const sendRoute = useCallback(async (route: string, label: string, options?: SendOptions) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    if (!options?.quiet) {
      setIsSending(true);
      setStatus('Sending...');
    }

    try {
      const response = await fetch(`${BASE_URL}/${route}`, { signal: controller.signal });
      const text = await response.text();

      if (!response.ok) {
        throw new Error(text.trim() || `HTTP ${response.status}`);
      }

      if (!options?.quiet) {
        setLastCommand(label);
        setStatus(text.trim() || 'Done');
      }
    } catch (error) {
      const message =
        error instanceof Error && error.name === 'AbortError'
          ? `Timed out calling /${route}`
          : error instanceof Error
            ? error.message
            : 'Could not reach the controller';
      setStatus(`Offline: ${message}`);
    } finally {
      clearTimeout(timeout);
      if (!options?.quiet) {
        setIsSending(false);
      }
    }
  }, []);

  const applyPaletteColor = (color: PaletteColor) => {
    setSelectedColor(color);
    const route =
      pattern === 'rainbow'
        ? `rainbow/${brightness}`
        : `${pattern}/${color.route}/${brightness}`;
    sendRoute(route, `${pattern} ${color.name}`);
  };

  const applyPattern = (nextPattern: Pattern) => {
    setPattern(nextPattern);
    const route =
      nextPattern === 'rainbow'
        ? `rainbow/${brightness}`
        : `${nextPattern}/${selectedColor.route}/${brightness}`;
    sendRoute(route, nextPattern);
  };

  const applyBrightness = (level: number) => {
    setBrightnessVisual(level);
    sendBrightness(level);
  };

  const sendBrightness = (level: number, options?: SendOptions) => {
    const route =
      pattern === 'rainbow'
        ? `rainbow/${level}`
        : `${pattern}/${selectedColor.route}/${level}`;
    sendRoute(route, `${level} brightness`, options);
  };

  const updateBrightnessFromTouch = (event: GestureResponderEvent, shouldSend: boolean) => {
    const locationX = Math.max(0, Math.min(event.nativeEvent.locationX, brightnessControlWidth));
    const nextLevel = Math.max(
      1,
      Math.min(255, Math.round(1 + (locationX / brightnessControlWidth) * 254)),
    );

    setBrightnessVisual(nextLevel);

    if (shouldSend) {
      sendBrightness(nextLevel);
      lastBrightnessSendAt.current = Date.now();
      lastBrightnessSentLevel.current = nextLevel;
      return;
    }

    const now = Date.now();
    const levelDelta = Math.abs(nextLevel - lastBrightnessSentLevel.current);
    if (now - lastBrightnessSendAt.current > 220 && levelDelta >= 8) {
      sendBrightness(nextLevel, { quiet: true });
      lastBrightnessSendAt.current = now;
      lastBrightnessSentLevel.current = nextLevel;
    }
  };

  const setBrightnessVisual = (level: number) => {
    pendingBrightness.current = level;
    brightnessAnim.setValue(level);

    if (brightnessFrame.current !== null) {
      return;
    }

    brightnessFrame.current = requestAnimationFrame(() => {
      setBrightness(pendingBrightness.current);
      brightnessFrame.current = null;
    });
  };

  const handleBrightnessLayout = (event: LayoutChangeEvent) => {
    setBrightnessControlWidth(Math.max(1, event.nativeEvent.layout.width));
  };

  const applyCustomColor = () => {
    const hex = normalizeHex(customHex);

    if (hex.length !== 6) {
      setStatus('Enter a 6 digit hex color');
      return;
    }

    setCustomHex(hex);
    sendRoute(`${pattern}/hex/${hex}/${brightness}`, `#${hex}`);
  };

  const refreshStatus = () => {
    sendRoute('status', 'status');
  };

  const turnOff = () => {
    sendRoute('off', 'off');
  };

  const pageHeight = Math.max(420, height - 330);
  const pageWidth = Math.max(280, width - 40);

  return (
    <View style={styles.screen}>
      <View style={styles.content}>
      <View style={styles.header}>
        <View>
          <Text style={styles.kicker}>RGB Strip</Text>
          <Text style={styles.title}>Light Control</Text>
        </View>
        <View style={styles.connectionBadge}>
          <View style={styles.connectionDot} />
          <Text style={styles.connectionText}>{ESP_IP}</Text>
        </View>
      </View>

      <View style={[styles.preview, { backgroundColor: pattern === 'rainbow' ? '#2a8c82' : selectedColor.hex }]}>
        <Text style={styles.previewLabel}>{lastCommand ?? 'Choose a color'}</Text>
        <Text style={styles.previewValue}>
          {pattern.toUpperCase()} · {brightness}
        </Text>
      </View>

      <View style={styles.swipeHeader}>
        <Text style={styles.swipeTitle}>Swipe up</Text>
        <Text style={styles.swipeHint}>Colors · Patterns · Brightness · Custom · Status</Text>
      </View>

      <ScrollView
        decelerationRate="fast"
        disableIntervalMomentum
        pagingEnabled
        scrollEnabled={!isBrightnessDragging}
        showsVerticalScrollIndicator={false}
        snapToAlignment="start"
        snapToInterval={pageHeight}
        style={styles.pager}
        contentContainerStyle={styles.pagerContent}>
      <View style={[styles.page, { height: pageHeight, width: pageWidth }]}>
      <View style={styles.panel}>
        <View style={styles.rowBetween}>
          <Text style={styles.sectionTitle}>Colors</Text>
          <Pressable
            accessibilityRole="button"
            disabled={isSending}
            onPress={turnOff}
            style={({ pressed }) => [styles.offButton, pressed && styles.pressed]}>
            <Text style={styles.offButtonText}>Off</Text>
          </Pressable>
        </View>

        <View style={styles.colorGrid}>
          {COLORS.map((color) => {
            const isSelected = selectedColor.route === color.route && pattern !== 'rainbow';
            return (
              <Pressable
                accessibilityRole="button"
                disabled={isSending}
                key={color.route}
                onPress={() => applyPaletteColor(color)}
                style={({ pressed }) => [
                  styles.colorTile,
                  isSelected && styles.colorTileSelected,
                  pressed && styles.pressed,
                ]}>
                <View style={[styles.swatch, { backgroundColor: color.hex }]} />
                <Text style={styles.colorName}>{color.name}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      </View>

      <View style={[styles.page, { height: pageHeight, width: pageWidth }]}>
      <View style={styles.panel}>
        <Text style={styles.sectionTitle}>Patterns</Text>
        <View style={styles.chipGrid}>
          {PATTERNS.map((item) => (
            <Pressable
              accessibilityRole="button"
              disabled={isSending}
              key={item.value}
              onPress={() => applyPattern(item.value)}
              style={({ pressed }) => [
                styles.chip,
                pattern === item.value && styles.chipActive,
                pressed && styles.pressed,
              ]}>
              <Text style={[styles.chipText, pattern === item.value && styles.chipTextActive]}>
                {item.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
      </View>

      <View style={[styles.page, { height: pageHeight, width: pageWidth }]}>
      <View style={styles.panel}>
        <View style={styles.brightnessHeader}>
          <View>
            <Text style={styles.sectionTitle}>Brightness</Text>
            <Text style={styles.sectionHint}>Slide across the light bar</Text>
          </View>
          <Text style={styles.brightnessValue}>{brightness}</Text>
        </View>

        <View style={styles.brightnessDial}>
          <View style={styles.sunIcon}>
            <View style={styles.sunCore} />
          </View>
          <View
            onLayout={handleBrightnessLayout}
            onMoveShouldSetResponder={() => true}
            onMoveShouldSetResponderCapture={() => true}
            onResponderGrant={(event) => {
              setIsBrightnessDragging(true);
              updateBrightnessFromTouch(event, false);
            }}
            onResponderMove={(event) => updateBrightnessFromTouch(event, false)}
            onResponderRelease={(event) => {
              updateBrightnessFromTouch(event, true);
              setIsBrightnessDragging(false);
            }}
            onResponderTerminate={() => setIsBrightnessDragging(false)}
            onResponderTerminationRequest={() => false}
            onStartShouldSetResponder={() => true}
            onStartShouldSetResponderCapture={() => true}
            style={styles.brightnessSlider}>
            <Animated.View style={[styles.brightnessSliderFill, { width: animatedSliderWidth }]} />
            <View
              pointerEvents="none"
              style={[
                styles.brightnessThumb,
                { left: `${Math.max(0, Math.min(100, (brightness / 255) * 100))}%` },
              ]}
            />
          </View>
          <View style={styles.brightnessLabels}>
            <Text style={styles.scaleText}>Dim</Text>
            <Text style={styles.torchPercent}>{Math.round((brightness / 255) * 100)}%</Text>
            <Text style={styles.scaleText}>Bright</Text>
          </View>
        </View>

        <View style={styles.brightnessTrack}>
          {BRIGHTNESS_LEVELS.map((level) => (
            <Pressable
              accessibilityRole="button"
              disabled={isSending}
              key={level}
              onPress={() => applyBrightness(level)}
              style={({ pressed }) => [
                styles.brightnessButton,
                brightness === level && styles.brightnessButtonActive,
                pressed && styles.pressed,
              ]}>
              <Text
                style={[
                  styles.brightnessText,
                  brightness === level && styles.brightnessTextActive,
                ]}>
                {level}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
      </View>

      <View style={[styles.page, { height: pageHeight, width: pageWidth }]}>
      <View style={styles.panel}>
        <Text style={styles.sectionTitle}>Custom Color</Text>
        <View style={styles.customRow}>
          <View style={[styles.customPreview, { backgroundColor: previewColor }]} />
          <TextInput
            autoCapitalize="characters"
            autoCorrect={false}
            editable={!isSending}
            maxLength={6}
            onChangeText={(value) => setCustomHex(normalizeHex(value))}
            placeholder="FF00AA"
            placeholderTextColor="#75828d"
            style={styles.input}
            value={customHex}
          />
          <Pressable
            accessibilityRole="button"
            disabled={isSending}
            onPress={applyCustomColor}
            style={({ pressed }) => [styles.applyButton, pressed && styles.pressed]}>
            <Text style={styles.applyButtonText}>Apply</Text>
          </Pressable>
        </View>
      </View>
      </View>

      <View style={[styles.page, { height: pageHeight, width: pageWidth }]}>
      <View style={styles.statusPanel}>
        <View style={styles.statusHeader}>
          <Text style={styles.statusTitle}>Controller</Text>
          {isSending ? <ActivityIndicator color="#f8fbff" /> : null}
        </View>
        <Text style={styles.statusText}>{status}</Text>
        <Pressable
          accessibilityRole="button"
          disabled={isSending}
          onPress={refreshStatus}
          style={({ pressed }) => [styles.statusButton, pressed && styles.pressed]}>
          <Text style={styles.statusButtonText}>Refresh Status</Text>
        </Pressable>
      </View>
      </View>
      </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: '#101414',
    flex: 1,
  },
  content: {
    flex: 1,
    gap: 16,
    padding: 20,
    paddingBottom: 24,
    paddingTop: 64,
  },
  header: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  kicker: {
    color: '#8ed1c6',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0,
    textTransform: 'uppercase',
  },
  title: {
    color: '#f8fbff',
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: 0,
    marginTop: 4,
  },
  connectionBadge: {
    alignItems: 'center',
    backgroundColor: '#1c2424',
    borderColor: '#2f3d3d',
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  connectionDot: {
    backgroundColor: '#2ee59d',
    borderRadius: 5,
    height: 10,
    width: 10,
  },
  connectionText: {
    color: '#cfe1df',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0,
  },
  preview: {
    borderRadius: 8,
    minHeight: 154,
    justifyContent: 'flex-end',
    overflow: 'hidden',
    padding: 18,
  },
  previewLabel: {
    color: '#ffffff',
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: 0,
    textShadowColor: 'rgba(0,0,0,0.35)',
    textShadowOffset: { height: 1, width: 0 },
    textShadowRadius: 8,
  },
  previewValue: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0,
    marginTop: 6,
    textShadowColor: 'rgba(0,0,0,0.35)',
    textShadowOffset: { height: 1, width: 0 },
    textShadowRadius: 8,
  },
  swipeHeader: {
    gap: 4,
  },
  swipeTitle: {
    color: '#f8fbff',
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 0,
  },
  swipeHint: {
    color: '#9bb4b1',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0,
  },
  pager: {
    flex: 1,
  },
  pagerContent: {
    alignItems: 'center',
  },
  page: {
    paddingBottom: 14,
  },
  panel: {
    backgroundColor: '#172020',
    borderColor: '#293737',
    borderRadius: 8,
    borderWidth: 1,
    flex: 1,
    padding: 14,
  },
  rowBetween: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  sectionTitle: {
    color: '#f8fbff',
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 0,
  },
  sectionHint: {
    color: '#9bb4b1',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0,
    marginTop: 4,
  },
  offButton: {
    backgroundColor: '#f05252',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 9,
  },
  offButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0,
  },
  colorGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 14,
  },
  colorTile: {
    alignItems: 'center',
    backgroundColor: '#202b2b',
    borderColor: '#334444',
    borderRadius: 8,
    borderWidth: 1,
    gap: 8,
    minHeight: 82,
    padding: 10,
    width: '30.8%',
  },
  colorTileSelected: {
    borderColor: '#f8fbff',
    borderWidth: 2,
  },
  swatch: {
    borderColor: 'rgba(255,255,255,0.4)',
    borderRadius: 8,
    borderWidth: 1,
    height: 34,
    width: 48,
  },
  colorName: {
    color: '#dce8e7',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0,
  },
  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 14,
  },
  chip: {
    backgroundColor: '#202b2b',
    borderColor: '#334444',
    borderRadius: 8,
    borderWidth: 1,
    minWidth: 92,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  chipActive: {
    backgroundColor: '#d7fff6',
    borderColor: '#d7fff6',
  },
  chipText: {
    color: '#dce8e7',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0,
    textAlign: 'center',
  },
  chipTextActive: {
    color: '#10201d',
  },
  brightnessHeader: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  brightnessValue: {
    color: '#d7fff6',
    fontSize: 34,
    fontWeight: '900',
    letterSpacing: 0,
  },
  brightnessDial: {
    alignItems: 'center',
    gap: 16,
    marginTop: 24,
  },
  sunIcon: {
    alignItems: 'center',
    backgroundColor: '#d7fff6',
    borderColor: 'rgba(255,255,255,0.65)',
    borderRadius: 48,
    borderWidth: 2,
    height: 96,
    justifyContent: 'center',
    width: 96,
  },
  sunCore: {
    backgroundColor: '#101414',
    borderRadius: 24,
    height: 48,
    width: 48,
  },
  brightnessSlider: {
    backgroundColor: '#0d1111',
    borderColor: '#344747',
    borderRadius: 8,
    borderWidth: 1,
    height: 62,
    justifyContent: 'center',
    overflow: 'hidden',
    width: '100%',
  },
  brightnessSliderFill: {
    backgroundColor: '#d7fff6',
    bottom: 0,
    left: 0,
    position: 'absolute',
    top: 0,
  },
  brightnessThumb: {
    backgroundColor: '#ffffff',
    borderColor: '#101414',
    borderRadius: 8,
    borderWidth: 2,
    height: 48,
    marginLeft: -12,
    position: 'absolute',
    width: 24,
  },
  torchPercent: {
    backgroundColor: 'rgba(13, 17, 17, 0.72)',
    borderColor: 'rgba(255,255,255,0.2)',
    borderRadius: 8,
    borderWidth: 1,
    color: '#f8fbff',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 0,
    overflow: 'hidden',
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  brightnessLabels: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
  },
  scaleText: {
    color: '#9bb4b1',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0,
  },
  brightnessTrack: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 18,
  },
  brightnessButton: {
    alignItems: 'center',
    backgroundColor: '#202b2b',
    borderColor: '#334444',
    borderRadius: 8,
    borderWidth: 1,
    flex: 1,
    minHeight: 48,
    justifyContent: 'center',
  },
  brightnessButtonActive: {
    backgroundColor: '#8ed1c6',
    borderColor: '#8ed1c6',
  },
  brightnessText: {
    color: '#dce8e7',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0,
  },
  brightnessTextActive: {
    color: '#10201d',
  },
  customRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  customPreview: {
    borderColor: 'rgba(255,255,255,0.4)',
    borderRadius: 8,
    borderWidth: 1,
    height: 46,
    width: 46,
  },
  input: {
    backgroundColor: '#202b2b',
    borderColor: '#334444',
    borderRadius: 8,
    borderWidth: 1,
    color: '#f8fbff',
    flex: 1,
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 0,
    minHeight: 48,
    paddingHorizontal: 12,
  },
  applyButton: {
    backgroundColor: '#8ed1c6',
    borderRadius: 8,
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  applyButtonText: {
    color: '#10201d',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 0,
  },
  statusPanel: {
    backgroundColor: '#202b2b',
    borderColor: '#385050',
    borderRadius: 8,
    borderWidth: 1,
    gap: 12,
    padding: 16,
  },
  statusHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  statusTitle: {
    color: '#f8fbff',
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 0,
  },
  statusText: {
    color: '#cfe1df',
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 0,
    lineHeight: 20,
  },
  statusButton: {
    alignItems: 'center',
    backgroundColor: '#101414',
    borderColor: '#385050',
    borderRadius: 8,
    borderWidth: 1,
    minHeight: 48,
    justifyContent: 'center',
  },
  statusButtonText: {
    color: '#f8fbff',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0,
  },
  pressed: {
    opacity: 0.72,
  },
});
