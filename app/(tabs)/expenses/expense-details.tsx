import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, ScrollView, Modal, TextInput, Alert, Image, ActivityIndicator, Pressable, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useExpenses } from '@/hooks/expenses/useExpenses';
import { LineItemCard } from '@/components/expenses/LineItemCard';
import { NavigationHeader } from '@/components/common/NavigationHeader';
import { StatusBadge } from '@/components/expenses/StatusBadge';
import { formatCurrency } from '@/utils/expense/formatters';
import { ExpenseCategory, LineItem } from '@/types';
import { DatePickerField } from '@/components/common/DatePickerField';
import { useToast } from '@/components/common/ToastProvider';
import { uploadReceiptToServer } from '@/utils/expense/uploadReceiptToServer';
import { showValidationMessage } from '@/utils/expense/showValidationMessage';
import { SwipeDismissSheet } from '@/components/common/SwipeDismissSheet';
import {
  sortLineItemsBy,
  sortLineItemsByPattern,
  type LineItemSortField,
  type SortDirection,
} from '@/utils/expense/sortLineItems';

export default function ExpenseDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const {
    isLoading,
    getExpenseById,
    loadExpenseDetails,
    updateExpense,
    deleteExpense,
    updateLineItem,
    deleteLineItem,
    loadExpenseCategories,
  } = useExpenses();
  const showToast = useToast();
  const [isEditing, setIsEditing] = useState(false);
  const [isSavingExpense, setIsSavingExpense] = useState(false);
  const [isDeleteExpenseModalVisible, setIsDeleteExpenseModalVisible] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<'OPEN' | 'PENDING' | 'APPROVED'>('OPEN');
  const [recordStatus, setRecordStatus] = useState('Y');
  const [cost, setCost] = useState('');
  const [isEditingLineItem, setIsEditingLineItem] = useState(false);
  const [isSavingLineItem, setIsSavingLineItem] = useState(false);
  const [editingLineItem, setEditingLineItem] = useState<LineItem | null>(null);
  const [lineName, setLineName] = useState('');
  const [lineDescription, setLineDescription] = useState('');
  const [lineCategory, setLineCategory] = useState('');
  const [lineCategoryId, setLineCategoryId] = useState('');
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [isLoadingCategories, setIsLoadingCategories] = useState(true);
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [isCategoryPickerOpen, setIsCategoryPickerOpen] = useState(false);
  const [hoveredCategoryId, setHoveredCategoryId] = useState<string | null>(null);
  const [lineCost, setLineCost] = useState('');
  const [linePatternId, setLinePatternId] = useState('');
  const [lineDate, setLineDate] = useState('');
  const [lineImageUri, setLineImageUri] = useState<string | undefined>();
  const [lineImageName, setLineImageName] = useState('');
  const [lineImageMimeType, setLineImageMimeType] = useState('image/jpeg');
  const [isLoadingLines, setIsLoadingLines] = useState(true);
  const [movingLineItemId, setMovingLineItemId] = useState<string | null>(null);
  const [deletingLineItemId, setDeletingLineItemId] = useState<string | null>(null);
  const [lineItemToDelete, setLineItemToDelete] = useState<LineItem | null>(null);
  const [lineItemsError, setLineItemsError] = useState<string | null>(null);
  const [sortField, setSortField] = useState<LineItemSortField | 'pattern'>('pattern');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');

  const expense = getExpenseById(id || '');

  const retryExpenseDetails = async () => {
    if (!id) return;

    setIsLoadingLines(true);
    setLineItemsError(null);
    try {
      await loadExpenseDetails(id);
    } catch (error) {
      setLineItemsError(error instanceof Error ? error.message : 'Unable to load expense details.');
    } finally {
      setIsLoadingLines(false);
    }
  };

  const refreshCategories = useCallback(async () => {
    setIsLoadingCategories(true);
    setCategoryError(null);
    try {
      setCategories(await loadExpenseCategories());
    } catch (error) {
      setCategoryError(
        error instanceof Error ? error.message : 'Unable to load expense categories.'
      );
    } finally {
      setIsLoadingCategories(false);
    }
  }, [loadExpenseCategories]);

  useEffect(() => {
    void refreshCategories();
  }, [refreshCategories]);

  useEffect(() => {
    if (!id) return;
    if (expense?.lineItemsLoaded) {
      setIsLoadingLines(false);
      setLineItemsError(null);
      return;
    }

    let isCurrent = true;
    setIsLoadingLines(true);
    setLineItemsError(null);
    loadExpenseDetails(id)
      .catch(error => {
        if (isCurrent) {
          setLineItemsError(error instanceof Error ? error.message : 'Unable to load expense details.');
        }
      })
      .finally(() => {
        if (isCurrent) setIsLoadingLines(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [id, loadExpenseDetails, expense?.lineItemsLoaded]);

  useEffect(() => {
    if (expense) {
      setTitle(expense.title);
      setDescription(expense.description);
      setStatus(expense.status);
      setRecordStatus(expense.recordStatus || 'Y');
      setCost(String(expense.cost));
    }
  }, [expense]);

  const openEditor = () => {
    if (!expense) return;
    setTitle(expense.title);
    setDescription(expense.description);
    setStatus(expense.status);
    setRecordStatus(expense.recordStatus || 'Y');
    setCost(String(expense.cost));
    setIsEditing(true);
  };

  const saveChanges = async () => {
    if (!expense) return;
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
    const parsedCost = Number(cost);
    if (!cost.trim() || !Number.isFinite(parsedCost) || parsedCost < 0) {
      showValidationMessage('Total price must be a valid amount of zero or more.');
      return;
    }

    setIsSavingExpense(true);
    try {
      await updateExpense({
        ...expense,
        title: title.trim(),
        description: description.trim(),
        status,
        recordStatus,
        cost: parsedCost,
      });
      setIsEditing(false);
      showToast('Expense updated successfully.');
    } catch (error) {
      Alert.alert(
        'Unable to update expense',
        error instanceof Error ? error.message : 'Please try again.'
      );
    } finally {
      setIsSavingExpense(false);
    }
  };

  const handleDeleteExpense = async () => {
    if (!expense || isSavingExpense) return;
    setIsSavingExpense(true);
    try {
      await deleteExpense(expense.id);
      showToast('Expense deleted successfully.');
      router.replace('/expenses');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Please try again.';
      if (Platform.OS === 'web') {
        window.alert(`Unable to delete expense\n\n${message}`);
      } else {
        Alert.alert('Unable to delete expense', message);
      }
    } finally {
      setIsSavingExpense(false);
      setIsDeleteExpenseModalVisible(false);
    }
  };

  const openLineItemEditor = (lineItem: LineItem) => {
    setEditingLineItem(lineItem);
    setLineName(lineItem.name || '');
    setLineDescription(lineItem.description);
    setLineCategory(lineItem.category);
    setLineCategoryId(lineItem.categoryId || '');
    setLineCost(String(lineItem.cost));
    setLinePatternId(String(lineItem.linePatternId ?? 1));
    setLineDate(lineItem.date.slice(0, 10));
    setLineImageUri(lineItem.imageUri);
    setLineImageName(lineItem.imageName || lineItem.name || 'receipt');
    setLineImageMimeType(/\.png(?:[?#]|$)/i.test(lineItem.imageUri || '') ? 'image/png' : 'image/jpeg');
    setIsCategoryPickerOpen(false);
    setIsEditingLineItem(true);
  };

  const saveLineItemChanges = async () => {
    if (!expense || !editingLineItem) return;
    if (!lineName.trim()) {
      showValidationMessage('Expense name is required.');
      return;
    }
    if (lineName.trim().length > 100) {
      showValidationMessage('Expense name must be 100 characters or fewer.');
      return;
    }
    if (lineDescription.trim().length > 500) {
      showValidationMessage('Description must be 500 characters or fewer.');
      return;
    }
    if (!lineCategory.trim() || !lineCategoryId.trim()) {
      showValidationMessage('Please select a category.');
      return;
    }
    const parsedLineCost = Number(lineCost.trim());
    if (!lineCost.trim() || !Number.isFinite(parsedLineCost) || parsedLineCost <= 0) {
      showValidationMessage('Cost must be a valid amount greater than zero.');
      return;
    }
    const lineDateMatch = lineDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!lineDateMatch) {
      showValidationMessage('Please select a valid date.');
      return;
    }
    const [, lineYear, lineMonth, lineDay] = lineDateMatch;
    const parsedLineDate = new Date(Number(lineYear), Number(lineMonth) - 1, Number(lineDay));
    if (
      parsedLineDate.getFullYear() !== Number(lineYear) ||
      parsedLineDate.getMonth() !== Number(lineMonth) - 1 ||
      parsedLineDate.getDate() !== Number(lineDay)
    ) {
      showValidationMessage('Please select a valid date.');
      return;
    }
    const newPosition = Number(linePatternId);
    if (
      !linePatternId.trim() ||
      !Number.isInteger(newPosition) ||
      newPosition < 1 ||
      newPosition > expense.lineItems.length
    ) {
      showValidationMessage(`Line position must be between 1 and ${expense.lineItems.length}.`);
      return;
    }
    setIsSavingLineItem(true);
    try {
      const positionChanged = editingLineItem.linePatternId !== newPosition;
      let imageUri = lineImageUri;
      let imageName = lineImageUri ? lineImageName : '';
      if (lineImageUri && lineImageUri !== editingLineItem.imageUri && !/^https?:\/\//i.test(lineImageUri)) {
        const safeImageName = lineImageName.trim()
          .replace(/\.(jpe?g|png|gif|webp|heic|heif|bmp|pdf)$/i, '')
          .replace(/[^a-z0-9_-]/gi, '_') || `receipt_${Date.now()}`;
        const uploaded = await uploadReceiptToServer({
          expenseId: expense.id,
          fileUri: lineImageUri,
          fileName: safeImageName,
          mimeType: lineImageMimeType,
        });
        imageUri = uploaded.imageUrl;
        imageName = uploaded.imageName;
      }
      await updateLineItem(expense.id, {
        ...editingLineItem,
        name: lineName.trim(),
        description: lineDescription.trim(),
        category: lineCategory.trim(),
        categoryId: lineCategoryId.trim(),
        cost: parsedLineCost,
        linePatternId: newPosition,
        date: `${lineDate.slice(0, 10)}T00:00:00`,
        imageUri,
        imageName,
      });
      setIsEditingLineItem(false);
      showToast(
        positionChanged
          ? 'Expense line updated and reordered.'
          : 'Expense line updated successfully.'
      );
    } catch (error) {
      Alert.alert(
        'Unable to update line item',
        error instanceof Error ? error.message : 'Please try again.'
      );
    } finally {
      setIsSavingLineItem(false);
    }
  };

  const moveLineItem = async (lineItem: LineItem, targetPosition: number) => {
    if (!expense || movingLineItemId) return;

    setMovingLineItemId(lineItem.id);
    try {
      await updateLineItem(expense.id, {
        ...lineItem,
        linePatternId: targetPosition,
      });
      setSortField('pattern');
      setSortDirection('asc');
      showToast('Expense line order updated.');
    } catch (error) {
      Alert.alert(
        'Unable to reorder expense lines',
        error instanceof Error ? error.message : 'Please try again.'
      );
    } finally {
      setMovingLineItemId(null);
    }
  };

  const handleSort = (field: LineItemSortField | 'pattern') => {
    if (field === 'pattern') {
      setSortField('pattern');
      setSortDirection('asc');
      return;
    }

    if (sortField === field) {
      setSortDirection(current => current === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const sortedLineItems = expense
    ? sortField === 'pattern'
      ? sortLineItemsByPattern(expense.lineItems)
      : sortLineItemsBy(expense.lineItems, sortField, sortDirection)
    : [];

  const handleDeleteLineItem = async (lineItem: LineItem) => {
    if (!expense || movingLineItemId || deletingLineItemId || isSavingLineItem) return;

    setDeletingLineItemId(lineItem.id);
    try {
      await deleteLineItem(expense.id, lineItem.id);
      showToast('Expense line item deleted successfully.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Please try again.';
      if (Platform.OS === 'web') {
        window.alert(`Unable to delete expense line\n\n${message}`);
      } else {
        Alert.alert('Unable to delete expense line', message);
      }
    } finally {
      setDeletingLineItemId(null);
      setLineItemToDelete(null);
    }
  };

  const confirmDeleteLineItem = (lineItem: LineItem) => {
    if (movingLineItemId || deletingLineItemId || isSavingLineItem) return;
    setLineItemToDelete(lineItem);
  };

  const closeExpenseEditor = useCallback(() => setIsEditing(false), []);
  const closeLineItemEditor = useCallback(() => setIsEditingLineItem(false), []);

  const pickLineItemImage = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission required', 'Allow photo library access to attach a receipt.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      quality: 0.8,
    });
    if (!result.canceled) {
      const asset = result.assets[0];
      setLineImageUri(asset.uri);
      setLineImageName(asset.fileName?.replace(/\.[^.]+$/, '') || 'receipt');
      setLineImageMimeType(asset.mimeType || 'image/jpeg');
    }
  };

  const takeLineItemPhoto = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission required', 'Allow camera access to take a receipt photo.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      quality: 0.8,
    });
    if (!result.canceled) {
      const asset = result.assets[0];
      setLineImageUri(asset.uri);
      setLineImageName(asset.fileName?.replace(/\.[^.]+$/, '') || 'receipt');
      setLineImageMimeType(asset.mimeType || 'image/jpeg');
    }
  };

  if (!expense) {
    if (isLoading || isLoadingLines) {
      return (
        <View style={styles.loadErrorContainer}>
          <ActivityIndicator color="#0078d4" />
        </View>
      );
    }

    return (
      <View style={styles.loadErrorContainer}>
        <Text style={styles.loadErrorText}>Could not load expense.</Text>
        <TouchableOpacity onPress={() => void retryExpenseDetails()} style={styles.retryButton}>
          <Text style={styles.retryText}>Try again</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <NavigationHeader title="Expense Details" />
      <ScrollView style={styles.container}>

      {/* Header Section */}
      <View style={styles.headerSection}>
        <View style={styles.headerTopRow}>
          <View style={styles.headerInfo}>
            <Text style={styles.headerTitle}>{expense.title}</Text>
            <Text style={styles.expenseId}>{expense.id}</Text>
          </View>
          <View style={styles.headerActions}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Edit expense"
              onPress={openEditor}
              style={styles.editButton}
              disabled={isSavingExpense}
            >
              <Ionicons name="pencil" size={18} color="#003b71" />
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.expenseFields}>
          <Text style={styles.amountLabel}>DESCRIPTION</Text>
          <Text style={styles.fieldValue}>{expense.description || 'No description'}</Text>

          <View style={styles.metadataRow}>
            <View style={styles.metadataColumn}>
              <Text style={styles.amountLabel}>STATUS</Text>
              <Text style={styles.fieldValue}>
                {expense.recordStatus?.toUpperCase() === 'Y'
                  ? 'Active'
                  : expense.recordStatus?.toUpperCase() === 'N'
                    ? 'Inactive'
                    : '-'}
              </Text>
            </View>
            <View style={styles.metadataColumn}>
              <Text style={styles.amountLabel}>USER ID</Text>
              <Text style={styles.fieldValue}>{expense.userId || '-'}</Text>
            </View>
          </View>

        </View>

        <View style={styles.headerBottomRow}>
          <View>
            <Text style={styles.amountLabel}>TOTAL PRICE</Text>
            <Text style={styles.cost}>{formatCurrency(expense.cost)}</Text>
          </View>
          <View style={styles.approvalStatus}>
            <Text style={styles.amountLabel}>APPROVAL STATUS</Text>
            <StatusBadge status={expense.status} style={styles.statusBadge} />
          </View>
        </View>
      </View>

      {/* Add Line Item Button */}
      <TouchableOpacity
        style={[styles.addLineButton, (isLoadingLines || lineItemsError) && styles.disabledAddLineButton]}
        disabled={isLoadingLines || Boolean(lineItemsError)}
        onPress={() => router.push(`/expenses/add-expense-line-item?expenseId=${expense.id}`)}
      >
        <Ionicons name="add" size={20} color="#fff" />
        <Text style={styles.addLineButtonText}>Add new line item</Text>
      </TouchableOpacity>

      {/* Line Items */}
      <Modal
        visible={isDeleteExpenseModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!isSavingExpense) setIsDeleteExpenseModalVisible(false);
        }}
      >
        <Pressable
          style={styles.confirmationBackdrop}
          onPress={() => {
            if (!isSavingExpense) setIsDeleteExpenseModalVisible(false);
          }}
        >
          <View style={styles.confirmationCard}>
            <View style={styles.confirmationIcon}>
              <Ionicons name="trash-outline" size={28} color="#b42318" />
            </View>
            <Text style={styles.confirmationTitle}>Delete expense?</Text>
            <Text style={styles.confirmationMessage}>
              {`Are you sure you want to delete "${expense.title}"? This action cannot be undone.`}
            </Text>
            <View style={styles.confirmationActions}>
              <TouchableOpacity
                style={[styles.modalButton, styles.cancelButton]}
                onPress={() => setIsDeleteExpenseModalVisible(false)}
                disabled={isSavingExpense}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.modalButton,
                  styles.deleteConfirmationButton,
                  isSavingExpense && styles.disabledActionButton,
                ]}
                onPress={() => void handleDeleteExpense()}
                disabled={isSavingExpense}
              >
                <Text style={styles.deleteConfirmationButtonText}>
                  {isSavingExpense ? 'Deleting...' : 'Delete'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </Pressable>
      </Modal>

      <Modal
        visible={lineItemToDelete !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!deletingLineItemId) setLineItemToDelete(null);
        }}
      >
        <Pressable
          style={styles.confirmationBackdrop}
          onPress={() => {
            if (!deletingLineItemId) setLineItemToDelete(null);
          }}
        >
          <View style={styles.confirmationCard}>
            <View style={styles.confirmationIcon}>
              <Ionicons name="trash-outline" size={28} color="#b42318" />
            </View>
            <Text style={styles.confirmationTitle}>Delete expense line?</Text>
            <Text style={styles.confirmationMessage}>
              {`Are you sure you want to delete "${lineItemToDelete?.name || lineItemToDelete?.id}"? This action cannot be undone.`}
            </Text>
            <View style={styles.confirmationActions}>
              <TouchableOpacity
                style={[styles.modalButton, styles.cancelButton]}
                onPress={() => setLineItemToDelete(null)}
                disabled={deletingLineItemId !== null}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.modalButton,
                  styles.deleteConfirmationButton,
                  deletingLineItemId !== null && styles.disabledActionButton,
                ]}
                onPress={() => {
                  if (lineItemToDelete) void handleDeleteLineItem(lineItemToDelete);
                }}
                disabled={deletingLineItemId !== null}
              >
                <Text style={styles.deleteConfirmationButtonText}>
                  {deletingLineItemId ? 'Deleting...' : 'Delete'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </Pressable>
      </Modal>

      <Modal
        visible={isEditing}
        transparent
        animationType="slide"
        onRequestClose={() => setIsEditing(false)}
      >
        <View style={styles.modalBackdrop}>
          <SwipeDismissSheet
            style={styles.modalCard}
            disabled={isSavingExpense}
            onDismiss={closeExpenseEditor}
          >
            <ScrollView
              style={styles.modalScrollView}
              contentContainerStyle={styles.modalContent}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={styles.modalTitle}>Edit Expense</Text>

              <Text style={styles.inputLabel}>Title</Text>
              <TextInput style={styles.input} value={title} onChangeText={setTitle} maxLength={100} />

              <Text style={styles.inputLabel}>Description</Text>
              <TextInput
                style={[styles.input, styles.multilineInput]}
                value={description}
                onChangeText={setDescription}
                multiline
                numberOfLines={3}
                maxLength={500}
              />

              <Text style={styles.inputLabel}>Status</Text>
              <View style={styles.statusOptions}>
                {(['Y', 'N'] as const).map(option => (
                  <TouchableOpacity
                    key={option}
                    style={[styles.statusOption, recordStatus === option && styles.statusOptionActive]}
                    onPress={() => setRecordStatus(option)}
                  >
                    <Text style={[styles.statusOptionText, recordStatus === option && styles.statusOptionTextActive]}>
                      {option === 'Y' ? 'Y (Active)' : 'N (Inactive)'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.inputLabel}>Approval Status</Text>
              <View style={styles.statusOptions}>
                {(['OPEN', 'PENDING', 'APPROVED'] as const).map(option => (
                  <TouchableOpacity
                    key={option}
                    style={[styles.statusOption, status === option && styles.statusOptionActive]}
                    onPress={() => setStatus(option)}
                  >
                    <Text style={[styles.statusOptionText, status === option && styles.statusOptionTextActive]}>
                      {option}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.inputLabel}>Total Price</Text>
              <TextInput
                style={styles.input}
                value={cost}
                onChangeText={setCost}
                keyboardType="decimal-pad"
                maxLength={15}
              />

              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={[styles.modalButton, styles.cancelButton]}
                  onPress={() => setIsEditing(false)}
                  disabled={isSavingExpense}
                >
                  <Text style={styles.cancelButtonText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalButton, styles.saveButton, isSavingExpense && styles.disabledActionButton]}
                  onPress={() => void saveChanges()}
                  disabled={isSavingExpense}
                >
                  <Text style={styles.saveButtonText}>{isSavingExpense ? 'Updating...' : 'Update'}</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </SwipeDismissSheet>
        </View>
      </Modal>

      <Modal
        visible={isEditingLineItem}
        transparent
        animationType="slide"
        onRequestClose={() => setIsEditingLineItem(false)}
      >
        <View style={styles.modalBackdrop}>
          <SwipeDismissSheet
            style={styles.lineItemModalCard}
            disabled={isSavingLineItem}
            onDismiss={closeLineItemEditor}
          >
            <ScrollView
              style={styles.modalScrollView}
              contentContainerStyle={styles.lineItemModalContent}
            >
              <Text style={styles.modalTitle}>Edit Line Item</Text>

              <Text style={styles.inputLabel}>Expense Name</Text>
              <TextInput style={styles.input} value={lineName} onChangeText={setLineName} maxLength={100} />

              <Text style={styles.inputLabel}>Description</Text>
              <TextInput style={styles.input} value={lineDescription} onChangeText={setLineDescription} maxLength={500} />

              <Text style={styles.inputLabel}>Category</Text>
              <TouchableOpacity
                style={styles.categorySelector}
                onPress={() => setIsCategoryPickerOpen(current => !current)}
                disabled={isLoadingCategories}
                accessibilityRole="button"
                accessibilityLabel="Select expense category"
              >
                <Text style={styles.categorySelectorText}>
                  {isLoadingCategories
                    ? 'Loading categories...'
                    : lineCategory || 'Select category'}
                </Text>
                <Ionicons name="chevron-down" size={18} color="#667085" />
              </TouchableOpacity>
              {isCategoryPickerOpen && (
                <View style={styles.categoryOptions}>
                  {categories.map(category => (
                    <Pressable
                      key={category.id}
                      style={[
                        styles.categoryOption,
                        hoveredCategoryId === category.id && styles.categoryOptionHovered,
                      ]}
                      onHoverIn={() => setHoveredCategoryId(category.id)}
                      onHoverOut={() => setHoveredCategoryId(null)}
                      onPress={() => {
                        setLineCategory(category.name);
                        setLineCategoryId(category.id);
                        setIsCategoryPickerOpen(false);
                      }}
                    >
                      <Text style={styles.categoryOptionText}>{category.name}</Text>
                    </Pressable>
                  ))}
                  {!isLoadingCategories && categories.length === 0 && (
                    <Text style={styles.categoryEmptyText}>No categories available.</Text>
                  )}
                </View>
              )}
              {lineCategoryId ? (
                <Text style={styles.categoryIdText}>Category ID: {lineCategoryId}</Text>
              ) : null}
              {categoryError && (
                <View style={styles.categoryErrorRow}>
                  <Text style={styles.categoryErrorText}>{categoryError}</Text>
                  <TouchableOpacity onPress={() => void refreshCategories()}>
                    <Text style={styles.categoryRetryText}>Retry</Text>
                  </TouchableOpacity>
                </View>
              )}

              <Text style={styles.inputLabel}>Cost</Text>
              <TextInput style={styles.input} value={lineCost} onChangeText={setLineCost} keyboardType="decimal-pad" maxLength={15} />

              <Text style={styles.inputLabel}>Line Pattern ID / Position</Text>
              <TextInput
                style={styles.input}
                value={linePatternId}
                onChangeText={setLinePatternId}
                keyboardType="number-pad"
                placeholder={`Enter a position from 1 to ${expense.lineItems.length}`}
              />
              <Text style={styles.positionHint}>
                Moving this line shifts the other lines and keeps the list positions unique.
              </Text>

              <Text style={styles.inputLabel}>Date</Text>
              <DatePickerField value={lineDate} onChange={setLineDate} />

              <Text style={styles.inputLabel}>Receipt Image</Text>
              {lineImageUri ? (
                <View>
                  <Image source={{ uri: lineImageUri }} style={styles.lineItemImagePreview} resizeMode="cover" />
                  <View style={styles.imageEditActions}>
                    <TouchableOpacity style={styles.imageEditButton} onPress={pickLineItemImage}>
                      <Text style={styles.imageEditButtonText}>Replace</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.imageEditButton} onPress={() => setLineImageUri(undefined)}>
                      <Text style={styles.removeImageText}>Remove</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : (
                <View style={styles.lineItemImageActions}>
                  <TouchableOpacity style={styles.imageEditButton} onPress={pickLineItemImage}>
                    <Text style={styles.imageEditButtonText}>Choose Photo</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.imageEditButton} onPress={takeLineItemPhoto}>
                    <Text style={styles.imageEditButtonText}>Take Photo</Text>
                  </TouchableOpacity>
                </View>
              )}

              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={[styles.modalButton, styles.cancelButton]}
                  onPress={() => setIsEditingLineItem(false)}
                  disabled={isSavingLineItem}
                >
                  <Text style={styles.cancelButtonText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalButton, styles.saveButton]}
                  onPress={() => void saveLineItemChanges()}
                  disabled={isSavingLineItem}
                >
                  <Text style={styles.saveButtonText}>{isSavingLineItem ? 'Updating...' : 'Update'}</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </SwipeDismissSheet>
        </View>
      </Modal>

      <View style={styles.lineItemsSection}>
        <View style={styles.lineItemsHeading}>
          <Text style={styles.lineItemsTitle}>Expense line items</Text>
          {!isLoadingLines && !lineItemsError ? (
            <Text style={styles.lineItemsCount}>{expense.lineItems.length}</Text>
          ) : null}
        </View>
        {isLoadingLines ? (
          <ActivityIndicator color="#0078d4" />
        ) : lineItemsError ? (
          <View style={styles.emptyLineItems}>
            <Text style={styles.emptyText}>{lineItemsError}</Text>
            <TouchableOpacity
              onPress={() => {
                setIsLoadingLines(true);
                setLineItemsError(null);
                loadExpenseDetails(expense.id)
                  .catch(error => {
                    setLineItemsError(error instanceof Error ? error.message : 'Unable to load expense details.');
                  })
                  .finally(() => setIsLoadingLines(false));
              }}
              style={styles.retryButton}
            >
              <Text style={styles.retryText}>Try again</Text>
            </TouchableOpacity>
          </View>
        ) : expense.lineItems.length === 0 ? (
          <View style={styles.emptyLineItems}>
            <Text style={styles.emptyText}>No line items added yet</Text>
          </View>
        ) : (
          <>
            <View style={styles.rearrangeHintRow}>
              <Ionicons name="swap-vertical" size={16} color="#0078d4" />
              <Text style={styles.rearrangeHintText}>
                Use the arrow buttons to rearrange Line Pattern ID order.
              </Text>
            </View>
            <Text style={styles.sortHintText}>Sort line items by:</Text>
            <View style={styles.sortControls}>
              {([
                ['pattern', 'Original Order'],
                ['date', 'Expense Date'],
                ['cost', 'Cost'],
                ['id', 'Expense Line ID'],
              ] as const).map(([field, label]) => (
                <TouchableOpacity
                  key={field}
                  style={[
                    styles.sortButton,
                    sortField === field && styles.activeSortButton,
                  ]}
                  onPress={() => handleSort(field)}
                  accessibilityRole="button"
                  accessibilityLabel={`Sort by ${label}`}
                >
                  <Text
                    style={[
                      styles.sortButtonText,
                      sortField === field && styles.activeSortButtonText,
                    ]}
                  >
                    {label}
                  </Text>
                  {sortField === field && field !== 'pattern' && (
                    <Ionicons
                      name={sortDirection === 'asc' ? 'arrow-up' : 'arrow-down'}
                      size={14}
                      color="#0078d4"
                    />
                  )}
                </TouchableOpacity>
              ))}
            </View>
            <FlatList
              data={sortedLineItems}
              keyExtractor={item => item.id}
              renderItem={({ item, index }) => (
                <LineItemCard
                  lineItem={item}
                  position={item.linePatternId ?? index + 1}
                  totalCount={expense.lineItems.length}
                  isReordering={
                    movingLineItemId !== null ||
                    deletingLineItemId !== null ||
                    isSavingLineItem
                  }
                  onMove={moveLineItem}
                  onEdit={openLineItemEditor}
                  onDelete={confirmDeleteLineItem}
                />
              )}
              scrollEnabled={false}
              contentContainerStyle={styles.lineItemsList}
            />
          </>
        )}
      </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#f4f6f8',
  },
  container: {
    flex: 1,
    backgroundColor: '#f4f6f8',
  },
  headerSection: {
    backgroundColor: '#003b71',
    marginHorizontal: 16,
    marginTop: 14,
    paddingHorizontal: 18,
    paddingVertical: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e4e9ef',
    shadowColor: '#17324d',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07,
    shadowRadius: 8,
    elevation: 2,
  },
  headerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerActions: {
    flexDirection: 'row',
    gap: 8,
  },
  headerInfo: {
    flex: 1,
    marginRight: 10,
  },
  headerTitle: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '700',
    color: '#fff',
  },
  headerBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 11,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.2)',
  },
  expenseFields: {
    marginTop: 11,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.2)',
  },
  fieldValue: {
    color: '#fff',
    fontSize: 13,
    lineHeight: 18,
    flexShrink: 1,
  },
  metadataRow: {
    flexDirection: 'row',
    marginTop: 9,
  },
  metadataColumn: {
    flex: 1,
  },
  editButton: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#eaf3fb',
  },
  deleteButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#b42318',
  },
  disabledActionButton: {
    opacity: 0.6,
  },
  amountLabel: {
    color: '#c9d8e6',
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.8,
    marginBottom: 3,
  },
  cost: {
    fontSize: 23,
    lineHeight: 28,
    fontWeight: '700',
    color: '#fff',
  },
  statusBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  approvalStatus: {
    alignItems: 'flex-end',
  },
  expenseId: {
    marginTop: 3,
    fontSize: 12,
    color: '#c9d8e6',
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  confirmationBackdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  confirmationCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
  },
  confirmationIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#fee4e2',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  confirmationTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#222',
    marginBottom: 8,
  },
  confirmationMessage: {
    fontSize: 15,
    lineHeight: 22,
    color: '#667085',
    textAlign: 'center',
    marginBottom: 24,
  },
  confirmationActions: {
    width: '100%',
    flexDirection: 'row',
  },
  deleteConfirmationButton: {
    backgroundColor: '#b42318',
  },
  deleteConfirmationButtonText: {
    color: '#fff',
    fontWeight: '700',
  },
  modalCard: {
    maxHeight: '90%',
    backgroundColor: '#fff',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  modalScrollView: {
    flexShrink: 1,
  },
  modalContent: {
    padding: 20,
  },
  lineItemModalCard: {
    maxHeight: '90%',
    backgroundColor: '#fff',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  lineItemModalContent: {
    padding: 20,
  },
  lineItemImagePreview: {
    width: '100%',
    height: 180,
    borderRadius: 8,
  },
  lineItemImageActions: {
    flexDirection: 'row',
  },
  imageEditActions: {
    flexDirection: 'row',
    marginTop: 8,
  },
  imageEditButton: {
    flex: 1,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#cce0f2',
    backgroundColor: '#f3f8fc',
    borderRadius: 8,
    paddingVertical: 10,
    marginHorizontal: 4,
  },
  imageEditButtonText: {
    color: '#0078d4',
    fontWeight: '700',
  },
  removeImageText: {
    color: '#b42318',
    fontWeight: '700',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#222',
    marginBottom: 16,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#555',
    marginBottom: 6,
  },
  positionHint: {
    color: '#667085',
    fontSize: 12,
    marginTop: -8,
    marginBottom: 14,
  },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 14,
    color: '#222',
  },
  categorySelector: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  categorySelectorText: {
    color: '#222',
    fontSize: 16,
  },
  categoryOptions: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    marginBottom: 8,
    overflow: 'hidden',
  },
  categoryOption: {
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  categoryOptionHovered: {
    backgroundColor: '#eaf4fc',
  },
  categoryOptionText: {
    color: '#222',
    fontSize: 15,
  },
  categoryEmptyText: {
    color: '#667085',
    padding: 12,
  },
  categoryIdText: {
    color: '#667085',
    fontSize: 12,
    marginBottom: 14,
  },
  categoryErrorRow: {
    marginBottom: 14,
  },
  categoryErrorText: {
    color: '#b42318',
    fontSize: 13,
  },
  categoryRetryText: {
    color: '#0078d4',
    fontWeight: '700',
    marginTop: 6,
  },
  multilineInput: {
    minHeight: 72,
    textAlignVertical: 'top',
  },
  statusOptions: {
    flexDirection: 'row',
    marginBottom: 18,
  },
  statusOption: {
    flex: 1,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 6,
    marginHorizontal: 3,
    paddingVertical: 9,
  },
  statusOptionActive: {
    backgroundColor: '#0078d4',
    borderColor: '#0078d4',
  },
  statusOptionText: {
    color: '#555',
    fontSize: 12,
    fontWeight: '600',
  },
  statusOptionTextActive: {
    color: '#fff',
  },
  modalActions: {
    flexDirection: 'row',
  },
  modalButton: {
    flex: 1,
    alignItems: 'center',
    borderRadius: 8,
    paddingVertical: 12,
    marginHorizontal: 4,
  },
  cancelButton: {
    backgroundColor: '#eef1f4',
  },
  cancelButtonText: {
    color: '#444',
    fontWeight: '700',
  },
  saveButton: {
    backgroundColor: '#0078d4',
  },
  saveButtonText: {
    color: '#fff',
    fontWeight: '700',
  },
  addLineButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0879d1',
    marginHorizontal: 16,
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginTop: 14,
    borderRadius: 11,
  },
  disabledAddLineButton: {
    opacity: 0.5,
  },
  addLineButtonText: {
    color: '#fff',
    fontWeight: '700',
    marginLeft: 8,
    fontSize: 14,
  },
  lineItemsSection: {
    marginHorizontal: 16,
    marginTop: 14,
    marginBottom: 24,
  },
  lineItemsHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  lineItemsTitle: {
    flex: 1,
    color: '#17324d',
    fontSize: 17,
    fontWeight: '700',
  },
  lineItemsCount: {
    minWidth: 26,
    paddingHorizontal: 8,
    paddingVertical: 3,
    overflow: 'hidden',
    borderRadius: 12,
    backgroundColor: '#e7f1fb',
    color: '#1769aa',
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  lineItemsList: {
    paddingBottom: 8,
  },
  sortControls: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 10,
  },
  rearrangeHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  rearrangeHintText: {
    color: '#667085',
    fontSize: 12,
    marginLeft: 6,
  },
  sortHintText: {
    color: '#667085',
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 6,
  },
  sortButton: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#d0d5dd',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginRight: 8,
    marginBottom: 8,
  },
  activeSortButton: {
    borderColor: '#0078d4',
    backgroundColor: '#eaf4fc',
  },
  sortButtonText: {
    color: '#667085',
    fontSize: 12,
    fontWeight: '600',
    marginRight: 4,
  },
  activeSortButtonText: {
    color: '#0078d4',
  },
  emptyLineItems: {
    backgroundColor: '#fff',
    padding: 20,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e4e9ef',
    elevation: 1,
  },
  emptyText: {
    color: '#666',
    fontSize: 16,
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
  loadErrorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    backgroundColor: '#f8f9fa',
  },
  loadErrorText: {
    color: '#666',
    fontSize: 18,
    textAlign: 'center',
  },
  backButton: {
    marginTop: 16,
    marginHorizontal: 16,
    backgroundColor: '#0078d4',
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  backButtonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16,
  },
});
