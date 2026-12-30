import React, { ReactNode } from 'react';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

interface NavigationHeaderProps {
  title: string;
  onBack?: () => void;
  onClose?: () => void;
  light?: boolean;
  showBack?: boolean;
  rightAction?: ReactNode;
}

export function NavigationHeader({
  title,
  onBack,
  onClose,
  light = false,
  showBack = true,
  rightAction,
}: NavigationHeaderProps) {
  const handleBack = onBack ?? (() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/expenses');
    }
  });

  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.safeArea, light && styles.lightSafeArea]}
    >
      <View style={[styles.container, light && styles.lightContainer]}>
        {showBack && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Go back"
            hitSlop={8}
            style={[styles.backButton, light && styles.lightBackButton]}
            onPress={handleBack}
          >
            <Ionicons
              name="arrow-back"
              size={24}
              color={light ? '#ffffff' : '#333333'}
            />
          </TouchableOpacity>
        )}
        <View
          pointerEvents="none"
          style={[styles.titleContainer, Boolean(rightAction) && styles.titleContainerWithAction]}
        >
          <Text
            style={[
              styles.title,
              Boolean(rightAction) && styles.titleWithAction,
              light && styles.lightTitle,
            ]}
            numberOfLines={1}
          >
            {title}
          </Text>
        </View>
        {rightAction ? <View style={styles.rightAction}>{rightAction}</View> : null}
        {onClose && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Close"
            hitSlop={8}
            style={[styles.closeButton, light && styles.lightCloseButton]}
            onPress={onClose}
          >
            <Ionicons
              name="close"
              size={24}
              color={light ? '#ffffff' : '#333333'}
            />
          </TouchableOpacity>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    backgroundColor: '#ffffff',
  },
  lightSafeArea: {
    backgroundColor: '#003b71',
  },
  container: {
    height: 56,
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#eeeeee',
  },
  lightContainer: {
    backgroundColor: '#003b71',
    borderBottomWidth: 0,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f0f6fc',
  },
  lightBackButton: {
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  closeButton: {
    width: 40,
    height: 40,
    marginLeft: 'auto',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f0f6fc',
  },
  lightCloseButton: {
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  titleContainer: {
    position: 'absolute',
    left: 56,
    right: 56,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  titleContainerWithAction: {
    left: 8,
    right: 128,
  },
  titleWithAction: {
    textAlign: 'left',
    fontSize: 21,
    fontWeight: '800',
    fontFamily: Platform.select({
      ios: 'AvenirNext-DemiBold',
      android: 'sans-serif-medium',
      default: 'Arial',
    }),
    letterSpacing: 0.15,
    color: '#17324d',
  },
  rightAction: {
    marginLeft: 'auto',
    zIndex: 1,
  },
  title: {
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '700',
    color: '#333333',
  },
  lightTitle: {
    color: '#ffffff',
  },
});
