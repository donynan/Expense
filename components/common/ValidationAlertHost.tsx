import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { registerValidationMessageHandler } from '@/utils/expense/showValidationMessage';

export function ValidationAlertHost() {
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    registerValidationMessageHandler(setMessage);
    return () => registerValidationMessageHandler(null);
  }, []);

  const close = () => setMessage(null);

  return (
    <Modal
      visible={Boolean(message)}
      transparent
      animationType="fade"
      onRequestClose={close}
    >
      <Pressable style={styles.backdrop} onPress={close}>
        <Pressable style={styles.card} onPress={event => event.stopPropagation()}>
          <View style={styles.iconWrap}>
            <Ionicons name="alert-circle-outline" size={25} color="#b54708" />
          </View>
          <Text style={styles.title}>Check the details</Text>
          <Text style={styles.message}>{message}</Text>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={close}
            style={styles.button}
          >
            <Text style={styles.buttonText}>Got it</Text>
          </TouchableOpacity>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    backgroundColor: 'rgba(16, 24, 40, 0.48)',
  },
  card: {
    width: '100%',
    maxWidth: 380,
    padding: 24,
    borderRadius: 18,
    alignItems: 'center',
    backgroundColor: '#fff',
    shadowColor: '#101828',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 20,
    elevation: 8,
  },
  iconWrap: {
    width: 48,
    height: 48,
    marginBottom: 14,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff3e0',
  },
  title: {
    color: '#17212b',
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  message: {
    marginTop: 8,
    color: '#526579',
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
  },
  button: {
    minWidth: 116,
    marginTop: 20,
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: '#0879d1',
  },
  buttonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
});
