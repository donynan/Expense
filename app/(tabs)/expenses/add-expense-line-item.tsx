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
} from 'react-native';

import { Ionicons } from '@expo/vector-icons';
import {
  useFocusEffect,
  useLocalSearchParams,
  router,
} from 'expo-router';

import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';

import { useExpenses } from '@/hooks/expenses/useExpenses';
import { ExpenseCategory, LineItem } from '@/types';

import { NavigationHeader } from '@/components/common/NavigationHeader';
import { DatePickerField } from '@/components/common/DatePickerField';
import { useToast } from '@/components/common/ToastProvider';

import {
  extractReceiptText,
  parseReceiptText,
} from '@/utils/ocr/receiptOcr';

import { extractBillWithGemini } from '@/utils/ocr/geminiBillExtraction';
import { uploadReceiptToServer } from '@/utils/expense/uploadReceiptToServer';
import { showValidationMessage } from '@/utils/expense/showValidationMessage';

function getNextLinePatternId(lineItems: LineItem[]): number {
  return (
    lineItems.reduce(
      (highest, item) =>
        Math.max(highest, item.linePatternId ?? 0),
      0
    ) + 1
  );
}

function isHostedHttpUrl(value?: string): boolean {
  return Boolean(value && /^https?:\/\//i.test(value.trim()));
}

function getTodayDate(): string {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
}

export default function AddLineItemScreen() {
  const { expenseId } =
    useLocalSearchParams<{ expenseId: string }>();

  const {
    getExpenseById,
    addLineItem,
    updateLineItem,
    loadExpenseDetails,
    loadExpenseCategories,
  } = useExpenses();

  const showToast = useToast();

  const expense = getExpenseById(expenseId || '');

  const nextLinePatternId = expense
    ? getNextLinePatternId(expense.lineItems)
    : 1;

  // Form states
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<ExpenseCategory | null>(null);
  const [isCategoryPickerOpen, setIsCategoryPickerOpen] = useState(false);
  const [isExtractionMethodPickerOpen, setIsExtractionMethodPickerOpen] = useState(false);
  const [isLoadingCategories, setIsLoadingCategories] = useState(true);
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [isLoadingLinePattern, setIsLoadingLinePattern] = useState(true);
  const [linePatternLoadError, setLinePatternLoadError] = useState<string | null>(null);
  const [cost, setCost] = useState('');
  const [date, setDate] = useState(getTodayDate);

  // Image states
  const [imageName, setImageName] = useState('');
  const [imageUri, setImageUri] = useState<string | undefined>();
  const [imageBase64, setImageBase64] = useState<string | undefined>();
  const [imageMimeType, setImageMimeType] = useState('image/jpeg');

  // OCR states
  const [isExtractingReceipt, setIsExtractingReceipt] = useState(false);
  const [receiptExtractionMessage, setReceiptExtractionMessage] = useState<string | null>(null);
  const [receiptExtractionError, setReceiptExtractionError] = useState<string | null>(null);

  // Gemini states
  const [isExtractingGemini, setIsExtractingGemini] = useState(false);
  const [geminiExtractionMessage, setGeminiExtractionMessage] = useState<string | null>(null);
  const [geminiExtractionError, setGeminiExtractionError] = useState<string | null>(null);

  // Save states
  const [isSaving, setIsSaving] = useState(false);
  const [saveLocked, setSaveLocked] = useState(false);

  const clearExtractedFields = () => {
    setName('');
    setDescription('');
    setSelectedCategory(null);
    setCost('');
    setDate(getTodayDate());
  };

  const refreshCategories = useCallback(async () => {
    setIsLoadingCategories(true);
    setCategoryError(null);

    try {
      const loadedCategories = await loadExpenseCategories();
      setCategories(loadedCategories);
      setSelectedCategory(current =>
        current
          ? loadedCategories.find(
              category => category.id === current.id
            ) || null
          : null
      );
    } catch (error) {
      setCategoryError(
        error instanceof Error
          ? error.message
          : 'Unable to load expense categories.'
      );
    } finally {
      setIsLoadingCategories(false);
    }
  }, [loadExpenseCategories]);

  useFocusEffect(
    useCallback(() => {
      let isActive = true;
      setIsLoadingLinePattern(true);
      setLinePatternLoadError(null);
      void refreshCategories();
      if (!expenseId) {
        setIsLoadingLinePattern(false);
        setLinePatternLoadError('Expense ID is missing.');
      } else {
        void loadExpenseDetails(expenseId)
          .catch(error => {
            if (isActive) {
              setLinePatternLoadError(
                error instanceof Error ? error.message : 'Unable to load line item positions.'
              );
            }
          })
          .finally(() => {
            if (isActive) setIsLoadingLinePattern(false);
          });
      }
      return () => {
        isActive = false;
      };
    }, [expenseId, loadExpenseDetails, refreshCategories])
  );

  const readImageAsBase64 = async (uri: string): Promise<string | undefined> => {
    if (typeof window !== 'undefined') {
      const response = await fetch(uri);
      if (!response.ok) {
        throw new Error(`Could not read selected image (HTTP ${response.status}).`);
      }
      const blob = await response.blob();
      return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
        reader.onerror = () => reject(reader.error || new Error('Could not read selected image.'));
        reader.readAsDataURL(blob);
      });
    }

    return FileSystem.readAsStringAsync(uri, {
      encoding: FileSystem.EncodingType.Base64,
    });
  };

  const pickImage = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/*'],
        copyToCacheDirectory: true,
      });

      if (result.canceled) return;

      const asset = result.assets[0];
      const mimeType = asset.mimeType || 'application/octet-stream';
      const base64 = mimeType.startsWith('image/')
        ? await readImageAsBase64(asset.uri)
        : undefined;

      clearExtractedFields();
      setImageUri(asset.uri);
      setImageBase64(base64 || undefined);
      setImageMimeType(mimeType);
      setImageName(
        asset.name.replace(/\.[^.]+$/, '') ||
        `receipt-${Date.now()}`
      );

      setReceiptExtractionMessage(null);
      setReceiptExtractionError(null);
      setGeminiExtractionMessage(null);
      setGeminiExtractionError(null);
      setIsExtractionMethodPickerOpen(true);
    } catch (error) {
      Alert.alert(
        'Unable to select file',
        error instanceof Error
          ? error.message
          : 'Please choose a PDF or image.'
      );
    }
  };

  const takePhoto = async () => {
    try {
      const permission =
        await ImagePicker.requestCameraPermissionsAsync();

      if (!permission.granted) {
        Alert.alert(
          'Permission required',
          'Allow camera access to take a receipt photo.'
        );
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.8,
        base64: true,
      });

      if (result.canceled) return;

      const asset = result.assets[0];

      clearExtractedFields();
      setImageUri(asset.uri);
      setImageBase64(
        asset.base64 || await readImageAsBase64(asset.uri)
      );
      setImageMimeType(asset.mimeType || 'image/jpeg');
      setImageName(
        asset.fileName?.replace(/\.[^.]+$/, '') ||
        `receipt-${Date.now()}`
      );

      setReceiptExtractionMessage(null);
      setReceiptExtractionError(null);
      setGeminiExtractionMessage(null);
      setGeminiExtractionError(null);
      setIsExtractionMethodPickerOpen(true);
    } catch (error) {
      Alert.alert(
        'Camera Error',
        error instanceof Error
          ? error.message
          : 'Unable to capture receipt.'
      );
    }
  };

  const extractReceiptDetails = async (uri: string) => {
    setIsExtractingReceipt(true);
    setReceiptExtractionMessage(null);
    setReceiptExtractionError(null);
    setGeminiExtractionMessage(null);
    setGeminiExtractionError(null);

    try {
      const ocrResult = await extractReceiptText(uri);
      const receipt = parseReceiptText(ocrResult);

      const formattedDescription =
        receipt.description ||
        (receipt.billNumber
          ? `Bill No: ${receipt.billNumber}`
          : '');

      const foundCount = [
        receipt.companyName,
        receipt.expenseName,
        formattedDescription || receipt.billNumber,
        receipt.total,
        receipt.date,
        receipt.expenseCategory,
      ].filter(Boolean).length;

      if (foundCount === 0) {
        throw new Error(
          'Could not read bill details. Try a clearer image or enter them manually.'
        );
      }

      setName(receipt.expenseName || receipt.companyName || '');
      setDescription(formattedDescription);
      setCost(receipt.total || '');
      setDate(receipt.date || getTodayDate());

      const category =
        (receipt.expenseCategoryId
          ? categories.find(item => item.id === receipt.expenseCategoryId)
          : null) ||
        (receipt.expenseCategory
          ? categories.find(
              item =>
                item.name.toLowerCase() ===
                receipt.expenseCategory?.toLowerCase()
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
        error instanceof Error
          ? error.message
          : 'Unable to scan the bill. Please try again.'
      );
    } finally {
      setIsExtractingReceipt(false);
    }
  };

  const extractBillWithGeminiAi = async () => {
    if (!imageBase64) {
      setGeminiExtractionError(
        'Please replace the image to prepare it for Gemini extraction.'
      );
      return;
    }

    setIsExtractingGemini(true);
    setGeminiExtractionMessage(null);
    setGeminiExtractionError(null);
    setReceiptExtractionMessage(null);
    setReceiptExtractionError(null);

    try {
      const bill = await extractBillWithGemini(imageBase64, imageMimeType);

      const billExtended = bill as {
        category?: string;
        expenseCategory?: string;
        expenseCategoryId?: string;
        expenseName?: string;
      };

      const billCategory = billExtended.category || billExtended.expenseCategory;
      const billDescription = bill.description || bill.billNumber;

      const foundCount = [
        bill.vendorName || billExtended.expenseName,
        billDescription,
        bill.total,
        bill.date,
        billCategory,
      ].filter(Boolean).length;

      if (foundCount === 0) {
        throw new Error(
          'Gemini could not read bill details. Try a clearer image.'
        );
      }

      setName(bill.vendorName || billExtended.expenseName || '');
      setDescription(billDescription || '');
      setCost(bill.total || '');
      setDate(bill.date || getTodayDate());

      const category =
        (billExtended.expenseCategoryId
          ? categories.find(item => item.id === billExtended.expenseCategoryId)
          : undefined) ||
        (billCategory
          ? categories.find(
              item =>
                item.name.toLowerCase() ===
                billCategory.toLowerCase()
            )
          : undefined);

      setSelectedCategory(category || null);

      setGeminiExtractionMessage(
        `Gemini found ${foundCount} of 5 details. Review before saving.`
      );
    } catch (error) {
      setGeminiExtractionError(
        error instanceof Error
          ? error.message
          : 'Gemini bill extraction failed. Please try again.'
      );
    } finally {
      setIsExtractingGemini(false);
    }
  };

  const chooseExtractionMethod = (method: 'local' | 'gemini') => {
    setIsExtractionMethodPickerOpen(false);
    setReceiptExtractionMessage(null);
    setReceiptExtractionError(null);
    setGeminiExtractionMessage(null);
    setGeminiExtractionError(null);

    if (method === 'local') {
      if (imageUri) {
        void extractReceiptDetails(imageUri);
      }
      return;
    }

    void extractBillWithGeminiAi();
  };

  if (!expense) {
    return (
      <View style={styles.container}>
        <Text style={styles.header}>Expense Not Found</Text>
        <TouchableOpacity style={styles.button} onPress={() => router.back()}>
          <Text style={styles.buttonText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const handleSave = async () => {
    if (saveLocked || isSaving) return;

    if (!expense) {
      Alert.alert(
        'Unable to Save Expense',
        'This expense could not be found. Return to the expense list and open it again.'
      );
      return;
    }

    if (!name.trim()) {
      showValidationMessage('Expense name is required.');
      return;
    }
    if (name.trim().length > 100) {
      showValidationMessage('Expense name must be 100 characters or fewer.');
      return;
    }

    if (description.trim().length > 500) {
      showValidationMessage('Description must be 500 characters or fewer.');
      return;
    }

    if (!selectedCategory) {
      showValidationMessage('Please select a category.');
      return;
    }

    const amount = Number(cost.trim());
    if (!cost.trim() || !Number.isFinite(amount) || amount <= 0) {
      showValidationMessage('Cost must be a valid amount greater than zero.');
      return;
    }

    const dateMatch = date.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!dateMatch) {
      showValidationMessage('Please select a valid date in YYYY-MM-DD format.');
      return;
    }

    const [, year, month, day] = dateMatch;
    const parsedDate = new Date(Number(year), Number(month) - 1, Number(day));
    if (
      parsedDate.getFullYear() !== Number(year) ||
      parsedDate.getMonth() !== Number(month) - 1 ||
      parsedDate.getDate() !== Number(day)
    ) {
      showValidationMessage('Please enter a valid date.');
      return;
    }

    const safeImageName = imageName
      .trim()
      .replace(/\.(jpe?g|png|gif|webp|heic|heif|bmp|pdf)$/i, '')
      .replace(/[^a-z0-9_-]/gi, '_');

    if (imageUri && !safeImageName) {
      showValidationMessage('Please enter an image name.');
      return;
    }

    let lineItemWasAdded = false;
    try {
      setSaveLocked(true);
      setIsSaving(true);

      let hostedImageUri = isHostedHttpUrl(imageUri) ? imageUri!.trim() : undefined;
      let hostedImageName = hostedImageUri ? safeImageName : undefined;

      const newLineItem: Omit<LineItem, 'id'> = {
        name: name.trim(),
        description: description.trim(),
        category: selectedCategory.name,
        categoryId: selectedCategory.id,
        cost: amount,
        date: `${date.trim()}T00:00:00`,
        status: 'Y',
        linePatternId: nextLinePatternId,
        imageName: hostedImageName,
        imageUri: hostedImageUri,
      };

      console.log('========== SAVE EXPENSE ==========');
      console.log('Expense ID:', expense.id);
      console.log('Expense line save payload summary:', {
        expenseId: expense.id,
        hasSelectedImage: Boolean(imageUri),
        hasHostedImageUrl: Boolean(hostedImageUri),
        imageMimeType,
        imageName: safeImageName || '',
        imageUriScheme: imageUri?.split(':', 1)[0] || '',
      });

      const savedLineItem = await addLineItem(expense.id, newLineItem);
      lineItemWasAdded = true;

      if (imageUri && !hostedImageUri) {
        const uploaded = await uploadReceiptToServer({
          expenseId: expense.id,
          fileUri: imageUri,
          fileName: safeImageName,
          mimeType: imageMimeType,
        });
        await updateLineItem(expense.id, {
          ...savedLineItem,
          imageName: uploaded.imageName,
          imageUri: uploaded.imageUrl,
        });
      }

      console.log('Expense line saved successfully.');
      showToast('Expense line added successfully.');
      router.back();
    } catch (error) {
      console.error('SAVE EXPENSE ERROR:', error);
      setSaveLocked(false);

      Alert.alert(
        lineItemWasAdded ? 'Line item saved, image upload failed' : 'Unable to Save Expense',
        error instanceof Error
          ? error.message
          : 'An unexpected error occurred. Please try again.'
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

      <Modal
        visible={isExtractionMethodPickerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsExtractionMethodPickerOpen(false)}
      >
        <View style={styles.extractionMethodBackdrop}>
          <View style={styles.extractionMethodCard}>
            <Text style={styles.extractionMethodTitle}>Choose extraction method</Text>
            <Text style={styles.extractionMethodHint}>
              Select how you want to read this bill.
            </Text>

            <TouchableOpacity
              style={styles.extractionMethodButton}
              onPress={() => chooseExtractionMethod('gemini')}
            >
              <Ionicons name="cloud-outline" size={22} color="#0078d4" />
              <View style={styles.extractionMethodTextBlock}>
                <Text style={styles.extractionMethodButtonTitle}>Gemini AI</Text>
                <Text style={styles.extractionMethodButtonHint}>
                  Best for PDF and complex bill images
                </Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.extractionMethodButton,
                !imageMimeType.startsWith('image/') &&
                  styles.disabledExtractionMethod,
              ]}
              onPress={() => chooseExtractionMethod('local')}
              disabled={!imageMimeType.startsWith('image/')}
            >
              <Ionicons name="scan-outline" size={22} color="#0078d4" />
              <View style={styles.extractionMethodTextBlock}>
                <Text style={styles.extractionMethodButtonTitle}>
                  Extract bill details
                </Text>
                <Text style={styles.extractionMethodButtonHint}>
                  {imageMimeType.startsWith('image/')
                    ? 'Read the image on this device'
                    : 'Local extraction supports images only'}
                </Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.extractionMethodCancel}
              onPress={() => setIsExtractionMethodPickerOpen(false)}
            >
              <Text style={styles.extractionMethodCancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.header}>
          Add Line Item to {expense.title}
        </Text>

        <View style={styles.form}>
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Line Pattern ID</Text>
            <TextInput
              style={[styles.input, styles.readOnlyInput]}
              value={
                isLoadingLinePattern
                  ? 'Loading...'
                  : linePatternLoadError
                    ? 'Unavailable'
                    : String(nextLinePatternId)
              }
              editable={false}
              keyboardType="number-pad"
              accessibilityLabel="Assigned line pattern ID"
            />
            {linePatternLoadError ? (
              <Text style={styles.categoryError}>{linePatternLoadError}</Text>
            ) : null}
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Expense Name</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              maxLength={100}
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
              maxLength={500}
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
            >
              <Text style={styles.categorySelectorText}>
                {isLoadingCategories
                  ? 'Loading categories...'
                  : selectedCategory?.name || 'Select category'}
              </Text>
              <Ionicons name="chevron-down" size={18} color="#667085" />
            </TouchableOpacity>

            {selectedCategory && (
              <Text style={styles.categoryIdInfo}>
                Category ID: {selectedCategory.id}
              </Text>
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
              <Text style={styles.categoryError}>
                No categories are available.
              </Text>
            )}
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Cost</Text>
            <TextInput
              style={styles.input}
              value={cost}
              onChangeText={setCost}
              maxLength={15}
              placeholder="Enter cost"
              placeholderTextColor="#999"
              keyboardType="decimal-pad"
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
                {imageMimeType.startsWith('image/') ? (
                  <Image
                    source={{ uri: imageUri }}
                    style={styles.preview}
                    resizeMode="cover"
                  />
                ) : (
                  <View style={styles.pdfPreview}>
                    <Ionicons
                      name="document-text-outline"
                      size={42}
                      color="#0078d4"
                    />
                    <Text style={styles.pdfPreviewText}>
                      {imageName || 'Selected PDF'}
                    </Text>
                  </View>
                )}

                <View style={styles.imageActions}>
                  <TouchableOpacity
                    style={styles.imageButton}
                    onPress={pickImage}
                    disabled={isExtractingReceipt || isExtractingGemini}
                  >
                    <Text style={styles.imageButtonText}>Replace image</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.imageButton}
                    onPress={() => {
                      clearExtractedFields();
                      setImageUri(undefined);
                      setImageBase64(undefined);
                      setImageMimeType('image/jpeg');
                      setImageName('');
                      setReceiptExtractionMessage(null);
                      setReceiptExtractionError(null);
                      setGeminiExtractionMessage(null);
                      setGeminiExtractionError(null);
                    }}
                    disabled={isExtractingReceipt || isExtractingGemini}
                  >
                    <Text style={styles.removeImageText}>Remove</Text>
                  </TouchableOpacity>
                </View>

                <TouchableOpacity
                  style={styles.extractButton}
                  onPress={() => setIsExtractionMethodPickerOpen(true)}
                  disabled={isExtractingReceipt || isExtractingGemini}
                >
                  <Ionicons name="sparkles-outline" size={18} color="#0078d4" />
                  <Text style={styles.extractButtonText}>Extract image</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View>
                <View style={styles.emptyImagePreview}>
                  <Ionicons name="image-outline" size={34} color="#98a2b3" />
                  <Text style={styles.emptyImagePreviewText}>
                    No receipt selected
                  </Text>
                </View>
                <View style={styles.imageActions}>
                  <TouchableOpacity
                    style={styles.imageButton}
                    onPress={pickImage}
                    disabled={isExtractingReceipt || isExtractingGemini}
                  >
                    <Ionicons name="images-outline" size={20} color="#0078d4" />
                    <Text style={styles.imageButtonText}>Choose PDF / Image</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.imageButton}
                    onPress={takePhoto}
                    disabled={isExtractingReceipt || isExtractingGemini}
                  >
                    <Ionicons name="camera-outline" size={20} color="#0078d4" />
                    <Text style={styles.imageButtonText}>Scan Receipt</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {isExtractingReceipt && (
              <Text style={styles.extractionMessage}>
                Reading receipt text on this device...
              </Text>
            )}
            {receiptExtractionMessage && (
              <Text style={styles.extractionMessage}>
                {receiptExtractionMessage}
              </Text>
            )}
            {receiptExtractionError && (
              <Text style={styles.extractionError}>
                {receiptExtractionError}
              </Text>
            )}

            {isExtractingGemini && (
              <Text style={styles.extractionMessage}>
                Sending bill to Gemini for analysis...
              </Text>
            )}
            {geminiExtractionMessage && (
              <Text style={styles.extractionMessage}>
                {geminiExtractionMessage}
              </Text>
            )}
            {geminiExtractionError && (
              <Text style={styles.extractionError}>
                {geminiExtractionError}
              </Text>
            )}
          </View>
        </View>

        <View style={styles.buttonRow}>
          <TouchableOpacity
            style={[styles.button, styles.closeButton]}
            onPress={() => router.back()}
            disabled={isSaving}
            accessibilityRole="button"
            accessibilityLabel="Close add line item"
          >
            <Ionicons name="close" size={20} color="#344054" />
            <Text style={styles.closeButtonText}>Close</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.button,
              styles.saveButton,
              isSaving && styles.disabledSaveButton,
            ]}
            onPress={() => void handleSave()}
            disabled={isSaving || saveLocked}
            accessibilityRole="button"
            accessibilityLabel="Save expense line"
          >
            <Text style={styles.buttonText}>
              {isSaving ? 'Saving...' : 'Save'}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5', padding: 16 },
  header: { fontSize: 20, fontWeight: 'bold', color: '#333', marginBottom: 24 },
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
  inputGroup: { marginBottom: 16 },
  label: { fontSize: 14, color: '#666', marginBottom: 6, fontWeight: '500' },
  input: {
    backgroundColor: '#f9f9f9',
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 4,
    padding: 12,
    fontSize: 16,
    color: '#333',
  },
  readOnlyInput: { backgroundColor: '#eef1f4', color: '#667085' },
  buttonRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 32 },
  button: {
    flex: 1,
    backgroundColor: '#0078d4',
    paddingVertical: 14,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 4,
  },
  closeButton: { flexDirection: 'row', backgroundColor: '#eaf4fc' },
  closeButtonText: { color: '#344054', fontWeight: 'bold', fontSize: 16, marginLeft: 6 },
  saveButton: { backgroundColor: '#0078d4' },
  disabledSaveButton: { opacity: 0.6 },
  buttonText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
  preview: { width: '100%', height: 180, borderRadius: 8 },
  emptyImagePreview: {
    height: 140,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#d0d5dd',
    borderStyle: 'dashed',
    backgroundColor: '#f9fafb',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  emptyImagePreviewText: { color: '#667085', fontSize: 13, marginTop: 6 },
  pdfPreview: {
    height: 120,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#d0e7fa',
    backgroundColor: '#f7fbff',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  pdfPreviewText: { color: '#222', fontSize: 14, fontWeight: '600', marginTop: 8, textAlign: 'center' },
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
  categorySelectorText: { color: '#333', fontSize: 16 },
  categoryIdInfo: { color: '#667085', fontSize: 12, marginTop: 6 },
  categoryErrorRow: { marginTop: 8 },
  categoryError: { color: '#b42318', fontSize: 13 },
  retryText: { color: '#0078d4', fontWeight: '700', marginTop: 6 },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' },
  extractionMethodBackdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  extractionMethodCard: { width: '100%', maxWidth: 420, backgroundColor: '#fff', borderRadius: 16, padding: 20 },
  extractionMethodTitle: { color: '#222', fontSize: 20, fontWeight: '700', textAlign: 'center' },
  extractionMethodHint: { color: '#667085', fontSize: 14, textAlign: 'center', marginTop: 6, marginBottom: 18 },
  extractionMethodButton: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#d0e7fa',
    backgroundColor: '#f7fbff',
    marginBottom: 10,
  },
  disabledExtractionMethod: { opacity: 0.45 },
  extractionMethodTextBlock: { flex: 1, marginLeft: 12 },
  extractionMethodButtonTitle: { color: '#222', fontSize: 16, fontWeight: '700' },
  extractionMethodButtonHint: { color: '#667085', fontSize: 13, marginTop: 3 },
  extractionMethodCancel: { alignItems: 'center', paddingVertical: 12 },
  extractionMethodCancelText: { color: '#0078d4', fontSize: 15, fontWeight: '700' },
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
  categoryPickerTitle: { fontSize: 18, fontWeight: '700', color: '#222' },
  closePickerButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  categoryOption: { paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  categoryOptionName: { color: '#222', fontSize: 16, fontWeight: '600' },
  categoryOptionId: { color: '#667085', fontSize: 13, marginTop: 3 },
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
  manageCategoriesText: { color: '#0078d4', fontSize: 14, fontWeight: '700', marginLeft: 8 },
  imageHint: { color: '#667085', fontSize: 12, marginBottom: 8 },
  imageActions: { flexDirection: 'row' },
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
  imageButtonText: { color: '#0078d4', fontWeight: '600', marginLeft: 6 },
  removeImageText: { color: '#b42318', fontWeight: '600' },
  extractButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#cce0f2',
    backgroundColor: '#f7fbff',
    borderRadius: 8,
    paddingVertical: 12,
    marginTop: 10,
  },
  extractButtonText: { color: '#0078d4', fontWeight: '700', marginLeft: 6 },
  extractionMessage: { color: '#0f5132', fontSize: 13, marginTop: 8 },
  extractionError: { color: '#b42318', fontSize: 13, marginTop: 8 },
});
