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
    backgroundColor: '#fff',
    paddingHorizontal: 15,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e0e6ec',
    marginRight: 7,
    marginBottom: 7,
  },
  selectedButton: {
    backgroundColor: '#0078d4',
    borderColor: '#0078d4',
  },
  buttonText: {
    color: '#526579',
    fontSize: 12,
    fontWeight: '600',
  },
  selectedButtonText: {
    color: '#fff',
  },
});
