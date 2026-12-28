import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  Image,
  Modal,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useExpenses } from '@/hooks/expenses/useExpenses';
import { ExpenseCategory, LineItem } from '@/types';
import { NavigationHeader } from '@/components/common/NavigationHeader';
import { DatePickerField } from '@/components/common/DatePickerField';
import { useToast } from '@/components/common/ToastProvider';
import { extractReceiptText, parseReceiptText } from '@/utils/ocr/receiptOcr';
import { extractBillWithAzure } from '@/utils/ocr/azureBillExtraction';

function getNextLinePatternId(lineItems: LineItem[]): number {
  return (
    lineItems.reduce(
      (highest, item) => Math.max(highest, item.linePatternId ?? 0),
      0
    ) + 1
  );
}

export default function AddLineItemScreen() {
  const { expenseId } = useLocalSearchParams<{ expenseId: string }>();
  const {
    getExpenseById,
    addLineItem,
    loadExpenseCategories,
  } = useExpenses();
  const showToast = useToast();

  const expense = getExpenseById(expenseId || '');
  const nextLinePatternId = expense ? getNextLinePatternId(expense.lineItems) : 1;

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<ExpenseCategory | null>(null);
  const [isCategoryPickerOpen, setIsCategoryPickerOpen] = useState(false);
  const [isLoadingCategories, setIsLoadingCategories] = useState(true);
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [cost, setCost] = useState('');
  const [date, setDate] = useState(() => {
    const today = new Date();
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  });
  const [imageName, setImageName] = useState('');
  const [imageUri, setImageUri] = useState<string | undefined>();
  const [imageBase64, setImageBase64] = useState<string | undefined>();
  const [imageMimeType, setImageMimeType] = useState('image/jpeg');
  const [isExtractingReceipt, setIsExtractingReceipt] = useState(false);
  const [receiptExtractionMessage, setReceiptExtractionMessage] = useState<string | null>(null);
  const [receiptExtractionError, setReceiptExtractionError] = useState<string | null>(null);
  const [isExtractingAzure, setIsExtractingAzure] = useState(false);
  const [azureExtractionMessage, setAzureExtractionMessage] = useState<string | null>(null);
  const [azureExtractionError, setAzureExtractionError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const refreshCategories = useCallback(async () => {
    setIsLoadingCategories(true);
    setCategoryError(null);
    try {
      const loadedCategories = await loadExpenseCategories();
      setCategories(loadedCategories);
      setSelectedCategory(current =>
        current ? loadedCategories.find(category => category.id === current.id) || null : null
      );
    } catch (error) {
      setCategoryError(error instanceof Error ? error.message : 'Unable to load expense categories.');
    } finally {
      setIsLoadingCategories(false);
    }
  }, [loadExpenseCategories]);

  useFocusEffect(
    useCallback(() => {
      void refreshCategories();
    }, [refreshCategories])
  );

  const pickImage = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission required', 'Allow photo library access to attach a receipt.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      quality: 0.8,
      base64: true,
    });

    if (!result.canceled) {
      const asset = result.assets[0];
      setImageUri(asset.uri);
      setImageBase64(asset.base64 || undefined);
      setImageMimeType(asset.mimeType || 'image/jpeg');
      setImageName(asset.fileName?.replace(/\.[^.]+$/, '') || `receipt-${Date.now()}`);
      setReceiptExtractionMessage(null);
      setReceiptExtractionError(null);
      setAzureExtractionMessage(null);
      setAzureExtractionError(null);
      await extractReceiptDetails(asset.uri);
    }
  };

  const takePhoto = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission required', 'Allow camera access to take a receipt photo.');
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      quality: 0.8,
      base64: true,
    });

    if (!result.canceled) {
      const asset = result.assets[0];
      setImageUri(asset.uri);
      setImageBase64(asset.base64 || undefined);
      setImageMimeType(asset.mimeType || 'image/jpeg');
      setImageName(asset.fileName?.replace(/\.[^.]+$/, '') || `receipt-${Date.now()}`);
      setReceiptExtractionMessage(null);
      setReceiptExtractionError(null);
      setAzureExtractionMessage(null);
      setAzureExtractionError(null);
      await extractReceiptDetails(asset.uri);
    }
  };

  const extractReceiptDetails = async (uri: string) => {
    setIsExtractingReceipt(true);
    setReceiptExtractionMessage(null);
    setReceiptExtractionError(null);
    try {
      const text = await extractReceiptText(uri);
      const receipt = parseReceiptText(text);
      const formattedDescription =
        receipt.description ||
        (receipt.billNumber ? `Bill No: ${receipt.billNumber}` : '');

      const foundCount = [
        receipt.companyName,
        receipt.expenseName,
        formattedDescription || receipt.billNumber,
        receipt.total,
        receipt.date,
        receipt.expenseCategory,
      ].filter(Boolean).length;

      if (foundCount === 0) {
        throw new Error('Could not read bill details. Try a clearer image or enter them manually.');
      }

      setName(receipt.expenseName || receipt.companyName || '');
      setDescription(formattedDescription);
      setCost(receipt.total || '');
      setDate(receipt.date || '');

      const category =
        (receipt.expenseCategoryId
          ? categories.find(item => item.id === receipt.expenseCategoryId)
          : null) ||
        (receipt.expenseCategory
          ? categories.find(
              item => item.name.toLowerCase() === receipt.expenseCategory?.toLowerCase()
            )
          : null);
      setSelectedCategory(category || null);

      const missingDetails = [
        ['company', receipt.companyName],
        ['expense name', receipt.expenseName],
        ['bill number', formattedDescription || receipt.billNumber],
        ['total', receipt.total],
        ['date', receipt.date],
        ['category', receipt.expenseCategory],
      ]
        .filter(([, value]) => !value)
        .map(([label]) => label);

      const missingMessage = missingDetails.length
        ? ` Not detected: ${missingDetails.join(', ')}.`
        : '';
      setReceiptExtractionMessage(
        `Found ${foundCount} of 6 details.${missingMessage} Review the fields before saving.`
      );
    } catch (error) {
      setReceiptExtractionError(
        error instanceof Error ? error.message : 'Unable to scan the bill. Please try again.'
      );
    } finally {
      setIsExtractingReceipt(false);
    }
  };

  const extractBillWithAzureAi = async () => {
    if (!imageBase64) {
      setAzureExtractionError('Please replace the image to prepare it for Azure AI extraction.');
      return;
    }

    setIsExtractingAzure(true);
    setAzureExtractionMessage(null);
    setAzureExtractionError(null);
    try {
      const bill = await extractBillWithAzure(imageBase64, imageMimeType);
      const description = bill.description || bill.billNumber;
      const foundCount = [
        bill.vendorName,
        description,
        bill.total,
        bill.date,
      ].filter(Boolean).length;
      if (foundCount === 0) {
        throw new Error('Azure AI could not read bill details. Try a clearer image.');
      }

      setName(bill.vendorName || '');
      setDescription(description || '');
      setCost(bill.total || '');
      setDate(bill.date || '');
      setAzureExtractionMessage(`Azure AI found ${foundCount} of 4 details. Review before saving.`);
    } catch (error) {
      setAzureExtractionError(
        error instanceof Error ? error.message : 'Azure AI bill extraction failed. Please try again.'
      );
    } finally {
      setIsExtractingAzure(false);
    }
  };

  if (!expense) {
    return (
      <View style={styles.container}>
        <Text style={styles.header}>Expense Not Found</Text>
        <TouchableOpacity
          style={styles.button}
          onPress={() => router.back()}
        >
          <Text style={styles.buttonText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert('Error', 'Please enter an expense name');
      return;
    }

    if (!description.trim()) {
      Alert.alert('Error', 'Please enter a description');
      return;
    }

    if (!selectedCategory) {
      Alert.alert('Error', 'Please select a category');
      return;
    }

    const amount = Number(cost);
    if (!cost.trim() || !Number.isFinite(amount) || amount <= 0) {
      Alert.alert('Error', 'Please enter a valid cost');
      return;
    }

    const dateMatch = date.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!dateMatch) {
      Alert.alert('Error', 'Please enter the date as YYYY-MM-DD');
      return;
    }
    const [, year, month, day] = dateMatch;
    const parsedDate = new Date(Number(year), Number(month) - 1, Number(day));
    if (
      parsedDate.getFullYear() !== Number(year) ||
      parsedDate.getMonth() !== Number(month) - 1 ||
      parsedDate.getDate() !== Number(day)
    ) {
      Alert.alert('Error', 'Please enter a valid date');
      return;
    }
    const safeImageName = imageName
      .trim()
      .replace(/\.(jpe?g|png|gif|webp)$/i, '')
      .replace(/[^a-z0-9_-]/gi, '_');
    if (imageUri && !safeImageName) {
      Alert.alert('Error', 'Please enter an image name for the selected image');
      return;
    }
    const newLineItem = {
      name: name.trim(),
      description: description.trim(),
      category: selectedCategory.name,
      categoryId: selectedCategory.id,
      cost: amount,
      date: `${date.trim()}T00:00:00`,
      status: 'Y',
      linePatternId: nextLinePatternId,
      imageName: imageUri ? safeImageName : undefined,
    };

    setIsSaving(true);
    try {
      await addLineItem(expense.id, newLineItem);
      showToast('Expense line added successfully.');
      router.back();
    } catch (error) {
      Alert.alert(
        'Unable to add line item',
        error instanceof Error ? error.message : 'Please try again.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <View style={styles.container}>
      <NavigationHeader title="Add Line Item" />
      <Modal
        visible={isCategoryPickerOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setIsCategoryPickerOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.categoryPickerCard}>
            <View style={styles.categoryPickerHeader}>
              <Text style={styles.categoryPickerTitle}>Select Category</Text>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Close category picker"
                onPress={() => setIsCategoryPickerOpen(false)}
                style={styles.closePickerButton}
              >
                <Ionicons name="close" size={22} color="#444" />
              </TouchableOpacity>
            </View>
            <ScrollView>
              {categories.map(item => (
                <TouchableOpacity
                  key={item.id}
                  style={styles.categoryOption}
                  onPress={() => {
                    setSelectedCategory(item);
                    setIsCategoryPickerOpen(false);
                  }}
                >
                  <Text style={styles.categoryOptionName}>{item.name}</Text>
                  <Text style={styles.categoryOptionId}>{item.id}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity
              style={styles.manageCategoriesButton}
              onPress={() => {
                setIsCategoryPickerOpen(false);
                router.push('/expenses/manage-expense-categories');
              }}
            >
              <Ionicons name="settings-outline" size={18} color="#0078d4" />
              <Text style={styles.manageCategoriesText}>Manage Categories</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      <ScrollView>
        <Text style={styles.header}>Add Line Item to {expense.title}</Text>

        <View style={styles.form}>
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Line Pattern ID</Text>
            <TextInput
              style={[styles.input, styles.readOnlyInput]}
              value={String(nextLinePatternId)}
              editable={false}
              keyboardType="number-pad"
              accessibilityLabel="Assigned line pattern ID"
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Expense Name</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder="Enter expense name"
              placeholderTextColor="#999"
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Description</Text>
            <TextInput
              style={styles.input}
              value={description}
              onChangeText={setDescription}
              placeholder="Enter description"
              placeholderTextColor="#999"
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Category</Text>
            <TouchableOpacity
              style={styles.categorySelector}
              onPress={() => setIsCategoryPickerOpen(true)}
              disabled={isLoadingCategories}
              accessibilityRole="button"
              accessibilityLabel="Select expense category"
              accessibilityState={{ disabled: isLoadingCategories }}
            >
              <Text style={styles.categorySelectorText}>
                {isLoadingCategories
                  ? 'Loading categories...'
                  : selectedCategory?.name || 'Select category'}
              </Text>
              <Ionicons name="chevron-down" size={18} color="#667085" />
            </TouchableOpacity>
            {selectedCategory && (
              <Text style={styles.categoryIdInfo}>Category ID: {selectedCategory.id}</Text>
            )}
            {categoryError && (
              <View style={styles.categoryErrorRow}>
                <Text style={styles.categoryError}>{categoryError}</Text>
                <TouchableOpacity onPress={() => void refreshCategories()}>
                  <Text style={styles.retryText}>Retry</Text>
                </TouchableOpacity>
              </View>
            )}
            {!isLoadingCategories && !categoryError && categories.length === 0 && (
              <Text style={styles.categoryError}>No categories are available.</Text>
            )}
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Cost</Text>
            <TextInput
              style={styles.input}
              value={cost}
              onChangeText={setCost}
              placeholder="Enter cost"
              placeholderTextColor="#999"
              keyboardType="numeric"
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Date</Text>
            <DatePickerField value={date} onChange={setDate} />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Image Name</Text>
            <TextInput
              style={styles.input}
              value={imageName}
              onChangeText={setImageName}
              placeholder="Name for the selected image"
              placeholderTextColor="#999"
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Image</Text>
            <Text style={styles.imageHint}>
              The line ID is assigned automatically when this item is saved.
            </Text>
            {imageUri ? (
              <View>
                <Image source={{ uri: imageUri }} style={styles.preview} resizeMode="cover" />
                <View style={styles.imageActions}>
                  <TouchableOpacity
                    style={styles.imageButton}
                    onPress={pickImage}
                    disabled={isExtractingReceipt || isExtractingAzure}
                  >
                    <Text style={styles.imageButtonText}>Replace image</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.imageButton}
                    onPress={() => {
                      setImageUri(undefined);
                      setImageBase64(undefined);
                    }}
                    disabled={isExtractingReceipt || isExtractingAzure}
                  >
                    <Text style={styles.removeImageText}>Remove</Text>
                  </TouchableOpacity>
                </View>
                <TouchableOpacity
                  style={styles.extractButton}
                  onPress={() => void extractReceiptDetails(imageUri)}
                  disabled={isExtractingReceipt || isExtractingAzure}
                  accessibilityRole="button"
                >
                  {isExtractingReceipt ? (
                    <ActivityIndicator size="small" color="#0078d4" />
                  ) : (
                    <Ionicons name="scan-outline" size={18} color="#0078d4" />
                  )}
                  <Text style={styles.extractButtonText}>
                    {isExtractingReceipt ? 'Reading bill...' : 'Extract bill details'}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.imageActions}>
                <TouchableOpacity
                  style={styles.imageButton}
                  onPress={pickImage}
                  disabled={isExtractingReceipt || isExtractingAzure}
                >
                  <Ionicons name="images-outline" size={20} color="#0078d4" />
                  <Text style={styles.imageButtonText}>Choose Photo</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.imageButton}
                  onPress={takePhoto}
                  disabled={isExtractingReceipt || isExtractingAzure}
                >
                  <Ionicons name="camera-outline" size={20} color="#0078d4" />
                  <Text style={styles.imageButtonText}>Scan Receipt</Text>
                </TouchableOpacity>
              </View>
            )}
            {isExtractingReceipt && (
              <Text style={styles.extractionMessage}>Reading receipt text on this device...</Text>
            )}
            {receiptExtractionMessage && (
              <Text style={styles.extractionMessage}>{receiptExtractionMessage}</Text>
            )}
            {receiptExtractionError && (
              <Text style={styles.extractionError}>{receiptExtractionError}</Text>
            )}
            {imageUri && (
              <TouchableOpacity
                style={styles.extractButton}
                onPress={() => void extractBillWithAzureAi()}
                disabled={isExtractingReceipt || isExtractingAzure}
                accessibilityRole="button"
              >
                {isExtractingAzure ? (
                  <ActivityIndicator size="small" color="#0078d4" />
                ) : (
                  <Ionicons name="cloud-outline" size={18} color="#0078d4" />
                )}
                <Text style={styles.extractButtonText}>
                  {isExtractingAzure ? 'Extracting with Azure AI...' : 'Extract with Azure AI'}
                </Text>
              </TouchableOpacity>
            )}
            {isExtractingAzure && (
              <Text style={styles.extractionMessage}>Sending bill to Azure AI for analysis...</Text>
            )}
            {azureExtractionMessage && (
              <Text style={styles.extractionMessage}>{azureExtractionMessage}</Text>
            )}
            {azureExtractionError && (
              <Text style={styles.extractionError}>{azureExtractionError}</Text>
            )}
          </View>
        </View>

        <View style={styles.buttonRow}>
          <TouchableOpacity
            style={[styles.button, styles.closeButton]}
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Close add line item"
          >
            <Ionicons name="close" size={20} color="#344054" />
            <Text style={styles.closeButtonText}>Close</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.button, styles.saveButton]}
            onPress={() => void handleSave()}
            disabled={isSaving}
          >
            <Text style={styles.buttonText}>{isSaving ? 'Saving...' : 'Save'}</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
    padding: 16,
  },
  header: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 24,
  },
  form: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 16,
    marginBottom: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  inputGroup: {
    marginBottom: 16,
  },
  label: {
    fontSize: 14,
    color: '#666',
    marginBottom: 6,
    fontWeight: '500',
  },
  input: {
    backgroundColor: '#f9f9f9',
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 4,
    padding: 12,
    fontSize: 16,
    color: '#333',
  },
  readOnlyInput: {
    backgroundColor: '#eef1f4',
    color: '#667085',
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 32,
  },
  button: {
    flex: 1,
    backgroundColor: '#0078d4',
    paddingVertical: 14,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 4,
  },
  closeButton: {
    flexDirection: 'row',
    backgroundColor: '#eaf4fc',
  },
  closeButtonText: {
    color: '#344054',
    fontWeight: 'bold',
    fontSize: 16,
    marginLeft: 6,
  },
  saveButton: {
    backgroundColor: '#0078d4',
  },
  buttonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16,
  },
  preview: {
    width: '100%',
    height: 180,
    borderRadius: 8,
  },
  categorySelector: {
    backgroundColor: '#f9f9f9',
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 4,
    padding: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  categorySelectorText: {
    color: '#333',
    fontSize: 16,
  },
  categoryIdInfo: {
    color: '#667085',
    fontSize: 12,
    marginTop: 6,
  },
  categoryErrorRow: {
    marginTop: 8,
  },
  categoryError: {
    color: '#b42318',
    fontSize: 13,
  },
  retryText: {
    color: '#0078d4',
    fontWeight: '700',
    marginTop: 6,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  categoryPickerCard: {
    maxHeight: '75%',
    backgroundColor: '#fff',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingBottom: 16,
  },
  categoryPickerHeader: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  categoryPickerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#222',
  },
  closePickerButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryOption: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  categoryOptionName: {
    color: '#222',
    fontSize: 16,
    fontWeight: '600',
  },
  categoryOptionId: {
    color: '#667085',
    fontSize: 13,
    marginTop: 3,
  },
  manageCategoriesButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 16,
    marginTop: 10,
    paddingVertical: 12,
    borderRadius: 8,
    backgroundColor: '#eaf4fc',
  },
  manageCategoriesText: {
    color: '#0078d4',
    fontSize: 14,
    fontWeight: '700',
    marginLeft: 8,
  },
  imageHint: {
    color: '#667085',
    fontSize: 12,
    marginBottom: 8,
  },
  imageActions: {
    flexDirection: 'row',
  },
  imageButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#cce0f2',
    backgroundColor: '#f3f8fc',
    borderRadius: 8,
    paddingVertical: 12,
    marginHorizontal: 4,
  },
  imageButtonText: {
    color: '#0078d4',
    fontWeight: '600',
    marginLeft: 6,
  },
  removeImageText: {
    color: '#b42318',
    fontWeight: '600',
  },
  extractButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#cce0f2',
    backgroundColor: '#f3f8fc',
    borderRadius: 8,
    paddingVertical: 12,
    marginTop: 10,
  },
  extractButtonText: {
    color: '#0078d4',
    fontWeight: '600',
    marginLeft: 6,
  },
  extractionMessage: {
    color: '#475467',
    fontSize: 13,
    marginTop: 8,
  },
  extractionError: {
    color: '#b42318',
    fontSize: 13,
    marginTop: 8,
  },
});