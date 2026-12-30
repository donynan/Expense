import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFrameworkReady } from '@/hooks/app/useFrameworkReady';
import { ValidationAlertHost } from '@/components/common/ValidationAlertHost';

export default function AppRootLayout() {
  useFrameworkReady();

  return (
    <>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="+not-found" />
      </Stack>
      <ValidationAlertHost />
      <StatusBar style="auto" />
    </>
  );
}
















































