import { ScrollView, StyleSheet, Text, View } from 'react-native';

const ESP_IP = '192.168.29.79';

export default function SetupScreen() {
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.kicker}>Setup</Text>
      <Text style={styles.title}>Local Controller</Text>

      <View style={styles.panel}>
        <Text style={styles.sectionTitle}>ESP address</Text>
        <Text style={styles.address}>http://{ESP_IP}</Text>
        <Text style={styles.body}>
          Your phone and ESP32 must be connected to the same Wi-Fi network.
        </Text>
      </View>

      <View style={styles.panel}>
        <Text style={styles.sectionTitle}>Available routes</Text>
        <Text style={styles.route}>/red/180</Text>
        <Text style={styles.route}>/run/purple/120</Text>
        <Text style={styles.route}>/pulse/hex/FF00AA/200</Text>
        <Text style={styles.route}>/rainbow/80</Text>
        <Text style={styles.route}>/status</Text>
      </View>

      <View style={styles.panel}>
        <Text style={styles.sectionTitle}>When controls fail</Text>
        <Text style={styles.body}>
          Check that the ESP32 serial monitor shows the same IP address, then reload this app.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: '#101414',
    flex: 1,
  },
  content: {
    gap: 16,
    padding: 20,
    paddingBottom: 40,
    paddingTop: 64,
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
  },
  panel: {
    backgroundColor: '#172020',
    borderColor: '#293737',
    borderRadius: 8,
    borderWidth: 1,
    gap: 10,
    padding: 16,
  },
  sectionTitle: {
    color: '#f8fbff',
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 0,
  },
  address: {
    color: '#d7fff6',
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: 0,
  },
  body: {
    color: '#cfe1df',
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: 0,
    lineHeight: 22,
  },
  route: {
    backgroundColor: '#202b2b',
    borderRadius: 8,
    color: '#dce8e7',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
});
