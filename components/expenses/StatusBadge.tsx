import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { ExpenseStatus } from '@/types';

interface StatusBadgeProps {
  status: ExpenseStatus;
  style?: ViewStyle;
}

export function StatusBadge({ status, style }: StatusBadgeProps) {
  const getStatusColor = () => {
    switch (status) {
      case 'OPEN':
        return { bg: '#e6f0fa', text: '#0078d4' };
      case 'PENDING':
        return { bg: '#fff4e5', text: '#f5a623' };
      case 'APPROVED':
        return { bg: '#e6f9ee', text: '#27ae60' };
      default:
        return { bg: '#f2f2f2', text: '#666' };
    }
  };

  const colors = getStatusColor();

  return (
    <View style={[
      styles.container, 
      { backgroundColor: colors.bg },
      style
    ]}>
      <Text style={[styles.text, { color: colors.text }]}>
        {status}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    fontSize: 12,
    fontWeight: '500',
  },
});