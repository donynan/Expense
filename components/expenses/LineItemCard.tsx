import React, { useState } from 'react';
import { ActivityIndicator, Alert, Image, Modal, Platform, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { LineItem } from '@/types';
import { formatCurrency } from '@/utils/expense/formatters';

interface LineItemCardProps {
  lineItem: LineItem;
  position: number;
  totalCount: number;
  isReordering?: boolean;
  onEdit?: (lineItem: LineItem) => void;
  onDelete?: (lineItem: LineItem) => void;
  onMove?: (lineItem: LineItem, targetPosition: number) => void;
}

export function LineItemCard({
  lineItem,
  position,
  totalCount,
  isReordering = false,
  onEdit,
  onDelete,
  onMove,
}: LineItemCardProps) {
  const [isImageViewerOpen, setIsImageViewerOpen] = useState(false);
  const [isDownloadingImage, setIsDownloadingImage] = useState(false);
  const isWideLayout = useWindowDimensions().width >= 800;

  const downloadImage = async () => {
    if (!lineItem.imageUri) return;

    const urlExtension = lineItem.imageUri
      .split(/[?#]/, 1)[0]
      .match(/\.(jpe?g|png|gif|webp|bmp)$/i)?.[0];
    const nameExtension = lineItem.imageName?.match(/\.(jpe?g|png|gif|webp|bmp)$/i)?.[0];
    const extension = (urlExtension || nameExtension || '.jpg').toLowerCase();
    const baseName = (lineItem.imageName || lineItem.id)
      .replace(/\.(jpe?g|png|gif|webp|bmp)$/i, '')
      .replace(/[^a-z0-9._-]/gi, '_');
    const fileName = `${baseName}${extension}`;
    const mimeType = extension === '.png'
      ? 'image/png'
      : extension === '.gif'
        ? 'image/gif'
        : extension === '.webp'
          ? 'image/webp'
          : 'image/jpeg';

    setIsDownloadingImage(true);
    try {
      if (Platform.OS === 'web') {
        const response = await fetch(lineItem.imageUri);
        if (!response.ok) {
          throw new Error(`Image download failed (${response.status}).`);
        }

        const blob = await response.blob();
        const objectUrl = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = objectUrl;
        anchor.download = fileName;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
        return;
      }

      if (!FileSystem.documentDirectory) {
        throw new Error('The device download folder is unavailable.');
      }
      const downloadedFile = await FileSystem.downloadAsync(
        lineItem.imageUri,
        `${FileSystem.documentDirectory}${fileName}`
      );
      if (downloadedFile.status < 200 || downloadedFile.status >= 300) {
        throw new Error(`Image download failed (${downloadedFile.status}).`);
      }

      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(downloadedFile.uri, {
          dialogTitle: 'Save receipt image',
          mimeType,
        });
      } else {
        Alert.alert('Image downloaded', `Saved to ${downloadedFile.uri}`);
      }
    } catch (error) {
      Alert.alert(
        'Unable to download image',
        error instanceof Error ? error.message : 'Please try again.'
      );
    } finally {
      setIsDownloadingImage(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerInfo}>
          <Text style={styles.name}>{lineItem.name || 'Expense line'}</Text>
          <Text style={styles.cost}>{formatCurrency(lineItem.cost)}</Text>
        </View>
        <View style={styles.headerActions}>
          {onMove && (
            <View style={styles.reorderControls}>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={`Move line item ${lineItem.id} up`}
                onPress={() => onMove(lineItem, position - 1)}
                disabled={isReordering || position <= 1}
                style={[styles.orderButton, (isReordering || position <= 1) && styles.disabledButton]}
              >
                <Ionicons name="chevron-up" size={18} color="#0078d4" />
              </TouchableOpacity>
              <Text style={styles.position}>{position}</Text>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={`Move line item ${lineItem.id} down`}
                onPress={() => onMove(lineItem, position + 1)}
                disabled={isReordering || position >= totalCount}
                style={[styles.orderButton, (isReordering || position >= totalCount) && styles.disabledButton]}
              >
                <Ionicons name="chevron-down" size={18} color="#0078d4" />
              </TouchableOpacity>
            </View>
          )}
          {onEdit && (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={`Edit line item ${lineItem.id}`}
              onPress={() => onEdit(lineItem)}
              disabled={isReordering}
              style={[styles.editButton, isReordering && styles.disabledButton]}
            >
              <Ionicons name="pencil" size={16} color="#0078d4" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      <View style={styles.detailsContent}>
        <View style={styles.fields}>
          <InfoField label="Expense Line ID" value={lineItem.id} />
          <InfoField label="Expense ID" value={lineItem.expenseId} />
          <InfoField label="Amount" value={formatCurrency(lineItem.cost)} />
          <InfoField label="Status" value={lineItem.status} />
          <InfoField label="Expense Date" value={lineItem.date?.slice(0, 10)} />
          <InfoField label="Line Pattern ID" value={lineItem.linePatternId} />
          <InfoField label="Expense Name" value={lineItem.name} />
          <InfoField label="Category Name" value={lineItem.category} />
          <InfoField label="Category ID" value={lineItem.categoryId} />
          <InfoField label="Description" value={lineItem.description} wide />
        </View>
        {lineItem.imageUri && (
          <View style={[styles.imageFrame, !isWideLayout && styles.imageFrameSmall]}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={`View receipt image for line ${lineItem.id}`}
              onPress={() => setIsImageViewerOpen(true)}
              activeOpacity={0.9}
              style={styles.imageTouchTarget}
            >
              <Image
                source={{ uri: lineItem.imageUri }}
                style={[styles.image, !isWideLayout && styles.imageSmall]}
                resizeMode="contain"
              />
            </TouchableOpacity>
          </View>
        )}
      </View>

      <Modal
        visible={isImageViewerOpen}
        animationType="fade"
        onRequestClose={() => setIsImageViewerOpen(false)}
      >
        <View style={styles.viewer}>
          <Image
            source={{ uri: lineItem.imageUri }}
            style={styles.viewerImage}
            resizeMode="contain"
          />
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Close image viewer"
            onPress={() => setIsImageViewerOpen(false)}
            style={[styles.viewerButton, styles.closeButton]}
          >
            <Ionicons name="close" size={26} color="#fff" />
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Download receipt image"
            onPress={() => void downloadImage()}
            disabled={isDownloadingImage}
            style={[styles.viewerButton, styles.downloadButton]}
          >
            {isDownloadingImage ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Ionicons name="download-outline" size={20} color="#fff" />
                <Text style={styles.downloadButtonText}>Download</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </Modal>

      {onDelete && (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={`Delete line item ${lineItem.id}`}
          onPress={() => onDelete(lineItem)}
          disabled={isReordering}
          style={[styles.deleteLineButton, isReordering && styles.disabledButton]}
        >
          <Ionicons name="trash-outline" size={16} color="#b42318" />
          <Text style={styles.deleteLineButtonText}>Delete Line Item</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

function InfoField({
  label,
  value,
  wide = false,
}: {
  label: string;
  value: string | number | null | undefined;
  wide?: boolean;
}) {
  return (
    <View style={[styles.infoField, wide && styles.infoFieldWide]}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <Text style={styles.fieldValue} selectable>{value == null || value === '' ? '-' : String(value)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#fff',
    borderRadius: 12,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 1,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 5,
    backgroundColor: '#f3f8fc',
  },
  headerInfo: {
    flex: 1,
    marginRight: 10,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  reorderControls: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 8,
  },
  orderButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#eef6fc',
  },
  position: {
    minWidth: 24,
    textAlign: 'center',
    color: '#17324d',
    fontSize: 13,
    fontWeight: '700',
  },
  disabledButton: {
    opacity: 0.4,
  },
  name: {
    fontSize: 16,
    fontWeight: '700',
    color: '#17324d',
    lineHeight: 20,
    marginBottom: 1,
  },
  cost: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
    color: '#0078d4',
  },
  editButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#eef6fc',
  },
  deleteLineButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 12,
    marginBottom: 10,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: '#fecdca',
    borderRadius: 8,
    backgroundColor: '#fef3f2',
  },
  deleteLineButtonText: {
    color: '#b42318',
    fontSize: 12,
    fontWeight: '700',
    marginLeft: 6,
  },
  detailsContent: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  imageFrame: {
    width: 196,
    minHeight: 176,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    marginRight: 10,
    marginLeft: 8,
    padding: 6,
    borderRadius: 8,
    backgroundColor: '#f7f9fb',
  },
  imageFrameSmall: {
    width: 128,
    minHeight: 128,
    marginRight: 6,
    marginLeft: 2,
    padding: 4,
  },
  imageTouchTarget: {
    width: '100%',
    alignItems: 'center',
  },
  image: {
    width: '100%',
    height: 164,
    alignSelf: 'center',
  },
  imageSmall: {
    height: 116,
  },
  viewer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#000',
  },
  viewerImage: {
    width: '100%',
    height: '100%',
  },
  viewerButton: {
    position: 'absolute',
    minHeight: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(40,40,40,0.85)',
  },
  closeButton: {
    top: 48,
    right: 20,
    width: 44,
  },
  downloadButton: {
    bottom: 36,
    flexDirection: 'row',
    paddingHorizontal: 20,
    gap: 8,
  },
  downloadButtonText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
  },
  fields: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 10,
    paddingTop: 2,
    paddingBottom: 4,
  },
  infoField: {
    flexBasis: '50%',
    minWidth: 0,
    paddingHorizontal: 5,
    paddingTop: 5,
  },
  infoFieldWide: {
    flexBasis: '100%',
  },
  fieldLabel: {
    color: '#667085',
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    marginBottom: 1,
  },
  fieldValue: {
    color: '#273746',
    fontSize: 13,
    lineHeight: 16,
    flexShrink: 1,
  },
});
