import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowRight, ReceiptText, ShieldCheck } from 'lucide-react-native';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const highlights = [
  { title: 'Track expenses', color: '#0078d4' },
  { title: 'Review approvals', color: '#1e88e5' },
  { title: 'Keep receipts organized', color: '#5aa9e6' },
];

export default function LandingScreen() {
  return (
    <SafeAreaView style={styles.page} edges={['top', 'bottom']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.content}>
          <View style={styles.brandRow}>
            <View style={styles.brandMark}>
              <ReceiptText size={22} color="#fff" strokeWidth={2.2} />
            </View>
            <Text style={styles.brandName}>ExpenseFlow</Text>
            <View style={styles.securePill}>
              <ShieldCheck size={14} color="#0078d4" />
              <Text style={styles.secureText}>SECURE</Text>
            </View>
          </View>

          <LinearGradient
            colors={['#003b71', '#0078d4', '#1e88e5']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.hero}
          >
            <View style={styles.glowOne} />
            <View style={styles.glowTwo} />
            <View style={styles.heroContent}>
              <View style={styles.eyebrow}>
                <View style={styles.eyebrowDot} />
                <Text style={styles.eyebrowText}>EXPENSES, MADE SIMPLE</Text>
              </View>
              <Text style={styles.heroTitle}>
                Your expenses,{'\n'}under control.
              </Text>
              <Text style={styles.heroDescription}>
                Keep every expense, receipt, and approval organized in one place.
              </Text>

              <View style={styles.previewCard}>
                <View style={styles.previewHeader}>
                  <View style={styles.previewIcon}>
                    <ReceiptText size={19} color="#0878c9" />
                  </View>
                  <View style={styles.previewHeading}>
                    <Text style={styles.previewTitle}>Expense overview</Text>
                    <Text style={styles.previewSubtitle}>Everything in one place</Text>
                  </View>
                  <View style={styles.readyBadge}>
                    <Text style={styles.readyBadgeText}>READY</Text>
                  </View>
                </View>
                <View style={styles.previewDivider} />
                {highlights.map((item) => (
                  <View key={item.title} style={styles.previewRow}>
                    <View style={[styles.previewDot, { backgroundColor: item.color }]} />
                    <Text style={styles.previewRowText}>{item.title}</Text>
                    <View style={styles.previewCheck}>
                      <Text style={styles.previewCheckText}>✓</Text>
                    </View>
                  </View>
                ))}
              </View>
            </View>
          </LinearGradient>

          <View style={styles.benefitCard}>
            <Text style={styles.benefitTitle}>Stay on top of every report</Text>
            <Text style={styles.benefitDescription}>
              Create expense reports, add line items, and follow their status with ease.
            </Text>
            <View style={styles.benefitFooter}>
              <View style={styles.benefitIcon}>
                <ShieldCheck size={18} color="#0878c9" />
              </View>
              <Text style={styles.benefitFooterText}>
                Your workspace is protected by secure sign-in
              </Text>
            </View>
          </View>

          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/login')}
            style={({ pressed }) => [
              styles.startButton,
              pressed && styles.startButtonPressed,
            ]}
          >
            <LinearGradient
              colors={['#0078d4', '#003b71']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.startButtonGradient}
            >
              <Text style={styles.startButtonText}>Get started</Text>
              <ArrowRight size={20} color="#fff" />
            </LinearGradient>
          </Pressable>
          <Text style={styles.footerText}>Sign in to continue to your workspace</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: '#e6f0fa',
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingVertical: 18,
  },
  content: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    paddingBottom: 16,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 18,
    paddingHorizontal: 2,
  },
  brandMark: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0878c9',
    marginRight: 10,
  },
  brandName: {
    flex: 1,
    color: '#17324d',
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: 0.1,
  },
  securePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: '#e6f0fa',
  },
  secureText: {
    marginLeft: 5,
    color: '#0078d4',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  hero: {
    overflow: 'hidden',
    borderRadius: 26,
    marginBottom: 14,
  },
  glowOne: {
    position: 'absolute',
    width: 240,
    height: 240,
    top: -105,
    right: -80,
    borderRadius: 120,
    backgroundColor: 'rgba(255,255,255,0.07)',
  },
  glowTwo: {
    position: 'absolute',
    width: 180,
    height: 180,
    bottom: 60,
    left: -120,
    borderRadius: 90,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  heroContent: {
    padding: 23,
  },
  eyebrow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  eyebrowDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#8bc5f0',
    marginRight: 8,
  },
  eyebrowText: {
    color: '#d9ecfb',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  heroTitle: {
    color: '#fff',
    fontSize: 34,
    lineHeight: 40,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  heroDescription: {
    maxWidth: 360,
    color: '#d3eaf5',
    fontSize: 14,
    lineHeight: 21,
    marginTop: 10,
    marginBottom: 22,
  },
  previewCard: {
    borderRadius: 17,
    padding: 15,
    backgroundColor: '#fff',
    shadowColor: '#001c38',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16,
    shadowRadius: 15,
    elevation: 5,
  },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  previewIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#eaf4fc',
    marginRight: 10,
  },
  previewHeading: {
    flex: 1,
  },
  previewTitle: {
    color: '#17324d',
    fontSize: 13,
    fontWeight: '800',
  },
  previewSubtitle: {
    color: '#7b8794',
    fontSize: 11,
    marginTop: 3,
  },
  readyBadge: {
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 5,
    backgroundColor: '#e6f0fa',
  },
  readyBadgeText: {
    color: '#0078d4',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  previewDivider: {
    height: 1,
    backgroundColor: '#edf1f5',
    marginVertical: 11,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
  },
  previewDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 9,
  },
  previewRowText: {
    flex: 1,
    color: '#344054',
    fontSize: 12,
    fontWeight: '600',
  },
  previewCheck: {
    width: 19,
    height: 19,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: '#e6f0fa',
  },
  previewCheckText: {
    color: '#0078d4',
    fontSize: 12,
    fontWeight: '800',
  },
  benefitCard: {
    borderRadius: 18,
    backgroundColor: '#fff',
    padding: 18,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e8eef4',
  },
  benefitTitle: {
    color: '#17324d',
    fontSize: 16,
    fontWeight: '800',
  },
  benefitDescription: {
    color: '#6f7f90',
    fontSize: 13,
    lineHeight: 19,
    marginTop: 6,
  },
  benefitFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
    paddingTop: 13,
    borderTopWidth: 1,
    borderTopColor: '#edf1f5',
  },
  benefitIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#eaf4fc',
    marginRight: 9,
  },
  benefitFooterText: {
    flex: 1,
    color: '#526579',
    fontSize: 11,
    fontWeight: '600',
  },
  startButton: {
    borderRadius: 15,
    overflow: 'hidden',
    shadowColor: '#0878c9',
    shadowOffset: { width: 0, height: 7 },
    shadowOpacity: 0.22,
    shadowRadius: 11,
    elevation: 4,
  },
  startButtonPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.99 }],
  },
  startButtonGradient: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  startButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '800',
    marginRight: 10,
  },
  footerText: {
    color: '#7b8794',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 12,
  },
});
