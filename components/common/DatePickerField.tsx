import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

interface DatePickerFieldProps {
  value: string;
  onChange: (value: string) => void;
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function parseDate(value: string): Date | null {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;

  const [, year, month, day] = match;
  const parsed = new Date(Number(year), Number(month) - 1, Number(day));
  if (
    parsed.getFullYear() !== Number(year) ||
    parsed.getMonth() !== Number(month) - 1 ||
    parsed.getDate() !== Number(day)
  ) {
    return null;
  }
  return parsed;
}

function formatDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function DatePickerField({ value, onChange }: DatePickerFieldProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [visibleMonth, setVisibleMonth] = useState(() => {
    const initialDate = parseDate(value) || new Date();
    return new Date(initialDate.getFullYear(), initialDate.getMonth(), 1);
  });

  const openCalendar = () => {
    const initialDate = parseDate(value) || new Date();
    setVisibleMonth(new Date(initialDate.getFullYear(), initialDate.getMonth(), 1));
    setIsOpen(current => !current);
  };

  const firstWeekday = new Date(
    visibleMonth.getFullYear(),
    visibleMonth.getMonth(),
    1
  ).getDay();
  const daysInMonth = new Date(
    visibleMonth.getFullYear(),
    visibleMonth.getMonth() + 1,
    0
  ).getDate();
  const weekCount = Math.ceil((firstWeekday + daysInMonth) / 7);
  const selectedDate = parseDate(value);

  return (
    <View>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={`Choose date, currently ${value || 'not selected'}`}
        onPress={openCalendar}
        style={styles.dateButton}
      >
        <Text style={styles.dateText}>{value || 'Select date'}</Text>
        <Ionicons name="calendar-outline" size={20} color="#0078d4" />
      </TouchableOpacity>

      {isOpen && (
        <View style={styles.calendar}>
          <View style={styles.monthHeader}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Previous month"
              onPress={() => setVisibleMonth(month =>
                new Date(month.getFullYear(), month.getMonth() - 1, 1)
              )}
              style={styles.monthButton}
            >
              <Ionicons name="chevron-back" size={20} color="#344054" />
            </TouchableOpacity>
            <Text style={styles.monthTitle}>
              {MONTHS[visibleMonth.getMonth()]} {visibleMonth.getFullYear()}
            </Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Next month"
              onPress={() => setVisibleMonth(month =>
                new Date(month.getFullYear(), month.getMonth() + 1, 1)
              )}
              style={styles.monthButton}
            >
              <Ionicons name="chevron-forward" size={20} color="#344054" />
            </TouchableOpacity>
          </View>

          <View style={styles.weekRow}>
            {WEEKDAYS.map(day => (
              <Text key={day} style={styles.weekday}>{day}</Text>
            ))}
          </View>

          {Array.from({ length: weekCount }, (_, weekIndex) => (
            <View key={weekIndex} style={styles.weekRow}>
              {Array.from({ length: 7 }, (_, dayIndex) => {
                const day = weekIndex * 7 + dayIndex - firstWeekday + 1;
                if (day < 1 || day > daysInMonth) {
                  return <View key={dayIndex} style={styles.dayCell} />;
                }

                const date = new Date(
                  visibleMonth.getFullYear(),
                  visibleMonth.getMonth(),
                  day
                );
                const dateValue = formatDate(date);
                const isSelected = selectedDate !== null && formatDate(selectedDate) === dateValue;

                return (
                  <TouchableOpacity
                    key={dayIndex}
                    accessibilityRole="button"
                    accessibilityLabel={`Select ${dateValue}`}
                    accessibilityState={{ selected: isSelected }}
                    onPress={() => {
                      onChange(dateValue);
                      setIsOpen(false);
                    }}
                    style={[styles.dayCell, isSelected && styles.selectedDay]}
                  >
                    <Text style={[styles.dayText, isSelected && styles.selectedDayText]}>
                      {day}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  dateButton: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#f9f9f9',
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  dateText: {
    color: '#333',
    fontSize: 16,
  },
  calendar: {
    marginTop: 8,
    padding: 10,
    borderWidth: 1,
    borderColor: '#d9e2ec',
    borderRadius: 8,
    backgroundColor: '#fff',
  },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  monthButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthTitle: {
    color: '#17324d',
    fontSize: 16,
    fontWeight: '700',
  },
  weekRow: {
    flexDirection: 'row',
  },
  weekday: {
    flex: 1,
    paddingVertical: 8,
    color: '#667085',
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  dayCell: {
    flex: 1,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
  },
  dayText: {
    color: '#344054',
    fontSize: 14,
  },
  selectedDay: {
    backgroundColor: '#0078d4',
  },
  selectedDayText: {
    color: '#fff',
    fontWeight: '700',
  },
});
