import { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { setAuthItemAsync } from '@/utils/auth/authStorage';
import { showValidationMessage } from '@/utils/expense/showValidationMessage';
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  ReceiptText,
  ShieldCheck,
} from 'lucide-react-native';

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [loginError, setLoginError] = useState('');

  const handleBackToLanding = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace('/');
  };

  const handleLogin = async () => {
    const normalizedEmail = email.trim();
    setLoginError('');

    if (!normalizedEmail || !password) {
      showValidationMessage('Please enter both your email and password.');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      showValidationMessage('Please enter a valid email address.');
      return;
    }

    setIsLoading(true);

    try {
      const response = await fetch(
        'https://qmswebapi-uat-fne9cuc8hkg9grep.northcentralus-01.azurewebsites.net/api/Account/LogIn',
        {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            UserName: normalizedEmail,
            Password: password,
            RememberMe: rememberMe,
          }),
        }
      );

      const result = await response.json().catch(() => null);
      const accessToken =
        result?.data?.access_token ??
        result?.Data?.access_token ??
        result?.access_token ??
        result?.AccessToken;
      const succeeded = result?.Success === true || String(result?.Success).toLowerCase() === 'true';

      if (!response.ok || !succeeded || !accessToken) {
        const serverMessage =
          typeof (result?.Message ?? result?.message ?? result?.Error ?? result?.error) === 'string'
            ? (result.Message ?? result.message ?? result.Error ?? result.error)
            : '';
        const emailIsIncorrect = /(?:email|user\s*name|username).*(?:invalid|incorrect|wrong)|(?:invalid|incorrect|wrong).*(?:email|user\s*name|username)/i.test(serverMessage);
        const passwordIsIncorrect = /password.*(?:invalid|incorrect|wrong|mismatch|not match)|(?:invalid|incorrect|wrong|mismatch|not match).*password/i.test(serverMessage);
        const genericCredentialFailure = /invalid credentials|incorrect credentials|email or password|username or password|invalid login|login failed|authentication failed/i.test(serverMessage);
        const message = emailIsIncorrect
          ? 'Email address is incorrect.'
          : passwordIsIncorrect || genericCredentialFailure
            ? 'Password is incorrect.'
            : 'Email or password is incorrect.';
        setLoginError(message);
        showValidationMessage(message);
        return;
      }

      await setAuthItemAsync(
        'expense_auth',
        JSON.stringify({
          token: accessToken,
          user: result?.data ?? result?.Data ?? result,
          rememberMe,
        })
      );

      router.replace('/expenses');
    } catch (error) {
      setLoginError(
        error instanceof Error ? error.message : 'Unable to connect to the login service.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.keyboardView}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.shell}>
            <Pressable
              onPress={handleBackToLanding}
              style={({ pressed }) => [
                styles.backButton,
                pressed && styles.backButtonPressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel="Back to landing page"
            >
              <ArrowLeft size={18} color="#0878c9" />
              <Text style={styles.backButtonText}>Back</Text>
            </Pressable>

            <View style={styles.brandRow}>
              <View style={styles.logoMark}>
                <ReceiptText size={26} color="#ffffff" strokeWidth={2.2} />
              </View>
              <Text style={styles.brandName}>ExpenseFlow</Text>
            </View>

            <View style={styles.formCard}>
              <Text style={styles.welcomeTitle}>Welcome back</Text>
              <Text style={styles.welcomeSubtitle}>Sign in to continue to your workspace</Text>

              <Text style={styles.inputLabel}>Email address</Text>
              <View style={styles.inputContainer}>
                <Mail size={20} color="#7a8699" />
                <TextInput
                  value={email}
                  onChangeText={(value) => {
                    setEmail(value);
                    setLoginError('');
                  }}
                  placeholder="name@company.com"
                  placeholderTextColor="#a6afbd"
                  style={styles.input}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoComplete="email"
                  textContentType="emailAddress"
                />
              </View>

              <Text style={styles.inputLabel}>Password</Text>
              <View style={styles.inputContainer}>
                <LockKeyhole size={20} color="#7a8699" />
                <TextInput
                  value={password}
                  onChangeText={(value) => {
                    setPassword(value);
                    setLoginError('');
                  }}
                  placeholder="Enter your password"
                  placeholderTextColor="#a6afbd"
                  style={styles.input}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoComplete="password"
                  textContentType="password"
                />
                <Pressable
                  onPress={() => setShowPassword((visible) => !visible)}
                  accessibilityRole="button"
                  accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                  style={styles.eyeButton}
                >
                  {showPassword ? (
                    <EyeOff size={20} color="#7a8699" />
                  ) : (
                    <Eye size={20} color="#7a8699" />
                  )}
                </Pressable>
              </View>

              {!!loginError && <Text accessibilityRole="alert" style={styles.loginError}>{loginError}</Text>}

              <View style={styles.optionsRow}>
                <Pressable
                  onPress={() => setRememberMe((remember) => !remember)}
                  style={styles.rememberRow}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: rememberMe }}
                >
                  <View style={[styles.checkbox, rememberMe && styles.checkboxChecked]}>
                    {rememberMe && <Text style={styles.checkMark}>✓</Text>}
                  </View>
                  <Text style={styles.rememberText}>Remember me</Text>
                </Pressable>
                <Pressable onPress={() => Alert.alert('Password reset', 'Contact your administrator to reset your password.')}>
                  <Text style={styles.forgotText}>Forgot password?</Text>
                </Pressable>
              </View>

              <Pressable
                onPress={handleLogin}
                disabled={isLoading}
                style={({ pressed }) => [
                  styles.loginButton,
                  pressed && styles.loginButtonPressed,
                  isLoading && styles.loginButtonDisabled,
                ]}
              >
                {isLoading ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <>
                    <Text style={styles.loginButtonText}>Sign in</Text>
                    <ArrowRight size={20} color="#ffffff" />
                  </>
                )}
              </Pressable>

              <View style={styles.securityRow}>
                <ShieldCheck size={16} color="#4b6b8a" />
                <Text style={styles.securityText}>Protected by secure authentication</Text>
              </View>
            </View>
          </View>
        </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  keyboardView: {
    flex: 1,
    backgroundColor: '#e6f0fa',
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 32,
  },
  shell: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 14,
    borderRadius: 10,
    backgroundColor: '#e6f0fa',
  },
  backButtonPressed: {
    opacity: 0.75,
  },
  backButtonText: {
    marginLeft: 6,
    color: '#0878c9',
    fontSize: 13,
    fontWeight: '700',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 22,
  },
  logoMark: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: '#0078d4',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
    shadowColor: '#0078d4',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.22,
    shadowRadius: 14,
    elevation: 5,
  },
  brandName: {
    fontSize: 21,
    fontWeight: '800',
    color: '#17324d',
  },
  formCard: {
    borderRadius: 16,
    backgroundColor: '#ffffff',
    paddingHorizontal: 22,
    paddingVertical: 28,
    borderWidth: 0,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  welcomeTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: '#17324d',
  },
  welcomeSubtitle: {
    marginTop: 5,
    marginBottom: 22,
    color: '#7a8699',
    fontSize: 14,
  },
  inputLabel: {
    marginBottom: 8,
    color: '#344054',
    fontSize: 14,
    fontWeight: '700',
  },
  inputContainer: {
    height: 54,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#dfe6ef',
    backgroundColor: '#fbfcfe',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    marginBottom: 16,
  },
  input: {
    flex: 1,
    height: '100%',
    marginLeft: 10,
    color: '#333333',
    fontSize: 15,
  },
  eyeButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: -2,
    marginBottom: 20,
  },
  rememberRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: '#c6cfda',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  checkboxChecked: {
    borderColor: '#0078d4',
    backgroundColor: '#0078d4',
  },
  checkMark: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
  },
  rememberText: {
    color: '#5c6b7e',
    fontSize: 13,
  },
  forgotText: {
    color: '#0078d4',
    fontSize: 13,
    fontWeight: '700',
  },
  loginError: {
    color: '#b42318',
    fontSize: 13,
    fontWeight: '600',
    marginTop: -4,
    marginBottom: 14,
  },
  loginButton: {
    height: 56,
    borderRadius: 14,
    backgroundColor: '#0078d4',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0078d4',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.24,
    shadowRadius: 14,
    elevation: 5,
  },
  loginButtonPressed: {
    opacity: 0.88,
    transform: [{ scale: 0.995 }],
  },
  loginButtonDisabled: {
    opacity: 0.65,
  },
  loginButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
    marginRight: 9,
  },
  securityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 18,
  },
  securityText: {
    marginLeft: 7,
    color: '#7a8699',
    fontSize: 12,
  },
});
