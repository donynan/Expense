import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useExpenses } from '@/hooks/expenses/useExpenses';
import { ExpenseCategory } from '@/types';
import { NavigationHeader } from '@/components/common/NavigationHeader';
import { useToast } from '@/components/common/ToastProvider';

export default function ManageCategoriesScreen() {
  const { loadExpenseCategories, manageExpenseCategory } = useExpenses();
  const showToast = useToast();
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [categoryName, setCategoryName] = useState('');
  const [editingCategory, setEditingCategory] = useState<ExpenseCategory | null>(null);
  const [editingName, setEditingName] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshCategories = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      setCategories(await loadExpenseCategories());
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load categories.');
    } finally {
      setIsLoading(false);
    }
  }, [loadExpenseCategories]);

  useEffect(() => {
    void refreshCategories();
  }, [refreshCategories]);

  const addCategory = async () => {
    const trimmedName = categoryName.trim();
    if (!trimmedName) {
      Alert.alert('Category name required', 'Enter a category name before adding it.');
      return;
    }

    setIsSaving(true);
    try {
      await manageExpenseCategory({ action: 'INSERT', name: trimmedName });
      setCategoryName('');
      await refreshCategories();
      showToast('Category added successfully.');
    } catch (saveError) {
      Alert.alert(
        'Unable to add category',
        saveError instanceof Error ? saveError.message : 'Please try again.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const openEditor = (category: ExpenseCategory) => {
    setEditingCategory(category);
    setEditingName(category.name);
  };

  const saveCategoryChanges = async () => {
    if (!editingCategory) return;
    const trimmedName = editingName.trim();
    if (!trimmedName) {
      Alert.alert('Category name required', 'Enter a category name before saving.');
      return;
    }

    setIsSaving(true);
    try {
      await manageExpenseCategory({
        action: 'UPDATE',
        id: editingCategory.id,
        name: trimmedName,
      });
      setEditingCategory(null);
      await refreshCategories();
      showToast('Category updated successfully.');
    } catch (saveError) {
      Alert.alert(
        'Unable to update category',
        saveError instanceof Error ? saveError.message : 'Please try again.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const deleteCategory = (category: ExpenseCategory) => {
    Alert.alert(
      'Delete category?',
      `Delete ${category.name} (${category.id})?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              setIsSaving(true);
              try {
                await manageExpenseCategory({ action: 'DELETE', id: category.id });
                await refreshCategories();
                showToast('Category deleted successfully.');
              } catch (deleteError) {
                Alert.alert(
                  'Unable to delete category',
                  deleteError instanceof Error ? deleteError.message : 'Please try again.'
                );
              } finally {
                setIsSaving(false);
              }
            })();
          },
        },
      ]
    );
  };

  return (
    <View style={styles.container}>
      <NavigationHeader title="Manage Categories" />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.addCard}>
          <Text style={styles.sectionTitle}>Add Category</Text>
          <TextInput
            style={styles.input}
            value={categoryName}
            onChangeText={setCategoryName}
            placeholder="Category name"
            placeholderTextColor="#999"
            editable={!isSaving}
          />
          <TouchableOpacity
            style={[styles.addButton, isSaving && styles.disabledButton]}
            onPress={() => void addCategory()}
            disabled={isSaving}
          >
            <Ionicons name="add" size={20} color="#fff" />
            <Text style={styles.addButtonText}>{isSaving ? 'Saving...' : 'Add Category'}</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.sectionTitle}>Categories</Text>
        {isLoading ? (
          <ActivityIndicator color="#0078d4" style={styles.loading} />
        ) : error ? (
          <View style={styles.emptyCard}>
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity onPress={() => void refreshCategories()} style={styles.retryButton}>
              <Text style={styles.retryText}>Try again</Text>
            </TouchableOpacity>
          </View>
        ) : categories.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>No categories found.</Text>
          </View>
        ) : (
          <FlatList
            data={categories}
            keyExtractor={item => item.id}
            scrollEnabled={false}
            renderItem={({ item }) => (
              <View style={styles.categoryCard}>
                <View style={styles.categoryInfo}>
                  <Text style={styles.categoryName}>{item.name}</Text>
                  <Text style={styles.categoryId}>{item.id}</Text>
                </View>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={`Edit ${item.name}`}
                  style={styles.actionButton}
                  onPress={() => openEditor(item)}
                  disabled={isSaving}
                >
                  <Ionicons name="pencil" size={18} color="#0078d4" />
                </TouchableOpacity>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={`Delete ${item.name}`}
                  style={styles.actionButton}
                  onPress={() => deleteCategory(item)}
                  disabled={isSaving}
                >
                  <Ionicons name="trash-outline" size={18} color="#b42318" />
                </TouchableOpacity>
              </View>
            )}
          />
        )}
      </ScrollView>

      <Modal
        visible={editingCategory !== null}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (!isSaving) setEditingCategory(null);
        }}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.editModal}>
            <Text style={styles.sectionTitle}>Edit Category</Text>
            <Text style={styles.categoryId}>ID: {editingCategory?.id}</Text>
            <TextInput
              style={styles.input}
              value={editingName}
              onChangeText={setEditingName}
              placeholder="Category name"
              placeholderTextColor="#999"
              editable={!isSaving}
              autoFocus
            />
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.modalButton, styles.cancelButton]}
                onPress={() => setEditingCategory(null)}
                disabled={isSaving}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, styles.saveButton, isSaving && styles.disabledButton]}
                onPress={() => void saveCategoryChanges()}
                disabled={isSaving}
              >
                <Text style={styles.saveText}>{isSaving ? 'Updating...' : 'Update'}</Text>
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
    backgroundColor: '#f5f5f5',
  },
  content: {
    padding: 16,
    paddingBottom: 32,
  },
  addCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
  },
  sectionTitle: {
    color: '#222',
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 12,
  },
  input: {
    backgroundColor: '#f9f9f9',
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    color: '#333',
    marginBottom: 12,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0078d4',
    paddingVertical: 12,
    borderRadius: 8,
  },
  addButtonText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
    marginLeft: 6,
  },
  disabledButton: {
    opacity: 0.6,
  },
  loading: {
    marginTop: 24,
  },
  emptyCard: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 20,
    alignItems: 'center',
  },
  emptyText: {
    color: '#667085',
    fontSize: 14,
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
  categoryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 14,
    marginBottom: 10,
  },
  categoryInfo: {
    flex: 1,
  },
  categoryName: {
    color: '#273746',
    fontSize: 16,
    fontWeight: '600',
  },
  categoryId: {
    color: '#667085',
    fontSize: 13,
    marginTop: 4,
  },
  actionButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f3f8fc',
    marginLeft: 8,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  editModal: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 20,
  },
  modalActions: {
    flexDirection: 'row',
    marginTop: 4,
  },
  modalButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 8,
    marginHorizontal: 4,
  },
  cancelButton: {
    backgroundColor: '#eef1f4',
  },
  saveButton: {
    backgroundColor: '#0078d4',
  },
  cancelText: {
    color: '#444',
    fontWeight: '700',
  },
  saveText: {
    color: '#fff',
    fontWeight: '700',
  },
});
