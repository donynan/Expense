import React, { useEffect, useState } from 'react';
import { Alert, View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput, ActivityIndicator, RefreshControl } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { LogOut } from 'lucide-react-native';
import { useExpenses } from '@/hooks/expenses/useExpenses';
import { ExpenseCard } from '@/components/expenses/ExpenseCard';
import { FilterButtons } from '@/components/expenses/FilterButtons';
import { Ionicons } from '@expo/vector-icons';
import { NavigationHeader } from '@/components/common/NavigationHeader';
import { formatCurrency } from '@/utils/expense/formatters';
import { deleteAuthItemAsync } from '@/utils/auth/authStorage';

// ...imports remain unchanged

export default function ExpensesScreen() {
  const { expenses, isLoading, error, refreshExpenses } = useExpenses();
  const { addLineItemTitle, addLineItemDescription } = useLocalSearchParams<{
    addLineItemTitle?: string;
    addLineItemDescription?: string;
  }>();
  const [filter, setFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [newestFirst, setNewestFirst] = useState(true);

  useEffect(() => {
    if (isLoading || !addLineItemTitle) return;

    const title = Array.isArray(addLineItemTitle) ? addLineItemTitle[0] : addLineItemTitle;
    const description = Array.isArray(addLineItemDescription)
      ? addLineItemDescription[0]
      : addLineItemDescription || '';
    const createdExpense = expenses.find(
      expense => expense.title === title && expense.description === description
    );

    if (createdExpense) {
      router.replace(`/expenses/add-expense-line-item?expenseId=${encodeURIComponent(createdExpense.id)}`);
    }
  }, [addLineItemDescription, addLineItemTitle, expenses, isLoading]);

  const handleLogout = async () => {
    try {
      await deleteAuthItemAsync('expense_auth');
      router.replace('/login');
    } catch {
      Alert.alert('Unable to log out', 'Please try again.');
    }
  };

  const parseSubmittedDate = (value: string) => {
    const match = value.match(
      /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(.*))?$/
    );

    if (!match) {
      return new Date(value).getTime() || 0;
    }

    const [, month, day, year, time = ''] = match;
    const timeMatch = time.match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?/i);
    let hours = 0;
    const minutes = timeMatch ? Number(timeMatch[2]) : 0;

    if (timeMatch) {
      hours = Number(timeMatch[1]);
      if (/PM/i.test(timeMatch[3] || '') && hours < 12) hours += 12;
      if (/AM/i.test(timeMatch[3] || '') && hours === 12) hours = 0;
    }

    return new Date(
      Number(year),
      Number(month) - 1,
      Number(day),
      hours,
      minutes
    ).getTime();
  };

  const filteredExpenses = expenses
    .filter(exp =>
      (filter === 'ALL' || exp.status === filter) &&
      (exp.id.toLowerCase().includes(search.toLowerCase()) ||
        exp.title.toLowerCase().includes(search.toLowerCase()))
    )
    .sort((a, b) => {
      const dateA = parseSubmittedDate(a.dateSubmitted);
      const dateB = parseSubmittedDate(b.dateSubmitted);
      return newestFirst ? dateB - dateA : dateA - dateB;
    });
  const statusSummary = (status: 'OPEN' | 'PENDING' | 'APPROVED') => {
    const matchingExpenses = expenses.filter(expense => expense.status === status);
    return {
      count: matchingExpenses.length,
      total: matchingExpenses.reduce((sum, expense) => sum + expense.cost, 0),
    };
  };
  const openSummary = statusSummary('OPEN');
  const pendingSummary = statusSummary('PENDING');
  const approvedSummary = statusSummary('APPROVED');

  return (
    <View style={styles.container}>
      <NavigationHeader
        title="My Expenses"
        showBack={false}
        rightAction={(
          <TouchableOpacity
            style={styles.logoutButton}
            onPress={() => void handleLogout()}
            accessibilityRole="button"
            accessibilityLabel="Sign out"
          >
            <LogOut size={17} color="#0078d4" />
            <Text style={styles.logoutText}>Sign out</Text>
          </TouchableOpacity>
        )}
      />

      {/* Summary Boxes */}
      <View style={styles.summaryContainer}>
        <View style={[styles.summaryBox, styles.openSummaryBox]}>
          <Text style={[styles.summaryTitle, styles.openSummaryText]}>Open ({openSummary.count})</Text>
          <Text style={[styles.summaryAmount, styles.openSummaryText]}>{formatCurrency(openSummary.total)}</Text>
        </View>
        <View style={[styles.summaryBox, styles.pendingSummaryBox]}>
          <Text style={[styles.summaryTitle, styles.pendingSummaryText]}>Pending ({pendingSummary.count})</Text>
          <Text style={[styles.summaryAmount, styles.pendingSummaryText]}>{formatCurrency(pendingSummary.total)}</Text>
        </View>
        <View style={[styles.summaryBox, styles.approvedSummaryBox]}>
          <Text style={[styles.summaryTitle, styles.approvedSummaryText]}>Approved ({approvedSummary.count})</Text>
          <Text style={[styles.summaryAmount, styles.approvedSummaryText]}>{formatCurrency(approvedSummary.total)}</Text>
        </View>
      </View>

      {/* View Selector */}
      <View style={styles.subHeader}>
        <Text style={styles.subHeaderText}>Select expense report view</Text>
        <TouchableOpacity
          onPress={() => setNewestFirst(current => !current)}
          style={styles.dateButton}
          accessibilityRole="button"
          accessibilityLabel={newestFirst ? 'Sort oldest first' : 'Sort newest first'}
        >
          <Ionicons
            name={newestFirst ? 'arrow-down' : 'arrow-up'}
            size={14}
            color="#0078d4"
          />
        </TouchableOpacity>
      </View>

      {/* Filters */}
      <FilterButtons selectedFilter={filter} onFilterChange={setFilter} />

      {/* Search */}
      <View style={styles.searchContainer}>
        <TextInput
          style={styles.searchInput}
          placeholder="Search(ExpenseId)"
          value={search}
          onChangeText={setSearch}
          placeholderTextColor="#666"
        />
        <Ionicons name="close-circle-outline" size={20} color="#0078d4" style={styles.searchIcon} onPress={() => setSearch('')} />
      </View>

      {/* Expense List */}
      <FlatList
        data={filteredExpenses}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={isLoading} onRefresh={() => void refreshExpenses()} />
        }
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <ExpenseCard
            expense={item}
            onPress={() => router.push(`/expenses/expense-details?id=${item.id}`)}
          />
        )}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            {isLoading ? (
              <ActivityIndicator color="#0078d4" />
            ) : error ? (
              <>
                <Text style={styles.errorText}>{error}</Text>
                <TouchableOpacity onPress={() => void refreshExpenses()} style={styles.retryButton}>
                  <Text style={styles.retryText}>Try again</Text>
                </TouchableOpacity>
              </>
            ) : (
              <Text style={styles.emptyText}>
                {search ? 'No matching expenses found' : 'No expenses in this category'}
              </Text>
            )}
          </View>
        }
      />

      <TouchableOpacity
        style={styles.addButton}
        onPress={() => router.push('/create-expense')}
        accessibilityRole="button"
        accessibilityLabel="Create expense"
      >
        <Ionicons name="add" size={30} color="#fff" />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f4f6f8',
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: '#f5f9fd',
  },
  logoutText: {
    color: '#0078d4',
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 6,
  },
  iconButton: {
    marginLeft: 10,
  },
  summaryContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 14,
    marginBottom: 8,
  },
  summaryBox: {
    minHeight: 86,
    paddingHorizontal: 10,
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
    flex: 1,
    marginHorizontal: 3,
    justifyContent: 'center',
    backgroundColor: '#0879d1',
    shadowColor: '#003b71',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 5,
    elevation: 2,
  },
  openSummaryBox: {
    backgroundColor: '#e7f1fb',
  },
  pendingSummaryBox: {
    backgroundColor: '#fff3df',
  },
  approvedSummaryBox: {
    backgroundColor: '#e6f5ec',
  },
  openSummaryText: {
    color: '#17212b',
  },
  pendingSummaryText: {
    color: '#17212b',
  },
  approvedSummaryText: {
    color: '#17212b',
  },
  summaryTitle: {
    color: '#17212b',
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 6,
    textAlign: 'center',
  },
  summaryAmount: {
    fontSize: 15,
    fontWeight: '800',
    color: '#17212b',
    textAlign: 'center',
  },
  subHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    marginBottom: 9,
  },
  subHeaderText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#243b53',
  },
  dateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#e8f2fb',
  },
  dateText: {
    color: '#0078d4',
    fontWeight: '500',
  },
  searchContainer: {
    position: 'relative',
    marginTop: 4,
    marginBottom: 12,
  },
  searchInput: {
    backgroundColor: '#fff',
    borderColor: '#d7dfe7',
    borderWidth: 1,
    borderRadius: 11,
    paddingHorizontal: 14,
    paddingVertical: 11,
    paddingRight: 38,
    fontSize: 14,
    color: '#243b53',
  },
  searchIcon: {
    position: 'absolute',
    right: 10,
    top: 14,
  },
  listContent: {
    width: '100%',
    alignSelf: 'stretch',
    paddingBottom: 60,
  },
  emptyContainer: {
    padding: 24,
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 12,
    marginTop: 14,
  },
  emptyText: {
    color: '#666',
    fontSize: 15,
  },
  errorText: {
    color: '#b42318',
    fontSize: 14,
    textAlign: 'center',
  },
  retryButton: {
    marginTop: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 6,
    backgroundColor: '#eaf4fc',
  },
  retryText: {
    color: '#0078d4',
    fontWeight: '700',
  },
  addButton: {
    position: 'absolute',
    bottom: 24,
    right: 24,
    backgroundColor: '#0078d4',
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 5,
  },
  addButtonText: {
    fontSize: 28,
    color: '#fff',
    fontWeight: 'bold',
  },
});
