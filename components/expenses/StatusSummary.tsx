import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Expense } from '@/types';
import { formatCurrency } from '@/utils/expense/formatters';

interface StatusSummaryProps {
  totals: { OPEN: number; PENDING: number; APPROVED: number };
  expenses: Expense[];
}

export function StatusSummary({ totals, expenses }: StatusSummaryProps) {

  const openCount = expenses.filter(e => e.status === 'OPEN').length;
  const pendingCount = expenses.filter(e => e.status === 'PENDING').length;
  const approvedCount = expenses.filter(e => e.status === 'APPROVED').length;

  return (
    <View style={styles.container}>
      <View style={[styles.card, styles.openCard]}>
        <Text style={styles.title}>Open ({openCount})</Text>
        <Text style={styles.amount}>{formatCurrency(totals.OPEN)}</Text>
      </View>
      
      <View style={[styles.card, styles.pendingCard]}>
        <Text style={styles.title}>Pending ({pendingCount})</Text>
        <Text style={styles.amount}>{formatCurrency(totals.PENDING)}</Text>
      </View>
      
      <View style={[styles.card, styles.approvedCard]}>
        <Text style={styles.title}>Approved ({approvedCount})</Text>
        <Text style={styles.amount}>{formatCurrency(totals.APPROVED)}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  card: {
    flex: 1,
    padding: 12,
    borderRadius: 8,
    marginHorizontal: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 1,
  },
  openCard: {
    backgroundColor: '#e6f0fa',
  },
  pendingCard: {
    backgroundColor: '#fff4e5',
  },
  approvedCard: {
    backgroundColor: '#e6f9ee',
  },
  title: {
    fontSize: 14,
    color: '#666',
    marginBottom: 4,
  },
  amount: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
  },
});