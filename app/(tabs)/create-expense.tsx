import React, { useCallback, useState } from 'react';
import { BackHandler, View, Text, StyleSheet, TextInput, TouchableOpacity, ScrollView, Alert, ActivityIndicator, Modal } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useExpenses } from '@/hooks/expenses/useExpenses';
import { NavigationHeader } from '@/components/common/NavigationHeader';
import { useToast } from '@/components/common/ToastProvider';
import { ExpenseStatus } from '@/types';
import { showValidationMessage } from '@/utils/expense/showValidationMessage';

export default function AddExpenseScreen() {
  const { createExpense, currentUserId, isLoading } = useExpenses();
  const showToast = useToast();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [totalPrice, setTotalPrice] = useState('0');
  const [recordStatus, setRecordStatus] = useState<'Y' | 'N'>('Y');
  const [approvalStatus, setApprovalStatus] = useState<ExpenseStatus>('OPEN');
  const [isSaving, setIsSaving] = useState(false);
  const [showLineItemPrompt, setShowLineItemPrompt] = useState(false);
  const [savedExpenseId, setSavedExpenseId] = useState<string | null>(null);

  const handleCancel = useCallback(() => {
    router.replace('/expenses');
  }, []);

  useFocusEffect(
    useCallback(() => {
      const backHandler = BackHandler.addEventListener('hardwareBackPress', () => {
        handleCancel();
        return true;
      });

      return () => backHandler.remove();
    }, [handleCancel])
  );

  const handleSave = async () => {
    if (!title.trim()) {
      showValidationMessage('Expense title is required.');
      return;
    }
    if (title.trim().length > 100) {
      showValidationMessage('Expense title must be 100 characters or fewer.');
      return;
    }
    if (description.trim().length > 500) {
      showValidationMessage('Description must be 500 characters or fewer.');
      return;
    }

    const parsedTotalPrice = Number(totalPrice);
    if (!totalPrice.trim() || !Number.isFinite(parsedTotalPrice) || parsedTotalPrice < 0) {
      showValidationMessage('Total price must be a valid amount of zero or more.');
      return;
    }
    if (!currentUserId) {
      Alert.alert('Unable to create expense', 'Your account details are not available. Please sign in again.');
      return;
    }

    setIsSaving(true);
    try {
      const createdExpense = await createExpense({
        title: title.trim(),
        description: description.trim(),
        recordStatus,
        approvalStatus,
        totalPrice: parsedTotalPrice,
      });
      setSavedExpenseId(createdExpense?.id || null);
      setShowLineItemPrompt(true);
    } catch (error) {
      Alert.alert(
        'Unable to create expense',
        error instanceof Error ? error.message : 'Please try again.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <View style={styles.container}>
      <NavigationHeader title="Create Expense" onBack={handleCancel} />
      <ScrollView
        style={styles.content}
        contentContainerStyle={styles.contentContainer}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.heading}>
          <Text style={styles.header}>New expense</Text>
          <Text style={styles.subtitle}>Add the details for your expense report.</Text>
        </View>

        <View style={styles.form}>
          <Text style={styles.sectionTitle}>Expense details</Text>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Expense title</Text>
            <TextInput
              style={styles.input}
              value={title}
              onChangeText={setTitle}
              placeholder="e.g. Client travel"
              placeholderTextColor="#98a2b3"
              maxLength={100}
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Description</Text>
            <TextInput
              style={[styles.input, styles.descriptionInput]}
              value={description}
              onChangeText={setDescription}
              placeholder="Add details about this expense"
              placeholderTextColor="#98a2b3"
              multiline
              numberOfLines={3}
              maxLength={500}
              textAlignVertical="top"
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>User ID</Text>
            <TextInput
              style={[styles.input, styles.readOnlyInput]}
              value={isLoading && !currentUserId ? 'Loading account...' : currentUserId || ''}
              editable={false}
              placeholder="Sign in to load your account"
              placeholderTextColor="#98a2b3"
            />
            <Text style={styles.helperText}>Taken from your signed-in account.</Text>
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Total price</Text>
            <TextInput
              style={styles.input}
              value={totalPrice}
              onChangeText={setTotalPrice}
              placeholder="0.00"
              placeholderTextColor="#98a2b3"
              keyboardType="decimal-pad"
              maxLength={15}
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Status</Text>
            <View style={styles.optionsRow}>
              {(['Y', 'N'] as const).map(option => (
                <TouchableOpacity
                  key={option}
                  style={[styles.option, recordStatus === option && styles.optionSelected]}
                  onPress={() => setRecordStatus(option)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: recordStatus === option }}
                >
                  <Text style={[styles.optionText, recordStatus === option && styles.optionTextSelected]}>
                    {option === 'Y' ? 'Y - Active' : 'N - Inactive'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Approval status</Text>
            <View style={styles.optionsRow}>
              {(['OPEN', 'PENDING', 'APPROVED'] as const).map(option => (
                <TouchableOpacity
                  key={option}
                  style={[styles.option, approvalStatus === option && styles.optionSelected]}
                  onPress={() => setApprovalStatus(option)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: approvalStatus === option }}
                >
                  <Text style={[styles.optionText, approvalStatus === option && styles.optionTextSelected]}>
                    {option}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <Text style={styles.note}>Action is set to INSERT. You can add line items after creating the expense.</Text>
        </View>

      </ScrollView>
      <View style={styles.buttonRow}>
        <TouchableOpacity
          style={[styles.button, styles.cancelButton]}
          onPress={handleCancel}
          disabled={isSaving}
        >
          <Text style={styles.cancelButtonText}>Cancel</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.button, styles.saveButton, isSaving && styles.buttonDisabled]}
          onPress={() => void handleSave()}
          disabled={isSaving}
        >
          {isSaving ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.saveButtonText}>Create Expense</Text>
          )}
        </TouchableOpacity>
      </View>
      <Modal
        visible={showLineItemPrompt}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setShowLineItemPrompt(false);
          router.replace('/expenses');
        }}
      >
        <View style={styles.promptOverlay}>
          <View style={styles.promptCard}>
            <Text style={styles.promptTitle}>Expense saved</Text>
            <Text style={styles.promptMessage}>Do you want to add a line item now?</Text>
            <View style={styles.promptActions}>
              <TouchableOpacity
                style={[styles.promptButton, styles.promptCancelButton]}
                onPress={() => {
                  setShowLineItemPrompt(false);
                  showToast('Expense added successfully.');
                  router.replace('/expenses');
                }}
              >
                <Text style={styles.promptCancelText}>No</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.promptButton, styles.promptConfirmButton]}
                onPress={() => {
                  setShowLineItemPrompt(false);
                  if (savedExpenseId) {
                    router.replace(`/expenses/add-expense-line-item?expenseId=${encodeURIComponent(savedExpenseId)}`);
                    return;
                  }
                  router.replace({
                    pathname: '/expenses',
                    params: { addLineItemTitle: title.trim(), addLineItemDescription: description.trim() },
                  });
                }}
              >
                <Text style={styles.promptConfirmText}>Yes, add line item</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f4f7fb',
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    paddingBottom: 12,
  },
  heading: {
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 16,
  },
  header: {
    fontSize: 26,
    fontWeight: '800',
    color: '#17324d',
  },
  subtitle: {
    color: '#68788a',
    fontSize: 14,
    marginTop: 5,
  },
  form: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    marginHorizontal: 16,
    marginBottom: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
  sectionTitle: {
    color: '#17324d',
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 20,
  },
  inputGroup: {
    marginBottom: 18,
  },
  label: {
    fontSize: 14,
    color: '#344054',
    marginBottom: 8,
    fontWeight: '600',
  },
  input: {
    backgroundColor: '#fbfcfe',
    borderWidth: 1,
    borderColor: '#d9e2ec',
    borderRadius: 10,
    paddingHorizontal: 13,
    paddingVertical: 12,
    fontSize: 15,
    color: '#243447',
  },
  descriptionInput: {
    minHeight: 88,
    paddingTop: 12,
  },
  readOnlyInput: {
    backgroundColor: '#f1f5f9',
    color: '#667085',
  },
  helperText: {
    fontSize: 12,
    color: '#7b8794',
    marginTop: 6,
  },
  optionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -3,
  },
  option: {
    flex: 1,
    minWidth: 90,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#d9e2ec',
    borderRadius: 9,
    paddingHorizontal: 8,
    paddingVertical: 11,
    marginHorizontal: 3,
    marginBottom: 6,
  },
  optionSelected: {
    backgroundColor: '#eaf4fc',
    borderColor: '#0078d4',
  },
  optionText: {
    color: '#5d6b7a',
    fontSize: 12,
    fontWeight: '600',
  },
  optionTextSelected: {
    color: '#0069b9',
  },
  note: {
    fontSize: 12,
    color: '#718096',
    lineHeight: 18,
    marginTop: 2,
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 12,
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: '#e5eaf0',
  },
  button: {
    flex: 1,
    paddingVertical: 15,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 5,
  },
  cancelButton: {
    backgroundColor: '#e9eef4',
  },
  saveButton: {
    backgroundColor: '#0078d4',
  },
  buttonDisabled: {
    opacity: 0.65,
  },
  cancelButtonText: {
    color: '#475467',
    fontWeight: '700',
    fontSize: 15,
  },
  saveButtonText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 15,
  },
  promptOverlay: {
    flex: 1,
    backgroundColor: 'rgba(16, 24, 40, 0.48)',
    justifyContent: 'center',
    padding: 24,
  },
  promptCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 22,
    elevation: 8,
  },
  promptTitle: {
    color: '#17324d',
    fontSize: 19,
    fontWeight: '700',
  },
  promptMessage: {
    color: '#475467',
    fontSize: 15,
    marginTop: 10,
    marginBottom: 22,
  },
  promptActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },
  promptButton: {
    borderRadius: 9,
    paddingVertical: 12,
    paddingHorizontal: 15,
    alignItems: 'center',
  },
  promptCancelButton: {
    backgroundColor: '#e9eef4',
  },
  promptConfirmButton: {
    backgroundColor: '#0078d4',
  },
  promptCancelText: {
    color: '#475467',
    fontWeight: '700',
  },
  promptConfirmText: {
    color: '#fff',
    fontWeight: '700',
  },
});
