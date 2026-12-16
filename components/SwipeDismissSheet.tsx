import React, { useMemo, useRef } from 'react';
import {
  Animated,
  Dimensions,
  PanResponder,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

interface SwipeDismissSheetProps {
  children: React.ReactNode;
  disabled?: boolean;
  onDismiss: () => void;
  style?: StyleProp<ViewStyle>;
}

export function SwipeDismissSheet({
  children,
  disabled = false,
  onDismiss,
  style,
}: SwipeDismissSheetProps) {
  const translateY = useRef(new Animated.Value(0)).current;
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => !disabled,
        onMoveShouldSetPanResponder: (_, gestureState) =>
          !disabled &&
          gestureState.dy > 8 &&
          gestureState.dy > Math.abs(gestureState.dx),
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_, gestureState) => {
          translateY.setValue(Math.max(0, gestureState.dy));
        },
        onPanResponderRelease: (_, gestureState) => {
          if (gestureState.dy >= 80 || (gestureState.dy >= 30 && gestureState.vy >= 0.6)) {
            Animated.timing(translateY, {
              toValue: Dimensions.get('window').height,
              duration: 180,
              useNativeDriver: true,
            }).start(({ finished }) => {
              if (finished) {
                translateY.setValue(0);
                onDismiss();
              }
            });
            return;
          }

          Animated.spring(translateY, {
            toValue: 0,
            useNativeDriver: true,
          }).start();
        },
        onPanResponderTerminate: () => {
          Animated.spring(translateY, {
            toValue: 0,
            useNativeDriver: true,
          }).start();
        },
      }),
    [disabled, onDismiss, translateY]
  );

  return (
    <Animated.View
      style={[
        style,
        {
          transform: [{ translateY }],
        },
      ]}
    >
      <View
        {...panResponder.panHandlers}
        accessibilityLabel="Swipe down to close"
        style={styles.handleTouchArea}
      >
        <View style={styles.handle} />
      </View>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  handleTouchArea: {
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  handle: {
    width: 42,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#c7cdd4',
  },
});
