import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useExpenses } from '@/hooks/useExpenses';
import { Expense } from '@/types';
import { formatCurrency } from '@/utils/formatters';
import { StatusBadge } from './StatusBadge';
import { Ionicons } from '@expo/vector-icons';

interface ExpenseCardProps {
  expense: Expense;
  onPress: () => void;
}

export function ExpenseCard({ expense, onPress }: ExpenseCardProps) {
  const { loadExpenseDetails } = useExpenses();
  const [lineCountError, setLineCountError] = useState(false);

  useEffect(() => {
    if (expense.lineItemsLoaded) return;

    let isCurrent = true;
    setLineCountError(false);
    loadExpenseDetails(expense.id).catch(() => {
      if (isCurrent) setLineCountError(true);
    });

    return () => {
      isCurrent = false;
    };
  }, [expense.id, expense.lineItemsLoaded, loadExpenseDetails]);

  return (
    <TouchableOpacity 
      style={styles.container}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <View style={styles.header}>
        <View style={styles.statusContainer}>
          <Text style={styles.fieldLabel}>Approval Status</Text>
          <StatusBadge status={expense.status} />
        </View>
        {expense.recordStatus && (
          <Text style={styles.recordStatus}>Status: {expense.recordStatus}</Text>
        )}
      </View>

      <View style={styles.detailsRow}>
        <View style={styles.leftColumn}>
          {expense.dateSubmitted ? (
            <View style={styles.dateRow}>
              <Ionicons name="calendar-outline" size={14} color="#fff" style={{ marginRight: 4 }} />
              <Text style={styles.dateText}>{expense.dateSubmitted}</Text>
            </View>
          ) : null}

          <Text style={styles.title} numberOfLines={2}>{expense.title}</Text>

          <Text style={styles.id}>{expense.id}</Text>
          {expense.description ? (
            <Text style={styles.metadata} numberOfLines={2}>
              Description: {expense.description}
            </Text>
          ) : null}
          {expense.userId ? (
            <Text style={styles.metadata} numberOfLines={1}>
              User ID: {expense.userId}
            </Text>
          ) : null}
        </View>

        <View style={styles.rightColumn}>
          <Text style={styles.totalPriceLabel}>Total Price</Text>
          <Text style={styles.costValue}>{formatCurrency(expense.cost)}</Text>
          {expense.lineItemsLoaded ? (
            <Text style={styles.lineItemCount}>
              {expense.lineItems.length} line item{expense.lineItems.length > 1 ? 's' : ''}
            </Text>
          ) : lineCountError ? (
            <Text style={styles.lineItemCountError}>Line count unavailable</Text>
          ) : (
            <ActivityIndicator
              size="small"
              color="#d7e4ef"
              style={styles.lineCountLoading}
              accessibilityLabel="Loading line item count"
            />
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    overflow: 'hidden',
    backgroundColor: '#003366',
    borderRadius: 8,
    marginBottom: 12,
    padding: 12,
  },
  header: {
    width: '100%',
    minHeight: 24,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
  },
  statusContainer: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
  },
  fieldLabel: {
    color: '#d7e4ef',
    fontSize: 11,
    marginRight: 6,
  },
  recordStatus: {
    color: '#fff',
    fontSize: 12,
    marginLeft: 8,
  },
  dateText: {
    color: '#fff',
    fontSize: 13,
    flexShrink: 1,
  },
  detailsRow: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  leftColumn: {
    flex: 1,
    minWidth: 0,
  },
  rightColumn: {
    flex: 1,
    maxWidth: 180,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 12,
  },
  title: {
    width: '100%',
    marginTop: 8,
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  id: {
    flexShrink: 0,
    color: '#d7e4ef',
    fontSize: 14,
    marginTop: 8,
  },
  metadata: {
    color: '#d7e4ef',
    fontSize: 12,
    marginTop: 6,
  },
  totalPriceLabel: {
    color: '#d7e4ef',
    fontSize: 11,
    marginBottom: 4,
  },
  costValue: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#fff',
    textAlign: 'center',
  },
  lineItemCount: {
    fontSize: 12,
    color: '#d7e4ef',
    textAlign: 'center',
    marginTop: 8,
  },
  lineItemCountError: {
    fontSize: 11,
    color: '#ffd1cc',
    textAlign: 'center',
    marginTop: 8,
  },
  lineCountLoading: {
    marginTop: 8,
  },
});
