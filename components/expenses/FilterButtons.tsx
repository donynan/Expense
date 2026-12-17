import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';

interface FilterButtonsProps {
  selectedFilter: string;
  onFilterChange: (filter: string) => void;
}

export function FilterButtons({ selectedFilter, onFilterChange }: FilterButtonsProps) {
  const filters = ['ALL', 'OPEN', 'PENDING', 'APPROVED'];

  return (
    <View style={styles.container}>
      {filters.map(filter => (
        <TouchableOpacity
          key={filter}
          style={[
            styles.button,
            selectedFilter === filter && styles.selectedButton
          ]}
          onPress={() => onFilterChange(filter)}
          activeOpacity={0.7}
        >
          <Text style={[
            styles.buttonText,
            selectedFilter === filter && styles.selectedButtonText
          ]}>
            {filter}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  button: {
    backgroundColor: '#f2f2f2',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 4,
    marginRight: 8,
    marginBottom: 8,
  },
  selectedButton: {
    backgroundColor: '#0078d4',
  },
  buttonText: {
    color: '#666',
    fontWeight: '500',
  },
  selectedButtonText: {
    color: '#fff',
  },
});